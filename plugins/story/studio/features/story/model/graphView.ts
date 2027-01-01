/**
 * What the Story page draws for a story: node positions, edges, problem marks,
 * lit routes, where branches rejoin, and the top-bar summary. Pure (no React,
 * no xyflow runtime) so it can be unit-tested.
 */
import {
  isExtension,
  links,
  routeSteps,
  successors,
  type ChoiceNode,
  type Finding,
  type Link,
  type Point,
  type Route,
  type RouteSet,
  type Story,
  type StoryNode,
} from "../core/index.ts";
import { UNIT, cardSize } from "../board/places.ts";

/** The kinds the page can add. */
export type NewKind = "scene" | "choice" | "branch" | "ending";
/** The kinds the page draws: every extension node looks the same. */
export type ViewKind = NewKind | "extension";

export function viewKind(node: StoryNode): ViewKind {
  return isExtension(node) ? "extension" : (node.kind as ViewKind);
}

/** Sizes of the cards in the story's own measure, as board/places.ts draws them (six times as large). */
export const NODE_SIZE = {
  scene: { width: 194, height: 140 },
  choice: { width: 167, base: 38, option: 26.4, add: 0 },
  /** Branch and extension nodes: a head and one row per way on. */
  rules: { width: 144, base: 22, option: 13 },
  ending: { width: 110, height: 34 },
} as const;
/** Gaps of the automatic layout. */
export const COLUMN_GAP = 25;

export const HANDLE_IN = "in";
export const HANDLE_NEXT = "next";
export const optionHandle = (option: string) => `opt-${option}`;
/** The port a link leaves from. */
export const linkHandle = (link: Pick<Link, "name">) => (link.name === undefined ? HANDLE_NEXT : optionHandle(link.name));
export const edgeId = (source: string, handle: string) => `e:${source}:${handle}`;

export function nodeWidth(kind: ViewKind): number {
  return NODE_SIZE[kind === "branch" || kind === "extension" ? "rules" : kind].width;
}

/** Height of a node as drawn. */
export const nodeHeight = (story: Story, id: string): number => cardSize(story, id).height / UNIT;

/** A card with its name alone is about so high, and a line runs so far above the ones it goes to. */
const [CLOSE, ABOVE] = [45, 22];
/**
 * Links that go back to the beginning of another line run in the free band
 * above it, not across the cards: by edge, the height of that band's middle.
 * Several links into one scene share it.
 */
export function turns(story: Story, positions: Readonly<Record<string, Point>>, edges: readonly ViewEdge[]): Map<string, number> {
  const found = new Map<string, number>();
  const back = edges.filter(({ source, target }) => {
    const [back, down] = [positions[source].x - positions[target].x, positions[target].y - positions[source].y];
    return (back > 500 && Math.abs(down) > 160) || (back > 150 && down > 80); // the second: lines of an outline, which are shorter and closer
  });
  if (!back.length) return found;
  /** What the cards take of the height, from top to bottom. */
  const taken: Array<[number, number]> = [];
  for (const [top, bottom] of Object.keys(story.nodes)
    .map((id) => [positions[id].y, positions[id].y + nodeHeight(story, id)])
    .sort((a, b) => a[0] - b[0])) {
    const last = taken[taken.length - 1];
    if (last && top <= last[1]) last[1] = Math.max(last[1], bottom);
    else taken.push([top, bottom]);
  }
  for (const { id, source, target } of back) {
    const line = taken.findIndex(([top, bottom]) => top <= positions[target].y && positions[target].y <= bottom);
    if (line > 0 && positions[source].y < taken[line][0]) found.set(id, (taken[line - 1][1] + taken[line][0]) / 2);
    else if (positions[target].y > positions[source].y) {
      // the lines stand closer than whole cards are high, as in an outline, whose cards have a name alone: just above the highest card of the line it goes to
      const from = Math.max(...back.filter((one) => one.target === target).map((one) => positions[one.source].y));
      const tops = Object.keys(story.nodes).map((one) => positions[one].y);
      found.set(id, Math.min(...tops.filter((top) => top > from + CLOSE && top <= positions[target].y), positions[target].y) - ABOVE);
    }
  }
  return found;
}

/** Short label of a node id as the graph shows it: "s2a" -> "S2a". */
export function nodeBadge(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

/** The number people know an option by, as the player shows it: its place among the options. */
export function optionLetter(story: Story, node: string, option: string): string {
  const found = Object.hasOwn(story.nodes, node) ? story.nodes[node] : undefined;
  const at = found?.kind === "choice" ? (found as ChoiceNode).options.findIndex((item) => item.id === option) : -1;
  return at < 0 ? option.toUpperCase() : String(at + 1);
}

const PICKS_NAMED = 3;

/** A way as a person would tell it, by what is picked on it: "“Up” → “Stay”". Empty for a way without a choice. */
export function routeName(story: Story, key: string, label: (node: string, option: string) => string): string {
  const picks = (routeSteps(story, key) ?? []).flatMap((step) =>
    step.option !== undefined && !step.only ? [label(step.node, step.option)] : [],
  );
  return picks.length > PICKS_NAMED ? `${picks.slice(0, PICKS_NAMED).join(" → ")} → …` : picks.join(" → ");
}

export interface ViewEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  option?: string;
}

