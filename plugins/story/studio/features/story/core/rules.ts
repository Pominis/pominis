/**
 * The rules of section 4 of the format that take no time: conditions, changes,
 * entering nodes, taking an option or an outcome. The player (playback.ts) adds
 * the clock, the checker (walk.ts) tries everything; neither has rules of its
 * own.
 *
 * Functions that change a state change the one they are given; `copyState`
 * first where the old one is still needed.
 */
import {
  LIMITS,
  TIMEOUT,
  type Change,
  type ChoiceNode,
  type ChoiceOption,
  type Condition,
  type ExtensionNode,
  type Path,
  type StoryBody,
  type Value,
  type Variable,
} from "./format.ts";
import { own } from "./json.ts";

export interface State {
  values: Record<string, Value>;
  /** Nodes entered so far. */
  visited: Set<string>;
  /** Everything ever taken: "c1.a", "c1.timeout", "m1.fail". */
  taken: Set<string>;
  /** `once` changes already used: the place of the list and the position in it. */
  used: Set<string>;
}

export interface ShownOption {
  option: ChoiceOption;
  /** Shown, but its condition is not met. */
  locked: boolean;
}

/** What happened on the way to the next stop, in order: a node entered, a skipped choice's option, a branch's case (null: `else`). */
export type Step =
  | { kind: "node"; node: string }
  | { kind: "only"; node: string; option: string }
  | { kind: "case"; node: string; case: number | null };

export interface Stop {
  /** The node that needs time or the viewer; null when the way ends before one. */
  node: string | null;
  /** The options on screen when `node` is a choice. */
  options: ShownOption[];
  steps: Step[];
  /** Why there is no node to stop at. `no_link`: an unfinished story. */
  problem?: { code: "instant_loop" | "no_option" | "no_link"; node: string };
}

export function copyState(state: State): State {
  return { values: { ...state.values }, visited: new Set(state.visited), taken: new Set(state.taken), used: new Set(state.used) };
}

/** Whether a value from the episode before may be taken over (`carry` "in" or "both"). */
function takesOver(variable: Variable, value: unknown): value is Value {
  if (variable.carry !== "in" && variable.carry !== "both") return false;
  if (variable.type === "bool") return typeof value === "boolean";
  if (variable.type === "int") return typeof value === "number" && Number.isInteger(value);
  return typeof value === "string" && variable.values!.includes(value);
}

function clamp(variable: Variable, value: Value): Value {
  return variable.type === "int" ? Math.max(variable.min!, Math.min(variable.max!, value as number)) : value;
}

/** The state at the start: `initial`, or the values handed in from the episode before. */
export function firstState(story: StoryBody, handed: Record<string, unknown> = {}): State {
  const values: Record<string, Value> = {};
  for (const [id, variable] of Object.entries(story.variables ?? {})) {
    const value = own(handed, id);
    values[id] = takesOver(variable, value) ? clamp(variable, value) : variable.initial;
  }
  return { values, visited: new Set(), taken: new Set(), used: new Set() };
}

export function judge(condition: Condition, state: State): boolean {
  if (condition.all) return condition.all.every((part) => judge(part, state));
  if (condition.any) return condition.any.some((part) => judge(part, state));
  if (condition.not) return !judge(condition.not, state);
  if (condition.visited !== undefined) return state.visited.has(condition.visited);
  if (condition.picked !== undefined) return state.taken.has(condition.picked);
  const left = state.values[condition.var!];
  const right = condition.other === undefined ? condition.value! : state.values[condition.other];
  switch (condition.is) {
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case "<":
      return left < right;
    case "<=":
      return left <= right;
    case ">":
      return left > right;
    default:
      return left >= right;
  }
}

/** Applies a `do` list in order; `place` tells its `once` marks from those of other lists. */
export function applyChanges(story: StoryBody, state: State, changes: Change[] | undefined, place: string): void {
  changes?.forEach((change, index) => {
    if (change.once) {
      const mark = `${place}#${index}`;
      if (state.used.has(mark)) return;
      state.used.add(mark);
    }
    const id = (change.set ?? change.add)!;
    const variable = own(story.variables ?? {}, id);
    if (!variable) return; // only in an unfinished story: the shape check names it
    const value = change.set === undefined ? (state.values[id] as number) + change.by! : change.to!;
    state.values[id] = clamp(variable, value);
  });
}

