/**
 * A ZIP with a story in it, read as a careful player does (section 5 of the format). It may come from anybody, so nothing in it is believed:
 * the manifest must be one of the format, only the files it lists are taken, each with the size and the hash it says, under the names the
 * format allows, and nothing is written outside the folder it is given. Refused: locked files, links, two files of one name, a picture or a
 * sound that unpacks to very much more than it was, a path that leads out. What else lies in it (the player, its page) is never read.
 * Pictures and sounds may be packed once more, though our packer does not: Safari unpacks what it fetches, and a computer's own "Compress" packs all of it.
 *
 * Or a `story.json` alone, as a person or a program has written it: then what it says is taken, and the pictures and sounds it names, which are
 * files beside it, did not come along.
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, open, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw, inflateRawSync } from 'node:zlib';
import * as core from '../core.mjs';
import { checkShape } from '../core.mjs';
import { textsOf } from '../package.mjs';

const MANIFEST = 'manifest.json';
const TEXT = 8 * 1024 * 1024;
const LOOK = 1024 * 1024;
const ENTRIES = 60_000;
const FULL = 0xffffffff;
/** A picture, a sound or a film hardly gets smaller by packing; what gets so many times larger is made to fill a disk. */
const SWELLS = 20;
export class OpenError extends Error {
  constructor(code, detail = '') {
    super(detail || code);
    this.code = code;
  }
}
const wrong = (detail) => new OpenError('damaged', detail);

/** A file of this computer, as everything here reads it: its size, a piece of it, a stretch of it as a stream (`to` is the last byte). */
async function onDisk(path) {
  const file = await open(path, 'r');
  return {
    size: (await file.stat()).size,
    read: async (from, length) => {
      const data = Buffer.alloc(length);
      await file.read(data, 0, length, from);
      return data;
    },
    stream: (from, to) => createReadStream(path, { start: from, end: to }),
    close: () => file.close(),
  };
}

