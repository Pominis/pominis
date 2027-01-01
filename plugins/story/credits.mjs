/**
 * Whose sounds a story uses, with their licences: read from what was kept when each came from the free library (`story/cast.json`, `sources`:
 * file → { cid, name, by, license, url, credit }). In CREDITS.md of the project and of what is shared, and on the ending page of the player.
 * CC0 asks for no name; its maker is named all the same, where there is one: what the library itself has made is called that, with its address in CREDITS.md.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CREDITS = 'CREDITS.md';
const CAST = 'story/cast.json';
const LIBRARY = 'openfilm'; // the name it has made its own things under
const inside = (language) => (/^zh/i.test(language) ? '免费素材库' : 'Free library');
/** Every sound, bed and piece of music somebody can hear in the story, once. */
export const soundsIn = (story) => [
  ...new Set([
    ...Object.values(story?.nodes ?? {}).flatMap(
      (node) => (node.kind === 'scene' && node.music && story.studio?.music?.[node.music]?.item) || [],
    ),
    ...Object.values(story?.studio?.clips ?? {}).flatMap((clip) => (clip.sounds ?? []).map((one) => one.item)),
  ]),
];
/** Those of them that came from the library, each once. */
export function sourcesIn(story, cast) {
  const by = new Map();
  for (const item of soundsIn(story)) {
    const one = Object.hasOwn(cast?.sources ?? {}, item) ? cast.sources[item] : null;
    if (one?.cid && !by.has(one.cid)) by.set(one.cid, one);
  }
  return [...by.values()].sort((a, b) => a.cid.localeCompare(b.cid));
}
const maker = (one, language = 'en') => (one.by === LIBRARY ? inside(language) : one.by);
/** As OpenFilm writes them into the same file, with the address. */
export const creditLines = (sources) =>
  sources.map(
    (one) =>
      `- ${one.name.zh && one.name.zh !== one.name.en ? `${one.name.zh} / ` : ''}${one.name.en} (${one.cid}): ${
        one.credit || maker(one)
      } — ${one.license}, ${one.url}`,
  );
/** For the manifest (`credits.sources`): what a player shows. */
export const forPlayer = (sources, language) =>
  sources.map((one) => ({
    name: (/^zh/i.test(language) && one.name.zh) || one.name.en,
    by: one.credit || maker(one, language),
    license: one.license,
    ...(one.by === LIBRARY ? {} : { url: one.url }),
  }));
/** Of a project's folder. */
export function sourcesOf(root, story) {
  try {
    return sourcesIn(story, JSON.parse(readFileSync(join(root, CAST), 'utf8')));
  } catch {
    return [];
  }
}
