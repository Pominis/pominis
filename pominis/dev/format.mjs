/**
 * Our own code in one form, for format.sh: `format.mjs [--check] <file>…`. Never OpenFilm's: only what lies in pominis/, plugins/story, plugins/play and
 * story-kit. The formatter is Prettier, of the packages that are here already.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const store = join(root, 'node_modules/.pnpm');
const prettier = createRequire(import.meta.url)(
  join(
    store,
    readdirSync(store)
      .filter((name) => /^prettier@/.test(name))
      .sort()
      .at(-1),
    'node_modules/prettier',
  ),
);

const OURS = /^(pominis|plugins\/story|plugins\/play|story-kit)\/.*\.(mjs|js|ts|tsx|css)$/;
/** Made by a program, or a library as it came. */
const NOT =
  /^pominis\/shelf\/|^plugins\/story\/test\/parts\.mjs$|\/(dist|node_modules)\/|\.min\.mjs$|^story-kit\/(?:(?:core|kit|server)\.mjs$|player\/)|^pominis\/examples\/[^/]+\/core\.mjs$/;
/** The board and the player came with double quotes, the rest with single ones: neither is worth a change of every line. */
const DOUBLE = /^plugins\/story\/(src|studio|player)\//;

/** Until it holds: where a remark is moved, the next round moves it to its last place. */
function form(file, text) {
  const now = prettier.format(text, { filepath: file, printWidth: 140, singleQuote: !DOUBLE.test(file), trailingComma: 'all' });
  return now === text ? now : form(file, now);
}

const words = process.argv.slice(2);
const check = words.includes('--check');
const all = words.filter((word) => word !== '--check').map((word) => relative(root, resolve(word)));
let other = 0;
for (const file of all) {
  if (!OURS.test(file) || NOT.test(file)) continue;
  const text = readFileSync(join(root, file), 'utf8');
  const now = form(file, text);
  if (now === text) continue;
  other += 1;
  if (check) console.log(file);
  else writeFileSync(join(root, file), now);
}
console.log(check ? `${other} files are in another form (pominis/dev/format.sh)` : `${other} files put in form`);
process.exit(check && other ? 1 : 0);
