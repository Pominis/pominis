/**
 * What the pictures, clips, music and noises of a story were made with: the words, the model, its settings and the files it was given, as OpenFilm notes it for
 * every file a service made (studio/server/media-made.mjs). In a package it stands beside who is who, as `notes.x.made`, by file: so it goes along only where
 * others may write on in the story (`credits.remix`, leave.mjs), and whoever opens it can see how each picture came to be, and make it again (remade.mjs).
 *
 *   { "images/3f0c….jpg": { kind: "image", prompt, model, settings: { ratio: "9:16" }, from: ["images/mara.jpg"], via } }
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const RECORDS = '.openfilm/media-made.json';
/** What can be asked for again with the same words. Voices are not among them: who speaks, and how, stands in `notes.cast`. */
export const KINDS = ['image', 'video', 'music', 'sfx'];
const SETTINGS = ['ratio', 'size', 'resolution', 'quality', 'duration', 'seconds'];
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const words = (value, most) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : undefined);
const short = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : words(value, 40));
const filled = (thing) => Object.fromEntries(Object.entries(thing).filter(([, value]) => value !== undefined));

/** One of them as it may stand in a package, whoever wrote it; null: it says nothing. `files`: which of those it was given are there. */
export function recordOf(one, files = () => null) {
  if (!plain(one) || !KINDS.includes(one.kind)) return null;
  const prompt = words(one.prompt, Infinity); /* as long as it is: what a model takes, it says itself */
  if (!prompt) return null;
  const settings = filled(Object.fromEntries(SETTINGS.map((name) => [name, short(plain(one.settings) ? one.settings[name] : undefined)])));
  const from = [
    ...new Set((Array.isArray(one.from) ? one.from : []).flatMap((file) => (typeof file === 'string' ? files(file) ?? [] : []))),
  ].slice(0, 20);
  return {
    kind: one.kind,
    prompt,
    ...filled({ model: words(one.model, 120), via: words(one.via, 40) }),
    ...(Object.keys(settings).length ? { settings } : {}),
    ...(from.length ? { from } : {}),
  };
}

/** By the path in the project, the last one of each: what a service was asked. {} where nothing is known. */
export async function madeWith(root) {
  const { made } = await readFile(join(root, RECORDS), 'utf8')
    .then(JSON.parse)
    .catch(() => ({}));
  const all = (plain(made) ? Object.values(made) : []).filter((one) => plain(one) && typeof one.path === 'string' && plain(one.args));
  return Object.fromEntries(
    all
      .toSorted((a, b) => (a.at ?? 0) - (b.at ?? 0))
      .map(({ path, verb, model, via, args, refs }) => [
        path,
        {
          kind: verb,
          prompt: args.prompt,
          model,
          via,
          settings: args,
          from: (Array.isArray(refs) ? refs : []).map((ref) => ref?.path),
        },
      ]),
  );
}

const PICTURE = /\.(?:png|jpe?g|webp)$/i;
const stem = (path) => path.replace(PICTURE, '');
/** The record of a file. A picture that came in another form than it is kept in (WebP made into PNG) has its name still; and a picture out of a clip is not the clip. */
function recordFor(records, path, file) {
  const exact = records[path];
  const one =
    exact ??
    (PICTURE.test(path) ? Object.entries(records).find(([name]) => PICTURE.test(name) && stem(name) === stem(path))?.[1] : undefined);
  return one && (one.kind === 'image') === PICTURE.test(file) ? one : undefined;
}
/** For a package: `there` is which file of it came from which of the project, [[path in the project, its name in the package]]. Undefined: nothing to say. */
export function madeIn(records, there) {
  const named = new Map(there);
  const all = there.flatMap(([path, file]) => {
    const one = recordOf(recordFor(records, path, file), (from) => named.get(from));
    return one ? [[file, one]] : [];
  });
  return all.length ? Object.fromEntries(all) : undefined;
}
