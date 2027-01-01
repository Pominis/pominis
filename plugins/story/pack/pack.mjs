/**
 * A story and the files it names become a package of the format (section 5): `manifest.json` and what lies beside it, nothing else.
 * Works on any folder with a story/story.json; it needs Node and ffmpeg, no Studio (cli.mjs does it from a terminal).
 *
 * What goes in: the scenes a viewer can get to, with the files they show and play, and who has made it (leave.mjs). What stays at home:
 * everything else, that is `studio`, drafts beside the story, notes of tools (`x`), names and places of files; and where others may not write an
 * ending of their own, who is who and what each picture was to show. What is not made yet is left out and named in `left`: such a scene is read as text.
 *
 * Files are made side by side and kept in `keep` under what they were made from, so the next time only what is new is made.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, constants, mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import * as core from '../core.mjs'; // whole: a Studio that runs while its files are renewed still has the core built before
import { checkShape, earlierVoices, isSeen, linesOf, reachable } from '../core.mjs';
import { forPlayer, sourcesOf } from '../credits.mjs';
import { NEARER, leaves } from '../again.mjs';
import { madeIn, madeWith } from '../made.mjs';
import { leaving, numbered, signed } from '../leave.mjs';
import { pictureOf } from '../names.mjs';
import { pieceOf } from '../voices.mjs';
import { cameIn } from './came.mjs';
import {
  FACE_SIDE,
  MediaError,
  RECIPE,
  boxes,
  clip,
  firstFrame,
  frameAt,
  moving,
  picture,
  probe,
  run,
  secondsIn,
  sound,
} from './media.mjs';

export const MANIFEST = 'manifest.json';
const own = (map, key) => (map && Object.hasOwn(map, key) ? map[key] : undefined);
/** A story that cannot be packed: `findings` say what is wrong with it. */
export class PackError extends Error {
  constructor(code, detail = '', findings = []) {
    super(detail || code);
    this.code = code;
    this.findings = findings;
  }
}

// ---------------------------------------------------------------- the story without the Studio

const without = (thing, keep = null) => {
  if (!thing || typeof thing !== 'object' || Array.isArray(thing)) return thing;
  const { x, ...rest } = thing;
  const kept = keep?.(x);
  return kept ? { ...rest, x: kept } : rest;
};
const each = (map, change) => Object.fromEntries(Object.entries(map).map(([key, value]) => [key, change(value)]));
const condition = (one) => {
  const { all, any, not, ...rest } = without(one);
  return {
    ...rest,
    ...(all ? { all: all.map(condition) } : {}),
    ...(any ? { any: any.map(condition) } : {}),
    ...(not ? { not: condition(not) } : {}),
  };
};
/** A way out of a node, or a node: its own notes and those of its changes and conditions go. */
const path = (one) =>
  Object.fromEntries(
    Object.entries(without(one)).map(([key, value]) => [
      key,
      key === 'do' && Array.isArray(value) ? value.map((change) => without(change)) : key === 'if' ? condition(value) : value,
    ]),
  );
/** What stays of `x`, because the story is the same again with it when it is brought back: the names of what it remembers, and who is a person. */
const memory = (x) => {
  const name = typeof x?.name === 'string' ? x.name : undefined;
  const values =
    x?.values && typeof x.values === 'object'
      ? Object.fromEntries(Object.entries(x.values).filter(([, word]) => typeof word === 'string'))
      : undefined;
  return name || values ? { ...(name ? { name } : {}), ...(values ? { values } : {}) } : null;
};
const persons = (x) =>
  Array.isArray(x?.people) && x.people.length ? { people: x.people.filter((name) => typeof name === 'string') } : null;
function node(one) {
  const bare = path(one);
  const kept = persons(one.x);
  if (kept) bare.x = kept;
  if (Array.isArray(bare.options)) bare.options = bare.options.map(path);
  if (Array.isArray(bare.cases)) bare.cases = bare.cases.map(path);
  if (Array.isArray(bare.remarks)) bare.remarks = bare.remarks.map(path);
  if (bare.timeout) bare.timeout = path(bare.timeout);
  if (bare.outcomes) bare.outcomes = each(bare.outcomes, path);
  if (bare.fallback) bare.fallback = without(bare.fallback);
  return bare;
}
const asked = (one, into) => {
  for (const part of [...(one.all ?? []), ...(one.any ?? []), ...(one.not ? [one.not] : [])]) asked(part, into);
  for (const name of [one.visited, one.picked]) if (name !== undefined) into.add(name.split('.')[0]);
};
/** The scenes a viewer can get to; one beside them only where a condition asks about it, or the condition would name nothing. */
function shownNodes(story) {
  const keep = new Set();
  const todo = [story.start];
  while (todo.length)
    for (const id of reachable({ ...story, start: todo.pop() }))
      if (!keep.has(id)) {
        keep.add(id);
        const names = new Set();
        const it = story.nodes[id];
        for (const part of [...(it.options ?? []), ...(it.cases ?? []), ...(it.remarks ?? [])]) if (part.if) asked(part.if, names);
        todo.push(...names);
      }
  return Object.fromEntries(Object.entries(story.nodes).filter(([id]) => keep.has(id)));
}
/** The story in the public format: a draft of it, before its files are there. */
export function published(story) {
  const {
    format: _f,
    formatVersion: _v,
    studio: _s,
    storyId: _i,
    cover: _c,
    clips: _l,
    files: _o,
    notes: _n,
    seconds: _t,
    x: _x,
    ...rest
  } = story;
  const out = { format: 'interactive-story', formatVersion: 1, ...rest };
  for (const field of ['series', 'episode', 'languages', 'credits']) if (out[field]) out[field] = without(out[field]);
  if (out.parents) out.parents = out.parents.map((one) => without(one));
  if (out.variables) out.variables = each(out.variables, (one) => without(one, memory));
  out.nodes = each(shownNodes(story), node);
  return out;
}