/** Links whose target exists, in the order they are written. */
export function storyEdges(story: Story): ViewEdge[] {
  const edges: ViewEdge[] = [];
  for (const [id, node] of Object.entries(story.nodes)) {
    const seen = new Set<string>();
    for (const link of links(node)) {
      const handle = linkHandle(link);
      if (seen.has(handle)) continue; // two options with one id
      seen.add(handle);
      if (link.to === undefined || !Object.hasOwn(story.nodes, link.to)) continue;
      const edge: ViewEdge = { id: edgeId(id, handle), source: id, sourceHandle: handle, target: link.to };
      if (link.name !== undefined) edge.option = link.name;
      edges.push(edge);
    }
  }
  return edges;
}

export interface NodeMarks {
  /** Error-level findings: drawn as the red "!" badge. */
  errors: Finding[];
  warnings: Finding[];
  /** Ways on with an error of their own: options, "timeout", the position of a case, "else", outcomes. */
  options: Set<string>;
}

/** Which way on of its node a finding is about. */
function wayOf(finding: Finding): string | undefined {
  if (finding.option !== undefined) return finding.option;
  const [, , , list, key] = finding.place.split("/");
  return list === "cases" ? key : list === "else" ? list : undefined;
}

/** Findings grouped by the node they are about. */
export function marksByNode(findings: readonly Finding[]): Map<string, NodeMarks> {
  const marks = new Map<string, NodeMarks>();
  for (const finding of findings) {
    if (finding.node === undefined) continue;
    const entry = marks.get(finding.node) ?? { errors: [], warnings: [], options: new Set<string>() };
    marks.set(finding.node, entry);
    (finding.level === "error" ? entry.errors : entry.warnings).push(finding);
    const way = wayOf(finding);
    if (finding.level === "error" && way !== undefined) entry.options.add(way);
  }
  return marks;
}

export interface Lit {
  nodes: Set<string>;
  edges: Set<string>;
}

/** Nodes and edges on the routes with these keys. */
export function litRoutes(story: Story, keys: readonly string[]): Lit {
  const lit: Lit = { nodes: new Set(), edges: new Set() };
  for (const key of keys) {
    const steps = routeSteps(story, key) ?? [];
    steps.forEach((step, index) => {
      lit.nodes.add(step.node);
      const next = steps[index + 1]?.node;
      const ways = links(story.nodes[step.node]).filter((link) => link.to === next && next !== undefined);
      const way = ways.find((link) => link.name === step.option) ?? ways[0];
      if (way) lit.edges.add(edgeId(step.node, linkHandle(way)));
    });
  }
  return lit;
}

/** Keys of the routes that end at this ending. */
export function routesToEnding(routes: readonly Route[], ending: string): string[] {
  return routes.filter((route) => route.endingId === ending).map((route) => route.key);
}

/**
 * Where the routes leaving a choice meet again: the node reachable from every
 * linked option that is closest to all of them (smallest longest distance, then
 * smallest total, then id). Null when fewer than two distinct targets are linked
 * or the routes never meet.
 */
export function rejoinPoint(story: Story, choiceId: string): { node: string; count: number } | null {
  const choice = story.nodes[choiceId];
  if (choice?.kind !== "choice") return null;
  const targets = [...new Set(successors(story, choiceId))].filter((to) => to !== choiceId);
  if (targets.length < 2) return null;
  const distances = targets.map((target) => {
    const seen = new Map<string, number>([[target, 0]]);
    const queue = [target];
    for (let index = 0; index < queue.length; index += 1) {
      const id = queue[index];
      for (const next of successors(story, id)) {
        if (next === choiceId || seen.has(next)) continue;
        seen.set(next, seen.get(id)! + 1);
        queue.push(next);
      }
    }
    return seen;
  });
  let best: { node: string; worst: number; total: number } | null = null;
  for (const [id] of distances[0]) {
    if (!distances.every((map) => map.has(id))) continue;
    const values = distances.map((map) => map.get(id)!);
    const worst = Math.max(...values);
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!best || worst < best.worst || (worst === best.worst && (total < best.total || (total === best.total && id < best.node)))) {
      best = { node: id, worst, total };
    }
  }
  return best ? { node: best.node, count: targets.length } : null;
}

export interface Summary {
  choices: number;
  routes: number;
  capped: boolean;
  /** The story has a loop: `routes` then only counts one way to each ending. */
  loops: boolean;
  /** Longest route in seconds (every timer runs out); null when any length is unknown. */
  longest: number | null;
}

export function storySummary(story: Story, routeSet: RouteSet): Summary {
  const lengths = routeSet.routes.map((route) => route.seconds);
  const known = !routeSet.loops && lengths.length > 0 && lengths.every((value) => value !== null);
  return {
    choices: Object.values(story.nodes).filter((node) => node.kind === "choice").length,
    routes: routeSet.routes.length,
    capped: routeSet.capped,
    loops: routeSet.loops,
    longest: known ? Math.max(...(lengths as number[])) : null,
  };
}

/** A clip's length as the nodes and the source picker show it: "29.7s" under a minute, "1:02" from a minute up (mock `v1_story`). */
export function formatClipLength(seconds: number): string {
  const tenths = Math.round(Math.max(0, seconds) * 10) / 10;
  return tenths < 60 ? `${tenths.toFixed(1)}s` : formatClock(seconds);
}

/** "1:15", "0:07", "1:02:03". */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** The nodes that have no incoming link from an existing node. */
export function entryNodes(story: Story): string[] {
  const incoming = new Set<string>();
  for (const id of Object.keys(story.nodes)) for (const next of successors(story, id)) incoming.add(next);
  return Object.keys(story.nodes).filter((id) => !incoming.has(id));
}
