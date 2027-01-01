/**
 * The web player's rules without a DOM: reading the link, loading and checking
 * a package (the public format, and the packages of older Studios), endings
 * found on this device, cover facts and layout decisions. Built only on the
 * story core.
 */
import {
  checkShape,
  enumerateRoutes,
  isLanguageTag,
  pickText,
  reachable,
  storyStats,
  voicesIn,
  type ClipMap,
  type EndingNode,
  type FindingCode,
  type Manifest,
  type StoryBody,
  type Text,
} from "../studio/features/story/core/index.ts";
import { captionOrder } from "../studio/features/story/core/captions.ts";
import { safeLook, type CaptionLook } from "../studio/features/story/core/look.ts";
import type { CaptionMap } from "../studio/features/story/player/captions.ts";
import { FORMAT, FORMAT_VERSION, type ChoiceNode, type PictureFile } from "../studio/features/story/core/format.ts";
import { isPackagePath } from "../studio/features/story/core/shape.ts";
import { upgradeHead, upgradeManifest, upgradeNodes } from "../studio/features/story/core/upgrade.ts";
import type { VoiceSeconds } from "../studio/features/story/core/routes.ts";
import { STORY_ID_PATTERN as STORY_ID } from "../studio/features/story/core/shape.ts";
import { fillBox, type PlayerAspect } from "../studio/features/story/player/layout.ts";
import type { TwoSizes } from "../studio/features/story/player/sizes.ts";
import type { ScenePicture, SceneSound } from "../studio/features/story/core/playback.ts";
import { fetchSound, type Track } from "../studio/features/story/player/music.ts";
import { countedEndings } from "../studio/features/story/player/storyMap.ts";
import { toldIn } from "../studio/features/story/player/languages.ts";
import type { Translation } from "./words.ts";
import { readText } from "./captions.ts";

/** Packages published before the public format: package.json with the story inside. */
const OLD_FORMAT = "pominis.package";
const ENDINGS_KEY = "pominis.player.endings.v1.";
const SERIES_KEY = "pominis.player.series.v1.";
/** What a checker reports and a player ignores (section 4, "Unknown things"). */
const IGNORED: ReadonlySet<FindingCode> = new Set<FindingCode>(["shape_unknown_field", "shape_text_length"]);

export type LoadErrorKind = "noId" | "notFound" | "newer" | "damaged" | "offline" | "network";

export class PackageProblem extends Error {
  readonly kind: LoadErrorKind;
  constructor(kind: LoadErrorKind, detail = "") {
    super(detail || kind);
    this.kind = kind;
  }
}

export interface EndingInfo {
  id: string;
  title: string;
  hidden: boolean;
}

export interface LoadedPackage {
  /** Whose it is, as a viewer reads it; `url`: where it can be played, `home`: a page of the author's. Empty where nobody has said. */
  maker: { author: string; url: string; home: string };
  /** The first of the stories this one comes from, and the words of the choices at which it leaves the last of them; null: it was made from none. */
  from: { title: string; author: string; url: string; at: string[] } | null;
  storyId: string;
  story: StoryBody;
  clips: ClipMap;
  /** By scene; by message the face of who writes it. */
  pictures: Record<string, ScenePicture[]>;
  /** By scene: what is heard once over its pictures. */
  sounds: Record<string, SceneSound[]>;
  /** The loops by the names scenes use. */
  music: Record<string, Track>;
  /** By scene and language, one for each line. */
  voices: Record<string, Record<string, (string | null)[]>>;
  /** How long they are, for the bar. */
  spoken: VoiceSeconds;
  /** Caption files by scene, then language (scenes without captions are not listed). */
  captions: Record<string, Record<string, string>>;
  /** How the captions of a scene look that somebody has cut: all of them, and single ones in the language that is spoken in it, by their number from 1. */
  looks: Record<string, SceneLooks>;
  /** The languages some scene has captions in, the episode's own first. */
  captionLanguages: string[];
  /** The episode's own language (its titles, prompts and options). */
  language: string;
  /** The one this viewer gets: of those the story offers the one they read best, else its own. */
  tongue: string;
  coverUrl: string | null;
  aspect: PlayerAspect;
  /** The endings a viewer can reach, in route order; those where the story goes on in another episode do not count. */
  endings: EndingInfo[];
  /** The clips and moving pictures of which there is a smaller file, by the address of the whole one. */
  sizes: ReadonlyMap<string, TwoSizes>;
  choices: number;
  minSeconds: number | null;
  maxSeconds: number | null;
}

