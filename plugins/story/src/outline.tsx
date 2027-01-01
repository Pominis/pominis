/**
 * The outline of a story, on the board where the story will stand: people, what is behind it, the endings, how big it gets, and the few presses that answer it. What it shows comes from the project's files (../plan.mjs); a press that means a sentence
 * says it in the chat (pominis/page/say.ts), so the conversation holds everything that was decided.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { projectEvents } from "openfilm/studio";
import type { Story } from "ours:core";
import { api } from "./host.ts";
import { coins } from "../coins.mjs";
import { Cost } from "../../../pominis/page/Cost.tsx";
import { activeLocale, bench } from "./i18n.ts";
import { price, sayInChat, useTurns, press as onePress } from "./turns.ts";
import { useWriters } from "./writers.ts";

type Option = {
  id: string;
  label: string;
  then?: string;
  to?: string;
  /** What in the picture is tapped for it. */ on?: string;
  if?: unknown;
};
type Node = {
  kind: string;
  title?: string;
  what?: string;
  prompt?: string;
  timer?: number;
  default?: string;
  timeout?: { to?: string; then?: string };
  options?: Option[];
  next?: string;
  cases?: { to?: string }[];
  else?: string;
  setback?: boolean;
  hidden?: boolean;
  remarks?: { by?: string; text?: string }[];
  message?: { by?: string; text?: string };
};
export type OutlineFile = {
  title?: string;
  premise?: string;
  truth?: string;
  people?: { name: string; you?: boolean; about?: string }[];
  nodes?: Record<string, Node>;
  start?: string;
  other?: string[];
  length?: string;
  aspect?: string;
};
type Length = "short" | "normal" | "long" | "film";
export type Size = {
  length: Length;
  seconds: number;
  scenes: number;
  choices: number;
  endings: number;
  pictures: number;
  voices: number;
  /** In a story that becomes a film: lines somebody says, each a shot, and all its shots; else 0. */ said: number;
  shots: number;
  minutes: [number, number];
  /** The other kind this story could be, a storyboard or a film, and what one usually needs. */ other?: {
    length: Length;
    pictures: number;
    voices: number;
    said: number;
    shots: number;
  };
};
export type Progress = {
  /** An ordinary video: a film, and no story. */ film?: boolean;
  now: string | null;
  size: Size | null;
  /** Own pictures of people nobody has described yet (../hand.mjs). */ brought?: Record<string, string>;
  /** Who decides on the way (../mode.mjs). */ mode?: "steps" | "auto";
  /** What stands apart now (../plan.mjs): the first scene before all else, or the rest that waits to be asked for. */ part?:
    | "first"
    | "rest"
    | null;
  steps: { id: string; state: "done" | "now" | "next"; made?: number; of?: number }[];
  /** Which of them is done for itself, whatever stands before it. */ done?: Record<
    "outline" | "story" | "looks" | "sample" | "all",
    boolean
  >;
  outline: {
    /** What of the person's script is in no scene, on purpose. */ left?: { from: number; to: number; words: string }[];
    value: OutlineFile | null;
    agreed: boolean;
    ready: boolean;
    replaces: boolean;
    story: Story | null;
  } | null;
  story: { /** Why it cannot be read. */ broken?: string | null; scenes: string[]; unwritten: string[] } | null;
  /** The Studio writes the scenes itself: how far it is, or why it has stopped. */ writing?: {
    state: "writing" | "reading" | "done" | "stopped";
    why?: string;
    now?: string;
    name?: string;
  } | null;
};
type Cost = { count: number; service: string | null; sum: number | null; currency: string };

