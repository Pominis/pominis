/**
 * Public surface of the story core (pure TypeScript; imports nothing outside
 * this folder but speak.mjs). The Story page,
 * the player and the web player use only what is exported here.
 *
 * The format (usable without the Studio)
 *   format.ts      types, limits and names of the public format, `pickText`
 *   shape.ts       `checkShape`: sections 2 to 5 of the format
 *   walk.ts        `walkStory`: every state a viewer can be in; `packageGaps`
 *   same.ts        choices behind which nothing differs, out of that walk
 *   weight.ts      `weigh`: for how long a choice makes a difference, and where it comes back
 *   lines.ts       a scene's text line by line, as it is read over pictures
 *   rules.ts       conditions, changes, entering nodes: section 4 without the clock
 *   routes.ts      one stop at a time; routes, their length, counts
 *   playback.ts    the player's machine: section 4 with the clock (exported by its own path)
 * The Studio's project document
 *   types.ts       the document: a story plus `studio`
 *   upgrade.ts     documents of version 1
 *   project.ts     `openStory`, `validateStory`, `playProblems`
 *   ops.ts         `applyOp`, `undoOps`, `invertOp`
 *   layout.ts      positions on the canvas
 * Helpers: findings.ts, graph.ts (links), json.ts
 */
export * from "./types.ts";
export {
  FINDING_CODES,
  SHAPE_CODES,
  sortFindings,
  summarizeFindings,
  type Finding,
  type FindingCode,
  type FindingLevel,
  type Patch,
} from "./findings.ts";
export { LIMITS, MESSAGE, SILENCE, TIMEOUT, isSetback, pickLanguage } from "./format.ts";
export { captionOrder, inLanguage, type Cue } from "./captions.ts";
export { hasLoop, links, reachable, successors, type Link } from "./graph.ts";
export { checkShape, hasPictures, isAddress, isLanguageTag } from "./shape.ts";
export { packageGaps, walkStory } from "./walk.ts";
export { weigh, type Weight, type Weights } from "./weight.ts";
export {
  AFTER_VOICE_SECONDS,
  SEEN_SECONDS,
  asRead,
  isSeen,
  linesOf,
  namesIn,
  overPicture,
  pictureAt,
  readingSeconds,
  shownLine,
  unquoted,
  wordsUnder,
  type Line,
  type Names,
} from "./lines.ts";
export { apartNames, clipSound, isFilm, tongues, withClipSounds } from "./own.ts";
export { safeLook, type CaptionLook } from "./look.ts";
export { clipCaptions, clipHeard, clipsIn, cutCaptions, cutMark, cutOf, cutState, wordsOps, type SceneCut } from "./cut.ts";
export { hasTimer } from "./rules.ts";
export { earlierVoices, narrated, unvoiced, voicesIn } from "./voicing.ts";
export { isDoubtful, maybeSaidBy, nameOf as speakerOf, people, peopleWith, unknownSpeakers, whoSpeaks, withNames } from "./speakers.ts";
export {
  ROUTE_CAP,
  clipSeconds,
  enumerateRoutes,
  routeSteps,
  storyStats,
  type Route,
  type VoiceSeconds,
  type RouteSet,
  type RouteStep,
  type StoryStats,
} from "./routes.ts";
export {
  clipAspectMismatch,
  openStory,
  playProblems,
  validate,
  validateStory,
  voiceLines,
  waysKey,
  type OpenResult,
  type LostMedia,
  type ValidateOptions,
} from "./project.ts";
export {
  OP_ERROR_CODES,
  OP_NAMES,
  STORY_FIELDS,
  applyOp,
  applyOps,
  completeOp,
  invertOp,
  nextNodeId,
  parseOp,
  parseOps,
  undoOps,
  type InvertResult,
  type NewOption,
  type Op,
  type OpError,
  type OpErrorCode,
  type OpName,
  type OpResult,
  type ParseOpResult,
} from "./ops.ts";
export { LAYOUT_DEFAULTS, autoLayout, layers, resolveLayout, type LayoutOptions } from "./layout.ts";
export { cloneJson, deepEqual } from "./json.ts";
