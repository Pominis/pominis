/**
 * Pictures, voices and music of a scene as the page edits them: which lines a
 * scene has, what stands and is said there, and the operations behind a choice
 * in a picker. Pure.
 */
import {
  SILENCE,
  linesOf,
  namesIn,
  pickLanguage,
  pictureAt,
  unvoiced,
  type Op,
  type PictureRef,
  type SceneNode,
  type Story,
} from "../core/index.ts";
import type { CanvasItem } from "../host/project.ts";
import { clipOf, type MediaPicture, type MediaSound, type ProjectIndex, type ProjectMedia } from "./clips.ts";
import { canvasOrder } from "./start.ts";

/** A picture or a sound of the canvas that can be chosen. */
export interface MediaCandidate {
  item: string;
  title: string;
  asset: string;
  seconds: number | null;
  landscape: boolean;
  /** A video: among pictures, one that moves. */
  moves?: true;
}

export function mediaCandidates(index: ProjectIndex, kind: "image" | "audio" | "video"): MediaCandidate[] {
  const shown = (item: CanvasItem) => index.assets.get(item.asset ?? "");
  const items = index.snapshot.canvasItems.filter((item) => item.kind === kind && shown(item)?.kind === kind);
  return canvasOrder(items.map(({ id, title, position, height }) => ({ id, title, position, height }))).map(({ id, title }) => {
    const { id: asset, metadata } = shown(index.items.get(id)!)!;
    return {
      item: id,
      title,
      asset,
      seconds: metadata.durationSeconds ?? null,
      landscape: (metadata.width ?? 0) > (metadata.height ?? 0),
      ...(kind === "video" ? { moves: true as const } : {}),
    };
  });
}

/** Whether a scene is told in pictures: it has some, and no video. */
export function pictured(story: Story, id: string): boolean {
  const { source, pictures } = clipOf(story, id);
  return !source && Boolean(pictures?.length);
}

export interface LineRow {
  /** Counted from 1. */
  line: number;
  name: string;
  words: string;
  /** The line as it is written: a voice belongs to it. */
  whole: string;
  /** The picture that comes with this line (the first of them); null: the one before stays. */
  picture: MediaPicture | null;
  /** Every picture that comes with this line, the first one too, with its place among the scene's pictures. */
  comes: { index: number; picture: MediaPicture; dissolve: boolean }[];
  /** The picture that stands behind it. */
  behind: MediaPicture | null;
  voice: MediaSound | null;
  /** Sounds that begin with this line, with their place among the scene's sounds. */
  sounds: { index: number; item: string; at: number; /** The place itself: it goes on under the whole scene. */ loop: boolean }[];
  /** The other lines are said, and this one waits for a voice (or for a new one, after its signs were changed). */
  silent: boolean;
}

/** The lines of a scene in the story's own language, and what is seen and heard with each. A scene without a text has one empty line. */
export function lineRows(story: Story, id: string, media: ProjectMedia | null): LineRow[] {
  const language = story.languages.default;
  const { text } = story.nodes[id] as SceneNode;
  const lines = linesOf((typeof text === "object" ? text[language] : text) ?? "", namesIn(story));
  const pictures = media?.pictures[id] ?? [];
  const voices = media?.voices[id]?.[language] ?? {};
  const written = clipOf(story, id).pictures ?? [];
  const waiting = unvoiced(story, id, language);
  return (lines.length ? lines : [{ name: "", words: "", whole: "" }]).map((line, index) => ({
    line: index + 1,
    ...line,
    picture: pictures.find((picture) => picture.from === index + 1) ?? null,
    comes: pictures.flatMap((picture, place) =>
      picture.from === index + 1 ? [{ index: place, picture, dissolve: written[place]?.dissolve ?? false }] : [],
    ),
    behind: pictures.length ? pictures[pictureAt(pictures, index)] : null,
    voice: Object.hasOwn(voices, line.whole) ? voices[line.whole] : null,
    sounds: (clipOf(story, id).sounds ?? []).flatMap((sound, place) =>
      (sound.from ?? 1) === index + 1 ? [{ index: place, item: sound.item, at: sound.at ?? 0, loop: sound.loop === true }] : [],
    ),
    silent: waiting.includes(line.whole),
  }));
}

