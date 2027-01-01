/**
 * Keyboard rules of the player: 1-6 pick an option while a choice is open,
 * Space toggles pause (or continues from a card), K stops and goes on wherever one is, the arrows turn the lines of
 * a scene told in pictures and in a clip lead five seconds back or on (J and L ten), as at YouTube, < and > make it slower and faster, R replays at an ending. Keys typed into a field, keys
 * with a modifier, and keys already handled elsewhere are left alone; Space on
 * a focused button or link keeps its native meaning (activate it).
 */
export type KeyAction =
  | { type: "pick"; optionId: string }
  | { type: "togglePause" }
  /** Stands still, or goes on from there; never on to the next line. */
  | { type: "hold" }
  | { type: "replay" }
  | { type: "next" }
  | { type: "previous" }
  /** Back or on in a clip, in steps of the bar (core/way.ts). */
  | { type: "steps"; by: number }
  /** Slower or faster, where the host lets the viewer choose. */
  | { type: "speed"; by: 1 | -1 }
  /** To the answer beside this one; Enter takes it, as every button. */
  | { type: "beside"; by: 1 | -1 };

export interface KeyInput {
  key: string;
  code?: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
  target?: unknown;
}

export interface KeyContext {
  /** Options of the open choice (id and 1-based number), or null when none is open. */
  options: ReadonlyArray<{ id: string; number: number }> | null;
  ended: boolean;
  /** A scene in words, over pictures or alone, is read on. */
  lines?: boolean;
  /** A clip plays and nothing is asked. */
  film?: boolean;
  /** One reads from the right: on is where the left arrow points. */
  fromRight?: boolean;
  /** Pause and resume make sense (something is playing, held or paused). */
  canPause: boolean;
}

/** What a press beside every button means: a film stands still or goes on; words go on to what comes next, whether a picture is behind them or none. The arrows turn wherever this is "next". */
export const pressMeans = (phase: string): "pause" | "next" | null =>
  phase === "scene" || phase === "choice" ? "pause" : phase === "card" ? "next" : null;

interface ElementLike {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
}

const FIELD_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]';

/** True when typing goes into this element (keys must not drive the player). */
export function isTypingTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as ElementLike;
  if (element.isContentEditable) return true;
  if (typeof element.closest === "function") return Boolean(element.closest(FIELD_SELECTOR));
  const tag = typeof element.tagName === "string" ? element.tagName.toUpperCase() : "";
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function isActivatable(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as ElementLike;
  if (typeof element.closest === "function") return Boolean(element.closest('button, a[href], [role="button"], summary'));
  const tag = typeof element.tagName === "string" ? element.tagName.toUpperCase() : "";
  return tag === "BUTTON" || tag === "A";
}

function digitOf(input: KeyInput): number | null {
  const fromCode = /^(?:Digit|Numpad)([1-6])$/.exec(input.code ?? "");
  if (fromCode) return Number(fromCode[1]);
  return /^[1-6]$/.test(input.key) ? Number(input.key) : null;
}

export function keyAction(input: KeyInput, context: KeyContext): KeyAction | null {
  if (input.defaultPrevented || input.altKey || input.ctrlKey || input.metaKey) return null;
  if (isTypingTarget(input.target)) return null;
  const digit = digitOf(input);
  if (digit !== null) {
    if (input.repeat || !context.options) return null;
    const option = context.options.find((item) => item.number === digit);
    return option ? { type: "pick", optionId: option.id } : null;
  }
  if (input.key === " " || input.key === "Spacebar" || input.code === "Space") {
    if (input.repeat || isActivatable(input.target) || !context.canPause) return null;
    return { type: "togglePause" };
  }
  if (input.key === "k" || input.key === "K" || input.code === "KeyK") {
    return input.repeat || !context.canPause ? null : { type: "hold" };
  }
  if (context.options && /^Arrow(Left|Right|Up|Down)$/.test(input.key))
    return {
      type: "beside",
      by: input.key === "ArrowDown" || ((input.key === "ArrowRight") !== Boolean(context.fromRight) && input.key !== "ArrowUp") ? 1 : -1,
    };
  if (context.lines && (input.key === "ArrowRight" || input.key === "ArrowLeft"))
    return { type: (input.key === "ArrowRight") !== Boolean(context.fromRight) ? "next" : "previous" };
  if (context.film && (input.key === "ArrowRight" || input.key === "ArrowLeft"))
    return { type: "steps", by: (input.key === "ArrowRight") !== Boolean(context.fromRight) ? 1 : -1 };
  if (context.film && /^[jl]$/i.test(input.key)) return { type: "steps", by: input.key.toLowerCase() === "l" ? 2 : -2 };
  if (input.key === "<" || input.key === ">") return { type: "speed", by: input.key === ">" ? 1 : -1 };
  const replayKey = input.key === "r" || input.key === "R" || input.code === "KeyR";
  if (replayKey && context.ended && !input.repeat) return { type: "replay" };
  return null;
}
