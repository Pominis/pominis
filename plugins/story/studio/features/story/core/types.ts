/**
 * The project document of the Studio, as it is in memory: a story of the public
 * format (format.ts) plus one field, `studio`, for what only a Studio needs.
 * Taking `studio` away and adding clips and files gives the published package.
 * Its name and number here are seen by nobody outside: in a file it is a story
 * of the public format, with `studio` in its `x` (upgrade.ts, `forFile`).
 */
import type { Cue } from "./captions.ts";
import type { SceneCut } from "./cut.ts";
import type { Aspect, Moment, StoryBody, Text } from "./format.ts";
import type { CaptionLook } from "./look.ts";

export { ASPECTS, isExtension, pickText } from "./format.ts";
export type {
  Aspect,
  BranchNode,
  Change,
  ChoiceNode,
  ChoiceOption,
  Condition,
  EndingNode,
  Remark,
  Episode,
  ExtensionNode,
  JsonObject,
  Languages,
  Manifest,
  SceneNode,
  Series,
  StoryBody,
  StoryNode,
  Text,
  Value,
  Variable,
} from "./format.ts";

export const STORY_FORMAT = "pominis.story";
export const STORY_FORMAT_VERSION = 3;

/** The timers the Studio offers; the format allows 2 to 60 whole seconds. */
export const TIMER_SECONDS = [2, 3, 5, 10, 20] as const;
/** Option ids the Studio gives to new options. */
export const OPTION_IDS = ["a", "b", "c", "d", "e", "f"] as const;
export const SOURCE_TYPES = ["timeline", "video"] as const;
/**
 * How a timeline scene's text reaches the viewer: "player" (the
 * default when `captions` is absent) shows it as captions and renders the
 * picture without it; "burned" draws it into the picture, as the timeline shows
 * it (title-style text).
 */
export const CAPTION_MODES = ["player", "burned"] as const;
/** The language of a new story's texts. */
export const DEFAULT_LANGUAGE = "zh-CN";
/** Subtitle files one scene can carry (one per language), and the longest file name kept with one. */
export const SUBTITLES_MAX = 8;
export const SUBTITLE_NAME_MAX = 255;

export type SourceType = (typeof SOURCE_TYPES)[number];
export type CaptionMode = (typeof CAPTION_MODES)[number];

export interface SceneSource {
  type: SourceType;
  item: string;
  /** Clips that follow it in the same scene, each whole: how they are cut stands on the time line, and a viewer sees them as they were drawn there (`cut`). */
  more?: string[];
  /** Of a clip that came with a film: what is said in it, in every language it has captions in, and how they look. */
  said?: Record<string, Cue[]>;
  look?: CaptionLook;
  /** The language that is spoken in it. */
  language?: string;
  /** Its music is in the video. */
  music?: boolean;
}

/**
 * A subtitle file of a video scene. `file` names the parsed cues,
 * which the story service keeps beside the story
 * (`pominis-story/subtitles/<file>.json`): it is made from the cues themselves,
 * so it never changes meaning, and undo, history and restore need nothing more
 * than this reference. `name` is what the creator's file was called.
 */
export interface SubtitleFile {
  file: string;
  name?: string;
}

/** A part of a picture in shares of its sides; it is as high as it is wide, so it keeps the picture's shape. */
export type PictureArea = [left: number, top: number, width: number];

/** A picture of the canvas that stands behind lines of a scene; the first one from line 1 on. A video item is a picture that moves. */
export interface PictureRef extends Moment {
  item: string;
  /** The video item that was made from this picture: it moves as soon as that has a video, and stands until then. Only for `item`, not for `items`. */
  video?: string;
  /** Another item for viewers who read another language (a letter, a phone): by language. */
  items?: Record<string, string>;
  dissolve?: boolean;
  alt?: Text;
  /** Only this part of it is shown; a package carries the part as a file of its own. */
  area?: PictureArea;
}

/** A sound item of the canvas that is heard once over the pictures of a scene; `loop`: the place itself, which goes on under all of it. */
export interface SoundRef extends Moment {
  item: string;
  loop?: boolean;
}

/** The cover of the episode: a picture of the canvas, or the picture a scene begins with (of a clip, the one at 1 s). */
export type CoverRef = { item: string; items?: Record<string, string> } | { node: string };

/** Where the clip and the pictures of a node come from. */
export interface ClipBinding {
  source?: SceneSource;
  /** The video it had before it was told in pictures again: nobody sees it, it waits to be shown again. */
  aside?: SceneSource;
  /** Absent means "player". Matters only for a timeline whose text gives captions. */
  captions?: CaptionMode;
  /** Subtitle files by language tag. They count only while the source is a video. */
  subtitles?: Record<string, SubtitleFile>;
  /** Shown while there is no `source`. */
  pictures?: PictureRef[];
  /** Heard over the pictures, in every language the same. */
  sounds?: SoundRef[];
  /**
   * The sound items that say the lines of a scene told in pictures: by language, then by the line itself. So a voice
   * stays with its words when lines come and go, and one whose words were changed says so.
   */
  voices?: Record<string, Record<string, string>>;
  /** The scene as it was edited in Cut and drawn (cut.ts): shown in place of the pictures while they are the ones it was cut from. */
  cut?: SceneCut;
}

export interface Point {
  x: number;
  y: number;
}

export interface Studio {
  /** By node id. */
  clips: Record<string, ClipBinding>;
  layout: Record<string, Point>;
  /** The sound item of the canvas behind each name that scenes use for their `music`. */
  music?: Record<string, { item: string }>;
  /** Belongs to the episode, whatever it is published to; absent: what the start shows. */
  cover?: CoverRef;
  /** Sound and video items that stay as quiet as they are when the episode is packed (a whisper, wheels far away). */
  quiet?: string[];
  /** Route key -> ISO time the route was played to its ending. */
  playtest: { routes: Record<string, string> };
}

export interface Story extends StoryBody {
  format: typeof STORY_FORMAT;
  formatVersion: typeof STORY_FORMAT_VERSION;
  studio: Studio;
}

/** What is known about a node's clip. */
export interface Clip {
  seconds: number;
  stale?: boolean;
  url?: string;
  width?: number;
  height?: number;
  /** A scene that was cut: the language that is spoken in it. Who reads another one gets the pictures, when those speak it. */
  language?: string;
  /** The music is in it. */
  music?: boolean;
}

/**
 * Clip of each node by id. `null` means clip information is unknown (no
 * resolver yet); a missing entry means the node has no clip.
 */
export type ClipMap = Record<string, Clip>;

export type ValidationMode = "edit" | "publish";

/** A new, empty story. */
export function emptyStory(
  series: { id: string; title: string },
  episode: { id: string; title: string; number: number; aspect: Aspect },
): Story {
  return {
    format: STORY_FORMAT,
    formatVersion: STORY_FORMAT_VERSION,
    series,
    episode,
    languages: { default: DEFAULT_LANGUAGE },
    nodes: {},
    studio: { clips: {}, layout: {}, playtest: { routes: {} } },
  };
}
