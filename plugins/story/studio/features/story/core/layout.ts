/**
 * Deterministic auto-layout: layered left to right.
 *
 * 1. Depth-first walk from `start` following links in order (scene `next`,
 *    then options, cases or outcomes in the order written); then from every node not yet seen, in id
 *    order. The preorder index is each node's stable rank.
 * 2. Column = longest path from a walk root over the links that are not back
 *    links (a back link closes a cycle), so a scene where branches rejoin sits
 *    to the right of every branch.
 * 3. Row = position by rank within the column. Where a link leads past a column, a row of it is left free for the line, above or below
 *    what stands there: the order is the one in which the ways were written.
 *
 * The same story always gives the same positions, whatever the key order of
 * `nodes`. `resolveLayout` keeps stored positions and places only the nodes
 * that `studio.layout` lacks, moving each down a row until it overlaps nothing.
 */
import type { Point, Story } from "./types.ts";
import { compareText, hasOwn, own } from "./json.ts";
import { successors } from "./graph.ts";

export interface LayoutOptions {
  columnWidth?: number;
  rowHeight?: number;
  origin?: Point;
  /** Size used for overlap tests in resolveLayout. */
  nodeWidth?: number;
  nodeHeight?: number;
}

export const LAYOUT_DEFAULTS = {
  columnWidth: 320,
  rowHeight: 200,
  nodeWidth: 280,
  nodeHeight: 160,
} as const;

/** The columns of the story from left to right, each from the top down; null: a row a line passes through. */
export function layers(story: Story): (string | null)[][] {
  const ids = Object.keys(story.nodes).sort(compareText);
  const rank = new Map<string, number>();
  const finished: string[] = [];
  /** `after`: between which ranks the way was met. */
  const dagEdges = new Map<string, { next: string; after: number }[]>();
  const onStack = new Set<string>();

  const walk = (root: string) => {
    const frames: Array<{ id: string; next: string[]; at: number }> = [];
    const enter = (id: string) => {
      rank.set(id, rank.size);
      onStack.add(id);
      dagEdges.set(id, []);
      frames.push({ id, next: successors(story, id), at: 0 });
    };
    enter(root);
    while (frames.length) {
      const frame = frames[frames.length - 1];
      if (frame.at < frame.next.length) {
        const next = frame.next[frame.at];
        frame.at += 1;
        if (onStack.has(next)) continue; // back link: closes a cycle
        dagEdges.get(frame.id)!.push({ next, after: rank.size - 0.5 });
        if (!rank.has(next)) enter(next);
        continue;
      }
      frames.pop();
      onStack.delete(frame.id);
      finished.push(frame.id);
    }
  };

  if (story.start !== undefined && hasOwn(story.nodes, story.start)) walk(story.start);
  for (const id of ids) if (!rank.has(id)) walk(id);

  // Reverse finishing order is a topological order of the non-back links.
  const column = new Map<string, number>();
  for (const id of finished.slice().reverse()) {
    const current = column.get(id) ?? 0;
    column.set(id, current);
    for (const { next } of dagEdges.get(id) ?? []) column.set(next, Math.max(column.get(next) ?? 0, current + 1));
  }

  const byColumn: { id: string | null; at: number }[][] = [];
  for (const id of ids) (byColumn[column.get(id)!] ??= []).push({ id, at: rank.get(id)! });
  for (const [id, ways] of dagEdges)
    for (const { next, after } of ways)
      for (let between = column.get(id)! + 1; between < column.get(next)!; between += 1)
        // one free row in a column is enough for the eye
        if (!byColumn[between].some((one) => one.id === null)) byColumn[between].push({ id: null, at: after });
  return byColumn.map((list) => list.sort((a, b) => a.at - b.at).map((one) => one.id));
}

/** Positions for every node, ignoring the stored layout. */
export function autoLayout(story: Story, options: LayoutOptions = {}): Record<string, Point> {
  const columnWidth = options.columnWidth ?? LAYOUT_DEFAULTS.columnWidth;
  const rowHeight = options.rowHeight ?? LAYOUT_DEFAULTS.rowHeight;
  const origin = options.origin ?? { x: 0, y: 0 };
  const positions: Record<string, Point> = {};
  layers(story).forEach((list, index) =>
    list.forEach((id, row) => {
      if (id !== null) positions[id] = { x: origin.x + index * columnWidth, y: origin.y + row * rowHeight };
    }),
  );
  return positions;
}

/** Stored positions, plus auto-layout positions for nodes the layout lacks. */
export function resolveLayout(story: Story, options: LayoutOptions = {}): Record<string, Point> {
  const rowHeight = options.rowHeight ?? LAYOUT_DEFAULTS.rowHeight;
  const width = options.nodeWidth ?? LAYOUT_DEFAULTS.nodeWidth;
  const height = options.nodeHeight ?? LAYOUT_DEFAULTS.nodeHeight;
  const positions: Record<string, Point> = {};
  const placed: Point[] = [];
  const missing: string[] = [];
  for (const id of Object.keys(story.nodes).sort(compareText)) {
    const stored = own(story.studio.layout, id);
    if (stored) {
      positions[id] = { x: stored.x, y: stored.y };
      placed.push(stored);
    } else missing.push(id);
  }
  if (!missing.length) return positions;
  const auto = autoLayout(story, options);
  missing.sort((a, b) => auto[a].x - auto[b].x || auto[a].y - auto[b].y || compareText(a, b));
  const overlaps = (point: Point) => placed.some((other) => Math.abs(other.x - point.x) < width && Math.abs(other.y - point.y) < height);
  for (const id of missing) {
    const point = { ...auto[id] };
    while (overlaps(point)) point.y += rowHeight;
    positions[id] = point;
    placed.push(point);
  }
  return positions;
}
