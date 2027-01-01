/**
 * Opening and checking a project document. The story in it follows the rules of
 * the format (shape.ts, walk.ts); this file adds the rules for `studio` and says
 * which mistakes an unfinished story may have.
 *
 * A document is kept as it is written: nothing is dropped or rewritten, only
 * missing parts of `studio` are filled in.
 */
import { FORMAT, FORMAT_VERSION } from "./format.ts";
import { cutOf } from "./cut.ts";
import { finding, sortFindings, type Finding, type FindingCode, type Patch } from "./findings.ts";
import { hasOwn, isBlank, isFiniteNumber, isObject, own, pointer, unstorable } from "./json.ts";
import { linesOf } from "./lines.ts";
import { longPictures } from "./moving.ts";
import { enumerateRoutes, type RouteSet, type VoiceSeconds } from "./routes.ts";
import { ID_PATTERN, checkShape, isLanguageTag, isShare, isWhole, misplaced, textLength } from "./shape.ts";
import {
  CAPTION_MODES,
  SOURCE_TYPES,
  STORY_FORMAT,
  STORY_FORMAT_VERSION,
  SUBTITLES_MAX,
  SUBTITLE_NAME_MAX,
  isExtension,
  type Clip,
  type ClipMap,
  type JsonObject,
  type Story,
  type Text,
  type ValidationMode,
} from "./types.ts";
import { upgradeStory } from "./upgrade.ts";
import { doubts, unknownSpeakers } from "./speakers.ts";
import { twins } from "./same.ts";
import { packageGaps, walkStory } from "./walk.ts";
import { isHeard, unvoiced } from "./voicing.ts";

/** The id of a subtitle file's cues. */
const SUBTITLE_FILE_PATTERN = /^[0-9a-f]{32}$/;
export const TIMESTAMP_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,9})?(?:Z|[+-][0-9]{2}:[0-9]{2})$/;
export const ROUTE_KEY_PATTERN = /^(?:_|[a-z][a-z0-9_]{0,31}(?:-[a-z][a-z0-9_]{0,31})*)$/;

/** Mistakes that ordinary work on a story can leave behind. The project opens with them; any other one keeps it closed. */
const UNFINISHED: ReadonlySet<FindingCode> = new Set<FindingCode>([
  "shape_unknown_field",
  "shape_story_id",
  "shape_own_parent",
  "shape_text_default",
  "shape_text_length",
  "shape_start",
  "shape_link_missing",
  "shape_link_unknown",
  "shape_options",
  "shape_timer",
  "shape_timer_path",
  "shape_default",
  "shape_unknown_pick",
  "shape_unknown_outcome",
  "shape_config",
  "shape_message_place",
  "shape_after_kind",
  "shape_after_entry",
]);

/** Mistakes a story can be played with: a way that leads nowhere stops there. */
const PLAYABLE: ReadonlySet<FindingCode> = new Set<FindingCode>([
  "shape_unknown_field",
  "shape_text_default",
  "shape_text_length",
  "shape_link_missing",
  "shape_link_unknown",
]);

export type OpenResult = { ok: true; story: Story } | { ok: false; findings: Finding[] };

/** Reads a project document of any version. Never throws; without a story, the findings say why. */
/** `PictureArea` in a document somebody else may have written. */
function isArea(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(isFiniteNumber)) return false;
  const [left, top, width] = value as number[];
  return width >= 0.2 && width <= 1 && [left, top].every((side) => side >= 0 && side <= 1 - width + 1e-6);
}

export function openStory(raw: unknown): OpenResult {
  const doc = upgradeStory(raw);
  if (!isObject(doc)) return { ok: false, findings: [finding(doc, "error", "shape_type", "", { field: "", expected: "object" })] };
  if (doc.format !== STORY_FORMAT) return { ok: false, findings: [finding(doc, "error", "shape_format", "/format")] };
  if (doc.formatVersion !== STORY_FORMAT_VERSION) return { ok: false, findings: [finding(doc, "error", "shape_format", "/formatVersion")] };
  const findings = documentFindings(doc).filter((item) => !UNFINISHED.has(item.code));
  if (findings.length) return { ok: false, findings };
  const studio = isObject(doc.studio) ? doc.studio : {};
  const playtest = isObject(studio.playtest) ? studio.playtest : {};
  const complete = {
    ...doc,
    studio: { ...studio, clips: studio.clips ?? {}, layout: studio.layout ?? {}, playtest: { ...playtest, routes: playtest.routes ?? {} } },
  };
  return { ok: true, story: complete as unknown as Story };
}

