/**
 * The player's machine: the rules of the format (rules.ts) with a clock
 * (section 4, "Clock").
 *
 * Pure and deterministic: no DOM, no timers. Time enters only through events:
 * `mediaTime` from the playing clip, `tick` for everything else (cards, held
 * choices, the rest of a scene whose picture ended early). `stepPlayback`
 * returns the next state and the effects the host must carry out. The UI reads
 * everything it shows from the state; all texts in it are ready to show.
 *
 * - The length of a scene is the clip's `seconds`, never what a decoder says. A
 *   scene without a clip stays until the viewer continues: with pictures its
 *   text comes line by line over them, else it is a card with the whole text.
 * - A choice opens over the end of a scene with a clip, `timer` seconds before
 *   it is over, else when the scene is over, and stays for its whole timer.
 * - What comes after a scene is settled when the scene starts (nothing can
 *   change while it plays), so it can be loaded ahead. It happens when the next
 *   choice opens over the scene, otherwise when the scene ends.
 * - The host should have checked the story; `problems` are its reasons not to
 *   play. Missing links are allowed (a draft in the Studio): playing stops there.
 *
 * The play-test uses more than a viewer can do: start points, a route that is
 * played by itself, and going on after an edit (`resumePlayback`).
 */
import {
  LIMITS,
  MESSAGE,
  PICK_GUARD_SECONDS,
  SILENCE,
  TIMEOUT,
  isExtension,
  isSetback,
  pickLanguage,
  pickText,
  type ChoiceNode,
  type EndingNode,
  type ExtensionNode,
  type Moment,
  type SceneNode,
  type StoryBody,
  type StoryNode,
  type Text,
  type Value,
} from "./format.ts";
import type { Finding, FindingCode } from "./findings.ts";
import { isFiniteNumber, own } from "./json.ts";
import { AFTER_VOICE_SECONDS, cardSeconds, isSeen, linesOf, namesIn, pictureAt, readingSeconds, type Line } from "./lines.ts";
import { explore, goOn, likelyWays, look, opensAt, routePicks, routeSteps, secondsAhead, waysOn, type Ahead } from "./routes.ts";
import { copyState, firstState, hasTimer, judge, pathOf, take, type ShownOption, type State, type Stop } from "./rules.ts";
import type { ClipMap } from "./types.ts";

/** Tolerance for comparing media times (floating point sums such as 59.96 - 10). */
export const PLAYBACK_EPSILON = 1e-6;
const EPS = PLAYBACK_EPSILON;
/** A route that plays by itself waits this long at a choice without a timer. */
const FORCED_WAIT_SECONDS = 3;
/** The words over a picture go this long before a clip follows. */
export const WORDS_GO_SECONDS = 0.4;
/** Stops passed on the way to a start point. */
const TRAVEL_LIMIT = 10_000;

// ---------------------------------------------------------------------------
// Public types

/** `scene`: a clip plays. `card`: a text waits for the viewer, whole or line by line over pictures. `choice`: options over a still picture or a card. */
export type PlaybackPhase = "idle" | "scene" | "card" | "choice" | "extension" | "ended" | "error";

/** A picture of a scene as the host has it. */
export interface ScenePicture extends Moment {
  url: string;
  /** It moves: a video that begins with this picture. */
  video?: string;
  dissolve?: boolean;
  alt?: Text;
  /** So many seconds of its video are to be seen before its line goes on by itself. */
  stays?: number;
}

/** A sound of a scene as the host has it: heard once; or, with `loop`, the place itself, which goes on (`placeSound`). */
export interface SceneSound extends Moment {
  url: string;
  loop?: boolean;
  seconds?: number;
}

/** What goes on under this line of a scene: the last of its looped sounds that has begun. It decides nothing, so the player asks for it. */
export function placeSound(sounds: PlaybackOptions["sounds"], node: string, line: number): SceneSound | null {
  return (
    (own(sounds ?? {}, node) ?? []).findLast((sound) => sound.loop === true && Boolean(sound.seconds) && (sound.from ?? 1) <= line + 1) ??
    null
  );
}

/**
 * From the beginning, at a node (`at` seconds into a scene, or lines where it is told in pictures), or `secondsBefore`
 * the options of a choice appear (at the last line where the scene before it is told in pictures).
 * `picks`: what was taken at the choices shown on the way there, from the beginning. The place is then reached
 * in just the state of that time; without them, or when they no longer lead there, a way is found. `played`: seconds
 * watched on another day, for the `end` event.
 */
export type PlaybackStart =
  | "beginning"
  | (({ node: string; at?: number } | { choice: string; secondsBefore: number }) & { picks?: readonly string[]; played?: number });

export interface PlaybackOptions {
  start?: PlaybackStart;
  /** Route key to play automatically: its options are taken when a timer runs out. */
  forcedRoute?: string | null;
  /** The viewer's language; texts without it come in the story's default language. */
  language?: string;
  /** Values from the episode before (`carry`). */
  handed?: Record<string, unknown>;
  /** By scene; a scene with a clip shows the clip. */
  pictures?: Readonly<Record<string, readonly ScenePicture[]>>;
  /** By scene; heard only where the scene is told in pictures. */
  sounds?: Readonly<Record<string, readonly SceneSound[]>>;
  /** By scene and language: the address of each line's voice, null where nobody speaks. */
  voices?: Readonly<Record<string, Readonly<Record<string, readonly (string | null)[]>>>>;
  /** Lines and cards without a voice go on by themselves, after the time it takes to read them (event `auto` changes it). */
  auto?: boolean;
  /** Extension kinds the host can run itself, with their version; every other one shows its fallback. */
  extensions?: Readonly<Record<string, number>>;
  problems?: readonly Finding[];
}

/** Who decided: the viewer, the timer, nobody (a skipped choice), the forced route, or a start point that passed it. */
export type PickSource = "viewer" | "time" | "only" | "forced" | "seek";

export interface PlaybackOption {
  id: string;
  label: string;
  /** 1-based position on screen: the key that picks it. */
  number: number;
  /** Shown but not to be taken; `label` stays, `lockedText` says why. */
  locked: boolean;
  lockedText: string;
  /** Where the middle of its button stands on the picture (shares of width and height); absent: below, with the others. */
  place?: readonly [number, number];
}

export interface OpenChoice {
  id: string;
  title: string;
  prompt: string;
  options: PlaybackOption[];
  /** False: it waits for the viewer. */
  timed: boolean;
  /** What is taken when the timer runs out: an option, "timeout", or null when nothing is. */
  timeoutId: string | null;
  /** True when `timeoutId` comes from the forced route. */
  forced: boolean;
  secondsLeft: number;
  totalSeconds: number;
  /** overlay: the scene keeps playing under it; hold: the picture stands still. */
  mode: "overlay" | "hold";
}

/**
 * What stands behind a line. With `video` it moves: the video plays once from its beginning when the picture comes, without a
 * sound, and stands on its last frame. It decides nothing, so the machine only says when: `turn` is a new number each time.
 */
export interface ShownPicture {
  url: string;
  alt: string;
  dissolve: boolean;
  video?: string;
  turn?: number;
}

/** What the picture shows. */
export interface PlaybackScreen {
  node: string;
  kind: "clip" | "card" | "pictures";
  url?: string;
  /** Clip length; 0 for a card. */
  seconds: number;
  /** Token of the effect that put it on screen; media events carry it back. */
  token: number;
  /** True when the picture stands still at its end. */
  held: boolean;
  /** Card: what it says. */
  title: string;
  text: string;
  /** Pictures: the text in lines, the one that is read now (0-based), and the picture behind it. */
  lines: readonly Line[];
  line: number;
  picture: ShownPicture | null;
  /** The address of the line's voice. */
  voice: string | null;
}

