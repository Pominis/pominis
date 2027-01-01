/** What somebody points at (a story.json, a folder, a ZIP) as one thing: the story, the folder its files lie in, and whether it is a draft or a package. */
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { forFile, isNewer, upgradeManifest } from '../../plugins/story/core.mjs';
import { openPackage } from '../../plugins/story/pack/open.mjs';

/** Something is wrong with what was pointed at; the sentence is for the person. */
export class KitError extends Error {}

const there = (path) => stat(path).catch(() => null);
/** Whose sounds and pictures are in it, as somebody has written it down beside the story; a packed folder has it one above. */
const owed = async (folder) => {
  for (const one of [folder, ...(basename(folder) === 'episode' ? [dirname(folder)] : [])])
    if (await there(join(one, 'CREDITS.md'))) return readFile(join(one, 'CREDITS.md'));
  return null;
};
const NAMES = ['manifest.json', 'story.json', 'episode/manifest.json']; // a package, a draft, and what `pack` makes

/** { path, file, folder, text, story, draft, credits, close() }; `file` is null for a story out of a ZIP, `credits` where there are none. A project of the Studio is { path, project, credits }; its story.json somewhere else is a story like any other. */
export async function readStory(path) {
  const at = resolve(path);
  const found = await there(at);
  if (!found) throw new KitError(`${path}: there is no such file or folder`);
  if (found.isDirectory()) {
    if (await there(join(at, 'story/story.json'))) return { project: at, path, credits: await owed(at) };
    for (const name of NAMES) if (await there(join(at, name))) return readStory(join(path, name));
    if (await there(join(at, 'outline.json')))
      throw new KitError(`${path}: this story is not written yet. \`check\` says what comes next.`);
    throw new KitError(`${path}: no story in this folder (looked for ${NAMES.join(', ')})`);
  }
  if (/\.zip$/i.test(at)) return fromZip(at, path);
  const written = await textOf(at, path);
  const text = /\.html?$/i.test(at) ? inPage(written, path) : written;
  let story;
  try {
    const raw = JSON.parse(text);
    story = isNewer(raw) ? raw : upgradeManifest(forFile(raw)); // the Studio's own file from before 23 December 2026, too
  } catch (error) {
    throw new KitError(`${path}: this is not JSON yet. ${error.message}`);
  }
  if (story?.x?.studio && basename(dirname(at)) === 'story')
    return { project: dirname(dirname(at)), path, credits: await owed(dirname(dirname(at))) };
  return {
    path,
    file: at,
    folder: dirname(at),
    text,
    story,
    draft: story?.files === undefined,
    credits: await owed(dirname(at)),
    close: async () => {},
  };
}

/** The text of a file somebody has written: UTF-8, with or without the mark some editors for Windows put before it. */
async function textOf(at, path) {
  const data = await readFile(at);
  if (data[0] + data[1] === 0xff + 0xfe && data[0] !== data[1])
    throw new KitError(`${path}: this file is written in UTF-16. Save it as UTF-8.`);
  return data.toString('utf8').replace(/^\ufeff/, '');
}

/** The story out of a page that has it inside (pack.mjs). Nothing of the page is run. */
function inPage(page, path) {
  try {
    return JSON.parse(/<script>window\.pominisEpisode=(\{.*\});\n/.exec(page)[1]).manifest;
  } catch {
    throw new KitError(`${path}: there is no story in this page`);
  }
}

const WHY = {
  no_zip: 'this is not a ZIP',
  no_story: 'there is no story in this ZIP',
  newer: 'this story is written in a newer version of the format; a newer kit reads it',
  too_large: 'this ZIP is too large',
  damaged: 'a file in this ZIP is missing, damaged or not allowed',
};

/** Out of a ZIP only what the story lists, each file compared with its size and hash (pack/open.mjs), into a folder that goes again. */
async function fromZip(at, path) {
  const folder = await mkdtemp(join(tmpdir(), 'story-'));
  const close = () => rm(folder, { recursive: true, force: true });
  try {
    const opened = await openPackage(at);
    try {
      const story = upgradeManifest(await opened.extract(folder));
      return { path, file: null, folder, text: JSON.stringify(story), story, draft: false, credits: opened.credits, close };
    } finally {
      await opened.close();
    }
  } catch (error) {
    await close();
    throw WHY[error.code] ? new KitError(`${path}: ${WHY[error.code]}${error.message !== error.code ? ` (${error.message})` : ''}`) : error;
  }
}
