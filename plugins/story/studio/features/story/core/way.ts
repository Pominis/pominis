/**
 * One bar for a whole film that branches, as a viewer of films knows it: what was played on this way, and what is still to
 * come if nobody presses anything, with each question where it is asked. The machine (playback.ts) knows where one is, the
 * story's own graph and the lengths of its clips say the rest; here both are laid along one line.
 *
 * - The seconds are those of the film, not of whoever watches: what is read (a line, a card, a question without a timer) counts as
 *   long as it takes to read, as in the minutes on a cover (routes.ts); whoever stays longer finds the bar standing still, and a
 *   scene that was passed counts as long as it is.
 * - An answer may change what is to come, so what lies behind it takes the room that is left on the bar: what was played
 *   keeps its place there, and never moves back.
 * - One can go back anywhere, and forward up to the next question.
 */
import type { ChoiceNode, ExtensionNode, SceneNode, StoryBody, Text } from "./format.ts";
import { TIMEOUT, isExtension, isSetback, pickText } from "./format.ts";
import { isFiniteNumber, own } from "./json.ts";
import { AFTER_VOICE_SECONDS, linesOf, namesIn, readingSeconds } from "./lines.ts";
import type { LogEntry, PlaybackStart, PlaybackState } from "./playback.ts";
import { beginning, clipSeconds, goOn, likelyWays, opensAt, tellingSeconds, type Ahead, type VoiceSeconds } from "./routes.ts";
import { hasTimer } from "./rules.ts";
import { stateNames } from "./walk.ts";

/** Before a question one goes back to, so that one knows again what it is about. */
const BEFORE_QUESTION = 3;
/** Two questions with nothing between them still stand side by side: at least this share of the bar apart. */
const APART = 0.014;
/** Places looked at before nobody can say how the film goes on: more than any film has, and a loop ends there. */
const LONGEST = 4_000;

export interface WayDot {
  /** Seconds into the film when it was asked, and its place on the bar, 0 to 1. */
  at: number;
  share: number;
  choice: string;
  prompt: string;
  /** What was taken there; "" when time ran out. */
  answer: string;
  /** Back to it, a moment before it is asked. */
  start: PlaybackStart;
  /** What was seen when it was asked: a picture, or a moment of a clip. */
  seen: { picture: string } | { clip: string; at: number } | null;
}
/** A question that is still to come, or is being asked. It is not said which: that would tell what happens. */
export type WayMark = Pick<WayDot, "at" | "share">;

export interface Way {
  dots: WayDot[];
  marks: WayMark[];
  /** Seconds into the film. */
  now: number;
  /** As far as one can drag: the next question, or the end. */
  reach: number;
  /** All of it if nobody presses anything any more; null where nobody can say (an unfinished story). */
  total: number | null;
  /** The place of a moment on the bar, 0 to 1, and the moment at a place. */
  share(seconds: number): number;
  moment(share: number): number;
  /** The place in the story behind a moment. */
  start(seconds: number): PlaybackStart | null;
  /** The moment one step back or on from now: five seconds of a clip, a line of a scene told in pictures. */
  step(by: 1 | -1): number;
}

/** A scene on the bar. */
interface Part {
  node: string;
  from: number;
  size: number;
  /** Where its question opens: whoever goes back into it comes no further. */
  open: number;
  /** Of a scene told in pictures or words: how long each of its lines stands. Null: a clip. */
  lines: number[] | null;
  /** The answers before it, where its name alone does not say which visit is meant. */
  picks: string[] | null;
}
/** Up to an answer the bar was laid out for `total` seconds; there `at` seconds were played, and that place is `share`. */
interface Turn {
  at: number;
  share: number;
  total: number;
}
/** All of it but where one is now: it changes with an answer, not with time. */
interface Laid {
  parts: Part[];
  dots: WayDot[];
  marks: WayMark[];
  turns: Turn[];
  total: number | null;
  end: number;
  /** Where the part that plays, or the question that holds the picture, begins; and how long that stands. */
  here: number;
  holds: number;
}

const nodeOf = (story: StoryBody, id: string | null) => (id === null ? undefined : own(story.nodes, id));
const sum = (all: readonly number[]) => all.reduce((one, two) => one + two, 0);

