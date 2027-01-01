/**
 * The walk of section 7 of the format: every state a viewer can be in, found
 * by trying every option that can be taken, every time-out, every outcome, the
 * after part of every ending, and every value that can be handed in. The order
 * is always the same, so that a walk that stops at the limit stops at the same
 * state each time.
 *
 * Two states are the same when the node, the options that can be taken there
 * and everything a later condition or change can still depend on are the same.
 *
 * The story must have passed the shape check. Links may be missing or name no
 * node (an unfinished story in the Studio): such an open end is not a dead end.
 */
import {
  LIMITS,
  SILENCE,
  TIMEOUT,
  isExtension,
  isSetback,
  pickLanguage,
  pickText,
  type Change,
  type ChoiceNode,
  type Condition,
  type EndingNode,
  type Manifest,
  type SceneNode,
  type StoryBody,
  type StoryNode,
  type Text,
  type Value,
  type Variable,
} from "./format.ts";
import { finding, sortFindings, type Finding, type FindingCode } from "./findings.ts";
import { links } from "./graph.ts";
import { hasOwn, pointer } from "./json.ts";
import { linesOf, namesIn } from "./lines.ts";
import { copyState, firstState, judge, pickAtTimeUp, settle, take, type ShownOption, type State } from "./rules.ts";
import { sameEitherWay } from "./same.ts";

export interface Walk {
  findings: Finding[];
  states: number;
  /** False when the walk stopped at the limit. */
  complete: boolean;
}

/** What a node and everything behind it can still read: variables, visited nodes, taken options, used `once` marks. */
interface Live {
  values: string[];
  visited: string[];
  taken: string[];
  used: string[];
}

function reads(condition: Condition, into: Set<string>): void {
  for (const part of condition.all ?? condition.any ?? (condition.not ? [condition.not] : [])) reads(part, into);
  if (condition.var !== undefined) into.add(`v ${condition.var}`);
  if (condition.other !== undefined) into.add(`v ${condition.other}`);
  if (condition.visited !== undefined) into.add(`n ${condition.visited}`);
  if (condition.picked !== undefined) into.add(`t ${condition.picked}`);
}

/** Handed to the next episode. */
const handsOn = ({ carry }: Variable) => carry === "out" || carry === "both";

/** `ends`: also what an ending reads that leads nowhere else: the conditions of its remarks, and what it hands to the next episode. */
function liveAt(story: StoryBody, ends = false): Map<string, Live> {
  const live = new Map<string, Set<string>>();
  const before = new Map<string, string[]>();
  for (const [id, node] of Object.entries(story.nodes)) {
    const own = new Set<string>();
    const marks = (list: { once?: boolean }[] | undefined, place: string) =>
      list?.forEach((change, index) => change.once && own.add(`u ${place}#${index}`));
    if (node.kind === "scene" || node.kind === "ending") {
      marks(node.do, id);
      if (ends && node.kind === "ending" && !isSetback(node)) {
        for (const remark of node.remarks ?? []) if (remark.if) reads(remark.if, own);
        for (const [name, variable] of Object.entries(story.variables ?? {})) if (handsOn(variable)) own.add(`v ${name}`);
      }
    } else if (node.kind === "branch") for (const item of node.cases) reads(item.if, own);
    else if (node.kind === "choice") {
      for (const option of node.options) {
        if (option.if) reads(option.if, own);
        marks(option.do, `${id}.${option.id}`);
      }
      marks(node.timeout?.do, `${id}.${TIMEOUT}`);
    } else if (isExtension(node)) for (const [name, outcome] of Object.entries(node.outcomes)) marks(outcome.do, `${id}.${name}`);
    live.set(id, own);
    for (const { to } of links(node)) if (to !== undefined) before.set(to, [...(before.get(to) ?? []), id]);
  }
  const todo = [...live.keys()];
  while (todo.length) {
    const id = todo.pop()!;
    const own = live.get(id)!;
    for (const previous of before.get(id) ?? []) {
      const set = live.get(previous)!;
      const size = set.size;
      for (const item of own) set.add(item);
      if (set.size > size) todo.push(previous);
    }
  }
  const part = (set: Set<string>, letter: string) =>
    [...set]
      .filter((item) => item.startsWith(letter))
      .map((item) => item.slice(2))
      .sort();
  return new Map(
    [...live].map(([id, set]) => [
      id,
      { values: part(set, "v "), visited: part(set, "n "), taken: part(set, "t "), used: part(set, "u ") },
    ]),
  );
}

