/**
 * Clips somebody brings come in and are a story at once: all of them one scene, one after the other, in the order in which they were chosen, and what comes
 * in a folder in the order of the names. Its time line is opened with them, and there or on the board one press makes each a scene of its own. A folder with the table of the kit in it (story-kit/template) is taken whole, by the
 * kit's own `import`: then the table says what is asked and where each answer leads.
 *
 * The files lie aside until the story is made, so what does not work out leaves nothing behind. What is seen and heard stays as it was cut: only a
 * clip that some browser does not play is written anew.
 */
import { existsSync } from 'node:fs';
import { appendFile, copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { importFile } from 'openfilm/kernel/server/files';
import { createProject } from 'openfilm/kernel/server/projects';
import { forgetProject } from 'openfilm/plugin-server';
import { apartNames, openStory } from './core.mjs';
import { textOf } from './leave.mjs';
import { fromPackage, textsOf } from './package.mjs';
import { MediaError, finished, frameAt, isFinished, isPlain, probe } from './pack/media.mjs';
import { fileName } from './pack/offline.mjs';
import { by } from './speak.mjs';
import { importFilm, titleOf } from './table.mjs'; // story-kit/src/import.mjs, built beside the page

const ASIDE = 'pominis-films-';
const OLD = 6 * 60 * 60_000;
const TOGETHER = 2;
const SHEET = /\.(csv|xlsx?|numbers|ods)$/i;
const FILM = /\.(mp4|mov|m4v|webm|mkv|avi|mpe?g|mts|m2ts|wmv|flv)$/i;
const VIDEOS = 'assets/videos'; // where OpenFilm lays a clip that is brought in
const PACKAGE = 'assets/story/'; // and we the files of a package
const COVER = 'images/cover.jpg';
const CAME = 'came.txt';
const refused = (code, more) => ({ refused: { status: 422, code, message: code, ...more } });

const asideOf = (of) => {
  if (!/^[a-z0-9]{8,40}$/.test(of)) throw new Error('no such name');
  return join(tmpdir(), ASIDE + of);
};
/** One file as it comes, under the path it had in the folder it was in. */
export async function layAside(of, path, body) {
  const home = asideOf(of);
  if (!existsSync(home)) {
    // whoever went away in the middle has left theirs
    for (const name of await readdir(tmpdir()))
      if (name.startsWith(ASIDE) && Date.now() - (await stat(join(tmpdir(), name)).catch(() => ({ mtimeMs: Date.now() }))).mtimeMs > OLD)
        await rm(join(tmpdir(), name), { recursive: true, force: true });
    await mkdir(join(home, 'assets'), { recursive: true });
  }
  const { path: at } = await importFile(home, `assets/${path}`, body);
  await appendFile(join(home, CAME), `${at.split('/')[1]}\n`); // they come one after the other, as somebody has chosen them; a folder counts once
  return {};
}
export const leaveOut = (of) => rm(asideOf(of), { recursive: true, force: true });

/** Within a disk it is renamed, from one to another copied. */
async function move(from, to) {
  await mkdir(dirname(to), { recursive: true });
  try {
    await rename(from, to);
  } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    await copyFile(from, to);
    await rm(from, { force: true });
  }
}
const inOrder = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : 1);
/** The folder they came in, when it is one; else one that is called as the story shall be. */
async function folderOf(home, title) {
  const at = join(home, 'assets');
  const all = (await readdir(at, { withFileTypes: true })).filter(({ name }) => !name.startsWith('.'));
  if (all.length === 1 && all[0].isDirectory()) return join(at, all[0].name);
  const named = join(home, 'named', fileName(title));
  await mkdir(dirname(named), { recursive: true });
  await rename(at, named);
  return named;
}
/** `came`: what they were called as they came, first to last. */
async function filesIn(folder, came = []) {
  const all = await readdir(folder, { recursive: true, withFileTypes: true });
  const paths = all.filter((one) => one.isFile()).map((one) => relative(folder, join(one.parentPath, one.name)));
  const nth = (path) => came.indexOf(path.split(sep)[0].normalize('NFC')) + 1 || Infinity;
  return paths.filter((path) => !path.split(sep).some((part) => part.startsWith('.'))).sort((a, b) => nth(a) - nth(b) || inOrder(a, b));
}

