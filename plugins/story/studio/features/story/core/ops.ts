/**
 * Story operations: one vocabulary for the UI, the command line and
 * the assistant.
 *
 * - `parseOp` checks the fields of an operation (error `op_invalid` / `op_unknown`
 *   with params.path and params.reason).
 * - `applyOp` is pure: it returns a new story or an error, and never changes what
 *   it was given. What it writes is checked by the same rules that open a
 *   document, so an operation cannot leave a story that does not open.
 * - `undoOps(before, after)` gives the operations that turn `after` back into
 *   `before`, exactly; `invertOp` does so for one operation.
 *
 * Links in add operations and in `setField` may name nodes that do not exist
 * yet, so a batch can create nodes in any order; `connect` and `setDefault` ask
 * for an existing target. The checker names links that lead nowhere.
 *
 * Play-test marks: after every operation except `init` and `replace`, a mark is
 * dropped when the route with that key changed: it is gone, it is new, or a
 * node on it differs in any field. This is how `route_untested` knows that the
 * story changed on that route.
 */
import type { SceneCut } from "./cut.ts";
import { LIMITS, MESSAGE } from "./format.ts";
import { links } from "./graph.ts";
import { cloneJson, compareText, deepEqual, hasOwn, isFiniteNumber, isObject, own, pointer, unstorable } from "./json.ts";
import { ROUTE_KEY_PATTERN, TIMESTAMP_PATTERN, openStory, problemsAt } from "./project.ts";
import { routeSteps } from "./routes.ts";
import { ID_PATTERN, fieldsOf } from "./shape.ts";
import {
  OPTION_IDS,
  emptyStory,
  type Aspect,
  type ChoiceNode,
  type ChoiceOption,
  type ClipBinding,
  type JsonObject,
  type CoverRef,
  type PictureRef,
  type Point,
  type SceneSource,
  type SoundRef,
  type Story,
  type StoryNode,
  type SubtitleFile,
  type Text,
} from "./types.ts";
import { shortId } from "./upgrade.ts";

export interface InitOp {
  op: "init";
  series: { id?: string; title: string };
  episode: { id?: string; title: string; number?: number; aspect?: Aspect };
}
/** Any node of the format, with all its fields. `clip`: where its clip comes from. */
export interface AddNodeOp {
  op: "addNode";
  id?: string;
  node: StoryNode;
  clip?: ClipBinding;
  at?: Point;
}
/** Short forms of `addNode`. */
export interface AddSceneOp {
  op: "addScene";
  id?: string;
  title?: Text;
  text?: Text;
  source?: SceneSource | null;
  next?: string;
  at?: Point;
}
export interface NewOption {
  id?: string;
  label?: Text;
  to?: string;
}
export interface AddChoiceOp {
  op: "addChoice";
  id?: string;
  title?: Text;
  prompt?: Text;
  timer?: number;
  default?: string;
  options?: NewOption[];
  at?: Point;
}
export interface AddEndingOp {
  op: "addEnding";
  id?: string;
  title?: Text;
  hidden?: boolean;
  at?: Point;
}
export interface RemoveNodeOp {
  op: "removeNode";
  id: string;
}
/**
 * Sets one field of a node, of an option of a choice, or of the story (see
 * STORY_FIELDS). `value: null` removes it. Scenes also take `captions`, which
 * the Studio keeps with the clip.
 */
export interface SetFieldOp {
  op: "setField";
  node?: string;
  option?: string;
  field: string;
  value: unknown;
}
/**
 * `option` tells which link of the node is meant: an option id or "timeout" of
 * a choice, the position of a case or "else" of a branch, an outcome of an
 * extension node. A scene and an ending have one link and take none.
 */
export interface ConnectOp {
  op: "connect";
  from: string;
  option?: string;
  to: string;
}
export interface DisconnectOp {
  op: "disconnect";
  from: string;
  option?: string;
}
export interface AddOptionOp {
  op: "addOption";
  node: string;
  option?: string;
  label?: Text;
  to?: string;
  index?: number;
}
export interface RemoveOptionOp {
  op: "removeOption";
  node: string;
  option: string;
}
export interface SetDefaultOp {
  op: "setDefault";
  node: string;
  option: string | null;
}
export interface MoveNodesOp {
  op: "moveNodes";
  positions: Record<string, Point | null>;
}
export interface BindSceneOp {
  op: "bindScene";
  node: string;
  source: SceneSource | null;
  /** What is laid aside with it; absent: what lies there stays. */
  aside?: SceneSource | null;
}
/** The scene as it was cut and drawn; null: a viewer sees its pictures. */
export interface SetCutOp {
  op: "setCut";
  node: string;
  cut: SceneCut | null;
}
/**
 * One language's subtitle file of a scene; null takes it away (nothing happens
 * when there is none). One language at a time, so that a change made
 * elsewhere to another language survives a replay or an undo.
 */
