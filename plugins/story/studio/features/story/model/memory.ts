/**
 * What a story remembers, as people see and change it: "variables", conditions
 * and changes of the format, by readable names and in small steps. Pure.
 *
 * Names. The format gives a variable an id and nothing to call it by, but lets
 * tools keep what they like in `x` on any object. A thing's name is `x.name`,
 * what its values are called `x.values`: `{ "name": "Ticket", "values":
 * { "true": "still there", "false": "gone" } }`. So the names travel with the
 * story through import, export and the assistant's files. Anything else in `x`
 * stays; an `x` of another shape belongs to another tool and is left alone.
 *
 * Rules. The editors change one part of a condition or a list of changes and
 * keep every other part, `x` included, as the same object. A condition they
 * cannot show (`ruleParts` gives null) is only ever shown in words.
 */
import {
  LIMITS,
  TIMEOUT,
  links,
  pickText,
  type BranchNode,
  type Change,
  type ChoiceNode,
  type EndingNode,
  type Condition,
  type ExtensionNode,
  type Op,
  type SceneNode,
  type Story,
  type StoryNode,
  type Text,
  type Value,
  type Variable,
} from "../core/index.ts";

type Named = Pick<Story, "languages" | "variables">;

// ---------------------------------------------------------------- names

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is Text =>
  typeof value === "string" || (isRecord(value) && Object.values(value).every((item) => typeof item === "string"));

const variableOf = (story: Named, id: string): Variable | undefined =>
  story.variables && Object.hasOwn(story.variables, id) ? story.variables[id] : undefined;

/** An id as words, for a story from outside that has no names: "has_logbook" -> "has logbook". */
const words = (id: string): string => id.replaceAll("_", " ").trim();

export function thingName(story: Named, id: string): string {
  const { x } = variableOf(story, id) ?? {};
  const name = isRecord(x) && isText(x.name) ? pickText(x.name, story.languages.default).trim() : "";
  return name || words(id);
}

/** What a value is called in the story; null when nobody gave it a name. */
export function ownWord(story: Named, id: string, value: Value): string | null {
  const { x } = variableOf(story, id) ?? {};
  const values = isRecord(x) && isRecord(x.values) ? x.values : {};
  const word = Object.hasOwn(values, String(value)) ? values[String(value)] : undefined;
  return (isText(word) && pickText(word, story.languages.default).trim()) || null;
}

/** The name of a value; `yes` and `no` are what a thing that is there or not says without words of its own. */
export function valueName(story: Named, id: string, value: Value, plain: { yes: string; no: string }): string {
  if (typeof value === "number") return String(value);
  return ownWord(story, id, value) ?? (typeof value === "boolean" ? (value ? plain.yes : plain.no) : words(value));
}

/** Whether names can be written without touching something another tool keeps there. */
export function canName(variable: Variable): boolean {
  const { x } = variable;
  if (x === undefined) return true;
  return (
    isRecord(x) &&
    (x.name === undefined || isText(x.name)) &&
    (x.values === undefined || (isRecord(x.values) && Object.values(x.values).every(isText)))
  );
}

/** `old` with new words in the story's language; empty words take it away. */
function reword(story: Named, old: unknown, value: string): Text | undefined {
  if (isRecord(old)) return { ...(old as Record<string, string>), [story.languages.default]: value };
  return value === "" ? undefined : value;
}

function withX(variable: Variable, x: Record<string, unknown>): Variable {
  const kept = Object.fromEntries(Object.entries(x).filter(([, item]) => item !== undefined));
  const { x: _old, ...rest } = variable;
  return Object.keys(kept).length ? { ...rest, x: kept } : rest;
}

export function renamed(story: Named, variable: Variable, name: string): Variable {
  const x = isRecord(variable.x) ? variable.x : {};
  return withX(variable, { ...x, name: reword(story, x.name, name) });
}

