/**
 * The inside of a scene and all material, as data: whose pictures are whose, who is shared by several scenes, which music plays, and the
 * operations behind an edit in place. Pure.
 */
import {
  SILENCE,
  clipsIn,
  isSetback,
  linesOf,
  namesIn,
  successors,
  type Op,
  type PictureRef,
  type SceneNode,
  type Story,
} from "../core/index.ts";
import { clipOf, type MediaPicture, type ProjectIndex, type ProjectMedia } from "./clips.ts";
import { pictureSeconds } from "../core/moving.ts";
import { changePictureOps, inOrder, pictured, speakerOf } from "./media.ts";
import { heardOps } from "./speakers.ts";
import { sceneOrder } from "./stages.ts";
import { canvasOrder } from "./start.ts";
import { reworded } from "./storyText.ts";

// ---------------------------------------------------------------- words in place

const textOf = (story: Story, id: string): string => {
  const { text } = story.nodes[id] as SceneNode;
  return (typeof text === "object" ? text[story.languages.default] : text) ?? "";
};

/** Where the lines that count stand among the lines as they are written (empty ones do not count). */
const places = (raw: readonly string[]): number[] => raw.flatMap((line, index) => (line.trim() ? [index] : []));

const save = (story: Story, id: string, raw: readonly string[]): Op => ({
  op: "setField",
  node: id,
  field: "text",
  value: reworded(story, (story.nodes[id] as SceneNode).text, raw.join("\n")),
});

function spliced(list: readonly string[], at: number, gone: number, ...put: string[]): string[] {
  const next = [...list];
  next.splice(at, gone, ...put);
  return next;
}

/** One line on one line. */
const flat = (words: string) => words.replace(/\s*[\r\n]+\s*/g, " ");

/** Another line in place of this one (from 1), who says it included. A scene without a text gets its first one. */
export function lineOps(story: Story, id: string, line: number, whole: string): Op[] {
  const raw = textOf(story, id).split("\n");
  const at = places(raw)[line - 1];
  const next = flat(whole);
  if (!next.trim()) return [];
  if (at === undefined) return [...heardOps(story, [next]), save(story, id, [next])];
  return next === raw[at] ? [] : [...heardOps(story, [next]), save(story, id, spliced(raw, at, 1, next))];
}

/** Moves what comes with later lines along when lines are put in (`by` 1 or more) or one is taken out (-1; what came with that line goes). */
function moved<T extends { from?: number }>(list: readonly T[] | undefined, line: number, by: number): T[] {
  return (list ?? []).flatMap((entry) => {
    const from = entry.from ?? 1;
    if (from < line || (by > 0 && from === line)) return [entry];
    if (by === -1 && from === line) return [];
    return [{ ...entry, from: from + by }];
  });
}

function shiftOps(story: Story, id: string, line: number, by: number): Op[] {
  const { pictures, sounds } = clipOf(story, id);
  const nextPictures = inOrder(moved(pictures, line, by));
  const nextSounds = moved(sounds, line, by).map(({ from = 1, ...sound }) => ({ ...sound, ...(from > 1 ? { from } : {}) }));
  return [
    ...(pictures && JSON.stringify(pictures) !== JSON.stringify(nextPictures)
      ? [{ op: "setPictures", node: id, pictures: nextPictures } as Op]
      : []),
    ...(sounds && JSON.stringify(sounds) !== JSON.stringify(nextSounds)
      ? [{ op: "setSounds", node: id, sounds: nextSounds.length ? nextSounds : null } as Op]
      : []),
  ];
}

/** New lines after this one (0: before the first), in one step. */
export function newLinesOps(story: Story, id: string, after: number, words: readonly string[]): Op[] {
  const raw = textOf(story, id).split("\n");
  const at = places(raw);
  const lines = words.map((one) => flat(one).trim()).filter(Boolean);
  if (!lines.length) return [];
  if (!at.length) return [...heardOps(story, lines), save(story, id, lines)];
  return [
    ...heardOps(story, lines),
    save(story, id, spliced(raw, after ? at[Math.min(after, at.length) - 1] + 1 : 0, 0, ...lines)),
    ...shiftOps(story, id, after, lines.length),
  ];
}
/** What was pasted, or typed one after the other, as lines: `at` 0 in an empty scene, else the line whose words `whole` takes the place of; `rest` comes after it. */
export function linesOps(story: Story, id: string, line: number, whole: string, rest: readonly string[]): Op[] {
  const raw = textOf(story, id).split("\n");
  const at = places(raw)[line - 1];
  const all = [whole, ...rest].map((one) => flat(one).trim()).filter(Boolean);
  if (!all.length) return [];
  return at === undefined
    ? [...heardOps(story, all), save(story, id, [...raw.filter((one) => one.trim()), ...all])]
    : [
        ...heardOps(story, all),
        save(story, id, spliced(raw, at, 1, ...all)),
        ...(all.length > 1 ? shiftOps(story, id, line, all.length - 1) : []),
      ];
}
/** The lines of a text somebody pastes; null: it is one line, which is pasted as usual. */
export function pastedLines(text: string): string[] | null {
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((one) => one.trim())
    .filter(Boolean);
  return lines.length > 1 ? lines : null;
}

