/** `new`: a story to begin with, for somebody who writes by hand. */
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { command, typed } from './next.mjs';
import { KitError } from './read.mjs';
import { WORDS, starter } from './starter.mjs';

/** Writes it into `path`, a folder that is new or empty; gives what is to be said. */
export async function begin(path, language) {
  const folder = resolve(path);
  if ((await readdir(folder).catch((error) => (error.code === 'ENOTDIR' ? ['a file'] : []))).length)
    throw new KitError(`${typed(folder)} is not empty: name a new folder.`);
  await mkdir(folder, { recursive: true });
  const file = join(folder, 'story.json');
  await writeFile(file, `${JSON.stringify(starter(language), null, 2)}\n`, { flag: 'wx' });
  const t = WORDS[language];
  return [language === 'zh' ? `${typed(file)}：${t.done}。` : `${typed(file)}: ${t.done}.`, t.next, `  ${command('play', path)}`];
}