async function directory(file) {
  const { size } = file;
  const before = Math.min(size, 65_557);
  const tail = await file.read(size - before, before);
  const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new OpenError('no_zip');
  const [count, bytes, from] = [tail.readUInt16LE(end + 10), tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
  if (from === FULL || count === 0xffff) throw new OpenError('too_large');
  if (count > ENTRIES || bytes > 32 * TEXT || from + bytes > size) throw wrong('its list of files');
  const list = await file.read(from, bytes);
  const entries = [];
  for (let at = 0, n = 0; n < count; n += 1) {
    if (at + 46 > bytes || list.readUInt32LE(at) !== 0x02014b50) throw wrong('its list of files');
    const [name, extra, words] = [list.readUInt16LE(at + 28), list.readUInt16LE(at + 30), list.readUInt16LE(at + 32)];
    entries.push({
      name: list.toString('utf8', at + 46, at + 46 + name),
      locked: Boolean(list.readUInt16LE(at + 8) & 1),
      method: list.readUInt16LE(at + 10),
      packed: list.readUInt32LE(at + 20),
      size: list.readUInt32LE(at + 24),
      link: ((list.readUInt32LE(at + 38) >>> 16) & 0o170000) === 0o120000,
      at: list.readUInt32LE(at + 42),
    });
    at += 46 + name + extra + words;
  }
  return { size, entries };
}

/** A story without its files; null: it is no JSON. */
async function openText(path) {
  if ((await stat(path)).size > TEXT) return null;
  let raw;
  try {
    raw = JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
  if (core.isNewer(raw) && /story/.test(raw.format)) throw new OpenError('newer');
  const opened = core.openStory(raw);
  if (!opened.ok)
    throw opened.findings[0].code === 'shape_format' ? new OpenError('no_story') : wrong(`story.json: ${opened.findings[0].code}`);
  const { studio, x: _x, cover: _c, pictures, clips, music, sounds, voices, ...story } = opened.story;
  const manifest = { ...story, format: 'interactive-story', formatVersion: 1, clips: {}, files: [] };
  const named = Object.keys({ ...pictures, ...clips, ...music, ...sounds, ...voices, ...studio.clips }).length > 0;
  return { manifest, credits: null, bare: named, verify: async () => manifest, extract: async () => manifest, close: async () => {} };
}

/** { manifest, credits, further, verify(), extract(folder), close() }, `further`: how many episodes lie behind this one, opened by their number (`which`), and `bare` for a story.json whose files are not here. Throws OpenError: no_zip, no_story, newer, damaged, too_large.
 *  `path`: a file here, or whatever reads like one (`onDisk`): a server need not fetch a large ZIP before it opens it. */
export async function openPackage(path, which = 0) {
  const file = typeof path === 'string' ? await onDisk(path) : path;
  try {
    const head = await file.read(0, 2);
    if (head.toString() !== 'PK' && typeof path === 'string') {
      const alone = await openText(path);
      if (alone) await file.close();
      if (alone) return alone;
    }
    const { size, entries: all } = await directory(file);
    const entries = all.filter(({ name }) => !name.endsWith('/') && !name.startsWith('__MACOSX/') && !/(^|\/)\._/.test(name));
    const depth = ({ name }) => name.split('/').length;
    const found = entries
      .filter(({ name }) => name.split('/').at(-1) === MANIFEST)
      .sort((a, b) => depth(a) - depth(b) || (a.name < b.name ? -1 : 1));
    if (!found[which] || (found[1] && depth(found[1]) === depth(found[0]))) throw new OpenError('no_story'); // the first episode lies above the others (offline.mjs `together`)
    const home = found[which].name.slice(0, -MANIFEST.length);
    const names = new Set();
    const inside = new Map();
    for (const one of entries) {
      const low = one.name.toLowerCase();
      if (names.has(low) || one.name.startsWith('/') || one.name.split(/[\\/]/).includes('..')) throw wrong(one.name);
      names.add(low);
      if (one.name.startsWith(home)) {
        if (one.locked || one.link || (one.method !== 0 && one.method !== 8)) throw wrong(one.name);
        inside.set(one.name.slice(home.length), one);
      }
    }
    const where = async (one) => {
      const head = await file.read(one.at, 30);
      if (head.readUInt32LE(0) !== 0x04034b50) throw wrong(one.name);
      const from = one.at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
      if (from + one.packed > size) throw wrong(one.name);
      return from;
    };
    const small = async (one, most) => {
      if (one.size > most || one.packed > most) throw wrong(one.name);
      const data = await file.read(await where(one), one.packed);
      const plain = one.method ? inflateRawSync(data, { maxOutputLength: most }) : data;
      if (plain.length !== one.size) throw wrong(one.name);
      return plain;
    };
    const data = await small(inside.get(MANIFEST), TEXT);
    let manifest;
    try {
      manifest = JSON.parse(data.toString('utf8'));
    } catch {
      throw wrong(MANIFEST);
    }
    if (manifest?.format !== 'interactive-story') throw new OpenError('no_story');
    if (manifest.formatVersion > 1) throw new OpenError('newer');
    const bad = checkShape(manifest, { published: true, bytes: data.length }).filter(
      (one) => one.level === 'error' && !['shape_text_length', 'shape_own_parent'].includes(one.code),
    );
    if (bad.length) throw wrong(`${MANIFEST}: ${bad[0].code}`);
    const named = entries.find((one) => home && one.name === `${home.replace(/[^/]+\/$/, '')}CREDITS.md`);
    const credits = named && !named.locked && !named.link ? await small(named, 256 * 1024) : null;
    /** Every listed file, or `only` those, checked; written below `folder` when there is one. One that is there already (its name holds its hash) stays. */
    const read = async (folder, only = null) => {
      for (const { path: name, bytes, sha256 } of manifest.files) {
        if (only && !only.includes(name)) continue;
        const one = inside.get(name);
        if (!one || one.size !== bytes || !core.isPackagePath(name)) throw wrong(name);
        const text = name.endsWith('.vtt');
        if (one.method && !text && one.size > SWELLS * one.packed) throw wrong(name);
        const hash = createHash('sha256');
        const to = folder && !(only && existsSync(join(folder, name))) && join(folder, name);
        if (to) await mkdir(dirname(to), { recursive: true });
        if (text) {
          const plain = await small(one, LOOK);
          hash.update(plain);
          if (to) {
            const out = await open(to, 'wx');
            try {
              await out.writeFile(plain);
            } finally {
              await out.close();
            }
          }
        } else {
          const from = await where(one);
          let left = bytes;
          const look = new Transform({
            transform(piece, _how, next) {
              left -= piece.length;
              if (left < 0) return next(wrong(name)); // it says it is smaller than it is
              hash.update(piece);
              next(null, to ? piece : undefined);
            },
          });
          const source = one.packed ? file.stream(from, from + one.packed - 1) : null;
          const sink = to
            ? createWriteStream(to, { flags: 'wx' })
            : async (rest) => {
                for await (const _ of rest);
              };
          if (source)
            await pipeline([source, ...(one.method ? [createInflateRaw()] : []), look, sink]).catch((error) => {
              throw /^Z_/.test(error.code ?? '') ? wrong(name) : error;
            });
        }
        if (hash.digest('hex') !== sha256) throw wrong(name);
      }
      return manifest;
    };
    const texts = await textsOf(manifest, async (name) => {
      const one = inside.get(name);
      return one ? (await small(one, LOOK)).toString('utf8') : '';
    });
    return {
      manifest,
      text: data.toString('utf8'),
      texts,
      credits,
      further: found.length - 1,
      verify: () => read(null),
      extract: read,
      close: () => file.close(),
    };
  } catch (error) {
    await file.close();
    throw error;
  }
}
