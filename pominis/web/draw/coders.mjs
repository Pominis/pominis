/** What a browser's encoders leave to be put right, so that a file from the tab is as one from OpenFilm's export: where the sound begins, where it ends, and the name of the colours. */
import * as MB from './mediabunny.min.mjs';
import { RATE } from '../../../packages/openfilm/src/sound-engine.mjs';

const AAC = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 };
const piece = (at, left, right) => {
  const data = new Float32Array(left.length * (right ? 2 : 1));
  data.set(left);
  if (right) data.set(right, left.length);
  return new AudioData({
    format: 'f32-planar',
    sampleRate: RATE,
    numberOfFrames: left.length,
    numberOfChannels: right ? 2 : 1,
    timestamp: Math.round((at * 1e6) / RATE),
    data,
  });
};
let lead = null;
/** An AAC encoder puts something before the sound (1,024 points or 2,112, each maker's its own), and a browser does not say how much: a short sweep is sent through and looked for. */
export function leadOfAac() {
  lead ??= (async () => {
    const long = 9600;
    const from = 3000;
    const sweep = Float32Array.from(
      { length: 1200 },
      (_, i) => 0.7 * Math.sin((2 * Math.PI * i * (300 + i * 2.2)) / RATE) * Math.sin((Math.PI * i) / 1200),
    );
    const sound = new Float32Array(long);
    sound.set(sweep, from);
    const chunks = [];
    let config = null;
    const coder = new AudioEncoder({ output: (chunk, meta) => (chunks.push(chunk), (config ??= meta?.decoderConfig)), error: () => {} });
    coder.configure(AAC);
    coder.encode(piece(0, sound, sound));
    await coder.flush();
    coder.close();
    const heard = new Float32Array(long + 8192);
    let at = 0;
    const reader = new AudioDecoder({
      output: (data) => {
        const one = new Float32Array(data.numberOfFrames);
        data.copyTo(one, { planeIndex: 0, format: 'f32-planar' });
        if (at + one.length <= heard.length) heard.set(one, at);
        at += one.length;
        data.close();
      },
      error: () => {},
    });
    reader.configure(config);
    for (const chunk of chunks) reader.decode(chunk);
    await reader.flush();
    reader.close();
    let best = 0;
    let most = 0;
    for (let d = 0; d < 5000; d++) {
      let sum = 0;
      for (let i = 0; i < sweep.length; i += 2) sum += sweep[i] * heard[from + d + i];
      if (sum > most) [most, best] = [sum, d];
    }
    return most > 10 ? best : 0;
  })().catch(() => 0);
  return lead;
}

/** The film's sound into its file: the encoder's own beginning is said to be before the film, and its last piece ends where the film does. */
export class Voice {
  constructor(source, { codec, bitrate, seconds, channels = 2 }) {
    Object.assign(this, { source, codec, seconds, sending: Promise.resolve(), error: null, held: null });
    this.config =
      codec === 'opus'
        ? { codec: 'opus', sampleRate: RATE, numberOfChannels: channels, bitrate }
        : { ...AAC, numberOfChannels: channels, bitrate };
  }
  async open() {
    this.lead = this.codec === 'opus' ? 0 : (await leadOfAac()) / RATE;
    let meta = null;
    this.coder = new AudioEncoder({
      output: (chunk, said) => {
        if (said?.decoderConfig && !meta) {
          meta = { decoderConfig: { ...said.decoderConfig } };
          if (this.codec !== 'opus' && !(meta.decoderConfig.description?.byteLength >= 2))
            meta.decoderConfig.description = new Uint8Array([0x11, this.config.numberOfChannels === 1 ? 0x88 : 0x90]);
        }
        const at = Math.round((chunk.timestamp * RATE) / 1e6) / RATE - this.lead;
        const whole = Math.round((chunk.duration * RATE) / 1e6) / RATE;
        if (at >= this.seconds - 0.5 / RATE) return;
        const one = MB.EncodedPacket.fromEncodedChunk(chunk).clone({ timestamp: at, duration: Math.min(whole, this.seconds - at) });
        this.sending = this.sending.then(() => this.source.add(one, meta));
        this.sending.catch((error) => (this.error ??= error));
      },
      error: (error) => (this.error ??= error),
    });
    this.coder.configure(this.config);
    return this;
  }
  /** `at`: the place of its first point in the film; without `right` it is a sound of one side. */
  async add(at, left, right) {
    if (this.error) throw this.error;
    const one = piece(at, left, right);
    this.coder.encode(one);
    one.close();
    while (this.coder.encodeQueueSize > 8 && !this.error)
      await new Promise((r) => (this.coder.addEventListener('dequeue', r, { once: true }), setTimeout(r, 250)));
    await this.sending;
  }
  async end() {
    await this.coder.flush();
    this.coder.close();
    await this.sending;
    if (this.error) throw this.error;
  }
}