/** Everything wrong with the form of a document that calls itself a project of this version. */
function documentFindings(doc: JsonObject): Finding[] {
  const { studio, ...body } = doc;
  return sortFindings([...checkShape({ ...body, format: FORMAT, formatVersion: FORMAT_VERSION }), ...studioFindings(doc, studio)]);
}

/**
 * Why the nodes `ids` (and the head of the story) cannot be kept as they are,
 * worst first; empty when they can. Looks at nothing else, so an operation can
 * ask it every time.
 */
export function problemsAt(story: Story, ids: readonly string[]): Finding[] {
  const pick = <T>(map: Record<string, T>) => Object.fromEntries(ids.flatMap((id) => (hasOwn(map, id) ? [[id, map[id]]] : [])));
  const { music, cover, quiet, clips, layout } = story.studio;
  const part = {
    ...story,
    nodes: pick(story.nodes),
    studio: { clips: pick(clips), layout: pick(layout), ...(music && { music }), ...(cover && { cover }), ...(quiet && { quiet }) },
  };
  return documentFindings(part as unknown as JsonObject).filter((item) => !UNFINISHED.has(item.code));
}

function studioFindings(doc: JsonObject, studio: unknown): Finding[] {
  const found: Finding[] = [];
  const say = (code: FindingCode, place: string, params?: Record<string, unknown>, fix?: Patch[]) =>
    void found.push(finding(doc, code === "shape_unknown_field" ? "warning" : "error", code, place, params, fix));
  const field = (place: string) => place.slice(place.lastIndexOf("/") + 1);
  /** An object whose fields are all in `known`; anything else is named. */
  const object = (value: unknown, place: string, known?: readonly string[]): JsonObject | undefined => {
    if (value === undefined) return undefined;
    if (!isObject(value)) return void say("shape_type", place, { field: field(place), expected: "object" });
    for (const key of known ? Object.keys(value) : []) {
      const at = pointer(place, key);
      if (!known!.includes(key)) say("shape_unknown_field", at, { field: key }, [{ op: "remove", path: at }]);
    }
    return value;
  };
  const byNode = (value: unknown, place: string, visit: (value: unknown, place: string) => void) => {
    for (const [id, item] of Object.entries(object(value, place) ?? {})) {
      if (!ID_PATTERN.test(id)) say("shape_id", pointer(place, id), { id });
      visit(item, pointer(place, id));
    }
  };
  const canvasItem = (value: unknown, place: string) => {
    if (typeof value !== "string" || !value) say("shape_type", place, { field: "item", expected: "string" });
  };
  const items = (value: unknown, place: string) => {
    if (value !== undefined && !Array.isArray(value)) say("shape_type", place, { field: field(place), expected: "list" });
    else for (const [n, item] of ((value as unknown[]) ?? []).entries()) canvasItem(item, `${place}/${n}`);
  };
  /** `item`, and `items` for other languages. */
  const canvasPicture = (value: JsonObject, place: string) => {
    canvasItem(value.item, `${place}/item`);
    for (const [tag, item] of Object.entries(object(value.items, `${place}/items`) ?? {})) {
      const at = pointer(`${place}/items`, tag);
      if (!isLanguageTag(tag)) say("shape_language", at, { language: tag });
      canvasItem(item, at);
    }
  };
  const oneOf = (value: unknown, place: string, allowed: readonly string[]) => {
    if (!allowed.includes(value as string)) say("shape_value", place, { field: field(place), allowed: allowed.join(", ") });
  };

  for (const { place, broken } of unstorable(studio)) {
    if (broken === "text") say("shape_encoding", `/studio${place}`);
    else say("shape_type", `/studio${place}`, { field: field(place), expected: broken });
  }
  const parts = object(studio, "/studio", ["clips", "layout", "music", "cover", "quiet", "playtest"]);
  if (!parts || found.length) return found;
  byNode(parts.clips, "/studio/clips", (value, place) => {
    const clip = object(value, place, ["source", "aside", "captions", "subtitles", "pictures", "sounds", "voices", "cut"]);
    const cues = (value: unknown, at: string) =>
      value !== undefined &&
      !(
        Array.isArray(value) &&
        value.every((one) => isObject(one) && isFiniteNumber(one.start) && isFiniteNumber(one.end) && typeof one.text === "string")
      ) &&
      say("shape_type", at, { field: "captions", expected: "list" });
    const tongues = (value: unknown, at: string) => {
      for (const [tag, list] of Object.entries(object(value, at) ?? {})) {
        if (!isLanguageTag(tag)) say("shape_language", pointer(at, tag), { language: tag });
        cues(list, pointer(at, tag));
      }
    };
    for (const part of ["source", "aside"] as const) {
      const at = `${place}/${part}`;
      const source = object(clip?.[part], at, ["type", "item", "more", "said", "look", "language", "music"]);
      if (!source) continue;
      tongues(source.said, `${at}/said`);
      if (source.language !== undefined && !isLanguageTag(source.language))
        say("shape_language", `${at}/language`, { language: String(source.language) });
      oneOf(source.type, `${at}/type`, SOURCE_TYPES);
      canvasItem(source.item, `${at}/item`);
      items(source.more, `${at}/more`);
    }
    const cut = object(clip?.cut, `${place}/cut`, [
      "item",
      "of",
      "language",
      "seconds",
      "times",
      "words",
      "music",
      "captions",
      "said",
      "look",
      "burnt",
      "takes",
    ]);
    if (cut) {
      items(cut.takes, `${place}/cut/takes`);
      canvasItem(cut.item, `${place}/cut/item`);
      if (!isFiniteNumber(cut.seconds)) say("shape_type", `${place}/cut/seconds`, { field: "seconds", expected: "number" });
      if (!Array.isArray(cut.times) || !cut.times.every((one) => Array.isArray(one) && one.length === 2 && one.every(isFiniteNumber)))
        say("shape_type", `${place}/cut/times`, { field: "times", expected: "list" });
      cues(cut.captions, `${place}/cut/captions`);
      tongues(cut.said, `${place}/cut/said`);
    }
    if (clip?.captions !== undefined) oneOf(clip.captions, `${place}/captions`, CAPTION_MODES);
    const { pictures } = clip ?? {};
    if (pictures !== undefined && !Array.isArray(pictures)) say("shape_type", `${place}/pictures`, { field: "pictures", expected: "list" });
    let before: [number, number] | null = null;
    (Array.isArray(pictures) ? pictures : []).forEach((item, at) => {
      const picture = object(item, `${place}/pictures/${at}`, ["item", "items", "video", "from", "at", "dissolve", "alt", "area"]);
      if (!picture) return;
      canvasPicture(picture, `${place}/pictures/${at}`);
      if (picture.video !== undefined) canvasItem(picture.video, `${place}/pictures/${at}/video`);
      const { from = 1, at: late = 0, dissolve } = picture;
      if (dissolve !== undefined && typeof dissolve !== "boolean")
        say("shape_type", `${place}/pictures/${at}/dissolve`, { field: "dissolve", expected: "boolean" });
      if (picture.area !== undefined && !isArea(picture.area))
        say("shape_type", `${place}/pictures/${at}/area`, { field: "area", expected: "list" });
      if (!isFiniteNumber(late)) return say("shape_type", `${place}/pictures/${at}/at`, { field: "at", expected: "number" });
      const wrong = isWhole(from) ? misplaced([from, late], at === 0 ? null : before) : "line";
      if (wrong)
        say(
          "shape_picture_from",
          wrong === "at" && picture.at !== undefined ? `${place}/pictures/${at}/at` : `${place}/pictures/${at}/from`,
        );
      else before = [from as number, late];
    });
    const { sounds } = clip ?? {};
    if (sounds !== undefined && !Array.isArray(sounds)) say("shape_type", `${place}/sounds`, { field: "sounds", expected: "list" });
    (Array.isArray(sounds) ? sounds : []).forEach((item, index) => {
      const at = `${place}/sounds/${index}`;
      const sound = object(item, at, ["item", "from", "at", "loop"]);
      if (!sound) return;
      canvasItem(sound.item, `${at}/item`);
      if (sound.loop !== undefined && typeof sound.loop !== "boolean")
        say("shape_type", `${at}/loop`, { field: "loop", expected: "boolean" });
      if (sound.from !== undefined && !(isWhole(sound.from) && sound.from >= 1)) say("shape_sound_from", `${at}/from`);
      else if (sound.at !== undefined && !isShare(sound.at)) say("shape_sound_from", `${at}/at`);
    });
    for (const [tag, lines] of Object.entries(object(clip?.voices, `${place}/voices`) ?? {})) {
      const at = pointer(`${place}/voices`, tag);
      if (!isLanguageTag(tag)) say("shape_language", at, { language: tag });
      for (const [words, item] of Object.entries(object(lines, at) ?? {})) canvasItem(item, pointer(at, words));
    }
    const files = Object.entries(object(clip?.subtitles, `${place}/subtitles`) ?? {});
    if (files.length > SUBTITLES_MAX)
      say("shape_limit", `${place}/subtitles`, { field: "subtitles", count: files.length, limit: SUBTITLES_MAX });
    const seen = new Set<string>();
    for (const [tag, item] of files) {
      const at = pointer(`${place}/subtitles`, tag);
      if (!isLanguageTag(tag) || seen.has(tag.toLowerCase())) say("shape_language", at, { language: tag });
      seen.add(tag.toLowerCase());
      const file = object(item, at, ["file", "name"]);
      if (!file) continue;
      if (typeof file.file !== "string" || !SUBTITLE_FILE_PATTERN.test(file.file))
        say("shape_type", `${at}/file`, { field: "file", expected: "string" });
      if (file.name !== undefined && (typeof file.name !== "string" || textLength(file.name) > SUBTITLE_NAME_MAX)) {
        say("shape_type", `${at}/name`, { field: "name", expected: "string" });
      }
    }
  });
  byNode(parts.music, "/studio/music", (value, place) => {
    const sound = object(value, place, ["item"]);
    if (sound) canvasItem(sound.item, `${place}/item`);
  });
  const cover = object(parts.cover, "/studio/cover", ["item", "items", "node"]);
  if (cover?.node === undefined) cover && canvasPicture(cover, "/studio/cover");
  else if (typeof cover.node !== "string" || cover.item !== undefined || cover.items !== undefined)
    say("shape_type", "/studio/cover/node", { field: "node", expected: "string" });
  if (parts.quiet !== undefined && !Array.isArray(parts.quiet)) say("shape_type", "/studio/quiet", { field: "quiet", expected: "list" });
  (Array.isArray(parts.quiet) ? parts.quiet : []).forEach((item, index) => canvasItem(item, `/studio/quiet/${index}`));
  byNode(parts.layout, "/studio/layout", (value, place) => {
    const point = object(value, place, ["x", "y"]);
    for (const axis of point ? ["x", "y"] : []) {
      if (!isFiniteNumber(point![axis])) say("shape_type", `${place}/${axis}`, { field: axis, expected: "number" });
    }
  });
  const routes = object(object(parts.playtest, "/studio/playtest", ["routes"])?.routes, "/studio/playtest/routes");
  for (const [key, at] of Object.entries(routes ?? {})) {
    const place = pointer("/studio/playtest/routes", key);
    if (!ROUTE_KEY_PATTERN.test(key)) say("shape_id", place, { id: key });
    if (typeof at !== "string" || !TIMESTAMP_PATTERN.test(at)) say("shape_type", place, { field: key, expected: "string" });
  }
  return found;
}

