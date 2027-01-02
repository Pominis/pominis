/** One scene alone: the button for its pictures, with their price, in the bar at its card; and, when it is drawn, the one that makes a film of it. All of it as film: films.tsx. */
import { useEffect, useReducer, useRef, useState } from "react";
import { toast } from "openfilm/studio";
import { clipSound, linesOf, type Story } from "ours:core";
import { shown } from "./document.ts";
import { activeLocale } from "./i18n.ts";
import { Cost } from "../../../pominis/page/Cost.tsx";
import { Pay, about, inCredits, usePictures } from "./making.tsx";
import { words } from "./makingWords.ts";
import { useWorking } from "./outline.tsx";
import { say as text } from "./say.ts";
import { price, sayInChat, useTurns } from "./turns.ts";

export function DrawScene({ id, scene, title }: { id: string; scene: string; title: string }) {
  const { pictures: p, store } = usePictures(id);
  const working = useWorking(id);
  const turns = useTurns(id);
  const say = words();
  if (!p?.there || p.came || !p.begun || p.run?.state === "running") return null; // before that the card above the message box leads
  const offer = p.byScene?.[scene];
  if (offer) return offer.blocked ? null : <Pay store={store} what="scene" kind="" offer={offer} more={{ scene }} say={say.drawThis} />;
  // nobody has thought about how it is told in pictures: the assistant does, and draws it
  return p.list.some((one) => one.scene === scene) || working ? null : (
    <button
      type="button"
      data-testid="draw-scene-ask"
      disabled={turns === undefined}
      onClick={() => void sayInChat(say.sayDrawThis(title), { id, most: turns?.scene, media: p.byAsk?.[scene], goal: `scene:${scene}` })}
    >
      {say.drawThis}
      {turns && price(turns.scene + (p.byAsk?.[scene] ?? 0))}
    </button>
  );
}

