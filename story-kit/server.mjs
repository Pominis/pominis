// plugins/story/pack/open.mjs
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, open, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInflateRaw, inflateRawSync } from "node:zlib";
import * as core from "./core.mjs";
import { checkShape } from "./core.mjs";

// plugins/story/package.mjs
import { cutMark, linesOf, parseVtt, pickText, upgradeManifest } from "./core.mjs";
async function textsOf(manifest, read) {
  const names = Object.values(manifest.clips ?? {}).flatMap(({ captions }) => Object.values(captions ?? {}));
  return new Map(await Promise.all([...new Set(names)].map(async (name) => [name, await read(name)])));
}

// plugins/story/pack/open.mjs
var MANIFEST = "manifest.json";
var TEXT = 8 * 1024 * 1024;
var LOOK = 1024 * 1024;
var ENTRIES = 6e4;
var FULL = 4294967295;
var SWELLS = 20;
var OpenError = class extends Error {
  constructor(code, detail = "") {
    super(detail || code);
    this.code = code;
  }
};
var wrong = (detail) => new OpenError("damaged", detail);
async function onDisk(path) {
  const file = await open(path, "r");
  return {
    size: (await file.stat()).size,
    read: async (from, length) => {
      const data = Buffer.alloc(length);
      await file.read(data, 0, length, from);
      return data;
    },
    stream: (from, to) => createReadStream(path, { start: from, end: to }),
    close: () => file.close()
  };
}
async function directory(file) {
  const { size } = file;
  const before = Math.min(size, 65557);
  const tail = await file.read(size - before, before);
  const end = tail.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (end < 0) throw new OpenError("no_zip");
  const [count, bytes, from] = [tail.readUInt16LE(end + 10), tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
  if (from === FULL || count === 65535) throw new OpenError("too_large");
  if (count > ENTRIES || bytes > 32 * TEXT || from + bytes > size) throw wrong("its list of files");
  const list = await file.read(from, bytes);
  const entries = [];
  for (let at = 0, n = 0; n < count; n += 1) {
    if (at + 46 > bytes || list.readUInt32LE(at) !== 33639248) throw wrong("its list of files");
    const [name, extra, words] = [list.readUInt16LE(at + 28), list.readUInt16LE(at + 30), list.readUInt16LE(at + 32)];
    entries.push({
      name: list.toString("utf8", at + 46, at + 46 + name),
      locked: Boolean(list.readUInt16LE(at + 8) & 1),
      method: list.readUInt16LE(at + 10),
      packed: list.readUInt32LE(at + 20),
      size: list.readUInt32LE(at + 24),
      link: (list.readUInt32LE(at + 38) >>> 16 & 61440) === 40960,
      at: list.readUInt32LE(at + 42)
    });
    at += 46 + name + extra + words;
  }
  return { size, entries };
}
async function openText(path) {
  if ((await stat(path)).size > TEXT) return null;
  let raw;
  try {
    raw = JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
  if (core.isNewer(raw) && /story/.test(raw.format)) throw new OpenError("newer");
  const opened = core.openStory(raw);
  if (!opened.ok)
    throw opened.findings[0].code === "shape_format" ? new OpenError("no_story") : wrong(`story.json: ${opened.findings[0].code}`);
  const { studio, x: _x, cover: _c, pictures, clips, music, sounds, voices, ...story } = opened.story;
  const manifest = { ...story, format: "interactive-story", formatVersion: 1, clips: {}, files: [] };
  const named = Object.keys({ ...pictures, ...clips, ...music, ...sounds, ...voices, ...studio.clips }).length > 0;
  return { manifest, credits: null, bare: named, verify: async () => manifest, extract: async () => manifest, close: async () => {
  } };
}
async function openPackage(path, which = 0) {
  const file = typeof path === "string" ? await onDisk(path) : path;
  try {
    const head = await file.read(0, 2);
    if (head.toString() !== "PK" && typeof path === "string") {
      const alone = await openText(path);
      if (alone) await file.close();
      if (alone) return alone;
    }
    const { size, entries: all } = await directory(file);
    const entries = all.filter(({ name }) => !name.endsWith("/") && !name.startsWith("__MACOSX/") && !/(^|\/)\._/.test(name));
    const depth = ({ name }) => name.split("/").length;
    const found = entries.filter(({ name }) => name.split("/").at(-1) === MANIFEST).sort((a, b) => depth(a) - depth(b) || (a.name < b.name ? -1 : 1));
    if (!found[which] || found[1] && depth(found[1]) === depth(found[0])) throw new OpenError("no_story");
    const home = found[which].name.slice(0, -MANIFEST.length);
    const names = /* @__PURE__ */ new Set();
    const inside = /* @__PURE__ */ new Map();
    for (const one of entries) {
      const low = one.name.toLowerCase();
      if (names.has(low) || one.name.startsWith("/") || one.name.split(/[\\/]/).includes("..")) throw wrong(one.name);
      names.add(low);
      if (one.name.startsWith(home)) {
        if (one.locked || one.link || one.method !== 0 && one.method !== 8) throw wrong(one.name);
        inside.set(one.name.slice(home.length), one);
      }
    }
    const where = async (one) => {
      const head2 = await file.read(one.at, 30);
      if (head2.readUInt32LE(0) !== 67324752) throw wrong(one.name);
      const from = one.at + 30 + head2.readUInt16LE(26) + head2.readUInt16LE(28);
      if (from + one.packed > size) throw wrong(one.name);
      return from;
    };
    const small = async (one, most) => {
      if (one.size > most || one.packed > most) throw wrong(one.name);
      const data2 = await file.read(await where(one), one.packed);
      const plain = one.method ? inflateRawSync(data2, { maxOutputLength: most }) : data2;
      if (plain.length !== one.size) throw wrong(one.name);
      return plain;
    };
    const data = await small(inside.get(MANIFEST), TEXT);
    let manifest;
    try {
      manifest = JSON.parse(data.toString("utf8"));
    } catch {
      throw wrong(MANIFEST);
    }
    if (manifest?.format !== "interactive-story") throw new OpenError("no_story");
    if (manifest.formatVersion > 1) throw new OpenError("newer");
    const bad = checkShape(manifest, { published: true, bytes: data.length }).filter(
      (one) => one.level === "error" && !["shape_text_length", "shape_own_parent"].includes(one.code)
    );
    if (bad.length) throw wrong(`${MANIFEST}: ${bad[0].code}`);
    const named = entries.find((one) => home && one.name === `${home.replace(/[^/]+\/$/, "")}CREDITS.md`);
    const credits = named && !named.locked && !named.link ? await small(named, 256 * 1024) : null;
    const read = async (folder, only = null) => {
      for (const { path: name, bytes, sha256 } of manifest.files) {
        if (only && !only.includes(name)) continue;
        const one = inside.get(name);
        if (!one || one.size !== bytes || !core.isPackagePath(name)) throw wrong(name);
        const text = name.endsWith(".vtt");
        if (one.method && !text && one.size > SWELLS * one.packed) throw wrong(name);
        const hash = createHash("sha256");
        const to = folder && !(only && existsSync(join(folder, name))) && join(folder, name);
        if (to) await mkdir(dirname(to), { recursive: true });
        if (text) {
          const plain = await small(one, LOOK);
          hash.update(plain);
          if (to) {
            const out = await open(to, "wx");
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
              if (left < 0) return next(wrong(name));
              hash.update(piece);
              next(null, to ? piece : void 0);
            }
          });
          const source = one.packed ? file.stream(from, from + one.packed - 1) : null;
          const sink = to ? createWriteStream(to, { flags: "wx" }) : async (rest) => {
            for await (const _ of rest) ;
          };
          if (source)
            await pipeline([source, ...one.method ? [createInflateRaw()] : [], look, sink]).catch((error) => {
              throw /^Z_/.test(error.code ?? "") ? wrong(name) : error;
            });
        }
        if (hash.digest("hex") !== sha256) throw wrong(name);
      }
      return manifest;
    };
    const texts = await textsOf(manifest, async (name) => {
      const one = inside.get(name);
      return one ? (await small(one, LOOK)).toString("utf8") : "";
    });
    return {
      manifest,
      text: data.toString("utf8"),
      texts,
      credits,
      further: found.length - 1,
      verify: () => read(null),
      extract: read,
      close: () => file.close()
    };
  } catch (error) {
    await file.close();
    throw error;
  }
}