export interface SetSubtitleOp {
  op: "setSubtitle";
  node: string;
  language: string;
  value: SubtitleFile | null;
}
/** The pictures of a scene, all at once: their lines depend on each other. For a message: the face of who writes it. */
export interface SetPicturesOp {
  op: "setPictures";
  node: string;
  pictures: PictureRef[] | null;
}
/** The sounds over the pictures of a scene, all at once. */
export interface SetSoundsOp {
  op: "setSounds";
  node: string;
  sounds: SoundRef[] | null;
}
/** The sound that says a line of a scene told in pictures: the line as it is written, in that language; null takes it away. */
export interface SetVoiceOp {
  op: "setVoice";
  node: string;
  language: string;
  words: string;
  item: string | null;
}
/** The sound behind a name of music; null takes it away. Which scene plays it is the scene's field `music`. */
export interface SetMusicOp {
  op: "setMusic";
  music: string;
  item: string | null;
}
/** The cover of the episode; null: what the start shows. */
export interface SetCoverOp {
  op: "setCover";
  cover: CoverRef | null;
}
/** The items that stay as quiet as they are, all of them. */
export interface SetQuietOp {
  op: "setQuiet";
  items: string[] | null;
}
export interface MarkRouteTestedOp {
  op: "markRouteTested";
  route: string;
  at: string | null;
}
export interface ReplaceOp {
  op: "replace";
  story: unknown;
}

export type Op =
  | InitOp
  | AddNodeOp
  | AddSceneOp
  | AddChoiceOp
  | AddEndingOp
  | RemoveNodeOp
  | SetFieldOp
  | ConnectOp
  | DisconnectOp
  | AddOptionOp
  | RemoveOptionOp
  | SetDefaultOp
  | MoveNodesOp
  | BindSceneOp
  | SetCutOp
  | SetSubtitleOp
  | SetPicturesOp
  | SetSoundsOp
  | SetVoiceOp
  | SetMusicOp
  | SetCoverOp
  | SetQuietOp
  | MarkRouteTestedOp
  | ReplaceOp;

export type OpName = Op["op"];

/**
 * The fields of each operation. "!" marks a required one, "?" one that may be
 * null; everywhere else null counts as left out. `any` is checked later, with
 * the story it is written to.
 */
const OP_FIELDS: Record<OpName, Record<string, string>> = {
  init: { series: "object!", episode: "object!" },
  addNode: { id: "string", node: "object!", clip: "object", at: "object" },
  addScene: { id: "string", title: "any", text: "any", source: "object", next: "string", at: "object" },
  addChoice: { id: "string", title: "any", prompt: "any", timer: "any", default: "string", options: "list", at: "object" },
  addEnding: { id: "string", title: "any", hidden: "any", at: "object" },
  removeNode: { id: "string!" },
  setField: { node: "string", option: "string", field: "string!", value: "any?!" },
  connect: { from: "string!", option: "string", to: "string!" },
  disconnect: { from: "string!", option: "string" },
  addOption: { node: "string!", option: "string", label: "any", to: "string", index: "integer" },
  removeOption: { node: "string!", option: "string!" },
  setDefault: { node: "string!", option: "string?!" },
  moveNodes: { positions: "object!" },
  bindScene: { node: "string!", source: "object?!", aside: "object?" },
  setCut: { node: "string!", cut: "object?!" },
  setSubtitle: { node: "string!", language: "string!", value: "object?!" },
  setPictures: { node: "string!", pictures: "list?!" },
  setSounds: { node: "string!", sounds: "list?!" },
  setVoice: { node: "string!", language: "string!", words: "string!", item: "string?!" },
  setMusic: { music: "string!", item: "string?!" },
  setCover: { cover: "object?!" },
  setQuiet: { items: "list?!" },
  markRouteTested: { route: "string!", at: "string?!" },
  replace: { story: "any?!" },
};

export const OP_NAMES = Object.keys(OP_FIELDS) as OpName[];

export const OP_ERROR_CODES = [
  "op_invalid",
  "op_unknown",
  "story_missing",
  "story_exists",
  "story_invalid",
  "node_exists",
  "node_missing",
  "node_kind",
  "option_missing",
  "option_exists",
  "options_full",
  "id_invalid",
  "field_unknown",
  "link_missing",
  "route_unknown",
  "too_many_nodes",
] as const;
export type OpErrorCode = (typeof OP_ERROR_CODES)[number];

