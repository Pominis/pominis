/**
 * Moving through a story one stop at a time, and what the Studio builds on it:
 * the routes of a story, their length, the way to a node.
 *
 * A route is a run from the start to an ending. Its key is what was taken at
 * every choice shown, joined by "-", or "_" when nothing was. An extension node
 * gives its `fallback` outcome, as in every player so far.
 *
 * A story with a loop has routes without end. Then the list holds one route per
 * ending, the one with the fewest choices, and says so (`loops`).
 */
import { TIMEOUT, isExtension, isSetback, pickText, type ChoiceNode, type StoryBody, type Text } from "./format.ts";
import { hasLoop } from "./graph.ts";
import { isFiniteNumber, own } from "./json.ts";
import { AFTER_VOICE_SECONDS, linesOf, readingSeconds } from "./lines.ts";
import { copyState, firstState, hasTimer, settle, take, type State, type Stop } from "./rules.ts";
import type { ClipMap, Story } from "./types.ts";
import { stateNames } from "./walk.ts";

/** Routes listed at most. */
export const ROUTE_CAP = 256;
/** Stops looked at when routes are listed, and different states when a way is searched. */
const STOP_BUDGET = 50_000;
const SEARCH_LIMIT = 10_000;
/** Stops added up for a length; a run that goes on longer has none worth showing. */
const LENGTH_LIMIT = 500;

export interface Route {
  key: string;
  /** The nodes on it, branches and skipped choices included. */
  nodes: string[];
  endingId: string;
  /** Length when every timer runs out, with a guess for what is read; null while nothing is known of the clips. */
  seconds: number | null;
}

export interface RouteSet {
  routes: Route[];
  /** The list stopped at ROUTE_CAP. */
  capped: boolean;
  /** The story has a loop: one route per ending is listed. */
  loops: boolean;
}

export interface RouteStep {
  node: string;
  /** What was taken: an option, "timeout" or an outcome. */
  option?: string;
  /** The choice was skipped: only this option would have been shown. */
  only?: true;
}

export interface StoryStats {
  scenes: number;
  choices: number;
  branches: number;
  endings: number;
  extensions: number;
  routes: number;
  routesCapped: boolean;
  loops: boolean;
  /** Shortest and longest route; null when there is none or a length is unknown. */
  minSeconds: number | null;
  maxSeconds: number | null;
}

// ---------------------------------------------------------------------------
// One stop at a time

/** The next stop, and the state in which it is reached. */
export interface Ahead {
  stop: Stop;
  state: State;
  /** The state just before the stop, when it is a scene or an ending. */
  before?: State;
}

export function look(story: StoryBody, state: State, to: string | undefined): Ahead {
  let before: State | undefined;
  const next = copyState(state);
  const stop = settle(story, next, to, (saved) => (before = saved));
  return { stop, state: next, before };
}

export function beginning(story: StoryBody, handed?: Record<string, unknown>): Ahead {
  return look(story, firstState(story, handed), story.start);
}

/** What can be taken at a stop: options that are not locked, then the time-out. A scene and an extension node have one way on. */
export function waysOn(story: StoryBody, stop: Stop): Array<string | null> {
  const node = story.nodes[stop.node!];
  if (node.kind === "scene") return [null];
  if (node.kind === "ending") return [];
  if (isExtension(node)) return [node.fallback.outcome];
  const ways = stop.options.flatMap((item) => (item.locked ? [] : [item.option.id]));
  return (node as ChoiceNode).timeout ? [...ways, TIMEOUT] : ways;
}

/** The same, what doing nothing takes first. */
export function likelyWays(story: StoryBody, stop: Stop): Array<string | null> {
  const first = (story.nodes[stop.node!] as ChoiceNode).default ?? TIMEOUT;
  const ways = waysOn(story, stop);
  return ways.includes(first) ? [first, ...ways.filter((way) => way !== first)] : ways;
}

export function goOn(story: StoryBody, ahead: Ahead, pick: string | null): Ahead {
  const id = ahead.stop.node!;
  const node = story.nodes[id];
  if (pick === null) return look(story, ahead.state, node.kind === "scene" ? node.next : undefined);
  const state = copyState(ahead.state);
  return look(story, state, take(story, state, id, pick));
}

