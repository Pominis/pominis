/**
 * What comes in as a sound is measured once and made as loud as it is to be, so that Play, Cut and the package only have to play it: how long,
 * how loud, silence at its ends, how high a voice is. (pack/media.mjs `evened`: voices are about as loud as each other, and nothing peaks above −1 dB.) The levels and the form (AAC) are the old packer's (story/media.py: voices −14 LUFS,
 * music −20 with a hundredth of a second of fade at its ends), so that it may take these files as they are. A noise is as loud as its
 * loudest moment is to be, by how lively the thing is: a cup is no bell (measured in "One Light Goes Off": −41 to −17, half of them between −26 and −18).
 * The sound of a place lies 20 to 26 dB under the voices and is one round without a seam.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { toldWrite, writeAtomic } from '../../packages/openfilm/studio/server/atomic.mjs';
import { evened } from '../../plugins/story/pack/media.mjs';

const NOTES = '.openfilm/sounds.json';
const RATE = 16000;
const PEAK = -1.5;
const LIFT = 20;
const LOUDEST = -14;
export const MUSIC = -20; // LUFS where nobody speaks; the player takes it 12 dB down under a voice (player/music.ts)
/** `lively`: 1 (barely there) to 5, as the library says it of its things; a service's noise has none and counts as 3. */
const target = (kind, seconds, lively) =>
  kind === 'tts' ? -14 : kind === 'music' ? MUSIC : kind === 'bed' ? -44 + 2 * lively : -28.5 + 1.75 * lively - (seconds < 5 ? 0 : 4);
const ffmpeg = (args) =>
  new Promise((done, fail) => {
    const run = spawn('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args]);
    const out = [];
    let said = '';
    run.stdout.on('data', (d) => out.push(d));
    run.stderr.on('data', (d) => {
      said = (said + d).slice(-400_000);
    });
    run.on('error', fail);
    run.on('close', (code) => (code ? fail(new Error(said.slice(-200))) : done({ out: Buffer.concat(out), said })));
  });

/** How high a voice is, in Hertz: the middle of what its voiced moments say; null when it has too few. */
export function pitchOf(samples, rate = RATE) {
  const step = 2;
  const n = Math.floor(samples.length / step);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i += 1) x[i] = (samples[i * step] + samples[i * step + 1]) / 2;
  const at = rate / step;
  const size = Math.round(at * 0.045);
  const [low, high] = [Math.floor(at / 420), Math.ceil(at / 62)];
  const found = [];
  let loud = 0;
  for (const v of x) loud = Math.max(loud, Math.abs(v));
  for (let from = 0; from + size + high < n; from += Math.round(at * 0.03)) {
    let own = 0;
    for (let i = 0; i < size; i += 1) own += x[from + i] ** 2;
    if (Math.sqrt(own / size) < loud * 0.08) continue;
    const score = [];
    for (let lag = low; lag <= high; lag += 1) {
      let sum = 0;
      let other = 0;
      for (let i = 0; i < size; i += 1) {
        sum += x[from + i] * x[from + i + lag];
        other += x[from + i + lag] ** 2;
      }
      score.push(sum / Math.sqrt(own * other || 1));
    }
    const best = Math.max(...score);
    if (best < 0.55) continue;
    const first = score.findIndex((one, i) => one > best * 0.9 && one >= (score[i - 1] ?? -1) && one >= (score[i + 1] ?? -1));
    if (first >= 0) found.push(at / (low + first)); // the first high one: a later one is the same sound an octave lower
  }
  if (found.length < 5) return null;
  found.sort((a, b) => a - b);
  return Math.round(found[found.length >> 1]);
}
/** Seconds of silence before and after what is heard. */
function ends(samples, rate = RATE) {
  const size = Math.round(rate / 100);
  const rows = [];
  for (let from = 0; from + size <= samples.length; from += size) {
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += samples[from + i] ** 2;
    rows.push(Math.sqrt(sum / size));
  }
  const most = Math.max(0, ...rows);
  const heard = (one) => one > Math.max(most * 0.025, 0.0012);
  const first = rows.findIndex(heard);
  if (first < 0) return { head: samples.length / rate, tail: 0, silent: true };
  return { head: first / 100, tail: (rows.length - 1 - rows.findLastIndex(heard)) / 100, silent: false };
}
export async function measure(file, { pitch = false, moments = false } = {}) {
  const { out, said } = await ffmpeg([
    '-i',
    file,
    '-map',
    '0:a:0',
    '-vn',
    '-af',
    `ebur128=peak=true:framelog=${moments ? 'info' : 'quiet'}`,
    '-ac',
    '1',
    '-ar',
    String(RATE),
    '-f',
    'f32le',
    'pipe:1',
  ]);
  const samples = new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~3)));
  const summary = said.slice(said.lastIndexOf('Summary:'));
  const number = (rule) => {
    const value = Number(rule.exec(summary)?.[1]);
    return Number.isFinite(value) ? value : null;
  };
  const lufs = number(/\bI:\s+(-?[\d.]+|-inf) LUFS/);
  const { head, tail, silent } = ends(samples);
  const each = moments
    ? [...said.matchAll(/ M:\s*(-?[\d.]+)/g)]
        .map((one) => Number(one[1]))
        .filter((one) => one > -100)
        .sort((a, b) => a - b)
    : [];
  const at = (share) => each[Math.floor((each.length - 1) * share)]; // four tenths of a second each
  return {
    seconds: Math.round((samples.length / RATE) * 1000) / 1000,
    lufs: lufs !== null && lufs > -69 ? lufs : null,
    peak: number(/\bPeak:\s+(-?[\d.]+|-inf) dBFS/),
    head,
    tail,
    silent,
    ...(pitch ? { pitch: pitchOf(samples) } : {}),
    ...(each.length ? { loudest: at(1), uneven: Math.round((at(0.97) - at(0.1)) * 10) / 10 } : {}),
  };
}

