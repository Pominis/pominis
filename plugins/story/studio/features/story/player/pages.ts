/**
 * A story told in words alone: how it looks, and how one reads a scene that is longer than the screen. Such a scene is turned like pages: what leads on,
 * a tap, a key or the button, first brings the lines nobody has seen yet, and leads on from the last of them. So nobody misses its end.
 */
import { readingSeconds } from "../core/index.ts";

type Some = Readonly<Record<string, unknown>> | null | undefined;
/** Nothing of it is drawn or filmed. */
export const inWords = (clips: Some, pictures: Some): boolean =>
  !Object.keys(clips ?? {}).length && !Object.values(pictures ?? {}).some((list) => Array.isArray(list) && list.length);

/** Quiet colours for the ground behind the words: night, violet, wine, umber, moss, teal, petrol. */
const HUES = [222, 262, 338, 18, 95, 168, 200];
/** Each story has one of them, always the same. */
export const hueOf = (name: string): number =>
  HUES[Array.from(name).reduce((sum, sign) => (sum * 31 + sign.codePointAt(0)!) % 9973, 7) % HUES.length];

function page(root: Element | null) {
  const body = root?.querySelector<HTMLElement>(".psp-card-body");
  if (!body) return null;
  const box = body.getBoundingClientRect();
  const fades = Number.parseFloat(getComputedStyle(body).paddingBottom); // so high the rows fade at its lower edge, and at the upper one, once it was turned
  const end = box.bottom - fades + 2;
  const lines = [...body.querySelectorAll<HTMLElement>("p")].map((line) => ({ line, at: line.getBoundingClientRect() }));
  return { body, top: box.top + fades, end, lines, next: lines.find(({ at }) => at.bottom > end) };
}
/** Brings the first line that is not wholly there to the top. False: all of it was seen. */
export function turnPage(root: Element | null, smooth = true): boolean {
  const now = page(root);
  if (!now?.next || now.body.scrollHeight - now.body.clientHeight - now.body.scrollTop < 2) return false; // or it is at its end
  const { body, top, end, next } = now;
  const most = Math.max(24, end - top - 48); // a line longer than the screen: two of its rows stay; in a small picture at least one row goes
  body.dataset.turned = "true";
  body.scrollBy({ top: next.at.top - top > 8 ? Math.min(next.at.top - top, most) : most, behavior: smooth ? "smooth" : "auto" });
  return true;
}
/** How long the lines that are there now take to read. */
export function pageSeconds(root: Element | null): number {
  const now = page(root);
  const seen = now?.lines.filter(({ at }) => at.top >= now.top - 24 && at.bottom <= now.end) ?? [];
  return seen.reduce((sum, { line }) => sum + readingSeconds(line.innerText), 0) || 3;
}
