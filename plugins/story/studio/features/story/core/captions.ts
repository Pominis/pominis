/**
 * Caption cues from a timeline's text (one definition for all who need them).
 *
 * Input: a timeline document's `data` (`{fps, overlays: [{start, end, text, y?}]}`,
 * upstream `TimelineData`); anything else gives no cues. Rules:
 * - Timing is the overlay's on-screen frames, exactly as the renderer draws it
 *   (upstream `timelineTextFrameRange`: frames ceil(start*fps) to ceil(end*fps),
 *   end exclusive), in seconds rounded to the millisecond (WebVTT's precision).
 * - Text is plain: styling tags a subtitle file may carry (`<i>`, `<b>`, `<c.x>`,
 *   `<font ...>`, `{\an8}`) are removed, tabs become spaces, runs of spaces
 *   collapse, each line is trimmed, empty lines are dropped. Author line breaks
 *   are kept. An overlay with no text left gives no cue.
 * - Overlapping overlays are split at every start and end into consecutive,
 *   non-overlapping cues, as a subtitle file expects; each cue shows every
 *   overlay on screen then, ordered by start, then height on screen (top
 *   first), then document order. Touching cues with the same text are merged.
 * - At most CUE_MAX_LINES lines per cue: with one overlay, its lines after the
 *   first are joined into the second; with several, each overlay is one line and
 *   the overlays after the first are joined into the second. Lines are joined
 *   with a space, or with nothing next to CJK and other wide characters.
 *   Long lines are not wrapped here: the player wraps them.
 *
 * Pure; imports nothing outside the core folder.
 */
import type { CaptionLook } from "./look.ts";

export interface Cue {
  /** Seconds on the scene's clip clock. */
  start: number;
  /** Seconds, exclusive. */
  end: number;
  /** Plain text; "\n" between lines (at most CUE_MAX_LINES lines). */
  text: string;
  /** How it looks, where somebody has given it a look of its own in Cut. */
  look?: CaptionLook;
}

/** Caption languages in the order they are listed everywhere: the episode's own first, then by tag. */
export function captionOrder(languages: Iterable<string>, own: string): string[] {
  return [...new Set(languages)].sort((a, b) => Number(a !== own) - Number(b !== own) || (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * What each scene shows when `language` is chosen: its captions in that
 * language, else in the first of `order` it has. A line in another language
 * says more than none.
 */
export function inLanguage<T>(
  scenes: Readonly<Record<string, Readonly<Record<string, T>>>>,
  language: string | null,
  order: readonly string[],
): Record<string, T> {
  const wanted = language === null ? order : [language, ...order];
  return Object.fromEntries(
    Object.entries(scenes).flatMap(([scene, languages]) => {
      const found = wanted.find((tag) => Object.hasOwn(languages, tag));
      return found === undefined ? [] : [[scene, languages[found]]];
    }),
  );
}

/** Code points of scripts written without spaces between words (CJK, kana, Hangul, full-width forms). */
const WIDE: ReadonlyArray<readonly [number, number]> = [
  [0x1100, 0x115f],
  [0x2e80, 0x303e],
  [0x3041, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xa000, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x20000, 0x2fffd],
  [0x30000, 0x3fffd],
];

export function wide(char: string | undefined): boolean {
  if (char === undefined) return false;
  const code = char.codePointAt(0)!;
  return WIDE.some(([low, high]) => code >= low && code <= high);
}
