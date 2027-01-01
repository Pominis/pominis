/**
 * The people, places and things of the stories in OpenFilm's own page of subjects, and behind the @ of a picture or a clip on its canvas: read where they are
 * (`story/looks.json`, `story/cast.json`), so there is one of each and none that grows old. Those of the story that is open stand first; the same somebody in
 * another episode stands there once. What is taken into another project is copied into it, as OpenFilm does with a subject of its own.
 */
import { createHash } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { listProjects } from 'openfilm/kernel/server/projects';
import { imageSize } from 'openfilm/service';
import { sizeOf } from './cut.mjs';
import { CAST, LOOKS, readCast } from './pictures.mjs';
import { people } from './eyes/frame.mjs';
import { known, see } from './eyes/known.mjs';
import { toldIn } from '../../pominis/web/story-name.mjs';

const KINDS = { person: 'person', place: 'place', thing: 'object' };
const read = async (root, file) => {
  try {
    return JSON.parse(await readFile(join(root, file), 'utf8'));
  } catch {
    return null;
  }
};
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
/** Everybody of one story who has a picture. */
async function of({ id: project, path: root }) {
  const [looks, cast] = await Promise.all([read(root, LOOKS), read(root, CAST)]);
  const { people } = readCast(cast);
  return (Array.isArray(looks?.looks) ? looks.looks : []).flatMap(({ name, kind = 'person', look = '' } = {}) => {
    const mine = people[name];
    if (!KINDS[kind] || !mine || !existsSync(join(root, mine.picture))) return [];
    const role = mine.brought && !mine.sheet ? 'face' : 'turnaround'; // a face and a whole figure on one picture
    return [
      { id: `story.${project}.${hash(name)}`, name, kind: KINDS[kind], about: String(look), role, root, picture: mine.picture, project },
    ];
  });
}
async function all(first, language) {
  const there = (await listProjects()).filter((one) => !one.missing);
  const projects = (language ? toldIn(there, language) : there).sort((a, b) => Number(b.id === first) - Number(a.id === first));
  return (await Promise.all(projects.map(of))).flat();
}
const looking = new Set();
/**
 * The part of a picture somebody is known by, in its own pixels: a square around the face in it. Undefined: there is none, or nobody has looked yet; then it is
 * looked for beside everything else, and is there when they are asked for again.
 */
export async function faceIn(root, picture) {
  const file = join(root, picture);
  const size = imageSize(await readFile(file).catch(() => Buffer.alloc(0)));
  if (!size) return undefined;
  const { w, h } = size;
  const seen = known(root)[picture];
  if (!seen && !looking.has(file)) {
    looking.add(file);
    void see(root, [picture], w > h).catch(() => {});
  }
  const [face] = people(seen?.faces);
  if (!face) return undefined;
  const side = Math.min(w, h, Math.round(Math.max(face.w * w, face.h * h) * 2.1));
  const within = (middle, long) => Math.round(Math.max(0, Math.min(long - side, middle - side / 2)));
  return {
    crop: { x: within((face.x + face.w / 2) * w, w), y: within((face.y + face.h * 0.45) * h, h), w: side, h: side },
    stage: { w, h },
  };
}
/** For their page, in its own words. `project`: the one that is open; `language`: the page's. */
export async function subjects(project, language = '') {
  const met = new Set();
  const some = (await all(project, language)).filter(
    (one) => !met.has(`${one.name}\n${one.about}`) && met.add(`${one.name}\n${one.about}`),
  );
  return Promise.all(
    some.map(async ({ id, name, kind, about, role, root, picture, project: at }) => {
      const face = kind === 'person' ? await faceIn(root, picture) : undefined;
      const url = `/api/projects/${encodeURIComponent(at)}/media?what=frame&path=${encodeURIComponent(picture)}&ms=0&w=640`;
      /* look.css shows the half with the face */
      const seen = { role, url: role === 'turnaround' ? `${url}&sheet` : url, ...(face ? { face } : {}) };
      return { id, name, kind, about, created: 0, pictures: [seen] };
    }),
  );
}
/** One of them, for a picture or a clip of this project: the file itself where it is of this story, else a copy. Null: gone meanwhile. */
export async function subject(root, id) {
  const one = (await all('')).find((other) => other.id === id);
  if (!one) return null;
  const { name, kind, about, picture } = one;
  const [wide = 1, high = 1] = await sizeOf(join(one.root, picture)).catch(() => []);
  const role = wide > 1.2 * high ? 'turnaround' : 'face'; // by its role their canvas gives it a frame, and one that lies would be cut off at both sides
  let path = picture;
  if (one.root !== root) {
    path = `assets/characters/${hash(`${one.project} ${picture}`)}${extname(picture)}`;
    await mkdir(dirname(join(root, path)), { recursive: true });
    if (!existsSync(join(root, path))) await cp(join(one.root, picture), join(root, path), { mode: constants.COPYFILE_FICLONE });
  }
  return { name, kind, about, pictures: [{ role, path }] };
}
const ENDS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };
const LOOKS_LIKE = { '.png': /^\x89PNG/, '.jpg': /^\xff\xd8\xff/, '.webp': /^RIFF[^]{4}WEBP/ };
/**
 * One made of a picture somebody gives where no project is open (the "@" of the first page): kept by OpenFilm's own hand among the person's subjects, which
 * takes a picture out of a project, so it lies in a folder of its own for that moment. Null: it is no picture, or has no name.
 */
export async function made(bytes, { name, kind, about = '', type }) {
  const end = ENDS[type.split(';')[0].trim()];
  if (!name.trim() || !end || !LOOKS_LIKE[end].test(bytes.subarray(0, 12).toString('latin1'))) return null;
  const { saveCharacter } = await import('../canvas/characters.mjs');
  const root = await realpath(await mkdtemp(join(tmpdir(), 'subject-')));
  try {
    await writeFile(join(root, `picture${end}`), bytes);
    return { subject: await saveCharacter(root, { name, kind, about, pictures: [{ role: 'face', path: `picture${end}` }] }) };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