export function withWord(story: Named, variable: Variable, value: Value, word: string): Variable {
  const x = isRecord(variable.x) ? variable.x : {};
  const old = isRecord(x.values) ? x.values : {};
  const values = Object.fromEntries(
    Object.entries({ ...old, [String(value)]: reword(story, old[String(value)], word) }).filter(([, item]) => item !== undefined),
  );
  return withX(variable, { ...x, values: Object.keys(values).length ? values : undefined });
}

// ---------------------------------------------------------------- things

/** The kinds in plain words: there or not, a number, one of a list. */
export const THING_KINDS = ["bool", "int", "enum"] as const;
export type ThingKind = (typeof THING_KINDS)[number];

/** A free id for something called `name`, for a program to read. People never see it. */
export function freeId(name: string, taken: (id: string) => boolean, letter: string): string {
  const latin = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "")
    .slice(0, 28)
    .replace(/_+$/, "");
  if (latin && !taken(latin)) return latin;
  for (let n = latin ? 2 : 1; ; n += 1) {
    const id = `${latin || letter}${latin ? "_" : ""}${n}`;
    if (!taken(id)) return id;
  }
}

/** A new thing to remember; `values` are the words of a list, at least two. */
export function newThing(story: Named, name: string, kind: ThingKind, values: readonly string[] = []): { id: string; variable: Variable } {
  const id = freeId(name, (value) => variableOf(story, value) !== undefined, "m");
  if (kind === "int") return { id, variable: renamed(story, { type: "int", initial: 0, min: 0, max: 10 }, name) };
  if (kind === "bool") return { id, variable: renamed(story, { type: "bool", initial: false }, name) };
  let variable: Variable = renamed(story, { type: "enum", initial: "", values: [] }, name);
  for (const word of values) variable = withValue(story, variable, word);
  return { id, variable: { ...variable, initial: variable.values![0] } };
}

/** A list with one more value. */
export function withValue(story: Named, variable: Variable, word: string): Variable {
  const values = variable.values ?? [];
  const id = freeId(word, (value) => values.includes(value), "v");
  return withWord(story, { ...variable, values: [...values, id] }, id, word);
}

export function withoutValue(story: Named, variable: Variable, value: string): Variable {
  return withWord(story, { ...variable, values: variable.values!.filter((item) => item !== value) }, value, "");
}

export const canAddThing = (story: Named): boolean => Object.keys(story.variables ?? {}).length < LIMITS.variables;
export const LIST_MAX = LIMITS.enumValues;

/** `from`, `to` and the start of a number, put right where they contradict each other: the one just typed wins. */
export function withRange(variable: Variable, field: "min" | "max" | "initial", value: number): Variable {
  const next = { ...variable, [field]: value } as Variable & { min: number; max: number; initial: number };
  if (field === "min") next.max = Math.min(Math.max(next.max, value), value + LIMITS.intSpan);
  if (field === "max") next.min = Math.max(Math.min(next.min, value), value - LIMITS.intSpan);
  next.initial = Math.max(next.min, Math.min(next.max, next.initial));
  return next;
}

export const thingOp = (id: string, variable: Variable | null): Op => ({ op: "setField", field: `variables.${id}`, value: variable });

// ---------------------------------------------------------------- where a thing is set and used

/** A place in the story that sets or asks for something: a scene, or a way on of a node (an option, "timeout", an outcome, a case). */
export interface Place {
  node: string;
  way?: string;
}

/** Every list of changes and every condition of a node, with where it stands. */
function rulesOf(
  id: string,
  node: StoryNode,
): { changes: Array<Place & { list: Change[] }>; conditions: Array<Place & { rule: Condition }> } {
  const changes: Array<Place & { list: Change[] }> = [];
  const conditions: Array<Place & { rule: Condition }> = [];
  const sets = (list: Change[] | undefined, way?: string) =>
    list?.length && changes.push(way === undefined ? { node: id, list } : { node: id, way, list });
  if (node.kind === "scene") sets((node as SceneNode).do);
  else if (node.kind === "choice") {
    const { options, timeout } = node as ChoiceNode;
    for (const option of options) {
      sets(option.do, option.id);
      if (option.if) conditions.push({ node: id, way: option.id, rule: option.if });
    }
    sets(timeout?.do, TIMEOUT);
  } else if (node.kind === "branch")
    (node as BranchNode).cases.forEach((item, index) => conditions.push({ node: id, way: String(index), rule: item.if }));
  else if (node.kind === "ending") {
    sets((node as EndingNode).do);
    (node as EndingNode).remarks?.forEach((remark) => remark.if && conditions.push({ node: id, rule: remark.if }));
  } else for (const [name, path] of Object.entries((node as ExtensionNode).outcomes)) sets(path.do, name);
  return { changes, conditions };
}