// ---------------------------------------------------------------- the link

/**
 * Where a package's manifest lives: `<packages base>/<storyId>/manifest.json`,
 * or `package.json` for one published before the public format. The base is
 * resolved against the page (default "../p/", the folder target's and the s3
 * target's own layout; a `data-packages` attribute may name another origin).
 * Null for an id that is not a story id (nothing is fetched for it).
 */
export function packageUrls(storyId: string, packagesBase: string | null | undefined, pageUrl: string): URL[] | null {
  if (!STORY_ID.test(storyId)) return null;
  const base = new URL(packagesBase && packagesBase.trim() !== "" ? packagesBase.trim() : "../p/", pageUrl);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  return ["manifest.json", "package.json"].map((name) => new URL(`${storyId}/${name}`, base));
}

/** This page with another episode in it, or by their names the pages of those beside it in a package; null when that is not one it can open, or the page holds one episode only. */
export function nextEpisodeUrl(next: string | null | undefined, pageUrl: string | Readonly<Record<string, string>> | null): string | null {
  if (pageUrl === null || !next || !STORY_ID.test(next)) return null;
  if (typeof pageUrl !== "string") {
    const page = Object.hasOwn(pageUrl, next) ? pageUrl[next] : "";
    return /^(?:(?:\.\.\/)?(?:episode-\d+\/)?index\.html|\?story=[^#]*)$/.test(page) ? page : null; // a page beside this one, or this one with another story
  }
  const url = new URL(pageUrl);
  url.searchParams.set("s", next);
  return url.href;
}

// ---------------------------------------------------------------- an offline package

/**
 * The episode of an offline package (pack/offline.mjs): a page
 * opened by double click may show pictures and videos that lie beside it, but
 * not read a file, so everything that has to be read comes along in a script.
 */
export interface PackedEpisode {
  /** The package's folder, relative to the page. */
  folder: string;
  /** The text of manifest.json in that folder. */
  manifest: string;
  /** The caption files, by their name in the package. On the web, a file that is not here is loaded shortly before its scene. */
  texts: Record<string, string>;
  /** Interface text in languages the player does not include, by language (words/en.json explains how to add one). */
  words?: Record<string, Translation>;
  /** A script that contains the sounds in base64: a page opened from disk may play a video file, but cannot pass a sound file to Web Audio. */
  soundsIn?: string;
  /** The same in older packages, inline. */
  sounds?: Record<string, string>;
  /** The pages of other episodes in the same package, relative to this page, by `storyId`. */
  beside?: Record<string, string>;
  /** The page around the player, on the same origin, shows the title and the ending itself (host.ts). */
  host?: boolean;
  /** With `host`: lines without a voice advance by themselves, too, unless the viewer has turned that off. */
  auto?: boolean;
  /** With `host`: what the page has stored for this viewer from the previous episode (the `variables` of its `end`). It takes precedence over what this browser has stored. */
  handed?: Record<string, unknown>;
  /** Smaller versions of some clips, by the clip's name in the package: their path in the same folder, and their size. */
  small?: SmallFiles;
  /** With `host`: this story is an ending someone added to another story; `by` is shown under their option, "by Ann" (added.ts). */
  theirs?: { by: string };
}

export type SmallFiles = Record<string, { file: string; bytes: number }>;

export const NOTHING_PACKED: PackedEpisode = { folder: "", manifest: "", texts: {} };

export function packedStoryId(packed: PackedEpisode): string {
  try {
    return String((JSON.parse(packed.manifest) as { storyId?: unknown }).storyId);
  } catch {
    return ""; // the package is reported as damaged when it is read
  }
}

export const packedManifestUrl = (packed: PackedEpisode, pageUrl: string): URL => new URL(`${packed.folder}manifest.json`, pageUrl);

/** Reads a caption file that came along, by the address the player knows it by. */
export function packedText(packed: PackedEpisode, manifestUrl: URL): (url: string) => Promise<string> {
  const texts = new Map(Object.entries(packed.texts).map(([file, text]) => [fileUrl(file, manifestUrl), text]));
  return async (url) => {
    const text = texts.get(url);
    if (text !== undefined) return text;
    if (manifestUrl.protocol === "file:") throw new PackageProblem("damaged", url);
    return readText(url);
  };
}

/** Runs a script that lies beside the page and gives what it leaves behind. */
function readSoundsScript(url: URL): Promise<Record<string, string>> {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src: url.href });
    script.onload = () => resolve((window as { pominisSounds?: Record<string, string> }).pominisSounds ?? {});
    script.onerror = () => reject(new PackageProblem("damaged", url.href));
    document.head.append(script);
  });
}