/** Names states so that two states of the same kind (see above) get the same name. */
export function stateNames(story: StoryBody): (id: string, state: State, options: readonly ShownOption[]) => string {
  return namesFrom(liveAt(story));
}

/**
 * What a state weighs in a walk: one; and where something behind its node still asks for more than fifty things, one more for every ten beyond.
 * A story of two hundred numbers that all count is done with sooner, before it takes the machine it is checked on; stories as people write
 * them weigh one a state.
 */
const weightAt = ({ values, visited, taken, used }: Live): number =>
  1 + Math.floor(Math.max(0, values.length + visited.length + taken.length + used.length - 50) / 10);

/** Only what can still be asked for; what else happened on the way is in no condition behind this node, and a walk keeps very many states. */
const lean = (state: State, { visited, taken, used }: Live): void => {
  state.visited = new Set(visited.filter((one) => state.visited.has(one)));
  state.taken = new Set(taken.filter((one) => state.taken.has(one)));
  state.used = new Set(used.filter((one) => state.used.has(one)));
};

function namesFrom(live: Map<string, Live>): (id: string, state: State, options: readonly ShownOption[]) => string {
  return (id, state, options) => {
    const { values, visited, taken, used } = live.get(id)!;
    let out = `${id}|`;
    for (const { option, locked } of options) if (!locked) out += `${option.id},`;
    out += "|";
    for (const item of values) out += `${String(state.values[item])},`;
    for (const item of visited) out += state.visited.has(item) ? "1" : "0";
    for (const item of taken) out += state.taken.has(item) ? "1" : "0";
    for (const item of used) out += state.used.has(item) ? "1" : "0";
    return out;
  };
}

/** Every combination of values that can be handed in and that the story can notice; `initial` comes first. */
function* starts(story: StoryBody, live: Live): Generator<Record<string, Value>> {
  yield {};
  const carried = Object.entries(story.variables ?? {}).filter(
    ([id, variable]) => (variable.carry === "in" || variable.carry === "both") && live.values.includes(id),
  );
  if (!carried.length) return;
  const choices = carried.map(([, variable]) => valuesOf(variable));
  const at = choices.map(() => 0);
  for (;;) {
    yield Object.fromEntries(carried.map(([id], index) => [id, choices[index][at[index]]]));
    let digit = at.length - 1;
    while (digit >= 0 && ++at[digit] === choices[digit].length) at[digit--] = 0;
    if (digit < 0) return;
  }
}

function valuesOf(variable: Variable): Value[] {
  if (variable.type === "bool") return [false, true];
  if (variable.type === "enum") return variable.values!;
  return Array.from({ length: variable.max! - variable.min! + 1 }, (_, index) => variable.min! + index);
}

/** Index of the state that every way without an ending leads to: an instant loop, a choice with nothing to take. */
export const STUCK = 0;
/** Not a state: nothing was reached, or what was reached is not known. */
const NONE = -1;

interface Pending {
  at: number;
  state: State;
  /** Options that can be taken, as judged on entering: judged again, a choice would see itself as visited. */
  open: string[];
}

/** Every state a viewer can be in, and what leads from it to which. */
export interface Paths {
  /** The node of each state; state 0 is none (`STUCK`). */
  nodeOf: string[];
  edges: Array<{ from: number; to: number; place: string }>;
  /** Where the edges of a state begin in `edges`, and where those of the next one do: they lie together, in the order of the story. */
  begins: number[];
  until: number[];
  /** With `ends`, at each ending: its remarks that are shown, and the values it hands on. */
  remarks: string[];
  handed: string[];
  /** What leads to each state. */
  back: ReadonlyArray<ReadonlyArray<{ from: number }>>;
  /** States from which something leads on that is not known: an open end, or beyond the limit. */
  loose: Set<number>;
  complete: boolean;
}

