/**
 * The files the Studio runs from: a copy of the sources in which OpenFilm's say our name (../app/names.mjs), in .dev/ours, as the app is made of one
 * (app.mjs). start.sh, dev.sh and walk.sh call it before they start; only what is newer than its copy is made again, so it takes a moment, and a
 * Studio that is running keeps its files. Copies take no room of their own on a Mac (clones of APFS), packages are links.
 *   node pominis/dev/ours.mjs        prints nothing when nothing was to be done
 */
import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RULES, said, says } from '../app/names.mjs';
import { holds, ruled } from '../page/rules.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** A file in the copy, as OpenFilm has it but for our name. */
export function named(file, text) {
  let now = text;
  for (const rule of RULES)
    if (rule.file === file) {
      if (!holds(now, rule)) throw new Error(`pominis/app/names.mjs: not found any more in ${file}: ${rule.from.slice(0, 100)}`);
      now = ruled(now, rule);
    }
  return says(file) ? said(now, file) : now;
}
const TOUCHED = new Set(RULES.map((rule) => rule.file));
export const changes = (file) => TOUCHED.has(file) || says(file);
/** One file as a clone, or written anew where it says a name. */
export function put(from, to, file) {
  mkdirSync(dirname(to), { recursive: true });
  rmSync(to, { force: true });
  if (changes(file)) {
    const text = readFileSync(from, 'utf8');
    const now = named(file, text);
    if (now !== text) return writeFileSync(to, now, { mode: lstatSync(from).mode });
  }
  copyFileSync(from, to, constants.COPYFILE_FICLONE);
}
/** The packages: pnpm's links between folders as they are, its store as one link. */
export function packages(copy) {
  const link = (path, target) => {
    const there = lstatSync(join(copy, path), { throwIfNoEntry: false });
    if (there?.isSymbolicLink() && readlinkSync(join(copy, path)) !== target) rmSync(join(copy, path)); // another version since
    else if (there) return;
    mkdirSync(dirname(join(copy, path)), { recursive: true });
    symlinkSync(target, join(copy, path));
  };
  const links = (dir) => {
    for (const one of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = join(dir, one.name);
      if (one.isSymbolicLink()) link(path, one.name === '.pnpm' ? realpathSync(join(root, path)) : readlinkSync(join(root, path)));
      else if (one.name === '.pnpm') link(path, join(root, path));
      else if (one.isDirectory()) links(path);
      else if (!existsSync(join(copy, path))) put(join(root, path), join(copy, path), path);
    }
  };
  for (const dir of [
    '.',
    ...['apps', 'packages', 'plugins'].flatMap((up) => readdirSync(join(root, up)).map((one) => join(up, one))),
    'e2e',
  ]) {
    const at = join(root, dir, 'node_modules');
    if (existsSync(at) && !lstatSync(at).isSymbolicLink()) links(join(dir, 'node_modules'));
  }
  if (!existsSync(join(copy, 'node_modules/.pnpm'))) throw new Error('no packages here (pominis/dev/link.sh)');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const copy = join(root, '.dev/ours');
  const kept = join(copy, '.made.json');
  const LEFT = /^(node_modules|test|bench|\.dev|\.release|\.vite)$/; // tests are run on the sources
  const files = [];
  const look = (dir) => {
    for (const one of readdirSync(join(root, dir), { withFileTypes: true }))
      if (one.isDirectory()) {
        if (!LEFT.test(one.name)) look(join(dir, one.name));
      } else if (one.isFile() && !/\.test\.\w+$/.test(one.name)) files.push(join(dir, one.name));
  };
  for (const dir of ['apps/desktop', 'packages', 'plugins', 'pominis', 'story-kit']) look(dir);
  const by = ['pominis/app/names.mjs', 'pominis/brand.mjs', 'pominis/dev/ours.mjs']
    .map((file) => lstatSync(join(root, file)).mtimeMs)
    .join();
  let was = {};
  try {
    was = JSON.parse(readFileSync(kept, 'utf8'));
  } catch {
    /* the first time */
  }
  const now = {};
  let made = 0;
  for (const file of files) {
    const { mtimeMs, size } = lstatSync(join(root, file));
    now[file] = `${mtimeMs} ${size}${changes(file) ? ` ${by}` : ''}`;
    if (was[file] === now[file]) continue;
    put(join(root, file), join(copy, file), file);
    made += 1;
  }
  for (const file of Object.keys(was)) if (!(file in now)) rmSync(join(copy, file), { force: true });
  packages(copy);
  writeFileSync(kept, JSON.stringify(now));
  if (made) console.log(`${made} files into ${relative(root, copy)}`);
}
