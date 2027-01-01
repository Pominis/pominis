/**
 * Older documents, read as today's. A project written by an older Studio
 * becomes a version 3 document in memory; the file changes only when something
 * in the story does.
 *
 * What moved between version 1 and 2:
 * - `placeholder` is `text`, `timerSeconds` is `timer`, `extensions` is `x`;
 * - a choice that waited for the end of the scene (`timing: "hold"`) is
 *   `choiceAt: "end"` on the scenes that lead to it;
 * - `source`, `captions`, `subtitles`, `layout` and `playtest` are in `studio`;
 * - `episode.language` is `languages.default`;
 * - the ids of the series and the episode are ids of the format, no UUIDs;
 * - null meant "not there" and is left out.
 *
 * Nothing is checked here: whatever was wrong is still there for the shape
 * check to name.
 */
import { FORMAT, FORMAT_VERSION, LIMITS } from "./format.ts";
import { isFiniteNumber, isObject } from "./json.ts";
import { linesOf, readingSeconds } from "./lines.ts";
import { safeLook } from "./look.ts";
import { withNotes } from "./notes.ts";
import { isLanguageTag } from "./shape.ts";
import { DEFAULT_LANGUAGE, STORY_FORMAT, STORY_FORMAT_VERSION, pickText, type JsonObject, type Text } from "./types.ts";

/**
 * In a file the document is a story of the open format like any other, and `studio` lies among the notes of tools, as `x.studio`: whoever reads the
 * format reads it, and the checker, the player and the packer outside take it as it is. In memory it keeps the name and the number it had in files
 * until 23 December 2026 (types.ts), so a file from before is read, too. Any other value is returned as it is.
 */
export function fromFile(raw: unknown): unknown {
  if (!isObject(raw) || raw.format !== FORMAT || raw.formatVersion !== FORMAT_VERSION) return raw;
  const { x, ...story } = raw;
  const { studio, ...notes } = isObject(x) ? x : {};
  return {
    ...story,
    format: STORY_FORMAT,
    formatVersion: STORY_FORMAT_VERSION,
    ...(Object.keys(notes).length ? { x: notes } : {}),
    ...(studio === undefined ? {} : { studio }),
  };
}
/** Whether the story was written by a newer Studio, or in a newer version of the format, than this one. */
export function isNewer(raw: unknown): boolean {
  return isObject(raw) && Number(raw.formatVersion) > (raw.format === STORY_FORMAT ? STORY_FORMAT_VERSION : FORMAT_VERSION);
}
export function forFile(value: unknown): unknown {
  if (!isObject(value) || value.format !== STORY_FORMAT || value.formatVersion !== STORY_FORMAT_VERSION) return value;
  const { studio, x, ...story } = value;
  return {
    ...story,
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    x: { ...(isObject(x) ? x : {}), ...(studio === undefined ? {} : { studio }) },
  };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** An id of the format made from a UUID, always the same one; any other value is returned as it is. */
export function shortId(value: unknown): unknown {
  return typeof value === "string" && UUID_PATTERN.test(value) ? `p${value.replaceAll("-", "").slice(0, 31)}` : value;
}

function withoutNulls(value: JsonObject): JsonObject {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null && item !== undefined));
}

/** The same object with some fields renamed; fields named null are left out. */
function renamed(value: JsonObject, names: Record<string, string | null>): JsonObject {
  const out: JsonObject = {};
  for (const [key, item] of Object.entries(withoutNulls(value))) {
    const name = key in names ? names[key] : key;
    if (name !== null) out[name] = item;
  }
  return out;
}