/**
 * A sound that has just come in, made as loud as its kind is to be, in place of the file it came as: { path, seconds, lufs, pitch, … }. More than a
 * third of a second of silence at the ends of a voice is cut to a breath: the story waits half a second after each line by itself. `whole`: it belongs to a
 * picture and begins with it; where its last half second is still, the line ends with the picture. `own`: somebody has made it as loud as they want it; only what is too loud goes down.
 */
export async function level(root, path, kind, { lively = 3, gain: more = 0, whole = false } = {}) {
  const from = join(root, path);
  const was = await measure(from, { pitch: kind === 'tts', moments: kind === 'sfx' });
  const to = path.replace(/\.\w+$/, '.m4a');
  if (was.silent) return { path, ...was, given: { seconds: was.seconds, lufs: was.lufs } };
  const start = whole ? 0 : kind === 'tts' && was.head > 0.35 ? was.head - 0.1 : kind === 'sfx' && was.head > 0.05 ? was.head - 0.02 : 0;
  const end =
    kind === 'tts' && whole
      ? Math.min(was.seconds, Math.max(was.seconds - was.tail + 0.05, was.seconds - 0.5))
      : kind === 'tts' && was.tail > 0.35
      ? was.seconds - was.tail + 0.15
      : was.seconds;
  /* a door is heard when it is seen to close */ const seconds = Math.round((end - start) * 1000) / 1000;
  const peak = was.peak ?? -20;
  const is = kind === 'sfx' ? was.loudest ?? null : was.lufs;
  const wanted =
    kind === 'own'
      ? Math.min(0, LOUDEST - (is ?? LOUDEST))
      : is === null
      ? (kind === 'sfx' ? -14 : -6) - peak
      : target(kind, seconds, lively) + more - is;
  const cut = start || end < was.seconds ? `atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)},asetpts=PTS-STARTPTS,` : '';
  const part = `${join(root, dirname(path))}/.${randomUUID().slice(0, 8)}.part.m4a`;
  const ringing = kind === 'music' ? `,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, seconds - 0.01).toFixed(3)}:d=0.01` : '';
  let gain = 0;
  let now = null;
  try {
    ({ gain, ...now } = await evened(
      part,
      (filters) =>
        ffmpeg([
          '-i',
          from,
          '-map',
          '0:a:0',
          '-vn',
          '-map_metadata',
          '0',
          '-af',
          `${cut}${filters.join(',')}${ringing}`,
          '-ar',
          '48000',
          '-c:a',
          'aac',
          '-b:a',
          kind === 'tts' ? '96k' : '128k',
          ...(kind === 'tts' ? ['-ac', '1'] : []),
          '-movie_timescale',
          '48000',
          '-movflags',
          '+faststart+use_metadata_tags',
          '-f',
          'mp4',
          part,
        ]),
      { lufs: is ?? peak, peak, target: (is ?? peak) + wanted, most: LIFT, squeeze: kind === 'tts' },
    ));
    for (let twice = 0; twice < 2; twice += 1) await toldWrite(join(root, to), null, { follows: false });
    /* nobody's change: an assistant's turn taken back leaves what was paid for (story.mjs `comes`) */ await rename(part, join(root, to));
    if (to !== path) await rm(from, { force: true });
  } finally {
    await rm(part, { force: true });
  }
  return {
    path: to,
    seconds,
    lufs: was.lufs === null ? null : Math.round((now.lufs ?? was.lufs + gain) * 10) / 10,
    head: start ? 0.1 : was.head,
    tail: end < was.seconds ? 0.15 : was.tail,
    silent: false,
    ...(kind === 'tts' ? { pitch: was.pitch } : {}),
    given: { seconds: was.seconds, lufs: was.lufs, head: was.head, tail: was.tail },
  };
}