// story-kit/src/check.mjs
import { existsSync as existsSync2 } from "node:fs";
import { open as open3, stat as stat3 } from "node:fs/promises";
import { join as join2 } from "node:path";
import { isPackagePath as isPackagePath2 } from "./core.mjs";

// plugins/story/pack/media.mjs
import { appendFile, open as open2, stat as stat2 } from "node:fs/promises";
var LOUDNESS = -14;
var MUSIC_LOUDNESS = -20;
var PICTURE_SIDE = 1600;
var FACE_SIDE = 320;
var MOVING_BYTES = 20 * 1024 * 1024;
var RECIPE = `3 jpeg ${PICTURE_SIDE}/${FACE_SIDE}, aac ${LOUDNESS}/${MUSIC_LOUDNESS} LUFS, h264 high 4.1`;
var PIXELS = 1920 * 1080;
async function boxes(path) {
  const file = await open2(path, "r");
  const found = [];
  try {
    const { size: total } = await file.stat();
    const head = Buffer.alloc(24);
    for (let at = 0; at + 8 <= total && found.length < 64; ) {
      const { bytesRead } = await file.read(head, 0, 24, at);
      let size = head.readUInt32BE(0);
      const name = head.toString("latin1", 4, 8);
      if (size === 1 && bytesRead >= 16) size = Number(head.readBigUInt64BE(8));
      else if (size === 0) size = total - at;
      if (size < 8 || !/^[\x20-\x7e\xa9]{4}$/.test(name)) break;
      found.push([name, at, size, name === "uuid" ? head.toString("hex", 8, 24) : ""]);
      at += size;
    }
  } finally {
    await file.close();
  }
  return found;
}