/** Reads a sound of the package: on the web the file itself; from the disk what came along in a script, which is read when the first sound is due. */
export function packedSound(
  packed: PackedEpisode,
  manifestUrl: URL,
  pageUrl: string,
  script = readSoundsScript,
): (url: string) => Promise<ArrayBuffer> {
  if (!packed.sounds && manifestUrl.protocol !== "file:") return fetchSound;
  let sounds: Promise<Map<string | null, string>> | null = null;
  const read = async () =>
    new Map(
      Object.entries(packed.sounds ?? (packed.soundsIn ? await script(new URL(packed.soundsIn, pageUrl)) : {})).map(([file, data]) => [
        fileUrl(file, manifestUrl),
        data,
      ]),
    );
  return async (url) => {
    sounds ??= read();
    const data = (await sounds.catch((error: unknown) => ((sounds = null), Promise.reject(error)))).get(url);
    if (data === undefined) throw new PackageProblem("damaged", url);
    return Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)).buffer;
  };
}

// ---------------------------------------------------------------- the package

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A file named by the package, as a URL inside the package's own folder (anything else is refused). */
export function fileUrl(file: unknown, manifestUrl: URL): string | null {
  if (typeof file !== "string" || !isPackagePath(file)) return null;
  const folder = new URL("./", manifestUrl);
  const url = new URL(file, folder);
  if (url.origin !== folder.origin || !url.pathname.startsWith(folder.pathname)) return null;
  return url.href;
}

/** A scene's entry under its id, whatever the id ("__proto__" is one like any other). */
function put<T>(target: Record<string, T>, id: string, value: NoInfer<T>) {
  Object.defineProperty(target, id, { value, enumerable: true, writable: true, configurable: true });
}

/** A package of an older Studio as the public format has it. Odd caption entries are left out, as that player did. */
function upgradePackage(raw: Record<string, unknown>): Record<string, unknown> {
  const story = isObject(raw.story) ? raw.story : {};
  const clips: Record<string, unknown> = {};
  for (const [node, clip] of isObject(raw.clips) ? Object.entries(raw.clips) : []) {
    if (!isObject(clip)) continue;
    const { file, seconds } = clip;
    const captions = (Array.isArray(clip.captions) ? [...clip.captions].reverse() : [])
      .filter((item) => isObject(item) && isLanguageTag(item.lang) && typeof item.file === "string" && isPackagePath(item.file))
      .map((item) => [item.lang, item.file]);
    put(clips, node, { file, seconds, ...(captions.length ? { captions: Object.fromEntries(captions) } : {}) });
  }
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    storyId: raw.storyId,
    ...upgradeHead(story),
    start: story.start,
    nodes: upgradeNodes(story.nodes),
    clips,
    files: raw.files,
  };
}

