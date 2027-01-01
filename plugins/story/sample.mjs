/**
 * The example, a finished story that comes with the Studio: the one that lies beside this file as `sample/` (a story as it is sent, unpacked; ours online and in the app is
 * "CHARGE: Your Move", after Blender Studio's film, CC BY 4.0), else "One Light Goes Off" (story-kit/examples/last-train, CC BY 4.0, ours). It
 * lies on the shelf from the first start on, a project like any other. That happens once: who has put it in the bin does not find it again, but
 * the menu beside "New project" has it. As long as nobody has changed anything in it, it is told in the language of the page.
 * In the Studio of all who are not signed in (POMINIS_GUEST) many read at once: there it lies once for each language, and `tongue` in its mark says which.
 */
import { createHash } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createProject, listProjects } from 'openfilm/kernel/server/projects';
import { forgetProject } from 'openfilm/plugin-server';
import { arrives, peopleOf } from './again.mjs';
import { openStory, pickText } from './core.mjs';
import { cameFrom, textOf } from './leave.mjs';
import { fromPackage } from './package.mjs';
import { fileName } from './pack/offline.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Beside the plugin in the app people download (pominis/dev/app.mjs puts it there), in story-kit in the sources. */
const from = () =>
  [process.env.POMINIS_SAMPLE, join(HERE, 'sample'), join(HERE, '../../story-kit/examples/last-train')].find(
    (one) => one && existsSync(join(one, 'manifest.json')),
  );
/** Says of a project that it is the example (pominis/web/story-name.mjs), and how its story was when it was laid there. */
const MARK = '.openfilm/sample.json';
const OURS = 'wctbctu7cl'; // "One Light Goes Off", called last-train in the marks it has left
const STORY = 'story/story.json';
const MEDIA = 'assets/story/';
/** Where the faces of its people are in their pictures, which have a whole figure beside them (eyes/known.mjs): they are known by them from the first moment on. */
const SEEN = {
  '0b2b44025ab5': [11889, 0.752, 0.148, 0.139, 0.398, 0.82, 0.307, 0.829, 0.438],
  '8387e766f1e6': [26193, 0.73, 0.124, 0.159, 0.387, 0.805, 0.279, 0.816, 0.411],
  '9582f3b54079': [22916, 0.687, 0.175, 0.193, 0.464, 0.787, 0.35, 0.789, 0.512],
  c50b5f58d517: [11600, 0.757, 0.155, 0.154, 0.453, 0.831, 0.334, 0.838, 0.489],
};
const seen = Object.entries(SEEN).map(([name, [size, x, y, w, h, ...at]]) => [
  `${MEDIA}images/${name}.jpg`,
  { size, faces: [{ x, y, w, h, eyes: at.slice(0, 2), mouth: at.slice(2), sure: 0.93 }], sharp: null },
]);
const SAID = () => join(process.env.OPENFILM_HOME || join(homedir(), '.pominis-studio'), 'pominis', 'example.json');
const sum = (text) => createHash('sha1').update(text).digest('hex');

/** Its people as it brings them in one language, and as they lie in a project now. */
const brings = (manifest, tag) =>
  JSON.parse(JSON.stringify(peopleOf({ ...manifest, languages: { ...manifest.languages, default: tag } }, MEDIA) ?? {}));
const lying = async (root, files) =>
  Object.fromEntries(
    await Promise.all(
      files.map(async (file) => [
        file,
        await readFile(join(root, file), 'utf8')
          .then(JSON.parse)
          .catch(() => null),
      ]),
    ),
  );
async function laid(language, first) {
  const guests = process.env.POMINIS_GUEST === '1';
  const at = from();
  if (!at) return null;
  const manifest = JSON.parse(await readFile(join(at, 'manifest.json'), 'utf8'));
  const NAME = manifest.storyId === OURS ? 'last-train' : manifest.storyId;
  /* in the language of the page, or in English where it is not told in that one */
  const tells = [language, 'en'].find((one) => manifest.languages.text.includes(one));
  if (tells) manifest.languages.default = tells;
  const opened = openStory(fromPackage(manifest, MEDIA));
  if (!opened.ok) throw new Error(`the example cannot be read: ${opened.findings[0].code}`);
  const story = { ...opened.story, x: { came: cameFrom(manifest, opened.story) } }; // ours, like any story that came: who changes it makes one of their own
  const text = await textOf(at, story);
  const write = async (root, how) => {
    await writeFile(join(root, STORY), text, how);
    const mark = { from: NAME, story: sum(text), ...(guests ? { tongue: manifest.languages.default } : {}) };
    await writeFile(join(root, MARK), `${JSON.stringify(mark)}\n`);
  };
  for (const one of await listProjects()) {
    if (one.missing || !existsSync(join(one.path, MARK)) || !existsSync(join(one.path, STORY))) continue;
    const mark = JSON.parse(await readFile(join(one.path, MARK), 'utf8'));
    if ((mark.from ?? 'last-train') !== NAME) {
      // the example of an earlier release: whoever has it keeps it, and on the shelf of everybody it makes room
      if (!guests) return { project: { id: one.id }, made: false };
      await rm(one.path, { recursive: true, force: true });
      await forgetProject(one.id).catch(() => {});
      continue;
    }
    if (guests && mark.tongue && mark.tongue !== manifest.languages.default) continue; // another language's
    const now = sum(await readFile(join(one.path, STORY), 'utf8'));
    const told = now === sum(text);
    /* its story and its people as they were laid, each in whatever language: both are told in this one */
    const { default: own, text: tongues } = manifest.languages;
    const mine = brings(manifest, own);
    const people = await lying(one.path, Object.keys(mine));
    const as = told || now === mark.story;
    if (!as || !tongues.some((tag) => isDeepStrictEqual(people, brings(manifest, tag)))) return { project: { id: one.id }, made: false };
    const other = !isDeepStrictEqual(people, mine);
    if (other) await arrives(one.path, manifest, MEDIA, {});
    if (!told || (guests && !mark.tongue)) await write(one.path);
    return { project: { id: one.id }, made: other || !told };
  }
  if (first && !guests && existsSync(SAID())) return { project: null, made: false };
  const project = await createProject(fileName(pickText(story.episode.title, language) ?? 'story'));
  try {
    for (const dir of ['images', 'clips', 'audio', 'subs'])
      if (existsSync(join(at, dir)))
        await cp(join(at, dir), join(project.path, MEDIA, dir), { recursive: true, mode: constants.COPYFILE_FICLONE });
    for (const dir of ['story', '.openfilm']) await mkdir(join(project.path, dir), { recursive: true });
    await arrives(project.path, manifest, MEDIA);
    if (NAME === 'last-train') await writeFile(join(project.path, '.openfilm/seen.json'), JSON.stringify(Object.fromEntries(seen)));
    await write(project.path, { flag: 'wx' });
  } catch (error) {
    await rm(project.path, { recursive: true, force: true });
    await forgetProject(project.id).catch(() => {});
    throw error;
  }
  return { project: { id: project.id }, made: true };
}
let turn = Promise.resolve();
/** Its project: { project: { id } | null, made }. `first`: the page comes and wants it on the shelf; null: it was there once. `made`: the shelf looks different now. */
export function sample(language, first = false) {
  const mine = turn.then(async () => {
    const said = await laid(language, first);
    if (said?.project && !existsSync(SAID())) {
      await mkdir(dirname(SAID()), { recursive: true });
      await writeFile(SAID(), '{ "laid": true }\n');
    }
    return said;
  });
  turn = mine.catch(() => {});
  return mine;
}
