import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./host.ts";
import type { Making } from "./model/make.ts";
import { readMaking } from "./storyClient.ts";

/** Something was agreed to outside the panel: the yes in the chat. */
export const MAKING_CHANGED = "pominis:making";
const SETTLE_MS = 200;
/** While something is being made the canvas tells about every result; this only catches what it does not tell (pauses, plans). */
const BUSY_MS = 3000;

export interface MakeState {
  /** Null until it was read once, and when the service has no such route. */
  making: Making | null;
  error: string;
  /** Something asked for here is on its way. */
  busy: boolean;
  /** Runs a request that answers with the new state; its failure is kept as `error` and given back as false. */
  run(work: (project: string) => Promise<Making>): Promise<boolean>;
  refresh(): void;
}

/** How far the pictures, voices and music are: read after every change of the canvas (`cursor`) and of the saved story (`revision`), and while they are being made. */
export function useMake(projectId: string | null, cursor: number | null, revision: number): MakeState {
  const [state, setState] = useState<{ projectId: string | null; making: Making | null; error: string }>({
    projectId: null,
    making: null,
    error: "",
  });
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);
  const changes = useRef(0);
  const making = state.projectId === projectId ? state.making : null;
  const running = making?.run?.state === "running" || making?.run?.state === "pausing";
  useEffect(() => {
    if (!projectId || cursor === null) return;
    const controller = new AbortController();
    const before = changes.current;
    const timer = window.setTimeout(() => {
      readMaking(projectId, controller.signal).then(
        (value) =>
          before === changes.current &&
          !controller.signal.aborted &&
          setState((current) => ({ projectId, making: value, error: current.projectId === projectId ? current.error : "" })),
        () => {}, // what was known stays; the next change reads again
      );
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, cursor, revision, again]);
  useEffect(() => {
    const look = () => setAgain((value) => value + 1);
    window.addEventListener(MAKING_CHANGED, look);
    return () => window.removeEventListener(MAKING_CHANGED, look);
  }, []);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => document.visibilityState === "visible" && setAgain((value) => value + 1), BUSY_MS);
    return () => window.clearInterval(timer);
  }, [running]);
  const run = useCallback(
    async (work: (project: string) => Promise<Making>) => {
      if (!projectId) return false;
      setBusy(true);
      try {
        const value = await work(projectId);
        changes.current += 1;
        setState({ projectId, making: value, error: "" });
        return true;
      } catch (error) {
        setState((current) => ({ ...current, error: errorMessage(error) }));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [projectId],
  );
  return {
    making,
    error: state.projectId === projectId ? state.error : "",
    busy,
    run,
    refresh: useCallback(() => setAgain((value) => value + 1), []),
  };
}
