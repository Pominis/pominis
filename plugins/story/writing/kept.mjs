/**
 * How far the Studio is with writing a story itself (run.mjs): kept beside the project, no part of the story, of a turn or of a version.
 *
 *   .openfilm/story-writing.json   { state: writing | reading | done | stopped, by, model, written: [scene], of, now, credits, at, beat, ended, why, spent }
 *
 * `spent`: the credits all writing in this project has taken so far, by the writer alone (the assistant's: pominis/money/till.mjs).
 * `beat`: when it last wrote something down. A program that was ended in the middle leaves one that grows old: then nobody writes any more.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const WRITING = '.openfilm/story-writing.json';
/** Why it has stopped after the first scene: that was all it was asked for (`part` in ../plan.mjs). */
export const FIRST = 'first';
/** The press a turn of the assistant comes from, { id, most, at }: written by the Studio (pominis/money/till.mjs), read by whoever writes beside it. */
export const TURN = '.openfilm/story-turn.json';
/** Why it has stopped in the middle: what was said it would cost is used up; what is written stands, and the next press says a new sum. */
export const OVER = 'spent';
const OLD = 75_000;
export async function readWriting(root) {
  let said;
  try {
    said = JSON.parse(await readFile(join(root, WRITING), 'utf8'));
  } catch {
    return null;
  }
  if (!said || typeof said !== 'object' || !said.state) return null;
  const runs = ['writing', 'reading'].includes(said.state);
  return runs && Date.now() - (said.beat ?? 0) > OLD ? { ...said, state: 'stopped', why: 'restart' } : said;
}
export async function noteWriting(root, change) {
  const now = { ...(change.begins ? {} : await readWriting(root)), ...change, beat: Date.now() };
  delete now.begins;
  const at = join(root, WRITING);
  await mkdir(dirname(at), { recursive: true });
  const part = `${at}.${randomUUID().slice(0, 8)}.part`;
  await writeFile(part, JSON.stringify(now));
  await rename(part, at);
  return now;
}
export const isWriting = (writing) => ['writing', 'reading'].includes(writing?.state);
