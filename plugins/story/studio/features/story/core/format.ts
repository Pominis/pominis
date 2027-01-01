/**
 * The interactive story format, public version 1: types, limits and names.
 * Everything here belongs to the format itself; what only the Studio keeps
 * beside a story is in types.ts. The file that says the same to other programs
 * is story-kit/story.schema.json.
 *
 * Links (`next`, `to`, `else`, `start`) are optional in these types because the
 * Studio holds unfinished stories; the shape check reports a missing one.
 */
import type { CaptionLook } from "./look.ts";

export const FORMAT = "interactive-story";
export const FORMAT_VERSION = 1;

export const CORE_KINDS = ["scene", "choice", "branch", "ending"] as const;
export const ASPECTS = ["9:16", "16:9"] as const;
export const OPERATORS = ["==", "!=", "<", "<=", ">", ">="] as const;
export const VARIABLE_TYPES = ["int", "bool", "enum"] as const;
export const CARRY = ["in", "out", "both"] as const;
export const AI_MARKS = ["none", "assisted", "generated"] as const;
export const CHOICE_AT = ["tail", "end"] as const;
export const OTHERWISE = ["hidden", "locked"] as const;
export const CAST_KINDS = ["person", "place", "thing", "narrator"] as const;

/** Where the files of a package lie, and how their names end. */
export const PLACES = {
  clip: { folder: "clips/", endings: [".mp4"] },
  caption: { folder: "subs/", endings: [".vtt"] },
  picture: { folder: "images/", endings: [".jpg", ".png", ".webp"] },
  moving: { folder: "clips/", endings: [".mp4"] },
  music: { folder: "audio/", endings: [".m4a"] },
} as const;

/** The option name that stands for "time ran out" in `picked`, in events and in the state. */
export const TIMEOUT = "timeout";
/** The extension that comes with the format, in version 1: a character writes to the viewer. */
export const MESSAGE = "std.message";
/** What a scene writes for `music` when nothing is to play from here on. */
export const SILENCE = "silence";

export const LIMITS = {
  nodes: 2000,
  variables: 200,
  files: 20_000,
  manifestBytes: 8 * 1024 * 1024,
  /** Objects and lists one inside the other, the whole story counted. */
  levels: 100,
  options: 6,
  /** Remarks an ending can have, and how many of them are shown. */
  remarks: 9,
  remarksShown: 3,
  timerMin: 2,
  timerMax: 60,
  intSpan: 10_000,
  enumValues: 32,
  conditionLevels: 8,
  conditionParts: 100,
  labelLength: 80,
  promptLength: 200,
  textLength: 2000,
  /** Stories in the line a story comes from, and the signs of an address. */
  parents: 100,
  parentOptions: 100,
  people: 200,
  urlLength: 500,
  pathLength: 120,
  captionBytes: 1024 * 1024,
  pictureBytes: 10 * 1024 * 1024,
  movingBytes: 20 * 1024 * 1024,
  /** Seconds a line can wait for the film of its picture. */
  stays: 600,
  musicBytes: 20 * 1024 * 1024,
  /** Nodes in a row that take no time and show nothing. */
  instantNodes: 100,
  /** States the checker walks before it says `not_fully_checked`. */
  states: 200_000,
} as const;

/** A choice ignores picks in its first seconds: a finger meant for the scene before it. */
export const PICK_GUARD_SECONDS = 0.3;

export type JsonObject = { [key: string]: unknown };
export type Aspect = (typeof ASPECTS)[number];
export type Operator = (typeof OPERATORS)[number];
/** Plain text in the default language, or one text per language. */
export type Text = string | Record<string, string>;
export type Value = number | boolean | string;

export interface Variable {
  type: (typeof VARIABLE_TYPES)[number];
  initial: Value;
  min?: number;
  max?: number;
  values?: string[];
  carry?: (typeof CARRY)[number];
  x?: unknown;
}

export interface Condition {
  all?: Condition[];
  any?: Condition[];
  not?: Condition;
  visited?: string;
  picked?: string;
  var?: string;
  is?: Operator;
  value?: Value;
  other?: string;
  x?: unknown;
}

export interface Change {
  set?: string;
  to?: Value;
  add?: string;
  by?: number;
  once?: boolean;
  x?: unknown;
}

/** Where a pick, a time-out or an outcome leads. */
export interface Path {
  to?: string;
  do?: Change[];
  x?: unknown;
}

export interface SceneNode {
  kind: "scene";
  title?: Text;
  text?: Text;
  /** The music from here on, by name, or `silence`; left out, what plays goes on. */
  music?: string;
  do?: Change[];
  next?: string;
  choiceAt?: (typeof CHOICE_AT)[number];
  x?: unknown;
}

export interface ChoiceOption extends Path {
  id: string;
  label: Text;
  /** Where the middle of its button stands on the picture: shares of its width and height. */
  place?: [x: number, y: number];
  if?: Condition;
  otherwise?: (typeof OTHERWISE)[number];
  lockedText?: Text;
  notice?: Text;
}