export interface OpError {
  code: OpErrorCode;
  params: Record<string, unknown>;
  /** Position of the failing operation in a batch. */
  index?: number;
}

type Failed = { ok: false; error: OpError };
export type OpResult = { ok: true; story: Story | null } | Failed;
export type ParseOpResult = { ok: true; op: Op } | Failed;
export type InvertResult = { ok: true; ops: Op[] } | Failed;

/** Fields of the story `setField` can set without a node; "variables.<id>" sets or removes one variable. */
export const STORY_FIELDS = [
  "start",
  "people",
  "series",
  "series.title",
  "episode.title",
  "episode.number",
  "episode.aspect",
  "episode.synopsis",
  "episode.genre",
  "episode.next",
  "languages.default",
  "languages.text",
  "credits.author",
  "credits.url",
  "credits.remix",
  "credits.license",
  "credits.ai",
  "url",
] as const;
const VARIABLES = "variables.";

// ---------------------------------------------------------------- parsing

function opError(code: OpErrorCode, params: Record<string, unknown> = {}): Failed {
  return { ok: false, error: { code, params } };
}

function invalid(path: string, reason: string): Failed {
  return opError("op_invalid", { path, reason });
}

function fits(value: unknown, type: string): boolean {
  if (type === "any") return true;
  if (type === "object") return isObject(value);
  if (type === "list") return Array.isArray(value);
  if (type === "integer") return isFiniteNumber(value) && Number.isInteger(value);
  return typeof value === "string";
}

/** Checks the fields of one operation. Never throws. The operation it returns shares nothing with `raw`. */
export function parseOp(raw: unknown): ParseOpResult {
  if (!isObject(raw)) return invalid("", "type");
  const broken = unstorable(raw)
    .map(({ place, broken: what }) => ({ path: place, reason: what === "text" ? "encoding" : "type" }))
    .sort((a, b) => compareText(a.path, b.path));
  if (broken.length) return opError("op_invalid", broken[0]);
  if (raw.op === undefined) return invalid("/op", "required");
  if (typeof raw.op !== "string") return invalid("/op", "type");
  if (!hasOwn(OP_FIELDS, raw.op)) return opError("op_unknown", { op: raw.op });
  const fields = OP_FIELDS[raw.op as OpName];
  const unknown = Object.keys(raw)
    .filter((key) => key !== "op" && !hasOwn(fields, key))
    .sort(compareText);
  if (unknown.length) return invalid(pointer("", unknown[0]), "unknown_key");
  const op: JsonObject = { op: raw.op };
  for (const [key, rule] of Object.entries(fields)) {
    const value = raw[key];
    const [type] = rule.split(/[?!]/);
    if (value === undefined || (value === null && !rule.includes("?"))) {
      if (rule.endsWith("!")) return invalid(`/${key}`, value === undefined ? "required" : "type");
      continue;
    }
    if (value !== null && !fits(value, type)) return invalid(`/${key}`, "type");
    op[key] = cloneJson(value);
  }
  if (op.op === "markRouteTested") {
    if (!ROUTE_KEY_PATTERN.test(op.route as string)) return invalid("/route", "pattern");
    if (op.at !== null && !TIMESTAMP_PATTERN.test(op.at as string)) return invalid("/at", "pattern");
  }
  return { ok: true, op: op as unknown as Op };
}

/** Parses a batch; the error carries the index of the first bad operation. */
export function parseOps(raw: unknown): { ok: true; ops: Op[] } | Failed {
  if (!Array.isArray(raw)) return invalid("", "type");
  const ops: Op[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const parsed = parseOp(raw[index]);
    if (!parsed.ok) return { ok: false, error: { ...parsed.error, index } };
    ops.push(parsed.op);
  }
  return { ok: true, ops };
}

/** Fills the series / episode ids an `init` may leave out, from UUIDs; every other operation is returned as is. */
export function completeOp(op: Op, newId: () => string): Op {
  if (op.op !== "init") return op;
  const fresh = () => shortId(newId()) as string;
  return { ...op, series: { ...op.series, id: op.series.id ?? fresh() }, episode: { ...op.episode, id: op.episode.id ?? fresh() } };
}

const PREFIX: Record<string, string> = { scene: "s", choice: "c", branch: "b", ending: "e" };

/** The first free id `<letter><n>` for a node of this kind: s1, c1, b1, e1, and x1 for extension nodes. */
export function nextNodeId(story: Story, kind: string): string {
  for (let n = 1; ; n += 1) {
    const id = `${PREFIX[kind] ?? "x"}${n}`;
    if (!hasOwn(story.nodes, id)) return id;
  }
}

