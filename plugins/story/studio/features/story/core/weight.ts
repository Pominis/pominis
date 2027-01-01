/**
 * What a choice weighs, out of the walk over every state (walk.ts), for whoever asks. Section 7 of the format says it in words.
 *
 *   same       whatever is picked, the same comes, and nothing asks for it later (same.ts; the checker's `same_either_way`)
 *   seconds    only so long something else is seen: then whatever can come can come after every pick
 *   later      where it comes back: of two viewers who have picked differently here, have come to the same place again and pick the same from
 *              then on, one is shown something else there: other options, other remarks, a scene or an ending the other one does not get
 *   next       the next episode is told something else
 *   endings    each of these endings, or places where a path breaks off, can be reached after some of the picks only
 *
 * Nothing is guessed: where a path leads nowhere yet, where the walk is not finished, or where it would take too long to say, nothing is said.
 * A `notice` is no difference, nor is music or a picture that stands on from the scene before.
 */
import { LIMITS, isSetback, type ChoiceNode, type StoryBody } from "./format.ts";
import { hasOwn } from "./json.ts";
import { clipSeconds, opensAt, tellingSeconds, type VoiceSeconds } from "./routes.ts";
import { hasTimer } from "./rules.ts";
import { contentOf, twins, unsure, waysFrom } from "./same.ts";
import type { ClipMap } from "./types.ts";
import { hasStart, walkPaths, type Paths } from "./walk.ts";

export interface Weight {
  node: string;
  same?: true;
  /** null: nobody can say how long, because the viewer decides it, or a clip is not there yet. */
  seconds?: number | null;
  /** With `same` and `seconds`: the place from which on all is the same, where it is one. */
  meets?: string;
  /** Choices, scenes and endings, in the order of the story. */
  later?: string[];
  next?: true;
  endings?: string[];
}
export interface Weights {
  /** Every choice of the story in its order; one of which nothing can be said has only its `node`. */
  choices: Weight[];
  /** Endings whose last clip or picture is also that of another ending, on whatever path one comes. */
  sameLast: string[];
}

/** States looked at and pairs compared, for a whole story. */
const WORK = 3_000_000;
class TooMuch extends Error {}
type Spend = (much: number) => void;

/** What difference each choice of a story makes. The story must have passed `checkShape`. `clips` and `voices` give the length of a path; `limit`: the most states to try. */
export function weigh(story: StoryBody, clips?: ClipMap | null, voices?: VoiceSeconds, limit: number = LIMITS.states): Weights {
  const choices = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === "choice");
  const nothing: Weights = { choices: choices.map((node) => ({ node })), sameLast: [] };
  const paths = hasStart(story) ? walkPaths(story, limit, true) : null;
  if (!paths?.complete) return nothing;
  let left = WORK;
  const spend: Spend = (much) => {
    left -= much;
    if (left < 0) throw new TooMuch();
  };
  try {
    const { kinds, kindOf } = kindsOf(story, paths, spend);
    const behind = comparer(story, kinds, spend);
    const long = timer(story, kinds, clips, voices);
    const open = unsure(paths);
    /** For each choice what its ways lead to, once for all states in which that is the same; null where it is not known. */
    const picks = new Map(choices.map((id): [string, Map<string, number[]> | null] => [id, new Map()]));
    paths.nodeOf.forEach((id, at) => {
      const known = picks.get(id);
      if (!known) return;
      if (open.has(at)) picks.set(id, null);
      const to = waysFrom(paths, at).map((one) => kindOf[one.to]);
      if (to.length > 1) known.set([...new Set(to)].join(), [...new Set(to)]);
    });
    return {
      choices: choices.map((id) => ({ node: id, ...weightOf(story, id, [...(picks.get(id)?.values() ?? [])], kinds, behind, long) })),
      sameLast: sameLast(story, paths),
    };
  } catch (error) {
    if (error instanceof TooMuch || error instanceof RangeError) return nothing; // the second: a path too long to follow
    throw error;
  }
}

