/** Who of the account can write the story, the preset one first, and who did last (../writing/run.mjs). Empty: the assistant writes by itself. */
import { useEffect, useState } from "react";
import { api } from "./host.ts";

export interface Writer {
  id: string;
  name: string;
  /** For the whole of it, or all that is still open. */ credits: number;
  minutes: number;
  /** For the first scene alone. */ first: number;
}
const LAST = "pominis.writer";
/** `on`: not before it is needed. */
export function useWriters(id: string, on = true): { writers: Writer[]; first: Writer | null; by: Writer | null; pick(id: string): void } {
  const [said, set] = useState<{ writers: Writer[]; first: Writer | null }>({ writers: [], first: null });
  const [picked, setPicked] = useState(() => {
    try {
      return localStorage.getItem(LAST);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!on) return undefined;
    let off = false;
    void (api(id).get(`projects/${encodeURIComponent(id)}/story/write`) as Promise<{ writers: Writer[]; first: Writer | null }>).then(
      (now) => off || set({ writers: now.writers, first: now.first ?? null }),
      () => {},
    );
    return () => {
      off = true;
    };
  }, [id, on]);
  return {
    ...said,
    by: said.writers.find((one) => one.id === picked) ?? said.writers[0] ?? null,
    pick(one) {
      setPicked(one);
      try {
        localStorage.setItem(LAST, one);
      } catch {
        /* for this time */
      }
    },
  };
}
