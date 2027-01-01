/**
 * Operations behind the Story page's gestures: add a node, link two nodes,
 * create-and-link from a port, reorder or remove options, delete a selection.
 * Every id is chosen here (never left to the server), so the page can select
 * what it just created and a rebase keeps the same ids. Pure.
 */
import {
  LIMITS,
  links,
  nextNodeId,
  successors,
  type ChoiceNode,
  type Link,
  type Op,
  type Point,
  type SceneNode,
  type Story,
} from "../core/index.ts";
import { COLUMN_GAP, NODE_SIZE, linkHandle, nodeHeight, nodeWidth, viewKind, type NewKind } from "./graphView.ts";
import { nearestFree } from "./spot.ts";

export interface NewNodeText {
  scene: string;
  choice: string;
  ending: string;
  optionA: string;
  optionB: string;
  /** The episode draws timeline text into the picture: a new scene does too (model/render.ts episodeText). */
  burned?: boolean;
}

/** The way on a port stands for ("opt-b" -> "b"); undefined for the one link of a scene or an ending. */
export function handleOption(handle: string): string | undefined {
  return handle.startsWith("opt-") ? handle.slice(4) : undefined;
}

/** The add operation for a new node of `kind` at `at` (top-left, flow coordinates). */
export function addNodeOp(story: Story, kind: NewKind, at: Point, text: NewNodeText): { id: string; op: Op } {
  const id = nextNodeId(story, kind);
  const point = { x: Math.round(at.x), y: Math.round(at.y) };
  if (kind === "scene") {
    const node = { kind, title: text.scene } as const;
    return {
      id,
      op: text.burned
        ? { op: "addNode", id, node, clip: { captions: "burned" }, at: point }
        : { op: "addScene", id, title: text.scene, at: point },
    };
  }
  if (kind === "ending") return { id, op: { op: "addEnding", id, title: text.ending, at: point } };
  if (kind === "branch") return { id, op: { op: "addNode", id, node: { kind, cases: [] }, at: point } };
  return {
    id,
    op: {
      op: "addChoice",
      id,
      title: text.choice,
      timer: 10,
      default: "a",
      options: [
        { id: "a", label: text.optionA },
        { id: "b", label: text.optionB },
      ],
      at: point,
    },
  };
}

/** The free spot nearest to `at` for a new node of `kind`, 24 px from every placed node. */
export function freeSpot(story: Story, positions: Record<string, Point>, kind: NewKind, at: Point): Point {
  const height =
    kind === "choice"
      ? NODE_SIZE.choice.base + 2 * NODE_SIZE.choice.option + NODE_SIZE.choice.add
      : kind === "branch"
      ? NODE_SIZE.rules.base + 2 * NODE_SIZE.rules.option
      : NODE_SIZE[kind].height;
  const boxes = Object.entries(positions)
    .filter(([id]) => Object.prototype.hasOwnProperty.call(story.nodes, id))
    .map(([id, point]) => ({ x: point.x, y: point.y, width: nodeWidth(viewKind(story.nodes[id])), height: nodeHeight(story, id) }));
  return nearestFree(boxes, { x: at.x, y: at.y, width: nodeWidth(kind), height }, 48, 24);
}

export type LinkResult = { ok: true; ops: Op[] } | { ok: false; reason: "self" | "source" | "target" };

/** The link a port stands for. */
function linkAt(story: Story, source: string, handle: string): Link | undefined {
  const node = Object.hasOwn(story.nodes, source) ? story.nodes[source] : undefined;
  return node && node.kind !== "ending" ? links(node).find((link) => linkHandle(link) === handle) : undefined;
}

const connectOp = (from: string, link: Link, to: string): Op =>
  link.name === undefined ? { op: "connect", from, to } : { op: "connect", from, option: link.name, to };

/** Links a source port ("next", or "opt-<name>" for one of several ways on) to a node. Replaces the port's current link. */
export function linkOps(story: Story, source: string, handle: string, target: string): LinkResult {
  if (source === target) return { ok: false, reason: "self" };
  const link = linkAt(story, source, handle);
  if (!link) return { ok: false, reason: "source" };
  if (!Object.hasOwn(story.nodes, target)) return { ok: false, reason: "target" };
  return { ok: true, ops: [connectOp(source, link, target)] };
}

/** A node put into a link leads on to where the link led. */
function onwardOps(story: Story, id: string, kind: NewKind, to: string | undefined): Op[] {
  if (to === undefined || kind === "ending" || !Object.hasOwn(story.nodes, to)) return [];
  if (kind === "scene") return [{ op: "connect", from: id, to }];
  if (kind === "branch") return [{ op: "connect", from: id, option: "else", to }];
  return [{ op: "connect", from: id, option: "a", to }]; // the other option is the new one: where it leads is asked
}

/** Creates a node at `at` and links the port to it, as one undo step; when the port was linked, the new node goes in between. */
export function createLinkedOps(
  story: Story,
  kind: NewKind,
  at: Point,
  source: string,
  handle: string,
  text: NewNodeText,
): { id: string; ops: Op[] } | null {
  const link = linkAt(story, source, handle);
  if (!link) return null;
  const { id, op } = addNodeOp(story, kind, at, text);
  return { id, ops: [op, connectOp(source, link, id), ...onwardOps(story, id, kind, link.to)] };
}

/**
 * A new choice or branch right after a scene, as one undo step: the scene leads
 * to it, and all its ways lead to where the scene led, so the story still
 * plays to its end. Everything to the right of the scene makes room.
 */
