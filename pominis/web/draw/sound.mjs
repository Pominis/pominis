/**
 * A film's sound, piece after piece: each clip decoded, brought to our rate, turned round, at its speed with its pitch kept, with its volume over time and its
 * fades, laid at its place and put through OpenFilm's own limiter: what mixGraph (media-tools.mjs) has ffmpeg do in an export, in the same order and
 * to the same points.
 */
import * as MB from './mediabunny.min.mjs';
import { Bus, RATE } from '../../../packages/openfilm/src/sound-engine.mjs';
import { levelOf } from '../../../packages/openfilm/src/media-tools.mjs';
import { selectionClips } from '../../../plugins/film/lib/render-ranges.mjs';
import { Loud } from './loud.mjs';
import { Rate, Tempo } from './stretch.mjs';

const BLOCK = RATE / 2;
/** What the film's page says of its sounds as clips of the mix: `soundSources` of theirs, without its look at the disk. */
export function sources(sounds) {
  return sounds
    .map((c) => {
      const speed = c.speed ?? 1;
      const from = c.from ?? 0;
      const fades = Array.isArray(c.fade) && c.to != null && (c.fade[0] > 0 || c.fade[1] > 0);
      const levels = Array.isArray(c.levels) && c.levels.length ? c.levels : null;
      return {
        src: c.src,
        stream: c.stream ?? 1,
        at: c.at ?? 0,
        from,
        to: c.to ?? undefined,
        volume: c.volume ?? 1,
        speed,
        reverse: c.reverse === true,
        ...(fades || levels
          ? {
              fade: {
                in: fades ? c.fade[0] : 0,
                out: fades ? c.fade[1] : 0,
                length: c.to != null ? (c.to - from) / speed : Infinity,
                skip: 0,
                ...(levels ? { levels } : {}),
              },
            }
          : {}),
      };
    })
    .filter((c) => c.to === undefined || (c.to - c.from) / c.speed >= 1 / RATE);
}
export const gainOf = ({ volume, fade }) => {
  if (!fade || !(fade.in > 0 || fade.out > 0 || fade.levels?.length)) return null;
  return (s) => {
    const u = s + fade.skip;
    let g = 1;
    if (fade.in > 0) g = Math.min(1, u / fade.in);
    if (fade.out > 0) g *= Math.min(1, (fade.length - u) / fade.out);
    return volume * Math.max(0, Math.min(1, g)) * levelOf(fade.levels, u);
  };
};
const two = (sample) => {
  const { numberOfChannels: ch, numberOfFrames: n } = sample;
  const plane = (at) => {
    const one = new Float32Array(n);
    sample.copyTo(one, { planeIndex: at, format: 'f32-planar' });
    return one;
  };
  if (ch === 1) {
    const one = plane(0);
    return [one, one];
  }
  if (ch === 2) return [plane(0), plane(1)];
  /* more than two: the middle to both sides, the back at its share, as ffmpeg folds 5.1 (front, front, middle, low, back, back) */
  const [l, r, c, , bl, br] = Array.from({ length: Math.min(6, ch) }, (_, i) => plane(i));
  const k = 0.7071;
  const whole = 1 + (c ? k : 0) + (bl ? k : 0);
  for (let i = 0; i < n; i++) {
    l[i] = (l[i] + (c ? c[i] * k : 0) + (bl ? bl[i] * k : 0)) / whole;
    r[i] = (r[i] + (c ? c[i] * k : 0) + (br ? br[i] * k : 0)) / whole;
  }
  return [l, r];
};
const leads = new Map();
/** An MP3 begins and ends with what its encoder has put there, and says how much (LAME's note in its first frame); a browser's decoder adds 529 points of its own. { skip, long }: seconds, as ffmpeg and every player take them off. */
export function edges(href) {
  if (!leads.has(href))
    leads.set(
      href,
      (async () => {
        const part = async (from, long) =>
          new Uint8Array(await (await fetch(href, { headers: { range: `bytes=${from}-${from + long - 1}` } })).arrayBuffer());
        const head = await part(0, 10);
        const from =
          head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33
            ? 10 + ((head[6] & 127) << 21) + ((head[7] & 127) << 14) + ((head[8] & 127) << 7) + (head[9] & 127)
            : 0;
        const first = await part(from, 512);
        const text = String.fromCharCode(...first);
        const at = Math.max(text.indexOf('Info'), text.indexOf('Xing'));
        if (first[0] !== 0xff || at < 0 || at > 40 || !/^(LAME|Lav[cf]|L3\.9)/.test(text.slice(at + 120, at + 125))) return { skip: 0 };
        const [a, b, c] = first.subarray(at + 141, at + 144);
        const [delay, pad] = [(a << 4) | (b >> 4), ((b & 15) << 8) | c];
        const frames = first[at + 7] & 1 ? new DataView(first.buffer, at + 8, 4).getUint32(0) : 0;
        const [each, rate] = [
          first[1] & 8 ? 1152 : 576,
          (first[1] & 8 ? [44100, 48000, 32000] : [22050, 24000, 16000])[(first[2] >> 2) & 3],
        ];
        return { skip: (delay + 529) / rate, ...(frames ? { long: (frames * each - delay - pad) / rate } : {}) };
      })().catch(() => ({ skip: 0 })),
    );
  return leads.get(href);
}
/** The points of a track from `from` to `to` without a gap: silence where the file says nothing, nothing said twice. */
export async function* points(track, from, to, href = null) {
  const rate = await track.getSampleRate();
  if (href && (await track.getCodec()) === 'mp3') {
    const { skip, long } = await edges(href);
    to = to === undefined ? long && long + skip : to + skip;
    from += skip;
  }
  const last = to === undefined ? Infinity : Math.round((to - from) * rate);
  let at = 0;
  for await (const sample of new MB.AudioSampleSink(track).samples(Math.max(0, from - 0.06), to === undefined ? Infinity : to)) {
    let start = Math.round((sample.timestamp - from) * rate);
    /* a point of rounding is no gap */
    if (Math.abs(start - at) <= 2 && at > 0) start = at;
    const both = two(sample);
    const n = both[0].length;
    sample.close();
    const skip = Math.max(0, at - start);
    const stop = Math.min(n, last - start);
    if (skip >= stop) continue;
    if (start > at) yield [new Float32Array(Math.min(start, last) - at), new Float32Array(Math.min(start, last) - at)];
    yield skip || stop < n ? both.map((one) => one.subarray(skip, stop)) : both;
    at = start + stop;
    if (at >= last) break;
  }
  if (Number.isFinite(last) && at < last) yield [new Float32Array(last - at), new Float32Array(last - at)];
}
/** A clip's sound at our rate and at its speed, from its first point on. */
export async function* prepared(track, c, href) {
  const rate = await track.getSampleRate();
  let from = points(track, c.from, c.to, href);
  if (c.reverse) {
    const all = [];
    for await (const one of from) all.push(one);
    from = all.reverse().map((pair) => pair.map((one) => Float32Array.from(one).reverse()));
  }
  const steps = [...(rate === RATE ? [] : [new Rate(rate, RATE)]), ...(Math.abs(c.speed - 1) < 1e-6 ? [] : [new Tempo(c.speed)])];
  if (!steps.length) return yield* from;
  const none = () => [new Float32Array(0), new Float32Array(0)];
  for await (let one of from) {
    for (const step of steps) one = step.push(one);
    if (one[0].length) yield one;
  }
  for (let k = 0; k < steps.length; k++) {
    let one = steps[k].push(none(), true);
    for (const step of steps.slice(k + 1)) one = step.push(one);
    if (one[0].length) yield one;
  }
}
/** All clips summed, half a second at a time, before the limiter. */
async function* summed(clips, frames, input) {
  const waiting = clips
    .map((c) => ({
      c,
      start: Math.round(c.at * RATE),
      stop: c.to === undefined ? Infinity : Math.round((c.at + (c.to - c.from) / c.speed) * RATE),
      gain: gainOf(c),
    }))
    .sort((a, b) => a.start - b.start);
  let open = [];
  for (let at = 0; at < frames; at += BLOCK) {
    const n = Math.min(BLOCK, frames - at);
    const out = [new Float32Array(n), new Float32Array(n)];
    while (waiting.length && waiting[0].start < at + n) open.push(waiting.shift());
    for (const one of open) {
      if (!one.it) {
        one.file = input(one.c.src);
        const tracks = await one.file.getAudioTracks();
        const track = tracks[one.c.stream - 1];
        one.it = track ? prepared(track, one.c, one.file.href) : [][Symbol.iterator]();
        one.at = one.start;
        one.rest = null;
      }
      while (one.at < Math.min(at + n, one.stop)) {
        if (!one.rest) {
          const next = await one.it.next();
          if (next.done) {
            one.at = Infinity;
            break;
          }
          one.rest = next.value;
        }
        const [l, r] = one.rest;
        const many = Math.min(l.length, at + n - one.at, one.stop - one.at);
        const to = one.at - at;
        const u = one.at - one.start;
        const { volume } = one.c;
        for (let i = 0; i < many; i++) {
          const g = one.gain ? one.gain((u + i) / RATE) : volume;
          out[0][to + i] += l[i] * g;
          out[1][to + i] += r[i] * g;
        }
        one.at += many;
        one.rest = many < l.length ? one.rest.map((x) => x.subarray(many)) : null;
      }
      if (one.at >= one.stop || one.at === Infinity) {
        one.over = true;
        await one.it.return?.();
        one.file.dispose();
      }
    }
    open = open.filter((one) => !one.over);
    yield out;
  }
  for (const one of open) {
    await one.it.return?.();
    one.file.dispose();
  }
}
/** Through the limiter, which is behind by its latency: what comes out late is laid back. */
async function* limited(from, frames, options) {
  const bus = new Bus({ rate: RATE, ...options });
  let skip = bus.latency;
  let given = 0;
  const run = (pair) => {
    const out = [new Float32Array(pair[0].length), new Float32Array(pair[0].length)];
    bus.process(pair[0], pair[1], out[0], out[1]);
    const cut = Math.min(skip, out[0].length);
    skip -= cut;
    const part = out.map((one) => one.subarray(cut, Math.min(one.length, cut + frames - given)));
    given += part[0].length;
    return part;
  };
  for await (const one of from) yield run(one);
  while (given < frames) yield run([new Float32Array(4096), new Float32Array(4096)]);
}
/** The film's sound in pieces { at, left, right }. `spans`: what of the film is wanted; `loudness`: brought to it as OpenFilm does (loudness.mjs). */
export async function* mixed({ sounds, spans, seconds, loudness, input, say = () => {} }) {
  const frames = Math.round(seconds * RATE);
  const clips = selectionClips(sources(sounds), spans).map((c) => ({ ...c, src: c.src }));
  const once = (options) => limited(summed(clips, frames, input), frames, options);
  let options = {};
  if (loudness != null) {
    say('loudness');
    const measure = async (from) => {
      const loud = new Loud();
      for await (const one of from) loud.push(one);
      return loud.said();
    };
    const before = await measure(summed(clips, frames, input));
    if (Number.isFinite(before.lufs)) {
      let gain = loudness - before.lufs;
      let ceiling = -2;
      for (let n = 0; n < 3; n++) {
        options = { gainDb: Number(gain.toFixed(2)), ceilingDb: ceiling };
        const after = await measure(once(options));
        if (Math.abs(after.lufs - loudness) <= 0.5 && after.peak <= -1.5) break;
        gain += loudness - after.lufs;
        if (after.peak > -1.5) ceiling -= after.peak + 1.5 + 0.1;
      }
    }
  }
  let at = 0;
  for await (const [l, r] of once(options)) {
    if (!l.length) continue;
    yield { at, left: l, right: r };
    at += l.length;
  }
}