/** How the captions of a scene look that somebody has cut (core/look.ts): all of them, and single ones in the language that is spoken, by their number in its file. */
function looksOf(cut) {
  const own = Object.fromEntries(
    (cut.captions ?? []).flatMap(({ look }, n) => {
      const safe = core.safeLook(look);
      return safe ? [[n + 1, safe]] : [];
    }),
  );
  const all = core.safeLook(cut.look);
  return all || Object.keys(own).length ? { captionLook: { ...(all ? { all } : {}), ...(Object.keys(own).length ? { own } : {}) } } : {};
}

const heardIn = ({ language, music }) => ({ ...(language ? { spoken: language } : {}), ...(music ? { music: true } : {}) });

/** A sound or a video with how long it lasts, and how a file stands in the list of a package. */
export const withLength = async (one) => {
  const seconds = /\.(mp4|m4a)$/.test(one.name) ? await secondsIn(one.file) : null;
  return seconds ? { ...one, seconds } : one;
};
export const listed = ({ name, bytes, sha256, seconds }) => ({ path: name, bytes, sha256, ...(seconds ? { seconds } : {}) });

const THINKS = 5; // seconds until somebody has chosen, where a clock would give them more
/** How long a way through it is, the shortest and the longest, for its cover: { seconds: [least, most] }; null where nobody can say. In a story one can go round in it is the shortest way to each ending, for the longest has no end. `clips`, `voices`: seconds by scene, and by scene, language and line. */
export function lengthOf(story, clips, voices) {
  const { routes } = core.enumerateRoutes(story, clips, voices); // of very many ways the first 256
  if (!routes.length || routes.some((one) => one.seconds === null)) return null;
  const all = routes.map(
    (one) =>
      one.seconds -
      one.nodes.reduce((sum, id) => {
        const { kind, timer } = story.nodes[id];
        return sum + (kind === 'choice' && timer > THINKS ? timer - THINKS : 0);
      }, 0),
  );
  return { seconds: [Math.min(...all), Math.max(...all)].map((n) => Math.max(1, Math.round(n))) };
}

// ---------------------------------------------------------------- files

const LOOK = 1024 * 1024;
export function hashOf(file) {
  return new Promise((done, fail) => {
    const hash = createHash('sha256');
    let bytes = 0;
    createReadStream(file, { highWaterMark: LOOK })
      .on('data', (data) => {
        hash.update(data);
        bytes += data.length;
      })
      .on('error', fail)
      .on('end', () => done({ sha256: hash.digest('hex'), bytes }));
  });
}
/** A file of a package, made by a packer of ours and carrying its hash as its name, is taken as it is: a story that went out and came back does not get worse. */
const MADE = /(?:^|[-/\\])([0-9a-f]{12})\.(jpg|m4a|mp4)$/;
async function asItIs(file, kind, sha256, bytes) {
  const found = MADE.exec(file);
  if (
    !found ||
    !sha256.startsWith(found[1]) ||
    found[2] !== { picture: 'jpg', face: 'jpg', moving: 'mp4', voice: 'm4a', sound: 'm4a', music: 'm4a', quiet: 'm4a' }[kind.split(' ')[0]]
  )
    return false;
  if (found[2] === 'jpg') {
    // nothing but the picture: no camera's or program's words in it
    if (bytes > 3 * LOOK) return false;
    const data = await readFile(file);
    if (data.readUInt16BE(0) !== 0xffd8) return false;
    for (let at = 2; at + 4 < data.length; at += 2 + data.readUInt16BE(at + 2)) {
      if (data[at] !== 0xff) return false;
      const mark = data[at + 1];
      if (mark === 0xda) return true;
      if (mark === 0xe1 || mark === 0xed || mark === 0xfe) return false;
    }
    return false;
  }
  // the box for a file's words is there and empty, as ffmpeg leaves it
  const outer = await boxes(file);
  const index = outer.find(([name]) => name === 'moov');
  const names = outer.map(([name]) => name);
  if (!index || names.includes('uuid') || names.indexOf('moov') > names.indexOf('mdat')) return false;
  const handle = await open(file, 'r');
  try {
    const data = Buffer.alloc(index[2]);
    await handle.read(data, 0, data.length, index[1]);
    const at = data.indexOf('udta');
    if (at < 0 || (at === data.lastIndexOf('udta') && data.readUInt32BE(at - 4) === 61)) return !data.includes('mdta');
  } finally {
    await handle.close();
  }
  return Object.keys((await probe(file)).tags).every((name) =>
    /^(major_brand|minor_version|compatible_brands|aigc|copyright)$/i.test(name),
  );
}

