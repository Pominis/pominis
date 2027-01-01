/**
 * Sounds, beds and music from OpenFilm's free library, before any service is asked: what the story's plan names is searched there by its
 * words, the three that fit best are fetched and measured, and the best is taken. It costs nothing, needs no key and asks nobody. Which
 * they were stands in `story/cast.json` (`library`), so that another of them is a press; whose each file is, too (`sources`), and in the
 * project's CREDITS.md, where OpenFilm keeps the names a licence asks for.
 */
import { copyFile, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { toldWrite, writeAtomic } from '../../packages/openfilm/studio/server/atomic.mjs';
import { OF } from '../../plugins/story/voices.mjs';
import { CREDITS, creditLines, sourcesIn } from '../../plugins/story/credits.mjs';
import { threadOf } from '../../plugins/story/thread.mjs';
import { around, level, measure, note } from './level.mjs';

const ask = threadOf(new URL('./stock-thread.mjs', import.meta.url), 60_000);
const NOWHERE = /^http:\/\/127\.0\.0\.1:9\b/;
/** Whether there is a free library at all (../brand.mjs). */
export const stocked = () => !NOWHERE.test(process.env.OPENFILM_COMMUNITY_LIBRARY_URL ?? process.env.OPENFILM_LIBRARY_URL ?? '');
/** Not more than this many sounds are read or written at once: a story names twenty. */
let going = 0;
const queue = [];
const inTurn = async (work) => {
  if (going >= 4) await new Promise((next) => queue.push(next));
  going += 1;
  try {
    return await work();
  } finally {
    going -= 1;
    queue.shift()?.();
  }
};
const TRIED = { music: 5, sfx: 5, bed: 8 };
const OFFERED = 3;
const BYTES = 8 << 20;
/** Evenly there, and loud enough to be lifted: a cough that comes back every twelve seconds is no room. */
const steady = (one) => (one.uneven <= 6 ? 0 : one.uneven <= 10 ? 1 : 2) + (one.lufs === null || one.lufs < -66 ? 3 : 0);

/** Whether it begins as an MP3 or an M4A does: OpenFilm has checked that it is the file the library lists, this is before ffmpeg reads it. */
async function isSound(file) {
  const at = await open(file, 'r');
  try {
    const { size } = await at.stat();
    const head = Buffer.alloc(12);
    await at.read(head, 0, 12, 0);
    return (
      size > 0 &&
      size <= BYTES &&
      (head.toString('latin1', 0, 3) === 'ID3' ||
        head.toString('latin1', 4, 8) === 'ftyp' ||
        (head[0] === 0xff && (head[1] & 0xe0) === 0xe0))
    );
  } finally {
    await at.close();
  }
}
/** One that was found, with what can be measured of it. Null: it cannot be had or used. */
async function heard(one) {
  const file = await ask({ what: 'fetched', place: one.place });
  if (!file || !(await isSound(file))) return null;
  try {
    const facts = await measure(file, { moments: true });
    return facts.seconds > 0.05 && (facts.lufs !== null || (facts.loudest ?? -99) > -70)
      ? { ...one, seconds: facts.seconds, lufs: facts.lufs, loudest: facts.loudest ?? null, uneven: facts.uneven ?? 0 }
      : null;
  } catch {
    return null;
  }
}
/** The best three for a piece of the plan, the best first: null when the library cannot be reached, an empty list when nothing there has its words. */
export async function offered(piece) {
  const found = await ask({ what: 'find', kind: piece.kind, words: piece.words, seconds: piece.seconds, most: TRIED[piece.kind] });
  if (!found) return null;
  const all = (await Promise.all(found.map((one) => inTurn(() => heard(one))))).filter(Boolean);
  if (found.length && !all.length) return null; // named, but not to be had now
  return (
    piece.kind === 'bed'
      ? all
          .map((one, n) => ({ one, n }))
          .sort((a, b) => steady(a.one) - steady(b.one) || a.n - b.n)
          .map(({ one }) => one)
      : all
  ).slice(0, OFFERED);
}
/** One of them as the piece's own file, as loud as it is to be: its path. */
export const bring = (root, piece, one) => inTurn(() => brought(root, piece, one));
async function brought(root, piece, one) {
  const file = await ask({ what: 'fetched', place: one.place });
  if (!file) return null;
  const dir = OF[piece.kind];
  const path = `${dir}/.${piece.out}${extname(file)}`;
  const how = { lively: one.lively ?? (piece.kind === 'bed' ? 1 : 3), gain: piece.gain };
  await mkdir(join(root, dir), { recursive: true });
  await copyFile(file, join(root, path));
  try {
    const { path: made, ...facts } = piece.kind === 'bed' ? await around(root, path, how) : await level(root, path, piece.kind, how);
    if (facts.silent) return null;
    const to = `${dir}/${piece.out}.m4a`;
    for (let twice = 0; twice < 2; twice += 1) await toldWrite(join(root, to), null, { follows: false });
    await rename(join(root, made), join(root, to));
    await note(root, to, { kind: piece.kind, ...facts });
    return to;
  } finally {
    await rm(join(root, path), { force: true });
  }
}
/** What is kept of where a file came from. */
export const sourceOf = (one) => ({
  cid: one.cid,
  name: one.name,
  by: one.by,
  license: one.license,
  url: one.from ?? `https://openfilm.dev/packs/${one.group}`,
  ...(one.credit ? { credit: one.credit } : {}),
});
const OURS = /^- .+ \((?:sound|music)\/[\w-]+\): .+ — [\w.-]+, https?:\/\/\S+$/; // OpenFilm's own lines have no address
/** CREDITS.md names what the story uses now, one line each, beside what OpenFilm or somebody has written there. */
export async function credited(root, story, cast) {
  const file = join(root, CREDITS);
  const was = await readFile(file, 'utf8').catch(() => '');
  const lines = creditLines(sourcesIn(story, cast));
  const others = was
    .split('\n')
    .filter((line) => !OURS.test(line))
    .join('\n')
    .trimEnd();
  const alone = !others || others === '# Credits';
  if (alone && !lines.length) return was ? rm(file, { force: true }) : null;
  const text = `${alone ? '# Credits\n' : others}\n${lines.join('\n')}${lines.length ? '\n' : ''}`;
  if (text !== was) await writeAtomic(file, text);
}
