/** What the page tells the line at the bottom of the window (src/status.tsx), and the one way to Play. */
import type { CheckState } from "./model/checks.ts";

export type CheckNow = CheckState & {
  /** The list of what is found stands open. */ open: boolean;
  /** The longest way in seconds, as the voices are. */ longest: number | null;
};
const known = new Map<string, CheckNow>();
export function noteStatus(project: string, value: CheckNow) {
  if (JSON.stringify(known.get(project)) === JSON.stringify(value)) return;
  known.set(project, value);
  window.dispatchEvent(new Event("pominis:status"));
}
export const statusOf = (project: string): CheckNow | null => known.get(project) ?? null;

/** The list of what the check found is to be open when the page is there. */
let checksWanted = false;
export const wantChecks = () => void (checksWanted = true);
export function checksAsked(): boolean {
  const was = checksWanted;
  checksWanted = false;
  return was;
}

/** Where a play begins: at a scene, on the way to an ending, on a route; nothing: at the beginning. */
export interface PlayFrom {
  scene?: string;
  ending?: string | null;
  route?: string | null;
}
/** To the tab Play, and it begins there (plugins/play is a bundle of its own: it reads this from the window). */
export function toPlay(from: PlayFrom) {
  (window as { pominisPlay?: PlayFrom }).pominisPlay = from;
  window.dispatchEvent(new CustomEvent("pominis:tab", { detail: "play" }));
  window.dispatchEvent(new Event("pominis:play"));
}