export interface ChoiceNode {
  kind: "choice";
  title?: Text;
  prompt?: Text;
  timer?: number;
  default?: string;
  timeout?: Path;
  options: ChoiceOption[];
  x?: unknown;
}

export interface BranchCase {
  if: Condition;
  to?: string;
  x?: unknown;
}

export interface BranchNode {
  kind: "branch";
  title?: Text;
  cases: BranchCase[];
  else?: string;
  x?: unknown;
}

export interface Remark {
  by: Text;
  text: Text;
  if?: Condition;
  x?: unknown;
}

export interface EndingNode {
  kind: "ending";
  title: Text;
  summary?: Text;
  /** Who wrote the way to it, where it was somebody else than the author of the story. */
  author?: Text;
  /** Done on entering it, as at a scene: what the next episode is told of how this one ended. */
  do?: Change[];
  hidden?: boolean;
  /** No ending at all: the way breaks off here and the viewer goes back to the choice. */
  setback?: boolean;
  continues?: boolean;
  /** The episode that goes on from this ending, where it is not `episode.next`. */
  next?: string;
  /** What characters think of the viewer: the first three whose condition holds stand on the end card. */
  remarks?: Remark[];
  after?: string;
  x?: unknown;
}

export interface ExtensionNode {
  kind: `${string}.${string}`;
  version: number;
  title?: Text;
  config?: JsonObject;
  outcomes: Record<string, Path>;
  fallback: { outcome: string; text: Text; x?: unknown };
  x?: unknown;
}

export type StoryNode = SceneNode | ChoiceNode | BranchNode | EndingNode | ExtensionNode;

/** Somebody who speaks in the story, by the name that stands before their lines (lines.ts `namesIn`). */
export interface Person {
  name: Text;
  x?: unknown;
}

export interface Series {
  id: string;
  title: Text;
  x?: unknown;
}

export interface Episode {
  title: Text;
  aspect: Aspect;
  id?: string;
  number?: number;
  synopsis?: Text;
  /** What kind of work it is, in a word or two, as it stands over the title: "Interactive drama", "A lesson". */
  genre?: Text;
  /** The storyId of the next episode. */
  next?: string;
  x?: unknown;
}

export interface Languages {
  default: string;
  text?: string[];
  x?: unknown;
}

export interface Credits {
  author?: Text;
  /** A page of the author's. */
  url?: string;
  license?: string;
  /** Whether others may change the story, for example write an ending of their own, and pass on what comes of it. Left out: nobody has said. */
  remix?: boolean;
  ai?: (typeof AI_MARKS)[number];
  /** Whose sounds, music and pictures are in it, each with its licence and where it is found. */
  sources?: Source[];
  /** The program it was made with, where whoever made it lets that be said. */
  tool?: { name: Text; url?: string; x?: unknown };
  x?: unknown;
}

export interface Source {
  name: Text;
  by?: string;
  license?: string;
  url?: string;
  x?: unknown;
}

/** A story this one was made from. */
export interface Parent {
  storyId?: string;
  title: Text;
  author?: Text;
  /** Where that one can be played. */
  url?: string;
  /** "c6.d": the options of this story at which it leaves that one. */
  options?: string[];
  x?: unknown;
}

/** Somebody or something a writer has to know: see `Notes`. */
export interface CastMember {
  /** For a person the one in `people`. */
  name: Text;
  /** Left out: a person. */
  kind?: (typeof CAST_KINDS)[number];
  /** The viewer plays this one. */
  you?: boolean;
  /** Who it is and what they want. */
  about?: Text;
  /** What one sees of it, as somebody needs it who draws it. */
  look?: Text;
  /** A picture that shows just that. */
  picture?: string;
  /** How they sound, in words. */
  voice?: Text;
  /** By language: the voice that has spoken their lines, where a service made it. */
  voices?: Record<string, { service: string; id: string; name?: string; x?: unknown }>;
  x?: unknown;
}

/** What somebody needs who writes on in this story, and no viewer is told: in a package only where others may (`credits.remix`). */
export interface Notes {
  /** What is really behind the story. */
  truth?: Text;
  /** How every picture of it looks: light, lens, colour. */
  style?: Text;
  cast?: CastMember[];
  x?: unknown;
}

/** What a package and a Studio project have in common: the story itself. */
export interface StoryBody {
  /** Which story it is: made once, by chance, and it stays; a draft may not have it yet. */
  storyId?: string;
  series?: Series;
  episode: Episode;
  languages: Languages;
  /** Where it can be played. Nobody asks for it: a viewer may open it, or send it on. */
  url?: string;
  credits?: Credits;
  /** The whole line of stories it comes from, the first one first; the last is the one it was changed from. */
  parents?: Parent[];
  variables?: Record<string, Variable>;
  /** Who speaks: these and nobody else. Left out, a name is guessed from its form. */
  people?: Person[];
  start?: string;
  nodes: Record<string, StoryNode>;
  x?: unknown;
}

