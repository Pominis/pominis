/**
 * Things out of the library, or out of another project, for a story that begins with them: made ready to be used in it, and kept beside it for its assistant
 * (given.mjs). And what somebody has brought into their projects so far, for the window they are picked in (pominis/page/home/Library.tsx).
 */
import { createReadStream, existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { listProjects } from 'openfilm/kernel/server/projects';
import { isFilm } from './core.mjs';
import { ownClip } from './clips.mjs';
import { GIVEN, nothing, readGiven } from './given.mjs';
import { MediaError, probe } from './pack/media.mjs';
import { save } from './plan.mjs';
import { MUSIC, level, measure } from '../../pominis/money/level.mjs';

const KINDS = { music: 'music', sound: 'sounds', video: 'clips', image: 'pictures' };
const [STILL, HEARD] = [/\.(png|jpe?g|webp)$/i, /\.(m4a|mp3|wav|ogg|flac|aac)$/i];
const LONG = 20; // a recording of the person's own that goes on for so many seconds lies under a scene; a shorter one is a sound in it
const text = (value, most) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
/** Within the project's assets, and there. */
const there = (root, path) =>
  typeof path === 'string' && /^assets\/[^\0]+$/.test(path) && !path.split('/').includes('..') && existsSync(join(root, path));

/** Music that is louder than ours would drown who speaks: a copy of it is as loud as the library's. */
async function lowered(root, path) {
  const { lufs } = await measure(join(root, path)).catch(() => ({ lufs: null }));
  if (lufs === null || lufs <= MUSIC + 1) return path;
  const copy = `assets/audio/music/own-${basename(path)}`;
  await mkdir(join(root, dirname(copy)), { recursive: true });
  await copyFile(join(root, path), join(root, copy));
  return (await level(root, copy, 'music')).path;
}
/** One thing that lies in the project, made ready to be used in a story: { kind, name, path, find? }, or null: it is nothing a story can use. */
async function ready(root, { kind, name, path, find }) {
  if (!there(root, path)) return null;
  const called = text(name, 60) || basename(path, extname(path));
  if (STILL.test(path)) return { kind: 'image', name: called, path };
  if (isFilm(path)) return { kind: 'video', name: called, path: (await ownClip(root, path)).item };
  if (!HEARD.test(path)) return null;
  const own = !/^(music|sound)$/.test(kind);
  const as = own ? ((await probe(join(root, path))).seconds >= LONG ? 'music' : 'sound') : kind;
  return {
    ...{ kind: as, name: called, path: as === 'music' && !find ? await lowered(root, path) : path },
    ...(/^(music|sound)\/[\w-]+$/.test(find ?? '') ? { find } : {}),
  };
}
/** Keeps what was picked: `{ things, lost }`, what each of it is and by which file the assistant finds it, and the names of what cannot be used. */
export async function give(root, { style, things = [] }) {
  const given = nothing();
  const words = text(style?.words, 600);
  if (words) given.style = { id: text(style.id, 40), name: text(style.name, 60), words };
  const lost = [];
  const said = await Promise.all(
    things.slice(0, 40).map((one) =>
      ready(root, one).catch((error) => {
        if (error instanceof MediaError) return null;
        throw error;
      }),
    ),
  );
  said.forEach((one, n) => {
    if (!one) return lost.push(text(things[n].name, 60));
    const { kind, ...rest } = one;
    given[KINDS[kind]].push(rest);
  });
  if (given.style || said.some(Boolean)) await save(root, GIVEN, given);
  return { things: said.filter(Boolean), lost };
}

// ---------------------------------------------------------------- what somebody has brought into their projects

const KIND = { image: STILL, video: /\.(mp4|mov|webm|m4v)$/i, audio: HEARD };
const kindOf = (name) => Object.keys(KIND).find((kind) => KIND[kind].test(name));
const MOST = 600;
const TYPES = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  aac: 'audio/aac',
};
/** One of them to be heard or seen there; false: there is none. */
export async function sendBrought(root, path, res) {
  const type =
    TYPES[
      extname(path ?? '')
        .slice(1)
        .toLowerCase()
    ];
  if (!type || !there(root, path)) return false;
  const { size } = await stat(join(root, path));
  res.writeHead(200, { 'content-type': type, 'content-length': size, 'cache-control': 'private, max-age=3600' });
  await pipeline(createReadStream(join(root, path)), res).catch(() => {});
  return true;
}
/** Files of the person's own in every project but the example, the newest first: they lie in assets/ itself or in images, videos and audios there (leave.mjs `OWN`). For the library's window. */
export async function broughtFiles() {
  const projects = (await listProjects()).filter((one) => !one.missing && !existsSync(join(one.path, '.openfilm/sample.json')));
  const all = await Promise.all(
    projects.map(async ({ id, name, path: root }) => {
      const given = await readGiven(root);
      const taken = new Set([...given.music, ...given.sounds, ...given.clips, ...given.pictures].map((one) => one.path)); // came out of the library itself
      const files = await Promise.all(
        ['assets', 'assets/images', 'assets/videos', 'assets/audios'].map((dir) =>
          readdir(join(root, dir), { withFileTypes: true }).then(
            (list) => list.filter((one) => one.isFile() && !one.name.startsWith('.')).map((one) => `${dir}/${one.name}`),
            () => [],
          ),
        ),
      );
      return Promise.all(
        files
          .flat()
          .filter((path) => kindOf(path) && !taken.has(path))
          .map(async (path) => ({
            ...{ project: id, story: name, path, name: basename(path), kind: kindOf(path) },
            at: Math.round((await stat(join(root, path)).catch(() => ({ mtimeMs: 0 }))).mtimeMs),
          })),
      );
    }),
  );
  return all
    .flat()
    .sort((a, b) => b.at - a.at)
    .slice(0, MOST);
}
