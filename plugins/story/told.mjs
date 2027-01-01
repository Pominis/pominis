/**
 * What the person writes in the story while an assistant works in it stands, also where both wrote (merge.mjs, the page's sync.ts). The
 * assistant still holds the text from before, so it is told with the next thing it asks (actions.mjs), once.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { linesOf } from './core.mjs';

const FILE = '.openfilm/story-told.json'; // Studio's own folder: no part of the story, of a turn or of a version
const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? Object.values(value ?? {})[0] ?? '');
const read = async (root) => {
  try {
    const said = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    return said && typeof said === 'object' ? said : {};
  } catch {
    return {};
  }
};

/** The person has made `after` of `before`: which lines of a scene, or which choice or ending, are theirs now. */
export async function note(root, before, after) {
  const language = after.languages?.default;
  const all = await read(root);
  let some = false;
  for (const [id, node] of Object.entries(after.nodes)) {
    const was = before?.nodes?.[id];
    if (JSON.stringify(was) === JSON.stringify(node)) continue;
    some = true;
    if (node.kind !== 'scene' || !was) {
      all[id] = { ...all[id], whole: true };
      continue;
    }
    const old = new Set(linesOf(say(was.text, language)).map((line) => line.whole));
    const lines = linesOf(say(node.text, language));
    const mine = new Set([...(all[id]?.lines ?? []), ...lines.filter((line) => !old.has(line.whole)).map((line) => line.whole)]);
    all[id] = {
      ...all[id],
      lines: lines.map((line) => line.whole).filter((whole) => mine.has(whole)),
      ...(lines.length < old.size ? { fewer: true } : {}),
    };
  }
  for (const id of Object.keys(before?.nodes ?? {}))
    if (!after.nodes[id]) {
      all[id] = { gone: true };
      some = true;
    }
  if (!some) return;
  await mkdir(join(root, '.openfilm'), { recursive: true });
  const part = join(root, `${FILE}.${randomUUID().slice(0, 6)}`);
  await writeFile(part, JSON.stringify(all));
  await rename(part, join(root, FILE));
}
export const forget = (root) => rm(join(root, FILE), { force: true });

/** When the assistant began with what it is at now: what it draws again by itself is counted from there (pominis/money/orders.mjs). */
const BEGAN = '.openfilm/story-turn.json';
export async function begin(root) {
  await mkdir(join(root, '.openfilm'), { recursive: true });
  await writeFile(join(root, BEGAN), JSON.stringify({ at: Date.now() }));
}
/** Without a page that was open then (an assistant in the person's own terminal): an hour ago. */
export async function beganAt(root) {
  try {
    const { at } = JSON.parse(await readFile(join(root, BEGAN), 'utf8'));
    if (Number.isFinite(at)) return at;
  } catch {
    /* nobody has said so */
  }
  return Date.now() - 3600_000;
}
/** What the assistant is told, and then it has been told. */
export async function told(root) {
  const all = await read(root);
  const rows = Object.entries(all);
  if (!rows.length) return [];
  await forget(root);
  return [
    'MEANWHILE the person has written in the story themselves. Their words stand, also where you had written something else: do not change them back, and read the file again before your next edit of it.',
    ...rows.flatMap(([id, one]) =>
      one.gone
        ? [`- ${id} is taken away`]
        : one.whole
        ? [`- ${id} is changed`]
        : [
            ...(one.lines ?? []).map((line) => `- ${id}: ${line}`),
            ...(one.fewer ? [`- ${id}: a line is taken away`] : one.lines?.length ? [] : [`- ${id} is changed`]),
          ],
    ),
  ];
}
