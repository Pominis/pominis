/** What the assistant's last answer changed, card by card, until somebody has looked at it. The way back is OpenFilm's, under the answer in the chat. */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Was } from "./model/changes.ts";
import { readAssistantTurn, type AssistantTurn } from "./storyClient.ts";

/** The cards somebody has looked at since, in this browser. */
const SEEN = "pominis.studio.turns.seen";
const NOTHING: Was = {};

function keptSeen(): { turn: string; cards: string[] } {
  try {
    const value = JSON.parse(localStorage.getItem(SEEN) ?? "null") as { turn?: unknown; cards?: unknown } | null;
    if (value && typeof value.turn === "string" && Array.isArray(value.cards)) return { turn: value.turn, cards: value.cards.map(String) };
  } catch {
    /* none kept */
  }
  return { turn: "", cards: [] };
}

/** Read when it has finished and after every new version of the story: `was`, what the cards it changed said before, those nobody has looked at yet; `see`: somebody has. */
export function useAssistantTurn(projectId: string | null, revision: number, answering: boolean): { was: Was; see(card: string): void } {
  const [turn, setTurn] = useState<AssistantTurn | null>(null);
  const [seen, setSeen] = useState(keptSeen);
  useEffect(() => {
    if (answering || !projectId) return;
    const controller = new AbortController();
    readAssistantTurn(projectId, controller.signal).then(
      (value) => !controller.signal.aborted && setTurn(value),
      () => {},
    );
    return () => controller.abort();
  }, [projectId, revision, answering]);
  const id = turn?.turn ?? "";
  const was = useMemo(() => {
    if (answering || !turn) return NOTHING;
    const looked = seen.turn === id ? seen.cards : [];
    return Object.fromEntries(Object.entries(turn.was).filter(([card]) => !looked.includes(card)));
  }, [answering, turn, seen, id]);
  const see = useCallback(
    (card: string) =>
      setSeen((current) => {
        const next = { turn: id, cards: [...new Set([...(current.turn === id ? current.cards : []), card])] };
        try {
          localStorage.setItem(SEEN, JSON.stringify(next));
        } catch {
          /* until the page is left */
        }
        return next;
      }),
    [id],
  );
  return { was, see };
}