// plugins/story/pack/pack.mjs
import { createHash as createHash2 } from "node:crypto";
import { createReadStream as createReadStream2 } from "node:fs";
import * as core2 from "./core.mjs";
import { checkShape as checkShape3, earlierVoices as earlierVoices2, isSeen as isSeen2, linesOf as linesOf3, reachable as reachable2 } from "./core.mjs";

// plugins/story/again.mjs
import { narratorIn, pickText as pickText2, upgradeManifest as upgradeManifest2, voiceFromWords, voiceInWords } from "./core.mjs";

// plugins/story/leave.mjs
import { clipSound, clipsIn, forFile, isFilm, pickText as pickText3, reachable } from "./core.mjs";

// plugins/story/voices.mjs
import { SILENCE, earlierVoices, isDoubtful, isSeen, linesOf as linesOf2, namesIn, readingSeconds } from "./core.mjs";

// plugins/story/pack/came.mjs
import { checkShape as checkShape2 } from "./core.mjs";

// plugins/story/pack/pack.mjs
var LOOK2 = 1024 * 1024;
function hashOf(file) {
  return new Promise((done, fail) => {
    const hash = createHash2("sha256");
    let bytes = 0;
    createReadStream2(file, { highWaterMark: LOOK2 }).on("data", (data) => {
      hash.update(data);
      bytes += data.length;
    }).on("error", fail).on("end", () => done({ sha256: hash.digest("hex"), bytes }));
  });
}

// story-kit/src/complete.mjs
function usedFiles(story) {
  const found = /* @__PURE__ */ new Set();
  const add = (file) => {
    if (typeof file === "string") found.add(file);
    else if (file && typeof file === "object") Object.values(file).forEach(add);
  };
  const each = (map, visit) => Object.values(map && typeof map === "object" ? map : {}).forEach(visit);
  add(story.cover);
  each(story.clips, (clip2) => {
    add(clip2?.file);
    add(clip2?.captions);
  });
  each(
    story.pictures,
    (list) => Array.isArray(list) && list.forEach((one) => {
      add(one?.file);
      add(one?.video);
    })
  );
  each(story.music, (loop) => add(loop?.file));
  each(story.sounds, (list) => Array.isArray(list) && list.forEach((one) => add(one?.file)));
  if (Array.isArray(story.notes?.cast)) story.notes.cast.forEach((one) => add(one?.picture));
  each(story.voices, (languages) => each(languages, (lines) => Array.isArray(lines) && lines.forEach(add)));
  return [...found];
}