function weightOf(
  story: StoryBody,
  node: string,
  picks: number[][],
  kinds: Kind[],
  { ahead, compare }: ReturnType<typeof comparer>,
  long: ReturnType<typeof timer>,
): Omit<Weight, "node"> {
  if (!picks.length) return {};
  const places = (ids: Set<string>) => Object.keys(story.nodes).filter((id) => ids.has(id));
  /** The one place where the ways meet; two that show the same are two. */
  const place = (all: number[]) =>
    new Set(all.map((kind) => kinds[kind].node)).size === 1 && !all.some((kind) => kinds[kind].more) ? { meets: kinds[all[0]].node } : {};
  if (picks.every((to) => to.length === 1)) return { same: true, ...place(picks.flat()) };

  const found = nothingYet();
  const seen = new Set<number>();
  for (const to of picks) to.forEach((a, index) => to.slice(index + 1).forEach((b) => compare(a, b, false, found, seen)));
  found.later.delete(node); // that it is asked once more, with one option less, is the choice itself
  for (const id of found.later) found.endings.delete(id);
  if (sizeOf(found))
    return {
      ...(found.later.size && { later: places(found.later) }),
      ...(found.next && { next: true as const }),
      ...(found.endings.size && { endings: places(found.endings) }),
    };

  let seconds: number | null = 0;
  const meets: number[] = [];
  for (const to of picks) {
    const common = to.map((from) => ahead(from).kinds).reduce((all, more) => new Set([...all].filter((kind) => more.has(kind))));
    const longest = long(common);
    for (const from of to) {
      const most = longest(from);
      seconds = seconds === null || most === null ? null : Math.max(seconds, most);
      const way = new Set([from]);
      for (const kind of way)
        if (common.has(kind)) meets.push(kind);
        else for (const next of kinds[kind].ways) way.add(next.to);
    }
  }
  return { seconds: seconds ? Math.round(seconds * 10) / 10 : null, ...place(meets) }; // 0: in a circle, where everything can still come after every pick
}

// ---------------------------------------------------------------------------
// What is the same story

/** One for all states that are the same story from there on. */
interface Kind {
  node: string;
  /** States of another node are the same, too. */
  more?: true;
  /** The first node that shows the very same: who comes from the same place by the same pick is at the same place in both. */
  look: string;
  /** Where one is when one comes from somewhere else: of scenes the `look`, for a film can show one twice to remember what was picked; a question is its own. */
  place: string;
  remarks: string;
  handed: string;
  ways: Array<{ way: string; to: number }>;
}

/** The kinds of states: finer and finer, until no two of one kind lead to two kinds (Moore, 1956). */
function kindsOf(story: StoryBody, paths: Paths, spend: Spend): { kinds: Kind[]; kindOf: number[] } {
  const { nodeOf, remarks, handed } = paths;
  const first = new Map(twins(story));
  const lookOf = (id: string) => first.get(id) ?? id;
  const ways = nodeOf.map((_, at) => (at ? waysFrom(paths, at) : []));
  const numbered = (names: string[]) => {
    const numbers = new Map<string, number>();
    for (const name of names) if (!numbers.has(name)) numbers.set(name, numbers.size);
    return { of: names.map((name) => numbers.get(name)!), size: numbers.size };
  };
  let now = numbered(nodeOf.map((id, at) => [lookOf(id), remarks[at], handed[at], ...ways[at].map(({ way }) => way)].join("|")));
  for (let before = 0; now.size > before; ) {
    before = now.size;
    spend(nodeOf.length);
    now = numbered(now.of.map((kind, at) => [kind, ...ways[at].map(({ to }) => now.of[to])].join()));
  }
  const kinds: Kind[] = [];
  now.of.forEach((kind, at) => {
    if (kinds[kind] && kinds[kind].node !== nodeOf[at]) kinds[kind].more = true;
    kinds[kind] ??= {
      node: nodeOf[at],
      look: lookOf(nodeOf[at]),
      place: at && story.nodes[nodeOf[at]].kind === "scene" ? lookOf(nodeOf[at]) : nodeOf[at],
      remarks: remarks[at] ?? "",
      handed: handed[at] ?? "",
      ways: ways[at].map(({ way, to }) => ({ way, to: now.of[to] })),
    };
  });
  return { kinds, kindOf: now.of };
}

