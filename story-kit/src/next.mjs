/** The next step, as every command says it: a line that can be run as it stands, in any shell of any system, and where this skill's pages lie. */
import { existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const kit = fileURLToPath(import.meta.url); // all of this becomes one file, kit.mjs
/** A path as one types it here: from this folder where that is shorter, and with "/" on Windows, too, where every shell and Node take it. */
export const typed = (path) => {
  const near = relative(process.cwd(), path) || '.';
  return (near.startsWith('..') || near.length > path.length ? path : near).split(sep).join('/');
};
const quoted = (word) => (/^[\w./:@%+=,-]+$/.test(word) ? word : `"${word}"`);
/** How one calls this kit from here: by the name it was called by (`pominis`, ../../pominis/cli.mjs); by its path; or as `npx` was asked for it, which keeps it in a folder nobody would type. */
const called = () =>
  process.env.POMINIS_CALLED
    ? [process.env.POMINIS_CALLED]
    : /[\\/]node_modules[\\/]/.test(kit)
    ? ['npx', 'pominis-story']
    : ['node', typed(kit)];
/** `node …/kit.mjs check my-story` */
export const command = (what, ...words) => [...called(), what, ...words].map(quoted).join(' ');
/** The same in a text that says `node kit.mjs` for it. */
export const asCalled = (text) => (called()[0] === 'node' ? text : text.replaceAll('node kit.mjs', called().join(' ')));
/** What the player says in this language, by the file that has it; `there`: whether somebody has written it. */
export const playerWords = (language) => {
  const at = (tag) => join(dirname(kit), 'player/words', `${tag}.json`);
  const tag = language.toLowerCase().split('-')[0];
  return { there: existsSync(at(tag)), from: typed(at('en')), to: typed(at(tag)) };
};
/** references/<name>.md of the skill this file lies in; null where the kit lies alone. */
export const page = (name) => {
  const path = join(dirname(kit), '../references', `${name}.md`);
  return existsSync(path) ? typed(path) : null;
};
