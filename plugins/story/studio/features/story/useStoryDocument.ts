import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Op, Story } from "./core/index.ts";
import { errorMessage } from "./host.ts";
import { StorySync, byOthers, type EditOptions, type SaveState } from "./model/sync.ts";
import { UndoStack, inverseOf } from "./model/undo.ts";
import { lookAtStory, readStory, storyTransport, uncertainFailure, type StoryState } from "./storyClient.ts";

/** One live save queue per project, so a page closed with unsaved edits finishes saving before it is read again. */
const live = new Map<string, StorySync>();

/** Unsaved story edits in any open or just-closed Story page (asked before the tab closes). */
function anyDirty() {
  for (const sync of live.values()) if (sync.dirty) return true;
  return false;
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (event) => {
    if (!anyDirty()) return;
    for (const sync of live.values()) void sync.flush();
    event.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") for (const sync of live.values()) void sync.flush();
  });
}

export type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready" };

export interface StoryDocument {
  load: LoadState;
  story: Story | null;
  revision: number;
  storage: StoryState["storage"] | null;
  saveState: SaveState;
  saveError: string;
  dirty: boolean;
  rebases: number;
  /** How often something written elsewhere has come in. */
  adopts: number;
  clashes: number;
  /** What the other one had written where one's own words stayed. */
  clashed: string;
  /** How often a line written here a moment ago was replaced elsewhere, and the last one of them. */
  overwritten: number;
  replaced: string;
  canUndo: boolean;
  canRedo: boolean;
  /** How many steps can be taken back now. */
  depth(): number;
  /** Applies operations and records one undo step; false when they do not apply (nothing changed). */
  edit(ops: Op[], options?: EditOptions): boolean;
  /**
   * Applies and saves operations that are not the creator's edits, so they are
   * no undo step (play-test marks: Cmd+Z after a play-test undoes the last edit,
   * not the record of having played a route).
   */
  record(ops: Op[]): boolean;
  /** One undo step for something the Studio's server has put into the story already: a picture made different. */
  remember(forward: Op[], inverse: Op[]): void;
  seal(): void;
  undo(): "done" | "none" | "failed";
  redo(): "done" | "none" | "failed";
  retrySave(): void;
  /** Sends what is queued; true when nothing is left unsaved afterwards (false: failed, conflict, or new edits). */
  flush(): Promise<boolean>;
  reload(): Promise<void>;
  retryLoad(): void;
  /** A fresh read while idle (polling); true when it brought changes made elsewhere. */
  refresh(): Promise<boolean>;
}

/** The Story page's document: load, local edits, saving, conflicts and undo. */
export function useStoryDocument(projectId: string | null): StoryDocument {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [storage, setStorage] = useState<StoryState["storage"] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [, render] = useReducer((value: number) => value + 1, 0);
  const syncRef = useRef<StorySync | null>(null);
  const undoRef = useRef(new UndoStack());

  useEffect(() => {
    if (!projectId) {
      setLoad({ status: "loading" });
      return;
    }
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    const controller = new AbortController();
    setLoad({ status: "loading" });
    (async () => {
      const previous = live.get(projectId);
      if (previous) await previous.flush().catch(() => {});
      const state = await lookAtStory(projectId, controller.signal);
      if (stopped) return;
      const sync = new StorySync(storyTransport(projectId), state, { uncertain: uncertainFailure });
      live.set(projectId, sync);
      syncRef.current = sync;
      undoRef.current = new UndoStack();
      const drawn = sync.subscribe(render);
      const back = () => sync.state === "failed" && void sync.retry(); // the net is there again
      window.addEventListener("online", back);
      unsubscribe = () => {
        window.removeEventListener("online", back);
        drawn();
      };
      setStorage(state.storage);
      setLoad({ status: "ready" });
    })().catch((error) => {
      if (!stopped) setLoad({ status: "error", message: errorMessage(error) });
    });
    return () => {
      stopped = true;
      controller.abort();
      unsubscribe?.();
      const sync = syncRef.current;
      syncRef.current = null;
      if (sync)
        void sync.flush().finally(() => {
          if (live.get(projectId) === sync && !sync.dirty) live.delete(projectId);
        });
    };
  }, [projectId, attempt]);

  const edit = useCallback((ops: Op[], options: EditOptions = {}) => {
    const sync = syncRef.current;
    if (!sync || !ops.length) return false;
    const inverse = inverseOf(sync.story, ops);
    if (!inverse.ok) return false;
    if (!sync.edit(ops, options).ok) return false;
    undoRef.current.record({ forward: ops, inverse: inverse.inverse, layout: options.layout, merge: options.merge });
    return true;
  }, []);

  const record = useCallback((ops: Op[]) => {
    const sync = syncRef.current;
    if (!sync || !ops.length) return false;
    // ends a typing merge, so the next edit of a field is a step of its own
    undoRef.current.seal();
    return sync.edit(ops, {}).ok;
  }, []);

  const remember = useCallback((forward: Op[], inverse: Op[]) => {
    undoRef.current.seal();
    undoRef.current.record({ forward, inverse });
    render();
  }, []);

  const step = useCallback((which: "undo" | "redo") => {
    const sync = syncRef.current;
    const stack = undoRef.current;
    const entry = which === "undo" ? stack.peekUndo() : stack.peekRedo();
    if (!sync || !entry) return "none" as const;
    stack.seal();
    const result = sync.edit(which === "undo" ? entry.inverse : entry.forward, { layout: entry.layout });
    if (!result.ok) {
      stack.drop(which);
      render();
      return "failed" as const;
    }
    if (which === "undo") stack.undone();
    else stack.redone();
    render();
    return "done" as const;
  }, []);

  const reload = useCallback(async () => {
    const sync = syncRef.current;
    if (!projectId || !sync) return;
    const state = await readStory(projectId);
    sync.reset(state);
    undoRef.current.clear();
    setStorage(state.storage);
  }, [projectId]);

  const refresh = useCallback(async () => {
    const sync = syncRef.current;
    if (!projectId || !sync || sync.dirty || sync.state !== "saved") return false;
    const state = await lookAtStory(projectId);
    const since = sync.revision;
    if (syncRef.current !== sync || !sync.adopt(state)) return false;
    setStorage(state.storage);
    return byOthers(state, since);
  }, [projectId]);

  const sync = syncRef.current;
  const ready = load.status === "ready" && sync !== null;
  return {
    load: ready || load.status !== "ready" ? load : { status: "loading" },
    story: sync?.story ?? null,
    revision: sync?.revision ?? 0,
    storage,
    saveState: sync?.state ?? "saved",
    saveError: sync?.error ? errorMessage(sync.error) : "",
    dirty: sync?.dirty ?? false,
    rebases: sync?.rebases ?? 0,
    adopts: sync?.adopts ?? 0,
    clashes: sync?.clashes ?? 0,
    clashed: sync?.clashed ?? "",
    overwritten: sync?.overwritten ?? 0,
    replaced: sync?.replaced ?? "",
    canUndo: undoRef.current.canUndo,
    canRedo: undoRef.current.canRedo,
    depth: () => undoRef.current.undoStack.length,
    edit,
    record,
    remember,
    seal: () => undoRef.current.seal(),
    undo: () => step("undo"),
    redo: () => step("redo"),
    retrySave: () => void syncRef.current?.retry(),
    flush: async () => {
      const current = syncRef.current;
      if (!current) return true;
      await current.flush();
      return !current.dirty && current.state !== "failed" && current.state !== "conflict";
    },
    reload,
    retryLoad: () => setAttempt((value) => value + 1),
    refresh,
  };
}