// ---------------------------------------------------------------------------
// What two of them have not in common

interface Found {
  later: Set<string>;
  endings: Set<string>;
  next: boolean;
}
const nothingYet = (): Found => ({ later: new Set(), endings: new Set(), next: false });
const sizeOf = ({ later, endings, next }: Found) => later.size + endings.size + Number(next);

function comparer(story: StoryBody, kinds: Kind[], spend: Spend) {
  type Ahead = { kinds: Set<number>; places: Map<string, number[]>; endings: string[] };
  const kept = new Map<number, Ahead>();
  /** Everything that can still come, the state itself included; and by place. */
  const ahead = (from: number): Ahead => {
    const known = kept.get(from);
    if (known) return known;
    const all: Ahead = { kinds: new Set([from]), places: new Map(), endings: [] };
    for (const kind of all.kinds) {
      const { place, ways } = kinds[kind];
      if (!all.places.get(place)?.push(kind)) all.places.set(place, [kind]);
      for (const { to } of ways) all.kinds.add(to);
    }
    all.endings = [...all.places.keys()].filter((id) => story.nodes[id].kind === "ending");
    spend(all.kinds.size);
    kept.set(from, all);
    return all;
  };
  /** The first places on every path from `from` to which somebody on the other side can come as well. */
  const meetings = (from: number, { places }: Ahead): number[] => {
    const seen = new Set([from]);
    const met: number[] = [];
    for (const kind of seen)
      if (places.has(kinds[kind].place)) met.push(kind);
      else for (const { to } of kinds[kind].ways) seen.add(to);
    spend(seen.size);
    return met;
  };
  /** Collects in `found` what differs behind `a` and `b`. `met`: the two have been at the same place since the pick. `seen`: the pairs that were compared. */
  const compare = (a: number, b: number, met: boolean, found: Found, seen: Set<number>): void => {
    const name = (a * kinds.length + b) * 2 + Number(met);
    if (a === b || seen.has(name)) return;
    seen.add(name);
    spend(1);
    const [one, other] = [kinds[a], kinds[b]];
    const [mine, theirs] = [ahead(a), ahead(b)];
    const together = one.look === other.look;
    const ends = met || together ? found.later : found.endings;
    for (const id of mine.endings) if (!theirs.places.has(id)) ends.add(id);
    for (const id of theirs.endings) if (!mine.places.has(id)) ends.add(id);
    if (together) {
      const sameWays = one.ways.length === other.ways.length && one.ways.every(({ way }, index) => way === other.ways[index].way);
      if (one.remarks !== other.remarks || !sameWays) found.later.add(one.node);
      if (one.handed !== other.handed) found.next = true;
      for (const { way, to } of one.ways) {
        const there = other.ways.find((like) => like.way === way);
        if (there) compare(to, there.to, true, found, seen);
      }
      return;
    }
    const sides = [
      { from: a, ...one, theirs },
      { from: b, ...other, theirs: mine },
    ];
    if (met) {
      // the same pick at the same place, and each comes to another one
      const own = sides.filter(({ place, theirs }) => !theirs.places.has(place));
      for (const { node } of own.length ? own : sides) found.later.add(node);
    }
    for (const { from, theirs } of sides)
      for (const kind of meetings(from, theirs)) {
        const others = theirs.places.get(kinds[kind].place)!;
        if (others.includes(kind)) continue;
        if (others.length === 1) {
          compare(kind, others[0], true, found, seen);
          continue;
        }
        // who comes here from the other side can have picked other things on the way: what counts is the state most like this one
        let least = between(kind, others[0]);
        for (const like of others.slice(1))
          if (sizeOf(least) > 1 && sizeOf(between(kind, like)) < sizeOf(least)) least = between(kind, like);
        for (const id of least.later) found.later.add(id);
        found.next ||= least.next;
      }
  };
  const tried = new Map<string, Found>();
  /** All that differs behind two states at the same place. */
  const between = (a: number, b: number): Found => {
    const name = `${a} ${b}`;
    if (!tried.has(name)) {
      const found = nothingYet();
      tried.set(name, found); // whoever comes round to it adds to the same
      compare(a, b, true, found, new Set());
    }
    return tried.get(name)!;
  };
  return { ahead, compare };
}

