/**
 * Whose a change of the story's files is. The Studio itself writes there, too: a picture that was made takes its place, one moves because its
 * line was changed. Such a write belongs to the assistant's turn that runs (`ownHand`), and after one it is nobody's: the program notes the
 * story as it left it, so that one can tell whether anybody else has written since. Then a turn taken back leaves the story exactly as it was.
 *
 *   .openfilm/story-hand.json  [["9f2c…", …], …]   rows of the story's text, each made of the one before it by the Studio alone; somebody else's write begins a new row
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { replaceFile, tempPath } from 'openfilm/kernel/server/atomic';

const FILE = '.openfilm/story-hand.json';
const MOST = 3000;
const sum = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const read = async (root) => {
  try {
    const said = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    return Array.isArray(said) ? said.filter(Array.isArray) : [];
  } catch {
    return [];
  }
};
/** Writes a file of the story whole, as something the Studio does by itself. */
export async function ownHand(path, text) {
  const part = tempPath(path);
  try {
    await writeFile(part, text);
    await replaceFile(part, path, { follows: true });
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}
const person = new AsyncLocalStorage();
/** What a person has pressed, and everything that comes of it, is theirs and not the Studio's own. */
export const asPerson = (work) => person.run(true, work);
export const personal = () => person.getStore() === true;
const hands = new Map();
/** One hand at a time at a project's story: a scene's pictures are written as a whole list, and a turn taken back is several files. */
export function oneHand(root, work) {
  const turn = (hands.get(root) ?? Promise.resolve()).then(work);
  hands.set(
    root,
    turn.catch(() => {}),
  );
  return turn;
}
const queue = new Map();
/** The Studio itself is about to make `after` of `before`. */
export function noteHand(root, before, after) {
  const turn = (queue.get(root) ?? Promise.resolve()).then(async () => {
    const [was, now] = [sum(before), sum(after)];
    const rows = await read(root);
    const row = rows.find((one) => one.includes(was)) ?? [was];
    const next = [...rows.filter((one) => one !== row), [...row.filter((one) => one !== now), now].slice(-MOST)].slice(-40);
    await mkdir(dirname(join(root, FILE)), { recursive: true });
    const part = tempPath(join(root, FILE));
    await writeFile(part, JSON.stringify(next));
    await rename(part, join(root, FILE));
  });
  queue.set(
    root,
    turn.catch(() => {}),
  );
  return turn;
}
/** Whether nobody but the Studio has written between these two states of the story. */
export async function onlyHand(root, before, after) {
  if (before === after) return true;
  const [was, now] = [sum(before), sum(after)];
  return (await read(root)).some((row) => row.includes(was) && row.includes(now));
}

/** What lies beside the files a running turn holds (pominis/web/turns.mjs): how the story was as it began, and what a person has written since. */
export const RECORD = '.turn.json';
export const PERSON = '.person.json';
/** The folders of the turns that have not come to their end. */
export function heldTurns(root) {
  const at = join(root, '.openfilm/cache/turn-files');
  if (!existsSync(at)) return [];
  return readdirSync(at)
    .map((name) => join(at, name))
    .filter((hold) => existsSync(join(hold, RECORD)));
}
/** A person has written in the story while a turn runs. The journal knows it as long as the Studio lives; this is for when it does not. */
export async function personWrote(root, path, before, after) {
  for (const hold of heldTurns(root)) {
    const file = join(hold, PERSON);
    const rows = await readFile(file, 'utf8').then(JSON.parse, () => []);
    const last = rows.at(-1);
    if (last?.after === before && last.path === path) last.after = after;
    else rows.push({ path, at: Date.now(), before, after });
    await writeFile(file, JSON.stringify(rows)).catch(() => {});
  }
}
