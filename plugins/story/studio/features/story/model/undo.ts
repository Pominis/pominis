/**
 * Session undo/redo of the Story page: each user
 * action is a group of operations stored with its exact inverse from the
 * core's `invertOp`. Undoing applies the inverse as a new edit, so it is saved
 * like any other edit and never rewrites history. Independent of the
 * project-wide undo of the canvas. Pure.
 */
import { applyOp, invertOp, type Op, type OpError, type Story } from "../core/index.ts";

export interface UndoEntry {
  forward: Op[];
  inverse: Op[];
  layout: boolean;
  merge?: string;
  at: number;
}

export type InverseResult = { ok: true; inverse: Op[]; after: Story | null } | { ok: false; error: OpError };

/** The operations that undo `ops` applied in order to `story` (computed before applying them). */
export function inverseOf(story: Story | null, ops: readonly Op[]): InverseResult {
  let current = story;
  const parts: Op[][] = [];
  for (const op of ops) {
    const inverse = invertOp(current, op);
    if (!inverse.ok) return inverse;
    const next = applyOp(current, op);
    if (!next.ok) return next;
    parts.push(inverse.ops);
    current = next.story;
  }
  return { ok: true, inverse: parts.reverse().flat(), after: current };
}

export class UndoStack {
  undoStack: UndoEntry[] = [];
  redoStack: UndoEntry[] = [];
  private readonly limit: number;
  private readonly mergeWindow: number;
  private readonly now: () => number;

  constructor(options: { limit?: number; mergeWindow?: number; now?: () => number } = {}) {
    this.limit = options.limit ?? 200;
    this.mergeWindow = options.mergeWindow ?? 1500;
    this.now = options.now ?? (() => Date.now());
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /**
   * Records an action. Consecutive edits with the same merge key within the
   * merge window (typing into one field) become one step: the newest forward
   * operations, the first inverse.
   */
  record(entry: { forward: Op[]; inverse: Op[]; layout?: boolean; merge?: string }) {
    const time = this.now();
    const top = this.undoStack[this.undoStack.length - 1];
    this.redoStack = [];
    if (entry.merge !== undefined && top?.merge === entry.merge && time - top.at <= this.mergeWindow) {
      top.forward = entry.forward;
      top.at = time;
      return;
    }
    const next: UndoEntry = { forward: entry.forward, inverse: entry.inverse, layout: entry.layout === true, at: time };
    if (entry.merge !== undefined) next.merge = entry.merge;
    this.undoStack.push(next);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
  }

  peekUndo(): UndoEntry | undefined {
    return this.undoStack[this.undoStack.length - 1];
  }

  peekRedo(): UndoEntry | undefined {
    return this.redoStack[this.redoStack.length - 1];
  }

  /** The top undo step was applied: it moves to the redo stack. */
  undone() {
    const entry = this.undoStack.pop();
    if (entry) this.redoStack.push({ forward: entry.forward, inverse: entry.inverse, layout: entry.layout, at: entry.at });
  }

  /** The top redo step was applied: it moves back to the undo stack. */
  redone() {
    const entry = this.redoStack.pop();
    if (entry) this.undoStack.push({ forward: entry.forward, inverse: entry.inverse, layout: entry.layout, at: entry.at });
  }

  /** A step that no longer applies (the story changed elsewhere) is thrown away. */
  drop(which: "undo" | "redo") {
    (which === "undo" ? this.undoStack : this.redoStack).pop();
  }

  /** Ends typing merges, so the next edit of the same field is a new step. */
  seal() {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top) delete top.merge;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }
}