/**
 * Puts a picture to a line in place of the first that comes with it, or takes that one away (null); others that come while the line is read stay. The
 * first line keeps one as long as there are others: the next one moves up.
 */
export function pictureOps(story: Story, id: string, line: number, item: string | null): Op[] {
  const all = clipOf(story, id).pictures ?? [];
  const old = all.find((picture) => (picture.from ?? 1) === line);
  const others = all.filter((picture) => picture !== old);
  const own = old && { ...(old.at === undefined ? {} : { at: old.at }), ...(old.dissolve === undefined ? {} : { dissolve: old.dissolve }) };
  const pictures: PictureRef[] = [...others, ...(item === null ? [] : [{ ...own, item, from: line }])].sort(
    (a, b) => (a.from ?? 1) - (b.from ?? 1) || (a.at ?? 0) - (b.at ?? 0),
  );
  const kept = pictures.map(
    ({ from, at, ...picture }, index): PictureRef => (index === 0 ? picture : { ...picture, from, ...(at === undefined ? {} : { at }) }),
  );
  return [{ op: "setPictures", node: id, pictures: kept.length ? kept : null }];
}

/** Pictures in their order, the first one from line 1 on, written as short as the format allows. */
export function inOrder(pictures: readonly PictureRef[]): PictureRef[] | null {
  const sorted = [...pictures].sort((a, b) => (a.from ?? 1) - (b.from ?? 1) || (a.at ?? 0) - (b.at ?? 0));
  const kept = sorted.map(
    ({ from = 1, at = 0, dissolve, ...picture }, index): PictureRef => ({
      ...picture,
      ...(index && from > 1 ? { from } : {}),
      ...(index && at ? { at } : {}),
      ...(index && dissolve ? { dissolve } : {}),
    }),
  );
  return kept.length ? kept : null;
}

/** One more picture when this share of a line is over. */
export function addPictureOps(story: Story, id: string, line: number, at: number, item: string): Op[] {
  return [{ op: "setPictures", node: id, pictures: inOrder([...(clipOf(story, id).pictures ?? []), { item, from: line, at }]) }];
}

/** Changes the picture at this place among the scene's pictures, or takes it away (null). Two never come at the same moment. */
export function changePictureOps(
  story: Story,
  id: string,
  place: number,
  change: Partial<Pick<PictureRef, "item" | "items" | "video" | "at" | "dissolve" | "area">> | null,
): Op[] {
  const all = clipOf(story, id).pictures ?? [];
  if (change === null) return [{ op: "setPictures", node: id, pictures: inOrder(all.filter((_, index) => index !== place)) }];
  const next = { ...all[place], ...change };
  if (change.item !== undefined && change.item !== all[place].item) {
    if (change.area === undefined) delete next.area;
    delete next.video; // it was made from the other picture
  }
  if (next.video === undefined) delete next.video;
  if (next.area === undefined) delete next.area;
  if (!next.items || !Object.keys(next.items).length) delete next.items;
  const taken = (at: number) =>
    all.some((picture, index) => index !== place && (picture.from ?? 1) === (next.from ?? 1) && (picture.at ?? 0) === at);
  while (next.at !== undefined && taken(next.at)) next.at = Math.round((next.at + 0.01) * 100) / 100;
  return [{ op: "setPictures", node: id, pictures: inOrder(all.map((picture, index) => (index === place ? next : picture))) }];
}

/** Languages other than its own a story is told in: a letter or a phone in a picture may need another one there. */
export function otherLanguages(story: Story): string[] {
  const own = story.languages.default;
  return [
    ...new Set([
      ...(story.languages.text ?? []),
      ...Object.values(story.nodes).flatMap((node) =>
        node.kind === "scene" && typeof node.text === "object" ? Object.keys(node.text as object) : [],
      ),
    ]),
  ].filter((language) => language !== own);
}