export function insertAfterOps(
  story: Story,
  positions: Record<string, Point>,
  kind: "choice" | "branch",
  scene: string,
  text: NewNodeText,
): { id: string; ops: Op[] } | null {
  const node = story.nodes[scene];
  const from = positions[scene];
  if (node?.kind !== "scene" || !from) return null;
  const { id, op } = addNodeOp(story, kind, { x: from.x + nodeWidth("scene") + COLUMN_GAP, y: from.y }, text);
  const ops: Op[] = [];
  const next = node.next;
  if (next !== undefined) {
    const right = Object.keys(positions).filter((other) => other !== scene && positions[other].x > from.x + nodeWidth("scene") / 2);
    ops.push(...nudgeOps(positions, right, nodeWidth(kind) + COLUMN_GAP, 0));
  }
  ops.push(op, { op: "connect", from: scene, to: id }, ...onwardOps(story, id, kind, next));
  return { id, ops };
}

/** Moves an option up (-1) or down (+1); empty when it cannot move. */
export function moveOptionOps(story: Story, node: string, option: string, delta: -1 | 1): Op[] {
  const choice = story.nodes[node] as ChoiceNode | undefined;
  if (!choice || choice.kind !== "choice") return [];
  const index = choice.options.findIndex((item) => item.id === option);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= choice.options.length) return [];
  const options = choice.options.map((item) => ({ ...item }));
  [options[index], options[target]] = [options[target], options[index]];
  return [{ op: "setField", node, field: "options", value: options }];
}

/**
 * Removes an option. When it was the default, the first remaining option that
 * everybody sees becomes the default in the same step, so the choice stays playable.
 */
export function removeOptionOps(story: Story, node: string, option: string): Op[] {
  const choice = story.nodes[node] as ChoiceNode | undefined;
  if (!choice || choice.kind !== "choice") return [];
  const ops: Op[] = [{ op: "removeOption", node, option }];
  if (choice.default === option) {
    const next = choice.options.find((item) => item.id !== option && item.if === undefined);
    ops.push({ op: "setDefault", node, option: next ? next.id : null });
  }
  return ops;
}

export function canAddOption(story: Story, node: string): boolean {
  const choice = story.nodes[node];
  return choice?.kind === "choice" && choice.options.length < LIMITS.options;
}

/** A way of its own for who lets the time run out, or none: then doing nothing takes the last open option again. */
export function tooLateOps(story: Story, id: string, on: boolean): Op[] {
  const node = story.nodes[id] as ChoiceNode;
  const stand = [...node.options].reverse().find((option) => !option.if);
  return on
    ? [
        { op: "setField", node: id, field: "default", value: null },
        { op: "setField", node: id, field: "timeout", value: {} },
      ]
    : [
        { op: "setField", node: id, field: "timeout", value: null },
        ...(stand ? [{ op: "setDefault", node: id, option: stand.id } as Op] : []),
      ];
}

/** The scenes that lead into a choice, straight or through branches: where its options appear is written on them. */
export function scenesBefore(story: Story, choice: string): string[] {
  const leads = (id: string, seen: Set<string>): boolean =>
    successors(story, id).some((to) => to === choice || (story.nodes[to].kind === "branch" && !seen.has(to) && leads(to, seen.add(to))));
  return Object.keys(story.nodes).filter((id) => story.nodes[id].kind === "scene" && leads(id, new Set()));
}

/** Whether a choice opens over the end of the scenes before it ("tail") or after them ("end"); null when they differ or there are none. */
export function choiceTiming(story: Story, choice: string): "tail" | "end" | null {
  const found = new Set(scenesBefore(story, choice).map((id) => (story.nodes[id] as SceneNode).choiceAt ?? "tail"));
  return found.size === 1 ? [...found][0] : null;
}

export function choiceTimingOps(story: Story, choice: string, at: "tail" | "end"): Op[] {
  return scenesBefore(story, choice)
    .filter((id) => ((story.nodes[id] as SceneNode).choiceAt ?? "tail") !== at)
    .map((node) => ({ op: "setField", node, field: "choiceAt", value: at === "end" ? at : null }));
}

/** Whether a node has any link in or out (deleting it then asks first). */
export function hasLinks(story: Story, id: string): boolean {
  if (!Object.hasOwn(story.nodes, id)) return false;
  if (story.start === id || links(story.nodes[id]).some((link) => link.to !== undefined)) return true;
  return Object.keys(story.nodes).some((other) => successors(story, other).includes(id));
}

export function deleteOps(story: Story, ids: readonly string[]): Op[] {
  return ids.filter((id) => Object.prototype.hasOwnProperty.call(story.nodes, id)).map((id) => ({ op: "removeNode", id } as Op));
}

/**
 * A story from outside has no saved positions, and the first card someone
 * moves or adds must not make the others jump: with it, every card is saved
 * where it is shown.
 */
export function pinOps(story: Story, shown: Record<string, Point>, ops: Op[]): Op[] {
  if (!ops.some((op) => op.op === "moveNodes" || ("at" in op && typeof op.at === "object"))) return ops;
  const loose = Object.keys(story.nodes).filter((id) => !Object.hasOwn(story.studio.layout, id) && Object.hasOwn(shown, id));
  return loose.length ? [{ op: "moveNodes", positions: Object.fromEntries(loose.map((id) => [id, shown[id]])) }, ...ops] : ops;
}

/** Positions after nudging the given nodes by (dx, dy). */
export function nudgeOps(positions: Record<string, Point>, ids: readonly string[], dx: number, dy: number): Op[] {
  const moved: Record<string, Point> = {};
  for (const id of ids) {
    const point = positions[id];
    if (point) moved[id] = { x: Math.round(point.x + dx), y: Math.round(point.y + dy) };
  }
  return Object.keys(moved).length ? [{ op: "moveNodes", positions: moved }] : [];
}
