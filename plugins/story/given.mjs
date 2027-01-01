/**
 * What somebody has picked for a new story in the window of the library (the "@" of the first page, pominis/page/home/Library.tsx), before its assistant
 * begins: how it looks, music and sounds, clips and pictures. Their files lie in the project by then (material.mjs). The assistant is told of them at the step
 * where each counts (plan.mjs), not only in the first message, which is long ago when the first sound is wanted.
 *
 *   story/given.json   { style?: { id, name, words }, music, sounds: [{ name, path, find? }], clips, pictures: [{ name, path }] }
 *
 * `find`: what the free library calls it (`music/slow-rain`): asked for by that name it gives this very thing (pominis/money/stock-thread.mjs).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { clipSound } from './core.mjs';

export const GIVEN = 'story/given.json';
export const nothing = () => ({ style: null, music: [], sounds: [], clips: [], pictures: [] });
export async function readGiven(root) {
  try {
    return { ...nothing(), ...JSON.parse(await readFile(join(root, GIVEN), 'utf8')) };
  } catch {
    return nothing();
  }
}

const listed = (list, line) => list.map((one) => `- "${one.name}": ${line(one)}`);
/** Before there is a story: it is written with these in mind. */
export function allGiven({ music, sounds, clips, pictures }) {
  const all = [
    ...listed(pictures, ({ path }) => `a picture, ${path}; read the file`),
    ...listed(clips, ({ path }) => `a clip, ${path}; its first picture is ${clipSound(path).first}; read the file`),
    ...listed(music, () => 'music'),
    ...listed(sounds, () => 'a sound'),
  ];
  return all.length ? ['The person has picked these for the story, and they lie in the project. Each has its place in it:', ...all] : [];
}
/** Before anybody is described. */
export const lookGiven = ({ style }) =>
  style
    ? [
        `The person has picked how the story looks, ${
          style.name
        }: \`style\` in story/looks.json is these words and no others, and \`picked\` stands beside it. \`"style": ${JSON.stringify(
          style.words,
        )}, "picked": ${JSON.stringify(style)}\``,
      ]
    : [];
/** Before a scene is told in pictures. `used`: the files that stand in a plan already. */
export function seenGiven({ clips, pictures }, used) {
  const open = [...clips, ...pictures].filter(({ path }) => !used.has(path));
  return open.length
    ? [
        'The person has picked these for the story. Each stands in the scene it belongs to, as it is, by a picture of the plan with `own` in place of `prompt`, `{ "id": "2", "own": "assets/…" }`; it costs nothing. Look at each first (read the picture). One of which somebody or a place was drawn stays out:',
        ...listed(
          open,
          ({ path }) =>
            `\`"own": ${JSON.stringify(path)}\`${clips.some((one) => one.path === path) ? `, first picture ${clipSound(path).first}` : ''}`,
        ),
      ]
    : [];
}
/** Before the plan of what one hears. `used`: what stands in it already, by its name or file; `first`: it is made for the first scene alone, and goes on with the others. */
export function heardGiven(given, { used = new Set(), first = false } = {}) {
  const [music, sounds] = [given.music, given.sounds].map((list) => list.filter(({ find, path }) => !used.has(find ?? path)));
  const how = ({ find, path }) => (find ? `\`"find": ${JSON.stringify(find)}\`` : `\`"file": ${JSON.stringify(path)}\``);
  return music.length + sounds.length
    ? [
        `The person has picked some of it. ${
          first
            ? `This scene has ${[music.length && 'music of theirs', sounds.length && 'those of their sounds that happen in it']
                .filter(Boolean)
                .join(' and ')}`
            : 'Every one of these is in the plan and is heard'
        }, with exactly this in place of your own words; the rest you choose:`,
        ...listed(music, (one) => `music, ${how(one)}`),
        ...listed(sounds, (one) => `a sound, or a bed when it is a place, ${how(one)}`),
      ]
    : [];
}
