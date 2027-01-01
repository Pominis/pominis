/**
 * One way from an idea to a story, and who decides on it: the person at three places (making.tsx `NextCard`), or the assistant, which was
 * handed everything. The program keeps which (../mode.mjs); here it is seen, stopped, taken up again and changed, above the message box.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { coins, lacking, nextTakes, paidIn } from "../coins.mjs";
import { api } from "./host.ts";
import { activeLocale } from "./i18n.ts";
import { by, told } from "./words.ts";
import { ToVideo } from "./films.tsx";
import { MakingLine, NextCard, play, playable, usePictures, type Pictures } from "./making.tsx";
import { words as making } from "./makingWords.ts";
import { useProgress, type Progress } from "./outline.tsx";
import { price, sayInChat, type Goal, type Turns, useTurns } from "./turns.ts";
import { moreCredits, useCredits } from "../../../pominis/page/purse.ts";
import { openAgents, useAssistant } from "../../../pominis/page/useAssistant.ts";

const ZH = {
  now: {
    outline: "正在编写大纲",
    story: "正在编写故事",
    looks: "正在设计人物和地点",
    sample: "正在生成第一场",
    all: "正在生成其余场景",
    look: "正在检查全部内容",
  } as Record<string, string>,
  halted: "已暂停",
  /** Why, where nothing in the chat says it. */ away: "页面关闭后已中断",
  undone: "本步骤未完成",
  stop: "停止",
  goOn: "继续",
  sayGoOn: "继续",
  myself: "由我确认",
  noOutline: "大纲未完成",
  again: "重试",
  noAi: "未连接 AI",
  connect: "连接",
  sayAgain: "继续编写大纲",
  unwritten: (made: number, of: number) => `已完成 ${made}/${of} 场`,
  sayWrite: "继续编写其余场景",
  noPeople: "人物未确定",
  hand: "交给 AI 完成",
  handSay: "后续步骤由 AI 全部完成",
  about: (sum: string) => `约 ${sum}`,
  unknown: (by: string) => `由 ${by} 结算`,
  most: (sum: string) => `最多 ${sum}，按实际用量扣除。`,
  handHow: "AI 将自动检查人物、第一场和每一场，不再等待确认，有误的图片重新生成一次。可随时停止，或改为自行确认。",
};
const EN: typeof ZH = {
  now: {
    outline: "Writing the outline",
    story: "Writing the story",
    looks: "Designing the people and places",
    sample: "Making the first scene",
    all: "Making the other scenes",
    look: "Reviewing everything",
  },
  halted: "Paused",
  away: "Interrupted when the page was closed",
  undone: "This step was not finished",
  stop: "Stop",
  goOn: "Continue",
  sayGoOn: "Go on",
  myself: "Let me decide",
  noOutline: "Outline not finished",
  again: "Try again",
  noAi: "No AI is connected",
  connect: "Connect",
  sayAgain: "Go on with the outline",
  unwritten: (made, of) => `${made} of ${of} scenes are written`,
  sayWrite: "Go on and write the remaining scenes",
  noPeople: "Characters not decided",
  hand: "Let the AI finish",
  handSay: "I leave the rest to you, do it all",
  about: (sum) => `about ${sum}`,
  unknown: (by) => `billed by ${by}`,
  most: (sum) => `Up to ${sum}. You pay for what is used.`,
  handHow:
    "The AI no longer asks for approval. It reviews the people, the first scene and every other scene itself, and redraws once what is wrong. You can stop it or take over at any time.",
};
export type Auto = typeof ZH;
const words = (): Auto => told("auto", ZH, EN);
const money = (sum: number, currency: string) => coins(sum, currency, activeLocale());
export type Left = {
  minutes: number;
  pictures: number;
  /** Lines to be spoken by a service that is connected. */ voices: number;
  /** Whose prices nobody knows. */ unknown: string[];
  made: number;
  amount: number | null;
  currency: string;
  by: string | null;
  /** What of it is written and thought: the most the assistant's turn takes. */ words?: number;
};
/** What is still to be made and what that costs; asked for again whenever something of the story has changed. */
function useLeft(id: string, sign: string): Left | null {
  const [left, set] = useState<Left | null>(null);
  useEffect(() => {
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/left`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => {
          if (!off && said) set(said);
        },
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id, sign]);
  return left;
}
/** Its words, and what is drawn and spoken. */
const parts = (left: Left | null) => ({ most: left?.words, media: left?.words ? (left.amount ?? 0) - left.words : 0 });
const setMode = async (id: string, mode: "steps" | "auto", pictures?: number) => {
  await (api(id).post(`projects/${encodeURIComponent(id)}/story/mode`, { mode, ...(pictures ? { pictures } : {}) }) as Promise<unknown>);
  dispatchEvent(new Event("pominis:progress"));
};
const AGAIN = (id: string) => `pominis.again:${id}`;
const HANDED = (id: string) => `pominis.handed:${id}`; // handed over while the assistant was at something else: whatever that was, it goes on afterwards (useOnward)
type Ended = import("../../../pominis/page/say.ts").Ended;
/* How the last turn ended before somebody's eyes. `hand`: by their own doing, or broken off, and the chat says so. `undone`: the assistant has said its last word, and what is open is open still. Nothing: at work, or the page was gone. */
const HOW = (id: string) => `pominis.halted:${id}`;
const noteEnd = (id: string, how: "hand" | "undone" | null) => {
  try {
    if (how) localStorage.setItem(HOW(id), how);
    else localStorage.removeItem(HOW(id));
  } catch {
    /* then no reason is given */
  }
  if (how) dispatchEvent(new Event("pominis:progress")); // the card is there already
};
/* A press has handed it over, or one step has ended and the Studio looks for the next: it takes a moment until the assistant begins, and in between nothing is paused. If it has not begun by then, the card says so. */
const MOMENT = 6000;
let begun = { id: "", at: 0 };
function useBegun(id: string): boolean {
  const [, again] = useState(0);
  const left = begun.id === id ? begun.at + MOMENT - Date.now() : 0;
  const soon = left > 0;
  useEffect(() => {
    if (!soon) return undefined;
    const over = setTimeout(() => again((n) => n + 1), left);
    return () => clearTimeout(over);
  }, [soon, begun.at]);
  return soon;
}
/**
 * Everything was handed over, the assistant has said its last word, and what is open is its own to do: then the Studio says "go on", to be read in the chat, once for
 * each step (../mode.mjs `went`). Never after a stop, whichever button it was, nor after an error or while a service lacks; not when the person has said something of
 * their own or has begun to; and what is being made is waited for. In all these cases the card stays, with its button.
 */
function useOnward(id: string) {
  const say = words();
  const ours = useRef(say);
  ours.current = say;
  useEffect(() => {
    let turn = 0; // what happens next makes the end that is looked at an old one
    const of = (event: Event) => (event as CustomEvent<{ project?: string }>).detail?.project === id;
    const look = async (one: Ended, mine: number) => {
      const p = await fetch(`/api/pominis/making/${encodeURIComponent(id)}/pictures`).then(
        (res) => (res.ok ? (res.json() as Promise<Partial<Pictures>>) : null),
        () => null,
      );
      if (mine !== turn || !p) return;
      if (one.typed()) return noteEnd(id, "hand");
      if (p.run?.state === "running") {
        begun = { id, at: Date.now() }; // nothing is paused in the moment between its end and the next step
        return void setTimeout(() => mine === turn && void look(one, mine), 3000);
      }
      const lacks =
        Object.values(p.offers ?? {}).some((offer) => offer?.blocked === "service") || p.looks?.some(({ state }) => state === "failed");
      if (lacks || (p.run?.state === "stopped" && p.run.left > 0)) return noteEnd(id, "undone");
      const said = (await api(id)
        .post(`projects/${encodeURIComponent(id)}/story/onward`, { over: p.over === true })
        .catch(() => null)) as {
        step?: string | null;
      } | null;
      if (said?.step && mine === turn && !one.typed()) void sayInChat(ours.current.sayGoOn, { id, hand: "on" });
      else if (said && !said.step) {
        begun = { id: "", at: 0 };
        noteEnd(id, "undone");
      }
    };
    /* The outline has come and its check still finds something wrong: nobody stands before a button that cannot be pressed. It is gone on with by itself, twice at most, within the sum that was said. */
    const finish = async (one: Ended, mine: number) => {
      const now = (await api(id)
        .get(`projects/${encodeURIComponent(id)}/story/progress`)
        .catch(() => null)) as Progress | null;
      const { outline } = now ?? {};
      if (mine !== turn || one.typed() || !outline?.value || outline.agreed) return;
      const key = AGAIN(id);
      const times = Number(sessionStorage.getItem(key) ?? 0);
      if (outline.ready || times >= 2) return void (outline.ready && sessionStorage.removeItem(key));
      sessionStorage.setItem(key, String(times + 1));
      void sayInChat(ours.current.sayAgain, { id, again: true });
    };
    const ended = (event: Event) => {
      if (!of(event)) return;
      const one = (event as CustomEvent<Ended>).detail;
      const mine = (turn += 1);
      if (one.clean) setTimeout(() => mine === turn && void finish(one, mine), 300);
      const handed = sessionStorage.getItem(HANDED(id)) !== null;
      sessionStorage.removeItem(HANDED(id));
      const theirs = !one.first && ![ours.current.sayGoOn, ours.current.handSay].includes(one.prompt.trim());
      if (!one.clean || (!handed && theirs)) return noteEnd(id, "hand");
      begun = { id, at: Date.now() - 2000 };
      setTimeout(() => mine === turn && void look(one, mine), 500);
    };
    const old = (event: Event) => {
      if (event.type === "pominis:halt") {
        sessionStorage.removeItem(HANDED(id));
        noteEnd(id, "hand");
      } else if (!of(event) || !(event as CustomEvent<{ working: boolean }>).detail.working) return;
      else noteEnd(id, null);
      turn += 1;
    };
    addEventListener("pominis:ended", ended);
    addEventListener("pominis:halt", old);
    addEventListener("pominis:working", old);
    return () => {
      turn += 1;
      removeEventListener("pominis:ended", ended);
      removeEventListener("pominis:halt", old);
      removeEventListener("pominis:working", old);
    };
  }, [id]);
}

function HandOver({ id, progress, working, pictures }: { id: string; progress: Progress; working: boolean; pictures: Pictures | null }) {
  const say = words();
  const [busy, setBusy] = useState(false);
  const left = useLeft(
    id,
    JSON.stringify([
      progress.now,
      progress.size?.pictures,
      pictures?.made,
      pictures?.planned,
      pictures?.offers.looks?.amount,
      pictures?.voiced?.length,
    ]),
  );
  const cost =
    /* out of the credits the most it could take is no price of it: it stands in the tip, and what is spent on the card while it is made */ !left ||
    (!left.pictures && !left.voices) ||
    !left.by ||
    left.words ? null : (
      <small>
        {by({ zh: "，", en: ", ", ja: "、" })}
        {left.amount === null ? say.unknown(left.unknown[0] ?? left.by) : say.about(money(left.amount, left.currency))}
      </small>
    );
  const press = async () => {
    setBusy(true);
    begun = { id, at: Date.now() };
    try {
      await setMode(id, "auto", left ? left.pictures + left.made : undefined);
      if (working) sessionStorage.setItem(HANDED(id), "1");
      else await sayInChat(say.handSay, { id, ...parts(left), hand: "begin" });
    } finally {
      setBusy(false);
    }
  };
  if (left && !left.pictures) return null; // nothing to be drawn is left: "the rest" would be nothing
  const rest = pictures?.offers.all;
  if (left && rest && !rest.blocked && pictures!.agreed && rest.count === left.pictures) return null; // the button above it is this very thing, with its price
  return (
    <button
      type="button"
      className="pominis pom-hand"
      data-testid="hand-over"
      disabled={busy || !left}
      title={left?.words && left.amount !== null ? `${say.handHow} ${say.most(money(left.amount, left.currency))}` : say.handHow}
      onClick={() => void press()}
    >
      {say.hand}
      {cost}
    </button>
  );
}

function AutoCard({ id, progress, working, pictures: p }: { id: string; progress: Progress; working: boolean; pictures: Pictures | null }) {
  const say = words();
  const { store } = usePictures(id);
  const run = p?.run;
  const drawing = run?.state === "running";
  const soon = useBegun(id);
  const going = working || drawing || soon;
  const left = useLeft(id, JSON.stringify([progress.now, p?.made, p?.planned, going]));
  const credits = useCredits();
  const turns = useTurns(id);
  const open = run?.state === "stopped" && run.left > 0;
  const next = nextTakes({ now: p?.over ? null : progress.now, pictures: p, turns });
  const poor = lacking(next, credits) > 0;
  /* of a lot that was begun all that is left was agreed to */ const lack = lacking(open ? run.rest : next, credits);
  const how = localStorage.getItem(HOW(id));
  const why = going
    ? null
    : open && run.why !== "balance" && run.said
    ? run.said
    : (open || poor) && lack
    ? making().poor(money(lack, "credits"))
    : how === null && p
    ? say.away
    : how === "undone"
    ? say.undone
    : null;
  /* not even one more of a lot that was begun: a press would do nothing, and what there is can be played */ const out = poor && open;
  const plays = out && playable(p);
  const step = progress.steps.find((one) => one.id === progress.now);
  const stop = () => {
    begun = { id: "", at: 0 };
    dispatchEvent(new Event("pominis:halt"));
    if (drawing) void store.press("stop");
  };
  const goOn = async () => {
    begun = { id, at: Date.now() };
    if (run?.state === "stopped" && run.left > 0) await store.press("go", { run: run.id });
    await sayInChat(say.sayGoOn, { id, ...parts(left), hand: "begin" });
  };
  const title = !going
    ? say.halted
    : drawing
    ? making().title[run!.what]
    : `${say.now[p?.over ? "look" : progress.now ?? "look"]}${progress.now === "story" && step?.of ? ` ${step.made}/${step.of}` : ""}`;
  return (
    <section className="pominis pom-next" data-testid="auto" data-state={going ? "going" : "halted"} aria-label={title}>
      <h2>{title}</h2>
      {why && <p data-testid="auto-why">{why}</p>}
      {drawing ? (
        <MakingLine id={id} bare />
      ) : (
        p &&
        (p.paid?.sum > 0 || p.paid?.unknown > 0) && (
          <p data-testid="auto-spent">
            {making().paid(
              p.paid.sum > 0 ? paidIn(p.paid, activeLocale()) : null,
              p.paid.maybe ? money(p.paid.maybe, p.paid.currency) : null,
              p.paid.unknown,
              p.paid.by,
              p.paid.about,
            )}
          </p>
        )
      )}
      <footer>
        {going ? (
          <button type="button" data-testid="auto-stop" onClick={stop}>
            {say.stop}
          </button>
        ) : (
          <>
            {plays && (
              <button type="button" className="is-go" data-testid="next-play" onClick={() => play(null)}>
                {making().playNow}
              </button>
            )}
            {poor && (
              <button type="button" className={plays ? undefined : "is-go"} data-testid="auto-buy" onClick={moreCredits}>
                {making().buy}
              </button>
            )}
            {!out && (
              <button
                type="button"
                className={poor ? undefined : "is-go"}
                data-testid="auto-go"
                title={left?.words && left.amount !== null ? say.most(money(left.amount, left.currency)) : undefined}
                onClick={() => void goOn()}
              >
                {say.goOn}
              </button>
            )}
          </>
        )}
        <button type="button" data-testid="auto-steps" onClick={() => void setMode(id, "steps")}>
          {say.myself}
        </button>
      </footer>
    </section>
  );
}

/** Somebody has begun and nobody works at it: what is there, and one press that goes on; where no assistant can, one that leads to where one is connected. */
function Halted({
  id,
  progress,
  written,
}: {
  id: string;
  progress: Progress;
  /** What has to be written now is written. */ written: boolean;
}) {
  const say = words();
  const turns = useTurns(id);
  const alone = useAssistant().ready === false;
  const credits = useCredits();
  const { story } = progress;
  const [title, text, most, goal]: [string, string, number | null | undefined, Goal] =
    story && written
      ? [say.noPeople, say.sayGoOn, turns?.plans, "plans"]
      : story
      ? [say.unwritten(story.scenes.length - story.unwritten.length, story.scenes.length), say.sayWrite, turns?.write, "write"]
      : [say.noOutline, say.sayAgain, turns?.outline, "outline"];
  return (
    <section className="pominis pom-next" data-testid="halted" aria-label={title}>
      <h2>{title}</h2>
      {alone && <p>{say.noAi}</p>}
      <footer>
        {!alone && credits === 0 ? (
          <button type="button" className="is-go" data-testid="halted-buy" onClick={moreCredits}>
            {making().buy}
          </button>
        ) : (
          <button
            type="button"
            className="is-go"
            data-testid="halted-go"
            disabled={!alone && turns === undefined}
            onClick={() => (alone ? openAgents() : void sayInChat(text, { id, most, goal }))}
          >
            {alone ? say.connect : text === say.sayGoOn ? say.goOn : say.again}
            {!alone && price(most)}
          </button>
        )}
      </footer>
    </section>
  );
}
/** A step has taken more than twice what was said for it, and something it was asked for is missing: one press goes on, with a sum of its own. */
function Paused({ id, turns }: { id: string; turns: Turns }) {
  const say = words();
  const credits = useCredits();
  const { goal, text } = turns.halted!;
  const kind = goal?.split(":")[0] as "outline" | "begin" | "write" | "plans" | "scene" | undefined;
  const most = kind ? turns[kind] : turns.wish;
  return (
    <section className="pominis pom-next" data-testid="paused" aria-label={say.halted}>
      <h2>{say.halted}</h2>
      <footer>
        {credits === 0 ? (
          <button type="button" className="is-go" data-testid="halted-buy" onClick={moreCredits}>
            {making().buy}
          </button>
        ) : (
          <button
            type="button"
            className="is-go"
            data-testid="paused-go"
            onClick={() => void sayInChat(kind ? text : say.sayGoOn, { id, most, goal })}
          >
            {say.goOn}
            {price(most)}
          </button>
        )}
      </footer>
    </section>
  );
}
/** Nobody has worked for some seconds: between two steps of an assistant it is quiet, too. */
function useQuiet(working: boolean) {
  const [quiet, set] = useState(false);
  useEffect(() => {
    set(false);
    if (working) return;
    const soon = setTimeout(() => set(true), 4000);
    return () => clearTimeout(soon);
  }, [working]);
  return quiet && !working;
}

function Now({ id, working, talked }: { id: string; working: boolean; talked: boolean }) {
  const progress = useProgress(id);
  const { pictures: p } = usePictures(id);
  useOnward(id);
  const quiet = useQuiet(working);
  const turns = useTurns(id);
  if (!progress) return null;
  const begun = Boolean(progress.outline?.value || progress.story) || working;
  /** Nothing is left that goes on by itself: all is there, or what is not could not be made, a picture or a voice. Then the card names it and offers it again. */
  const over = progress.now === null || p?.over === true;
  if (progress.mode === "auto" && begun && (!over || working))
    return <AutoCard id={id} progress={progress} working={working} pictures={p} />;
  const { outline, story } = progress;
  const itself = progress.writing?.state === "writing" || progress.writing?.state === "reading"; // the Studio writes it, whoever is quiet
  /* the first scene stands alone, or the rest of the story waits to be asked for: nobody is late with it */ const apart =
    progress.part === "rest" || (progress.part === "first" && !story?.unwritten.includes(story.scenes[0]));
  const open = story && !itself && ((!apart && story.unwritten.length > 0) || (p !== null && !p.came && !p.looks?.length)); // scenes, or everybody in them
  if (!working && !itself && progress.mode !== "auto" && turns?.halted) return <Paused id={id} turns={turns} />;
  if (quiet && talked && (story ? outline?.value && outline.agreed && open : !outline?.value))
    return <Halted id={id} progress={progress} written={apart || !story?.unwritten.length} />;
  return (
    <>
      <NextCard id={id} working={working} Video={ToVideo} />
      {progress.mode !== "auto" && begun && !over && !p?.came && !story?.broken && (story || !outline || outline.ready) && (
        <HandOver id={id} progress={progress} working={working} pictures={p} />
      )}
    </>
  );
}

/** The card's place, wherever the chat stands (pominis/page/window.mjs). */
export function InChat({
  id,
  working,
  talked = true,
}: {
  id: string;
  working: boolean;
  /** Something was said in the chat already. */ talked?: boolean;
}) {
  const [slot, setSlot] = useState<Element | null>(null);
  useEffect(() => {
    const find = () => setSlot((was) => (was?.isConnected ? was : document.querySelector("[data-pominis-next]")));
    find();
    const soon = setInterval(find, 500);
    return () => clearInterval(soon);
  }, []);
  return slot && createPortal(<Now id={id} working={working} talked={talked} />, slot);
}