/** What has been made for a story before, and how fast this computer makes such things. */
class Shelf {
  constructor(folder) {
    this.folder = folder;
    this.file = join(folder, 'made.json');
    this.made = {};
    this.seen = {};
    this.speed = null;
    this.used = new Set();
  }
  async read() {
    try {
      const kept = JSON.parse(await readFile(this.file, 'utf8'));
      if (kept.recipe === RECIPE) {
        this.made = kept.made ?? {};
        this.seen = kept.seen ?? {};
      }
      this.speed = kept.speed ?? null;
    } catch {
      /* the first time */
    }
    return this;
  }
  /** What stands in a file, known again by its size and date. */
  async hash(root, name) {
    const at = join(root, name);
    const { size, mtimeMs } = await stat(at);
    const known = this.seen[name];
    if (known?.[0] === size && known[1] === mtimeMs) return known[2];
    const { sha256 } = await hashOf(at);
    this.seen[name] = [size, mtimeMs, sha256];
    return sha256;
  }
  async has(key) {
    const one = own(this.made, key);
    if (!one) return null;
    const there = await stat(join(this.folder, one.file)).catch(() => null);
    if (there?.size !== one.bytes || Math.abs(there.mtimeMs - one.at) > 2) return null;
    this.used.add(key);
    return one;
  }
  async write() {
    await mkdir(this.folder, { recursive: true });
    const part = `${this.file}.${process.pid}`;
    await writeFile(part, JSON.stringify({ recipe: RECIPE, speed: this.speed, made: this.made, seen: this.seen }));
    await rename(part, this.file);
  }
  /** What this story has not used this time goes. */
  async tidy() {
    this.made = Object.fromEntries(Object.entries(this.made).filter(([key]) => this.used.has(key)));
    const kept = new Set(Object.values(this.made).map((one) => one.file));
    for (const name of await readdir(this.folder).catch(() => []))
      if (!kept.has(name) && name !== 'made.json') await rm(join(this.folder, name), { force: true });
  }
}

// ---------------------------------------------------------------- what is wanted

const EFFORT = { picture: 1, face: 1, moving: 4, voice: 2, sound: 2, music: 8, clip: 30, frame: 2 };
/** A file that is taken as it is costs next to nothing. */
const stays = (one) => one.came || (!one.area && !one.of && MADE.test(one.name));
const weight = (one) => EFFORT[one.kind.split(' ').at(-1)] * (stays(one) ? 0.05 : 1);
/** Seconds of one computer for one unit of the above, until this one has shown its own. */
const PACE = 0.05;
const SIZE = { picture: 115_000, face: 25_000, moving: 900_000, voice: 45_000, sound: 45_000, music: 700_000 };

/**
 * Every file of the package, by what it is made from. `need(kind, name)` says that a file of the project is wanted as a picture, a voice …
 * and gives its key, null when it is not there.
 */