// ---------------------------------------------------------------- applying

/** Shallow copy whose maps may be modified without touching the original. */
function copyStory(story: Story): Story {
  const { clips, layout, playtest } = story.studio;
  return {
    ...story,
    nodes: { ...story.nodes },
    studio: { ...story.studio, clips: { ...clips }, layout: { ...layout }, playtest: { ...playtest, routes: { ...playtest.routes } } },
  };
}

function withField<T extends object>(value: T, field: string, item: unknown): T {
  const out = { ...value } as Record<string, unknown>;
  if (item === null || item === undefined) delete out[field];
  else out[field] = item;
  return out as T;
}

/** A copy of `value` with `item` at a JSON Pointer; null or undefined removes what is there. */
function withAt<T>(value: T, path: string, item: unknown): T {
  const [key, ...rest] = path.slice(1).split("/");
  const name = key.replaceAll("~1", "/").replaceAll("~0", "~");
  if (!rest.length) return withField(value as object, name, item) as T;
  const inner = withAt((value as Record<string, unknown>)[name], `/${rest.join("/")}`, item);
  if (Array.isArray(value)) return value.map((old, index) => (String(index) === name ? inner : old)) as T;
  return { ...value, [name]: inner };
}

function setClip(story: Story, id: string, field: keyof ClipBinding, value: unknown): void {
  const clip = withField(own(story.studio.clips, id) ?? {}, field, value);
  if (Object.keys(clip).length) story.studio.clips[id] = clip;
  else delete story.studio.clips[id];
}

/** The new story, unless something in the nodes `ids` could not be opened again. */
function kept(story: Story, ids: readonly string[]): OpResult {
  const [problem] = problemsAt(story, ids);
  return problem ? opError("op_invalid", { ...problem.params, path: problem.place, reason: problem.code }) : { ok: true, story };
}

function nodeAt(story: Story, id: string, expected?: string): { node: StoryNode } | Failed {
  const node = own(story.nodes, id);
  if (!node) return opError("node_missing", { node: id });
  if (expected !== undefined && node.kind !== expected) return opError("node_kind", { node: id, kind: node.kind, expected });
  return { node };
}

function addNode(story: Story, op: Omit<AddNodeOp, "op">): OpResult {
  const id = op.id ?? nextNodeId(story, op.node.kind);
  if (!ID_PATTERN.test(id)) return opError("id_invalid", { id });
  if (hasOwn(story.nodes, id)) return opError("node_exists", { node: id });
  if (Object.keys(story.nodes).length >= LIMITS.nodes) return opError("too_many_nodes", { limit: LIMITS.nodes });
  const next = copyStory(story);
  next.nodes[id] = op.node;
  if (op.clip && Object.keys(op.clip).length) next.studio.clips[id] = op.clip;
  if (op.at) next.studio.layout[id] = op.at;
  return kept(next, [id]);
}

/** Options with an id each; the first free letters go to those without one. */
function newOptions(node: string, items: readonly NewOption[]): { options: ChoiceOption[] } | Failed {
  if (!items.every(isObject)) return invalid("/options", "type");
  if (items.length > LIMITS.options) return opError("options_full", { node, limit: LIMITS.options });
  const used = new Set(items.flatMap((item) => (item.id === undefined ? [] : [item.id])));
  return {
    options: items.map((item) => {
      const id = item.id ?? OPTION_IDS.find((letter) => !used.has(letter))!;
      used.add(id);
      return { ...item, id, label: item.label ?? "" } as ChoiceOption;
    }),
  };
}

/** Refused while a condition or a change anywhere still needs what would be gone. */
function setVariable(story: Story, id: string, value: unknown): OpResult {
  if (!ID_PATTERN.test(id)) return opError("id_invalid", { id });
  const next = copyStory(story);
  next.variables = withField(story.variables ?? {}, id, value);
  if (!Object.keys(next.variables).length) delete next.variables;
  return kept(next, Object.keys(story.nodes));
}

function setStoryField(story: Story, field: string, value: unknown): OpResult {
  if (field.startsWith(VARIABLES)) return setVariable(story, field.slice(VARIABLES.length), value);
  if (!(STORY_FIELDS as readonly string[]).includes(field)) return opError("field_unknown", { field, kind: "story" });
  const path = `/${field.replace(".", "/")}`;
  const [part] = field.split(".");
  const next = copyStory(story);
  if (part === "series") next.series ??= {} as Story["series"];
  if (part === "credits") next.credits ??= {};
  return kept(withAt(next, path, value), []);
}