export type Shots = { count: number; amount: number | null; currency: string; by: string };
/** Where the shots of a scene lie on the board, and the nodes that are to be chosen there. */
export type Laid = { box: { x: number; y: number; width: number; height: number } | null; ids: string[] };
type Offer = Shots & { scenes: string[] };
/** What there is to film (pominis/money/shots.mjs `filmWays`): a scene, and one shot of it alone; one whole way through the story; everything. `whole`: one way is video from beginning to end; `making`: so many are on their way, and in none of the sums. */
export type Offers = {
  scene: (Offer & { id: string; one: (Shots & { picture: number }) | null }) | null;
  way: (Offer & { ending: string; played: boolean }) | null;
  all: Offer;
  whole: boolean;
  making: number;
};
/** Asks the program about the shots of this story, or has them laid. */
export const filming = async <T,>(id: string, body: unknown): Promise<T> => {
  const answer = await fetch(`/api/pominis/making/${encodeURIComponent(id)}/film?lang=${activeLocale()}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const said = await answer.json().catch(() => null);
  if (!answer.ok) throw new Error(said?.error ?? words().failed);
  return said;
};
/** The scenes whose shots wait for their turn after "Make all" (pominis/page/board.ts): they are on their way, though nobody but this window knows it. */
const waiting = () =>
  ((window as { pominisBoard?: { waits?: readonly string[] } }).pominisBoard?.waits ?? []).map((group) => group.replace(/^film-/, ""));
/**
 * What there is to film now, for the card above the message box: asked again whenever `sign` is another one, one question at a time. While a path is being made that is every second, and
 * an answer that was thrown away for the next question left the card with what had been offered before. From the press on "Make all" nothing is offered until the server says what is left:
 * that may take as long as the clips, for each keeps one of the browser's six lines to it busy. Undefined: not known yet; null: nobody says it, or it is not `on`.
 */
export function useOffers(id: string, on: boolean, scene: string, sign: unknown): Offers | null | undefined {
  const [offers, set] = useState<Offers | null>();
  const [pressed, press] = useReducer((n: number) => n + 1, 0);
  const asks = useRef({ soon: 0, later: 0, round: 0, busy: false, again: false });
  useEffect(() => {
    const begun = () => {
      set(
        (was) =>
          was && { ...was, scene: was.scene && { ...was.scene, count: 0, one: null }, way: null, all: { ...was.all, count: 0 }, making: 1 },
      );
      press();
    };
    addEventListener("pominis:filming", begun); // pominis/page/window.mjs
    return () => removeEventListener("pominis:filming", begun);
  }, []);
  useEffect(() => {
    const now = asks.current;
    return () => {
      window.clearTimeout(now.soon); // of another project, or of a card that offers nothing: nobody waits for it
      window.clearTimeout(now.later);
      Object.assign(now, { soon: 0, later: 0, round: now.round + 1, busy: false, again: false });
    };
  }, [id, on, scene]);
  useEffect(() => {
    if (!on) return set(undefined);
    const now = asks.current;
    /* asked once more a moment after each answer: how long the last voices are is measured when everything is made already, no event tells of it, and the button said less than "Make all" */
    const ask = (sure = false) => {
      const mine = now.round;
      Object.assign(now, { soon: 0, busy: true });
      void filming<Offers>(id, { ways: true, scene, waits: waiting() })
        .then(
          (said) => {
            if (mine !== now.round) return;
            set(said);
            window.clearTimeout(now.later);
            if (!sure) now.later = window.setTimeout(() => now.busy || ask(true), 1500);
          },
          () => mine === now.round && set((was) => was ?? null),
        )
        .finally(() => {
          if (mine !== now.round) return;
          now.busy = false;
          if (now.again) wait();
        });
    };
    const wait = () => {
      now.again = now.busy;
      if (!now.busy) now.soon ||= window.setTimeout(ask, 300);
    };
    wait();
  }, [id, on, scene, sign, pressed]);
  return on ? offers : null;
}
/** The scenes in which somebody is seen speaking. */
export const filmed = (story: Story) =>
  Object.keys(story.nodes).filter((one) => {
    const { pictures = [], voices = {} } = story.studio.clips[one] ?? {};
    const lines = linesOf(text(story, (story.nodes[one] as { text?: unknown }).text));
    const said = (line: number) => voices[story.languages.default]?.[lines[line - 1]?.whole ?? ""];
    return pictures.some(({ video, from = 1 }) => video && said(from) === clipSound(video).voice);
  });
/** This scene would be the only film among others that stand still. */
export const alone = (story: Story | null, scene: string) =>
  story !== null &&
  Object.values(story.nodes).filter((one) => one.kind === "scene").length > 1 &&
  !filmed(story).some((one) => one !== scene);
/** The shots a scene still has, or one `picture` of it (from 1) that is to move, and what they cost with the models that make them. The press makes nothing: they lie on the canvas then, where OpenFilm makes them (../film.mjs). `of`: what they are made of; another one, and they are counted anew. `ready`: what was typed is saved first. */
export function FilmScene({
  id,
  scene,
  picture,
  of,
  ready,
  onLaid,
}: {
  id: string;
  scene: string;
  picture?: number;
  of: string;
  ready(): Promise<boolean>;
  onLaid(laid: Laid): void;
}) {
  const { pictures } = usePictures(id);
  const [shots, setShots] = useState<Shots | null>(null);
  const [busy, setBusy] = useState(false);
  const say = words();
  const ask = async (lay: boolean) => {
    await ready();
    return filming<Shots & Laid>(id, { scene, lay, ...(picture ? { picture } : {}) });
  };
  useEffect(() => {
    let off = false;
    const soon = window.setTimeout(() => {
      void ask(false).then(
        (said) => off || setShots(said),
        () => {},
      );
    }, 900);
    return () => {
      off = true;
      window.clearTimeout(soon);
    };
  }, [id, scene, picture, of]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shots?.count || (!picture && (pictures?.run?.state === "running" || pictures?.byScene?.[scene]?.count))) return null; // the pictures of a scene come first
  return (
    <button
      type="button"
      disabled={busy}
      title={picture ? say.moveHow : say.filmHow}
      data-testid={picture ? "picture-move" : "scene-film"}
      data-price={shots.amount ?? "unknown"}
      onClick={() => {
        setBusy(true);
        ask(true)
          .then(
            (laid) => {
              if (!picture) {
                setShots(null); // it lies there: nothing is offered twice
                if (alone(shown.doc?.story ?? null, scene)) toast(say.filmAlone);
              }
              onLaid(laid);
            },
            (error: Error) => toast(error.message, { error: true }),
          )
          .finally(() => setBusy(false));
      }}
    >
      {picture ? say.move : say.film} {picture ? null : <small>{say.shots(shots.count)}</small>}
      {inCredits(shots) ? <Cost sum={shots.amount} /> : shots.amount === null ? null : <small>{about(shots)}</small>}
    </button>
  );
}