// ---------------------------------------------------------------------------
// Checking

/** What a story refers to and the canvas no longer has: pictures and sounds by scene (their positions), names of music, and voices by scene (their words). */
export interface LostMedia {
  pictures: Record<string, number[]>;
  sounds?: Record<string, number[]>;
  music: string[];
  voices: Record<string, string[]>;
  /** The length of the voices that are there: by scene, language and words. */
  lengths?: VoiceSeconds;
  /** By scene, for each of its pictures: the length of its video; null when it does not move. */
  films?: Record<string, (number | null)[]>;
}

export interface ValidateOptions {
  /** Clip of each node; null or omitted means clip information is unknown. */
  clips?: ClipMap | null;
  lost?: LostMedia | null;
  mode?: ValidationMode;
  /** Routes already listed for the same story and clips (saves a second pass). */
  routes?: RouteSet;
  /** States to walk before giving up; the Studio asks for fewer while someone is typing. */
  states?: number;
  /** Gives what the walk finds, when the caller keeps it: it stays the same while nobody changes a way (`waysKey`). */
  walk?(story: Story): Finding[];
}

/**
 * What decides where viewers can get to: the story without its words, and which
 * of its scenes show the very same. The walk and the routes of two stories with
 * the same key are the same, so typing in a text needs neither again.
 */