function setField(story: Story, op: SetFieldOp): OpResult {
  if (op.node === undefined) {
    return op.option === undefined ? setStoryField(story, op.field, op.value) : invalid("/option", "not_allowed");
  }
  const found = nodeAt(story, op.node, op.option === undefined ? undefined : "choice");
  if ("error" in found) return found;
  const next = copyStory(story);
  const { node } = found;
  if (op.option !== undefined) {
    const index = (node as ChoiceNode).options.findIndex((item) => item.id === op.option);
    if (index < 0) return opError("option_missing", { node: op.node, option: op.option });
    if (op.field === "id" || !fieldsOf("option").includes(op.field)) return opError("field_unknown", { field: op.field, kind: "option" });
    next.nodes[op.node] = withAt(node, `/options/${index}/${op.field}`, op.value);
  } else if (node.kind === "scene" && op.field === "captions") setClip(next, op.node, "captions", op.value);
  else if (fieldsOf(node.kind).includes(op.field)) next.nodes[op.node] = withField(node, op.field, op.value);
  else return opError("field_unknown", { field: op.field, kind: node.kind });
  return kept(next, [op.node]);
}

/** Where the link that `connect` or `disconnect` means is written, and where it leads now. */
function linkOf(story: Story, from: string, option: string | undefined): { path: string; to: string | undefined } | Failed {
  const found = nodeAt(story, from);
  if ("error" in found) return found;
  const { node } = found;
  if (node.kind === "ending") return opError("node_kind", { node: from, kind: "ending", expected: "scene|choice|branch" });
  const list = links(node);
  if (option === undefined) return node.kind === "scene" ? list[0] : invalid("/option", "required");
  if (node.kind === "scene") return invalid("/option", "not_allowed");
  return list.find((link) => link.name === option) ?? opError("option_missing", { node: from, option });
}

/** `story` without its links to `id`. */
function unlinked(story: Story, id: string): Story {
  const next = copyStory(story);
  if (next.start === id) delete next.start;
  for (const [other, node] of Object.entries(next.nodes)) {
    for (const link of links(node)) if (link.to === id) next.nodes[other] = withAt(next.nodes[other], link.path, null);
  }
  return next;
}