/** Another picture for viewers who read this language; null: the same one. */
export function languagePictureOps(story: Story, id: string, place: number, language: string, item: string | null): Op[] {
  const { [language]: _, ...items } = clipOf(story, id).pictures?.[place]?.items ?? {};
  return changePictureOps(story, id, place, { items: item === null ? items : { ...items, [language]: item } });
}

/** One more sound that begins with a line. */
export function addSoundOps(story: Story, id: string, line: number, item: string): Op[] {
  return [{ op: "setSounds", node: id, sounds: [...(clipOf(story, id).sounds ?? []), { item, ...(line > 1 ? { from: line } : {}) }] }];
}

/** When a sound comes, or it goes (null). */
export function changeSoundOps(story: Story, id: string, place: number, change: { at: number } | null): Op[] {
  const sounds = (clipOf(story, id).sounds ?? []).flatMap(({ at, ...sound }, index) =>
    index !== place
      ? [{ ...sound, ...(at ? { at } : {}) }]
      : change === null
      ? []
      : [{ ...sound, ...(change.at ? { at: change.at } : {}) }],
  );
  return [{ op: "setSounds", node: id, sounds: sounds.length ? sounds : null }];
}

export const isQuiet = (story: Story, item: string): boolean => story.studio.quiet?.includes(item) ?? false;

/** Whether a voice, a sound or a video stays as quiet as it is when the episode is packed. */
export function quietOps(story: Story, item: string, on: boolean): Op[] {
  const items = [...(story.studio.quiet ?? []).filter((other) => other !== item), ...(on ? [item] : [])];
  return [{ op: "setQuiet", items: items.length ? items : null }];
}

/** Who says a line, without how: "MOM (low)" is MOM. */
export function speakerOf(name: string): string {
  return name.replace(/ ?[(（][^)）]*[)）]$/, "").trim();
}

export function voiceOps(story: Story, id: string, whole: string, item: string | null): Op[] {
  const language = pickLanguage((story.nodes[id] as SceneNode).text, story.languages.default);
  return [{ op: "setVoice", node: id, language, words: whole, item }];
}

/** The sounds that are not a line somebody says: for music and for sound effects. */
export function notSpoken<T extends { item: string }>(story: Story, sounds: readonly T[]): T[] {
  const spoken = new Set(
    Object.values(story.studio.clips).flatMap((clip) => Object.values(clip.voices ?? {}).flatMap((lines) => Object.values(lines))),
  );
  return sounds.filter((entry) => !spoken.has(entry.item));
}

/** What a scene says about music: "" (what plays goes on), silence, or a name. */
export function musicChoice(story: Story, id: string): string {
  return (story.nodes[id] as SceneNode).music ?? "";
}

/** A name for a sound: what its title says in letters a file may have, else m1, m2. */
function musicName(title: string, taken: (name: string) => boolean): string {
  const base = title
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "")
    .slice(0, 24);
  const free = (name: string) => name !== "" && name !== SILENCE && !taken(name);
  if (free(base)) return base;
  for (let n = 1; ; n += 1) if (free(`${base || "m"}${n}`)) return `${base || "m"}${n}`;
}

/** The scene begins this sound. A name that has none yet gets it, so every scene that asks for that name plays it. */
export function soundOps(story: Story, id: string, { item, title }: Pick<MediaCandidate, "item" | "title">): Op[] {
  const music = story.studio.music ?? {};
  const now = musicChoice(story, id);
  const known = Object.keys(music).find((name) => music[name].item === item);
  const say = (name: string): Op[] => (name === now ? [] : [{ op: "setField", node: id, field: "music", value: name }]);
  if (known !== undefined) return say(known);
  if (now && now !== SILENCE && !Object.hasOwn(music, now)) return [{ op: "setMusic", music: now, item }];
  const used = new Set(
    Object.values(story.nodes).flatMap((node) => (node.kind === "scene" && node.music !== undefined ? [node.music] : [])),
  );
  const name = musicName(title, (candidate) => Object.hasOwn(music, candidate) || used.has(candidate));
  return [{ op: "setMusic", music: name, item }, ...say(name)];
}