export interface SceneLooks {
  all?: CaptionLook;
  own: Record<string, CaptionLook>;
  /** The language single ones are of. */ language: string;
}
/** The captions of the scenes as they look. `language`: the one that is chosen. */
export function dressCues(cues: CaptionMap, looks: Record<string, SceneLooks>, language: string | null): CaptionMap {
  if (!Object.keys(looks).length) return cues;
  return Object.fromEntries(
    Object.entries(cues).map(([node, list]) => {
      const here = looks[node];
      return [
        node,
        here
          ? list.map((cue, n) => {
              const look = { ...here.all, ...(language === null || here.language === language ? here.own[n + 1] : null) };
              return Object.keys(look).length ? { ...cue, look } : cue;
            })
          : list,
      ];
    }),
  );
}
export interface ReadOptions {
  /** What the viewer reads, the best first. */
  language?: string | readonly string[];
  /** Size of the manifest file. */
  bytes?: number;
  small?: SmallFiles;
}

/** A moving picture whose length nobody has written down is taken to be so long. */
const MOVES_SECONDS = 5;
/** What a second of each file weighs, whole and small. Whatever is not in order there is passed over: then the clip has one size. */
function twoSizes({ files = [], clips = {} }: Manifest, small: unknown, url: (file: string) => string | null): Map<string, TwoSizes> {
  const found = new Map<string, TwoSizes>();
  if (!isObject(small)) return found;
  const long = new Map(Object.values(clips).map(({ file, seconds }) => [file, seconds]));
  for (const { path, bytes, seconds = MOVES_SECONDS } of files) {
    const other = Object.hasOwn(small, path) ? small[path] : null;
    const [whole, file] = [url(path), isObject(other) ? url(String(other.file)) : null];
    if (!isObject(other) || !whole || !file || typeof other.bytes !== "number" || !(other.bytes > 0 && other.bytes < bytes)) continue;
    const bits = 8 / (long.get(path) ?? seconds);
    found.set(whole, { small: file, needs: other.bytes * bits, whole: bytes * bits });
  }
  return found;
}