export function waysKey(story: Story): string {
  const nodes = Object.entries(story.nodes as unknown as Record<string, JsonObject>).map(([id, node]) => {
    const { title: _title, text: _text, music: _music, prompt: _prompt, summary: _summary, x: _x, options, ...ways } = node;
    return [
      id,
      ways,
      Array.isArray(options) ? (options as JsonObject[]).map(({ label: _label, notice: _notice, x: _mark, ...option }) => option) : options,
    ];
  });
  return JSON.stringify([story.start, story.variables, nodes, twins(story)]);
}

/** Reasons not to play a story at all. */
export function playProblems(story: Story): Finding[] {
  return documentFindings(story as unknown as JsonObject).filter((item) => !PLAYABLE.has(item.code));
}

/**
 * Everything to say about a project: the form, every state of the story (when
 * the form allows it), and what only publishing needs: clips, labels that say
 * something, and routes nobody has played yet.
 */
export function validateStory(story: Story, options: ValidateOptions = {}): Finding[] {
  const form = documentFindings(story as unknown as JsonObject);
  const playable = form.every((item) => PLAYABLE.has(item.code));
  const walked = !playable ? [] : options.walk ? options.walk(story) : walkStory(story, options.states).findings;
  const untested = playable ? untestedRoutes(story, options.routes ?? enumerateRoutes(story, options.clips, options.lost?.lengths)) : [];
  const gaps = packageGaps(packaged(story, options.lost ?? null));
  const unknown = story.people ? unknownSpeakers(story) : []; // where the story does not say who speaks, only the line itself asks
  return sortFindings([...form, ...walked, ...untested, ...gaps, ...unknown, ...clipFindings(story, options)]);
}

