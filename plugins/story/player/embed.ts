/**
 * What the page around the player hears (section 6 of the format). When the
 * player stands in a frame, each event goes to the page that holds the frame,
 * and to nobody else. That page may be anybody's: it chose the story, the viewer
 * plays on it, and an event says only what the story itself has names for. This
 * player listens to nobody: no message can change the story.
 */
import { FORMAT, FORMAT_VERSION } from "../studio/features/story/core/format.ts";
import type { PlayerEvent } from "../studio/features/story/player/controller.ts";

/** The events of the format; the others (sound refused, a clip that did not load) stay inside. */
const TOLD: ReadonlySet<string> = new Set(["ready", "node", "choice", "pick", "outcome", "end", "sent", "error"]);

export interface FrameLike {
  parent: { postMessage(message: unknown, targetOrigin: string): void };
}

export function tell(
  frame: FrameLike,
  storyId: string | null,
  event: PlayerEvent | { name: "error"; code: string } | { name: "sent"; ending: string },
): void {
  if (Object.is(frame.parent, frame) || !TOLD.has(event.name)) return;
  frame.parent.postMessage({ format: FORMAT, formatVersion: FORMAT_VERSION, storyId, ...event }, "*");
}