async function wishes(root, story, nodes, came) {
  const inside = resolve(root);
  const list = new Map();
  const left = [];
  const there = new Map();
  const file = async (name) => {
    if (typeof name !== 'string') return false;
    if (!there.has(name)) {
      const at = resolve(root, name);
      there.set(name, at.startsWith(inside + sep) && Boolean((await stat(at).catch(() => null))?.isFile()));
    }
    return there.get(name);
  };
  const need = async (kind, name, more = {}) => {
    if (!(await file(name))) return null;
    const role = kind.split(' ').at(-1);
    if (role !== 'face' && !more.area && !more.of && (await came?.same(name))) more = { ...more, came: came.file(name) }; // it goes out as it came in
    const key = JSON.stringify([kind, name, more.prefix ?? '', more.area ?? null]);
    if (!list.has(key)) list.set(key, { kind, name, ...more });
    return key;
  };
  const quiet = new Set(story.studio.quiet ?? []);
  const heard = (kind, name, prefix) => need(quiet.has(name) ? `quiet ${kind}` : kind, name, { prefix });
  const language = story.languages.default;
  /** One picture: the file, and for other languages other files; when it moves, its video and the picture that begins with. */
  const pictured = async (one, face) => {
    const area = one.area;
    const moves = !face && one.video && (await file(one.video));
    const entry = { still: {}, moves: {} };
    for (const [tag, name] of [[language, moves ? one.video : one.item], ...Object.entries(one.items ?? {})]) {
      const video = /\.(mp4|mov|webm|m4v)$/i.test(name);
      const key = video ? await need('moving', name, { area }) : null;
      if (video) {
        if (key) {
          if (!face) entry.moves[tag] = key;
          const still = tag === language ? one.item : came?.first(name);
          entry.still[tag] = await need(face ? 'face' : 'picture', name, {
            of: key,
            area,
            instead: still,
            ...(still && !face && !area && still !== name && (await came?.same(name)) && (await came.same(still))
              ? { came: came.file(still) }
              : {}),
          });
        }
      } else {
        const drawn = await need(face ? 'face' : 'picture', name, { area });
        if (drawn) entry.still[tag] = drawn;
      }
    }
    if (!face && core.isFilm(one.item) && entry.moves[language]) {
      const { video, seconds } = await probe(join(root, one.item)).catch(() => ({}));
      const long = video?.seconds ?? seconds;
      if (long) entry.stays = Math.round(long * 1000) / 1000;
    } // a clip of the maker's own is seen to its end
    return entry.still[language] ? entry : null;
  };
  const openly = story.credits?.remix !== false;
  const who = openly ? await leaves(root, story.languages.default) : null;
  const records = openly ? await madeWith(root) : {};
  const shows = (one) => {
    const known = one.alt ? null : pictureOf(one.item);
    const what = known && who?.shows[known.key];
    return what ? { alt: `${one.area ? NEARER[/^zh/i.test(language) ? 'zh' : 'en'] : ''}${what}`.slice(0, 200) } : {};
  }; // what it shows, for who cannot see it and for who writes on
  const scenes = {};
  for (const [id, one] of Object.entries(nodes)) {
    const bound = own(story.studio.clips, id) ?? {};
    const made = {};
    if (one.kind === 'choice' || one.kind === 'branch' || one.kind === 'ending') {
      // what moves behind a question
      const key = bound.source ? await need('quiet clip', bound.source.item, { prefix: `${id}-` }) : null;
      if (key) scenes[id] = { clip: key };
      else if (bound.source) left.push({ scene: id, what: 'clip', count: 1 });
      continue;
    }
    // a scene somebody has cut: its video, as loud as it was mixed; its pictures go along for who hears the story in another language
    const cut = one.kind === 'scene' ? core.cutOf(story, id) : null;
    const film = cut && (await need(bound.source && !quiet.has(bound.source.item) ? 'clip' : 'quiet clip', cut.item, { prefix: `${id}-` })); // out of clips that were brought it is made as loud as those are
    if (cut && !film) left.push({ scene: id, what: 'clip', count: 1 });
    if (one.kind === 'scene' && bound.source && !film) {
      const key = await need(quiet.has(bound.source.item) ? 'quiet clip' : 'clip', bound.source.item, { prefix: `${id}-` });
      const rest = bound.source.more?.length ?? 0; // seen only once they are cut together (takeover.mjs)
      if (key) scenes[id] = { clip: key };
      if (!key || rest) left.push({ scene: id, what: 'clip', count: rest + (key ? 0 : 1) });
      if (key) continue;
    }
    if (film) {
      scenes[id] = { clip: film, cut };
      if (!Object.entries(bound.voices ?? {}).some(([tag, lines]) => tag !== cut.language && Object.keys(lines).length)) continue;
    }
    const pictures = [];
    let missing = 0;
    let moment = null;
    for (const said of (bound.pictures ?? []).slice(0, one.kind === 'scene' ? undefined : 1)) {
      const { item: _i, items: _o, video: _v, area: _a, ...when } = said;
      if (!openly && !came?.told(when.alt)) delete when.alt; // what is told to whoever cannot see it stays, where the file it came as said it already
      const drawn = await pictured(said, one.kind !== 'scene');
      if (drawn) {
        if (!pictures.length && missing) moment = true;
        const { stays, ...files } = drawn;
        pictures.push({ ...files, when: { ...when, ...shows(said), ...(stays ? { stays: Math.min(stays, core.LIMITS.stays) } : {}) } });
      } else missing += 1;
    }
    if (pictures.length) {
      delete pictures[0].when.from;
      if (moment) delete pictures[0].when.at;
    } // the first one stands from the first line on
    if (one.kind !== 'scene') {
      if (pictures.length) scenes[id] = { pictures };
      continue;
    }
    if (missing) left.push({ scene: id, what: 'picture', count: missing });
    else if (!pictures.length) left.push({ scene: id, what: 'pictures', count: 0 });
    if (!pictures.length) continue;
    made.pictures = pictures;
    const sounds = [];
    for (const { item, ...when } of bound.sounds ?? []) {
      const key = when.loop ? await need('quiet music', item, { prefix: 'place-' }) : await heard('sound', item, `${id}-`);
      /* a place is a loop, as quiet as it came */ if (key) sounds.push({ key, when });
      else left.push({ scene: id, what: 'sound', count: 1 });
    }
    if (sounds.length) made.sounds = sounds;
    const voices = {};
    let silent = 0;
    for (const [tag, lines] of Object.entries(bound.voices ?? {})) {
      if (film && tag === cut.language) continue;
      const text = typeof one.text === 'object' && one.text ? own(one.text, tag) : tag === language ? one.text : undefined;
      const before = earlierVoices(story, id, tag);
      const list_ = [];
      for (const { whole } of linesOf(text ?? '')) {
        const name = own(lines, whole) ?? (isSeen(whole) ? undefined : own(lines, own(before, whole)));
        /* in brackets nobody speaks, but for who does in a clip of the maker's own */ const key =
          name === undefined ? null : await heard('voice', name, `${id}-`);
        if (name !== undefined && !key) silent += 1;
        list_.push(key);
      }
      if (list_.some(Boolean)) voices[tag] = list_;
    }
    if (silent) left.push({ scene: id, what: 'voice', count: silent });
    if (Object.keys(voices).length) made.voices = voices;
    scenes[id] = { ...scenes[id], ...made };
  }
  const music = {};
  for (const name of new Set(
    Object.values(nodes).flatMap((one) => (one.kind === 'scene' && one.music && one.music !== 'silence' ? [one.music] : [])),
  )) {
    const item = own(story.studio.music, name)?.item;
    const key = item ? await need(quiet.has(item) || !pieceOf(item) ? 'quiet music' : 'music', item, { prefix: `${name}-` }) : null;
    /* a person's own file is as quiet as they made it; only a louder one goes down */ if (key) music[name] = key;
    else if (item) left.push({ scene: null, what: 'music', count: 1 });
  }
  const chosen = story.studio.cover;
  let cover = chosen?.item ? await pictured(chosen, false) : null;
  const from =
    !cover &&
    (chosen?.node && scenes[chosen.node]
      ? chosen.node
      : scenes[story.start]
      ? story.start
      : Object.keys(scenes).find((id) => nodes[id].kind === 'scene'));
  if (!cover && from) {
    if (scenes[from].pictures) cover = scenes[from].pictures[0];
    else {
      const name = list.get(scenes[from].clip).name;
      list.set('cover', { kind: 'frame', name });
      cover = { still: { [language]: 'cover' } };
    }
  }
  const faces = {};
  for (const [name, file_] of Object.entries(who?.faces ?? {})) faces[name] = await need('picture', file_); // who is who, for whoever goes on with it
  const front = came && !from && came.fronts && isDeepStrictEqual({ item: chosen?.item }, came.cover) ? came.fronts : null; // the site's own cards were made for this cover
  const fronts = {};
  for (const [name, file_] of Object.entries(front ?? {})) {
    const keys = {};
    for (const [tag, one] of typeof file_ === 'string' ? [['', file_]] : Object.entries(file_)) {
      const item = came.at(one);
      const key = (await came.same(item)) && (await need(/\.mp4$/.test(one) ? 'quiet clip' : 'picture', item));
      if (key) keys[tag] = key;
    }
    if (Object.keys(keys).length) fronts[name] = typeof file_ === 'string' ? keys[''] : keys;
  }
  return {
    list,
    scenes,
    music,
    cover,
    fronts,
    left,
    notes: who && Object.values(faces).every(Boolean) ? { ...who.notes, faces } : null,
    records,
  };
}