const target = (change: Change): string => (change.set ?? change.add)!;

function reads(rule: Condition, id: string): boolean {
  const parts = rule.all ?? rule.any ?? (rule.not ? [rule.not] : null);
  return parts ? parts.some((part) => reads(part, id)) : rule.var === id || rule.other === id;
}

const place = ({ node, way }: Place): Place => (way === undefined ? { node } : { node, way });

export interface Uses {
  set: Place[];
  used: Place[];
}

/** Where every thing is set and where it is used, in the order of the story. */
export function usesOf(story: Story): Record<string, Uses> {
  const ids = Object.keys(story.variables ?? {});
  const uses: Record<string, Uses> = Object.fromEntries(ids.map((id) => [id, { set: [], used: [] }]));
  for (const [node, item] of Object.entries(story.nodes)) {
    const { changes, conditions } = rulesOf(node, item);
    for (const at of changes) for (const id of new Set(at.list.map(target))) uses[id]?.set.push(place(at));
    for (const at of conditions) for (const id of ids) if (reads(at.rule, id)) uses[id].used.push(place(at));
  }
  return uses;
}

/** Whether a condition asks something of which `is` is true. */
const asksFor = (rule: Condition, is: (part: Condition) => boolean): boolean =>
  is(rule) || (rule.all ?? rule.any ?? (rule.not ? [rule.not] : [])).some((part) => asksFor(part, is));
const allConditions = (story: Story) => Object.entries(story.nodes).flatMap(([node, item]) => rulesOf(node, item).conditions);

/**
 * Where what one picks here counts later: every place behind it that asks whether it was picked, for a thing it changes, or for the scene that is seen
 * only by whoever picks it. In the order of the story; `way`: an option, or "timeout".
 */
export function laterOf(story: Story, node: string, way: string, conditions = allConditions(story)): Place[] {
  const choice = story.nodes[node] as ChoiceNode;
  const path = way === TIMEOUT ? choice.timeout : choice.options.find((one) => one.id === way);
  if (!path || !conditions.length) return [];
  const things = new Set((path.do ?? []).map(target));
  const into = Object.values(story.nodes).flatMap((one) => links(one).filter((link) => link.to === path.to));
  const scene = into.length === 1 && path.to !== story.start ? path.to : undefined;
  const found = conditions.filter(({ rule }) =>
    asksFor(
      rule,
      (one) =>
        one.picked === `${node}.${way}` ||
        (one.visited !== undefined && one.visited === scene) ||
        [one.var, one.other].some((id) => id !== undefined && things.has(id)),
    ),
  );
  if (!found.length) return [];
  const behind = new Set<string>();
  for (const waiting = [path.to]; waiting.length; ) {
    const id = waiting.pop();
    if (id === undefined || behind.has(id) || !Object.hasOwn(story.nodes, id)) continue;
    behind.add(id);
    for (const link of links(story.nodes[id])) if (link.to) waiting.push(link.to);
  }
  return found.filter((at) => behind.has(at.node)).map(place);
}
/** The same for every way out of every choice, by "c1.a"; those that count nowhere are left out. */
export function laterIn(story: Story): Record<string, Place[]> {
  const conditions = allConditions(story);
  if (!conditions.length) return {};
  return Object.fromEntries(
    Object.entries(story.nodes).flatMap(([id, node]) =>
      node.kind === "choice"
        ? [...(node as ChoiceNode).options.map((one) => one.id), TIMEOUT].flatMap((way) => {
            const at = laterOf(story, id, way, conditions);
            return at.length ? [[`${id}.${way}`, at] as const] : [];
          })
        : [],
    ),
  );
}
/** What conditions ask for without a name for it: an option that was picked, a scene that was seen; and where they do. */
export function deedsOf(story: Story): Array<{ of: Place; seen: boolean; used: Place[] }> {
  const found = new Map<string, { of: Place; seen: boolean; used: Place[] }>();
  for (const at of allConditions(story))
    asksFor(at.rule, ({ picked, visited }) => {
      const name = picked ?? visited;
      if (name === undefined) return false;
      const [node, way] = name.split(".");
      if (!Object.hasOwn(story.nodes, node)) return false;
      const one = found.get(name) ?? { of: place({ node, way }), seen: picked === undefined, used: [] };
      found.set(name, one);
      if (!one.used.some((other) => other.node === at.node && other.way === at.way)) one.used.push(place(at));
      return false;
    });
  return [...found.values()];
}

