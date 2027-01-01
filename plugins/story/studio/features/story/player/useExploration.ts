import { useCallback, useEffect, useMemo, useState } from "react";
import type { StoryBody } from "../core/index.ts";
import type { PlayerSnapshot } from "./controller.ts";
import type { StoryPlayerHandle } from "./StoryPlayer.tsx";
import {
  NOTHING_SEEN,
  explored,
  keepExploration,
  readExploration,
  wayBack,
  type Exploration,
  type ExplorationStore,
} from "./exploration.ts";
import { countedEndings } from "./storyMap.ts";

export interface MapState {
  exploration: Exploration;
  endings: { seen: number; total: number };
  /** Where this viewing is: the open choice, else the scene or ending on screen. */
  here: string | null;
  open: boolean;
  /** Stops the picture while the map is up. */
  show(): void;
  close(): void;
  /** Leaves the map for a place that was seen. */
  go(node: string): void;
}

/**
 * What the viewer has seen, kept up to date while they watch, and the map's
 * comings and goings. With `kept` it is remembered in this browser, per story;
 * `before` are endings an older player remembered.
 */
export function useExploration(
  story: StoryBody,
  handle: StoryPlayerHandle | null,
  snapshot: PlayerSnapshot | null,
  kept: { store: ExplorationStore | null; storyId: string; before?: readonly string[] } | null = null,
): MapState {
  const [exploration, setExploration] = useState<Exploration>(() => {
    if (!kept) return NOTHING_SEEN;
    const known = readExploration(kept.store, kept.storyId, story);
    if (known !== NOTHING_SEEN || !kept.before?.length) return known;
    return { seen: Object.fromEntries(kept.before.map((id) => [id, ""])), options: [], whole: [], taken: [] };
  });
  /** Open; `playing`: it goes on when the map is closed. */
  const [open, setOpen] = useState<{ playing: boolean } | null>(null);
  const playback = snapshot?.playback ?? null;
  const running = playback !== null && playback.phase !== "idle" && playback.phase !== "error";
  const here = !running ? null : playback.choice?.id ?? playback.ending?.id ?? playback.node;
  // the log is a new list with every frame, so what can add to the map is named one by one
  useEffect(() => {
    if (!running) return;
    const next = explored(exploration, playback);
    if (next === exploration) return;
    setExploration(next);
    if (kept) keepExploration(kept.store, kept.storyId, story, next);
  }, [running, here, playback?.routeKey, playback?.log.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = useCallback(() => {
    if (!handle) return;
    const { phase } = handle.getSnapshot().playback;
    setOpen({ playing: (phase === "scene" || phase === "choice") && !handle.getSnapshot().paused });
    handle.pause();
  }, [handle]);
  const close = useCallback(() => {
    if (open?.playing) handle?.play();
    setOpen(null);
  }, [handle, open]);
  const go = useCallback(
    (node: string) => {
      setOpen(null);
      handle?.seek(wayBack(story, exploration, node));
    },
    [handle, story, exploration],
  );
  const endings = useMemo(() => {
    const all = countedEndings(story);
    return { seen: all.filter((id) => Object.hasOwn(exploration.seen, id)).length, total: all.length };
  }, [story, exploration]);
  return { exploration, endings, here, open: open !== null, show, close, go };
}