async function planned(root, story, keep) {
  const shelf = await new Shelf(keep).read();
  const body = published(story);
  const came = await cameIn(root, (name) => shelf.hash(root, name));
  const wish = await wishes(root, story, body.nodes, came);
  for (const one of wish.list.values())
    one.key = [
      one.kind,
      one.prefix ?? '',
      await shelf.hash(root, one.name),
      one.area ? one.area.map((share) => share.toFixed(4)).join() : '',
      one.of ? 'first' : '',
      ...(one.came ? [one.came.path] : []),
    ].join('|');
  const todo = [];
  let bytes = 0;
  let effort = 0;
  const met = new Set();
  for (const [key, one] of wish.list) {
    if (met.has(one.key)) continue;
    met.add(one.key);
    one.had = await shelf.has(one.key);
    const { size } = await stat(join(root, one.name));
    // a clip goes along about as large as it is; of the others one knows what comes of them
    bytes +=
      one.had?.bytes ?? (stays(one) || one.kind.endsWith('clip') ? size : Math.min(SIZE[one.kind.split(' ').at(-1)] ?? 115_000, size));
    if (!one.had) {
      todo.push(key);
      effort += weight(one);
    }
  }
  const count = (kinds) =>
    new Set([...wish.list.values()].filter((one) => kinds.includes(one.kind.split(' ').at(-1))).map((one) => one.key)).size;
  return {
    shelf,
    body,
    came,
    wish,
    todo,
    effort,
    plan: {
      bytes: Math.round(bytes + 900_000),
      seconds: Math.ceil(effort * (shelf.speed ?? PACE) + 1),
      left: wish.left,
      counts: { pictures: count(['picture']), moving: count(['moving']), voices: count(['voice']), music: count(['music']) },
    },
  };
}
/** What packing would take, without making anything: about how many bytes and seconds, and what is missing. */
export const estimate = async ({ root, story, keep, me = null }) => (await planned(root, await leaving(root, story, me), keep)).plan;