/** A line goes, with the pictures and sounds that came with it. */
export function removeLineOps(story: Story, id: string, line: number): Op[] {
  const raw = textOf(story, id).split("\n");
  const at = places(raw)[line - 1];
  return at === undefined ? [] : [save(story, id, spliced(raw, at, 1)), ...shiftOps(story, id, line, -1)];
}

// ---------------------------------------------------------------- what several scenes share

/** The scenes that show each picture of the canvas, in the order a viewer meets them. */
export function pictureUses(story: Story): Map<string, string[]> {
  const uses = new Map<string, string[]>();
  for (const id of sceneOrder(story)) {
    if (!pictured(story, id)) continue;
    for (const item of new Set(clipOf(story, id).pictures!.map((picture) => picture.item))) uses.set(item, [...(uses.get(item) ?? []), id]);
  }
  return uses;
}

/** Puts something else in place of a picture: in this scene only, where it stands more than once with it, or in every scene that shows it. */
export function pictureEverywhereOps(
  story: Story,
  id: string,
  place: number,
  change: Partial<Pick<PictureRef, "item" | "video">> & { item: string },
  everywhere: boolean,
): Op[] {
  const old = clipOf(story, id).pictures?.[place];
  if (!old) return [];
  const scenes = everywhere ? pictureUses(story).get(old.item) ?? [id] : [id];
  return scenes.flatMap((scene) => {
    let now = story;
    let ops: Op[] = [];
    clipOf(story, scene).pictures!.forEach((picture, index) => {
      if (picture.item !== old.item || (!everywhere && index !== place)) return;
      ops = changePictureOps(now, scene, index, scene === id && index === place ? change : { item: change.item });
      const { pictures } = ops[0] as { pictures: PictureRef[] };
      now = { ...now, studio: { ...now.studio, clips: { ...now.studio.clips, [scene]: { ...clipOf(now, scene), pictures } } } };
    });
    return ops;
  });
}

/** The other scenes that show this picture and in which it stands still: there it moves, too, once in each, where it stands longest. In its own scene nothing is seen twice. */
export function movesElsewhereOps(story: Story, id: string, place: number): Op[] {
  const { item, video } = clipOf(story, id).pictures?.[place] ?? {};
  if (!item || !video) return [];
  return (pictureUses(story).get(item) ?? []).flatMap((scene) => {
    const pictures = clipOf(story, scene).pictures!;
    if (scene === id || pictures.some((picture) => picture.item === item && picture.video)) return [];
    const stands = pictureSeconds(story, scene);
    const best = pictures.reduce(
      (found, picture, index) => (picture.item === item && (found < 0 || stands[index] > stands[found] + 0.05) ? index : found),
      -1,
    );
    return changePictureOps(story, scene, best, { video });
  });
}

export interface Person {
  name: string;
  /** The scenes they speak in. */
  scenes: string[];
}

/** Everybody who speaks, in the order they are heard. */
export function people(story: Story): Person[] {
  const found = new Map<string, Person>();
  for (const id of sceneOrder(story))
    for (const { name } of linesOf(textOf(story, id), namesIn(story))) {
      const who = speakerOf(name);
      if (!who) continue;
      const key = who.toLowerCase();
      const person = found.get(key) ?? { name: who, scenes: [] };
      if (person.scenes.at(-1) !== id) person.scenes.push(id);
      found.set(key, person);
    }
  return [...found.values()];
}

export interface Face {
  scene: string;
  /** Among the pictures of the scene. */
  place: number;
  picture: MediaPicture;
}

/** The pictures that come while somebody speaks, scene after scene: what one compares a face with. Each picture once in a scene. */
export function facesOf(story: Story, media: ProjectMedia | null, who: string): Face[] {
  const key = who.toLowerCase();
  return sceneOrder(story).flatMap((scene) => {
    if (!pictured(story, scene)) return [];
    const pictures = media?.pictures[scene] ?? [];
    const lines = linesOf(textOf(story, scene), namesIn(story));
    const mine = pictures.flatMap((picture, place) =>
      picture.asset && speakerOf(lines[picture.from - 1]?.name ?? "").toLowerCase() === key ? [{ scene, place, picture }] : [],
    );
    return mine.filter((face, index) => mine.findIndex((other) => other.picture.item === face.picture.item) === index);
  });
}