/** Whether a value of a list is still named somewhere: where the thing starts, in a rule or in a change. */
export function valueUsed(story: Story, id: string, value: string): boolean {
  if (variableOf(story, id)?.initial === value) return true;
  const asks = (rule: Condition): boolean =>
    (rule.all ?? rule.any ?? (rule.not ? [rule.not] : [])).some(asks) || (rule.var === id && rule.value === value);
  return Object.entries(story.nodes).some(([node, item]) => {
    const { changes, conditions } = rulesOf(node, item);
    return (
      changes.some(({ list }) => list.some((change) => change.set === id && change.to === value)) ||
      conditions.some(({ rule }) => asks(rule))
    );
  });
}

/** A condition without the parts that ask for `id`; null when nothing is left. */
export function withoutThing(rule: Condition, id: string): Condition | null {
  if (!reads(rule, id)) return rule;
  for (const how of ["all", "any"] as const) {
    const parts = rule[how]?.flatMap((part) => withoutThing(part, id) ?? []);
    if (parts) return parts.length ? { ...rule, [how]: parts } : null;
  }
  const inner = rule.not && withoutThing(rule.not, id);
  return inner ? { ...rule, not: inner } : null;
}

/** What goes with a thing when it is removed. */
export interface Removal {
  ops: Op[];
  /** Options that everybody could take then. */
  open: Place[];
  /** Cases of a branch that would ask for nothing: they are removed with their link. */
  gone: Place[];
  /** Rules that would ask for less. */
  less: Place[];
  /** Places that would not set anything there any more. */
  unset: Place[];
}

export function removal(story: Story, id: string): Removal {
  const out: Removal = { ops: [], open: [], gone: [], less: [], unset: [] };
  const rest = (list: Change[] | undefined): Change[] | null => {
    const kept = list?.filter((change) => target(change) !== id);
    return kept?.length ? kept : null;
  };
  for (const [node, item] of Object.entries(story.nodes)) {
    const { changes, conditions } = rulesOf(node, item);
    const lists = changes.filter(({ list }) => list.some((change) => target(change) === id));
    const rules = conditions.filter(({ rule }) => reads(rule, id));
    for (const at of lists) {
      out.unset.push(place(at));
      out.ops.push(changesOp(story, place(at), rest(at.list)));
    }
    if (item.kind === "branch" && rules.length) {
      const cases = (item as BranchNode).cases.flatMap((one, index) => {
        const rule = withoutThing(one.if, id);
        if (rule !== one.if) (rule ? out.less : out.gone).push({ node, way: String(index) });
        return rule ? [{ ...one, if: rule }] : [];
      });
      out.ops.push({ op: "setField", node, field: "cases", value: cases });
    } else if (item.kind === "ending" && rules.length) {
      // a sentence about something the story no longer remembers has nothing to stand on
      const remarks = (item as EndingNode).remarks!.flatMap((one) => {
        const rule = one.if && withoutThing(one.if, id);
        if (rule !== one.if) (rule ? out.less : out.gone).push({ node });
        return !one.if ? [one] : rule ? [{ ...one, if: rule }] : [];
      });
      out.ops.push({ op: "setField", node, field: "remarks", value: remarks.length ? remarks : null });
    } else {
      for (const { way, rule } of rules) {
        const left = withoutThing(rule, id);
        (left ? out.less : out.open).push({ node, way: way! });
        out.ops.push({ op: "setField", node, option: way!, field: "if", value: left });
      }
    }
  }
  out.ops.push(thingOp(id, null));
  return out;
}