function applyChecked(story: Story | null, op: Op): OpResult {
  if (op.op === "init") {
    if (story) return opError("story_exists");
    const { series, episode } = op;
    const unknown = [
      ...Object.keys(series).flatMap((key) => (["id", "title"].includes(key) ? [] : [pointer("/series", key)])),
      ...Object.keys(episode).flatMap((key) => (["id", "title", "number", "aspect"].includes(key) ? [] : [pointer("/episode", key)])),
    ];
    if (unknown.length) return invalid(unknown[0], "unknown_key");
    const made = emptyStory(
      { ...series, id: series.id! },
      { ...episode, id: episode.id!, number: episode.number ?? 1, aspect: episode.aspect ?? "9:16" },
    );
    return kept(made, []);
  }
  if (op.op === "replace") {
    if (op.story === null) return { ok: true, story: null };
    const opened = openStory(op.story);
    return opened.ok ? opened : opError("story_invalid", { issues: opened.findings });
  }
  if (!story) return opError("story_missing");

  switch (op.op) {
    case "addNode":
      return typeof op.node.kind === "string" ? addNode(story, op) : invalid("/node/kind", "required");
    case "addScene": {
      const node = { kind: "scene", title: op.title ?? "", text: op.text, next: op.next };
      return addNode(story, {
        id: op.id,
        node: withoutUndefined(node) as unknown as StoryNode,
        clip: op.source ? { source: op.source } : undefined,
        at: op.at,
      });
    }
    case "addChoice": {
      const built = newOptions(op.id ?? nextNodeId(story, "choice"), op.options ?? []);
      if ("error" in built) return built;
      const node = {
        kind: "choice",
        title: op.title ?? "",
        prompt: op.prompt,
        timer: op.timer,
        default: op.default,
        options: built.options,
      };
      return addNode(story, { id: op.id, node: withoutUndefined(node) as unknown as StoryNode, at: op.at });
    }
    case "addEnding": {
      const node = { kind: "ending", title: op.title ?? "", hidden: op.hidden || undefined };
      return addNode(story, { id: op.id, node: withoutUndefined(node) as unknown as StoryNode, at: op.at });
    }
    case "removeNode": {
      if (!hasOwn(story.nodes, op.id)) return opError("node_missing", { node: op.id });
      const next = unlinked(story, op.id);
      for (const map of [next.nodes, next.studio.clips, next.studio.layout]) delete map[op.id];
      return { ok: true, story: next };
    }
    case "setField":
      return setField(story, op);
    case "connect":
    case "disconnect": {
      const link = linkOf(story, op.from, op.option);
      if ("error" in link) return link;
      if (op.op === "connect" && !hasOwn(story.nodes, op.to)) return opError("node_missing", { node: op.to });
      if (op.op === "disconnect" && link.to === undefined) {
        return opError("link_missing", op.option === undefined ? { node: op.from } : { node: op.from, option: op.option });
      }
      const next = copyStory(story);
      next.nodes[op.from] = withAt(story.nodes[op.from], link.path, op.op === "connect" ? op.to : null);
      return { ok: true, story: next };
    }
    case "addOption": {
      const found = nodeAt(story, op.node, "choice");
      if ("error" in found) return found;
      const options = [...(found.node as ChoiceNode).options];
      if (options.length >= LIMITS.options) return opError("options_full", { node: op.node, limit: LIMITS.options });
      const taken = (id: string) => options.some((option) => option.id === id);
      const id = op.option ?? OPTION_IDS.find((letter) => !taken(letter))!;
      if (taken(id)) return opError("option_exists", { node: op.node, option: id });
      const index = op.index ?? options.length;
      if (index < 0 || index > options.length) return invalid("/index", "range");
      options.splice(index, 0, withoutUndefined({ id, label: op.label ?? "", to: op.to }) as unknown as ChoiceOption);
      const next = copyStory(story);
      next.nodes[op.node] = withField(found.node, "options", options);
      return kept(next, [op.node]);
    }
    case "removeOption": {
      const found = nodeAt(story, op.node, "choice");
      if ("error" in found) return found;
      const { options } = found.node as ChoiceNode;
      const left = options.filter((option) => option.id !== op.option);
      if (left.length === options.length) return opError("option_missing", { node: op.node, option: op.option });
      const next = copyStory(story);
      next.nodes[op.node] = withField(found.node, "options", left);
      return { ok: true, story: next };
    }
    case "setDefault": {
      const found = nodeAt(story, op.node, "choice");
      if ("error" in found) return found;
      if (op.option !== null && !(found.node as ChoiceNode).options.some((option) => option.id === op.option)) {
        return opError("option_missing", { node: op.node, option: op.option });
      }
      const next = copyStory(story);
      next.nodes[op.node] = withField(found.node, "default", op.option);
      return { ok: true, story: next };
    }
    case "moveNodes": {
      const next = copyStory(story);
      for (const [id, point] of Object.entries(op.positions)) {
        if (point === null) delete next.studio.layout[id];
        else if (!hasOwn(story.nodes, id)) return opError("node_missing", { node: id });
        else next.studio.layout[id] = point;
      }
      return kept(next, Object.keys(op.positions));
    }
    case "setMusic": {
      const next = copyStory(story);
      next.studio = withField(
        next.studio,
        "music",
        withField(story.studio.music ?? {}, op.music, op.item === null ? null : { item: op.item }),
      );
      if (!Object.keys(next.studio.music!).length) delete next.studio.music;
      return kept(next, []);
    }
    case "setCover":
    case "setQuiet": {
      const next = copyStory(story);
      next.studio =
        op.op === "setCover"
          ? withField(next.studio, "cover", op.cover)
          : withField(next.studio, "quiet", op.items?.length ? op.items : null);
      return kept(next, []);
    }
    case "bindScene":
    case "setCut":
    case "setPictures":
    case "setSounds":
    case "setSubtitle":
    case "setVoice": {
      const found = nodeAt(story, op.node, op.op === "setPictures" && own(story.nodes, op.node)?.kind === MESSAGE ? MESSAGE : "scene");
      if ("error" in found) return found;
      const next = copyStory(story);
      if (op.op === "bindScene") {
        setClip(next, op.node, "source", op.source);
        if (op.aside !== undefined) setClip(next, op.node, "aside", op.aside);
      } else if (op.op === "setCut") setClip(next, op.node, "cut", op.cut);
      else if (op.op === "setPictures") setClip(next, op.node, "pictures", op.pictures?.length ? op.pictures : null);
      else if (op.op === "setSounds") setClip(next, op.node, "sounds", op.sounds?.length ? op.sounds : null);
      else if (op.op === "setVoice") {
        const all = own(story.studio.clips, op.node)?.voices ?? {};
        const voices = withField(own(all, op.language) ?? {}, op.words, op.item);
        const left = withField(all, op.language, Object.keys(voices).length ? voices : null);
        setClip(next, op.node, "voices", Object.keys(left).length ? left : null);
      } else {
        const files = withField(own(story.studio.clips, op.node)?.subtitles ?? {}, op.language, op.value);
        setClip(next, op.node, "subtitles", Object.keys(files).length ? files : null);
      }
      return kept(next, [op.node]);
    }
    case "markRouteTested": {
      const next = copyStory(story);
      if (op.at === null) delete next.studio.playtest.routes[op.route];
      else if (routeSteps(story, op.route) === null) return opError("route_unknown", { route: op.route });
      else next.studio.playtest.routes[op.route] = op.at;
      return { ok: true, story: next };
    }
  }
}