export interface LogEntry {
  node: string;
  kind: "scene" | "choice" | "branch" | "extension" | "ending";
  /** False for the scene that plays and the choice that is open. */
  done: boolean;
  /** Choice: what was taken. Extension: its outcome. */
  option?: string;
  by?: PickSource;
  /** Branch: the case taken, null for `else`. */
  case?: number | null;
  /** Seconds this step adds to the run. */
  seconds: number;
  /** Never shown in this run (passed by a start point). */
  skipped: boolean;
  /** Entered after its beginning. */
  partial: boolean;
  /** Scene: the state just before it was entered. */
  before?: State;
}

export interface PlaybackEnding {
  id: string;
  title: string;
  summary: string;
  /** Who wrote the way to it, where it was somebody else than the author of the story; else empty. */
  author: string;
  hidden: boolean;
  /** No ending: the way breaks off, and the viewer goes back to the choice. */
  setback: boolean;
  /** The episode is over but the story is not. */
  continues: boolean;
  /** The storyId of the episode it goes on in; null when there is none, or nobody said which. */
  next: string | null;
  /** What characters think of the viewer, by what was done: at most three. */
  remarks: readonly { by: string; text: string }[];
  /** What comes after it, for a viewer who wants it: nothing of it has happened until it is `open`. */
  after: After | null;
  /** The messages (`std.message`) of the after part so far; without a reply only the last one can be. */
  talk: readonly Talk[];
}

/** The extension node of the after part that waits for the viewer. */
export interface After {
  node: string;
  /** What to call it before it is opened: the character of a message, else the node's title. */
  name: string;
  /** Shown by a host without this kind, until the viewer continues. */
  text: string;
  /** The host runs it. */
  own: boolean;
  open: boolean;
}

/** A message a character wrote, and what became of it. */
export interface Talk {
  node: string;
  character: string;
  message: string;
  replies: readonly { id: string; label: string }[];
  /** The id of the reply that was picked. */
  picked: string | null;
  /** What the character says to it; "" when nothing. */
  answer: string;
}

/** Extension kinds every host of the machine can run, because the machine knows their words. */
export const PLAYED_EXTENSIONS: Readonly<Record<string, number>> = { [MESSAGE]: 1 };

/** What the page around the player hears (section 6 of the format). */
export type StoryEvent =
  | { name: "node"; id: string }
  | { name: "choice"; id: string }
  | { name: "pick"; choice: string; option: string; by: "viewer" | "time" | "only"; ms: number }
  | { name: "outcome"; node: string; outcome: string; fallback: boolean; variables: Record<string, Value> }
  | { name: "end"; ending: string; setback?: true; picks: Record<string, string>; variables: Record<string, Value>; ms: number }
  | { name: "error"; code: string };

export type PlaybackEffect =
  /** Show the node's clip from `from` seconds and play it; `loop`: again and again (a choice's own clip). */
  | { type: "play"; node: string; url?: string; from: number; token: number; loop: boolean }
  /** Show the node's clip paused at `at`. */
  | { type: "still"; node: string; url?: string; at: number; token: number }
  | { type: "card"; node: string; token: number }
  /** Nothing to show (a choice reached with no scene before it). */
  | { type: "clear" }
  /** Pause media and keep the picture. */
  | { type: "stop" }
  /** Show a pick's `notice` for a moment. */
  | { type: "notice"; text: string }
  /** Play a sound once, to its end. */
  | { type: "sound"; url: string }
  | { type: "emit"; event: StoryEvent };

export type PlaybackEvent =
  | { type: "mediaTime"; seconds: number; token?: number }
  | { type: "mediaEnded"; token?: number }
  /** `heard`: the share of the line's voice that has been said. */
  | { type: "tick"; dt: number; heard?: number }
  | { type: "pick"; optionId: string }
  /** The viewer continues: the next line, on from a card, or closes what the after part shows. */
  | { type: "next" }
  /** One line back in a scene told in pictures. */
  | { type: "previous" }
  /** On to the next choice, or to the first scene that is not one of `seen`; ignored in a scene that is none of them. */
  /** The voice of the line on screen has ended, or cannot be heard (then the line is one without a voice). */
  | { type: "voice"; line: number; ended: boolean; token?: number }
  /** The viewer lets the story go on by itself, or no longer. */
  | { type: "auto"; on: boolean }
  /** The viewer opens what comes after the ending. */
  | { type: "open" }
  /** A host that runs an extension reports how it ended. */
  | { type: "outcome"; outcome: string }
  /** Move inside the scene, up to the point where its choice opens; an open choice cannot be moved. */
  | { type: "seek"; at: number }
  /** Start again from the configured start (also the first start from `idle`). */
  | { type: "restart" }
  /** Back to something of this run (its state is restored), else on or from the start to it. */
  | { type: "goto"; start: PlaybackStart };

export interface PlaybackState {
  readonly phase: PlaybackPhase;
  /** The node the playhead is on. */
  readonly node: string | null;
  /** Seconds into the current scene, or since a card appeared. */
  readonly position: number;
  readonly screen: PlaybackScreen | null;
  readonly choice: OpenChoice | null;
  readonly ending: PlaybackEnding | null;
  readonly error: { code: FindingCode; node: string | null; findings: readonly Finding[] } | null;
  /** Nodes whose clips should be loaded now, most likely first (never the one on screen). */
  readonly preload: readonly string[];
  /** What the viewer (or the timer) took at each choice shown, joined by "-"; "_" at an ending reached without one. */
  readonly routeKey: string;
  readonly log: readonly LogEntry[];
  /** following: the run is still on the forced route; left: it went elsewhere; invalid: there is no such route. */
  readonly forced: { key: string; status: "following" | "left" | "invalid" } | null;
  /** Seconds of this run (passed steps at their length). */
  readonly elapsed: number;
  /** `elapsed` and what is left if every timer runs out; null when that is not known. */
  readonly total: number | null;
  /** The name of the music that is on; null: silence. */
  readonly music: string | null;
  /** Lines and cards go on by themselves. */
  readonly auto: boolean;
  /** Seconds until the line or the card on screen goes on by itself; null: it waits for the viewer, or for the end of its voice. */
  readonly goesOnIn: number | null;
  /** The last words are about to go and a clip follows: they, and what darkens the picture under them, go before the cut. */
  readonly fading: boolean;
  /** Seconds really played: what was skipped does not count. */
  readonly played: number;
  /** The variables now, for the play-test. */
  readonly values: Readonly<Record<string, Value>>;
  /** Bookkeeping of the machine; not part of the UI contract. */
  readonly internal: Machine;
}

export interface PlaybackResult {
  state: PlaybackState;
  effects: PlaybackEffect[];
}

// ---------------------------------------------------------------------------
// The machine

interface Machine {
  readonly story: StoryBody;
  readonly clips: ClipMap;
  readonly options: PlaybackOptions;
  /** Picks of the forced route, in order; null when there is none. */
  readonly forcedPicks: readonly string[] | null;
  readonly rules: State;
  readonly log: readonly LogEntry[];
  readonly ahead: Ahead | null;
  readonly length: number;
  /** The clip has ended before the scene's length. */
  readonly mediaOver: boolean;
  readonly open: { id: string; options: ShownOption[]; used: number; openAt: number } | null;
  readonly token: number;
  /** Seconds really played: what was skipped or sought does not count. */
  readonly played: number;
  readonly auto: boolean;
  readonly goesOnIn: number | null;
  /** How long the line on screen has stood, and how much of it is over (0 to 1), for what comes inside it. */
  readonly lineSeconds: number;
  readonly lineShare: number;
  /** Which of the scene's pictures is on screen, and how many moving ones have come so far. */
  readonly place: number;
  readonly turns: number;
}

