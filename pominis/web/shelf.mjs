/**
 * What the makers of OpenFilm's community have given and we have looked at (../shelf, ../plugins.json) lies here already: laid where OpenFilm keeps what its
 * list names, so it is found there whole and nothing is fetched from anywhere, on one's own computer as online. It is installed only when somebody says so.
 */
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_FILE, discoverFolder } from '../../packages/openfilm/src/skills.mjs';
import { indexEntries } from '../../packages/openfilm/studio/server/skill-catalog.mjs';

const SHELF = fileURLToPath(new URL('../shelf', import.meta.url));
export async function layShelf(log = () => {}) {
  const list = JSON.parse(readFileSync(new URL('../plugins.json', import.meta.url), 'utf8'));
  for (const entry of indexEntries(list)) {
    const at = discoverFolder(entry);
    if (await stat(at).catch(() => null)) continue;
    const work = `${at}.laid-${process.pid}`;
    try {
      await mkdir(dirname(at), { recursive: true });
      for (const { path } of [...entry.files, { path: SOURCE_FILE }]) {
        await mkdir(dirname(join(work, path)), { recursive: true });
        await writeFile(join(work, path), await readFile(join(SHELF, entry.owner, entry.name, path))); // read and written: in the app they lie in its archive
      }
      await rename(work, at);
    } catch (error) {
      await rm(work, { recursive: true, force: true });
      log(`the shelf: ${entry.owner}/${entry.name}: ${error.message}`);
    }
  }
}