/** `ends`: two states are different, too, when an ending behind them says or hands on something else. */
export function walkPaths(story: StoryBody & { start: string }, limit: number, ends = false) {
  const live = liveAt(story, ends);
  const nameOf = namesFrom(live);

  const index = new Map<string, number>();
  const nodeOf = [""];
  const quiet = [NONE]; // the state that doing nothing leads to
  const back: Array<Array<{ from: number; byFallback: boolean }>> = [[]];
  const edges: Paths["edges"] = [];
  const [begins, until]: number[][] = [[0], [0]];
  const [remarks, handed]: string[][] = [[], []];
  const loose = new Set<number>();
  const goals = new Set<number>();
  const goalsByFallback = new Set<number>();
  /** Endings that are none of the setbacks. */
  const arrivals = new Set<number>();
  /** What is taken where nobody takes anything. */
  const unasked: Array<{ to: number; place: string }> = [];
  const first = new Set<number>();
  const queue: Array<Pending | null> = [];
  const urgent: Pending[] = []; // the way of doing nothing goes first, so that a limit does not hide it
  let head = 0;
  let complete = true;
  let weight = 0;

  /** Endings and what comes after them: a viewer can stop at any of it. */
  const over = new Set(Object.keys(story.nodes).filter((id) => story.nodes[id].kind === "ending"));
  for (const id of over) for (const { to } of links(story.nodes[id])) if (to !== undefined && hasOwn(story.nodes, to)) over.add(to);

  const entered = new Set<string>();
  const stoppedAt = new Set<string>();
  const taken = new Set<string>();
  const cases = new Set<string>();
  const instant = new Set<string>();
  const nothingToTake = new Set<string>();

  /** What lies behind `from` is not known (an open end, or beyond the limit), so nothing bad is said about it. */
  const unknown = (from: number): number => {
    if (from !== NONE) {
      goals.add(from);
      goalsByFallback.add(from);
      arrivals.add(from);
      loose.add(from);
    }
    return NONE;
  };

  /** Goes on from state `from` to node `to`, using up `state`; returns the state reached. */
  const go = (state: State, to: string | undefined, from: number, place: string, { byFallback = true, isQuiet = false } = {}): number => {
    let reached = state; // an ending is judged as it is reached, before it changes anything itself
    const stop = settle(story, state, to, ends ? (before) => (reached = before) : undefined);
    for (const step of stop.steps) {
      if (step.kind === "node") entered.add(step.node);
      else if (step.kind === "only") taken.add(`${step.node}.${step.option}`);
      else cases.add(`${step.node}#${step.case}`);
    }
    let target: number;
    if (stop.problem) {
      if (stop.problem.code === "no_link") return unknown(from);
      (stop.problem.code === "instant_loop" ? instant : nothingToTake).add(stop.problem.node);
      target = STUCK;
    } else {
      const id = stop.node!;
      stoppedAt.add(id);
      const open = stop.options.flatMap((item) => (item.locked ? [] : [item.option.id]));
      const node = story.nodes[id];
      const said = ends && node.kind === "ending" && !isSetback(node) ? remarksAt(node, reached) : null;
      const name = nameOf(id, state, stop.options) + (said === null ? "" : `|${said}`);
      const known = index.get(name);
      if (known === undefined && weight >= limit) {
        complete = false;
        return unknown(from);
      }
      target = known ?? nodeOf.length;
      if (known === undefined) {
        index.set(name, target);
        weight += weightAt(live.get(id)!);
        lean(state, live.get(id)!);
        nodeOf.push(id);
        quiet.push(NONE);
        back.push([]);
        if (said !== null) {
          remarks[target] = said;
          handed[target] = out.map((one) => String(state.values[one])).join();
        }
        (isQuiet ? urgent : queue).push({ at: target, state, open });
      }
    }
    if (from !== NONE) {
      back[target].push({ from, byFallback });
      edges.push({ from, to: target, place });
    } else first.add(target);
    return target;
  };

  const expand = (pending: Pending): void => {
    begins[pending.at] = edges.length;
    goAhead(pending);
    until[pending.at] = edges.length;
  };
  const goAhead = ({ at, state, open }: Pending): void => {
    const id = nodeOf[at];
    const node = story.nodes[id];
    const place = `/nodes/${id}`;
    if (over.has(id)) {
      goals.add(at);
      goalsByFallback.add(at);
    }
    if (node.kind === "scene") {
      quiet[at] = go(state, node.next, at, `${place}/next`, { isQuiet: true });
      return;
    }
    if (node.kind === "ending") {
      if (!isSetback(node)) arrivals.add(at);
      if (node.after !== undefined) go(state, node.after, at, `${place}/after`);
      return;
    }
    const follow = (name: string, from: string, isQuiet: boolean, byFallback = true): void => {
      const copy = copyState(state);
      taken.add(`${id}.${name}`);
      const reached = go(copy, take(story, copy, id, name), at, from, { byFallback, isQuiet });
      if (isQuiet) quiet[at] = reached;
      if (isQuiet || (isExtension(node) && byFallback)) unasked.push({ to: reached, place: from });
    };
    if (isExtension(node)) {
      for (const [name, outcome] of Object.entries(node.outcomes)) {
        const byFallback = name === node.fallback.outcome;
        if (outcome.to !== undefined) follow(name, pointer(`${place}/outcomes`, name), false, byFallback);
      }
      return;
    }
    const choice = node as ChoiceNode;
    const atTimeUp = pickAtTimeUp(choice);
    choice.options.forEach((option, position) => {
      if (open.includes(option.id)) follow(option.id, `${place}/options/${position}`, option.id === atTimeUp);
    });
    if (choice.timeout) follow(TIMEOUT, `${place}/timeout`, atTimeUp === TIMEOUT);
  };

  const out = Object.entries(story.variables ?? {}).flatMap(([id, variable]) => (handsOn(variable) ? [id] : []));
  let tries = 0;
  for (const handed of starts(story, live.get(story.start)!)) {
    tries += 1;
    if (tries > limit) complete = false;
    if (!complete) break;
    go(firstState(story, handed), story.start, NONE, "/start", { isQuiet: true });
    while (urgent.length || head < queue.length) {
      if (urgent.length) expand(urgent.pop()!);
      else {
        const next = queue[head]!;
        queue[head] = null; // a walked state is not needed again, and there can be very many
        head += 1;
        expand(next);
      }
    }
    head = queue.length = 0;
  }
  return {
    nodeOf,
    edges,
    begins,
    until,
    remarks,
    handed,
    loose,
    complete,
    states: index.size,
    quiet,
    back,
    goals,
    goalsByFallback,
    arrivals,
    unasked,
    first,
    over,
    entered,
    stoppedAt,
    taken,
    cases,
    instant,
    nothingToTake,
  };
}