// ---------------------------------------------------------------- conditions

/** One thing a condition asks, as the pickers show it. */
export type Part =
  | { kind: "thing"; id: string; is: NonNullable<Condition["is"]>; value: Value }
  | { kind: "seen"; node: string; not: boolean }
  | { kind: "picked"; pick: string; not: boolean };

const OPPOSITE = { "==": "!=", "!=": "==", "<": ">=", ">=": "<", ">": "<=", "<=": ">" } as const;

/** A part of a condition the pickers can show, else null: a comparison of two things, or parts inside parts. */
export function readPart(rule: Condition): Part | null {
  if (rule.not) {
    const inner = rule.not.x === undefined && !rule.not.not ? readPart(rule.not) : null;
    if (inner?.kind !== "thing") return inner && { ...inner, not: true };
    return typeof inner.value === "boolean" ? { ...inner, value: !inner.value } : { ...inner, is: OPPOSITE[inner.is] };
  }
  if (rule.visited !== undefined) return { kind: "seen", node: rule.visited, not: false };
  if (rule.picked !== undefined) return { kind: "picked", pick: rule.picked, not: false };
  if (rule.var === undefined || rule.is === undefined || rule.value === undefined) return null;
  // "is not there" and "is: no" are the same to a reader
  if (typeof rule.value === "boolean" && rule.is === "!=") return { kind: "thing", id: rule.var, is: "==", value: !rule.value };
  return { kind: "thing", id: rule.var, is: rule.is, value: rule.value };
}

/** The part as the format writes it, in place of `old` (whose `x` stays). */
export function writePart(part: Part, old?: Condition): Condition {
  const x = old?.x === undefined ? {} : { x: old.x };
  if (part.kind === "thing") return { var: part.id, is: part.is, value: part.value, ...x };
  const rule: Condition = part.kind === "seen" ? { visited: part.node } : { picked: part.pick };
  return part.not ? { not: rule, ...x } : { ...rule, ...x };
}

export interface RuleParts {
  how: "all" | "any";
  parts: Condition[];
}

/** The parts of a condition with one level of "all of" or "any of"; null when it is more than the pickers can show. */
export function ruleParts(rule: Condition | undefined): RuleParts | null {
  if (!rule) return { how: "all", parts: [] };
  const how = rule.any ? "any" : "all";
  const parts = rule[how] ?? [rule];
  return parts.every((part) => readPart(part)) ? { how, parts } : null;
}

/** The condition with these parts; null without any. Parts that were not touched are the same objects as before. */
export function withParts(rule: Condition | undefined, { how, parts }: RuleParts): Condition | null {
  if (!parts.length) return null;
  const x = rule && (rule.all || rule.any) ? rule.x : undefined;
  if (parts.length === 1 && x === undefined) return parts[0];
  return x === undefined ? { [how]: parts } : { [how]: parts, x };
}

/** The part a picker starts with for a thing: that it is there, or what it is not at the start. */
export function firstPart(id: string, variable: Variable): Part {
  const { type, initial } = variable;
  if (type === "bool") return { kind: "thing", id, is: "==", value: true };
  if (type === "int") return { kind: "thing", id, is: ">=", value: Math.min((initial as number) + 1, variable.max!) };
  return { kind: "thing", id, is: "==", value: variable.values!.find((value) => value !== initial) ?? initial };
}