/** Checks a manifest and turns it into what the player needs; throws PackageProblem. */
export function readPackage(raw: unknown, storyId: string, manifestUrl: URL, options: ReadOptions): LoadedPackage {
  if (!isObject(raw)) throw new PackageProblem("damaged", "not an object");
  const old = raw.format === OLD_FORMAT;
  if (typeof raw.formatVersion === "number" && raw.formatVersion > (old ? 1 : FORMAT_VERSION))
    throw new PackageProblem("newer", "formatVersion");
  const manifest = (old && raw.formatVersion === 1 ? upgradePackage(raw) : upgradeManifest(raw)) as unknown as Manifest;
  const problems = checkShape(manifest, { published: true, bytes: options.bytes }).filter((item) => !IGNORED.has(item.code));
  if (problems.length) throw new PackageProblem("damaged", `${problems[0].code} ${problems[0].place}`);
  if (manifest.storyId !== storyId) throw new PackageProblem("damaged", "story id");
  const {
    clips: packed,
    pictures: shown = {},
    sounds: noises = {},
    music: loops = {},
    voices: said = {},
    files: _files,
    ...story
  } = manifest;

  const url = (file: unknown) => {
    const found = fileUrl(file, manifestUrl);
    if (found === null) throw new PackageProblem("damaged", "file");
    return found;
  };
  const language = story.languages.default;
  const reads = typeof options.language === "string" ? [options.language] : options.language ?? [];
  const tongue = toldIn(story, reads);
  const aspect = story.episode.aspect;
  /** A picture's file for this viewer: chosen as the language of a text is. */
  const pictureUrl = (file: PictureFile) => url(pickText(file, language, tongue));
  const clips: ClipMap = {};
  const captions: Record<string, Record<string, string>> = {};
  const looks: Record<string, SceneLooks> = {};
  for (const [node, clip] of Object.entries(packed!)) {
    const { spoken, music: ownMusic, captionLook = {} } = clip;
    put(clips, node, {
      seconds: clip.seconds,
      url: url(clip.file),
      ...(spoken ? { language: spoken } : {}),
      ...(ownMusic ? { music: true } : {}),
    });
    const { all, own } = captionLook;
    const one = safeLook(all);
    const single = isObject(own)
      ? Object.fromEntries(
          Object.entries(own).flatMap(([n, look]) => {
            const safe = safeLook(look);
            return safe ? [[n, safe]] : [];
          }),
        )
      : {};
    if (one || Object.keys(single).length) put(looks, node, { ...(one ? { all: one } : {}), own: single, language: spoken ?? language });
    const texts = Object.entries(clip.captions ?? {}).map(([tag, file]) => [tag, url(file)]);
    if (texts.length) put(captions, node, Object.fromEntries(texts));
  }
  const pictures: Record<string, ScenePicture[]> = {};
  for (const [node, list] of Object.entries(shown))
    put(
      pictures,
      node,
      list.map(({ file, video, from, at, stays, dissolve, alt }) => ({
        url: pictureUrl(file),
        ...(video && { video: pictureUrl(video) }),
        from,
        at,
        dissolve,
        alt,
        ...(stays && { stays }),
      })),
    );
  const sounds: Record<string, SceneSound[]> = {};
  for (const [node, list] of Object.entries(noises))
    put(
      sounds,
      node,
      list.map(({ file, from, at, loop, seconds }) => ({ url: url(file), from, at, ...(loop && { loop, seconds }) })),
    );
  const music: Record<string, Track> = {};
  for (const [name, { file, seconds }] of Object.entries(loops)) put(music, name, { url: url(file), seconds });
  const voices: Record<string, Record<string, (string | null)[]>> = {};
  for (const [node, languages] of Object.entries(said)) {
    put(voices, node, Object.fromEntries(Object.entries(languages).map(([tag, list]) => [tag, list.map((file) => file && url(file))])));
  }
  const cover = old ? raw.cover : manifest.cover;
  const [least, most] = manifest.seconds ?? [null, null]; // as the packer has measured it; without it it is guessed
  const say = (text: Text | undefined, most = 80) => pickText(text, language, tongue).trim().slice(0, most);
  const [parent] = story.parents ?? [];
  const choiceName = (id: string) => {
    const node = story.nodes[id];
    return node?.kind === "choice" ? say((node as ChoiceNode).title) || say((node as ChoiceNode).prompt) : "";
  };
  const left = [...new Set((story.parents?.at(-1)?.options ?? []).map((option) => choiceName(option.split(".")[0])))].filter(Boolean);
  const from = parent ? { title: say(parent.title), author: say(parent.author), url: parent.url ?? "", at: left } : null;
  const maker = { author: say(story.credits?.author), url: story.url ?? "", home: story.credits?.url ?? "" };
  const spoken = voicesIn(manifest);
  const routes = enumerateRoutes(story, clips, spoken);
  const stats = storyStats(story, clips, routes);
  const order = routes.capped
    ? [...reachable(story)].filter((id) => story.nodes[id].kind === "ending")
    : [...new Set(routes.routes.map((route) => route.endingId))];
  const counted = new Set(countedEndings(story));
  const endings = order.flatMap((id) => {
    const node = story.nodes[id] as EndingNode;
    return !counted.has(id) ? [] : [{ id, title: pickText(node.title, language, tongue), hidden: node.hidden === true }];
  });
  return {
    storyId,
    story,
    maker,
    from,
    clips,
    pictures,
    sounds,
    music,
    voices,
    spoken,
    captions,
    looks,
    captionLanguages: captionOrder(
      Object.values(captions).flatMap((files) => Object.keys(files)),
      language,
    ),
    language,
    tongue,
    coverUrl: cover === null || cover === undefined ? null : pictureUrl(cover as PictureFile),
    aspect,
    endings,
    sizes: twoSizes(manifest, options.small, (file) => fileUrl(file, manifestUrl)),
    choices: stats.choices,
    minSeconds: least ?? stats.minSeconds,
    maxSeconds: most ?? stats.maxSeconds,
  };
}