/** What plays in a scene: its own name for it, or what goes on from the scene before; `since`: the scene that began it. "" is nothing. */
export function musicIn(story: Story, id: string): { name: string; since: string } {
  const before = new Map<string, string>();
  for (const from of Object.keys(story.nodes))
    if (!isSetback(story.nodes[from])) for (const to of successors(story, from)) if (!before.has(to)) before.set(to, from);
  const seen = new Set<string>();
  for (let at: string | undefined = id; at !== undefined && !seen.has(at); at = before.get(at)) {
    seen.add(at);
    const { kind, music } = story.nodes[at] as SceneNode;
    if (kind === "scene" && music !== undefined) return { name: music === SILENCE ? "" : music, since: at };
  }
  return { name: "", since: id };
}

/** The scenes a piece of music is heard in. */
export const musicScenes = (story: Story, name: string): string[] => sceneOrder(story).filter((id) => musicIn(story, id).name === name);

/** Another sound for a piece of music, in every scene that plays it. */
export const musicEverywhereOps = (name: string, item: string): Op[] => [{ op: "setMusic", music: name, item }];

// ---------------------------------------------------------------- the project's files, and where the story has them

export interface Thing {
  item: string;
  kind: "image" | "video" | "audio";
  title: string;
  asset: string | null;
  seconds: number | null;
}
const KINDS = ["image", "video", "audio"] as const;

export interface Use {
  /** The scenes, in the order a viewer meets them. */
  scenes: string[];
  /** Its place among the pictures of the first of them. */
  picture?: number;
  /** The line it says there, or what the music is called. */
  words?: string;
}
export function usesOfFiles(story: Story): Map<string, Use> {
  const uses = new Map<string, Use>();
  const note = (item: string | null | undefined, scene: string, more: Omit<Use, "scenes"> = {}) => {
    if (!item) return;
    const had = uses.get(item);
    if (!had) uses.set(item, { scenes: [scene], ...more });
    else if (!had.scenes.includes(scene)) had.scenes.push(scene);
  };
  for (const id of sceneOrder(story)) {
    const { source, cut, pictures, voices, sounds } = clipOf(story, id);
    for (const item of clipsIn(source)) note(item, id);
    for (const item of [cut?.item, ...(cut?.takes ?? [])]) note(item, id);
    pictures?.forEach(({ item, video, items }, picture) => {
      for (const one of [item, video, ...Object.values(items ?? {})]) note(one, id, { picture });
    });
    for (const lines of Object.values(voices ?? {})) for (const [words, item] of Object.entries(lines)) note(item, id, { words });
    for (const { item } of sounds ?? []) note(item, id);
  }
  for (const [name, { item }] of Object.entries(story.studio.music ?? {}))
    for (const id of musicScenes(story, name)) note(item, id, { words: name });
  return uses;
}
/** Files that no scene shows or plays, and that are not the cover. */
export function unusedThings(story: Story, index: ProjectIndex): Thing[] {
  const uses = usesOfFiles(story);
  const { cover } = story.studio;
  const front = cover && "item" in cover ? cover.item : null;
  return [...canvasThings(index).values()].filter(({ item }) => !uses.has(item) && item !== front);
}

/** What an item of the canvas shows now; null while it shows nothing. */
export function shownAsset(index: ProjectIndex | null, item: string | undefined): string | null {
  return (item === undefined ? undefined : index?.items.get(item))?.asset ?? null;
}

/** Everything one can see or hear on the canvas, in its order there. */
function canvasThings(index: ProjectIndex): Map<string, Thing> {
  const items = index.snapshot.canvasItems.filter((item) => (KINDS as readonly string[]).includes(item.kind));
  return new Map(
    canvasOrder(items.map(({ id, title, position, height }) => ({ id, title, position, height }))).map(({ id, title }) => {
      const item = index.items.get(id)!;
      const asset = index.assets.get(item.asset ?? "");
      return [
        id,
        { item: id, kind: item.kind as Thing["kind"], title, asset: asset?.id ?? null, seconds: asset?.metadata.durationSeconds ?? null },
      ];
    }),
  );
}

/** A picture and what it was drawn from and has become since, the oldest first (`redraws`: which came from which). */
export function versionsOf(item: string, redraws: Readonly<Record<string, { of: string; state: string }>>, index: ProjectIndex): Thing[] {
  let first = item;
  for (const seen = new Set<string>(); redraws[first] && !seen.has(first); first = redraws[first].of) seen.add(first);
  const family = [first];
  for (const one of family)
    for (const [node, { of }] of Object.entries(redraws)) if (of === one && !family.includes(node)) family.push(node); // what is added is visited, too
  const things = canvasThings(index);
  return family.flatMap((one) => {
    const thing = things.get(one);
    return thing?.asset ? [thing] : [];
  });
}