/** How long places are, as whoever presses nothing sees them. `spoken`: how long the voices are (voicing.ts). */
function lengthsOf(state: PlaybackState, spoken: VoiceSeconds) {
  const { story, clips, options } = state.internal;
  const { default: language } = story.languages;
  const linesIn = (node: SceneNode, tongue?: string) => linesOf(pickText(node.text, language, tongue), namesIn(story));
  return (id: string): { size: number; lines: number[] | null } => {
    const clip = clipSeconds(clips, id);
    if (clip !== null) return { size: clip, lines: null };
    const node = nodeOf(story, id)!;
    const say = (text: Text | undefined) => pickText(text, language, options.language);
    if (isExtension(node)) return { size: readingSeconds(say((node as ExtensionNode).fallback.text)), lines: null };
    const scene = node as SceneNode;
    const shown = linesIn(scene, options.language);
    const voices = own(own(spoken, id) ?? {}, language) ?? {};
    const told = linesIn(scene).map(({ whole }) => {
      const voice = own(voices, whole);
      return voice === undefined ? readingSeconds(whole) : voice + AFTER_VOICE_SECONDS;
    });
    // a scene in words alone is one card, however many lines it has
    if (!own(options.pictures ?? {}, id)?.length || !shown.length) {
      const size = told.length ? sum(told) : readingSeconds(say(node.title));
      return { size, lines: [size] };
    }
    const lines = told.length === shown.length ? told : shown.map(({ whole }) => readingSeconds(whole));
    return { size: sum(lines), lines };
  };
}

const names = new WeakMap<StoryBody, ReturnType<typeof stateNames>>();
function namesOf(story: StoryBody) {
  if (!names.has(story)) names.set(story, stateNames(story));
  return names.get(story)!;
}

/**
 * The film's own way from here: what comes if nobody presses anything, up to an ending. Where that breaks off or goes round for ever, the last
 * question is answered with the next of its answers; if there is no ending at all, it is the way up to where it breaks off (`ends`: it does so there).
 */
function ownWay(story: StoryBody, from: Ahead): { steps: Ahead[]; ends: boolean } {
  const name = namesOf(story);
  const been = new Set<string>();
  const steps: { ahead: Ahead; ways: Array<string | null> }[] = [];
  let first: { steps: Ahead[]; ends: boolean } | null = null;
  let next: Ahead | null = from;
  for (let looked = 0; looked < LONGEST; looked += 1) {
    const id: string | null = next?.stop.node ?? null;
    const node = nodeOf(story, id);
    if (next && id !== null && node?.kind === "ending" && !isSetback(node)) return { steps: steps.map(({ ahead }) => ahead), ends: true };
    const key: string | null = next && id !== null && node && node.kind !== "ending" ? name(id, next.state, next.stop.options) : null;
    if (key !== null && !been.has(key)) {
      been.add(key);
      steps.push({ ahead: next!, ways: likelyWays(story, next!.stop) });
    } else first ??= { steps: steps.map(({ ahead }) => ahead), ends: node?.kind === "ending" };
    while (steps.length && !steps.at(-1)!.ways.length) steps.pop();
    const last = steps.at(-1);
    if (!last) break;
    next = goOn(story, last.ahead, last.ways.shift()!);
  }
  return first ?? { steps: steps.map(({ ahead }) => ahead), ends: false };
}