const SCENE = { zh: '第 1 场', en: 'Scene 1', ja: 'シーン 1', ko: '장면 1', es: 'Escena 1' }; // as the board calls a new one
const END = { zh: '完', en: 'The end', ja: '終わり', ko: '끝', es: 'Fin' };
const UNTITLED = { zh: '未命名的故事', en: 'Untitled story', ja: '無題のストーリー', ko: '제목 없는 스토리', es: 'Historia sin título' };

/** The clips as one scene, cut together, or (`each`) each a scene of its own, one after the other: { story, files: [[from, to]], left }, `left`: files without a picture in them. */
async function scenesOf(folder, paths, { root, lang, title, each = false }) {
  const taken = new Set();
  const placeFor = (path) => {
    const name = basename(path, extname(path));
    for (let n = 1; ; n += 1) {
      const to = `${VIDEOS}/${name}${n > 1 ? ` ${n}` : ''}.mp4`;
      if (taken.has(to.toLowerCase()) || (root && existsSync(join(root, to)))) continue;
      taken.add(to.toLowerCase());
      return to;
    }
  };
  const made = [];
  const work = [...paths.entries()];
  const next = async () => {
    for (let one = work.shift(); one; one = work.shift()) {
      const [n, path] = one;
      const from = join(folder, path);
      try {
        const facts = await probe(from);
        if (!facts.video) throw new MediaError('no_video', path);
        const asIs = /\.mp4$/i.test(path) && (isFinished(facts) || (isPlain(facts) && !facts.audio));
        const file = asIs ? from : `${from}.plain.mp4`;
        if (!asIs) await finished(from, file);
        const { width = 0, height = 0, turned } = facts.video;
        made[n] = { path, file, upright: turned ? width > height : height > width, seconds: facts.seconds ?? facts.video.seconds ?? 0 };
      } catch (error) {
        if (!(error instanceof MediaError) || error.code === 'no_ffmpeg') throw error;
        made[n] = { path, broken: true };
      }
    }
  };
  await Promise.all(Array.from({ length: TOGETHER }, next));
  const clips = made.filter((one) => !one.broken);
  const left = made.filter((one) => one.broken).map((one) => basename(one.path));
  if (!clips.length) return { left };
  const files = clips.map(({ path, file }) => [file, placeFor(path)]);
  // what its card on the shelf shows, as the kit's `import` takes it, too
  const [{ file: first, seconds }] = clips;
  const cover = `${first}.cover.jpg`;
  const hasCover = !(root && existsSync(join(root, PACKAGE + COVER))) && (await frameAt(first, cover, seconds / 3).then(() => true, () => false)); // prettier-ignore
  const [[, item], ...more] = files;
  const alone = each && more.length > 0;
  const titles = apartNames(clips.map(({ path }) => titleOf(path)));
  const scenes = alone
    ? Object.fromEntries(
        clips.map((_, n) => [`s${n + 1}`, { kind: 'scene', title: titles[n], next: n + 1 < clips.length ? `s${n + 2}` : 'e1' }]),
      )
    : { s1: { kind: 'scene', title: more.length ? by(lang, SCENE) : titleOf(clips[0].path), next: 'e1' } };
  const story = {
    format: 'pominis.story',
    formatVersion: 3,
    episode: { title, aspect: clips.reduce((sum, one) => sum + (one.upright ? one.seconds : -one.seconds), 0) > 0 ? '9:16' : '16:9' },
    languages: { default: lang },
    start: 's1',
    nodes: {
      ...scenes,
      e1: { kind: 'ending', title: by(lang, END) },
    },
    studio: {
      clips: alone
        ? Object.fromEntries(files.map(([, to], n) => [`s${n + 1}`, { source: { type: 'video', item: to } }]))
        : { s1: { source: { type: 'video', item, ...(more.length ? { more: more.map(([, to]) => to) } : {}) } } },
      layout: {},
      playtest: { routes: {} },
      ...(hasCover ? { cover: { item: PACKAGE + COVER } } : {}),
    },
  };
  return { story, files: hasCover ? [...files, [cover, PACKAGE + COVER]] : files, left };
}
/** A folder with a table: { story, files, say }, or { wrong }, what has to be changed in it, row by row in the maker's own words. */
async function tableOf(folder, out) {
  const { lines, wrong } = await importFilm(folder, out);
  if (wrong) {
    // the kit says it to somebody at a command line: how many first, then each set in, then what is only worth a look
    const slips = lines
      .slice(1, lines.findIndex((line, n) => n > 0 && !line.startsWith('  ')) >>> 0)
      .filter((line) => line.startsWith('  '));
    return { wrong: (slips.length ? slips : lines).map((line) => line.trim()) };
  }
  const manifest = JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'));
  return {
    story: fromPackage(manifest, PACKAGE, await textsOf(manifest, (name) => readFile(join(out, name), 'utf8').catch(() => ''))),
    files: manifest.files.map(({ path }) => [join(out, path), PACKAGE + path]),
    left: [],
    say: lines[0],
  };
}