/** The five steps of a project from its files; read again whenever one of them changes. For the page, and for whoever shows the steps. */
export function useProgress(id: string): Progress | null {
  const [now, set] = useState<Progress | null>(null);
  useEffect(() => {
    if (!id) return;
    let off = false;
    let asked = 0;
    const look = async () => {
      const mine = (asked += 1);
      const said = await (api(id).get(`projects/${encodeURIComponent(id)}/story/progress`) as Promise<Progress>).catch(() => null);
      if (!off && mine === asked && said) set(said);
    };
    void look();
    const stop = projectEvents(id, (event: { type: string; data?: unknown }) => {
      if (event.type === "files" || (event.data as { progress?: boolean } | undefined)?.progress) void look();
    });
    addEventListener("pominis:progress", look);
    return () => {
      off = true;
      stop();
      removeEventListener("pominis:progress", look);
    };
  }, [id]);
  return now;
}
/** Whether an assistant works in this project now. */
export function useWorking(id: string): boolean {
  const read = () => Boolean((window as { pominisWorking?: Record<string, boolean> }).pominisWorking?.[id]);
  const [working, set] = useState(read);
  useEffect(() => {
    const look = () => set(read());
    look();
    addEventListener("pominis:working", look);
    return () => removeEventListener("pominis:working", look);
  }, [id]);
  return working;
}

/** The story that is there, saved as a version one finds in the list and can go back to; nothing new since the last one is as good. */
async function keepVersion(id: string, message: string) {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}/history/save`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (!res.ok && (await res.json().catch(() => null))?.code !== "nothing") throw new Error("not kept");
}

/** In the middle of the empty board while an outline is thought of. When nobody thinks any more, the board is free again and the card above the message box says how it goes on (auto.tsx `Halted`). */
export function Waiting() {
  const words = bench();
  return (
    <div className="pof-waiting" role="status" data-testid="outline-waiting">
      <h2>
        {words.thinking}
        <i />
      </h2>
      <p>{words.thinkingHow}</p>
      <ol>
        {words.thinkingWhat.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ol>
    </div>
  );
}

/** How long it gets, how many scenes and endings, in one line. */
export const sizeSaid = (size: Size) => {
  const words = bench();
  return [words.minutes(Math.max(1, Math.round(size.seconds / 60))), words.scenes(size.scenes), words.ends(size.endings)].join(" · ");
};

type Costs = { pictures: Cost; voices: Cost; music: Cost; film: Cost };
type Needs = { pictures: number; voices: number; said: number; shots: number };
function useCosts(id: string, needs: Needs | null): Costs | null {
  const [cost, set] = useState<Costs | null>(null);
  const asks = needs && `pictures=${needs.pictures}&voices=${needs.voices}&said=${needs.said}&shots=${needs.shots}`;
  useEffect(() => {
    if (!asks) return;
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/estimate?${asks}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => {
          if (!off) set(said);
        },
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id, asks]);
  return cost;
}
const money = ({ currency }: Cost, sum: number) => coins(sum, currency, activeLocale());
/**
 * What it is to become: a series that is filmed, or a visual novel. One press makes it the other. Each with what is paid for it now: all pictures and voices, which are the storyboard of a
 * series; its video is paid later and by a press of its own, and is said apart.
 */
function Kinds({ id, size, mine, off, turn }: { id: string; size: Size; mine: Costs | null; off: boolean; turn(to: Length): void }) {
  const words = bench();
  const others = useCosts(id, size.other ?? null);
  const turns = useTurns(id);
  /* with the account all that is written and thought on the way is paid, too: said here with the rest */ const thought = turns
    ? turns.begin + (turns.fine ?? turns.write) + turns.plans
    : 0;
  if (!size.other || !mine || !others || (size.length !== "film" && !others.film.service)) return null;
  const all = ({ pictures, voices, music }: Costs, rewritten: boolean) => {
    const known = [pictures, voices, music].filter(({ sum }) => sum !== null);
    const more = [pictures, voices, music].some(({ service, sum }) => service && sum === null); // somebody publishes no price
    const sum = known.reduce((all, one) => all + one.sum!, 0);
    /* the other kind has another outline */ const again = rewritten ? turns?.outline ?? 0 : 0;
    if (sum && !more && pictures.currency === "credits") return <Cost sum={sum + thought + again} most />;
    return sum ? words[more ? "sumFrom" : "sumOf"](money(pictures, sum)) : "";
  };
  const kind = (length: Length, cost: Costs) => (
    <button
      type="button"
      key={length === "film" ? "film" : "board"}
      aria-pressed={length === size.length}
      disabled={off && length !== size.length}
      data-testid={length === "film" ? "kind-film" : "kind-board"}
      onClick={() => length !== size.length && turn(length)}
    >
      <b>
        {length === "film" ? words.asFilm : words.asBoard} <span>{all(cost, length !== size.length)}</span>
      </b>
    </button>
  );
  const rows = [kind(size.length, mine), kind(size.other.length, others)];
  return (
    <div className="pof-kinds" role="group" aria-label={words.becomes}>
      {size.length === "film" ? rows : rows.reverse()}
    </div>
  );
}

/** Upright or wide: asked while nothing is drawn yet, and it costs nothing. */
function Shapes({ aspect, off, turn }: { aspect: string; off: boolean; turn(to: string): void }) {
  const words = bench();
  return (
    <div className="pof-kinds" role="group" aria-label={words.screen}>
      {[
        ["9:16", words.tall],
        ["16:9", words.wide],
      ].map(([value, label]) => (
        <button
          type="button"
          key={value}
          aria-pressed={value === aspect}
          disabled={off && value !== aspect}
          data-testid={value === "16:9" ? "shape-wide" : "shape-tall"}
          onClick={() => value !== aspect && turn(value!)}
        >
          <b>{label}</b>
        </button>
      ))}
    </div>
  );
}

/** The most it takes from here until the first scene can be played (pominis/money/story.mjs `ahead`). */
type Ahead = { most: number; currency: string };
function useAhead(id: string, on: boolean): Ahead | null {
  const [ahead, set] = useState<Ahead | null>(null);
  useEffect(() => {
    if (!on) return undefined;
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/ahead`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => off || set(said?.most > 0 ? said : null),
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id, on]);
  return ahead;
}

