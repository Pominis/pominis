/** What each press costs that has words written (pominis/money/turns.mjs): said on it before, and the turn that comes of it takes no more. */
import { createElement, useEffect, useState } from "react";
import { chat } from "openfilm/studio";
import { Cost } from "../../../pominis/page/Cost.tsx";

export interface Turns {
  currency: string;
  /** Another outline, a shorter or a longer one. */ outline: number;
  /** The story is agreed to: its first scene written, its people and how it is told. */ begin: number;
  /** The other scenes by the careful writer, by the quick one, and their people. */ fine: number | null;
  quick: number | null;
  /** How the scenes are told that nobody has thought about yet, and one of them. */ plans: number;
  scene: number;
  /** An ending of somebody's own: two or three scenes. */ whatif: number;
  /** The scenes that are still open, by whoever writes here. */ write: number;
  /** All pictures looked at. */ look: number;
  /** All of it in another language. */ tongue: number | null;
  /** Anything that is said in the chat. */ wish: number;
  /** A step that was stopped with something missing, and the words that had begun it. */ halted: {
    goal: Goal | null;
    text: string;
  } | null;
}
/** What a step of the Studio's own is asked for (pominis/money/till.mjs `GOALS`). */
export type Goal = "outline" | "begin" | "write" | "plans" | `scene:${string}`;
/** The number of one press, for all who work for it. */
export const press = (most: number | null | undefined) => ({ id: `press-${crypto.randomUUID()}`, most: most ?? 0 });
const CHANGES = ["pominis:progress", "pominis:making", "pominis:working", "pominis:account"];
/** Null: whoever writes here is paid by nobody's credits. Undefined: not known yet, and until then no button that costs something can be pressed. */
export function useTurns(id: string): Turns | null | undefined {
  const [turns, set] = useState<Turns | null>();
  useEffect(() => {
    let off = false;
    let soon = 0;
    const read = () =>
      void fetch(`/api/pominis/making/${encodeURIComponent(id)}/turns`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (said) => off || set(said),
          () => off || set((had) => had ?? null),
        );
    const later = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(read, 300);
    };
    read();
    for (const one of CHANGES) addEventListener(one, later);
    return () => {
      off = true;
      window.clearTimeout(soon);
      for (const one of CHANGES) removeEventListener(one, later);
    };
  }, [id]);
  return turns;
}
/** On a button behind its words: the sign of credits and the number, the most it takes; nothing where nobody pays. */
export const price = (sum: number | null | undefined, currency = "credits") =>
  sum ? createElement(Cost, { sum, currency, most: true }) : null;

/**
 * Says a sentence in the conversation that is open; where nobody hears it, it stands in the box, to be sent. `press`: what stood on the button, which is the
 * most this turn may take: `most` its words, `media` pictures and voices it orders. `hand`: everything was handed over, and all turns that come of it share one sum: "begin" with it, "on" goes on within it.
 * `goal`: what is there when the step is done. `turn`: the number of this press, where somebody else works for it, too (`press`).
 * `again`: the Studio lets the last turn go on, within what was said for it.
 */
export async function sayInChat(
  text: string,
  press?: {
    id: string;
    most?: number | null;
    media?: number | null;
    goal?: Goal | null;
    turn?: string;
    hand?: "begin" | "on";
    again?: boolean;
  },
): Promise<void> {
  if (press?.most || press?.hand || press?.again)
    await fetch(`/api/pominis/making/${encodeURIComponent(press.id)}/turn`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        most: press.most ?? 0,
        media: press.media ?? 0,
        text,
        hand: press.hand,
        again: press.again,
        goal: press.goal,
        id: press.turn,
      }),
    }).catch(() => {});
  if (dispatchEvent(new CustomEvent("pominis:say", { detail: { text }, cancelable: true }))) chat.ask?.({ text, refs: [] });
}
