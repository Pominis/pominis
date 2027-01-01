/**
 * "What if…?" on the page of an ending, in Play only (a file a friend gets has nobody who could write): what one would have wanted at one of
 * the choices one has met, in one sentence. The page notes where and by which way, the assistant hears the sentence (../whatif.mjs).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { enumerateRoutes, routeSteps, type Story } from "ours:core";
import { api } from "./host.ts";
import { Cost } from "../../../pominis/page/Cost.tsx";
import { sayInChat, useTurns } from "./turns.ts";
import { told } from "./words.ts";
import { say } from "./say.ts";
import { finished } from "../studio/features/story/model/kinds.ts";

const NEW = { pictures: 7, voices: 14 }; // of a way as they come out (../whatif.mjs)
const WORDS = {
  zh: {
    title: "如果……？",
    how: "输入你想要的情节，从该处写自己的结局",
    at: "起始选择",
    of: (name: string) => `从「${name}」开始`,
    field: "如果让他自己去说",
    go: "写自己的结局",
    said: "AI 正在创作。完成后可通过对话中的链接观看。",
    there: (label: string) => `你的结局已生成，从「${label}」开始。`,
    play: "观看",
    closed: "作者未开放改编，请先联系作者。",
    say: (words: string, name: string) => `如果……？在「${name}」这里：${words}`,
  },
  en: {
    title: "What if…?",
    how: "Say what you would have wanted, and get your own ending from there",
    at: "From which choice",
    of: (name: string) => `At “${name}”`,
    field: "What if he says it himself",
    go: "Write your own ending",
    said: "The AI is writing it. When it is done, the link in the chat opens it.",
    there: (label: string) => `Your ending is in the story now. It begins with “${label}”.`,
    play: "Play it",
    closed: "The author wants to be asked first.",
    say: (words: string, name: string) => `What if…? At “${name}”: ${words}`,
  },
};
export type WhatIf = (typeof WORDS)["zh"];
type Option = { id: string; label?: unknown; to?: string };
const optionsAt = (story: Story, node: string) => ((story.nodes[node] as { options?: Option[] } | undefined)?.options ?? []) as Option[];
/** `story`: as it is played here; `now`: as it is by now, with the ending that was written meanwhile. */
export function WhatIf({
  id,
  story,
  now,
  route,
  onPlay,
}: {
  id: string;
  story: Story;
  now: Story;
  route: string;
  onPlay(scene: string): void;
}) {
  const words: WhatIf = told("whatif", WORDS.zh, WORDS.en);
  const way = useMemo(() => {
    const { routes } = enumerateRoutes(story);
    return (routes.find((one) => one.key === route) ?? routes.find((one) => one.key.endsWith(`-${route}`)))?.key ?? route;
  }, [story, route]); // who has begun at a scene has picked only what came after it
  const asks = useMemo(
    () =>
      (routeSteps(story, way) ?? [])
        .filter((step) => story.nodes[step.node].kind === "choice" && step.option !== undefined && !step.only)
        .map((step) => step.node),
    [story, way],
  );
  const name = (node: string) => say(story, story.nodes[node].title) || say(story, (story.nodes[node] as { prompt?: unknown }).prompt);
  const [at, setAt] = useState(asks.at(-1) ?? "");
  const [wish, setWish] = useState("");
  const [state, setState] = useState<"open" | "busy" | "said" | "closed">("open");
  const [had, setHad] = useState<Option[]>([]); // what one could pick there before
  const [sum, setSum] = useState<{ amount: number; currency: string } | null>(null);
  const turns = useTurns(id);
  const all = sum && sum.amount + (sum.currency === turns?.currency ? turns.whatif : 0);
  useEffect(() => {
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/estimate?pictures=${NEW.pictures}&voices=${NEW.voices}&looks=0`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (cost) => {
          const all = [cost?.pictures, cost?.voices].filter((one) => typeof one?.sum === "number");
          if (!off && all.length)
            setSum({ amount: all.reduce((most: number, one: { sum: number }) => most + one.sum, 0), currency: all[0].currency });
        },
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id]);
  const mine = state === "said" ? optionsAt(now, at).find((one) => !had.some(({ id: old }) => old === one.id)) : undefined;
  /* the assistant has said its last word and there is no new option: why stands in the chat, and the sentence can be sent again or changed */
  const there = useRef(false);
  there.current = Boolean(mine);
  useEffect(() => {
    if (state !== "said") return;
    let soon = 0;
    const ended = (event: Event) => {
      const one = (event as CustomEvent<{ project: string; prompt: string }>).detail;
      if (one.project === id && one.prompt.includes(wish.trim())) soon = window.setTimeout(() => !there.current && setState("open"), 5000);
    };
    addEventListener("pominis:ended", ended);
    return () => {
      window.clearTimeout(soon);
      removeEventListener("pominis:ended", ended);
    };
  }, [state, id, wish]);
  if (!asks.length || !finished(story)) return null;
  const send = async () => {
    if (!wish.trim() || state !== "open") return;
    setState("busy");
    try {
      const answer = (await api(id).post(`projects/${encodeURIComponent(id)}/story/whatif`, { choice: at, way, say: wish.trim() })) as {
        refused?: { code: string };
      };
      if (answer.refused) {
        setState(answer.refused.code === "closed" ? "closed" : "open");
        return;
      }
      const text = words.say(wish.trim(), name(at));
      await sayInChat(text, { id, most: turns?.whatif, media: sum?.currency === turns?.currency ? sum?.amount : 0 });
      setHad(optionsAt(now, at));
      setState("said");
    } catch {
      setState("open");
    }
  };
  return (
    <form
      className="pof-whatif"
      data-testid="whatif"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <b>{words.title}</b>
      {mine?.to ? (
        <>
          <p role="status">{words.there(say(now, mine.label))}</p>
          <button type="button" className="psp-button" data-testid="whatif-play" onClick={() => onPlay(mine.to!)}>
            {words.play}
          </button>
        </>
      ) : state === "said" || state === "closed" ? (
        <p role="status">{words[state]}</p>
      ) : (
        <>
          <p>{words.how}</p>
          {asks.length > 1 && (
            <select
              aria-label={words.at}
              title={words.at}
              value={at}
              data-testid="whatif-at"
              onChange={(event) => setAt(event.target.value)}
            >
              {asks.map((node) => (
                <option key={node} value={node}>
                  {words.of(name(node))}
                </option>
              ))}
            </select>
          )}
          <input
            value={wish}
            maxLength={120}
            placeholder={words.field}
            aria-label={words.title}
            data-testid="whatif-say"
            onChange={(event) => setWish(event.target.value)}
          />
          <button type="submit" className="psp-button" disabled={!wish.trim() || state === "busy"} data-testid="whatif-go">
            {words.go}
            {all ? <Cost sum={all} currency={sum!.currency} most /> : null}
          </button>
        </>
      )}
    </form>
  );
}