/** What went wrong with a fetch, in the viewer's terms. */
export function fetchProblem(status: number | null, online: boolean): LoadErrorKind {
  if (status === null) return online ? "network" : "offline";
  if (status === 404 || status === 403 || status === 410) return "notFound";
  return "network";
}

/**
 * The endings on the end card, by the rule of the map: only what was seen has a
 * name. One not seen yet is a "?" (`title: null`); a hidden one is not even
 * that, it only counts.
 */
export function endingList(endings: readonly EndingInfo[], found: readonly string[]): { id: string; title: string | null }[] {
  return endings
    .filter(({ id, hidden }) => !hidden || found.includes(id))
    .map(({ id, title }) => ({ id, title: found.includes(id) ? title : null }));
}

// ---------------------------------------------------------------- endings an older player found on this device
// (now everything seen is kept: player/exploration.ts)

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** This browser's storage; null where it is refused. */
export function browserStorage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function foundEndings(storage: KeyValueStore | null, storyId: string, endings: readonly EndingInfo[]): string[] {
  if (!storage) return [];
  try {
    const value: unknown = JSON.parse(storage.getItem(ENDINGS_KEY + storyId) ?? "[]");
    if (!Array.isArray(value)) return [];
    const known = new Set(endings.map((ending) => ending.id));
    return [...new Set(value.filter((id): id is string => typeof id === "string" && known.has(id)))];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- values kept between episodes (`carry`)

/**
 * What the episodes of a series hand on, kept on this device: the values the
 * last one gave (`variables`), and those it began with (`handed`), so watching
 * it again begins the same way and not with its own result.
 */
interface SeriesValues {
  from: string;
  handed: Record<string, unknown>;
  variables: Record<string, unknown>;
}

/** The values this episode begins with; the engine takes those the story declares and ignores the rest. */
export function handedValues(
  storage: KeyValueStore | null,
  { storyId, story }: Pick<LoadedPackage, "storyId" | "story">,
): Record<string, unknown> {
  if (!storage || !story.series) return {};
  try {
    const kept: unknown = JSON.parse(storage.getItem(SERIES_KEY + story.series.id) ?? "null");
    if (!isObject(kept)) return {};
    const values = kept.from === storyId ? kept.handed : kept.variables;
    return isObject(values) ? values : {};
  } catch {
    return {};
  }
}

export function keepValues(
  storage: KeyValueStore | null,
  { storyId, story }: Pick<LoadedPackage, "storyId" | "story">,
  handed: Record<string, unknown>,
  variables: Record<string, unknown>,
): void {
  if (!story.series || !Object.keys(variables).length) return;
  // What this episode does not know is still there for the one after it.
  const values: SeriesValues = { from: storyId, handed, variables: { ...handed, ...variables } };
  try {
    storage?.setItem(SERIES_KEY + story.series.id, JSON.stringify(values));
  } catch {
    // Private browsing or a full quota: the next episode begins with its own values.
  }
}

// ---------------------------------------------------------------- cover facts, end card, layout

/** Whole minutes for the cover (at least 1). */
export function minutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

/** Where the picture sits (same box as the player's stage) and whether the cover's text fits below it. */
export function coverLayout(width: number, height: number, aspect: PlayerAspect) {
  const box = fillBox(width, height, aspect);
  const left = Math.round((width - box.width) / 2);
  const top = Math.round((height - box.height) / 2);
  const below = height - top - box.height;
  return { ...box, left, top, below, textBelow: below >= 200, full: left <= 0 && top <= 0 && box.picture >= box.height };
}

/** A 16:9 episode on a phone held upright: suggest turning it. */
export function wantsRotateHint(width: number, height: number, aspect: PlayerAspect): boolean {
  return aspect === "16:9" && height > width && width <= 700;
}
