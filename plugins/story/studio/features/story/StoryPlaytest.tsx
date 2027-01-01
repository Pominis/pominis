/**
 * Play-test: a large panel over
 * the Story page. Left: the routes (state, path, length) and where to start;
 * centre: the phone (or a landscape phone for 16:9) with the real player and
 * the transport; right: the steps of this run.
 *
 * The panel is a modal <dialog>: the graph underneath is inert (no focus, no
 * keys; the page's own key handler stands down while a dialog is open), and
 * Esc closes it. Closing stops every video at once and frees the clips.
 * What counts as "tested" is the core's rule (model/playtest.ts); a route is
 * recorded with `markRouteTested` through the page's save queue.
 */
import { type MessageKey, type Translate } from "./host.ts";
import { DEFAULT_PLAYER_LABELS, type PlayerLabels } from "./player/index.ts";

export function playerLabels(t: Translate): Partial<PlayerLabels> {
  const labels: Partial<Record<keyof PlayerLabels, string>> = {};
  for (const key of Object.keys(DEFAULT_PLAYER_LABELS) as Array<keyof PlayerLabels>) labels[key] = t(`story.player.${key}` as MessageKey);
  return labels;
}