/** Whether at least one other option is there for everybody: one has to be, and it can be the default. */
export function otherOpen(choice: ChoiceNode, option: string): string | null {
  return choice.options.find((item) => item.id !== option && item.if === undefined)?.id ?? null;
}

/** Sets an option's condition; the default moves to an option that stays open to everybody (the format asks for one). */
export function conditionOps(story: Story, node: string, option: string, rule: Condition | null): Op[] {
  const ops: Op[] = [{ op: "setField", node, option, field: "if", value: rule }];
  const choice = story.nodes[node] as ChoiceNode;
  const other = rule && choice.default === option ? otherOpen(choice, option) : null;
  if (other) ops.push({ op: "setDefault", node, option: other });
  return ops;
}

// ---------------------------------------------------------------- changes

/** The change a picker starts with for a thing. */
export function firstChange(id: string, variable: Variable): Change {
  if (variable.type === "int") return { add: id, by: 1 };
  if (variable.type === "bool") return { set: id, to: !variable.initial };
  return { set: id, to: (firstPart(id, variable) as Part & { kind: "thing" }).value };
}

/** `next` in place of `old`: the same marks (`once`, `x`) stay. */
export function replaced(old: Change, next: Change): Change {
  return { ...next, ...(old.once === undefined ? {} : { once: old.once }), ...(old.x === undefined ? {} : { x: old.x }) };
}

/** Sets the list of changes of a scene, an option, a time-out or an outcome. */
export function changesOp(story: Story, { node, way }: Place, list: Change[] | null): Op {
  if (way === undefined) return { op: "setField", node, field: "do", value: list };
  const found = story.nodes[node] as ChoiceNode | ExtensionNode;
  if (found.kind === "choice" && way !== TIMEOUT) return { op: "setField", node, option: way, field: "do", value: list };
  const put = (path: object): object => {
    const { do: _old, ...rest } = path as { do?: Change[] };
    return list ? { ...rest, do: list } : rest;
  };
  if (found.kind === "choice") return { op: "setField", node, field: "timeout", value: put((found as ChoiceNode).timeout!) };
  const { outcomes } = found as ExtensionNode;
  return { op: "setField", node, field: "outcomes", value: { ...outcomes, [way]: put(outcomes[way]) } };
}

// ---------------------------------------------------------------- cases of a branch

export function moveCaseOps(node: string, { cases }: BranchNode, index: number, delta: -1 | 1): Op[] {
  const to = index + delta;
  if (!cases[index] || !cases[to]) return [];
  const next = [...cases];
  [next[index], next[to]] = [next[to], next[index]];
  return [{ op: "setField", node, field: "cases", value: next }];
}

export function caseOps(node: string, { cases }: BranchNode, index: number, rule: Condition | null): Op[] {
  const next =
    rule === null
      ? cases.filter((_, at) => at !== index)
      : index < cases.length
      ? cases.map((item, at) => (at === index ? { ...item, if: rule } : item))
      : [...cases, { if: rule }];
  return [{ op: "setField", node, field: "cases", value: next }];
}

// ---------------------------------------------------------------- marks on the graph

/** The things a list of changes sets, by name and without doubles. */
export function setNames(story: Story, list: readonly Change[] | undefined): string[] {
  return [...new Set((list ?? []).map(target))].map((id) => thingName(story, id));
}

/** The things a condition asks for, by id. */
export function askedThings(story: Named, rule: Condition): string[] {
  return Object.keys(story.variables ?? {}).filter((id) => reads(rule, id));
}

/** The scenes a condition can ask for and the picks, in the order of the story: options, time-outs, outcomes. */
export function askable(story: Story): { scenes: string[]; picks: Array<{ node: string; ways: string[] }> } {
  const entries = Object.entries(story.nodes);
  return {
    scenes: entries.flatMap(([id, node]) => (node.kind === "scene" ? [id] : [])),
    picks: entries.flatMap(([id, node]) =>
      ["scene", "branch", "ending"].includes(node.kind) ? [] : [{ node: id, ways: links(node).map((link) => link.name!) }],
    ),
  };
}