// story-kit/src/judge.mjs
import {
  AFTER_VOICE_SECONDS as AFTER_VOICE_SECONDS2,
  checkShape as checkShape4,
  linesOf as linesOf4,
  packageGaps,
  storyStats,
  unknownSpeakers,
  walkStory,
  weigh,
  whoSpeaks
} from "./core.mjs";

// story-kit/src/lines.mjs
function readPlaces(text) {
  const found = /* @__PURE__ */ new Map();
  const twice = [];
  let at = 0;
  let line = 1;
  const skip = () => {
    while (at < text.length && /[\s,:]/.test(text[at])) {
      if (text[at] === "\n") line += 1;
      at += 1;
    }
  };
  const word = () => {
    const from = at;
    at += 1;
    while (text[at] !== '"') at += text[at] === "\\" ? 2 : 1;
    at += 1;
    return JSON.parse(text.slice(from, at));
  };
  const value = (place) => {
    skip();
    if (!found.has(place)) found.set(place, line);
    if (text[at] === '"') word();
    else if (text[at] === "{") {
      at += 1;
      for (skip(); text[at] !== "}"; skip()) {
        const here = line;
        const inner = `${place}/${word().replaceAll("~", "~0").replaceAll("/", "~1")}`;
        if (found.has(inner)) {
          twice.push({ place: inner, line: here, first: found.get(inner) });
          for (const below of [...found.keys()]) if (below.startsWith(`${inner}/`)) found.delete(below);
        }
        found.set(inner, here);
        value(inner);
      }
      at += 1;
    } else if (text[at] === "[") {
      at += 1;
      let n = 0;
      for (skip(); text[at] !== "]"; skip()) {
        value(`${place}/${n}`);
        n += 1;
      }
      at += 1;
    } else while (at < text.length && !/[\s,\]}]/.test(text[at])) at += 1;
  };
  value("");
  const lineOf = (place) => {
    for (let up = place; ; up = up.slice(0, up.lastIndexOf("/"))) {
      if (found.has(up)) return found.get(up);
      if (!up) return 1;
    }
  };
  return { lineOf, twice };
}

