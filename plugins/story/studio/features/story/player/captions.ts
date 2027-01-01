import type { CaptionLook } from "../core/look.ts";

/** Caption cues of a scene (seconds on the scene's clip clock; `end` exclusive). */
export interface CaptionCue {
  start: number;
  end: number;
  text: string;
  look?: CaptionLook;
}

/** Caption cues by scene node id. */
export type CaptionMap = Readonly<Record<string, readonly CaptionCue[]>>;

/**
 * The cue showing at `seconds`, or null. Cues may arrive unsorted or
 * overlapping; the one that started last wins, so a new line replaces the
 * previous one instead of hiding behind it.
 */
export function activeCue(cues: readonly CaptionCue[] | null | undefined, seconds: number): CaptionCue | null {
  if (!cues || !Number.isFinite(seconds)) return null;
  let best: CaptionCue | null = null;
  for (const cue of cues) {
    if (!cue || typeof cue.text !== "string" || cue.text.trim() === "") continue;
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end)) continue;
    if (seconds >= cue.start && seconds < cue.end && (!best || cue.start >= best.start)) best = cue;
  }
  return best;
}

/** The cues of one scene, if any. */
export function sceneCues(captions: CaptionMap | null | undefined, node: string | null | undefined): readonly CaptionCue[] | null {
  if (!captions || !node || !Object.hasOwn(captions, node)) return null;
  const cues = captions[node];
  return Array.isArray(cues) ? cues : null;
}
