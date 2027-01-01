/**
 * node site.mjs <new folder>   what this repository shows on a web space of its own (.github/workflows/pages.yml): try.html as its first page, the examples to be
 * played, each in a folder of its name, and the schema. Node alone; it asks nobody, and the examples here are not touched.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const kit = dirname(fileURLToPath(import.meta.url));
const [given] = process.argv.slice(2);
if (!given || existsSync(given)) {
  console.error('node site.mjs <new folder>');
  process.exit(2);
}
const out = resolve(given);
mkdirSync(out, { recursive: true });
cpSync(join(kit, 'try.html'), join(out, 'index.html'));
cpSync(join(kit, 'story.schema.json'), join(out, 'story.schema.json'));
for (const one of [join(kit, 'llms.txt'), join(kit, '../llms.txt')]) if (existsSync(one)) cpSync(one, join(out, 'llms.txt')); // of this repository
const work = mkdtempSync(join(tmpdir(), 'site-')); // `pack` writes a storyId into the story it packs
try {
  for (const [name, ...episodes] of [['the-door'], ['last-train'], ['harbour', '1', '2']]) {
    cpSync(join(kit, 'examples', name), join(work, name), { recursive: true });
    const stories = episodes.length ? episodes.map((one) => join(work, name, one)) : [join(work, name)];
    execFileSync(process.execPath, [join(kit, 'kit.mjs'), 'pack', ...stories, '--out', join(out, name)], {
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`${out}: the first page, the-door, last-train, harbour`);
