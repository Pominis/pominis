/** Where a new node goes so that it covers no other: on the story page and, by one hook line, on the canvas. */

interface Point {
  x: number;
  y: number;
}
interface Box extends Point {
  width: number;
  height: number;
}

/** The place nearest to where `box` is, on rings of `step` px, that keeps `gap` px to every box; the same place when nothing near is free. */
export function nearestFree(boxes: readonly Box[], box: Box, step: number, gap: number): Point {
  const free = ({ x, y }: Point) =>
    !boxes.some(
      (other) =>
        x < other.x + other.width + gap &&
        other.x < x + box.width + gap &&
        y < other.y + other.height + gap &&
        other.y < y + box.height + gap,
    );
  const origin = { x: Math.round(box.x), y: Math.round(box.y) };
  const far = (point: Point) => Math.hypot(point.x - origin.x, point.y - origin.y);
  for (let ring = 0; ring <= 16; ring += 1) {
    const candidates: Point[] = [];
    for (let dx = -ring; dx <= ring; dx += 1) {
      for (let dy = -ring; dy <= ring; dy += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) candidates.push({ x: origin.x + dx * step, y: origin.y + dy * step });
      }
    }
    const found = candidates.sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x).find(free);
    if (found) return found;
  }
  return origin;
}
