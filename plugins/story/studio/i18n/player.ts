/** What the player says, for the player in the Studio: from the very files the one that is given away has (player/words), so that it is said in the same words. */
import type { PlayerLabelKey } from "../features/story/player/labels.ts";

export const playerTexts = (words: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(words).flatMap(([key, word]) => (typeof word === "string" ? [[`story.player.${key}`, word]] : [])),
  ) as Record<`story.player.${PlayerLabelKey}`, string>;