/* ── the colours: a canvas is said to be sRGB, a film Rec. 709; the numbers are the same, but a player that believes the name shows them otherwise ── */
class Bits {
  constructor(bytes) {
    this.bytes = bytes;
    this.at = 0;
  }
  read(n) {
    let v = 0;
    for (; n > 0; n--, this.at++) v = v * 2 + ((this.bytes[this.at >> 3] >> (7 - (this.at & 7))) & 1);
    return v;
  }
  write(n, v) {
    for (let i = n - 1; i >= 0; i--, this.at++) {
      const bit = 7 - (this.at & 7);
      this.bytes[this.at >> 3] = (this.bytes[this.at >> 3] & ~(1 << bit)) | (((v >> i) & 1) << bit);
    }
  }
  ue() {
    let zeros = 0;
    while (this.read(1) === 0 && zeros < 32) zeros += 1;
    return 2 ** zeros - 1 + this.read(zeros);
  }
  se() {
    const v = this.ue();
    return v % 2 ? (v + 1) / 2 : -v / 2;
  }
}
/** An H.264 sequence header that says sRGB says Rec. 709. */
export function sps709(nal) {
  const plain = [];
  for (let i = 0; i < nal.length; i++) if (!(i > 2 && nal[i] === 3 && nal[i - 1] === 0 && nal[i - 2] === 0)) plain.push(nal[i]);
  const bytes = Uint8Array.from(plain);
  const b = new Bits(bytes);
  b.at = 8;
  const profile = b.read(8);
  b.read(16);
  b.ue();
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) {
    const chroma = b.ue();
    if (chroma === 3) b.read(1);
    b.ue();
    b.ue();
    b.read(1);
    if (b.read(1))
      for (let i = 0; i < (chroma === 3 ? 12 : 8); i++)
        if (b.read(1))
          for (let j = 0, last = 8, next = 8; j < (i < 6 ? 16 : 64); j++) {
            if (next) next = (last + b.se() + 256) % 256;
            last = next || last;
          }
  }
  b.ue();
  const order = b.ue();
  if (order === 0) b.ue();
  else if (order === 1) {
    b.read(1);
    b.se();
    b.se();
    for (let n = b.ue(); n > 0; n--) b.se();
  }
  b.ue();
  b.read(1);
  b.ue();
  b.ue();
  if (!b.read(1)) b.read(1);
  b.read(1);
  if (b.read(1)) for (let i = 0; i < 4; i++) b.ue();
  if (!b.read(1)) return nal;
  if (b.read(1) && b.read(8) === 255) b.read(32);
  if (b.read(1)) b.read(1);
  if (!b.read(1)) return nal;
  b.read(4);
  if (!b.read(1)) return nal;
  b.read(8);
  const at = b.at;
  if (b.read(8) !== 13) return nal;
  b.at = at;
  b.write(8, 1);
  const out = [];
  for (const one of bytes) {
    if (one <= 3 && out.length > 1 && out.at(-1) === 0 && out.at(-2) === 0) out.push(3);
    out.push(one);
  }
  return Uint8Array.from(out);
}
/** The same for what a file says of its H.264 (`avcC`). */
export function avc709(description) {
  const from =
    description instanceof ArrayBuffer
      ? new Uint8Array(description)
      : new Uint8Array(description.buffer, description.byteOffset, description.byteLength);
  if (from[0] !== 1) return from;
  const out = [...from.subarray(0, 6)];
  let at = 6;
  for (let n = from[5] & 31; n > 0; n--) {
    const long = from[at] * 256 + from[at + 1];
    const now = sps709(from.subarray(at + 2, at + 2 + long));
    out.push(now.length >> 8, now.length & 255, ...now);
    at += 2 + long;
  }
  return Uint8Array.from([...out, ...from.subarray(at)]);
}
/** What the encoder says of its pictures, with the colours by their right name. */
export function named709(meta) {
  const config = meta?.decoderConfig;
  if (!config) return meta;
  return {
    ...meta,
    decoderConfig: {
      ...config,
      ...(config.description && /^avc1/.test(config.codec) ? { description: avc709(config.description) } : {}),
      colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
    },
  };
}