// story-kit/src/say.mjs
import { findingText, isNewer as isNewer2, pickText as pickText4 } from "./core.mjs";
var KIT = {
  en: {
    newer: "This story is written in version {version} of the format; this kit reads version 1. A newer kit reads it.",
    shape_name_twice: "\u201C{name}\u201D stands here twice, first on line {first}. A program that reads the file sees only one of the two: give one another name, or take it out.",
    near: " Did you mean \u201C{near}\u201D?",
    missing: "{path} is not there",
    kind: "{path} is not {what}",
    late: "{path} has its index at the end, so it starts late on the web. ffmpeg can move it: ffmpeg -i yours -c copy -movflags +faststart new.mp4",
    changed: "{path} has changed since `files` was written: take `files` out, or pack the story again",
    jpg: "a JPEG picture",
    png: "a PNG picture",
    webp: "a WebP picture",
    mp4: "an MP4 video; ffmpeg makes one: ffmpeg -i yours -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4",
    m4a: "an M4A sound; ffmpeg makes one: ffmpeg -i yours -c:a aac new.m4a",
    vtt: "WebVTT captions",
    error: "error  ",
    warning: "warning",
    line: "line {n}  ",
    guessed: "Who speaks, judging by the form of the names (`people` would settle it): {names}",
    paste: "Who speaks, for you to paste into the story; leave out anyone who is not a person:",
    good: "Every path through it reaches an ending",
    partly: "So far as it was looked at, every path reaches an ending. It is too large for all of it"
  },
  zh: {
    newer: "\u6B64\u6545\u4E8B\u4F7F\u7528\u683C\u5F0F\u7684\u7B2C {version} \u7248\uFF0C\u672C\u5DE5\u5177\u53EA\u80FD\u8BFB\u53D6\u7B2C 1 \u7248\u3002\u8BF7\u4F7F\u7528\u66F4\u65B0\u7684\u7248\u672C\u3002",
    shape_name_twice: "\u201C{name}\u201D \u5728\u6B64\u51FA\u73B0\u4E24\u6B21\uFF0C\u7B2C\u4E00\u6B21\u5728\u7B2C {first} \u884C\u3002\u7A0B\u5E8F\u8BFB\u53D6\u65F6\u53EA\u4F1A\u770B\u5230\u5176\u4E2D\u4E00\u4E2A\uFF1A\u8BF7\u5C06\u5176\u4E2D\u4E00\u4E2A\u6539\u540D\u6216\u5220\u9664\u3002",
    near: "\u662F\u5426\u5E94\u4E3A \u201C{near}\u201D\uFF1F",
    missing: "\u627E\u4E0D\u5230 {path}",
    kind: "{path} \u4E0D\u662F{what}",
    late: "{path} \u7684\u7D22\u5F15\u4F4D\u4E8E\u6587\u4EF6\u672B\u5C3E\uFF0C\u5728\u7F51\u4E0A\u64AD\u653E\u65F6\u5F00\u59CB\u8F83\u6162\u3002\u53EF\u7528 ffmpeg \u79FB\u52A8\uFF1Affmpeg -i \u539F\u6587\u4EF6 -c copy -movflags +faststart new.mp4",
    changed: "{path} \u5728\u5199\u5165 `files` \u4E4B\u540E\u6709\u6539\u52A8\uFF1A\u8BF7\u5220\u9664 `files`\uFF0C\u6216\u91CD\u65B0\u6253\u5305",
    jpg: " JPEG \u56FE\u7247",
    png: " PNG \u56FE\u7247",
    webp: " WebP \u56FE\u7247",
    mp4: " MP4 \u89C6\u9891\uFF0C\u53EF\u7528 ffmpeg \u8F6C\u6362\uFF1Affmpeg -i \u539F\u6587\u4EF6 -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4",
    m4a: " M4A \u58F0\u97F3\uFF0C\u53EF\u7528 ffmpeg \u8F6C\u6362\uFF1Affmpeg -i \u539F\u6587\u4EF6 -c:a aac new.m4a",
    vtt: " WebVTT \u5B57\u5E55",
    error: "\u9519\u8BEF",
    warning: "\u63D0\u9192",
    line: "\u7B2C {n} \u884C  ",
    guessed: "\u6839\u636E\u5199\u6CD5\u5224\u65AD\u7684\u8BF4\u8BDD\u8005\uFF08\u53EF\u7528 `people` \u5199\u660E\uFF09\uFF1A{names}",
    paste: "\u4EE5\u4E0B\u4E3A\u8BF4\u8BDD\u8005\uFF0C\u53EF\u76F4\u63A5\u7C98\u8D34\u5230\u6545\u4E8B\u4E2D\uFF1B\u8BF7\u53BB\u6389\u4E0D\u662F\u4EBA\u7269\u7684\u6761\u76EE\uFF1A",
    good: "\u6BCF\u6761\u8DEF\u7EBF\u90FD\u80FD\u5230\u8FBE\u7ED3\u5C40",
    partly: "\u5DF2\u68C0\u67E5\u7684\u90E8\u5206\u4E2D\uFF0C\u6BCF\u6761\u8DEF\u7EBF\u90FD\u80FD\u5230\u8FBE\u7ED3\u5C40\u3002\u6545\u4E8B\u8FC7\u5927\uFF0C\u672A\u80FD\u5168\u90E8\u68C0\u67E5"
  }
};
var tongue = (language) => /^zh(?![a-z])/i.test(language ?? "") ? "zh" : "en";
var fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (whole, name) => String(values[name] ?? whole));
function sentence({ code, params = {} }, language = "en", story = null) {
  const kit = KIT[tongue(language)];
  if (code === "shape_format" && isNewer2(story)) return fill(kit.newer, { version: story.formatVersion });
  if (code === "file") return fill(kit[params.wrong], { ...params, what: kit[params.what] });
  return (kit[code] ? fill(kit[code], params) : findingText({ code, params }, tongue(language))) + (params.near ? fill(kit.near, params) : "");
}