function withoutUndefined(value: JsonObject): JsonObject {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}

function sameRoute(before: Story, after: Story, key: string): boolean {
  const [was, is] = [routeSteps(before, key), routeSteps(after, key)];
  if (was === null || is === null) return was === is;
  return (
    deepEqual(was, is) &&
    was.every(
      ({ node }) =>
        deepEqual(before.nodes[node], after.nodes[node]) && deepEqual(own(before.studio.clips, node), own(after.studio.clips, node)),
    )
  );
}

function applyParsed(story: Story | null, op: Op): OpResult {
  const result = applyChecked(story, op);
  if (!result.ok || op.op === "init" || op.op === "replace" || !story || !result.story) return result;
  const { routes } = result.story.studio.playtest;
  if (op.op !== "moveNodes") for (const key of Object.keys(routes)) if (!sameRoute(story, result.story, key)) delete routes[key];
  return result;
}

/** Applies one operation. Pure; returns the new story or an error. */
export function applyOp(story: Story | null, op: Op): OpResult {
  const parsed = parseOp(op);
  return parsed.ok ? applyParsed(story, parsed.op) : parsed;
}

/** Applies operations in order; stops at the first error, which carries its index. */
export function applyOps(story: Story | null, ops: readonly Op[]): OpResult {
  let current = story;
  for (let index = 0; index < ops.length; index += 1) {
    const result = applyOp(current, ops[index]);
    if (!result.ok) return { ok: false, error: { ...result.error, index } };
    current = result.story;
  }
  return { ok: true, story: current };
}

// ---------------------------------------------------------------- undoing

function changedKeys(before: object, after: object): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => !deepEqual(own(before as JsonObject, key), own(after as JsonObject, key)));
}

/** Operations that give a choice its former options, one by one where their order allows it. */
function undoOptions(node: string, before: readonly ChoiceOption[], after: readonly ChoiceOption[]): Op[] {
  const ops: Op[] = [];
  const has = (list: readonly ChoiceOption[], id: string) => list.some((option) => option.id === id);
  const left = after.filter((option) => has(before, option.id)).map((option) => option.id);
  const stays = before.filter((option) => has(after, option.id)).map((option) => option.id);
  if (!deepEqual(left, stays)) return [{ op: "setField", node, field: "options", value: cloneJson(before) }];
  for (const { id } of after) if (!has(before, id)) ops.push({ op: "removeOption", node, option: id });
  before.forEach((option, index) => {
    const now = after.find((item) => item.id === option.id);
    if (!now) ops.push({ op: "addOption", node, option: option.id, label: option.label, index });
    for (const field of changedKeys(option, now ?? { id: option.id, label: option.label })) {
      ops.push({ op: "setField", node, option: option.id, field, value: cloneJson(option[field as keyof ChoiceOption]) ?? null });
    }
  });
  return ops;
}

function undoClip(node: string, before: ClipBinding, after: ClipBinding): Op[] {
  return changedKeys(before, after).flatMap((field): Op[] => {
    if (field === "source" || field === "aside")
      return [{ op: "bindScene", node, source: before.source ?? null, aside: before.aside ?? null }];
    if (field === "captions") return [{ op: "setField", node, field, value: before.captions ?? null }];
    if (field === "cut") return [{ op: "setCut", node, cut: cloneJson(before.cut) ?? null }];
    if (field === "voices") {
      const [was, is] = [before.voices ?? {}, after.voices ?? {}];
      return changedKeys(was, is).flatMap((language) => {
        const [old, now] = [own(was, language) ?? {}, own(is, language) ?? {}];
        return changedKeys(old, now).map((words): Op => ({ op: "setVoice", node, language, words, item: own(old, words) ?? null }));
      });
    }
    if (field === "pictures") return [{ op: "setPictures", node, pictures: cloneJson(before.pictures) ?? null }];
    if (field === "sounds") return [{ op: "setSounds", node, sounds: cloneJson(before.sounds) ?? null }];
    const [was, is] = [before.subtitles ?? {}, after.subtitles ?? {}];
    return changedKeys(was, is).map((language) => ({ op: "setSubtitle", node, language, value: own(was, language) ?? null }));
  });
}

