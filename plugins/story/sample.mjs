/**
 * The example, a finished story that comes with the Studio: the one that lies beside this file as `sample/` (a story as it is sent, unpacked): "CHARGE: Your Move",
 * after Blender Studio's film, CC BY 4.0, in a small edition; POMINIS_SAMPLE names another folder. It lies on the shelf from the first start on, a project like any other. That happens once: who has put it in the bin does not find it again, but
 * the menu beside "New project" has it. As long as nobody has changed anything in it, it is told in the language of the page.
 * In the Studio of all who are not signed in (POMINIS_GUEST) many read at once: there it lies once for each language, and `tongue` in its mark says which.
 */
import { createHash } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createProject, deleteProject, listProjects } from 'openfilm/kernel/server/projects';
import { forgetProject } from 'openfilm/plugin-server';
import { arrives, peopleOf } from './again.mjs';
import { remade } from './remade.mjs';
import { openStory, pickText } from './core.mjs';
import { cameFrom, textOf } from './leave.mjs';
import { fromPackage } from './package.mjs';
import { fileName } from './pack/offline.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const from = () => [process.env.POMINIS_SAMPLE, join(HERE, 'sample')].find((one) => one && existsSync(join(one, 'manifest.json')));
/** Says of a project that it is the example (pominis/web/story-name.mjs), and how its story was when it was laid there. */
const MARK = '.openfilm/sample.json';
const OURS = 'wctbctu7cl'; // "One Light Goes Off", called last-train in the marks it has left
const STORY = 'story/story.json';
const MEDIA = 'assets/story/';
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
/** An example nobody has done anything with: its story is as it was laid, nobody has talked, cut or brought anything in it. */
async function untouched(root, mark) {
  const inside = async (dir) => (await readdir(join(root, dir)).catch(() => [])).filter((name) => !name.startsWith('.'));
  return (
    sum(await readFile(join(root, STORY), 'utf8')) === mark.story &&
    !(await inside('.openfilm/chat/turns')).length &&
    !(await inside('timelines')).length &&
    (await inside('assets')).every((name) => name === 'story')
  );
}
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
  let again = false;
  for (const one of await listProjects()) {
    if (one.missing || !existsSync(join(one.path, MARK)) || !existsSync(join(one.path, STORY))) continue;
    const mark = JSON.parse(await readFile(join(one.path, MARK), 'utf8'));
    if ((mark.from ?? 'last-train') !== NAME) {
      // the example of an earlier release makes room for this one; where somebody has begun anything in it, it is theirs and stays
      if (!guests && !(await untouched(one.path, mark))) return { project: { id: one.id }, made: false };
      if (guests) {
        await rm(one.path, { recursive: true, force: true });
        await forgetProject(one.id).catch(() => {});
      } else await deleteProject(one.id); // into the bin, from where it can be had again
      again = true;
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
  if (first && !again && !guests && existsSync(SAID())) return { project: null, made: false };
  const project = await createProject(fileName(pickText(story.episode.title, language) ?? 'story'));
  try {
    for (const dir of ['images', 'clips', 'audio', 'subs'])
      if (existsSync(join(at, dir)))
        await cp(join(at, dir), join(project.path, MEDIA, dir), { recursive: true, mode: constants.COPYFILE_FICLONE });
    for (const dir of ['story', '.openfilm']) await mkdir(join(project.path, dir), { recursive: true });
    await arrives(project.path, manifest, MEDIA);
    await remade(project.path, manifest, MEDIA);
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
