/**
 * What the program has seen of the pictures of a project, kept beside its other notes (`.openfilm/seen.json`: file → { size, faces, sharp }), so
 * that each is looked at once. The looking (find.mjs, about a fifth of a second a picture) is done in a thread of its own (thread.mjs), which ends when
 * nothing comes for a while and gives its memory back.
 */
import { readFileSync } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { threadOf } from '../thread.mjs';

const NOTES = '.openfilm/seen.json';
const ask = threadOf(new URL('./thread.mjs', import.meta.url));
const look = (file, wide) => ask({ file, wide });

export const known = (root) => {
  try {
    return JSON.parse(readFileSync(join(root, NOTES), 'utf8'));
  } catch {
    return {};
  }
};
let turn = Promise.resolve();
const keep = (root, found) => {
  turn = turn
    .then(async () => {
      const file = join(root, NOTES);
      await mkdir(join(root, '.openfilm'), { recursive: true });
      const part = `${file}.${randomUUID().slice(0, 6)}`;
      await writeFile(part, JSON.stringify({ ...known(root), ...found }));
      await rename(part, file);
    })
    .catch((error) => console.error(`eyes: ${error.message}`));
  return turn;
};
/** Looks at those of these pictures it does not know yet. True: something is known now that was not. A picture nobody can read is remembered as one without faces. */
export async function see(root, files, wide = false) {
  const had = known(root);
  const found = {};
  await Promise.all(
    [...new Set(files)].map(async (path) => {
      const file = join(root, path);
      const size = (await stat(file).catch(() => null))?.size;
      if (!size || had[path]?.size === size) return;
      const seen = await look(file, wide).catch((error) => {
        console.error(`eyes: ${path}: ${error.message}`);
        return error.message === 'it ended' ? null : { faces: [], sharp: null };
      });
      if (seen) found[path] = { size, ...seen };
    }),
  );
  if (!Object.keys(found).length) return false;
  await keep(root, found);
  return true;
}
/** Which of them it has not seen. */
export const unseen = (seen, files) => [...new Set(files)].filter((path) => !seen[path]);
