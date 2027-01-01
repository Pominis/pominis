/**
 * What a tab does for the Studio without a page of a film, in the words of ../tab/tools.mjs `plan`: single pictures, strips of a clip, sounds measured and made as loud
 * as they are to be, clips made small, plain or with another sound. Each gives its file to the list of works, and its measures as ffmpeg would have printed them.
 */
import * as MB from './mediabunny.min.mjs';
import { gif } from './gif.mjs';
import { Bus, RATE } from '../../../packages/openfilm/src/sound-engine.mjs';
import { AT, post } from './desk.mjs';
import { Pictures, settings } from './pictures.mjs';
import { Voice, named709 } from './coders.mjs';
import { Loud } from './loud.mjs';
import { points } from './sound.mjs';
import { Rate } from './stretch.mjs';
import { target } from './store.mjs';

const url = (id) => new URL(`${AT}${id}/file/0`, location.href).href;
const open = (id) => Object.assign(new MB.Input({ source: new MB.UrlSource(url(id)), formats: MB.ALL_FORMATS }), { href: url(id) });

/* ── sizes, as ffmpeg's filters say them ── */
const FN = {
  if: (a, b, c = 0) => (a ? b : c),
  gte: (a, b) => Number(a >= b),
  gt: (a, b) => Number(a > b),
  lte: (a, b) => Number(a <= b),
  lt: (a, b) => Number(a < b),
  min: Math.min,
  max: Math.max,
  trunc: Math.trunc,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  abs: Math.abs,
};
/** A sum in ffmpeg's words, with what is known by name. */
export function sum(text, known) {
  const signs = String(text).match(/\d+(?:\.\d+)?|[a-z_]\w*|[-+*/(),]/gi) ?? [];
  let at = 0;
  const first = () => {
    const one = signs[at++];
    if (one === '-') return -first();
    if (one === '+') return first();
    if (one === '(') {
      const v = plus();
      at += 1;
      return v;
    }
    if (/^\d/.test(one)) return Number(one);
    if (signs[at] === '(') {
      if (!(one in FN)) throw new Error(`nobody here knows ${one}()`);
      at += 1;
      const all = [plus()];
      while (signs[at] === ',') {
        at += 1;
        all.push(plus());
      }
      at += 1;
      return FN[one](...all);
    }
    if (!(one in known)) throw new Error(`nobody here knows ${one}`);
    return known[one];
  };
  const times = () => {
    let v = first();
    while (signs[at] === '*' || signs[at] === '/') v = signs[at++] === '*' ? v * first() : v / first();
    return v;
  };
  const plus = () => {
    let v = times();
    while (signs[at] === '+' || signs[at] === '-') v = signs[at++] === '+' ? v + times() : v - times();
    return v;
  };
  return plus();
}
/** What a chain of filters makes of a picture of w × h: { cut: [x, y, w, h] of it, size: [w, h] }. */
export function sized(filters, w, h) {
  let cut = [0, 0, w, h];
  let size = [w, h];
  for (const { name, args } of filters) {
    const [iw, ih] = size;
    const known = { iw, ih, in_w: iw, in_h: ih, a: iw / ih, dar: iw / ih, sar: 1 };
    if (name === 'scale') {
      let nw = Math.trunc(sum(args.w ?? args.width ?? args['0'] ?? 'iw', known));
      let nh = Math.trunc(sum(args.h ?? args.height ?? args['1'] ?? 'ih', known));
      const whole = (v, by) => (by > 1 ? Math.round(v / by) * by : Math.round(v));
      if (args.force_original_aspect_ratio === 'decrease' || args.force_original_aspect_ratio === 'increase') {
        const k = Math[args.force_original_aspect_ratio === 'decrease' ? 'min' : 'max'](nw / iw, nh / ih);
        [nw, nh] = [Math.round(iw * k), Math.round(ih * k)];
      } else if (nw < 0 && nh < 0) [nw, nh] = [iw, ih];
      else if (nw <= 0) nw = nw === 0 ? iw : whole((nh * iw) / ih, -nw);
      else if (nh <= 0) nh = nh === 0 ? ih : whole((nw * ih) / iw, -nh);
      size = [Math.max(1, nw), Math.max(1, nh)];
    } else if (name === 'crop') {
      const cw = 2 * Math.floor(Math.min(iw, sum(args.w ?? args.out_w ?? args['0'] ?? 'iw', known)) / 2);
      const ch = 2 * Math.floor(Math.min(ih, sum(args.h ?? args.out_h ?? args['1'] ?? 'ih', known)) / 2);
      const more = { ...known, ow: cw, oh: ch, out_w: cw, out_h: ch };
      const x = Math.max(0, Math.min(iw - cw, sum(args.x ?? args['2'] ?? '(iw-ow)/2', more)));
      const y = Math.max(0, Math.min(ih - ch, sum(args.y ?? args['3'] ?? '(ih-oh)/2', more)));
      const [kx, ky] = [cut[2] / iw, cut[3] / ih];
      cut = [cut[0] + x * kx, cut[1] + y * ky, cw * kx, ch * ky];
      size = [cw, ch];
    }
  }
  return { cut, size };
}
/** A picture or a frame of a clip brought to a size, small steps at a time, so that fine lines stay lines. */
function brought(draw, w, h, { cut, size }) {
  let from = new OffscreenCanvas(Math.max(1, Math.round(cut[2])), Math.max(1, Math.round(cut[3])));
  let ctx = from.getContext('2d', { willReadFrequently: false });
  draw(ctx, -cut[0] * (from.width / cut[2]), -cut[1] * (from.height / cut[3]), w * (from.width / cut[2]), h * (from.height / cut[3]));
  for (;;) {
    const next = [Math.max(size[0], Math.ceil(from.width / 2)), Math.max(size[1], Math.ceil(from.height / 2))];
    if (from.width === size[0] && from.height === size[1]) return from;
    const to = new OffscreenCanvas(from.width > size[0] * 2 ? next[0] : size[0], from.height > size[1] * 2 ? next[1] : size[1]);
    ctx = to.getContext('2d', { willReadFrequently: false });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, to.width, to.height);
    from = to;
  }
}
/** ffmpeg's number for a JPEG (2 the best, 31 the worst) as a browser's. */
const jpeg = (q) => (Number.isNaN(q) ? 0.8 : Math.max(0.4, Math.min(0.95, 1.0 - q * 0.062)));
async function kindOf(id) {
  const bytes = new Uint8Array(await (await fetch(url(id), { headers: { range: 'bytes=0-15' } })).arrayBuffer());
  const text = String.fromCharCode(...bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (text.startsWith('\x89PNG')) return 'image/png';
  if (text.startsWith('GIF8')) return 'image/gif';
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'image/webp';
  if (text.slice(4, 12) === 'ftypavif') return 'image/avif';
  if (/^\s*<(\?xml|svg)/.test(text)) return 'image/svg+xml';
  return null;
}

/** Plain numbers go to the Studio packed: they are the largest of what is sent. */
async function packed(id, at, bytes) {
  const small = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
  return post(`${id}/out?at=${at}&packed`, new Uint8Array(small));
}
async function picture({ id, spec }) {
  const kind = await kindOf(id);
  let canvas;
  if (kind) {
    const blob = new Blob([await (await fetch(url(id))).arrayBuffer()], { type: kind });
    const map = await createImageBitmap(blob, {
      imageOrientation: spec.input.upright ? 'from-image' : 'none',
      colorSpaceConversion: 'default',
    });
    canvas = brought((ctx, x, y, w, h) => ctx.drawImage(map, x, y, w, h), map.width, map.height, sized(spec.vf, map.width, map.height));
    map.close();
  } else {
    const file = open(id);
    try {
      const track = await file.getPrimaryVideoTrack();
      if (!track) throw new Error('the file has no picture');
      const sink = new MB.VideoSampleSink(track);
      const start = Math.max(0, await track.getFirstTimestamp());
      let sample = null;
      if (spec.last || spec.input.sseof !== null) sample = await sink.getSample((await track.computeDuration()) + 1);
      else {
        /* ffmpeg gives the first picture that begins at the moment asked for, or later */
        const at = Math.max(start, spec.input.ss ?? 0);
        sample = await sink.getSample(at);
        if (!sample) sample = await sink.getSample(start);
        else if (sample.timestamp < at - 1e-4) {
          const later = await sink.getSample(sample.timestamp + sample.duration + 1e-4);
          if (later && later.timestamp > sample.timestamp) {
            sample.close();
            sample = later;
          } else later?.close();
        }
      }
      if (!sample) throw new Error('no picture came out');
      canvas = brought(
        (ctx, x, y, w, h) => sample.draw(ctx, x, y, w, h),
        sample.displayWidth,
        sample.displayHeight,
        sized(spec.vf, sample.displayWidth, sample.displayHeight),
      );
      sample.close();
    } finally {
      file.dispose();
    }
  }
  let bytes;
  if (/^(rgb24|bgr24|rgba|gray)$/.test(spec.as)) {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const n = canvas.width * canvas.height;
    const by = { rgba: 4, gray: 1 }[spec.as] ?? 3;
    bytes = new Uint8Array(n * by);
    for (let i = 0; i < n; i++) {
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      if (by === 1) bytes[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      else if (by === 4) bytes.set([r, g, b, data[i * 4 + 3]], i * 4);
      else bytes.set(spec.as === 'bgr24' ? [b, g, r] : [r, g, b], i * 3);
    }
  } else if (spec.as === 'jpeg') {
    /* a JPEG has no glass: what is clear is black, as ffmpeg has it */
    const solid = new OffscreenCanvas(canvas.width, canvas.height);
    const ctx = solid.getContext('2d', { alpha: false });
    ctx.fillRect(0, 0, solid.width, solid.height);
    ctx.drawImage(canvas, 0, 0);
    bytes = new Uint8Array(await (await solid.convertToBlob({ type: 'image/jpeg', quality: jpeg(spec.quality) })).arrayBuffer());
  } else
    bytes = new Uint8Array(
      await (
        await canvas.convertToBlob({
          type: `image/${spec.as}`,
          ...(spec.as === 'webp' ? { quality: Number.isNaN(spec.quality) ? 0.8 : spec.quality / 100 } : {}),
        })
      ).arrayBuffer(),
    );
  await (/^(rgb24|bgr24|rgba|gray)$/.test(spec.as) ? packed(id, 0, bytes) : post(`${id}/out?at=0`, bytes));
  return { width: canvas.width, height: canvas.height };
}

/** Pictures of a clip in a grid, and when each was: the clip's key pictures or all of them, chosen by number or by the time between. */
async function strip({ id, spec }) {
  const file = open(id);
  try {
    const track = await file.getPrimaryVideoTrack();
    if (!track) throw new Error('the file has no picture');
    const packets = new MB.EncodedPacketSink(track);
    const times = [];
    if (spec.keys)
      for (
        let one = await packets.getFirstPacket({ metadataOnly: true });
        one;
        one = await packets.getNextKeyPacket(one, { metadataOnly: true })
      )
        times.push(one.timestamp);
    else for await (const one of packets.packets(undefined, undefined, { metadataOnly: true })) times.push(one.timestamp);
    /* what stands before the clip's own beginning (an edit list) is not seen */
    const shown = times.filter((t) => t > -1e-4).sort((a, b) => a - b);
    const numbers = [...spec.select.matchAll(/eq\(n,(\d+)\)/g)].map((one) => Number(one[1]));
    const [, gap] = /gte\(t-prev_selected_t,([\d.]+)\)/.exec(spec.select) ?? [];
    let last = null;
    const [cols, rows] = spec.grid.split('x').map(Number);
    const chosen = shown
      .filter((t, n) => {
        if (numbers.length) return numbers.includes(n);
        if (gap && last !== null && t - last < Number(gap)) return false;
        last = t;
        return true;
      })
      .slice(0, cols * rows);
    if (!chosen.length) throw new Error('no picture came out');
    const w = Number(spec.size['0'] ?? spec.size.w);
    const h = Number(spec.size['1'] ?? spec.size.h);
    const grid = new OffscreenCanvas(cols * w, rows * h);
    const ctx = grid.getContext('2d', { alpha: false });
    ctx.imageSmoothingQuality = 'high';
    ctx.fillRect(0, 0, grid.width, grid.height);
    const start = shown[0];
    let n = 0;
    const words = [];
    for await (const sample of new MB.VideoSampleSink(track).samplesAtTimestamps(chosen)) {
      if (sample) {
        sample.draw(ctx, (n % cols) * w, Math.floor(n / cols) * h, w, h);
        sample.close();
      }
      words.push(
        `[Parsed_showinfo_1 @ 0x0] n:${n} pts:${Math.round((chosen[n] - start) * 1e6)} pts_time:${Number(chosen[n].toFixed(6))} \n`,
      );
      n += 1;
    }
    await post(
      `${id}/out?at=0`,
      new Uint8Array(await (await grid.convertToBlob({ type: 'image/jpeg', quality: jpeg(spec.quality) })).arrayBuffer()),
    );
    return { words: words.join('') };
  } finally {
    file.dispose();
  }
}

/* ── sound ── */
const empty = () => [new Float32Array(0), new Float32Array(0)];
/** The same done to both sides; a sound of one side (the same piece twice) stays one. */
const both = (pair, run) => {
  const left = run(pair[0], 0);
  return [left, pair[1] === pair[0] ? left : run(pair[1], 1)];
};
class Cut {
  constructor(from, to) {
    Object.assign(this, { from: Math.round(from * RATE), to: to === undefined ? Infinity : Math.round(to * RATE), at: 0 });
  }
  push(pair) {
    const n = pair[0].length;
    const a = Math.max(0, Math.min(n, this.from - this.at));
    const b = Math.max(a, Math.min(n, this.to - this.at));
    this.at += n;
    return both(pair, (one) => one.subarray(a, b));
  }
}
class Filter {
  /** A plain filter of the second order (ffmpeg's `highpass`, `lowpass`: Q 0.707). */
  constructor(kind, f) {
    const w = (2 * Math.PI * f) / RATE;
    const [c, a] = [Math.cos(w), Math.sin(w) / (2 * Math.SQRT1_2)];
    const b = kind === 'highpass' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2];
    this.b = b.map((one) => one / (1 + a));
    this.a = [(-2 * c) / (1 + a), (1 - a) / (1 + a)];
    this.kept = [0, 1].map(() => [0, 0, 0, 0]);
  }
  push(pair) {
    return both(pair, (one, ch) => {
      const k = this.kept[ch];
      const out = new Float32Array(one.length);
      for (let i = 0; i < one.length; i++) {
        const y = this.b[0] * one[i] + this.b[1] * k[0] + this.b[2] * k[1] - this.a[0] * k[2] - this.a[1] * k[3];
        [k[1], k[0], k[3], k[2]] = [k[0], one[i], k[2], y];
        out[i] = y;
      }
      return out;
    });
  }
}
class Held {
  /** Peaks held under a ceiling, by the limiter OpenFilm's films go through; what it holds back at its beginning is laid back. */
  constructor(ceilingDb, gainDb = 0) {
    this.bus = new Bus({ gainDb, ceilingDb });
    this.skip = this.bus.latency;
  }
  push(pair, last = false) {
    if (pair[0].length) this.one = pair[0] === pair[1];
    const all = last ? pair.map((one) => Float32Array.from([...one, ...new Float32Array(this.bus.latency)])) : pair;
    const out = [new Float32Array(all[0].length), new Float32Array(all[0].length)];
    if (all[0].length) this.bus.process(all[0], all[1], out[0], out[1]);
    const cut = Math.min(this.skip, out[0].length);
    this.skip -= cut;
    return both(this.one ? [out[0], out[0]] : out, (one) => one.subarray(cut));
  }
}
class Gain {
  constructor(at) {
    this.at = at;
    this.n = 0;
  }
  push(pair) {
    const { n } = this;
    this.n += pair[0].length;
    return both(pair, (one) => {
      const out = new Float32Array(one.length);
      for (let i = 0; i < one.length; i++) out[i] = one[i] * this.at((n + i) / RATE);
      return out;
    });
  }
}
class Pad {
  constructor(whole, more) {
    Object.assign(this, { whole, more, n: 0 });
  }
  push(pair, last = false) {
    this.n += pair[0].length;
    if (pair[0].length) this.one = pair[0] === pair[1];
    if (!last) return pair;
    const n = Math.max(0, this.whole === undefined ? Math.round((this.more ?? 0) * RATE) : Math.round(this.whole * RATE) - this.n);
    return both(this.one ? [pair[0], pair[0]] : pair, (one) => {
      const out = new Float32Array(one.length + n);
      out.set(one);
      return out;
    });
  }
}
class Meter {
  constructor(tell) {
    Object.assign(this, { loud: new Loud(), tell });
  }
  push(pair, last = false) {
    if (pair[0].length) this.loud.push(pair);
    if (last) this.tell(this.loud);
    return pair;
  }
}
const db = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '-inf');
/** ffmpeg's filters of a sound as steps, each { push(pair, last) }; `words`: what they print. */
function steps(filters, words) {
  return filters.flatMap(({ name, args }) => {
    if (name === 'volume') {
      const text = args.volume ?? args['0'];
      const g = /dB$/i.test(text) ? 10 ** (Number.parseFloat(text) / 20) : Number.parseFloat(text);
      return [new Gain(() => g)];
    }
    if (name === 'afade') {
      const [d, st] = [Number(args.d ?? args.duration ?? 1), Number(args.st ?? args.start_time ?? 0)];
      const out = (args.t ?? args.type ?? args['0']) === 'out';
      return [new Gain((t) => Math.max(0, Math.min(1, out ? 1 - (t - st) / d : (t - st) / d)))];
    }
    if (name === 'atrim') {
      const from = Number(args.start ?? 0);
      return [
        new Cut(from, args.end !== undefined ? Number(args.end) : args.duration !== undefined ? from + Number(args.duration) : undefined),
      ];
    }
    if (name === 'apad') return [new Pad(args.whole_dur === undefined ? undefined : Number(args.whole_dur), Number(args.pad_dur ?? 0))];
    if (name === 'highpass' || name === 'lowpass') return [new Filter(name, Number(args.f ?? args.frequency ?? args['0']))];
    if (name === 'alimiter') return [new Held(20 * Math.log10(Number(args.limit ?? 1)))];
    if (name === 'ebur128')
      return [
        new Meter((loud) => {
          const { lufs, peak, threshold, range } = loud.said();
          if (args.framelog !== 'quiet')
            for (let i = 3; i < loud.hundredths.length; i++) {
              const four = (loud.hundredths[i] + loud.hundredths[i - 1] + loud.hundredths[i - 2] + loud.hundredths[i - 3]) / 4;
              words.push(
                `[Parsed_ebur128_0 @ 0x0] t: ${((i + 1) / 10).toFixed(6)} TARGET:-23 LUFS M: ${(four > 0
                  ? Math.max(-120.7, -0.691 + 10 * Math.log10(four))
                  : -120.7
                ).toFixed(1)} S:-120.7 I: ${db(lufs)} LUFS LRA: ${db(range)} LU\n`,
              );
            }
          words.push(
            `[Parsed_ebur128_0 @ 0x0] Summary:\n\n  Integrated loudness:\n    I:         ${
              Number.isFinite(lufs) ? lufs.toFixed(1) : '-70.0'
            } LUFS\n    Threshold: ${db(threshold)} LUFS\n\n  Loudness range:\n    LRA:       ${db(range)} LU\n    Threshold: ${db(
              threshold - 10,
            )} LUFS\n\n  True peak:\n    Peak:      ${db(peak)} dBFS\n`,
          );
        }),
      ];
    if (name === 'loudnorm') {
      const target = { i: Number(args.I ?? args.i ?? -24), tp: Number(args.TP ?? args.tp ?? -2) };
      const is = { i: Number(args.measured_I), tp: Number(args.measured_TP) };
      const said = (loud) => {
        const { lufs, peak, threshold, range } = loud.said();
        const gain = Number.isFinite(lufs) ? Math.min(target.i - lufs, Infinity) : 0;
        words.push(
          `[Parsed_loudnorm_0 @ 0x0] \n${JSON.stringify(
            {
              input_i: db(lufs, 2),
              input_tp: db(peak, 2),
              input_lra: range.toFixed(2),
              input_thresh: db(threshold, 2),
              output_i: db(lufs + gain, 2),
              output_tp: db(Math.min(target.tp, peak + gain), 2),
              output_lra: range.toFixed(2),
              output_thresh: db(threshold + gain, 2),
              normalization_type: 'linear',
              target_offset: '0.00',
            },
            null,
            '\t',
          )}\n`,
        );
      };
      if (!Number.isFinite(is.i)) return [new Meter(said)];
      /* one gain from beginning to end; the few peaks that stand in the way are held */
      const gain = target.i - is.i;
      return [is.tp + gain > target.tp ? new Held(target.tp, gain) : new Gain(() => 10 ** (gain / 20))];
    }
    return []; // aresample, asetpts, aformat: everything here runs at one rate, and its first point is at 0
  });
}
/** The points of a file, raw or not, at our rate. */
async function* sounded(id, spec, file) {
  const { raw } = spec.input;
  if (raw) {
    const bytes = await (await fetch(url(id))).arrayBuffer();
    const all =
      raw.format === 'f32le'
        ? new Float32Array(bytes, 0, bytes.byteLength >> 2)
        : Float32Array.from(new Int16Array(bytes, 0, bytes.byteLength >> 1), (v) => v / 32768);
    const n = Math.floor(all.length / raw.channels);
    const one = (ch) => (raw.channels === 1 ? all : Float32Array.from({ length: n }, (_, i) => all[i * raw.channels + ch]));
    const pair = raw.channels === 1 ? [all, all] : [one(0), one(1)];
    if (raw.rate === RATE) return yield pair;
    const rate = new Rate(raw.rate, RATE);
    yield rate.push(pair);
    return yield rate.push(empty(), true);
  }
  const track = (await file.getAudioTracks())[Number(spec.track ?? 0)];
  if (!track) throw new Error('Stream map matches no streams: the file has no sound');
  let from = spec.input.ss ?? 0;
  if (spec.input.sseof !== null && spec.input.sseof !== undefined) from = Math.max(0, (await track.computeDuration()) + spec.input.sseof);
  const rate = await track.getSampleRate();
  const own = rate === RATE ? null : new Rate(rate, RATE);
  for await (const pair of points(
    track,
    from,
    spec.input.t === null || spec.input.t === undefined ? undefined : from + spec.input.t,
    file.href,
  ))
    yield own ? own.push(pair) : pair;
  if (own) yield own.push(empty(), true);
}
/** Through all its filters, and through what stands behind them on the line (`-ss`, `-t`). */
async function* worked(from, all) {
  for await (let pair of from) {
    for (const step of all) pair = step.push(pair);
    if (pair[0].length) yield pair;
  }
  for (let k = 0; k < all.length; k++) {
    let pair = all[k].push(empty(), true);
    for (const step of all.slice(k + 1)) pair = step.push(pair);
    if (pair[0].length) yield pair;
  }
}
const mono = ([l, r]) => (l === r ? l : l.map((v, i) => (v + r[i]) / 2));
async function sound({ id, spec }, say) {
  const words = [];
  const file = spec.input.raw ? null : open(id);
  try {
    const track = file ? (await file.getAudioTracks())[Number(spec.track ?? 0)] : null;
    const channels = spec.channels ?? Math.min(2, file ? await track?.getNumberOfChannels() : spec.input.raw.channels) ?? 2;
    const all = steps(spec.af, words);
    if (spec.ss !== null || spec.t !== null) all.push(new Cut(spec.ss ?? 0, spec.t === null ? undefined : (spec.ss ?? 0) + spec.t));
    const from = worked(sounded(id, spec, file), all);
    if (spec.as === 'null') {
      let n = 0;
      for await (const pair of from) n += pair[0].length;
      return { words: words.join(''), nothing: true, seconds: n / RATE };
    }
    if (spec.as === 'aac') return { ...(await aac(id, spec, from, channels)), words: words.join('') };
    /* plain numbers: to a pipe, or as a WAV */
    const rate = spec.rate ?? RATE;
    const own = rate === RATE ? null : new Rate(RATE, rate);
    const parts = [];
    let long = 0;
    let at = spec.as === 'wav' ? 44 : 0;
    const write = async (last) => {
      if (!long || (!last && long < 4 << 20)) return;
      const whole = new Uint8Array(long);
      let k = 0;
      for (const one of parts.splice(0)) {
        whole.set(one, k);
        k += one.length;
      }
      await (spec.as === 'wav' ? post(`${id}/out?at=${at}`, whole) : packed(id, at, whole));
      at += long;
      long = 0;
    };
    const lay = (pair) => {
      const n = pair[0].length;
      if (!n) return;
      const flat = channels === 1 ? mono(pair) : Float32Array.from({ length: n * 2 }, (_, i) => pair[i & 1][i >> 1]);
      const out = spec.as === 'f32le' ? flat : Int16Array.from(flat, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32768))));
      const bytes = new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
      parts.push(bytes);
      long += bytes.length;
    };
    for await (const pair of from) {
      lay(own ? own.push(pair) : pair);
      await write(false);
      say({});
    }
    if (own) lay(own.push(empty(), true));
    await write(true);
    if (spec.as === 'wav') {
      const head = new DataView(new ArrayBuffer(44));
      const text = (where, what) => [...what].forEach((one, i) => head.setUint8(where + i, one.charCodeAt(0)));
      text(0, 'RIFF');
      head.setUint32(4, at - 8, true);
      text(8, 'WAVEfmt ');
      head.setUint32(16, 16, true);
      head.setUint16(20, 1, true);
      head.setUint16(22, channels, true);
      head.setUint32(24, rate, true);
      head.setUint32(28, rate * channels * 2, true);
      head.setUint16(32, channels * 2, true);
      head.setUint16(34, 16, true);
      text(36, 'data');
      head.setUint32(40, at - 44, true);
      await post(`${id}/out?at=0`, new Uint8Array(head.buffer));
    } else if (at === 0) await post(`${id}/out?at=0`, new Uint8Array(0));
    return { words: words.join('') };
  } finally {
    file?.dispose();
  }
}
/** Tags that have to stay with a file (that an AI made it, whose it is): `-metadata name=value`. */
const tags = (metadata = []) => {
  if (!metadata.length) return null;
  const all = Object.fromEntries(metadata.map((one) => [one.slice(0, one.indexOf('=')), one.slice(one.indexOf('=') + 1)]));
  const { title, ...raw } = all;
  return { ...(title ? { title } : {}), ...(Object.keys(raw).length ? { raw } : {}) };
};
async function aac(id, spec, from, channels) {
  const all = [];
  let n = 0;
  for await (const pair of from) {
    all.push(pair);
    n += pair[0].length;
  }
  const out = target(id, 'mp4', 'in-memory');
  const source = new MB.EncodedAudioPacketSource('aac');
  out.output.addAudioTrack(source);
  if (tags(spec.metadata)) out.output.setMetadataTags(tags(spec.metadata));
  await out.output.start();
  const voice = await new Voice(source, { codec: 'aac', bitrate: spec.bitrate ?? 128000, seconds: n / RATE, channels }).open();
  let at = 0;
  for (const pair of all) {
    if (channels === 1) await voice.add(at, mono(pair));
    else await voice.add(at, pair[0], pair[1]);
    at += pair[0].length;
  }
  await voice.end();
  await out.finish();
  return { seconds: n / RATE };
}
/** The sound of a clip as a file of its own, as it is. */
async function soundcopy({ id }) {
  const file = open(id);
  try {
    const track = await file.getPrimaryAudioTrack();
    if (!track) throw new Error('Stream map matches no streams: the file has no sound');
    const out = target(id, 'mp4', 'in-memory');
    const codec = await track.getCodec();
    const source = new MB.EncodedAudioPacketSource(codec);
    out.output.addAudioTrack(source);
    await out.output.start();
    const meta = { decoderConfig: await track.getDecoderConfig() };
    for await (const one of new MB.EncodedPacketSink(track).packets()) await source.add(one, meta);
    await out.finish();
    return {};
  } finally {
    file.dispose();
  }
}