/** Which remarks are shown at an ending that is reached in this state, by their positions. */
const remarksAt = ({ remarks = [] }: EndingNode, state: State): string =>
  remarks
    .flatMap((remark, index) => (!remark.if || judge(remark.if, state) ? [index] : []))
    .slice(0, LIMITS.remarksShown)
    .join();

/** Tries every state a viewer can be in (section 7 of the format): { findings, states, complete }. The story must have passed `checkShape`. Stops after `limit` states and reports that. */
export function walkStory(story: StoryBody, limit: number = LIMITS.states): Walk {
  if (!hasStart(story)) return { findings: [], states: 0, complete: true };
  const paths = walkPaths(story, limit);
  const { nodeOf, quiet, back, edges, goals, goalsByFallback, arrivals, unasked, first, over, complete } = paths;
  const { entered, stoppedAt, taken, cases, instant, nothingToTake } = paths;

  const findings: Finding[] = [];
  const say = (level: "error" | "warning", code: Finding["code"], place: string, params?: Record<string, unknown>, fix?: Finding["fix"]) =>
    findings.push(finding(story, level, code, place, params, fix));

  /** The states from which there is a way to one of `targets`. */
  const before = (targets: Set<number>, onlyFallback: boolean): Set<number> => {
    const good = new Set(targets);
    const todo = [...targets];
    while (todo.length) {
      for (const { from, byFallback } of back[todo.pop()!]) {
        if (good.has(from) || (onlyFallback && !byFallback)) continue;
        good.add(from);
        todo.push(from);
      }
    }
    return good;
  };
  /** The places where the way to one of `targets` is lost. */
  const lost = (targets: Set<number>, onlyFallback: boolean): Set<string> => {
    const good = before(targets, onlyFallback);
    const places = new Set(
      edges.filter(({ from, to }) => good.has(from) && !good.has(to) && !over.has(nodeOf[from])).map(({ place }) => place),
    );
    if ([...first].some((state) => !good.has(state))) places.add("/start");
    return places;
  };
  const dead = lost(goals, false);
  for (const place of dead) say("error", "dead_end", place);
  for (const place of lost(goalsByFallback, true)) if (!dead.has(place)) say("error", "dead_end_fallback", place);
  for (const id of quietLoops(quiet, first).map((state) => nodeOf[state])) say("error", "never_ends", `/nodes/${id}`);
  for (const id of instant) say("error", "instant_loop", `/nodes/${id}`);
  for (const id of nothingToTake) say("error", "no_option", `/nodes/${id}`);

  const changed = (inside: boolean) =>
    new Set(
      Object.entries(story.nodes)
        .filter(([id, { kind }]) => (over.has(id) && kind !== "ending") === inside) // an ending is reached by everybody, what comes after it is not
        .flatMap(([, node]) => changesOf(node).map((change) => change.set ?? change.add)),
    );
  const [during, afterwards] = [changed(false), changed(true)];
  for (const [id, variable] of Object.entries(story.variables ?? {})) {
    if (handsOn(variable) && afterwards.has(id) && !during.has(id)) say("warning", "after_only", `/variables/${id}`, { name: id });
  }

  const walls = new Set<string>();
  for (const { to, place } of unasked) {
    let at = to;
    for (const met = new Set<number>(); at > STUCK && story.nodes[nodeOf[at]].kind === "scene" && !met.has(at); at = quiet[at]) met.add(at);
    if (at > STUCK && isSetback(story.nodes[nodeOf[at]])) walls.add(place);
  }
  for (const place of walls) say("warning", "setback_by_default", place);
  // whoever is sent back needs a way that is none of the setbacks; places without any end are said above
  const arrive = before(arrivals, false);
  const caught = new Set([...before(goals, false)].filter((at) => !arrive.has(at)));
  if ([...first].some((at) => caught.has(at))) say("warning", "setback_only", "/start");
  else
    for (const id of new Set([...caught].map((at) => nodeOf[at])))
      if (story.nodes[id].kind === "choice") say("warning", "setback_only", `/nodes/${id}`);

  if (!complete) say("warning", "not_fully_checked", "", { limit });
  else {
    let same = sameEitherWay(story, paths);
    if (same.length && endsDiffer(story)) same = sameEitherWay(story, walkPaths(story, limit, true));
    for (const id of same) say("warning", "same_either_way", `/nodes/${id}`);
    for (const [id, node] of Object.entries(story.nodes)) {
      const place = `/nodes/${id}`;
      if (!entered.has(id)) {
        say("warning", node.kind === "ending" ? "ending_unreachable" : "never_shown", place);
        continue; // its options and cases need no finding of their own
      }
      if (node.kind === "choice") {
        if (!stoppedAt.has(id) && !nothingToTake.has(id)) say("warning", "always_skipped", place);
        (node as ChoiceNode).options.forEach((option, position) => {
          if (!taken.has(`${id}.${option.id}`)) say("warning", "never_available", `${place}/options/${position}`);
        });
      } else if (node.kind === "branch") {
        node.cases.forEach((_, position) => {
          const at = `${place}/cases/${position}`;
          if (!cases.has(`${id}#${position}`)) say("warning", "never_taken", at, { number: position + 1 }, [{ op: "remove", path: at }]);
        });
      }
    }
  }
  return { findings: sortFindings(findings), states: paths.states, complete };
}