type Draft = {
  -readonly [K in Exclude<keyof Machine, "log">]: Machine[K];
} & {
  log: LogEntry[];
  phase: PlaybackPhase;
  node: string | null;
  position: number;
  screen: PlaybackScreen | null;
  ending: PlaybackEnding | null;
  error: PlaybackState["error"];
  effects: PlaybackEffect[];
  /** Something else than time changed. */
  structural: boolean;
};

function emit(d: Draft, event: StoryEvent): void {
  d.effects.push({ type: "emit", event });
}

function say(d: Draft, text: Text | undefined): string {
  return pickText(text, d.story.languages.default, d.options.language);
}

function clipOf(d: Pick<Machine, "clips">, id: string): { seconds: number; url?: string } | null {
  const clip = own(d.clips, id);
  return clip && isFiniteNumber(clip.seconds) && clip.seconds > 0
    ? { seconds: clip.seconds, ...(clip.url ? { url: clip.url } : {}) }
    : null;
}

function handedOut(d: Draft): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const [id, variable] of Object.entries(d.story.variables ?? {})) {
    if (variable.carry === "out" || variable.carry === "both") out[id] = d.rules.values[id];
  }
  return out;
}

function picturesOf(d: Pick<Machine, "options">, id: string): readonly ScenePicture[] | null {
  const pictures = own(d.options.pictures ?? {}, id);
  return pictures?.length ? pictures : null;
}

function lastIndex(log: readonly LogEntry[], passes: (entry: LogEntry) => boolean): number {
  let index = log.length - 1;
  while (index >= 0 && !passes(log[index])) index -= 1;
  return index;
}

function lastEntry(d: Pick<Machine, "log">, passes: (entry: LogEntry) => boolean): LogEntry | undefined {
  return d.log[lastIndex(d.log, passes)];
}

/** What is happening now, unless it is over. */
function current(d: Draft): LogEntry | undefined {
  return lastEntry(d, (entry) => !entry.done && entry.node === d.node);
}

/** Changes a log entry; entries of earlier states stay as they were. */
function amend(d: Draft, entry: LogEntry | undefined, fields: Partial<LogEntry>): void {
  const index = entry ? d.log.lastIndexOf(entry) : -1;
  if (index >= 0) d.log = d.log.map((item, at) => (at === index ? { ...item, ...fields } : item));
}

function record(d: Draft, entry: Partial<LogEntry> & Pick<LogEntry, "node" | "kind">): void {
  d.log = [...d.log, { done: true, seconds: 0, skipped: false, partial: false, ...entry }];
  d.structural = true;
}

/** The nodes passed without time on the way to a stop: branches and skipped choices. */
function pass(d: Draft, stop: Stop, skipped = false): void {
  // The last step is the stop itself, which its caller enters.
  for (const step of stop.node === null ? stop.steps : stop.steps.slice(0, -1)) {
    if (step.kind === "node") {
      if (!skipped) emit(d, { name: "node", id: step.node });
    } else if (step.kind === "case") record(d, { node: step.node, kind: "branch", case: step.case, skipped });
    else {
      record(d, { node: step.node, kind: "choice", option: step.option, by: "only", skipped });
      if (!skipped) emit(d, { name: "pick", choice: step.node, option: step.option, by: "only", ms: 0 });
    }
  }
}

function fail(d: Draft, code: FindingCode, node: string | null): void {
  d.phase = "error";
  d.error = { code, node, findings: [] };
  d.open = null;
  d.structural = true;
  d.effects.push({ type: "stop" });
  emit(d, { name: "error", code });
}

/** Makes what was settled happen: `ahead.stop` becomes the current node. */
function arrive(d: Draft, ahead: Ahead, at = 0, picture: "cut" | "last" = "cut"): void {
  const { stop } = ahead;
  d.rules = ahead.state;
  d.ahead = null;
  d.structural = true;
  if (stop.problem?.code === "no_link") return fail(d, "shape_link_missing", stop.steps.at(-1)?.node ?? d.node); // where the way ends
  if (stop.problem) return fail(d, stop.problem.code, stop.problem.node);
  const id = stop.node!;
  const node = d.story.nodes[id];
  d.node = id;
  d.position = 0;
  d.open = null;
  emit(d, { name: "node", id });
  if (node.kind === "scene") return startScene(d, id, node, at, ahead.before!);
  if (picture === "last") showLastScene(d);
  if (node.kind === "choice") return openChoice(d, id, stop.options, null);
  if (node.kind === "ending") return end(d, id, node, ahead.before);
  startExtension(d, id, node as ExtensionNode);
}

function show(d: Draft, id: string, node: StoryNode, clip: { seconds: number; url?: string } | null, from: number, loop = false): void {
  d.token += 1;
  const text = say(d, isExtension(node) ? node.fallback.text : node.kind === "scene" ? node.text : undefined);
  const pictures = !clip && node.kind === "scene" ? picturesOf(d, id) : null;
  d.screen = {
    node: id,
    kind: clip ? "clip" : pictures ? "pictures" : "card",
    ...(clip?.url ? { url: clip.url } : {}),
    seconds: clip?.seconds ?? 0,
    token: d.token,
    held: false,
    title: isExtension(node) ? "" : say(d, node.title),
    text,
    lines: pictures ? linesOf(text, namesIn(d.story)) : [],
    line: 0,
    picture: null,
    voice: null,
  };
  if (pictures) turnTo(d, pictures, from);
  else d.goesOnIn = untilRead(d);
  if (clip) d.effects.push({ type: "play", node: id, ...(clip.url ? { url: clip.url } : {}), from, token: d.token, loop });
  else d.effects.push({ type: "card", node: id, token: d.token });
}

/** Shows a line of a scene told in pictures, with the picture that belongs to it. A line back begins that line again, and the picture that comes with it. */
function turnTo(d: Draft, pictures: readonly ScenePicture[], line: number): void {
  const screen = d.screen!;
  const at = Math.max(0, Math.min(Math.floor(line), screen.lines.length - 1));
  const again = at < screen.line && (pictures[pictureAt(pictures, at)].from ?? 1) === at + 1;
  d.lineSeconds = 0;
  d.lineShare = 0;
  const { text } = d.story.nodes[screen.node] as SceneNode;
  const voices = own(own(d.options.voices ?? {}, screen.node) ?? {}, pickLanguage(text, d.story.languages.default, d.options.language));
  d.screen = { ...screen, line: at, picture: behind(d, pictures, at, 0, again), voice: voices?.[at] ?? null };
  d.goesOnIn = d.screen.voice === null ? untilRead(d) : null;
  soundsBetween(d, -1, 0);
}

/** The picture that stands behind a line when this share of it is over; the one on screen stays unless it is to come `again`. */
function behind(d: Draft, pictures: readonly ScenePicture[], line: number, share: number, again = false): PlaybackScreen["picture"] {
  const place = pictureAt(pictures, line, share + EPS);
  const { picture } = d.screen!;
  if (picture && place === d.place && !again) return picture;
  const { url, video, alt, dissolve = false } = pictures[place];
  d.place = place;
  if (video) d.turns += 1;
  return { url, alt: say(d, alt), dissolve, ...(video && { video, turn: d.turns }) };
}

