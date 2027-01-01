/**
 * What a project is called: as its story is, and not as its folder, wherever OpenFilm shows a project (packages/openfilm/studio/server/projects.mjs
 * asks here at the two places where a project gets its name). The folder keeps the name it was made with: an assistant's conversation
 * belongs to its folder, and in a folder with another name it would begin anew.
 */
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const FILES = ['story/story.json', 'story/outline.json'];
/** In the project of the example (plugins/story/sample.mjs). Who gives it another name, or makes a copy of it, has made a story of their own. */
export const EXAMPLE = '.openfilm/sample.json';
/** Where many read at once, the example lies there once for each language: this one's. */
const tongueOf = (/** @type {string} */ folder) => {
  try {
    const { tongue } = JSON.parse(readFileSync(join(folder, EXAMPLE), 'utf8'));
    return typeof tongue === 'string' ? { tongue } : {};
  } catch {
    return {}; // being written
  }
};
/** Of the examples only the one told in this language, in English where there is none. */
export const toldIn = (/** @type {any[]} */ projects, /** @type {string} */ language) => {
  const own = projects.some(({ tongue }) => tongue === language) ? language : 'en';
  return projects.filter(({ tongue }) => !tongue || tongue === own);
};
/** What the shelf has to know of a project besides its name: that it is the example, that it has a story one can go on from (../page/doors.ts). */
export const marks = (/** @type {string} */ folder) => ({
  ...(existsSync(join(folder, EXAMPLE)) ? { example: true, ...tongueOf(folder) } : {}),
  ...(existsSync(join(folder, FILES[0])) ? { story: true } : {}),
});
/** Which writing of a file this is; undefined: there is none. Its time alone does not say it: on Linux two writings within a few milliseconds have the same. */
const writing = (/** @type {string} */ path) => {
  const file = statSync(path, { throwIfNoEntry: false });
  return file && `${file.mtimeMs} ${file.size} ${file.ino}`;
};
/** @type {Map<string, { at: string, name: string }>} by file: read again only when it was written since */
const known = new Map();
const said = (value, own) =>
  (typeof value === 'string' ? value : value?.[own] ?? Object.values(value ?? {}).find((one) => typeof one === 'string') ?? '').trim();

/** A later episode that is called as its series is told from the first one by its number. */
const called = ({ title, episode, series, languages }) => {
  const own = said(episode?.title ?? title, languages?.default);
  return own && episode?.number > 1 && own === said(series?.title, languages?.default) ? `${own} ${episode.number}` : own;
};
/** The name of the story in a folder, of its outline as long as there is no more; null: no story, or it has no name yet. */
export function storyName(/** @type {string} */ folder) {
  for (const file of FILES) {
    const path = join(folder, file);
    const at = writing(path);
    if (at === undefined) {
      known.delete(path);
      continue;
    }
    let one = known.get(path);
    if (one?.at !== at) {
      try {
        const value = JSON.parse(readFileSync(path, 'utf8'));
        one = { at, name: called(value) };
        known.set(path, one);
      } catch {
        /* being written: the name it had */
      }
    }
    if (one?.name) return one.name;
  }
  return null;
}
/** @type {Map<string, { at: string, picture: string | null }>} */
const covers = new Map();
/** The picture on a project's card on the shelf: the one chosen for the cover, else the first one a viewer sees; null: no story, or none is drawn yet. */
export function storyCover(/** @type {string} */ folder) {
  const path = join(folder, FILES[0]);
  const at = writing(path);
  if (at === undefined) return null;
  if (covers.get(path)?.at !== at)
    try {
      const { start, nodes, x, studio = x?.studio } = JSON.parse(readFileSync(path, 'utf8')); // beside the story in a file from before 23 December 2026
      const clips = studio?.clips ?? {};
      const first = [start, ...Object.keys(nodes ?? {})]
        .flatMap((id) => clips[id]?.pictures ?? [])
        .find((one) => typeof one.item === 'string');
      covers.set(path, { at, picture: (typeof studio?.cover === 'string' ? studio.cover : studio?.cover?.item) ?? first?.item ?? null });
    } catch {
      /* being written, or damaged: the one it had */
    }
  return covers.get(path)?.picture ?? null;
}
/** A project is renamed: that is its story's name. False: there is no story with a name, the folder is meant. */
export function renameStory(/** @type {string} */ folder, /** @type {string} */ typed) {
  const name = typed.trim().slice(0, 80);
  if (!name || storyName(folder) === null) return false;
  for (const file of FILES) {
    const path = join(folder, file);
    let value;
    try {
      value = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      continue;
    }
    const at = value.episode?.title !== undefined ? value.episode : value;
    const own = value.languages?.default;
    if (!said(at.title, own)) continue;
    at.title = at.title && typeof at.title === 'object' ? { ...at.title, [own in at.title ? own : Object.keys(at.title)[0]]: name } : name;
    writeFileSync(`${path}.name`, `${JSON.stringify(value, null, 1)}\n`);
    renameSync(`${path}.name`, path);
    rmSync(join(folder, EXAMPLE), { force: true });
    return true;
  }
  return false;
}
