/**
 * "The clip of a scene": what the files of the project give a scene that shows a video of its own (a `video` source), or that somebody has
 * edited in Cut (core/cut.ts): then that is what a viewer sees, whatever the scene was made of. Without one, or when its file is gone, hidden,
 * of another kind or has no known length, the state says so; a time line of the old Studio (a `timeline` source) is a file that is not there. Pure: reads only the snapshot it is given (no React, no requests).
 */
import {
  AFTER_VOICE_SECONDS,
  cutOf,
  earlierVoices,
  linesOf,
  type ClipBinding,
  type ClipMap,
  type LostMedia,
  type PictureArea,
  type SceneNode,
  type SceneSource,
  type Story,
} from "../core/index.ts";
import { creationPath, type Asset, type CanvasItem, type ProjectSnapshot } from "../host/project.ts";

export type SceneClipState = "no_source" | "item_missing" | "wrong_kind" | "no_media" | "imported";

/** A clip as the host knows it. */
export interface ClipFacts {
  seconds: number;
  width: number | null;
  height: number | null;
  /**
   * The asset's content route. Requests to it need the app's
   * `X-OpenDirector-Request` header, so a `<video>` cannot load it directly:
   * play-test gets addresses that need none (../usePlaytestClips.ts).
   */
  url: string;
  /** The asset's thumbnail route (first frame for a video); load it with `creationClient(...).thumbnailUrl(asset)`. */
  poster: string;
  asset: string;
}

export interface SceneClip {
  state: SceneClipState;
  clip: ClipFacts | null;
  /** The video, to draw as the node's picture; of a scene that was cut some moments of it (`<asset>#t=<seconds>`). */
  frames: string[];
  /** It was edited in Cut. */
  cut?: true;
  /** How long all its clips are together, while they are not drawn as one yet. */
  whole?: number;
}

export interface ProjectClips {
  /** Every scene of the story, and every extension node with a clip of its own. */
  scenes: Record<string, SceneClip>;
  /** The validator's and player's map: only scenes that have a clip. */
  clips: ClipMap;
  media: ProjectMedia;
}

/** A picture of a scene, or the face of who writes a message, as the canvas has it. */
export interface MediaPicture {
  item: string;
  /** The line it comes with, from 1, and the share of that line that is over by then. */
  from: number;
  at: number;
  /** Null: the item is no longer there, or is hidden, or shows no picture. */
  asset: string | null;
  width: number | null;
  height: number | null;
  /** Only this part of it is shown. */
  area?: PictureArea;
  /** The item is there and has made nothing yet: it is not lost, it only is not here. */
  waiting?: true;
  /** It moves: the item is a video itself, or a video was asked for from this picture; without an `asset` that one is not there (yet). */
  video?: MediaSound;
}

export interface ProjectMedia {
  pictures: Record<string, MediaPicture[]>;
  /** By scene, in the order they are written. */
  sounds: Record<string, MediaSound[]>;
  /** By the name scenes use. */
  music: Record<string, MediaSound>;
  /** By scene, language and line. */
  voices: Record<string, Record<string, Record<string, MediaSound>>>;
}

export interface MediaSound {
  item: string;
  /** Null: the item is no longer there, or is hidden, or has no sound. */
  asset: string | null;
  seconds: number | null;
  waiting?: true;
}

/** Where the clip of a node comes from; empty when nothing is chosen. */
export function clipOf(story: Story, id: string): ClipBinding {
  return Object.hasOwn(story.studio.clips, id) ? story.studio.clips[id] : {};
}

/** Lookups built once per snapshot. */
export interface ProjectIndex {
  snapshot: ProjectSnapshot;
  items: Map<string, CanvasItem>;
  assets: Map<string, Asset>;
}

export function indexProject(snapshot: ProjectSnapshot): ProjectIndex {
  return {
    snapshot,
    items: new Map(snapshot.canvasItems.map((item) => [item.id, item])),
    assets: new Map(snapshot.assets.map((asset) => [asset.id, asset])),
  };
}

/** The asset an item of the canvas shows, when it is there and of this kind. */
function shownAsset(index: ProjectIndex, itemId: string, kind: "image" | "audio" | "video"): Asset | undefined {
  const item = index.items.get(itemId);
  if (!item || item.kind !== kind) return undefined;
  const asset = index.assets.get(item.asset ?? "");
  return asset?.kind === kind ? asset : undefined;
}