/** Nodes of version 1 without what belongs to the Studio. Also used for packages of version 1. */
export function upgradeNodes(nodes: unknown): unknown {
  if (!isObject(nodes)) return nodes;
  const waits = (id: unknown) => {
    const node = typeof id === "string" ? nodes[id] : undefined;
    return isObject(node) && node.kind === "choice" && node.timing === "hold";
  };
  return Object.fromEntries(
    Object.entries(nodes).map(([id, node]) => {
      if (!isObject(node)) return [id, node];
      if (node.kind === "scene") {
        const scene = renamed(node, { placeholder: "text", source: null, captions: null, subtitles: null });
        return [id, waits(node.next) ? { ...scene, choiceAt: "end" } : scene];
      }
      if (node.kind === "choice") {
        const choice = renamed(node, { timerSeconds: "timer", timing: null });
        if (Array.isArray(choice.options))
          choice.options = choice.options.map((option) => (isObject(option) ? withoutNulls(option) : option));
        return [id, choice];
      }
      const ending = withoutNulls(node);
      if (ending.hidden === false) delete ending.hidden;
      return [id, ending];
    }),
  );
}

/** Series, episode and language as today's fields. */
export function upgradeHead(raw: JsonObject): JsonObject {
  const withShortId = (value: JsonObject) => ("id" in value ? { ...value, id: shortId(value.id) } : value);
  const { series, episode } = withoutNulls({ series: raw.series, episode: raw.episode });
  const { language, ...rest } = isObject(episode) ? withoutNulls(episode) : {};
  return withoutNulls({
    series: isObject(series) ? withShortId(series) : series,
    episode: isObject(episode) ? withShortId(rest) : episode,
    languages: { default: language ?? DEFAULT_LANGUAGE },
  });
}

/** What the drafts of the format before version 1 had and it does not have any more. `story`: a project document or a manifest. */
function withoutDrafts(story: JsonObject): JsonObject {
  const without = (value: unknown, ...names: string[]) =>
    isObject(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => !names.includes(key))) : value;
  const node = (value: unknown): unknown => {
    if (!isObject(value)) return value;
    if (value.kind === "choice" && value.timer === null) return without(value, "timer");
    if (typeof value.kind !== "string" || !value.kind.includes(".")) return value;
    const { fallback } = value;
    return {
      ...(without(value, "onTimeout") as JsonObject),
      ...(isObject(fallback) && { fallback: { ...(without(fallback, "clip") as JsonObject), text: fallback.text ?? value.title ?? "" } }),
    };
  };
  return {
    ...story,
    ...(isObject(story.languages) && { languages: without(story.languages, "spoken") }),
    ...(isObject(story.credits) && { credits: without(story.credits, "lines") }),
    ...(isObject(story.nodes) && { nodes: Object.fromEntries(Object.entries(story.nodes).map(([id, value]) => [id, node(value)])) }),
  };
}

type Picture = JsonObject & { from?: number; at?: number };

/** In the drafts a picture came `at` seconds after its line began; now a share of the line says it. Nobody knows here how long a voice is. */
function inShares(pictures: readonly Picture[], text: string): Picture[] {
  const lines = linesOf(text);
  const last = (from: number) => Math.max(...pictures.map((picture) => ((picture.from ?? 1) === from ? picture.at ?? 0 : 0)));
  let before = { from: 0, at: 0 };
  return pictures.map((picture) => {
    const { from = 1, at } = picture;
    if (!at) return picture;
    const line = lines[from - 1];
    const share = Math.min(0.98, at / Math.max(readingSeconds(line ? line.name + line.words : ""), last(from) + 1.5));
    before = { from, at: Math.round(Math.max(share, before.from === from ? before.at + 0.001 : 0) * 1000) / 1000 };
    return { ...picture, at: before.at };
  });
}

/**
 * Whose story it was, as a story of 2026-12-23 kept it among the notes of tools (`x.from`: title, by, and the words of the choice where it leaves the
 * other one), in the field every player reads. The option that was added there stands last at that choice; a project knows all of them (`x.ways`).
 */