// story-kit/src/judge.mjs
function voicesOf({ nodes, voices = {}, pictures = {}, files = [], languages }) {
  const long = new Map(files.map(({ path, seconds }) => [path, seconds]));
  const out = {};
  const hold = (id, tag, line, seconds) => {
    const text = nodes[id]?.text;
    const { whole } = linesOf4((typeof text === "object" ? text[tag] : text) ?? "")[line] ?? {};
    if (whole === void 0 || !(seconds > 0)) return;
    const own = (out[id] ??= {})[tag] ??= {};
    own[whole] = Math.max(own[whole] ?? 0, seconds);
  };
  for (const [id, tags] of Object.entries(voices))
    for (const [tag, list] of Object.entries(tags)) list.forEach((path, line) => hold(id, tag, line, long.get(path)));
  for (const [id, list] of Object.entries(pictures))
    for (const { stays, from = 1 } of list) hold(id, languages.default, from - 1, stays - AFTER_VOICE_SECONDS2);
  return out;
}
async function judge({ story, text, draft = true, lines = true }, language = "en", more = async () => []) {
  const shape = checkShape4(story, { published: !draft, bytes: new TextEncoder().encode(text).length });
  const whole = !shape.some((one) => one.level === "error");
  const { lineOf, twice } = lines ? readPlaces(text) : { lineOf: null, twice: [] };
  const found = [
    ...twice.map(({ place, line, first }) => ({
      code: "shape_name_twice",
      level: "error",
      place,
      params: { name: place.split("/").at(-1).replaceAll("~1", "/").replaceAll("~0", "~"), first },
      line
    })),
    ...shape,
    ...whole ? [...walkStory(story).findings, ...packageGaps(story), ...unknownSpeakers(story), ...await more()] : []
  ];
  const findings = found.map(({ code, level, place, params, fix, line = code === "file" ? void 0 : lineOf?.(place) }) => ({
    code,
    level,
    place,
    text: sentence({ code, params }, language, story),
    ...params && { params },
    ...fix && { fix },
    ...line && { line }
  }));
  return {
    findings,
    stats: whole ? storyStats(story, story.clips ?? {}) : null,
    speaks: whole ? [...whoSpeaks(story).keys()] : [],
    ...whole ? weigh(story, story.clips ?? {}, voicesOf(story)) : { choices: [], sameLast: [] }
  };
}

// story-kit/src/check.mjs
var MOVIE = (head) => head.toString("latin1", 4, 8) === "ftyp";
var KINDS = {
  jpg: (head) => head.readUInt16BE(0) === 65496,
  png: (head) => head.readUInt32BE(0) === 2303741511,
  webp: (head) => head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP",
  mp4: MOVIE,
  m4a: MOVIE,
  vtt: (head) => /^(\ufeff)?WEBVTT/.test(head.toString("utf8"))
};
async function wrongKind(path, ending) {
  const file = await open3(path, "r");
  const head = Buffer.alloc(16);
  try {
    await file.read(head, 0, 16, 0);
  } finally {
    await file.close();
  }
  if (!KINDS[ending]?.(head)) return { wrong: "kind", what: ending };
  if (ending !== "mp4") return null;
  const names = (await boxes(path)).map(([name]) => name);
  return names.indexOf("moov") > names.indexOf("mdat") ? { wrong: "late" } : null;
}
async function filesOf({ story, folder }) {
  const found = [];
  const listed = new Map((story.files ?? []).map((one) => [one.path, one]));
  const say = (level, path, params) => found.push({ code: "file", level, place: "/files", params: { path, ...params } });
  for (const path of /* @__PURE__ */ new Set([...usedFiles(story), ...listed.keys()])) {
    if (!isPackagePath2(path)) continue;
    const at = join2(folder, path);
    const facts = await stat3(at).catch(() => null);
    if (!facts?.isFile()) {
      say("error", path, { wrong: "missing" });
      continue;
    }
    const wrong2 = await wrongKind(at, path.split(".").at(-1));
    if (wrong2) say(wrong2.wrong === "late" ? "warning" : "error", path, wrong2);
    const one = listed.get(path);
    if (one && (one.bytes !== facts.size || one.sha256 !== (await hashOf(at)).sha256)) say("error", path, { wrong: "changed" });
  }
  return found;
}
async function check(source, language = "en") {
  const { story, text, draft, file, folder } = source;
  const found = await judge({ story, text, draft, lines: Boolean(file) && !/\.html?$/i.test(file) }, language, () => filesOf(source));
  if (file && existsSync2(join2(folder, "draft/outline.json")) && story.credits?.remix === void 0)
    found.findings = found.findings.filter((one) => one.code !== "notes_closed");
  return found;
}
export {
  OpenError,
  check,
  openPackage,
  sentence
};
