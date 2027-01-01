/**
 * A clip of the person's own comes into a scene: made so that every viewer's browser plays it, with its sound as a file of its own. In a scene that
 * is told line by line only the picture of a film is played, and what is heard is a voice or a sound at its line; so a clip with somebody
 * speaking in it brings the voice of that line along, and any other noise in it lies there as a sound, as loud as they have made it.
 */
import { existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { clipSound, isFilm } from './core.mjs';
import { MediaError, frameAt, isPlain, plain, probe, run } from './pack/media.mjs';
import { level, measure, note } from '../../pominis/money/level.mjs';

const part = (path) => path.replace(/(\.\w+)$/, '.part$1');
/** Writes a file whole: it is there when it is done. */
async function made(root, path, work) {
  const to = join(root, path);
  if (existsSync(to)) return path;
  await mkdir(dirname(to), { recursive: true });
  const at = part(to);
  try {
    await work(at);
    await rename(at, to);
  } finally {
    await rm(at, { force: true });
  }
  return path;
}
/** What it is called in the story, by its file's name: short, on one line, without what would end a line in brackets. */
const named = (path) =>
  basename(path, extname(path))
    .replace(/[()（）\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24) || 'clip';

/** `path`: a video of the project. The file of it that every browser plays: { item, seconds }. */
export async function playable(root, path) {
  const facts = isFilm(path) ? await probe(join(root, path)) : {};
  if (!facts.video) throw new MediaError('no_video', 'there is no picture in it');
  const item =
    isPlain(facts) && /\.mp4$/i.test(path)
      ? path
      : await made(root, `assets/video/${basename(path, extname(path))}-plain.mp4`, (to) => plain(join(root, path), to));
  const played = item === path ? facts : await probe(join(root, item));
  const seconds = Math.round((played.video.seconds ?? played.seconds ?? 0) * 1000) / 1000;
  if (!(seconds > 0)) throw new MediaError('no_length', 'nobody can say how long it is');
  return { item, seconds, facts };
}
/** `path`: a video of the project. Gives { item, name, seconds, first, sound, voiced }: the file that is played, its first picture, its sound (null: nothing is heard in it), whether somebody speaks. */
export async function ownClip(root, path) {
  const { item, seconds, facts } = await playable(root, path);
  const { voice, noise, first } = clipSound(item);
  await made(root, first, (to) => frameAt(join(root, item), to, 0));
  const about = { item, name: named(path), seconds, first, sound: null, voiced: false };
  for (const [sound, voiced] of [
    [voice, true],
    [noise, false],
  ])
    if (existsSync(join(root, sound))) return { ...about, sound, voiced };
  if (!facts.audio) return about;
  const wave = join(root, voice.replace(/\.m4a$/, '.wav'));
  await mkdir(dirname(wave), { recursive: true });
  try {
    await run('ffmpeg', [
      '-hide_banner',
      '-nostats',
      '-nostdin',
      '-y',
      '-i',
      join(root, path),
      '-map',
      '0:a:0',
      '-vn',
      '-ar',
      '48000',
      '-c:a',
      'pcm_s16le',
      wave,
    ]);
    const heard = await measure(wave, { pitch: true });
    if (heard.silent || heard.lufs === null || heard.lufs < -50) return about;
    const voiced = heard.pitch !== null;
    const sound = voiced ? voice : noise;
    if (!voiced) await rename(wave, join(root, noise.replace(/\.m4a$/, '.wav')));
    const { path: _p, ...told } = await level(root, sound.replace(/\.m4a$/, '.wav'), voiced ? 'tts' : 'own', { whole: true });
    await note(root, sound, { kind: 'own', ...told });
    return { ...about, sound, voiced };
  } finally {
    await rm(wave, { force: true });
  }
}
