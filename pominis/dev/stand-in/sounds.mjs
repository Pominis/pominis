/**
 * What the stand-ins for speech, music and sound services answer with: real sound files, made here, that can be measured. A voice hums its words
 * syllable by syllable, as long as they take, as high as a woman or a man of that name would be, louder or quieter by voice, with a little
 * silence at its ends. Nobody has to hear it.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { GEMINI } from '../../money/openrouter-sound.mjs';

const RATE = 24000;
const number = (text) => parseInt(createHash('sha256').update(text).digest('hex').slice(0, 8), 16);
let library = null;
const sexOf = (voice) =>
  GEMINI[voice]?.gender ??
  (library ??= new Map(
    JSON.parse(readFileSync(new URL('../../../packages/openfilm/library/voices.json', import.meta.url), 'utf8')).voices.map((one) => [
      one.id,
      one.gender,
    ]),
  )).get(voice) ??
  'f';
/** How high this voice is, in Hertz: always the same. */
export const highOf = (voice) => (sexOf(voice) === 'm' ? 88 + (number(voice) % 62) : 172 + (number(voice) % 74));
const clip = (value) => Math.max(-32767, Math.min(32767, Math.round(value * 32767)));
const pcm = (samples) => {
  const out = Buffer.alloc(samples.length * 2);
  samples.forEach((one, at) => out.writeInt16LE(clip(one), at * 2));
  return out;
};

/** `how`: silent, cut (a third of the words), slow (four times as long), late (a second and a half of silence before it). */
export function speech(words, voice, how = '') {
  const seed = number(`${voice}${words}`);
  const high = highOf(voice);
  const loud = 0.09 + (number(`${voice}.`) % 100) / 340;
  const steps = words.match(/\p{Script=Han}|[\p{L}\p{N}'’-]+|[，。！？、,.!?…]+/gu) ?? ['a'];
  const some = how === 'cut' ? steps.slice(0, Math.max(1, Math.floor(steps.length / 4))) : steps;
  const long = how === 'slow' ? 4 : 1;
  const lengths = some.map((one) =>
    /^[，。！？、,.!?…]/.test(one) ? [0.16, 0] : [(/\p{Script=Han}/u.test(one) ? 0.19 : 0.12 + 0.045 * one.length) * long, 1],
  );
  if (lengths.at(-1)?.[1] === 0) lengths.pop();
  const head = how === 'late' ? 1.5 : 0.04 + (seed % 14) / 100;
  const tail = 0.05 + (seed % 37) / 100;
  const samples = new Float32Array(Math.round((head + tail + lengths.reduce((sum, [one]) => sum + one, 0)) * RATE));
  let from = Math.round(head * RATE);
  let turn = 0;
  if (how !== 'silent')
    for (const [n, [seconds, on]] of lengths.entries()) {
      const size = Math.round(seconds * RATE);
      const f = high * (1 + 0.06 * Math.sin((seed + n) * 1.7));
      for (let i = 0; i < size && on; i += 1) {
        turn += (2 * Math.PI * f) / RATE;
        const swell = Math.sin((Math.PI * i) / size) ** 0.5;
        let sum = 0;
        for (let k = 1; k < 9; k += 1) sum += Math.sin(k * turn) / k ** 1.1;
        samples[from + i] = sum * 0.42 * loud * swell;
      }
      from += size;
    }
  return pcm(samples);
}
export function music(prompt, seconds) {
  const base = 110 * 2 ** ((number(prompt) % 12) / 12);
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i += 1) {
    const t = i / RATE;
    const chord = [1, 1.2, 1.5, 2][Math.floor(t / 2) % 4];
    out[i] =
      0.3 * (Math.sin(2 * Math.PI * base * chord * t) + 0.6 * Math.sin(2 * Math.PI * base * 1.5 * chord * t)) * (0.7 + 0.3 * Math.sin(t));
  }
  return pcm(out);
}
export function noise(prompt, seconds) {
  let luck = number(prompt) || 1;
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i += 1) {
    luck = (luck * 48271) % 2147483647;
    out[i] = (luck / 2147483647 - 0.5) * 0.9 * (seconds < 4 ? Math.exp((-6 * i) / out.length) : 1);
  }
  return pcm(out);
}
/** PCM as an MP3; `title` stands in it, so that a test can see which words a file says. */
export const mp3 = (raw, title = '') =>
  new Promise((done, fail) => {
    const run = spawn(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-f',
        's16le',
        '-ar',
        String(RATE),
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-metadata',
        `title=${title}`,
        '-b:a',
        '128k',
        '-ar',
        '44100',
        '-f',
        'mp3',
        'pipe:1',
      ].filter((one) => one !== '-nostdin'),
      { stdio: ['pipe', 'pipe', 'pipe'] },
    );
    const out = [];
    let said = '';
    run.stdout.on('data', (d) => out.push(d));
    run.stderr.on('data', (d) => {
      said += d;
    });
    run.on('error', fail);
    run.on('close', (code) => (code ? fail(new Error(said)) : done(Buffer.concat(out))));
    run.stdin.on('error', () => {});
    run.stdin.end(raw);
  });
/** One channel as two that are the same. */
export const twice = (raw) => {
  const two = Buffer.alloc(raw.length * 2);
  for (let at = 0; at + 1 < raw.length; at += 2) two.writeInt32LE((raw.readUInt16LE(at) * 0x10001) | 0, at * 2);
  return two;
};
/** How long a recording is, in seconds, whatever it is written in. */
export const lasts = (bytes) =>
  new Promise((done, fail) => {
    const run = spawn('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', '8000', 'pipe:1'], {
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let size = 0;
    run.stdout.on('data', (d) => {
      size += d.length;
    });
    run.on('error', fail);
    run.on('close', () => done(size / 16000));
    run.stdin.on('error', () => {});
    run.stdin.end(bytes);
  });