/** What lies aside becomes the story of a new project, or of `root`, which has none yet: { project, scenes, left, say }, or why not. */
export async function storyOf(of, { root = null, lang = 'en', title = '', each = false } = {}, begin = createProject) {
  const home = asideOf(of);
  try {
    if (!existsSync(home)) return refused('gone');
    const named = title.trim() || by(lang, UNTITLED);
    const folder = await folderOf(home, named);
    const came = await readFile(join(home, CAME), 'utf8').catch(() => '');
    const paths = await filesIn(folder, came.normalize('NFC').split('\n'));
    const films = paths.filter((path) => FILM.test(path));
    if (!films.length) return refused('no_clips');
    const made = paths.some((path) => SHEET.test(path))
      ? await tableOf(folder, join(home, 'out'))
      : await scenesOf(folder, films, {
          root,
          lang,
          each,
          title: title.trim() || (folder.startsWith(join(home, 'assets')) ? basename(folder) : named),
        });
    if (made.wrong) return refused('table', { lines: made.wrong });
    if (!made.story) return refused('unreadable', { files: made.left });
    const opened = openStory(made.story);
    if (!opened.ok) throw new Error(opened.findings[0].code);
    const { story } = opened;
    const project = root ? null : await begin(fileName(String(Object.values([story.episode.title].flat())[0] ?? '')));
    const to = root ?? project.path;
    try {
      for (const [from, path] of made.files) await move(from, join(to, path));
      await mkdir(join(to, 'story'), { recursive: true });
      await writeFile(join(to, 'story/story.json'), await textOf(to, story), { flag: 'wx' });
    } catch (error) {
      if (project) {
        await rm(project.path, { recursive: true, force: true });
        await forgetProject(project.id).catch(() => {});
      }
      throw error;
    }
    const scenes = Object.values(story.nodes).filter(({ kind }) => kind === 'scene').length;
    const cut = made.say || scenes > 1 ? {} : { cut: story.start }; // the time line that is opened with them
    return { ...(project ? { project: { id: project.id } } : {}), scenes, ...cut, left: made.left, ...(made.say ? { say: made.say } : {}) };
  } catch (error) {
    if (error.code === 'ENOSPC') return refused('disk_full');
    if (error instanceof MediaError) return refused(error.code === 'no_ffmpeg' ? 'no_ffmpeg' : 'other');
    throw error;
  } finally {
    await leaveOut(of);
  }
}