/* ── clips ── */
async function clip({ id, spec }, say) {
  const file = open(id);
  const words = [];
  try {
    const video = await file.getPrimaryVideoTrack();
    if (!video) throw new Error('Stream map matches no streams: the file has no video');
    const sounds = await file.getAudioTracks();
    const heard = spec.audio ? sounds[Number(spec.track ?? 0)] ?? null : null;
    const seconds = await file.computeDuration();
    const begin = spec.from ?? 0;
    const stats = await video.computePacketStats();
    const fps = stats.averagePacketRate || 30;
    const out = target(id, 'mp4', seconds > 120 ? 'reserve' : 'in-memory');
    const count = stats.packetCount;
    let write;
    let copy = spec.copy;
    const codec = await video.getCodec();
    if (copy) {
      const source = new MB.EncodedVideoPacketSource(codec);
      out.output.addVideoTrack(source, { maximumPacketCount: count + 8, rotation: await video.getRotation() });
      write = async () => {
        const meta = { decoderConfig: await video.getDecoderConfig() };
        for await (const one of new MB.EncodedPacketSink(video).packets()) await source.add(one, meta);
      };
    } else {
      const [w, h] = [await video.getDisplayWidth(), await video.getDisplayHeight()];
      const how = sized(spec.vf, w, h);
      const size = { w: how.size[0] - (how.size[0] % 2), h: how.size[1] - (how.size[1] % 2) };
      const cap = spec.vf.find((one) => one.name === 'fps')?.args['0'];
      const each = spec.crf >= 26 ? 0.045 : spec.crf >= 22 ? 0.075 : spec.crf >= 17 ? 0.15 : 0.18;
      const bits = Math.round(
        Math.min(spec.most ?? 60e6, Math.max(400e3, size.w * size.h * Math.min(fps, cap ? Number(cap) : fps) * each)),
      );
      const source = new MB.EncodedVideoPacketSource('avc');
      out.output.addVideoTrack(source, { maximumPacketCount: count + 8 });
      const config = await settings({ codec: 'avc', size, bits }, fps);
      write = async () => {
        const canvas = new OffscreenCanvas(size.w, size.h);
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.imageSmoothingQuality = 'high';
        const coder = new Pictures({
          config,
          source,
          fps,
          each: Math.max(1, Math.round(spec.gop ?? fps * 2)),
          named: spec.srgb ? (meta) => meta : named709,
        });
        const [kx, ky] = [size.w / how.cut[2], size.h / how.cut[3]];
        let n = 0;
        let told = 0;
        let last = -Infinity;
        for await (const sample of new MB.VideoSampleSink(video).samples(begin)) {
          const at = sample.timestamp - begin;
          if (at < -1e-4) {
            sample.close();
            continue;
          }
          if (cap && at - last < 1 / Number(cap) - 0.004) {
            sample.close();
            continue;
          }
          last = at;
          sample.draw(ctx, -how.cut[0] * kx, -how.cut[1] * ky, w * kx, h * ky);
          const long = sample.duration;
          sample.close();
          await coder.at(canvas, n, Math.max(0, at), long);
          n += 1;
          if (performance.now() - told > 700) {
            told = performance.now();
            say({ part: Math.min(0.99, at / seconds), said: { seconds: at } });
          }
        }
        await coder.end(n);
      };
    }
    let voiced = null;
    if (spec.audio && (heard || spec.silent !== null)) {
      const channels = spec.channels ?? (heard ? Math.min(2, await heard.getNumberOfChannels()) : 2);
      if (spec.audioCopy && heard) {
        const source = new MB.EncodedAudioPacketSource(await heard.getCodec());
        out.output.addAudioTrack(source, { maximumPacketCount: Math.ceil(seconds * 100) + 512 });
        voiced = async () => {
          const meta = { decoderConfig: await heard.getDecoderConfig() };
          for await (const one of new MB.EncodedPacketSink(heard).packets()) await source.add(one, meta);
        };
      } else {
        const source = new MB.EncodedAudioPacketSource('aac');
        out.output.addAudioTrack(source, { maximumPacketCount: Math.ceil((seconds * RATE) / 1024) + 64 });
        voiced = async () => {
          const input = {
            input: {
              ...(spec.input ?? {}),
              ss: spec.soundFrom ?? spec.input?.ss ?? null,
              t: spec.input?.t ?? null,
              sseof: null,
              raw: null,
            },
            track: spec.track,
          };
          const from = heard
            ? worked(sounded(id, input, file), steps(spec.af ?? [], words))
            : [[new Float32Array(Math.round(spec.silent * RATE)), new Float32Array(Math.round(spec.silent * RATE))]];
          const long = heard ? (await heard.computeDuration()) - begin : spec.silent;
          const last = spec.af?.findLast((one) => one.name === 'atrim')?.args.duration;
          const voice = await new Voice(source, {
            codec: 'aac',
            bitrate: spec.bitrate ?? 160000,
            seconds: last ? Number(last) : long,
            channels,
          }).open();
          let at = 0;
          for await (const pair of from) {
            if (channels === 1) await voice.add(at, mono(pair));
            else await voice.add(at, pair[0], pair[1]);
            at += pair[0].length;
          }
          await voice.end();
        };
      }
    }
    if (tags(spec.metadata)) out.output.setMetadataTags(tags(spec.metadata));
    await out.output.start();
    /* picture and sound beside one another: the file is written as they come */
    await Promise.all([write(), voiced?.()]);
    await out.finish();
    return { words: words.join(''), seconds };
  } finally {
    file.dispose();
  }
}

const KINDS = { picture, strip, sound, soundcopy, clip, gif };
export async function media(work, say) {
  const run = KINDS[work.kind];
  if (!run) throw new Error(`nobody here does ${work.kind}`);
  return run(work, say);
}
