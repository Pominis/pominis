/**
 * The skill that works alone: skill/SKILL.md and its references, with what the Studio's own skill says word for word (plugins/story/skills/story) put in where a line asks
 * for it, and the kit. A line `{{file "from" … "to"}}` is what stands there from the line that begins with `from` until the one that begins with `to`; without `to` it is
 * that one line, or, from a heading on, all the rest. What the Studio does otherwise is said otherwise here: SAID. Nothing is copied by hand, and a sentence that is not
 * found any more stops the build.
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '..');
const STUDIO = join(kit, '../plugins/story/skills/story');
export const NAME = /^name: (.+)$/m.exec(readFileSync(join(here, 'SKILL.md'), 'utf8'))[1];
/** The Studio's pages that are taken whole. */
const WHOLE = ['references/choices.md', 'references/format.md'];
/** In the Studio's words, by their page, and in ours. */
const SAID = {
  'SKILL.md': [
    [/, "x": \{ "name": "The envelope"[^\n]*?\} \} \}/, ' }'],
    [/,\n "other": \[[^\n]*\]/, ''],
    [/("The girl is watching your hands\."), "timer": 10, "default": "a"/, '"The girl is watching your hands."'],
    [/("And what was wrong with it\?"), "timer": 10, "default": "a"/, '"And what was wrong with it?"'],
    ['"length": "film"', '"length": "short"'],
    [' It has a picture that is there already, and does not count among the scenes.', ' It does not count among the scenes.'],
    ['the options are things, tapped in the picture: `on`.', 'the options are things: `on`.'],
  ],
  'references/scenes.md': [],
  'references/choices.md': [
    ['`story/outline.json`', '`outline.json`'],
    [' The options are the things, and they are tapped in the picture: `on` says what,', ' The options are the things: `on` says what,'],
    [': the story is played as text, too, before there is a picture', ': it is read'],
  ],
  'references/format.md': [
    ['`story/outline.json` and `story/story.json`', '`outline.json` and `story.json`'],
    ['An option that is tapped in the picture has', 'An option about a thing one sees has'],
    ['`pominis story agree` makes', '`check` makes'],
    [
      / Beside them the story has its `storyId`[^\n]*/,
      ' Beside them the story has `credits`, `notes`, which hold what no viewer is told, and, once it was packed, its `storyId`, which stays as it is.',
    ],
    [
      / A new line \(`\\n`\) for each thing seen[^\n]*/,
      ' A new line, written `\\n`, for each paragraph and for each speaker, `NAME: line`; a double quote inside the text is written `\\"`. Before a colon stands a name, never a sentence.',
    ],
    [/  - An option that is `on` something stands in the picture[^\n]*\n/, ''],
    [/- Give each its `x`[^\n]*\n/, ''],
    ['when the user wants it wide', 'when they want it wide'],
  ],
};

/** A page of the Studio's skill, as it is said here. */
function theirs(name) {
  let text = readFileSync(join(STUDIO, name), 'utf8');
  for (const [from, to] of SAID[name] ?? []) {
    const next = text.replace(from, () => to);
    if (next === text) throw new Error(`skill: ${name} does not say any more: ${from}`);
    text = next;
  }
  return text;
}
/** One of ours, with what it takes from there. */
const ours = (text) =>
  text.replace(/^\{\{(\S+) "(.+?)"(?: … "(.+?)")?\}\}$/gm, (_, name, from, to) => {
    const lines = theirs(name).trimEnd().split('\n');
    const begin = lines.findIndex((line) => line.startsWith(from));
    const end = to ? lines.findIndex((line, n) => n > begin && line.startsWith(to)) : from.startsWith('#') ? lines.length : begin + 1;
    if (begin < 0 || end < 0) throw new Error(`skill: ${name} has no longer what begins with ${from}${to ? ` and ends before ${to}` : ''}`);
    return lines.slice(begin, end).join('\n').trimEnd() + (from.startsWith('- ') ? '' : '\n');
  });

/** Every page of the skill, by its name. */
export const pages = () =>
  Object.fromEntries([
    ...['SKILL.md', 'LICENSE.md', ...readdirSync(join(here, 'references')).map((one) => `references/${one}`)].map((name) => [
      name,
      ours(readFileSync(join(here, name), 'utf8')),
    ]),
    ...WHOLE.map((name) => [name, theirs(name)]),
  ]);
/** Writes the folder `out`, named as the skill. `from`: where kit.mjs, core.mjs and player/ lie. */
export function skill(out, from = kit) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'references'), { recursive: true });
  mkdirSync(join(out, 'scripts'));
  for (const [name, text] of Object.entries(pages())) writeFileSync(join(out, name), text);
  for (const name of ['kit.mjs', 'core.mjs', 'player']) cpSync(join(from, name), join(out, 'scripts', name), { recursive: true });
}
