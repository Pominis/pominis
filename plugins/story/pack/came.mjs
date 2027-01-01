/**
 * What a project keeps of the film it was brought back from, so that whatever nobody has touched goes out exactly as it came in: every file byte for
 * byte under the name it had, its captions, the cards the site shows it with, and, when nothing at all is another, the very manifest.
 *   story/came.json   { base: where its files lie, manifest: the text of it }
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual as alike } from 'node:util';
import { checkShape } from '../core.mjs';
import { saidOf } from '../package.mjs';

const CAME = 'story/came.json';
/** Where the cards lie: they are the site's, and no pictures of the story. */
const CARDS = 'story/came/';
export async function keepCame(root, base, manifest) {
  await mkdir(join(root, 'story'), { recursive: true });
  await writeFile(join(root, CAME), `${JSON.stringify({ base, manifest })}\n`);
}
/** Its files, by where each goes in a project: [folder, paths]. */
export function placesOf(manifest, base) {
  const { files, notes: _n, ...rest } = manifest;
  const cards = new Set(Object.values(rest.x?.fronts ?? {}).flatMap(list));
  const used = new Set(
    JSON.stringify({ ...rest, x: undefined })
      .match(/"(?:[^"\\]|\\.)*"/g)
      ?.map((one) => JSON.parse(one)),
  );
  const alone = files.map((one) => one.path).filter((path) => cards.has(path) && !used.has(path));
  return [
    [base, files.map((one) => one.path).filter((path) => !alone.includes(path))],
    [CARDS, alone],
  ];
}
const list = (one) => (typeof one === 'string' ? [one] : Object.values(one ?? {}));
const thing = (value) => value !== null && typeof value === 'object';
/**
 * What this Studio does not know of a story that came, a field of a newer one or the notes of somebody else's tool (`x`), goes out again where it stood
 * (section 8 of the format). Only what came with the story: notes that were made here stay here (pack.mjs). In a list a thing is the same with the same id or file.
 */
function withWhatCame(now, was) {
  const strange = new Set(
    checkShape(was)
      .filter(({ code }) => code === 'shape_unknown_field')
      .map(({ place }) => place),
  );
  const walk = (a, b, place) => {
    for (const [key, value] of Object.entries(b)) {
      const at = `${place}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
      if (!Object.hasOwn(a, key)) {
        if (!Array.isArray(a) && (key === 'x' || strange.has(at) || place.endsWith('/x'))) a[key] = structuredClone(value);
      } else if (thing(value) && thing(a[key])) {
        const [one, other] = [a[key], value];
        if (!Array.isArray(b) || (one.id === other.id && alike(one.file, other.file))) walk(one, other, at);
      }
    }
  };
  const { fronts: _cards, ...notes } = was.x ?? {}; // the cards are the site's, and this Studio knows them
  const out = structuredClone(now);
  walk(out, { ...was, x: thing(was.x) && !Array.isArray(was.x) ? notes : was.x }, '');
  if (alike(out.x, {}) || out.x === undefined) delete out.x;
  return out;
}
/** Null: this story was made here. `hash(name)`: of a file of the project. */
export async function cameIn(root, hash) {
  let base;
  let text;
  let manifest;
  try {
    ({ base, manifest: text } = JSON.parse(await readFile(join(root, CAME), 'utf8')));
    manifest = JSON.parse(text);
  } catch {
    return null;
  }
  const [, [, cards]] = placesOf(manifest, base);
  const at = (path) => (cards.includes(path) ? CARDS : base) + path;
  const files = new Map(manifest.files.map((one) => [at(one.path), one]));
  const long = new Map(); // as it says how long each is
  for (const one of [
    ...Object.values(manifest.clips ?? {}),
    ...Object.values(manifest.music ?? {}),
    ...Object.values(manifest.sounds ?? {}).flat(),
  ])
    if (one.seconds) long.set(base + one.file, one.seconds);
  const known = new Map();
  const same = (name) => {
    const one = files.get(name);
    if (!one) return Promise.resolve(false);
    if (!known.has(name))
      known.set(
        name,
        stat(join(root, name)).then(
          async ({ size }) => size === one.bytes && (await hash(name)) === one.sha256,
          () => false,
        ),
      );
    return known.get(name);
  };
  const own = manifest.languages.default;
  /** The picture each film begins with, as it came: of every language that has a film of its own. */
  const first = new Map();
  for (const { file, video } of Object.values(manifest.pictures ?? {}).flat())
    if (typeof video === 'object')
      for (const [tag, name] of Object.entries(video))
        first.set(base + name, base + (typeof file === 'string' ? file : file[tag] ?? file[own]));
  const cover = manifest.cover && {
    item: base + (list(manifest.cover).length > 1 ? manifest.cover[own] ?? list(manifest.cover)[0] : list(manifest.cover)[0]),
  };
  /** What its pictures show, as anybody can read it in the file it came as. */
  const told = new Set(Object.values(manifest.pictures ?? {}).flatMap((all) => all.map(({ alt }) => JSON.stringify(alt))));
  return {
    told: (alt) => told.has(JSON.stringify(alt)),
    /** It lies there as it came. */
    same,
    at,
    file: (name) => ({ path: files.get(name).path, ...(long.has(name) ? { seconds: long.get(name) } : {}) }),
    /** The picture this film of the project came with; undefined: it is another film, or the same in every language. */
    first: (name) => first.get(name),
    cover,
    fronts: manifest.x?.fronts ?? null,
    /** The manifest that goes out, with what of the one that came nobody here knows. */
    whole: (now) => withWhatCame(now, manifest),
    /** The caption file it came with, when these are its words; null: they are others. */
    async captions(id, tag, cues) {
      const { [id]: clip } = manifest.clips ?? {};
      const name = clip?.captions?.[tag];
      if (!name || !(await same(base + name))) return null;
      const data = await readFile(join(root, base + name));
      const words = saidOf({ captions: { [tag]: name } }, new Map([[name, data.toString('utf8')]]), own).said[tag];
      const bare = (all) => all.map(({ start, end, text: said }) => [start, end, said]);
      return alike(bare(words), bare(cues)) ? { name, data } : null;
    },
    /** The text it came with, when this one says the same; else null. How long a way through it is may have been counted another way. */
    unchanged(now) {
      const plain = ({ seconds: _long, files: all, ...rest }) => ({
        ...rest,
        files: Object.fromEntries(all.map(({ path, sha256 }) => [path, sha256])),
      });
      return alike(plain(now), plain(manifest)) ? text : null;
    },
  };
}