/** The sounds of the line on screen that come after the share `before` and up to `now`. */
function soundsBetween(d: Draft, before: number, now: number): void {
  const { node, line } = d.screen!;
  for (const { url, from = 1, at = 0, loop } of own(d.options.sounds ?? {}, node) ?? []) {
    if (!loop && from === line + 1 && at > before + EPS && at <= now + EPS) d.effects.push({ type: "sound", url });
  }
}

/**
 * Time goes by on a line, and what waits for its moment may come. How much of the line is over says its voice
 * (`heard`), or the time it takes to read it, whether it goes on by itself or not.
 */
function onLine(d: Draft, dt: number, heard?: number): void {
  const { screen } = d;
  const pictures = screen?.kind === "pictures" ? picturesOf(d, screen.node) : null;
  if (!screen || !pictures) return;
  d.lineSeconds += dt;
  const line = screen.lines[screen.line];
  const share = screen.voice ? heard ?? 0 : d.lineSeconds / readingSeconds(line ? line.name + line.words : "");
  const before = d.lineShare;
  d.lineShare = Math.max(before, Math.min(1, share));
  if (d.lineShare === before) return;
  soundsBetween(d, before, d.lineShare);
  const picture = behind(d, pictures, screen.line, d.lineShare);
  if (picture !== screen.picture) d.screen = { ...screen, picture };
}

/** Seconds a text without a voice stays when the story goes on by itself. */
function untilRead(d: Draft): number | null {
  const { screen } = d;
  if (!screen || screen.kind === "clip") return null;
  const line = screen.lines[screen.line];
  if (!d.auto && !(screen.kind === "pictures" && line && isSeen(line.words))) return null; // what is only seen has nothing to read and waits for nobody
  return Math.max(
    filmLeft(d),
    screen.kind === "card" ? cardSeconds(`${screen.title}${screen.text}`) : readingSeconds(line ? `${line.name}${line.words}` : ""),
  );
}
/** Seconds until as much as is to be seen (`stays`) of a film that came with this line is over. `whole`: how long the line itself takes, of which `at` is a share. */
function filmLeft(d: Draft, whole?: number): number {
  const { screen } = d;
  const pictures = screen?.kind === "pictures" ? picturesOf(d, screen.node) : null;
  if (!screen || !pictures) return 0;
  const line = screen.lines[screen.line];
  const ends = pictures.flatMap(({ from = 1, at = 0, stays }) =>
    stays && from === screen.line + 1 ? [stays + at * (whole ?? readingSeconds(line ? line.name + line.words : ""))] : [],
  );
  return ends.length ? Math.max(0, Math.max(...ends) - d.lineSeconds) : 0;
}

function startScene(d: Draft, id: string, node: StoryNode & { kind: "scene" }, at: number, before: State): void {
  const clip = clipOf(d, id);
  d.ahead = look(d.story, d.rules, node.next);
  d.phase = clip ? "scene" : "card";
  d.length = clip?.seconds ?? 0;
  d.mediaOver = false;
  d.position = clip ? Math.max(0, Math.min(at, d.length)) : 0;
  record(d, { node: id, kind: "scene", done: false, seconds: d.position, partial: d.position > EPS, before });
  show(d, id, node, clip, clip ? d.position : at);
  if (clip) sceneTime(d, d.position);
}

/** The viewer goes on from a card, or by one line; `by` -1: a line back. */
function turn(d: Draft, by: 1 | -1): boolean {
  const { screen } = d;
  const pictures = screen?.kind === "pictures" ? picturesOf(d, screen.node) : null;
  if (screen && pictures && screen.lines[screen.line + by]) turnTo(d, pictures, screen.line + by);
  else if (by === 1) endScene(d);
  else return false;
  return true;
}

/** Whether the host has this kind in this exact version. */
function runs(d: Draft, node: ExtensionNode): boolean {
  return d.options.extensions?.[node.kind] === node.version;
}

function startExtension(d: Draft, id: string, node: ExtensionNode): void {
  record(d, { node: id, kind: "extension", done: false });
  if (runs(d, node)) {
    d.phase = "extension";
    return void d.effects.push({ type: "stop" });
  }
  const clip = clipOf(d, id);
  d.phase = clip ? "scene" : "card";
  d.length = clip?.seconds ?? 0;
  d.mediaOver = false;
  show(d, id, node, clip, 0);
}

/** Picture behind a choice or an ending that a start point leads to: the last scene, held at its end. */
function showLastScene(d: Draft): void {
  const last = lastEntry(d, (entry) => entry.kind === "scene");
  if (!last) {
    d.screen = null;
    return void d.effects.push({ type: "clear" });
  }
  const clip = clipOf(d, last.node);
  const before = [...d.effects];
  show(d, last.node, d.story.nodes[last.node], clip, clip ? 0 : Infinity);
  d.effects = [...before, ...d.effects.slice(before.length).filter(({ type }) => type !== "sound")]; // its last line is over: nothing rings once more
  const pictures = d.screen!.kind === "pictures" ? picturesOf(d, last.node) : null;
  d.screen = { ...d.screen!, held: true, ...(pictures ? { picture: behind(d, pictures, d.screen!.line, 1) } : {}) };
  if (clip)
    d.effects.splice(-1, 1, { type: "still", node: last.node, ...(clip.url ? { url: clip.url } : {}), at: clip.seconds, token: d.token });
}

/** `openAt`: the scene position where it opened over the end of a scene; null when the picture stands still. */
function openChoice(d: Draft, id: string, options: ShownOption[], openAt: number | null): void {
  d.open = { id, options, used: 0, openAt: openAt ?? 0 };
  d.structural = true;
  record(d, { node: id, kind: "choice", done: false });
  emit(d, { name: "choice", id });
  if (openAt === null) holdChoice(d);
}

/** The picture stands still under the open choice, or the choice's own clip plays again and again. */
function holdChoice(d: Draft): void {
  const { id } = d.open!;
  d.phase = "choice";
  d.node = id;
  d.structural = true;
  const loop = clipOf(d, id);
  if (loop) return show(d, id, d.story.nodes[id], loop, 0, true);
  if (d.screen) d.screen = { ...d.screen, held: true };
  d.effects.push({ type: "stop" });
}

/** The scene has played on to `seconds`. */
function play(d: Draft, seconds: number): void {
  d.played += Math.max(0, Math.min(seconds, d.length) - d.position);
  sceneTime(d, seconds);
}

/** The scene is at `seconds`. */
function sceneTime(d: Draft, seconds: number): void {
  d.position = Math.min(seconds, d.length);
  const id = d.node!;
  const stop = d.ahead?.stop;
  if (stop?.problem?.code === "no_option" && d.position >= opensAt(d.story, id, d.length, stop.problem.node) - EPS) return endScene(d);
  if (!d.open && stop?.node && d.story.nodes[stop.node].kind === "choice") {
    const openAt = opensAt(d.story, id, d.length, stop.node);
    if (openAt < d.length - EPS && d.position >= openAt - EPS) {
      d.rules = d.ahead!.state;
      pass(d, stop);
      emit(d, { name: "node", id: stop.node });
      openChoice(d, stop.node, stop.options, openAt);
    }
  }
  if (d.open) {
    d.open = { ...d.open, used: Math.max(0, d.position - d.open.openAt) };
    if (d.open.used >= waits(d) - EPS) return timeUp(d);
  }
  if (d.position >= d.length - EPS) endScene(d);
}