/** The pictures, the sounds and the music a package of this story would have; their files play no part in what is asked of them. */
function packaged(story: Story, lost: LostMedia | null) {
  const told = Object.entries(story.studio.clips).filter(
    ([id, clip]) => clip.pictures?.length && !clip.source && own(story.nodes, id)?.kind === "scene",
  );
  const music = Object.entries(story.studio.music ?? {}).filter(([name]) => !lost?.music.includes(name));
  return {
    ...story,
    pictures: Object.fromEntries(told.map(([id, clip]) => [id, clip.pictures!])),
    sounds: Object.fromEntries(told.flatMap(([id, clip]) => (clip.sounds ? [[id, clip.sounds]] : []))),
    music: Object.fromEntries(music),
  };
}

/** Opens then checks any value. */
export function validate(raw: unknown, options: ValidateOptions = {}): Finding[] {
  const opened = openStory(raw);
  return opened.ok ? validateStory(opened.story, options) : opened.findings;
}

function untestedRoutes(story: Story, { routes }: RouteSet): Finding[] {
  const missing = routes.filter((route) => !hasOwn(story.studio.playtest.routes, route.key));
  return missing.map(({ key }) => finding(story, "warning", "route_untested", "", { route: key }));
}

function clipFindings(story: Story, { clips = null, lost = null, mode = "edit" }: ValidateOptions): Finding[] {
  const found: Finding[] = [];
  const clipLevel = mode === "publish" ? "error" : "warning";
  for (const [id, node] of Object.entries(story.nodes)) {
    const place = pointer("/nodes", id);
    if (node.kind === "choice" && !isExtension(node)) {
      node.options.forEach((option, index) => {
        if (isBlankText(option.label)) found.push(finding(story, "error", "label_empty", `${place}/options/${index}/label`));
      });
    }
    for (const { fix, ...doubt } of doubts(story, id)) found.push(finding(story, "warning", "name_doubtful", fix.path, doubt, [fix]));
    const source = own(story.studio.clips, id)?.source;
    if (!source && own(story.studio.clips, id)?.pictures?.length) {
      for (const at of own(lost?.pictures ?? {}, id) ?? [])
        found.push(finding(story, clipLevel, "picture_missing", place, { number: at + 1 }));
      for (const long of longPictures(story, id, own(lost?.films ?? {}, id), lost?.lengths))
        found.push(finding(story, "warning", "picture_long", place, { ...long }));
      for (const at of own(lost?.sounds ?? {}, id) ?? []) found.push(finding(story, "warning", "sound_missing", place, { number: at + 1 }));
      // the voice of words that were changed since is missed by nobody
      for (const words of own(lost?.voices ?? {}, id) ?? [])
        if (isHeard(story, id, words)) found.push(finding(story, "warning", "voice_missing", place, { words }));
      for (const language of Object.keys(own(story.studio.clips, id)?.voices ?? {}))
        for (const words of unvoiced(story, id, language)) found.push(finding(story, "warning", "voice_none", place, { words, language }));
      continue;
    }
    if (!source) {
      if (cutOf(story, id)) continue; // put together in Cut out of nothing the story had
      // A scene with a text is played as a card; one with neither shows nothing.
      const level = node.kind === "scene" && !isBlankText(node.text) ? "warning" : clipLevel;
      if (node.kind === "scene") found.push(finding(story, level, "scene_no_clip", place, { reason: "no_source" }));
      continue;
    }
    const clip = clips === null ? undefined : own(clips, id);
    if (!clip) found.push(finding(story, clipLevel, "scene_no_clip", place, { reason: clips === null ? "unknown" : "missing" }));
    else {
      if (clip.stale === true) found.push(finding(story, clipLevel, "scene_stale", place));
      if (clipAspectMismatch(story.episode.aspect, clip)) {
        found.push(
          finding(story, clipLevel, "clip_aspect", place, { width: clip.width!, height: clip.height!, aspect: story.episode.aspect }),
        );
      }
    }
  }
  return found;
}

/** The lines of a text in exactly this language, as voices are found by them; none when it does not come in it. */
export function voiceLines(text: Text | undefined, defaultLanguage: string, language: string): string[] {
  const words = typeof text === "object" ? own(text, language) : language === defaultLanguage ? text : undefined;
  return linesOf(words ?? "").map((line) => line.whole);
}

/** Whether a text says nothing in some language. */
function isBlankText(text: Text | undefined): boolean {
  return text === undefined || (typeof text === "string" ? isBlank(text) : Object.values(text).some(isBlank));
}

/**
 * `clip_aspect`: the clip is turned the other way from the episode, a portrait
 * clip (taller than wide) in a 16:9 episode or a landscape clip in a 9:16 one.
 * Only the orientation counts, so clips near the exact ratio (1280x718, 4:3)
 * and square clips pass; a clip without a known size is not judged.
 */
export function clipAspectMismatch(aspect: string, clip: Clip): boolean {
  const { width, height } = clip;
  if (!isFiniteNumber(width) || !isFiniteNumber(height) || width <= 0 || height <= 0) return false;
  if (aspect === "16:9") return height > width;
  if (aspect === "9:16") return width > height;
  return false;
}