/** Every stop that can be reached from `from`, the ones behind the fewest choices first, with the picks that lead there. */
export function* explore(story: StoryBody, from: Ahead): Generator<{ ahead: Ahead; picks: string[] }> {
  const name = stateNames(story);
  const keyOf = ({ stop, state }: Ahead) => (stop.node === null ? null : name(stop.node, state, stop.options));
  const seen = new Set<string>();
  let round: Array<{ ahead: Ahead; picks: string[] } | null> = [{ ahead: from, picks: [] }];
  while (round.length) {
    const later: typeof round = [];
    // what waits already is not put in line once more: many ways lead to one place, and each of them would hold a state of its own
    const [waits, comes] = [new Set<string>(), new Set<string>()];
    for (let index = 0; index < round.length; index += 1) {
      const one = round[index]!;
      round[index] = null;
      const { ahead, picks } = one;
      const key = keyOf(ahead);
      if (key === null || seen.has(key)) continue;
      if (seen.size >= SEARCH_LIMIT) return;
      seen.add(key);
      yield one;
      const choice = story.nodes[ahead.stop.node!].kind === "choice";
      const [line, there] = choice ? [later, comes] : [round, waits];
      for (const pick of likelyWays(story, ahead.stop)) {
        const next = goOn(story, ahead, pick);
        const known = keyOf(next);
        if (known === null || seen.has(known) || there.has(known)) continue;
        there.add(known);
        line.push({ ahead: next, picks: choice ? [...picks, pick!] : picks });
      }
    }
    round = later;
  }
}

/** Clip length of a node, or null when it has none. */
export function clipSeconds(clips: ClipMap | null | undefined, id: string): number | null {
  const clip = clips ? own(clips, id) : undefined;
  return clip && isFiniteNumber(clip.seconds) && clip.seconds > 0 ? clip.seconds : null;
}

/** Where in a scene of this length what comes next begins: a choice with a timer opens over its end. */
export function opensAt(story: StoryBody, scene: string, length: number, next: string | null): number {
  const choice = next === null ? undefined : story.nodes[next];
  const node = story.nodes[scene];
  if (choice?.kind !== "choice" || !hasTimer(choice as ChoiceNode) || (node.kind === "scene" && node.choiceAt === "end")) return length;
  return Math.max(0, length - (choice as ChoiceNode).timer!);
}

/**
 * Seconds from a stop to the ending when every timer runs out, or null when
 * nobody can say. `picks` are taken at the next choices instead of what the
 * timer takes; `scene` is the one just played, over whose end a choice may open.
 * `told` says how long people take where it is up to them (`tellingSeconds`).
 */