/** The current scene, card or fallback clip is over. */
function endScene(d: Draft): void {
  const id = d.node!;
  const entry = current(d);
  amend(d, entry, { done: true, seconds: d.position });
  d.structural = true;
  // Whoever goes on by a tap leaves pictures out, but what follows stands before the last one.
  const pictures = d.screen?.kind === "pictures" ? picturesOf(d, id) : null;
  if (pictures) d.screen = { ...d.screen!, picture: behind(d, pictures, d.screen!.line, 1) };
  if (entry?.kind === "extension") return outcome(d, id, (d.story.nodes[id] as ExtensionNode).fallback.outcome, true);
  if (d.open) return holdChoice(d); // it opened over the scene and goes on over the last picture
  const ahead = d.ahead!;
  pass(d, ahead.stop);
  arrive(d, ahead);
}

/** Seconds until something is taken without the viewer. */
function waits(d: Draft): number {
  const node = d.story.nodes[d.open!.id] as ChoiceNode;
  return hasTimer(node) ? node.timer! : forcedPick(d) === null ? Infinity : FORCED_WAIT_SECONDS;
}

/** What the forced route takes at the open choice, while the run is on it and it can be taken. */
function forcedPick(d: Draft): string | null {
  if (!d.forcedPicks || !d.open) return null;
  const taken = shownPicks(d.log);
  if (taken.some((pick, index) => pick !== d.forcedPicks![index])) return null;
  const pick = d.forcedPicks[taken.length];
  const node = d.story.nodes[d.open.id] as ChoiceNode;
  const possible = pick === TIMEOUT ? node.timeout !== undefined : d.open.options.some((item) => !item.locked && item.option.id === pick);
  return possible ? pick : null;
}

function atTimeUp(d: Draft): string | null {
  const node = d.story.nodes[d.open!.id] as ChoiceNode;
  return forcedPick(d) ?? (hasTimer(node) ? node.default ?? TIMEOUT : null);
}

function timeUp(d: Draft): void {
  const forced = forcedPick(d) !== null;
  resolve(d, atTimeUp(d)!, forced ? "forced" : "time");
}

/** An option or the time-out path is taken at the open choice. */
function resolve(d: Draft, option: string, by: "viewer" | "time" | "forced"): void {
  const { id, used } = d.open!;
  emit(d, { name: "pick", choice: id, option, by: by === "viewer" ? "viewer" : "time", ms: Math.round(used * 1000) });
  if (d.phase === "scene") amend(d, current(d), { done: true, seconds: d.position });
  amend(
    d,
    lastEntry(d, (entry) => entry.node === id),
    { done: true, option, by },
  );
  const node = d.story.nodes[id] as ChoiceNode;
  const notice = say(d, node.options.find((item) => item.id === option)?.notice);
  if (notice) d.effects.push({ type: "notice", text: notice });
  leave(d, id, option);
}

function outcome(d: Draft, id: string, name: string, fallback: boolean): void {
  amend(
    d,
    lastEntry(d, (entry) => entry.node === id),
    { done: true, option: name },
  );
  const rules = copyState(d.rules);
  take(d.story, rules, id, name);
  emit(d, { name: "outcome", node: id, outcome: name, fallback, variables: handedOut({ ...d, rules }) });
  leave(d, id, name);
}

/** Records what was taken, applies its changes and goes where it leads. */
function leave(d: Draft, id: string, name: string): void {
  const rules = copyState(d.rules);
  const to = take(d.story, rules, id, name);
  d.open = null;
  if (d.ending) {
    d.ending = { ...d.ending, after: null };
    d.structural = true;
    return to === undefined ? undefined : offer(d, look(d.story, rules, to), true);
  }
  const ahead = look(d.story, rules, to);
  if (d.screen) d.screen = { ...d.screen, held: true };
  pass(d, ahead.stop);
  arrive(d, ahead);
}

/** Like any condition of a node they are judged before its own `do`: in the state `reached`. */
function remarksOf(d: Draft, { remarks = [] }: EndingNode, reached: State): PlaybackEnding["remarks"] {
  return remarks
    .filter((remark) => !remark.if || judge(remark.if, reached))
    .slice(0, LIMITS.remarksShown)
    .map(({ by, text }) => ({ by: say(d, by), text: say(d, text) }));
}

function end(d: Draft, id: string, node: EndingNode, reached: State = d.rules): void {
  record(d, { node: id, kind: "ending" });
  d.phase = "ended";
  d.ending = {
    id,
    title: say(d, node.title),
    summary: say(d, node.summary),
    author: say(d, node.author),
    hidden: node.hidden === true,
    setback: isSetback(node),
    continues: node.continues === true,
    next: (node.continues && (node.next ?? d.story.episode.next)) || null,
    remarks: remarksOf(d, node, reached),
    after: null,
    talk: [],
  };
  if (d.screen) d.screen = { ...d.screen, held: true };
  d.effects.push({ type: "stop" });
  emit(d, {
    name: "end",
    ending: id,
    ...(isSetback(node) ? { setback: true } : {}),
    picks: picksOf(d),
    variables: handedOut(d),
    ms: Math.round(d.played * 1000),
  });
  if (node.after !== undefined) offer(d, look(d.story, d.rules, node.after), false);
}

/**
 * What comes after an ending is there for a viewer who wants it: until they open it, no node is entered and nothing
 * changes. What follows it, in the same way, has been asked for already (`open`).
 */
function offer(d: Draft, ahead: Ahead, open: boolean): void {
  const id = ahead.stop.node;
  const node = id === null ? undefined : d.story.nodes[id];
  if (id === null || !node || !isExtension(node)) return;
  const text = say(d, node.fallback.text);
  const own = runs(d, node);
  if (!open && !text && !own) return; // nothing to read
  const name = own && node.kind === MESSAGE ? messageOf(d, id, node).character : say(d, node.title);
  d.ahead = ahead;
  d.ending = { ...d.ending!, after: { node: id, name, text, own, open: false } };
  if (open) enterAfter(d);
}

function enterAfter(d: Draft): void {
  const { stop, state } = d.ahead!;
  const id = stop.node!;
  const node = d.story.nodes[id] as ExtensionNode;
  pass(d, stop);
  d.rules = state;
  d.ahead = null;
  emit(d, { name: "node", id });
  record(d, { node: id, kind: "extension", done: false });
  const { after, talk } = d.ending!;
  d.ending = {
    ...d.ending!,
    after: { ...after!, open: true },
    talk: after!.own && node.kind === MESSAGE ? [...talk, messageOf(d, id, node)] : talk,
  };
  if (!after!.text && !after!.own) outcome(d, id, node.fallback.outcome, true); // nothing to read
}

/** What a character writes (`std.message`): the words of its `config`. */
function messageOf(d: Draft, node: string, { config = {} }: ExtensionNode): Talk {
  const words = (value: unknown) => say(d, value as Text | undefined);
  const replies = (config.replies ?? []) as Array<{ id: string; label: Text }>;
  return {
    node,
    character: words(config.character),
    message: words(config.message),
    replies: replies.map(({ id, label }) => ({ id, label: words(label) })),
    picked: null,
    answer: "",
  };
}

/** The viewer has replied: their words and the answer stay on the end card. */
function replied(d: Draft, id: string, name: string): void {
  const last = d.ending?.talk.at(-1);
  if (!last || last.node !== id || last.picked !== null) return;
  const { replies = [] } = (d.story.nodes[id] as ExtensionNode).config as { replies?: Array<{ id: string; answer?: Text }> };
  const answer = say(d, replies.find((reply) => reply.id === name)?.answer);
  d.ending = { ...d.ending!, talk: [...d.ending!.talk.slice(0, -1), { ...last, picked: name, answer }] };
}