export interface PackageClip {
  file: string;
  seconds: number;
  /** By language. */
  captions?: Record<string, string>;
  /** The language that is spoken in it: who hears the story in another one is told the scene in pictures, where it has them. */
  spoken?: string;
  /** Its own music is in it: that of the story is not heard under it. */
  music?: boolean;
  /** How its captions look: all of them, and single ones in the language that is spoken, by their number from 1. */
  captionLook?: { all?: CaptionLook; own?: Record<string, CaptionLook>; x?: unknown };
  x?: unknown;
}

/** A picture, or the video of one: one file, or one per language, chosen as the language of a text is. */
export type PictureFile = string | Record<string, string>;

/** When something comes: with a line of the scene's text (from 1), or when this share of it (0 to 1) has been said or read. */
export interface Moment {
  from?: number;
  at?: number;
}

export interface PackagePicture extends Moment {
  file: PictureFile;
  /** It moves: a video that begins with just this picture, plays once without a sound and stands on its last frame. */
  video?: PictureFile;
  /** So many seconds of the video are to be seen: its line does not go on by itself before. */
  stays?: number;
  /** It comes over the one before and not with a cut. */
  dissolve?: boolean;
  /** What it shows, for people who cannot see it. */
  alt?: Text;
  x?: unknown;
}

export interface PackageMusic {
  file: string;
  /** Length of the loop: decoders add silence at the end of a file. */
  seconds: number;
  x?: unknown;
}

/** A sound that is heard once over the pictures of a scene, in every language the same. */
export interface PackageSound extends Moment {
  file: string;
  /** The place itself (rain, a hall, a room): over and over from its line to the end of the scene, and on into the next scene that has the same one. `seconds`: how long one round is. */
  loop?: boolean;
  seconds?: number;
  x?: unknown;
}

/** By scene and language: a sound file for each line of the text in that language, null where nobody speaks. */
export type PackageVoices = Record<string, Record<string, Array<string | null>>>;

export interface PackageFile {
  path: string;
  bytes: number;
  sha256: string;
  /** How long a sound or a video lasts. */
  seconds?: number;
  x?: unknown;
}

/** `manifest.json`. A draft may have no `storyId`, `clips` or `files`. */
export interface Manifest extends StoryBody {
  /** Where story.schema.json lies, for an editor of text. */
  $schema?: string;
  format: typeof FORMAT;
  formatVersion: typeof FORMAT_VERSION;
  notes?: Notes;
  /** How long the shortest and the longest path take, as the packer has measured them. */
  seconds?: [least: number, most: number];
  cover?: PictureFile;
  clips?: Record<string, PackageClip>;
  /** By scene. A scene with a clip shows the clip. */
  pictures?: Record<string, PackagePicture[]>;
  /** By the name scenes use. */
  music?: Record<string, PackageMusic>;
  /** By scene. */
  sounds?: Record<string, PackageSound[]>;
  voices?: PackageVoices;
  files?: PackageFile[];
}

export function isExtension(node: StoryNode): node is ExtensionNode {
  return node.kind.includes(".");
}

/** A place where the way breaks off: its node is of the kind "ending", but it counts as none. */
export function isSetback(node: StoryNode | undefined): boolean {
  return node?.kind === "ending" && node.setback === true;
}

const scripts = new Map<string, string>();
/** The script a language tag is written in, also where it does not say it: Hant for zh-TW. "" for what is no tag. */
function scriptOf(tag: string): string {
  if (!scripts.has(tag)) {
    let script = "";
    try {
      script = new Intl.Locale(tag).maximize().script ?? "";
    } catch {
      // no tag: it is like nothing
    }
    scripts.set(tag, script);
  }
  return scripts.get(tag)!;
}

/** The text for a viewer who reads `language`: the exact tag, else the same language in the same script, else the same language, else the default language. */
export function pickText(text: Text | undefined, defaultLanguage: string, language: string = defaultLanguage): string {
  if (text === undefined) return "";
  if (typeof text === "string") return text;
  return text[pickLanguage(text, defaultLanguage, language)] ?? "";
}

/** The language `pickText` takes; one text without a language is in the default one. */
export function pickLanguage(text: Text | undefined, defaultLanguage: string, language: string = defaultLanguage): string {
  if (typeof text !== "object") return defaultLanguage;
  const tags = Object.keys(text);
  const exact = tags.find((tag) => tag === language) ?? tags.find((tag) => tag.toLowerCase() === language.toLowerCase());
  if (exact !== undefined) return exact;
  const primary = (tag: string) => tag.toLowerCase().split("-")[0];
  // of two that are as near, the default, else the first by the alphabet: a file does not promise an order
  const same = tags
    .filter((tag) => primary(tag) === primary(language))
    .sort((a, b) => Number(a !== defaultLanguage) - Number(b !== defaultLanguage) || (a < b ? -1 : 1));
  return same.find((tag) => scriptOf(tag) === scriptOf(language)) ?? same[0] ?? defaultLanguage;
}