export function secondsAhead(
  story: StoryBody,
  clips: ClipMap | null | undefined,
  from: Ahead,
  picks: readonly string[] = [],
  scene: { id: string; length: number } | null = null,
  told: ((id: string) => number | null) | null = null,
): number | null {
  let ahead = from;
  let before = scene;
  let taken = 0;
  let total = 0;
  for (let stops = 0; stops < LENGTH_LIMIT; stops += 1) {
    const id = ahead.stop.node;
    if (id === null) return null;
    const node = story.nodes[id];
    if (node.kind === "ending") return total;
    let pick: string | null = null;
    if (node.kind === "choice") {
      const choice = node as ChoiceNode;
      if (hasTimer(choice)) total += choice.timer! - (before ? before.length - opensAt(story, before.id, before.length, id) : 0);
      else if (told) total += told(id) ?? 0;
      else return null;
      pick = picks[taken++] ?? choice.default ?? TIMEOUT;
      before = null;
    } else {
      const clip = clipSeconds(clips, id);
      const length = clip ?? told?.(id) ?? null;
      if (length === null) return null;
      total += length;
      before = node.kind === "scene" && clip !== null ? { id, length } : null;
      if (isExtension(node)) pick = node.fallback.outcome;
    }
    ahead = goOn(story, ahead, pick);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Routes

/** The picks a key stands for, or null when it does not lead from the start to an ending. */
export function routePicks(story: StoryBody, key: string): string[] | null {
  return routeSteps(story, key) && splitKey(key);
}

function splitKey(key: string): string[] {
  return key === "_" ? [] : key.split("-");
}

/** The steps of the route with this key, or null when there is no such route. */
export function routeSteps(story: StoryBody, key: string): RouteStep[] | null {
  const picks = splitKey(key);
  const steps: RouteStep[] = [];
  let taken = 0;
  let ahead = beginning(story);
  const add = ({ stop }: Ahead) => {
    for (const step of stop.steps) {
      if (step.kind === "node") steps.push({ node: step.node });
      else if (step.kind === "only") steps[steps.length - 1] = { node: step.node, option: step.option, only: true };
    }
  };
  for (let stops = 0; stops < SEARCH_LIMIT; stops += 1) {
    add(ahead);
    const id = ahead.stop.node;
    if (id === null) return null;
    const { kind } = story.nodes[id];
    if (kind === "ending") return taken === picks.length ? steps : null;
    const ways = waysOn(story, ahead.stop);
    const pick = kind === "choice" ? picks[taken++] : ways[0];
    if (pick === undefined || !ways.includes(pick)) return null;
    if (pick !== null) steps[steps.length - 1].option = pick;
    ahead = goOn(story, ahead, pick);
  }
  return null;
}

/** How long the voices of a story are: by scene, language and line as it is written. */
export type VoiceSeconds = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;

/**
 * About how long people stay where no clip and no timer says it: a line as long as its voice, and what it takes to read
 * a line without one, a card, or a question and its options. In the story's own language. Null for a scene of a project
 * whose video is still to come.
 */
export function tellingSeconds(
  story: StoryBody & Partial<Pick<Story, "studio">>,
  voices: VoiceSeconds = {},
): (id: string) => number | null {
  const say = (text: Text | undefined) => pickText(text, story.languages.default);
  return (id) => {
    const node = story.nodes[id];
    if (isExtension(node)) return readingSeconds(say(node.fallback.text));
    if (node.kind === "choice") return readingSeconds([node.prompt, ...node.options.map((option) => option.label)].map(say).join(""));
    if (node.kind !== "scene") return 0;
    if (own(story.studio?.clips ?? {}, id)?.source) return null;
    const lines = linesOf(say(node.text));
    const said = own(own(voices, id) ?? {}, story.languages.default) ?? {};
    if (!lines.length) return readingSeconds(say(node.title));
    return lines.reduce(
      (sum, line) => sum + (own(said, line.whole) === undefined ? readingSeconds(line.whole) : said[line.whole] + AFTER_VOICE_SECONDS),
      0,
    );
  };
}

const hundredths = (seconds: number | null) => (seconds === null ? null : Math.floor(seconds * 100 + 0.5) / 100);

/** The routes of a story, options in the order they are written; see the top of the file for stories with loops. */
export function enumerateRoutes(story: StoryBody, clips?: ClipMap | null, voices?: VoiceSeconds): RouteSet {
  const routes: Route[] = [];
  const told = clips ? tellingSeconds(story, voices) : null; // without word of the clips nobody can say
  const routeOf = (picks: readonly string[], nodes: string[], endingId: string): Route => ({
    key: picks.length ? picks.join("-") : "_",
    nodes,
    endingId,
    seconds: hundredths(secondsAhead(story, clips, beginning(story), picks, null, told)),
  });
  if (hasLoop(story)) {
    const found = new Set<string>();
    for (const { ahead, picks } of explore(story, beginning(story))) {
      const id = ahead.stop.node!;
      if (story.nodes[id].kind !== "ending" || found.has(id)) continue;
      found.add(id);
      const key = picks.length ? picks.join("-") : "_";
      routes.push(
        routeOf(
          picks,
          routeSteps(story, key)!.map((step) => step.node),
          id,
        ),
      );
    }
    const order = Object.keys(story.nodes);
    routes.sort((a, b) => order.indexOf(a.endingId) - order.indexOf(b.endingId));
    return { routes: routes.slice(0, ROUTE_CAP), capped: routes.length > ROUTE_CAP, loops: true };
  }
  const passed = (ahead: Ahead) => ahead.stop.steps.flatMap((step) => (step.kind === "node" ? [step.node] : []));
  const first = beginning(story);
  const todo: Array<{ ahead: Ahead; picks: string[]; nodes: string[] }> = [{ ahead: first, picks: [], nodes: passed(first) }];
  for (let stops = 0; todo.length; stops += 1) {
    if (stops >= STOP_BUDGET) return { routes, capped: true, loops: false };
    const { ahead, picks, nodes } = todo.pop()!;
    const id = ahead.stop.node;
    if (id === null) continue;
    const { kind } = story.nodes[id];
    if (kind === "ending") {
      if (routes.length === ROUTE_CAP) return { routes, capped: true, loops: false };
      routes.push(routeOf(picks, nodes, id));
      continue;
    }
    for (const pick of waysOn(story, ahead.stop).reverse()) {
      const next = goOn(story, ahead, pick);
      todo.push({ ahead: next, picks: kind === "choice" ? [...picks, pick!] : picks, nodes: [...nodes, ...passed(next)] });
    }
  }
  return { routes, capped: false, loops: false };
}

/** The number of scenes, choices, endings and paths, and the length of the shortest and the longest path. */
export function storyStats(story: StoryBody, clips?: ClipMap | null, routeSet: RouteSet = enumerateRoutes(story, clips)): StoryStats {
  const kinds = Object.values(story.nodes).map((node) => (isExtension(node) ? "extension" : node.kind));
  const count = (kind: string) => kinds.filter((item) => item === kind).length;
  // a way that breaks off is none to measure a story by, and where it breaks off is no ending
  const setbacks = new Set(Object.keys(story.nodes).filter((id) => isSetback(story.nodes[id])));
  const whole = routeSet.routes.filter((route) => !setbacks.has(route.endingId));
  const seconds = whole.flatMap((route) => (route.seconds === null ? [] : [route.seconds]));
  const known = !routeSet.loops && seconds.length > 0 && seconds.length === whole.length;
  return {
    scenes: count("scene"),
    choices: count("choice"),
    branches: count("branch"),
    endings: count("ending") - setbacks.size,
    extensions: count("extension"),
    routes: routeSet.routes.length,
    routesCapped: routeSet.capped,
    loops: routeSet.loops,
    minSeconds: known ? Math.min(...seconds) : null,
    maxSeconds: known ? Math.max(...seconds) : null,
  };
}