function shownPicks(log: readonly LogEntry[]): string[] {
  return log.flatMap((entry) => (entry.kind === "choice" && entry.done && entry.by !== "only" ? [entry.option!] : []));
}

/** The option taken last at each choice. */
function picksOf(d: Pick<Machine, "log">): Record<string, string> {
  const picks: Record<string, string> = {};
  for (const entry of d.log) if (entry.kind === "choice" && entry.done) picks[entry.node] = entry.option!;
  return picks;
}

function elapsedOf(log: readonly LogEntry[]): number {
  return log.reduce((sum, entry) => sum + entry.seconds, 0);
}

// ---------------------------------------------------------------------------
// Start points

/** Leaves the current place: the run so far is `log`, and `rules` is the state behind it. */
function reset(d: Draft, log: LogEntry[], rules: State): void {
  d.log = log;
  d.rules = copyState(rules);
  d.ending = null;
  d.error = null;
  d.open = null;
  d.ahead = null;
  d.structural = true;
}

interface Target {
  /** The node to stop at. */
  node: string;
  at: number;
  /** For a choice: stop in the scene before it, this long before it opens. */
  secondsBefore: number | null;
}

function targetOf(start: Exclude<PlaybackStart, "beginning">): Target {
  if ("node" in start) return { node: start.node, at: isFiniteNumber(start.at) ? start.at : 0, secondsBefore: null };
  return { node: start.choice, at: 0, secondsBefore: Math.max(0, start.secondsBefore) };
}

function reached(story: StoryBody, ahead: Ahead, target: Target): boolean {
  const id = ahead.stop.node;
  if (id === target.node) return true;
  const node = id === null ? undefined : story.nodes[id];
  if (target.secondsBefore === null || node?.kind !== "scene") return false;
  return look(story, ahead.state, node.next).stop.node === target.node;
}

/** The picks that lead from `from` to the target with the fewest choices on the way; null when there is no way. */
function findPicks(story: StoryBody, from: Ahead, target: Target): string[] | null {
  for (const { ahead, picks } of explore(story, from)) if (reached(story, ahead, target)) return picks;
  return null;
}

/** Passes nodes with `picks` until the target is reached, and enters it. False when the picks do not lead there. */
function travel(d: Draft, from: Ahead, picks: readonly string[], target: Target): boolean {
  let ahead = from;
  let taken = 0;
  for (let guard = 0; guard < TRAVEL_LIMIT; guard += 1) {
    pass(d, ahead.stop, true);
    const id = ahead.stop.node;
    if (id === null) return false;
    const node = d.story.nodes[id];
    if (taken === picks.length && reached(d.story, ahead, target)) {
      let { at } = target;
      if (id !== target.node) {
        const next = look(d.story, ahead.state, node.kind === "scene" ? node.next : undefined);
        const clip = clipOf(d, id);
        at = clip ? opensAt(d.story, id, clip.seconds, next.stop.node) - target.secondsBefore! : Infinity; // its last line
      }
      arrive(d, ahead, at, "last");
      return true;
    }
    const pick = node.kind === "choice" ? picks[taken++] ?? null : waysOn(d.story, ahead.stop)[0];
    if (pick === undefined || (node.kind === "choice" && !waysOn(d.story, ahead.stop).includes(pick))) return false;
    const seconds = clipOf(d, id)?.seconds ?? 0;
    if (node.kind === "scene") record(d, { node: id, kind: "scene", seconds, skipped: true, before: ahead.before });
    else record(d, { node: id, kind: node.kind === "choice" ? "choice" : "extension", option: pick!, by: "seek", skipped: true });
    ahead = goOn(d.story, ahead, pick);
  }
  return false;
}

function begin(d: Draft, start: PlaybackStart): boolean {
  const first = firstState(d.story, d.options.handed);
  reset(d, [], first);
  d.played = 0;
  const from = look(d.story, first, d.story.start);
  if (start !== "beginning") {
    const target = targetOf(start);
    if (start.picks) {
      if (travel(d, from, start.picks, target)) return true;
      reset(d, [], first);
      d.effects = [];
    }
    // The forced route's own way there, when it passes the target.
    const onRoute = d.forcedPicks ? picksUntil(d.story, d.options.forcedRoute!, target.node) : null;
    const picks = onRoute ?? findPicks(d.story, from, target);
    if (picks && travel(d, from, picks, target)) return true;
    reset(d, [], first);
    d.effects = [];
    pass(d, from.stop);
    arrive(d, from);
    return false;
  }
  pass(d, from.stop);
  arrive(d, from);
  return true;
}

/** The picks a route makes before it comes to a node. */
function picksUntil(story: StoryBody, key: string, node: string): string[] | null {
  const steps = routeSteps(story, key) ?? [];
  const at = steps.findIndex((step) => step.node === node);
  if (at < 0) return null;
  return steps.slice(0, at).flatMap((step) => (story.nodes[step.node].kind === "choice" && !step.only ? [step.option!] : []));
}

function goto(d: Draft, start: PlaybackStart): boolean {
  if (start === "beginning") return begin(d, start);
  const target = targetOf(start);
  if (!own(d.story.nodes, target.node)) return false;
  if (start.picks) {
    const { played } = d;
    const arrived = begin(d, start);
    d.played = start.played ?? played; // the time this viewer has really watched goes on
    return arrived;
  }
  // Something this run has passed: the state recorded on entering its scene comes back.
  const last = lastIndex(d.log, (entry) => entry.node === target.node);
  const scene = last < 0 ? -1 : lastIndex(d.log.slice(0, last + 1), (entry) => entry.before !== undefined);
  if (last >= 0 && scene < 0) {
    // the story begins with it, or with choices alone: it is asked again where it stood, and the time played goes on
    const first = firstState(d.story, d.options.handed);
    const picks = shownPicks(d.log.slice(0, last));
    reset(d, [], first);
    if (travel(d, look(d.story, first, d.story.start), picks, target)) return true;
  }
  if (scene >= 0) {
    const entry = d.log[scene];
    const picks = d.log.slice(scene, last).flatMap((item) => (item.kind === "choice" && item.by !== "only" ? [item.option!] : []));
    reset(d, d.log.slice(0, scene), entry.before!);
    if (travel(d, look(d.story, d.rules, entry.node), picks, target)) return true;
  }
  // Something ahead: the run goes on to it without showing what lies between.
  const here = lastEntry(d, (entry) => !entry.done && entry.kind === "scene");
  if (d.ahead && here && !d.open) {
    const picks = findPicks(d.story, d.ahead, target);
    if (picks) {
      const { ahead } = d;
      amend(d, here, { done: true, partial: true, seconds: d.length });
      reset(d, d.log, d.rules);
      if (travel(d, ahead, picks, target)) return true;
    }
  }
  return begin(d, start);
}

/** Where a viewer is, in what is enough to come back on another day: the last scene and what was picked before it. */
export interface Place {
  node: string;
  picks: string[];
  /** Seconds played when this was noted. */
  played: number;
}

/** Where the viewer is, to continue later. Null before the first scene, at an ending, and while nothing would be lost by starting again. At a setback: the scene before the choice that led there. */
export function placeOf({ phase, ending, log: whole, played }: PlaybackState): Place | null {
  const log = ending?.setback ? whole.slice(0, Math.max(0, lastIndex(whole, isPick))) : whole;
  const at = lastIndex(log, (entry) => entry.kind === "scene" && !entry.done);
  const scene = at < 0 ? lastIndex(log, (entry) => entry.kind === "scene") : at;
  if (
    scene < 0 ||
    (phase === "ended" && !ending?.setback) ||
    !log.slice(0, scene).some((entry) => entry.kind === "scene" || entry.kind === "choice")
  )
    return null;
  return { node: log[scene].node, picks: shownPicks(log.slice(0, scene)), played };
}