const each = <T, U>(map: Record<string, T>, change: (value: T) => U) =>
  Object.fromEntries(Object.entries(map).map(([key, value]) => [key, change(value)]));

function waiting(index: ProjectIndex, itemId: string): { waiting?: true } {
  const item = index.items.get(itemId);
  return item && !item.asset ? { waiting: true } : {};
}

/** The pictures of each node and the sound behind each name of music. */
export function resolveMedia(index: ProjectIndex, story: Story): ProjectMedia {
  const media: ProjectMedia = { pictures: {}, sounds: {}, music: {}, voices: {} };
  const played = (item: string, kind: "audio" | "video"): MediaSound => {
    const asset = shownAsset(index, item, kind);
    return { item, asset: asset?.id ?? null, seconds: asset?.metadata.durationSeconds ?? null, ...waiting(index, item) };
  };
  const sound = (item: string) => played(item, "audio");
  for (const id of Object.keys(story.nodes)) {
    const { pictures, sounds, voices } = clipOf(story, id);
    if (sounds?.length) media.sounds[id] = sounds.map(({ item }) => sound(item));
    if (voices)
      media.voices[id] = Object.fromEntries(
        Object.entries(voices).map(([language, lines]) => [
          language,
          { ...each(lines, sound), ...each(earlierVoices(story, id, language), (old) => sound(lines[old])) },
        ]),
      );
    if (!pictures?.length) continue;
    const moves = story.nodes[id].kind === "scene"; // a face does not
    media.pictures[id] = pictures.map(({ item, video, from = 1, at = 0, area }) => {
      const own = moves && index.items.get(item)?.kind === "video" ? item : undefined;
      const asset = shownAsset(index, item, own ? "video" : "image");
      const film = moves ? own ?? video : undefined;
      return {
        item,
        from,
        at,
        asset: asset?.id ?? null,
        width: asset?.metadata.width ?? null,
        height: asset?.metadata.height ?? null,
        ...(area ? { area } : {}),
        ...waiting(index, item),
        ...(film ? { video: played(film, "video") } : {}),
      };
    });
  }
  media.music = each(story.studio.music ?? {}, ({ item }) => sound(item));
  return media;
}

const gone = (found: { asset: string | null; waiting?: true }) => found.asset === null && !found.waiting;

/** What the validator asks for: pictures and names of music that have nothing behind them. */
export function lostMedia({ pictures, sounds, music, voices }: ProjectMedia, story?: Story): LostMedia {
  const some = <T>(lists: Array<readonly [string, T[]]>) => Object.fromEntries(lists.filter(([, list]) => list.length));
  const silent = (sounds: Record<string, MediaSound>) => Object.keys(sounds).filter((name) => gone(sounds[name]));
  return {
    pictures: some(Object.entries(pictures).map(([id, list]) => [id, list.flatMap((picture, at) => (gone(picture) ? [at] : []))] as const)),
    sounds: some(Object.entries(sounds).map(([id, list]) => [id, list.flatMap((sound, at) => (gone(sound) ? [at] : []))] as const)),
    music: silent(music),
    voices: some(Object.entries(voices).map(([id, languages]) => [id, Object.values(languages).flatMap(silent)] as const)),
    films: some(
      Object.entries(pictures).map(
        ([id, list]) => [id, list.some(({ video }) => video?.seconds) ? list.map(({ video }) => video?.seconds ?? null) : []] as const,
      ),
    ),
    lengths: withClips(
      each(voices, (languages) =>
        each(languages, (lines) =>
          Object.fromEntries(Object.entries(lines).flatMap(([words, { asset, seconds }]) => (asset && seconds ? [[words, seconds]] : []))),
        ),
      ),
      pictures,
      story,
    ),
  };
}

type Lengths = Record<string, Record<string, Record<string, number>>>;
/** A line with a clip of the maker's own stays until that is over: it counts as long as one that is said for so long. */
function withClips(lengths: Lengths, pictures: ProjectMedia["pictures"], story?: Story): Lengths {
  const own = story?.languages.default;
  if (!story || !own) return lengths;
  const next = { ...lengths };
  for (const [id, list] of Object.entries(pictures))
    for (const { item, from, video } of list) {
      const text = (story.nodes[id] as SceneNode | undefined)?.text;
      const line = video?.seconds && video.item === item && linesOf((typeof text === "object" ? text[own] : text) ?? "")[from - 1]?.whole;
      if (!line) continue;
      next[id] = {
        ...next[id],
        [own]: { ...next[id]?.[own], [line]: Math.max(next[id]?.[own]?.[line] ?? 0, video!.seconds! - AFTER_VOICE_SECONDS) },
      };
    }
  return next;
}