/** `rests`: how long the film still is from a place that was reckoned before. */
function lay(state: PlaybackState, spoken: VoiceSeconds, rests: Map<string, number>): Laid {
  const { story, clips, options, open, rules } = state.internal;
  const { log, phase } = state;
  const name = namesOf(story);
  const lengthOf = lengthsOf(state, spoken);
  const told = tellingSeconds(story, spoken);
  const say = (text: Text | undefined) => pickText(text, story.languages.default, options.language).trim();
  const visits = new Map<string, number>();
  for (const { node } of log) visits.set(node, (visits.get(node) ?? 0) + 1);

  /** The end of a clip that a question lies over: the clip, and how much of it is left when the question opens. */
  type Over = { id: string; size: number } | null;
  const tail = (over: Over, choice: string) => (over ? over.size - opensAt(story, over.id, over.size, choice) : 0);
  /** So long a question still holds the last picture when the clip is over: the rest of its timer, or until it is read. */
  const holdOf = (over: Over, choice: string) => {
    const node = nodeOf(story, choice) as ChoiceNode;
    return hasTimer(node) ? Math.max(0, node.timer! - tail(over, choice)) : told(choice) ?? 0;
  };
  const ahead = (at: number, over: Over, from: Ahead | null, skip = false) => {
    const { steps, ends } = from ? ownWay(story, from) : { steps: [], ends: false };
    const parts: Part[] = [];
    const marks: number[] = [];
    let end = at;
    steps.forEach(({ stop }, index) => {
      const id = stop.node!;
      if (skip && index === 0) return;
      if (nodeOf(story, id)!.kind === "choice") {
        marks.push(end - tail(over, id));
        end += holdOf(over, id);
        over = null;
        return;
      }
      const { size, lines } = lengthOf(id);
      const next = steps[index + 1]?.stop.node ?? null;
      parts.push({ node: id, from: end, size, open: lines ? size : opensAt(story, id, size, next), lines, picks: null });
      end += size;
      over = nodeOf(story, id)!.kind === "scene" && !lines ? { id, size } : null;
    });
    return { parts, marks, end, total: ends ? end : null };
  };

  // what was played, by the log
  const parts: Part[] = [];
  const dots: Omit<WayDot, "share">[] = [];
  const picks: string[] = [];
  const taken = log.filter(({ kind, by }) => kind !== "branch" && by !== "only");
  let walked: Ahead | null = beginning(story, options.handed);
  const restOf = (from: Ahead) => {
    const key = from.stop.node === null ? "" : name(from.stop.node, from.state, from.stop.options);
    if (!rests.has(key)) rests.set(key, ahead(0, null, from).end);
    return rests.get(key)!;
  };
  const turns: Turn[] = [{ at: 0, share: 0, total: restOf(walked) }];
  let at = 0;
  let over: Over = null;
  let here = 0;
  let holds = 0;
  const seen = (): WayDot["seen"] => {
    const last = parts.at(-1);
    if (!last) return null;
    const url = own(clips, last.node)?.url;
    if (!last.lines) return url ? { clip: url, at: Math.max(0, last.open - 0.1) } : null;
    const picture = own(options.pictures ?? {}, last.node)?.at(-1);
    return picture ? { picture: picture.url } : null;
  };
  for (const [index, entry] of (taken as LogEntry[]).entries()) {
    const { node: id, kind, done } = entry;
    if (kind === "ending") break; // what comes after it is no part of the film
    if (walked?.stop.node !== id) walked = null; // the log does not begin at the beginning: then the bar is laid out as if nothing had changed
    if (kind === "choice") {
      const node = nodeOf(story, id) as ChoiceNode;
      const asked = at - (over ? over.size - Math.min(over.size, opensAt(story, over.id, lengthOf(over.id).size, id)) : 0);
      if (!done) {
        if (phase === "choice") here = at; // else the clip under it plays on
        holds = holdOf(over, id);
        break;
      }
      at += Math.min(entry.seconds, holdOf(over && { id: over.id, size: lengthOf(over.id).size }, id)); // it held the picture so long
      dots.push({
        at: asked,
        choice: id,
        prompt: say(node.prompt) || say(node.title),
        answer: entry.option === TIMEOUT ? "" : say(node.options.find((one) => one.id === entry.option)?.label),
        start: { choice: id, secondsBefore: BEFORE_QUESTION, ...((visits.get(id) ?? 0) > 1 && { picks: [...picks] }) },
        seen: seen(),
      });
      picks.push(entry.option!);
      over = null;
      walked = walked && goOn(story, walked, entry.option!);
      if (walked) turns.push({ at, share: shareIn(turns, at), total: at + restOf(walked) });
      continue;
    }
    const { size: whole, lines } = lengthOf(id);
    // an answer over its end has cut it short
    const size = done && !lines ? Math.min(whole, entry.seconds) : whole;
    const next = taken[index + 1]?.node ?? state.internal.ahead?.stop.node ?? null;
    parts.push({
      node: id,
      from: at,
      size,
      open: lines ? size : Math.min(size, opensAt(story, id, whole, next)),
      lines,
      picks: (visits.get(id) ?? 0) > 1 ? [...picks] : null,
    });
    here = at;
    at += size;
    over = kind === "scene" && !lines ? { id, size } : null;
    // a question lies over its end: it is no longer the last
    if (done || index < taken.length - 1) walked = walked && goOn(story, walked, kind === "scene" ? null : entry.option!);
  }

  // what is still to come
  const asks = open !== null;
  const last = taken.at(-1);
  const stands: Ahead | null = asks
    ? { stop: { node: open.id, options: [...open.options], steps: [] }, state: rules }
    : last?.kind === "extension" && !last.done
    ? { stop: { node: last.node, options: [], steps: [] }, state: rules }
    : state.internal.ahead;
  const asked = asks ? [at - tail(over, open.id)] : [];
  const rest =
    phase === "ended" ? { parts: [], marks: [], end: at, total: at } : ahead(at + holds, over, stands, stands !== state.internal.ahead);
  const total = rest.total;
  if (!walked) turns.splice(0, turns.length, { at: 0, share: 0, total: rest.end });

  let before = -APART;
  const placed = (seconds: number) => (before = Math.min(1, Math.max(shareIn(turns, seconds), before + APART)));
  return {
    parts: [...parts, ...rest.parts],
    dots: dots.map((dot) => ({ ...dot, share: placed(dot.at) })),
    marks: [...asked, ...rest.marks].map((mark) => ({ at: mark, share: placed(mark) })),
    turns,
    total,
    end: rest.end,
    here,
    holds,
  };
}