/** An early word about a story nobody can play: links that lead nowhere, no beginning. Files play no part in it. */
export function problems(story) {
  return checkShape({ ...published(story), storyId: 'aaaa', clips: {}, files: [] }, { published: true }).filter(
    (one) => one.level === 'error' && one.code !== 'shape_text_length',
  );
}

/**
 * Makes the files and the manifest. `progress({ done, of, seconds })`: effort done, the whole, about how long still. Gives
 * { manifest, text, files: [{ name, file }], left, bytes }: names as in the package, files where they lie in `keep`. `me`: who sits here (leave.mjs `maker`).
 */
export async function pack({
  root,
  story: given,
  me = null,
  keep,
  signal,
  progress = () => {},
  jobs = Math.max(2, Math.min(6, availableParallelism() - 2)),
  again = true,
}) {
  const story = await numbered(root, await leaving(root, given, me));
  const wrong = problems(story);
  if (wrong.length) throw new PackError('story_open', wrong[0].code, wrong);
  const { closed } = signed(given, me);
  if (closed) throw new PackError('closed', `${closed} has not agreed to changes`);
  await mkdir(keep, { recursive: true });
  const { shelf, body, came, wish, todo, effort, plan } = await planned(root, story, keep);
  const { list, scenes, music, cover, fronts, left } = wish;
  await run('ffmpeg', ['-hide_banner', '-version'], signal);
  // one after the other where one is made from the other: the video of a picture, then its first picture
  const began = performance.now();
  let done = 0;
  const speed = shelf.speed ?? PACE;
  const result = new Map();
  let count = 0;
  const tell = () => {
    const gone = (performance.now() - began) / 1000;
    const pace = done > Math.min(40, effort / 4) ? gone / done : speed;
    progress({ done, of: effort, seconds: Math.max(0, Math.ceil((effort - done) * pace)) });
  };
  const make = async (one) => {
    const kind = one.kind.split(' ').at(-1);
    const quiet = one.kind.startsWith('quiet ');
    const from = join(root, one.name);
    const out = join(keep, `.part-${process.pid}-${(count += 1)}`);
    let more = {};
    try {
      const { size } = await stat(from);
      const sha256 = await shelf.hash(root, one.name);
      const first = one.of ? list.get(one.of) : null;
      const still =
        first && again && one.instead && /^images\//.test(one.instead.split('/').slice(-2).join('/')) ? join(root, one.instead) : null; // a moving picture that came in a package has its first picture beside it
      if (one.came) {
        await copyFile(join(root, came.at(one.came.path)), out, constants.COPYFILE_FICLONE);
        if (['music', 'voice', 'clip'].includes(kind))
          more = { seconds: one.came.seconds ?? Number((await probe(from, signal)).seconds.toFixed(3)) };
      } else if (
        still &&
        (await asItIs(from, 'moving', sha256, size)) &&
        (await stat(still).catch(() => null)) &&
        (await asItIs(still, 'picture', await shelf.hash(root, one.instead), (await stat(still)).size))
      )
        await copyFile(still, out, constants.COPYFILE_FICLONE);
      else if (again && !one.area && !first && kind !== 'face' && (await asItIs(from, one.kind, sha256, size))) {
        await copyFile(from, out, constants.COPYFILE_FICLONE);
        if (kind === 'music' || kind === 'voice') more = { seconds: Number((await probe(from, signal)).audio.seconds.toFixed(6)) };
      } else if (first)
        await firstFrame(join(keep, (await result.get(first.key)).file), out, { side: kind === 'face' ? FACE_SIDE : undefined, signal });
      else if (kind === 'picture' || kind === 'face')
        await picture(from, out, { side: kind === 'face' ? FACE_SIDE : undefined, area: one.area, signal });
      else if (kind === 'moving') await moving(from, out, { area: one.area, signal });
      else if (kind === 'frame') {
        const { seconds } = await probe(from, signal);
        await frameAt(from, out, Math.min(1, (seconds ?? 0) / 2), signal);
      } else if (kind === 'clip') more = await clip(from, out, { quiet, signal });
      else more = await sound(from, out, { kind, quiet, signal });
      const { sha256: hash, bytes } = await hashOf(out);
      const [folder, ending] =
        kind === 'picture' || kind === 'face' || kind === 'frame'
          ? ['images', 'jpg']
          : kind === 'moving' || kind === 'clip'
          ? ['clips', 'mp4']
          : ['audio', 'm4a'];
      const name = one.came?.path ?? `${folder}/${kind === 'frame' ? 'cover' : `${one.prefix ?? ''}${hash.slice(0, 12)}`}.${ending}`;
      const file = name.replace(/\//g, '-');
      await rename(out, join(keep, file));
      const made = { path: name, file, bytes, sha256: hash, at: (await stat(join(keep, file))).mtimeMs, ...more };
      shelf.made[one.key] = made;
      shelf.used.add(one.key);
      done += weight(one);
      tell();
      return made;
    } catch (error) {
      await rm(out, { force: true });
      if (error instanceof MediaError && error.code !== 'no_ffmpeg') throw Object.assign(error, { name: 'MediaError', source: one.name });
      throw error;
    }
  };
  const firstOnes = [...list.values()].sort(
    (a, b) => Number(Boolean(a.of)) - Number(Boolean(b.of)) || EFFORT[b.kind.split(' ').at(-1)] - EFFORT[a.kind.split(' ').at(-1)],
  ); // the long ones first, so that nothing long is left for the end
  const stop = new AbortController();
  const both = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  signal = both;
  tell();
  const waiting = [];
  for (const one of firstOnes)
    if (!result.has(one.key)) {
      if (one.had) result.set(one.key, Promise.resolve(one.had));
      else {
        let settle;
        result.set(
          one.key,
          new Promise((yes, no) => {
            settle = [yes, no];
          }),
        );
        result.get(one.key).catch(() => {});
        waiting.push([one, settle]);
      }
    }
  const worker = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [one, [yes, no]] = next;
      try {
        both.throwIfAborted();
        yes(await make(one));
      } catch (error) {
        no(error);
        throw error;
      }
    }
  };
  try {
    await Promise.all(
      Array.from({ length: jobs }, () =>
        worker().catch((error) => {
          waiting.length = 0;
          if (!stop.signal.aborted) stop.abort(error);
          throw error;
        }),
      ),
    );
  } catch (error) {
    await shelf.write().catch(() => {});
    throw stop.signal.reason ?? error;
  }
  if (effort > 30) shelf.speed = Number(((performance.now() - began) / 1000 / effort).toFixed(4));

  const files = new Map();
  const used = async (key) => {
    const one = await result.get(list.get(key).key);
    files.set(one.path, one);
    return one;
  };
  const named = async (keys) => {
    const out = {};
    for (const [tag, key] of Object.entries(keys)) out[tag] = (await used(key)).path;
    return Object.keys(out).length > 1 ? out : Object.values(out)[0];
  };
  const each_ = async (keys) => {
    const out = {};
    for (const [tag, key] of Object.entries(keys)) out[tag] = (await used(key)).path;
    return out;
  };
  const language = story.languages.default;
  const parts = { clips: {}, pictures: {}, music: {}, sounds: {}, voices: {} };
  const texts = [];
  for (const [id, one] of Object.entries(scenes)) {
    if (one.clip) {
      const made = await used(one.clip);
      const captions = {};
      const { source } = own(story.studio.clips, id) ?? {};
      const brought = one.cut ? null : source?.said && { captions: source.said[source.language ?? language], look: source.look };
      for (const [tag, cues] of Object.entries(
        brought || one.cut
          ? core.clipCaptions(story, id)
          : core.saidCaptions(body.nodes[id].text, language, { seconds: made.seconds, names: core.namesIn?.(body) }),
      )) {
        const kept = await came?.captions(id, tag, cues);
        if (!kept && !cues.length) continue;
        const { name, data } = kept ?? { name: `subs/${id}-${tag}.vtt`, data: Buffer.from(vtt(cues)) };
        if (!texts.some((one) => one.name === name)) texts.push({ name, data }); // two scenes may have the same words, in one file
        captions[tag] = name;
      }
      parts.clips[id] = {
        file: made.path,
        seconds: made.seconds,
        ...(Object.keys(captions).length ? { captions } : {}),
        ...(one.cut || source ? heardIn(core.clipHeard(story, id)) : {}),
        ...(one.cut || brought ? looksOf(one.cut ?? brought) : {}),
      };
    }
    if (one.pictures) {
      const shown = [];
      for (const { still, moves, when } of one.pictures) {
        const video = Object.keys(moves).length ? await named(moves) : null;
        shown.push({
          file: await named(still),
          ...(video && (typeof video === 'object' || own(moves, language)) ? { video } : {}),
          ...when,
        });
      }
      parts.pictures[id] = shown;
    }
    if (one.sounds)
      parts.sounds[id] = await Promise.all(
        one.sounds.map(async ({ key, when }) => {
          const made = await used(key);
          return { file: made.path, ...when, ...(when.loop ? { seconds: made.seconds } : {}) };
        }),
      );
    if (one.voices) {
      parts.voices[id] = {};
      for (const [tag, keys] of Object.entries(one.voices))
        parts.voices[id][tag] = await Promise.all(keys.map(async (key) => key && (await used(key)).path));
    }
  }
  for (const [name, key] of Object.entries(music)) {
    const made = await used(key);
    parts.music[name] = { file: made.path, seconds: made.seconds };
  }
  const front = cover ? await named(cover.still) : null;
  const cards = {};
  for (const [name, keys] of Object.entries(fronts)) cards[name] = typeof keys === 'string' ? (await used(keys)).path : await each_(keys);
  const { faces, ...told } = wish.notes ?? {};
  const cast =
    faces &&
    (await Promise.all(told.cast.map(async (one) => (faces[one.name] ? { ...one, picture: (await used(faces[one.name])).path } : one))));
  /* how each of the files that go along was made; of a picture that goes along whole and in parts, the whole one is what another was made from */
  const there = [];
  for (const { name, instead, key } of [...list.values()].toSorted((a, b) => Boolean(b.area) - Boolean(a.area))) {
    const one = name && key ? await result.get(key) : null;
    if (one && files.has(one.path)) there.push([/^images\//.test(one.path) ? instead ?? name : name, one.path]); // what stands before a clip moves is a picture of its own
  }
  const how = madeIn(wish.records, there);
  const notes = faces || how ? { ...told, ...(cast ? { cast } : {}), ...(how ? { x: { made: how } } : {}) } : null;
  const all = [
    ...(await Promise.all(
      [...files.values()].map(({ path: name, file, bytes, sha256 }) => withLength({ name, file: join(keep, file), bytes, sha256 })),
    )),
    ...texts.map(({ name, data }) => ({ name, data, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') })),
  ].sort((a, b) => (a.name < b.name ? -1 : 1));
  const spoken = {};
  for (const [id, one] of Object.entries(scenes))
    for (const [tag, keys] of Object.entries(one.voices ?? {})) {
      const text = body.nodes[id].text;
      const lines = linesOf((typeof text === 'string' ? text : text?.[tag]) ?? '');
      for (const [n, key] of keys.entries())
        if (key && lines[n])
          ((spoken[id] ??= {})[tag] ??= {})[lines[n].whole] = (await used(key)).seconds ?? core.readingSeconds(lines[n].whole);
    }
  for (const [id, one] of Object.entries(scenes)) {
    const text = body.nodes[id].text;
    const lines = linesOf((typeof text === 'string' ? text : text?.[language]) ?? '');
    for (const { when } of one.pictures ?? []) {
      const line = when.stays && lines[(when.from ?? 1) - 1];
      if (line) {
        const mine = ((spoken[id] ??= {})[language] ??= {});
        mine[line.whole] = Math.max(mine[line.whole] ?? 0, when.stays - core.AFTER_VOICE_SECONDS);
      }
    }
  } // as long as its clip
  const long = lengthOf(
    body,
    Object.fromEntries(
      await Promise.all(
        Object.entries(scenes)
          .filter(([, one]) => one.clip)
          .map(async ([id, one]) => [id, { seconds: (await used(one.clip)).seconds }]),
      ),
    ),
    spoken,
  );
  const names = [...(body.credits?.sources ?? []), ...forPlayer(sourcesOf(root, story), body.languages.default)].filter(
    (one, n, list) => list.findIndex((other) => other.url === one.url && other.name === one.name) === n,
  ); // whose sounds are in it
  const made = {
    ...body,
    ...(names.length ? { credits: { ...body.credits, sources: names } } : {}),
    ...(notes ? { notes } : {}),
    ...long,
    storyId: story.storyId,
    clips: parts.clips,
    ...Object.fromEntries(
      ['pictures', 'music', 'sounds', 'voices'].flatMap((what) => (Object.keys(parts[what]).length ? [[what, parts[what]]] : [])),
    ),
    files: all.map(listed),
    ...(front ? { cover: front } : {}),
    ...(Object.keys(cards).length ? { x: { fronts: cards } } : {}),
  };
  const manifest = came?.whole(made) ?? made;
  const text = came?.unchanged(manifest) ?? `${JSON.stringify(manifest, null, 1)}\n`;
  const bad = checkShape(manifest, { published: true, bytes: Buffer.byteLength(text) }).filter((one) => one.level === 'error');
  if (bad.length) throw new PackError('package_wrong', `${bad[0].code} ${bad[0].place ?? bad[0].path ?? ''}`, bad);
  await shelf.tidy();
  await shelf.write();
  return {
    manifest,
    text,
    files: all,
    left,
    made: todo.length,
    plan,
    seconds: (performance.now() - began) / 1000,
    bytes: all.reduce((sum, one) => sum + one.bytes, Buffer.byteLength(text)),
  };
}

const stamp = (seconds) => {
  const ms = Math.round(seconds * 1000);
  const two = (value) => String(value).padStart(2, '0');
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}.${String(
    ms % 1000,
  ).padStart(3, '0')}`;
};
export const vtt = (cues) =>
  `${[
    'WEBVTT',
    ...cues.map((cue, at) =>
      [
        at + 1,
        `${stamp(cue.start)} --> ${stamp(cue.end)}`,
        ...cue.text
          .split('\n')
          .filter(Boolean)
          .map((line) => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')),
      ].join('\n'),
    ),
  ].join('\n\n')}\n`;