/** The options on screen: the ones that can be taken and the ones shown as locked. */
export function shownOptions(node: ChoiceNode, state: State): ShownOption[] {
  const shown: ShownOption[] = [];
  for (const option of node.options) {
    const locked = option.if !== undefined && !judge(option.if, state);
    if (!locked || option.otherwise === "locked") shown.push({ option, locked });
  }
  return shown;
}

export function hasTimer(node: ChoiceNode): boolean {
  return node.timer !== undefined;
}

/** Where taking `name` at a choice or an extension node leads; undefined for an unknown name. */
export function pathOf(node: ChoiceNode | ExtensionNode, name: string): Path | undefined {
  if (node.kind !== "choice") return own((node as ExtensionNode).outcomes, name);
  return name === TIMEOUT ? (node as ChoiceNode).timeout : (node as ChoiceNode).options.find((option) => option.id === name);
}

/** Records a pick, a time-out or an outcome and applies its `do`; returns the node it leads to. */
export function take(story: StoryBody, state: State, id: string, name: string): string | undefined {
  const path = pathOf(story.nodes[id] as ChoiceNode | ExtensionNode, name);
  state.taken.add(`${id}.${name}`);
  applyChanges(story, state, path?.do, `${id}.${name}`);
  return path?.to;
}

/**
 * Enters `to` and whatever follows it without taking time (branches and
 * skipped choices) until a node needs time or the viewer. A choice is skipped
 * when only one option would be shown, there is a timer and no `timeout`.
 * `onScene` gets the state just before a scene is entered: what a save holds;
 * and that in which an ending is reached: its remarks are judged in it.
 */
export function settle(story: StoryBody, state: State, to: string | undefined, onScene?: (before: State) => void): Stop {
  const steps: Step[] = [];
  const seen = new Set<string>();
  let looped: string | undefined;
  let id = to;
  const stopped = (code: "instant_loop" | "no_option" | "no_link", node: string): Stop => ({
    node: null,
    options: [],
    steps,
    problem: { code, node },
  });
  for (let instant = 0; ; ) {
    const node = id === undefined ? undefined : own(story.nodes, id);
    if (id === undefined || !node) return stopped("no_link", id ?? "");
    steps.push({ kind: "node", node: id });
    if (node.kind === "branch" || node.kind === "choice") {
      if (seen.has(id)) looped ??= id;
      seen.add(id);
    }
    if (node.kind === "branch") {
      const index = node.cases.findIndex((item) => judge(item.if, state));
      steps.push({ kind: "case", node: id, case: index < 0 ? null : index });
      state.visited.add(id);
      id = index < 0 ? node.else : node.cases[index].to;
    } else if (node.kind === "choice") {
      const options = shownOptions(node, state);
      if (options.every((item) => item.locked)) return stopped("no_option", id);
      if (options.length > 1 || !hasTimer(node) || node.timeout) {
        state.visited.add(id);
        return { node: id, options, steps };
      }
      const option = options[0].option.id;
      state.visited.add(id);
      steps.push({ kind: "only", node: id, option });
      id = take(story, state, id, option);
    } else {
      if (node.kind === "scene" || node.kind === "ending") onScene?.(copyState(state));
      state.visited.add(id);
      if (node.kind === "scene" || node.kind === "ending") applyChanges(story, state, node.do, id);
      return { node: id, options: [], steps };
    }
    instant += 1;
    if (instant > LIMITS.instantNodes) return stopped("instant_loop", looped ?? to!);
  }
}

/** What doing nothing takes at a choice: the default, else the time-out path; null when the choice waits. */
export function pickAtTimeUp(node: ChoiceNode): string | null {
  if (!hasTimer(node)) return null;
  return node.default ?? (node.timeout ? TIMEOUT : null);
}