/** Whether what an ending says or hands on can depend on the way there. */
const endsDiffer = (story: StoryBody): boolean =>
  Object.values(story.variables ?? {}).some(handsOn) ||
  Object.values(story.nodes).some((node) => node.kind === "ending" && node.remarks?.some((remark) => remark.if));

/** Whether there is a node it starts with. */
export const hasStart = (story: StoryBody): story is StoryBody & { start: string } =>
  story.start !== undefined && hasOwn(story.nodes, story.start);

/** Every change a node can make. */
function changesOf(node: StoryNode): Change[] {
  if (node.kind === "scene" || node.kind === "ending") return node.do ?? [];
  if (node.kind === "choice") return [...(node as ChoiceNode).options, (node as ChoiceNode).timeout].flatMap((path) => path?.do ?? []);
  return isExtension(node) ? Object.values(node.outcomes).flatMap((path) => path.do ?? []) : [];
}

/** The states in which doing nothing closes a circle, one per circle. */
function quietLoops(quiet: readonly number[], first: ReadonlySet<number>): number[] {
  const loops: number[] = [];
  const run = quiet.map(() => 0);
  let runs = 0;
  for (const start of first) {
    runs += 1;
    let at = start;
    while (at > STUCK && run[at] === 0) {
      run[at] = runs;
      at = quiet[at];
    }
    if (at > STUCK && run[at] === runs) loops.push(at);
  }
  return loops;
}

/** A story with what its package holds; of pictures, sounds and music only what the checks below read. */
type Packed = StoryBody & Pick<Manifest, "clips" | "notes"> & { pictures?: Comes; sounds?: Comes; music?: Record<string, unknown> };
type Comes = Record<string, readonly { from?: number }[]>;