const none = (state: SceneClipState): SceneClip => ({ state, clip: null, frames: [] });

function clipFacts(projectId: string, asset: Asset): ClipFacts | null {
  const seconds = asset.metadata.durationSeconds;
  if (asset.kind !== "video" || typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
  const base = `/api${creationPath(projectId)}/assets/${asset.id}`;
  return {
    seconds,
    width: asset.metadata.width ?? null,
    height: asset.metadata.height ?? null,
    url: `${base}/content`,
    poster: `${base}/thumbnail`,
    asset: asset.id,
  };
}

/** What a source resolves to. */
export function resolveSource(index: ProjectIndex, source: SceneSource | undefined): SceneClip {
  if (!source) return none("no_source");
  const item = index.items.get(source.item);
  if (!item || source.type !== "video") return none("item_missing");
  if (item.kind !== "video") return none("wrong_kind");
  const asset = index.assets.get(item.asset ?? "");
  const clip = asset ? clipFacts(index.snapshot.project.id, asset) : null;
  return clip ? { state: "imported", clip, frames: [clip.asset] } : none("no_media");
}

/** The validator's view of a clip: length, size and the asset route. */
export function validatorClip(clip: ClipFacts): ClipMap[string] {
  const value: ClipMap[string] = { seconds: clip.seconds, url: clip.url };
  if (clip.width !== null) value.width = clip.width;
  if (clip.height !== null) value.height = clip.height;
  return value;
}

/** What a viewer sees of a scene somebody has cut; null: nobody has, or its video is not there. */
function cutClip(index: ProjectIndex, story: Story, id: string): SceneClip | null {
  const cut = cutOf(story, id);
  const { state, clip } = resolveSource(index, cut ? { type: "video", item: cut.item } : undefined);
  if (!cut || !clip) return null;
  const shares = story.episode.aspect === "16:9" ? [0, 0.5] : [0, 0.25, 0.5, 0.75]; // as many as stand beside each other on its card
  const frames = shares.map((share) => `${clip.asset}#t=${(share ? share * cut.seconds : Math.min(0.3, cut.seconds / 2)).toFixed(2)}`); // not the very first: it may come out of black
  return { state, clip: { ...clip, seconds: cut.seconds }, frames, cut: true };
}

/** Several clips in one scene until they are drawn as one (pominis cuts them together by itself): the first plays, the card shows all of them and how long they are. */
function wholeClips(index: ProjectIndex, source: SceneSource | undefined): SceneClip {
  const first = resolveSource(index, source);
  if (!source?.more?.length || !first.clip) return first;
  const all = [first, ...source.more.map((item) => resolveSource(index, { type: "video", item }))].filter((one) => one.clip);
  return { ...first, frames: all.flatMap((one) => one.frames), whole: all.reduce((sum, one) => sum + one.clip!.seconds, 0) };
}

/** The clip of every scene of the story, and the clip map the validator and the player take. */
export function resolveSceneClips(snapshot: ProjectSnapshot, story: Story, index: ProjectIndex = indexProject(snapshot)): ProjectClips {
  const scenes: Record<string, SceneClip> = {};
  const clips: ClipMap = {};
  for (const [id, node] of Object.entries(story.nodes)) {
    const { source } = clipOf(story, id);
    if (node.kind !== "scene" && !source) continue;
    const scene = cutClip(index, story, id) ?? wholeClips(index, source);
    scenes[id] = scene;
    if (scene.clip) clips[id] = validatorClip(scene.clip);
  }
  return { scenes, clips, media: resolveMedia(index, story) };
}

/** The one status a scene node shows (its chip). Missing and wrong-kind items all read "Linked item missing"; "text": played as a card; "pictures": told in pictures. */
export type SceneStatus = "none" | "text" | "pictures" | "missing" | "no_media" | "imported";

export function sceneStatus(state: SceneClipState, hasText = false): SceneStatus {
  switch (state) {
    case "no_source":
      return hasText ? "text" : "none";
    case "item_missing":
    case "wrong_kind":
      return "missing";
    default:
      return state;
  }
}