export function withParents(story: JsonObject): JsonObject {
  const { x, ...rest } = story;
  if (story.parents !== undefined || !isObject(x) || !Array.isArray(x.from)) return story;
  const language = isObject(story.languages) ? String(story.languages.default) : "";
  const nodes = Object.entries(isObject(story.nodes) ? story.nodes : {});
  const optionAt = (words: unknown): string | undefined => {
    for (const [id, node] of nodes) {
      if (
        !isObject(node) ||
        node.kind !== "choice" ||
        !Array.isArray(node.options) ||
        ![node.title, node.prompt].some((text) => pickText(text as Text | undefined, language) === words)
      )
        continue;
      const last = node.options.at(-1);
      return isObject(last) ? `${id}.${String(last.id)}` : undefined;
    }
    return undefined;
  };
  const parents = x.from
    .filter(isObject)
    .filter((one) => typeof one.title === "string")
    .map(({ storyId, title, by, at }, index, all) => {
      const option = optionAt(at);
      const options = index === all.length - 1 && Array.isArray(x.ways) ? x.ways : option && [option];
      return withoutNulls({ storyId, title, author: by, options });
    });
  const { from: _from, ...notes } = x;
  return { ...rest, ...(Object.keys(notes).length ? { x: notes } : {}), ...(parents.length ? { parents } : {}) };
}

/** Converts a manifest written before the format became version 1. Any other value is returned unchanged. */
export function upgradeManifest(raw: JsonObject): JsonObject {
  return withFields(withNotes(withParents(fromDraft(raw))));
}
/**
 * What our own packer kept among the notes of tools until 24 December 2026, though every player has to know it, as the fields it is now: at a clip
 * `x.spoken`, `x.music`, `x.captions`, at a picture `x.stays`, at the story `x.seconds`. Nobody has checked a note, so one that is not right stays where it is.
 */
export function withFields(story: JsonObject): JsonObject {
  const moved = (one: unknown, names: Record<string, (value: unknown) => [name: string, value: unknown] | null>): unknown => {
    if (!isObject(one) || !isObject(one.x)) return one;
    const { x, ...rest } = one;
    const notes: JsonObject = { ...(x as JsonObject) };
    for (const [note, read] of Object.entries(names)) {
      const found = notes[note] === undefined ? null : read(notes[note]);
      if (!found) continue;
      delete notes[note];
      if (rest[found[0]] === undefined) rest[found[0]] = found[1];
    }
    return { ...rest, ...(Object.keys(notes).length ? { x: notes } : {}) };
  };
  const length = (value: unknown): value is number => isFiniteNumber(value) && value > 0;
  const looks = (value: unknown): [string, unknown] | null => {
    const { all, own } = isObject(value) ? value : {};
    const one = safeLook(all);
    const single = Object.entries(isObject(own) ? own : {}).flatMap(([n, look]) => (safeLook(look) ? [[n, safeLook(look)]] : []));
    return one || single.length
      ? ["captionLook", { ...(one ? { all: one } : {}), ...(single.length ? { own: Object.fromEntries(single) } : {}) }]
      : null;
  };
  const maps = Object.fromEntries(
    Object.entries({
      clips: (clip: unknown) =>
        moved(clip, {
          spoken: (tag) => (isLanguageTag(tag) ? ["spoken", tag] : null),
          music: (is) => (is === true ? ["music", true] : null),
          captions: looks,
        }),
      pictures: (list: unknown) =>
        Array.isArray(list)
          ? list.map((one) => moved(one, { stays: (seconds) => (length(seconds) && seconds < LIMITS.stays ? ["stays", seconds] : null) }))
          : list,
    }).flatMap(([field, change]) => {
      const map = story[field];
      return isObject(map) ? [[field, Object.fromEntries(Object.entries(map).map(([id, one]) => [id, change(one)]))]] : [];
    }),
  );
  return moved(
    { ...story, ...maps },
    {
      seconds: (span) => (Array.isArray(span) && span.length === 2 && span.every(length) && span[0] <= span[1] ? ["seconds", span] : null),
    },
  ) as JsonObject;
}
function fromDraft(raw: JsonObject): JsonObject {
  const clips = isObject(raw.clips) ? raw.clips : {};
  const pictures = isObject(raw.pictures) ? (raw.pictures as Record<string, Picture[]>) : {};
  const lists = Object.values(pictures).filter(Array.isArray);
  const draft =
    Object.values(clips).some((clip) => isObject(clip) && Array.isArray(clip.levels)) ||
    lists.flat().some((picture) => isObject(picture) && Number(picture.at) > 1);
  if (!draft) return withoutDrafts(raw);
  const language = isObject(raw.languages) ? String(raw.languages.default) : "";
  const textOf = (id: string) =>
    pickText((isObject(raw.nodes) && isObject(raw.nodes[id]) ? raw.nodes[id].text : undefined) as Text | undefined, language);
  return {
    ...withoutDrafts(raw),
    clips: Object.fromEntries(
      Object.entries(clips).map(([id, clip]) => {
        if (!isObject(clip) || !Array.isArray(clip.levels)) return [id, clip];
        const { levels, captions, ...rest } = clip;
        const level = (levels as JsonObject[]).find((item) => item.codecs === undefined);
        const files = Array.isArray(captions)
          ? Object.fromEntries((captions as JsonObject[]).map((item) => [item.lang, item.file]))
          : captions;
        return [id, { ...rest, file: level?.file, ...(files === undefined ? {} : { captions: files }) }];
      }),
    ),
    ...(raw.pictures === undefined
      ? {}
      : {
          pictures: Object.fromEntries(
            Object.entries(pictures).map(([id, list]) => [id, Array.isArray(list) ? inShares(list, textOf(id)) : list]),
          ),
        }),
  };
}

