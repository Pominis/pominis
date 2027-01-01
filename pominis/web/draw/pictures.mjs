/** Pictures on their way through the browser's encoder into a file. */
import * as MB from './mediabunny.min.mjs';
import { named709 } from './coders.mjs';

/* ── encoding, a stretch between two key pictures at a time: when the encoder or the chip is lost (a computer that slept), the stretch is drawn again ── */
export class Pictures {
  constructor({ config, source, fps, each, named = named709 }) {
    Object.assign(this, {
      config,
      source,
      fps,
      each,
      named,
      sure: 0,
      got: [],
      sending: Promise.resolve(),
      error: null,
      meta: null,
      first: true,
    });
    this.open();
  }
  open() {
    this.error = null;
    this.got = [];
    const mine = (this.coder = new VideoEncoder({
      output: (chunk, meta) => {
        if (this.coder !== mine) return;
        if (meta?.decoderConfig) this.meta = this.named(meta);
        if (chunk.type === 'key' && this.got.length) this.commit();
        this.got.push(MB.EncodedPacket.fromEncodedChunk(chunk));
      },
      error: (error) => {
        if (this.coder === mine) this.error = error;
      },
    }));
    mine.configure(this.config);
  }
  commit() {
    const some = this.got;
    this.got = [];
    this.sure += some.length;
    const { meta } = this;
    this.sending = this.sending.then(async () => {
      for (const one of some) {
        await this.source.add(one, this.first ? meta : undefined);
        this.first = false;
      }
    });
    this.sending.catch((error) => {
      this.broken = error;
    });
  }
  /** Picture `n` of a clip that cannot be drawn again, at its own moment. */
  async at(canvas, n, seconds, long) {
    if (this.broken) throw this.broken;
    if (this.error) throw this.error;
    const frame = new VideoFrame(canvas, { timestamp: Math.round(seconds * 1e6), duration: Math.round((long || 1 / this.fps) * 1e6) });
    this.coder.encode(frame, { keyFrame: n % this.each === 0 });
    frame.close();
    while (!this.error && this.coder.encodeQueueSize > 6)
      await new Promise((r) => (this.coder.addEventListener('dequeue', r, { once: true }), setTimeout(r, 250)));
  }
  /** Picture `n` of the film. Gives the number of the picture that is wanted next: an earlier one when a stretch was lost. */
  async take(canvas, n) {
    if (this.broken) throw this.broken;
    if (!this.error) {
      const frame = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / this.fps), duration: Math.round(1e6 / this.fps) });
      try {
        this.coder.encode(frame, { keyFrame: n % this.each === 0 });
      } catch (error) {
        this.error = error;
      } finally {
        frame.close();
      }
      while (!this.error && this.coder.encodeQueueSize > 6)
        await new Promise((r) => (this.coder.addEventListener('dequeue', r, { once: true }), setTimeout(r, 250)));
    }
    return this.error ? this.again() : n + 1;
  }
  again() {
    this.lost = (this.lost ?? 0) + (this.lostAt === this.sure ? 1 : 0);
    if (this.lostAt !== this.sure) this.lost = 1;
    this.lostAt = this.sure;
    if (this.lost > 4) throw new Error(`the browser's encoder stopped: ${this.error?.message ?? this.error}`);
    try {
      this.coder.close();
    } catch {
      /* it is */
    }
    this.open();
    return this.sure;
  }
  async end(n) {
    if (!this.error) await this.coder.flush().catch((error) => (this.error ??= error));
    if (this.error) return this.again();
    this.commit();
    if (this.sure < n) throw new Error(`the encoder gave ${this.sure} pictures of ${n}`);
    this.coder.close();
    await this.sending;
    if (this.broken) throw this.broken;
    return n;
  }
}
const CODECS = {
  avc: ['avc1.640028', 'avc1.640033', 'avc1.640034'],
  hevc: ['hvc1.1.6.L120.B0', 'hvc1.1.6.L153.B0'],
  vp9: ['vp09.00.41.08', 'vp09.00.51.08'],
};
export async function settings({ codec, size, bits, exact }, fps) {
  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'])
    for (const one of CODECS[codec]) {
      const config = {
        codec: one,
        width: size.w,
        height: size.h,
        bitrate: bits,
        framerate: fps,
        bitrateMode: exact ? 'constant' : 'variable',
        latencyMode: 'quality',
        hardwareAcceleration,
        ...(codec === 'avc' ? { avc: { format: 'avc' } } : codec === 'hevc' ? { hevc: { format: 'hevc' } } : {}),
      };
      if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
    }
  throw new Error(`this browser does not encode ${codec} at ${size.w} × ${size.h}`);
}