function shareIn(turns: readonly Turn[], seconds: number): number {
  const { at, share, total } = turns.findLast((turn) => turn.at <= seconds) ?? turns[0];
  return total > at ? Math.max(0, Math.min(1, share + ((1 - share) * (seconds - at)) / (total - at))) : 1;
}

function momentIn(turns: readonly Turn[], place: number): number {
  const index = turns.findLastIndex((turn) => turn.share <= place);
  const { at, share, total } = turns[Math.max(0, index)];
  const seconds = share < 1 ? at + ((place - share) / (1 - share)) * (total - at) : at;
  return Math.max(0, Math.min(seconds, turns[index + 1]?.at ?? total));
}

/** Laid out once for all the moments between two answers. */
const kept = new WeakMap<
  object,
  { key: string; story: StoryBody; options: unknown; spoken: VoiceSeconds; rests: Map<string, number>; laid: Laid }
>();
function laidOut(state: PlaybackState, spoken: VoiceSeconds): Laid {
  const { story, clips, options, open, ahead } = state.internal;
  const key = [
    state.phase === "ended",
    open?.id,
    ahead?.stop.node,
    ...state.log.map(({ node, done, option, seconds }) => (done ? `${node}.${option ?? ""}:${seconds}` : node)),
  ].join(" ");
  const before = kept.get(clips);
  const same = before?.story === story && before.options === options && before.spoken === spoken;
  if (same && before.key === key) return before.laid;
  const rests = same ? before.rests : new Map<string, number>();
  const laid = lay(state, spoken, rests);
  kept.set(clips, { key, story, options, spoken, rests, laid });
  return laid;
}

const NOTHING_SPOKEN: VoiceSeconds = {};

/** Null before the story runs, and where it cannot. `spoken`: how long its voices are, in its own language (`voicesIn`); without it a line takes as long as it is read. */
export function wayOf(state: PlaybackState, spoken: VoiceSeconds = NOTHING_SPOKEN): Way | null {
  const { phase, position, log, screen } = state;
  if (phase === "idle" || phase === "error") return null;
  const { parts, dots, marks, turns, total, end, here, holds } = laidOut(state, spoken);
  const part = parts.findLast(({ from }) => from === here);
  let now = here;
  if (phase === "ended") now = end;
  else if (phase === "choice") now += Math.min(holds, holds && (log.at(-1)?.seconds ?? 0));
  else if (part?.lines && screen?.kind === "pictures")
    now += sum(part.lines.slice(0, screen.line)) + Math.min(part.lines[screen.line] ?? 0, state.internal.lineSeconds);
  else now += Math.min(part?.size ?? 0, position);
  const reach = state.choice ? now : marks[0]?.at ?? end;
  const partAt = (seconds: number) => parts.findLast(({ from }) => from <= seconds) ?? parts[0];
  /** Which line stands at this moment of a scene. */
  const lineAt = (lines: readonly number[], inside: number) => {
    let line = 0;
    for (let left = inside - lines[0]; line < lines.length - 1 && left >= -1e-6; left -= lines[line]) line += 1;
    return line;
  };
  return {
    dots,
    marks,
    now,
    reach,
    total,
    share: (seconds) => shareIn(turns, seconds),
    moment: (share) => momentIn(turns, share),
    start(seconds) {
      const wanted = Math.max(0, Math.min(seconds, Math.max(now, reach)));
      const { node, from, open, lines, picks } = partAt(wanted) ?? {};
      if (node === undefined) return null;
      const inside = Math.min(open!, wanted - from!);
      return { node, at: lines ? lineAt(lines, inside) : inside, ...(picks && { picks }) };
    },
    step(by) {
      const one = partAt(now);
      if (!one?.lines) return Math.max(0, now + 5 * by);
      const line = lineAt(one.lines, now - one.from);
      return Math.max(0, one.from + sum(one.lines.slice(0, line)) + (by > 0 ? one.lines[line] : -0.01));
    },
  };
}

/** 1:05, and 1:02:05 for a very long one. */
export const clockOf = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds + 1e-6));
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, String(whole % 60).padStart(2, "0")];
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
};

/** Where on the bar a finger or the mouse is, 0 to 1. */
export const pointAt = (x: number, box: { left: number; width: number }, fromRight = false): number => {
  const share = box.width > 0 && isFiniteNumber(x) ? Math.max(0, Math.min(1, (x - box.left) / box.width)) : 0;
  return fromRight ? 1 - share : share;
};
