/** The order in which one reads what lies on the canvas. Pure. */
import { type Point } from "../core/index.ts";

export interface CanvasEntry {
  id: string;
  title: string;
  position: Point;
  height?: number;
}

/**
 * Reading order on the canvas: rows from top to bottom, left to right inside a
 * row. An item belongs to the current row while its top is above the middle
 * of the row's first item.
 */
export function canvasOrder<T extends CanvasEntry>(items: readonly T[]): T[] {
  const byTop = [...items].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x || (a.id < b.id ? -1 : 1));
  const rows: T[][] = [];
  let limit = -Infinity;
  for (const item of byTop) {
    if (!rows.length || item.position.y >= limit) {
      rows.push([item]);
      limit = item.position.y + Math.max(1, (item.height ?? 240) / 2);
    } else rows[rows.length - 1].push(item);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.position.x - b.position.x || (a.id < b.id ? -1 : 1)));
}