/**
 * The sound of a place as one round without a seam, in place of the file it came as: what fades in and out at its ends is cut off, and the end runs
 * into the beginning (`over` seconds, both as loud as one). So its length is another one: { path, seconds, lufs }.
 */
export async function around(root, path, { lively = 1, gain: more = 0 } = {}) {
  const from = join(root, path);
  const was = await measure(from);
  if (was.silent || was.lufs === null) return { path, ...was, silent: true };
  const HZ = 48000;
  const FRAME = 1024;
  const { out } = await ffmpeg(['-i', from, '-map', '0:a:0', '-vn', '-ac', '2', '-ar', String(HZ), '-f', 'f32le', 'pipe:1']);
  const both = new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~7)));
  const count = both.length / 2;
  const size = HZ / 4;
  const rows = [];
  for (let at = 0; at + size <= count; at += size) {
    let sum = 0;
    for (let i = at * 2; i < (at + size) * 2; i += 1) sum += both[i] ** 2;
    rows.push(Math.sqrt(sum));
  }
  const middle = [...rows].sort((a, b) => a - b)[rows.length >> 1];
  const full = (one) => one > middle * 0.7;
  const start = Math.max(0, rows.findIndex(full)) * size;
  const long = Math.min(count, (rows.findLastIndex(full) + 1) * size) - start;
  const round = Math.floor((long - Math.min(HZ * 1.5, long / 6)) / FRAME) * FRAME;
  const over = long - round; // whole frames of AAC: with half of one at its end a loop ticks
  const want = target('bed', long / HZ, lively) + more;
  let gain = Math.min(want - was.lufs, PEAK - (was.peak ?? -20), LIFT);
  const loop = new Float32Array(round * 2);
  for (let i = 0; i < round; i += 1)
    for (const c of [0, 1]) {
      const at = (n) => both[(start + n) * 2 + c];
      const late = i - (round - over);
      const t = (late + 1) / (over + 1);
      loop[i * 2 + c] = late < 0 ? at(over + i) : at(over + i) * Math.cos((t * Math.PI) / 2) + at(late) * Math.sin((t * Math.PI) / 2);
    }
  const to = path.replace(/\.\w+$/, '.m4a');
  const name = `${join(root, dirname(path))}/.${randomUUID().slice(0, 8)}`;
  const [plain, part] = [`${name}.pcm`, `${name}.part.m4a`];
  let is;
  try {
    await writeFile(plain, Buffer.from(loop.buffer));
    for (let twice = 0; twice < 2; twice += 1) {
      await ffmpeg([
        '-f',
        'f32le',
        '-ar',
        String(HZ),
        '-ac',
        '2',
        '-i',
        plain,
        '-af',
        `volume=${gain.toFixed(2)}dB`,
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movie_timescale',
        String(HZ),
        '-movflags',
        '+faststart',
        '-f',
        'mp4',
        part,
      ]);
      is = await measure(part);
      const off = Math.min(want - (is.lufs ?? want), LIFT + 3 - gain);
      if (Math.abs(off) < 0.7) break;
      gain += off;
    }
    /* one channel became two, or an edge was louder than the rest */ for (let twice = 0; twice < 2; twice += 1)
      await toldWrite(join(root, to), null, { follows: false });
    await rename(part, join(root, to));
    if (to !== path) await rm(from, { force: true });
  } finally {
    await rm(plain, { force: true });
    await rm(part, { force: true });
  }
  return {
    path: to,
    seconds: Math.round((round / HZ) * 1000) / 1000,
    lufs: is.lufs,
    silent: false,
    given: { seconds: was.seconds, lufs: was.lufs },
  };
}

let turn = Promise.resolve();
/** What was measured of a file, kept beside the project's other notes: the packer and the page read it instead of measuring again. */
export const note = (root, path, facts) => {
  turn = turn
    .then(async () => {
      const file = join(root, NOTES);
      let all = {};
      try {
        all = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        /* the first */
      }
      const { size } = await stat(join(root, path));
      await mkdir(dirname(file), { recursive: true });
      await writeAtomic(file, `${JSON.stringify({ ...all, [path]: { ...facts, path: undefined, size } }, null, 1)}\n`);
    })
    .catch((error) => console.error(`sounds: ${error.message}`));
  return turn;
};
export const noted = (root) => {
  try {
    return existsSync(join(root, NOTES)) ? JSON.parse(readFileSync(join(root, NOTES), 'utf8')) : {};
  } catch {
    return {};
  }
};