/**
 * A project document of a file, or of version 1 or 2, as version 3; every other
 * value is returned as it is. Version 2 said in seconds when a picture comes, and nobody
 * knows here how long the voices are, which it needs to make a share of
 * that. So such a document stays what it is here, and is not opened.
 */
export function upgradeStory(file: unknown): unknown {
  const raw = fromFile(file);
  if (!isObject(raw) || raw.format !== STORY_FORMAT) return raw;
  if (raw.formatVersion === 2) {
    const clips = isObject(raw.studio) && isObject(raw.studio.clips) ? Object.values(raw.studio.clips) : [];
    const timed = clips.some(
      (clip) => isObject(clip) && Array.isArray(clip.pictures) && clip.pictures.some((picture) => isObject(picture) && Boolean(picture.at)),
    );
    return timed ? raw : { ...withoutDrafts(raw), formatVersion: STORY_FORMAT_VERSION };
  }
  if (raw.formatVersion !== 1) return withParents(raw);
  const { format, formatVersion: _version, series, episode, nodes, layout, playtest, extensions, ...rest } = withoutNulls(raw);
  const clips: JsonObject = {};
  for (const [id, node] of isObject(nodes) ? Object.entries(nodes) : []) {
    if (!isObject(node) || node.kind !== "scene") continue;
    const { source, captions, subtitles } = withoutNulls(node);
    const clip = withoutNulls({ source, captions, subtitles });
    if (Object.keys(clip).length) clips[id] = clip;
  }
  const out = withoutNulls({
    format,
    formatVersion: STORY_FORMAT_VERSION,
    ...upgradeHead({ series, episode }),
    ...rest, // `start`, and whatever does not belong here
    nodes: upgradeNodes(nodes),
    studio: {
      clips,
      layout: layout ?? {},
      playtest: isObject(playtest) ? { routes: {}, ...withoutNulls(playtest) } : playtest ?? { routes: {} },
    },
  });
  if (extensions !== undefined && !(isObject(extensions) && !Object.keys(extensions).length)) out.x = extensions;
  return out;
}