// ---------------------------------------------------------------------------
// How long

/** The longest one can see from a place until something of `common` comes; null when nobody can say: round and round, a question without a timer, a game. */
function timer(story: StoryBody, kinds: Kind[], clips?: ClipMap | null, voices?: VoiceSeconds) {
  const told = clips ? tellingSeconds(story, voices) : null;
  return (common: Set<number>) => {
    const kept = new Map<number, number | null>();
    const longest = (from: number): number | null => {
      if (common.has(from)) return 0;
      if (kept.has(from)) return kept.get(from)!;
      kept.set(from, null); // whoever comes round to it finds no end
      const { node, ways } = kinds[from];
      const own = secondsOf(node, ways.length && !common.has(ways[0].to) ? kinds[ways[0].to].node : null);
      const rest = own === null ? [null] : ways.map(({ to }) => longest(to));
      const most = rest.some((one) => one === null) ? null : own! + Math.max(0, ...(rest as number[]));
      kept.set(from, most);
      return most;
    };
    return longest;
  };
  /** `next`: a question over the end of this clip. */
  function secondsOf(id: string, next: string | null): number | null {
    const node = story.nodes[id];
    if (node.kind === "choice") return hasTimer(node as ChoiceNode) ? (node as ChoiceNode).timer! : null;
    if (node.kind !== "scene") return null;
    const clip = clipSeconds(clips, id);
    return clip === null ? told?.(id) ?? null : opensAt(story, id, clip, next);
  }
}

// ---------------------------------------------------------------------------
// The end

/** What stands on the screen when a scene is over: its clip or its last picture, by what is in the file; null where there is only a card. */
function lastOf(story: StoryBody, id: string): string | null {
  const { clips, pictures } = story as { clips?: Record<string, { file: string }>; pictures?: Record<string, { file: unknown }[]> };
  const file = clips && hasOwn(clips, id) ? clips[id].file : pictures && hasOwn(pictures, id) ? pictures[id].at(-1)?.file : undefined;
  if (file === undefined) return null;
  return typeof file === "string" ? contentOf(story)(file) : JSON.stringify(file);
}

function sameLast(story: StoryBody, { nodeOf, back }: Paths): string[] {
  const last = new Map<string, Set<string | null>>();
  nodeOf.forEach((id, at) => {
    if (at === 0 || story.nodes[id].kind !== "ending" || isSetback(story.nodes[id])) return;
    const seen = last.get(id) ?? new Set();
    last.set(id, seen);
    const before = new Set([at]);
    for (const state of before)
      for (const { from } of back[state])
        if (story.nodes[nodeOf[from]].kind === "scene") seen.add(lastOf(story, nodeOf[from]));
        else before.add(from); // a question or a game stands over the picture before it
    if (!seen.size) seen.add(null);
  });
  return Object.keys(story.nodes).filter((id) =>
    [...(last.get(id) ?? [null])].every(
      (picture) => picture !== null && [...last].some(([other, pictures]) => other !== id && pictures.has(picture)),
    ),
  );
}