/** Media that a story uses and its package does not contain. None of it stops a viewer. */
export function packageGaps(story: Packed): Finding[] {
  return sortFindings([
    ...textGaps(story),
    ...captionGaps(story),
    ...lineGaps(story, "pictures", "picture_unused"),
    ...lineGaps(story, "sounds", "sound_unused"),
    ...musicGaps(story),
    ...(story.notes !== undefined && story.credits?.remix !== true ? [finding(story, "warning", "notes_closed", "/notes")] : []),
  ]);
}

/** `text_gap`: a language the story offers, in which some of what a viewer reads or picks is missing; said once for each, at the first place. */
function textGaps(story: Packed): Finding[] {
  const primary = (tag: string) => tag.toLowerCase().split("-")[0];
  const others = (story.languages.text ?? []).filter((tag) => primary(tag) !== primary(story.languages.default));
  if (!others.length) return [];
  const texts = Object.entries(story.nodes).flatMap(([id, node]): [string, Text | undefined][] => {
    const at = pointer("/nodes", id);
    if (node.kind === "scene") return [[`${at}/text`, (node as SceneNode).text]];
    if (node.kind === "ending")
      return [
        [`${at}/title`, (node as EndingNode).title],
        [`${at}/summary`, (node as EndingNode).summary],
      ];
    if (node.kind !== "choice") return [];
    const { prompt, options } = node as ChoiceNode;
    return [
      [`${at}/prompt`, prompt],
      ...options.map((option, index): [string, Text | undefined] => [`${at}/options/${index}/label`, option.label]),
    ];
  });
  const says = (text: Text | undefined, tag?: string) => pickText(text, story.languages.default, tag).trim() !== "";
  const lacks = (text: Text | undefined, tag: string) =>
    says(text) && (pickLanguage(text, story.languages.default, tag) === story.languages.default || !says(text, tag));
  return others.flatMap((language) => {
    const missing = texts.filter(([, text]) => lacks(text, language));
    return missing.length ? [finding(story, "warning", "text_gap", missing[0][0], { language, count: missing.length })] : [];
  });
}

/** `picture_unused`, `sound_unused`: a language in which the scene has too few lines for it to come. */
function lineGaps(story: Packed, what: "pictures" | "sounds", code: FindingCode): Finding[] {
  const findings: Finding[] = [];
  for (const [id, list] of Object.entries(story[what] ?? {})) {
    const { text } = story.nodes[id] as SceneNode;
    const texts = typeof text === "object" ? Object.entries(text) : [[story.languages.default, text ?? ""]];
    for (const [language, words] of texts) {
      const lines = Math.max(1, linesOf(words).length);
      const index = list.findIndex((item) => (item.from ?? 1) > lines);
      if (index >= 0)
        findings.push(finding(story, "warning", code, `${pointer(`/${what}`, id)}/${index}`, { language, from: list[index].from, lines }));
    }
  }
  return findings;
}

/** `music_missing`: a name without a sound, which stays silent. Only in a package with music: before that every name is a plan. */
function musicGaps(story: Packed): Finding[] {
  return Object.entries(story.nodes).flatMap(([id, node]) => {
    const name = node.kind === "scene" ? node.music : undefined;
    if (!story.music || name === undefined || name === SILENCE || hasOwn(story.music, name)) return [];
    return [finding(story, "warning", "music_missing", `${pointer("/nodes", id)}/music`, { music: name })];
  });
}

/** `caption_gap`: a language that some clips have is missing in another. `caption_none`: no clip has any, and in this one somebody speaks. */
function captionGaps(story: Packed): Finding[] {
  const clips = Object.entries(story.clips ?? {});
  const languages = new Set(clips.flatMap(([, clip]) => Object.keys(clip.captions ?? {})));
  const findings: Finding[] = [];
  for (const [id, clip] of clips) {
    const node = story.nodes[id];
    const text = node?.kind === "scene" ? (node as SceneNode).text : undefined;
    if (
      !languages.size &&
      Object.values(typeof text === "object" ? text : { text: text ?? "" }).some((words) =>
        linesOf(words, namesIn(story)).some((line) => line.name !== ""),
      )
    ) {
      findings.push(finding(story, "warning", "caption_none", pointer("/clips", id)));
    }
    for (const language of languages) {
      if (!hasOwn(clip.captions ?? {}, language)) {
        findings.push(finding(story, "warning", "caption_gap", `${pointer("/clips", id)}/captions`, { language }));
      }
    }
  }
  return findings;
}