/** The last choice the viewer was asked. */
export function lastChoice(log: readonly LogEntry[]): string | null {
  return log[lastIndex(log, isPick)]?.node ?? null;
}

function isPick(entry: LogEntry): boolean {
  return entry.kind === "choice" && entry.done && entry.by !== "only";
}

/** Whether these picks lead from the beginning to the node, so that a viewer can continue there in the state they had. */
export function leadsTo(story: StoryBody, node: string, picks: readonly string[], handed?: Record<string, unknown>): boolean {
  const d = draftOf(null, createPlayback(story, null, { handed }).internal);
  return own(story.nodes, node) !== undefined && travel(d, look(story, d.rules, story.start), picks, { node, at: 0, secondsBefore: null });
}

// ---------------------------------------------------------------------------
// The reducer

/** A state machine for this story, in `idle`, or in `error` if the host found problems. Send `restart` to start. */
export function createPlayback(story: StoryBody, clips?: ClipMap | null, options: PlaybackOptions = {}): PlaybackState {
  const forcedPicks = typeof options.forcedRoute === "string" ? routePicks(story, options.forcedRoute) : null;
  const machine: Machine = {
    story,
    clips: clips ?? {},
    options,
    forcedPicks,
    rules: firstState(story, options.handed),
    log: [],
    ahead: null,
    length: 0,
    mediaOver: false,
    open: null,
    token: 0,
    played: 0,
    auto: options.auto === true,
    goesOnIn: null,
    lineSeconds: 0,
    lineShare: 0,
    place: 0,
    turns: 0,
  };
  const d = draftOf(null, machine);
  if (options.problems?.length) {
    d.phase = "error";
    d.error = { code: options.problems[0].code, node: options.problems[0].node ?? null, findings: options.problems };
  }
  return finish(d, null);
}

function draftOf(state: PlaybackState | null, machine: Machine): Draft {
  return {
    ...machine,
    log: machine.log as LogEntry[],
    phase: state?.phase ?? "idle",
    node: state?.node ?? null,
    position: state?.position ?? 0,
    screen: state?.screen ?? null,
    ending: state?.ending ?? null,
    error: state?.error ?? null,
    effects: [],
    structural: state === null,
  };
}

/** Takes one event; returns the next state and the effects. */
export function stepPlayback(state: PlaybackState, event: PlaybackEvent): PlaybackResult {
  const same: PlaybackResult = { state, effects: [] };
  if (state.error?.findings.length) return same; // the host refused this story
  const d = draftOf(state, state.internal);
  const mine = (token: number | undefined) => d.phase === "scene" && (token === undefined || token === d.token);
  switch (event.type) {
    case "restart":
      begin(d, d.options.start ?? "beginning");
      break;
    case "goto":
      goto(d, event.start);
      break;
    case "seek": {
      if (!mine(undefined) || d.open || !isFiniteNumber(event.at)) return same;
      const at = Math.max(0, Math.min(event.at, d.ahead ? opensAt(d.story, d.node!, d.length, d.ahead.stop.node) : d.length));
      const node = d.story.nodes[d.node!];
      d.mediaOver = false;
      show(d, d.node!, node, clipOf(d, d.node!), at);
      sceneTime(d, at);
      break;
    }
    case "mediaTime":
      if (!mine(event.token) || d.mediaOver || !isFiniteNumber(event.seconds)) return same;
      play(d, Math.max(0, event.seconds));
      break;
    case "mediaEnded":
      if (!mine(event.token) || d.mediaOver) return same;
      d.mediaOver = true; // whatever is left of the scene passes on its last picture
      if (d.screen) d.screen = { ...d.screen, held: true };
      if (d.length - d.position <= EPS) sceneTime(d, d.length);
      break;
    case "tick":
      if (!isFiniteNumber(event.dt) || !(event.dt > 0) || !tick(d, event.dt, event.heard)) return same;
      break;
    case "pick": {
      const { open } = d;
      if (!open || open.used < PICK_GUARD_SECONDS - EPS) return same;
      if (!open.options.some((item) => !item.locked && item.option.id === event.optionId)) return same;
      resolve(d, event.optionId, "viewer");
      break;
    }
    case "next":
      if (d.phase === "card") turn(d, 1);
      else if (d.ending?.after?.open && !d.ending.after.own) {
        const { node } = d.ending.after;
        outcome(d, node, (d.story.nodes[node] as ExtensionNode).fallback.outcome, true);
      } else return same;
      break;
    case "previous":
      if (d.phase !== "card" || !turn(d, -1)) return same;
      break;
    case "open":
      if (!d.ending?.after || d.ending.after.open) return same;
      enterAfter(d);
      break;
    case "voice": {
      const { screen } = d;
      if (d.phase !== "card" || !screen?.voice || event.line !== screen.line || (event.token ?? screen.token) !== screen.token) return same;
      if (event.ended) onLine(d, 0, 1);
      else d.screen = { ...screen, voice: null };
      d.goesOnIn = event.ended ? Math.max(AFTER_VOICE_SECONDS, filmLeft(d, d.lineSeconds)) : untilRead(d);
      break;
    }
    case "auto":
      if (event.on === d.auto) return same;
      d.auto = event.on;
      // a line whose voice is heard goes on after it either way
      if (d.phase === "card" && !d.screen?.voice) d.goesOnIn = untilRead(d);
      break;
    case "outcome": {
      const id = d.phase === "extension" ? d.node : d.ending?.after?.open && d.ending.after.own ? d.ending.after.node : null;
      if (id === null || !pathOf(d.story.nodes[id] as ExtensionNode, event.outcome)) return same;
      replied(d, id, event.outcome);
      outcome(d, id, event.outcome, false);
      break;
    }
    default:
      return same;
  }
  return { state: finish(d, state), effects: d.effects };
}

/** Time that is not media time. A scene that starts inside `dt` waits for its own clip. */
function tick(d: Draft, dt: number, heard?: number): boolean {
  if (d.phase === "scene" && d.mediaOver) play(d, d.position + dt);
  else if (d.phase === "card" || d.phase === "extension") {
    d.position += dt;
    d.played += dt;
    amend(d, current(d), { seconds: d.position });
    if (d.phase === "card") onLine(d, dt, heard);
    if (d.phase === "card" && d.goesOnIn !== null) {
      d.goesOnIn = Math.max(0, d.goesOnIn - dt);
      if (d.goesOnIn <= EPS) turn(d, 1);
    }
  } else if (d.phase === "choice") {
    const left = waits(d) - d.open!.used;
    const used = Math.min(dt, left);
    d.played += used;
    d.open = { ...d.open!, used: d.open!.used + used };
    const entry = current(d);
    amend(d, entry, { seconds: entry!.seconds + used });
    if (d.open.used >= waits(d) - EPS) {
      timeUp(d);
      if (dt - used > EPS) tick(d, dt - used);
    }
  } else return false;
  return true;
}

/**
 * Goes on with a run after its story or its clips changed: the same picks in
 * the new story, up to the same place. Null when that place is gone.
 */
