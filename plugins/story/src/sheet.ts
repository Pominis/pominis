/**
 * The outline on the board. While it waits for a yes, the story it would become stands there as cards one can look at and not change, in place of the story that is there (`story`); beside
 * them stands one card with the words of it: what it is about, who is in it, what is behind it. Read again later, that card stands beside the story itself. bench.tsx says what there is,
 * the board (studio/features/story/StoryPage.tsx) has the places, and what stands in the card is drawn into it from outline.tsx (`slot`).
 */
import { useSyncExternalStore } from "react";
import type { Story } from "ours:core";
import type { OutlineFile } from "./outline.tsx";

export interface Sheet {
  title: string;
  premise: string;
  /** How long it gets, how many scenes and endings. */ size: string;
  /** Waits for a yes. */ asks: boolean;
  /** What it would become; null: it is no story yet, or it is one already. */ story: Story | null;
}
let now: { project: string; sheet: Sheet } | null = null;
let place: HTMLElement | null = null;
const heard = new Set<() => void>();
const tell = () => heard.forEach((one) => one());
const hear = (one: () => void) => (heard.add(one), () => void heard.delete(one));

export function setSheet(project: string, sheet: Sheet | null): void {
  if (!sheet && now?.project !== project) return;
  if (JSON.stringify(now?.sheet ?? null) === JSON.stringify(sheet) && now?.project === project) return;
  now = sheet && { project, sheet };
  tell();
}
export const useSheet = (project: string | null): Sheet | null =>
  useSyncExternalStore(hear, () => (project !== null && now?.project === project ? now.sheet : null));
/** Where the words of the outline are drawn: inside its card. */
export const setSlot = (element: HTMLElement | null): void => {
  if (element === place) return;
  place = element;
  tell();
};
export const useSlot = (): HTMLElement | null => useSyncExternalStore(hear, () => place);

/** The story of an outline, with what happens in each scene in the place of its lines, which nobody has written yet. */
export function asCards(story: Story | null, outline: OutlineFile): Story | null {
  if (!story) return null;
  const nodes = Object.fromEntries(
    Object.entries(story.nodes).map(([id, node]) => [
      id,
      node.kind === "scene" ? { ...node, text: outline.nodes?.[id]?.what ?? "" } : node,
    ]),
  );
  return { ...story, nodes } as Story;
}