/**
 * The operations that turn `after` into `before`. They touch only what differs,
 * so an undo does not overwrite unrelated work that arrived in between. Where
 * no such operations exist (a hand edit of something no operation changes), the
 * answer is one `replace`.
 */
export function undoOps(before: Story | null, after: Story | null): Op[] {
  const whole: Op[] = [{ op: "replace", story: cloneJson(before) }];
  if (!before || !after) return whole;
  const ops: Op[] = [];
  let current = after;
  const run = (more: Op[]): boolean => {
    const result = applyOps(current, more);
    if (!result.ok) return false;
    ops.push(...more);
    current = result.story!;
    return true;
  };
  // Taking a node away also takes the links to it, so what differs is looked at after that.
  const gone = Object.keys(after.nodes).filter((id) => own(before.nodes, id)?.kind !== after.nodes[id].kind);
  if (!run(gone.map((id) => ({ op: "removeNode", id })))) return whole;
  if (!run(undoContent(before, current))) return whole;
  // Marks come last: the steps before may drop them.
  const marks = before.studio.playtest.routes;
  const changed = changedKeys(marks, current.studio.playtest.routes).sort(compareText);
  if (!run(changed.map((route) => ({ op: "markRouteTested", route, at: own(marks, route) ?? null })))) return whole;
  return deepEqual(current, before) ? ops : whole;
}

function undoContent(before: Story, after: Story): Op[] {
  const [old, now] = [before.variables ?? {}, after.variables ?? {}];
  const variables = (ids: string[]) =>
    ids.map((id): Op => ({ op: "setField", field: VARIABLES + id, value: cloneJson(own(old, id)) ?? null }));
  const differ = changedKeys(old, now);
  // What rules read is there before the rules are, and goes after them.
  const ops: Op[] = variables(differ.filter((id) => hasOwn(old, id)));
  for (const [id, node] of Object.entries(before.nodes)) {
    if (hasOwn(after.nodes, id)) continue;
    const clip = own(before.studio.clips, id);
    const at = own(before.studio.layout, id);
    ops.push({ op: "addNode", id, node: cloneJson(node), ...(clip && { clip: cloneJson(clip) }), ...(at && { at }) });
  }
  const read = (story: Story, field: string): unknown => {
    const [part, key] = field.split(".");
    const value = (story as unknown as JsonObject)[part];
    return (key === undefined ? value : (value as JsonObject | undefined)?.[key]) ?? null;
  };
  for (const field of STORY_FIELDS) {
    if (!deepEqual(read(before, field), read(after, field))) ops.push({ op: "setField", field, value: cloneJson(read(before, field)) });
  }
  const [sounds, sound] = [before.studio.music ?? {}, after.studio.music ?? {}];
  for (const music of changedKeys(sounds, sound)) ops.push({ op: "setMusic", music, item: own(sounds, music)?.item ?? null });
  if (!deepEqual(before.studio.cover, after.studio.cover)) ops.push({ op: "setCover", cover: cloneJson(before.studio.cover) ?? null });
  if (!deepEqual(before.studio.quiet, after.studio.quiet)) ops.push({ op: "setQuiet", items: cloneJson(before.studio.quiet) ?? null });
  const both = Object.keys(before.nodes).filter((id) => hasOwn(after.nodes, id));
  for (const id of both) {
    const [was, is] = [before.nodes[id], after.nodes[id]];
    for (const field of changedKeys(was, is)) {
      if (field === "options") ops.push(...undoOptions(id, (was as ChoiceNode).options, (is as ChoiceNode).options));
      else ops.push({ op: "setField", node: id, field, value: cloneJson(own(was as unknown as JsonObject, field)) ?? null });
    }
    ops.push(...undoClip(id, own(before.studio.clips, id) ?? {}, own(after.studio.clips, id) ?? {}));
  }
  const moved = changedKeys(before.studio.layout, after.studio.layout).filter((id) => both.includes(id));
  if (moved.length)
    ops.push({ op: "moveNodes", positions: Object.fromEntries(moved.map((id) => [id, own(before.studio.layout, id) ?? null])) });
  ops.push(...variables(differ.filter((id) => !hasOwn(old, id))));
  return ops;
}

/** The operations that undo `op` on `story`, or the error `op` would raise. Undo and redo keep these. */
export function invertOp(story: Story | null, op: Op): InvertResult {
  const result = applyOp(story, op);
  return result.ok ? { ok: true, ops: undoOps(story, result.story) } : result;
}