/**
 * The words of the outline in their card on the board (sheet.ts), and, while it waits for a yes, the bar at the foot of the board that answers it. What happens and where one chooses stands beside
 * the card as the cards of the story itself. While it is written, what is there stands on the board already, and the rest comes as one watches.
 */
export function Outline({
  id,
  progress,
  working,
  past,
  slot,
  onShut,
}: {
  id: string;
  progress: Progress;
  working: boolean;
  past: boolean;
  slot: HTMLElement | null;
  onShut(): void;
}) {
  const words = bench();
  const { outline, size } = progress;
  const file = outline?.value ?? {};
  const nodes = file.nodes ?? {};
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const at = (path: string) => `projects/${encodeURIComponent(id)}/story/${path}`;
  const costs = useCosts(id, size);
  const { first: writer } = useWriters(id);
  const ahead = useAhead(id, Boolean(writer) && !past);
  const turns = useTurns(id);
  const press = async (path: string | null, body: unknown, text: string | null, most?: number | null) => {
    if (busy || working) return;
    setBusy(true);
    setFailed(false);
    const turn = onePress(most);
    try {
      if (path === "agree" && outline?.replaces) await keepVersion(id, words.before);
      if (path) {
        const said = (await api(id).post(at(path), body)) as { refused?: unknown };
        if (said?.refused) throw new Error("refused");
        if (path === "agree" && writer) await api(id).post(at("write"), { writer: writer.id, turn }); // the scenes begin to come at once
      }
      if (text) await sayInChat(text, { id, most, turn: turn.id, goal: path === "agree" ? "begin" : "outline" });
      dispatchEvent(new Event("pominis:progress"));
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  const off = busy || working || turns === undefined;
  const sum = price(turns?.outline);
  const coming = working && !outline?.ready && !outline?.agreed;
  const endings = Object.values(nodes).filter((one) => one.kind === "ending" && one.what);
  const card = (
    <div className="pof-sheet" data-testid="outline-page">
      <header>
        <h1>{file.title}</h1>
        {past && (
          <button
            type="button"
            className="nodrag"
            data-testid="over-close"
            aria-label={words.toBoard}
            title={words.toBoard}
            onClick={onShut}
          >
            <X size={22} aria-hidden />
          </button>
        )}
      </header>
      <p className="pof-premise">{file.premise}</p>
      {size && !coming && (
        <p className="pof-size" data-testid="outline-size">
          {sizeSaid(size)}
        </p>
      )}
      {file.truth && (
        <section>
          <h2>{words.behind}</h2>
          <p>{file.truth}</p>
        </section>
      )}
      {(file.people ?? []).length > 0 && (
        <section>
          <h2>{words.people}</h2>
          <ul>
            {(file.people ?? []).map((one) => (
              <li key={one.name}>
                <b>
                  {one.name}
                  {one.you && <em>{words.you}</em>}
                </b>
                {one.about}
              </li>
            ))}
          </ul>
        </section>
      )}
      {endings.length > 0 && (
        <section>
          <h2>{words.endings}</h2>
          <ul>
            {endings.map((one, n) => (
              <li key={n}>
                <b>
                  {one.title}
                  {one.setback && <em>{words.breaksOff}</em>}
                  {one.hidden && <em>{words.secret}</em>}
                </b>
                {one.what}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(outline?.left ?? []).length > 0 && (
        <section data-testid="outline-left">
          <h2>{words.leftOut}</h2>
          <ul>
            {outline!.left!.map((one) => (
              <li key={one.from}>
                <b>{words.lineOf(one.from, one.to)}</b>
                {one.words}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!past && !coming && (file.other ?? []).length > 0 && (
        <section>
          <h2>
            {words.other}
            {sum}
          </h2>
          <div className="pof-other">
            {(file.other ?? []).slice(0, 2).map((one) => (
              <button
                type="button"
                key={one}
                disabled={off}
                data-testid="outline-other"
                onClick={() => void press(null, null, words.sayOther(one), turns?.outline)}
              >
                {one}
              </button>
            ))}
          </div>
        </section>
      )}
      {coming && (
        <p className="pof-coming" role="status" data-testid="outline-coming">
          {words.coming}
          <i />
        </p>
      )}
    </div>
  );
  const said =
    outline?.replaces || failed || off || !outline?.ready
      ? failed
        ? words.failed
        : off
        ? outline?.ready
          ? words.busy
          : words.broken
        : !outline?.ready
        ? words.brokenStill
        : words.replaces
      : null;
  return (
    <>
      {slot && createPortal(card, slot)}
      {!past && !coming && (
        <div className="pominis pof-answer" data-testid="outline-answer">
          <div className="pof-answer-about">
            {size && (
              <Kinds
                id={id}
                size={size}
                mine={costs}
                off={off}
                turn={(length) => void press("length", { length }, length === "film" ? words.sayFilm : words.sayBoard)}
              />
            )}
            {size && (
              <Shapes
                aspect={file.aspect === "16:9" ? "16:9" : "9:16"}
                off={off}
                turn={(aspect) => void press("shape", { aspect }, null)}
              />
            )}
            {ahead && !off && outline?.ready && (
              <p className="pof-note" data-testid="outline-ahead">
                {words.firstScene}
                <Cost sum={ahead.most} currency={ahead.currency} most />
              </p>
            )}
          </div>
          <div className="pof-answer-presses">
            <button
              type="button"
              className="is-go"
              disabled={off || !outline?.ready}
              data-testid="outline-go"
              onClick={() => void press("agree", {}, words.sayGo, turns?.begin)}
            >
              {words.go}
              {price(turns?.begin)}
            </button>
            {size?.length !== "film" && (
              <>
                <button
                  type="button"
                  disabled={off || size?.length === "short"}
                  data-testid="outline-shorter"
                  onClick={() =>
                    void press("length", { length: size?.length === "long" ? "normal" : "short" }, words.sayShorter, turns?.outline)
                  }
                >
                  {words.shorter}
                  {sum}
                </button>
                <button
                  type="button"
                  disabled={off || size?.length === "long"}
                  data-testid="outline-longer"
                  onClick={() =>
                    void press("length", { length: size?.length === "short" ? "normal" : "long" }, words.sayLonger, turns?.outline)
                  }
                >
                  {words.longer}
                  {sum}
                </button>
              </>
            )}
            {size?.length === "film" && costs?.film.sum && (
              <p className="pof-note" data-testid="outline-video">
                {words.videoApart}
                {costs.film.currency === "credits" ? <Cost sum={costs.film.sum} /> : <span>{money(costs.film, costs.film.sum)}</span>}
              </p>
            )}
            {outline?.replaces && (
              <button type="button" disabled={off} data-testid="outline-keep" onClick={() => void press("keep", {}, null)}>
                {words.keep}
              </button>
            )}
          </div>
          {said && (
            <p className="pof-note" role="status">
              {said}
            </p>
          )}
        </div>
      )}
    </>
  );
}
