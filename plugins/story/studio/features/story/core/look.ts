/**
 * How the captions of a scene look that somebody has edited in Cut: what of it a viewer's page can show, as plain values. A page builds its own CSS of
 * them, so nothing that stands in a story somebody else has made can reach out of it: each value is one of its kind, or it is left out.
 */
import { isFiniteNumber, isObject } from "./json.ts";

export interface CaptionLook {
  /** How large against what a line has: 1 is as large. */
  scale?: number;
  color?: string;
  /** A run of colours over the words, in place of one. */
  fill?: string;
  font?: string;
  weight?: number;
  italic?: boolean;
  underline?: boolean;
  /** Between letters, in em. */
  spacing?: number;
  /** From row to row, against their size. */
  leading?: number;
  align?: "left" | "center" | "right";
  /** An edge round the letters: how wide in em, and its colour. */
  edge?: [number, string];
  /** What lies behind the words. */
  box?: string;
  shadow?: string;
  /** Where on the picture, in shares of it: from the left, how wide, and its top or its bottom edge. `middle`: `top` is the middle of the words. */
  place?: { left: number; width: number; top?: number; bottom?: number; middle?: boolean };
}

const COLOUR = String.raw`(?:#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([\d.,%\s/deg]{3,60}\)|[a-z]{3,24})`;
const ONE = new RegExp(`^${COLOUR}$`, "i");
const LENGTH = String.raw`-?[\d.]{1,8}(?:em|px|%|cqmin|cqh|vh)?`;
const SHADOW = new RegExp(String.raw`^(?:none|(?:${LENGTH}\s+){2,4}${COLOUR}(?:\s*,\s*(?:${LENGTH}\s+){2,4}${COLOUR}){0,7})$`, "i");
const FILL = new RegExp(
  String.raw`^linear-gradient\((?:-?[\d.]{1,6}deg\s*,\s*|to [a-z ]{3,12}\s*,\s*)?${COLOUR}(?:\s+[\d.]{1,6}%)?(?:\s*,\s*${COLOUR}(?:\s+[\d.]{1,6}%)?){1,8}\)$`,
  "i",
);
const FONT = /^[\p{L}\p{N}\s"',._-]{1,200}$/u;
const text = (value: unknown, rule: RegExp) =>
  typeof value === "string" && value.length <= 400 && rule.test(value.trim()) ? value.trim() : undefined;
const within = (value: unknown, least: number, most: number) =>
  isFiniteNumber(value) && value >= least && value <= most ? value : undefined;

/** Only what is one of these, whatever a file says. Null: nothing. */
export function safeLook(value: unknown): CaptionLook | null {
  if (!isObject(value)) return null;
  const { edge, place } = value;
  const share = (one: unknown) => within(one, -0.5, 1.5);
  const at =
    isObject(place) &&
    share(place.left) !== undefined &&
    within(place.width, 0.05, 1) !== undefined &&
    (share(place.top) !== undefined || share(place.bottom) !== undefined)
      ? {
          left: place.left as number,
          width: place.width as number,
          ...(share(place.top) !== undefined ? { top: place.top as number } : { bottom: place.bottom as number }),
          ...(place.middle === true ? { middle: true } : {}),
        }
      : undefined;
  const width = Array.isArray(edge) ? within(edge[0], 0, 0.5) : undefined;
  const line = Array.isArray(edge) ? text(edge[1], ONE) : undefined;
  const all: CaptionLook = {
    scale: within(value.scale, 0.2, 5),
    color: text(value.color, ONE),
    fill: text(value.fill, FILL),
    font: text(value.font, FONT),
    weight: within(value.weight, 100, 1000),
    italic: typeof value.italic === "boolean" ? value.italic : undefined,
    underline: typeof value.underline === "boolean" ? value.underline : undefined,
    spacing: within(value.spacing, -0.5, 2),
    leading: within(value.leading, 0.6, 4),
    align: (["left", "center", "right"] as const).find((one) => one === value.align),
    edge: width && line ? [width, line] : undefined,
    box: text(value.box, ONE),
    shadow: text(value.shadow, SHADOW),
    place: at,
  };
  const kept = Object.fromEntries(Object.entries(all).filter(([, one]) => one !== undefined));
  return Object.keys(kept).length ? (kept as CaptionLook) : null;
}

/** The smallest a caption of this `scale` gets, in points: in the small picture of a telephone's page one can still read it. What is meant to be small (a line of credits) may stay so. */
export const leastOf = (scale: number): number => Math.round(10 * Math.min(14, Math.max(9, 17 * scale))) / 10;