export function resumePlayback(
  old: PlaybackState,
  story: StoryBody,
  clips: ClipMap | null | undefined,
  options: PlaybackOptions,
): PlaybackResult | null {
  const fresh = createPlayback(story, clips, options);
  if (fresh.error || old.node === null || !own(story.nodes, old.node)) return fresh.error ? { state: fresh, effects: [] } : null;
  const d = draftOf(fresh, { ...fresh.internal, token: old.internal.token, turns: old.internal.turns });
  const first = firstState(story, options.handed);
  const from = look(story, first, story.start);
  // At a choice that opened over its scene, the scene is the place.
  const at = old.phase === "scene" ? old.position : old.phase === "card" ? old.screen!.line : 0;
  const target: Target = { node: old.node, at, secondsBefore: null };
  const ways = [shownPicks(old.log), findPicks(story, from, target)];
  const arrived = ways.some((picks) => {
    reset(d, [], first);
    d.effects = [];
    return picks !== null && travel(d, from, picks, target);
  });
  if (!arrived) return null;
  d.played = old.internal.played;
  // What was played stays played.
  d.log = d.log.map((entry, index) => {
    const was = old.log[index];
    if (was?.node !== entry.node || was.option !== entry.option) return entry;
    return { ...entry, by: was.by, seconds: was.done ? was.seconds : entry.seconds, skipped: was.skipped, partial: was.partial };
  });
  if (d.phase === "choice" && old.phase === "choice" && d.open && old.internal.open) {
    // An edit never decides for the viewer: at least one second stays.
    const used = Math.max(0, Math.min(old.internal.open.used, waits(d) - 1));
    d.open = { ...d.open, used };
  }
  // The page around the player has heard of all this already.
  return { state: finish(d, null), effects: d.effects.filter((effect) => effect.type !== "emit") };
}

// ---------------------------------------------------------------------------
// Derived state

function finish(d: Draft, prev: PlaybackState | null): PlaybackState {
  if (d.phase === "scene") amend(d, current(d), { seconds: d.position });
  const elapsed = elapsedOf(d.log);
  const { phase, node, position, screen, ending, error, effects: _effects, structural, ...machine } = d;
  const picks = shownPicks(d.log);
  return {
    phase,
    node,
    position,
    screen,
    choice: openChoiceOf(d),
    ending,
    error,
    preload: structural || !prev ? preloadOf(d) : prev.preload,
    routeKey: picks.length ? picks.join("-") : phase === "ended" ? "_" : "",
    log: d.log,
    forced: forcedOf(d, picks),
    elapsed,
    total: structural || !prev || prev.total === null ? totalOf(d, elapsed) : prev.total,
    played: d.played,
    music: structural || !prev ? musicOf(d) : prev.music,
    auto: d.auto,
    goesOnIn: d.phase === "card" ? d.goesOnIn : null,
    fading: d.phase === "card" && wordsGo(d),
    values: d.rules.values,
    internal: machine,
  };
}

/** The end of the last line over pictures, when it goes on by itself to a clip. */
function wordsGo({ goesOnIn, screen, ahead, clips }: Draft): boolean {
  const next = ahead?.stop.node;
  return (
    goesOnIn !== null &&
    goesOnIn <= WORDS_GO_SECONDS &&
    screen?.kind === "pictures" &&
    !screen.lines[screen.line + 1] &&
    next != null &&
    clipOf({ clips }, next) !== null
  );
}

function openChoiceOf(d: Draft): OpenChoice | null {
  if (!d.open) return null;
  const node = d.story.nodes[d.open.id] as ChoiceNode;
  const timed = hasTimer(node);
  return {
    id: d.open.id,
    title: say(d, node.title),
    prompt: say(d, node.prompt),
    options: d.open.options.map(({ option, locked }, index) => ({
      id: option.id,
      label: say(d, option.label),
      number: index + 1,
      locked,
      lockedText: locked ? say(d, option.lockedText) : "",
      ...(option.place && { place: option.place }),
    })),
    timed,
    timeoutId: atTimeUp(d),
    forced: forcedPick(d) !== null,
    secondsLeft: timed ? Math.max(0, node.timer! - d.open.used) : 0,
    totalSeconds: timed ? node.timer! : 0,
    mode: d.phase === "scene" ? "overlay" : "hold",
  };
}

function forcedOf(d: Draft, picks: readonly string[]): PlaybackState["forced"] {
  const key = d.options.forcedRoute;
  if (typeof key !== "string") return null;
  if (!d.forcedPicks) return { key, status: "invalid" };
  return { key, status: picks.every((pick, index) => pick === d.forcedPicks![index]) ? "following" : "left" };
}

/** What the last scene that says something about music says; scenes passed on the way to a start point count, too. */
function musicOf(d: Draft): string | null {
  const said = lastEntry(d, ({ node }) => (own(d.story.nodes, node) as SceneNode | undefined)?.music !== undefined);
  const name = said && (d.story.nodes[said.node] as SceneNode).music;
  return name === undefined || name === SILENCE ? null : name;
}

/** Clips and pictures behind what comes next: the choice's own, then what the timer takes, then the other options. */
function preloadOf(d: Draft): string[] {
  const found: string[] = [];
  const add = (id: string | null) => {
    if (id !== null && (clipOf(d, id) || picturesOf(d, id)) && id !== d.screen?.node && !found.includes(id)) found.push(id);
  };
  const at = d.open ? openStop(d) : d.phase === "scene" || d.phase === "card" ? d.ahead : null;
  if (!at?.stop.node) return found;
  add(at.stop.node);
  if (d.story.nodes[at.stop.node].kind !== "choice") return found;
  const ways = likelyWays(d.story, at.stop);
  const forced = forcedPick(d);
  for (const pick of forced === null ? ways : [forced, ...ways.filter((way) => way !== forced)]) add(goOn(d.story, at, pick).stop.node);
  return found;
}

/** The next picture that moves, to be loaded now: a later one of this scene, else the one a scene ahead begins with. */
export function nextMoving({ screen, preload, internal: { options, place } }: PlaybackState): ScenePicture | null {
  const list = (id: string) => own(options.pictures ?? {}, id) ?? [];
  const later = screen?.kind === "pictures" ? list(screen.node).slice(place + 1) : [];
  return later.find(({ video }) => video) ?? preload.map((id) => list(id)[0]).find((picture) => picture?.video) ?? null;
}

/** `elapsed` and the rest of the run when every timer runs out; null when nobody can say. */
function totalOf(d: Draft, elapsed: number): number | null {
  if (d.phase === "ended") return elapsed;
  if (d.phase !== "scene" && d.phase !== "choice") return null;
  const shown = shownPicks(d.log);
  const picks = forcedOf(d, shown)?.status === "following" ? d.forcedPicks!.slice(shown.length) : [];
  let left = d.length - d.position;
  let after: number | null;
  if (d.open) {
    if (!hasTimer(d.story.nodes[d.open.id] as ChoiceNode)) return null;
    left = waits(d) - d.open.used;
    after = secondsAhead(d.story, d.clips, goOn(d.story, openStop(d), atTimeUp(d)), picks.slice(1));
  } else {
    const id = d.node!;
    const node = d.story.nodes[id];
    after = isExtension(node)
      ? secondsAhead(
          d.story,
          d.clips,
          goOn(d.story, { stop: { node: id, options: [], steps: [] }, state: d.rules }, node.fallback.outcome),
          picks,
        )
      : secondsAhead(d.story, d.clips, d.ahead!, picks, { id, length: d.length });
  }
  return after === null ? null : elapsed + left + after;
}

/** The open choice as a stop. */
function openStop(d: Draft): Ahead {
  return { stop: { node: d.open!.id, options: d.open!.options, steps: [] }, state: d.rules };
}
