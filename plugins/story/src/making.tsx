/**
 * The pictures of a story, for a person: small parts that can stand anywhere and need no page of their own.
 *
 *   NextCard      the one thing to decide now, with its price on the button: in the chat, above the box
 *   PersonCard    somebody or a place of the story: picture, voice, another face, their own picture, an earlier one
 *   (voices, music and sounds: voices.tsx)
 *   MakingLine    how far the making is, how long it still takes, what it has cost
 *   PictureState  why a picture is not there yet, in its place
 *
 * All of it is what the Studio's server says (pominis/money/story.mjs, `making/<project>/pictures`): the parts only show it and pass a press on.
 */
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { project as filmProject, projectEvents } from "openfilm/studio";
import { ContextMenu } from "openfilm/studio/ui";
import { lacking, paidIn } from "../coins.mjs";
import { activeLocale, tongue } from "./i18n.ts";
import { by } from "./words.ts";
import { api, choose, openOpenRouter, openServices } from "./host.ts";
import { Cost } from "../../../pominis/page/Cost.tsx";
import { press as onePress, price, sayInChat, useTurns, type Turns } from "./turns.ts";
import { soundWords, words } from "./makingWords.ts";
import { Hear, SoundList, Speakers, VoicePart, called, toHear, type Sound } from "./voices.tsx";
import { useOffers } from "./only.tsx";
import { useProgress } from "./outline.tsx";
import { whatIsThere } from "./storyboard.ts";
import { useStanding } from "./publish.tsx";
import { BRAND } from "../../../pominis/brand.mjs";
import { useWriters, type Writer } from "./writers.ts";
import { dry, moreCredits, useCredits } from "../../../pominis/page/purse.ts";

type Sum = { amount: number | null; currency: string; by: string };
type Offer = Sum & {
  count: number;
  voices: number;
  music: number;
  sounds: number;
  /** Services whose prices nobody has published. */ unknown: string[];
  seconds: number | null;
  keys: string[];
  /** So many places where one of these pictures moves. */ moving?: number;
  blocked: "service" | "looks" | "sample" | "plans" | null;
};
export interface Face {
  crop: { x: number; y: number; w: number; h: number };
  stage: { w: number; h: number };
}
/** Shows of a sheet the face alone (Chromium does; elsewhere the middle of it stands there). */
export const nearFace = (face?: Face): CSSProperties | undefined => {
  if (!face) return undefined;
  const { crop, stage } = face;
  const [top, right, bottom, left] = [
    crop.y / stage.h,
    1 - (crop.x + crop.w) / stage.w,
    1 - (crop.y + crop.h) / stage.h,
    crop.x / stage.w,
  ].map((one) => `${Math.round(Math.max(0, one) * 1e4) / 100}%`);
  return {
    objectViewBox: `inset(${top} ${right} ${bottom} ${left})`,
    width: "100%",
    objectFit: "cover",
    objectPosition: "50% 50%",
  } as CSSProperties;
};
export type Look = {
  name: string;
  kind: "person" | "place" | "thing";
  look: string;
  /** The one it is a later look of. */ of: string | null;
  picture: string | null;
  agreed: boolean;
  /** Another one than was agreed to before. */ other?: boolean;
  /** Wanted now: with a first scene that comes alone only those it shows. */ due?: boolean;
  brought: boolean;
  /** Where the face is on a sheet that came with them. */ face?: Face;
  changed: boolean;
  earlier: string[];
  state: "empty" | "making" | "made" | "failed";
  said?: string;
  paid?: boolean;
  pictures: { key: string; item: string }[];
  one: (Sum & { again: number | null; /** Drawn from the picture there is, as somebody asks. */ change: number | null }) | null;
};
type Paid = {
  sum: number;
  maybe: number;
  /** So many things whose price nobody has published, and whose they are: not in the sum. */ unknown: number;
  by?: string[];
  /** Part of it by the service's list, because its answer named no sum. */ about?: boolean;
  currency: string;
  /** What was paid in another way besides: with a key of one's own, or with the account. */ more?: { sum: number; currency: string }[];
};
type Run = {
  id: string;
  what: "looks" | "face" | "hear" | "voice" | "sample" | "scene" | "all" | "old" | "again";
  /** The scene a lot of one scene is for. */ scene?: string;
  state: "running" | "stopped" | "done";
  why: string | null;
  said: string;
  made: number;
  of: number;
  coming: number;
  /** Sounds that wait to be made as loud as the others, and whether this browser can do it. */
  quiet: number;
  here: boolean;
  /** Being drawn, and waiting in their order: names of pictures. */ drawing?: string[];
  waiting?: string[];
  kinds: Record<"pictures" | "voices" | "pieces", { made: number; of: number }>;
  left: number;
  /** What going on with it takes at most; null: nobody knows. */ rest?: number | null;
  failed: number;
  seconds: number | null;
  currency: string;
  paid: Paid;
  took: number | null;
};
export type Unfit = { scene: string; number: number; item: string; film: string | null; /** The line it was made for. */ said: string };
export type Pictures = {
  there: boolean;
  wrong: boolean;
  /** What the AI may draw again at most when it looks the story through. */ review?: (Sum & { count: number }) | null;
  /** Everything was handed over: how many scenes the AI has not had before it as they stand now. */ unseen?: number | null;
  came: boolean;
  written: boolean;
  looks: Look[];
  /** How the whole story looks, and its name when it was picked in their window. */ style?: string;
  styled?: string;
  /** The first scene stands alone now, or the rest of the story waits for being written after it. */ part?: "first" | "rest" | null;
  unwritten?: number;
  agreed: boolean;
  /** The first scene can be drawn, whoever comes later. */ begun?: boolean;
  /** Everything planned was made, or tried and named as failed: nothing goes on by itself any more. */ over?: boolean;
  first: string;
  /** Other scenes are made, too. */ past?: boolean;
  planned: number;
  scenes: number;
  made: number;
  of: number;
  list: { key: string; scene: string; now: string | null; state: "made" | "missing" | "old"; shows: string[] }[];
  offers: Partial<Record<Run["what"] | "former", Offer | null>>;
  run: Run | null;
  /** What one scene alone still lacks. */ byScene?: Record<string, Offer>;
  /** Who has another face or voice than the pictures and lines there: how many still have the one before, by name. */ formers?: Record<
    string,
    { pictures: number; lines: number; offer: Offer | null }
  >;
  /** The credits its pictures and voices take at most where nobody has thought about them yet. */ byAsk?: Record<string, number>;
  failed: {
    key: string;
    scene: string;
    said: string;
    paid: boolean;
    /** With what it begins from, when that is missing, too. */ amount: number | null;
  }[];
  unlike: Record<string, string>;
  /** The films there are of each picture, by its path. */ films?: Record<string, string[]>;
  /** So many are being made. */ filming?: number;
  /** So many voices stand in the story. */ placed?: number;
  /** What stands at a line that says something else by now. */ unfit?: Unfit[];
  paid: Paid;
  /** Faces and voices. */ agreedAll: boolean;
  sound: Sound;
  names: Record<string, string>;
  /** Scenes in which somebody is heard already. */ voiced: string[];
};

// ---------------------------------------------------------------- what the server says, once for all parts of a project

class Store {
  value: Pictures | null = null;
  error = "";
  private readonly listeners = new Set<() => void>();
  private stop: (() => void) | null = null;
  private soon = 0;
  private asked = 0;
  constructor(readonly id: string) {}
  listen(listener: () => void) {
    this.listeners.add(listener);
    if (!this.stop) {
      const look = () => {
        clearTimeout(this.soon);
        this.soon = window.setTimeout(() => void this.load(), 250);
      };
      const events = projectEvents(this.id, (event: { type: string }) => {
        if (event.type === "files") look();
      });
      addEventListener("pominis:making", look);
      addEventListener("pominis:working", look); // what an assistant has looked at last is in no file
      const watch = setInterval(() => {
        if (this.value?.run?.state === "running" && !document.hidden) void this.load();
      }, 2500);
      void this.load(); // the time that is left goes on without an event
      this.stop = () => {
        events();
        removeEventListener("pominis:making", look);
        removeEventListener("pominis:working", look);
        clearInterval(watch);
        clearTimeout(this.soon);
      };
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) {
        this.stop?.();
        this.stop = null;
      }
    };
  }
  private take(value: Pictures) {
    if (JSON.stringify(value) === JSON.stringify(this.value) && !this.error) return;
    this.value = value;
    this.error = "";
    for (const one of [...this.listeners]) one();
  }
  async load() {
    const mine = (this.asked += 1);
    const said = await this.ask("pictures").catch(() => null);
    if (said && mine === this.asked) this.take(said);
  }
  private async ask(what: string, body?: unknown): Promise<Pictures> {
    const answer = await fetch(
      `/api/pominis/making/${encodeURIComponent(this.id)}/${what}?lang=${activeLocale()}`,
      body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    );
    const said = await answer.json().catch(() => null);
    if (!answer.ok) throw new Error(said?.error ?? words().failed);
    return said;
  }
  /** Another style for the whole story, before anybody is drawn. */
  async style({ words: said, name, id: chosen }: { words: string; name: string; id?: string }) {
    try {
      await api(this.id).post(`projects/${encodeURIComponent(this.id)}/story/style`, { words: said, name, id: chosen });
    } catch (error) {
      this.error = (error as Error).message;
    }
    await this.load();
  }
  /** A press. False: it was not taken, and why stands in `error`; what is shown is asked for anew, so that a price that has changed is the new one. */
  async press(what: string, body: unknown = {}): Promise<boolean> {
    this.asked += 1;
    try {
      const said = await this.ask(what, body);
      if (said?.looks) this.take(said);
      const { deeds } = (said ?? {}) as { deeds?: { name: string; what: string }[] };
      if (deeds?.length)
        dispatchEvent(new CustomEvent("pominis:cast", { detail: { project: this.id, deeds } })); // ⌘Z takes it back (StoryPage)
      else await this.load();
      return true;
    } catch (error) {
      await this.load();
      this.error = (error as Error).message;
      for (const one of [...this.listeners]) one();
      return false;
    }
  }
}
const stores = new Map<string, Store>();
const storeOf = (id: string) => {
  if (!stores.has(id)) stores.set(id, new Store(id));
  return stores.get(id)!;
};
export function usePictures(id: string): { pictures: Pictures | null; store: Store } {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const store = storeOf(id);
  useEffect(() => store.listen(draw), [store]);
  return { pictures: store.value, store };
}

/** What the story's plan calls its music and sounds, by id. */
export const pieceNames = (id: string): Record<string, string> =>
  Object.fromEntries((stores.get(id)?.value?.sound?.pieces ?? []).map((one) => [`${one.kind}-${one.id}`, one.name]));
const NOBODY: Look[] = [];
const NONE = new Store("");
/** Who and where, as the story's looks have them; none before there are any. */
export function useLooks(id: string | null): Look[] {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const store = id ? storeOf(id) : NONE;
  useEffect(() => (id ? store.listen(draw) : undefined), [id, store]);
  return store.value?.looks ?? NOBODY;
}

// ---------------------------------------------------------------- small things

const money = (sum: number, currency: string) => paidIn({ sum, currency }, activeLocale()); // never "$0.00" for something that was paid
export const file = (id: string, path: string) => (filmProject(id).get()?.film ?? "") + encodeURI(path);
/** What a press costs, as it stands on the button. */
/** Our server's own price: the sign and the number say it. */
export const inCredits = ({ amount, currency, unknown = [] }: Sum & { unknown?: string[] }) =>
  currency === "credits" && amount !== null && !unknown.length;
export const about = ({ amount, currency, by, unknown = [] }: Sum & { unknown?: string[] }) =>
  amount === null
    ? words().billed(by)
    : amount === 0 && !unknown.length
    ? words().free
    : currency === "credits" && !unknown.length
    ? money(amount, currency) // our server's own price: it takes that
    : words()[unknown.length ? "from" : "about"](money(amount, currency));
/** Play, from this scene or from the start. */
export const play = (scene: string | null) => {
  (window as { pominisPlay?: { scene?: string } }).pominisPlay = scene ? { scene } : {};
  dispatchEvent(new CustomEvent("pominis:tab", { detail: "play" }));
  dispatchEvent(new Event("pominis:play"));
};
/** Every scene is written, and the first one is seen: what lacks beside that is no reason not to play. */
export const playable = (p: Pictures | null) =>
  p !== null && p.unwritten === 0 && p.list.some((one) => one.scene === p.first && one.now !== null);
/** Draws, with what it costs on it. Pressed twice it draws once: what is on its way is not ordered again. */
export function Pay({
  store,
  what,
  offer,
  say,
  more,
  kind = "is-go",
  then,
  short = false,
}: {
  /** At a line there is no room: who bills it stands in the title. */ short?: boolean;
  store: Store;
  what: Run["what"];
  offer: Sum;
  say: string;
  more?: Record<string, unknown>;
  kind?: string;
  then?(): void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={kind}
      disabled={busy}
      data-testid={`draw-${what}`}
      data-price={offer.amount ?? "unknown"}
      title={short ? about(offer) : undefined}
      onClick={async () => {
        setBusy(true);
        const taken = await store.press("draw", { what, ...more });
        setBusy(false);
        if (taken) then?.();
      }}
    >
      {say}
      {inCredits(offer) ? (
        <Cost sum={offer.amount} />
      ) : short && offer.amount === null ? null : (
        <>
          {what === "face" || short ? " · " : by({ zh: "，", en: ", ", ja: "、" })}
          {about(offer)}
        </>
      )}
    </button>
  );
}

/** Somebody has another face or voice since: how many pictures and lines still have the one before, and one press that makes them anew. */
export function Formers({ id, name }: { id: string; name: string }) {
  const { pictures, store } = usePictures(id);
  const one = pictures?.formers?.[name];
  if (!one?.offer || pictures?.run?.state === "running") return null;
  return (
    <div className="pom-former" data-testid="former">
      <p>{words().former(words().parts(one.offer))}</p>
      <Pay store={store} what="again" offer={one.offer} more={{ keys: one.offer.keys }} say={words().redo} />
    </div>
  );
}

// ---------------------------------------------------------------- how far it is

export function MakingLine({ id, bare = false }: { id: string; /** Without its own button. */ bare?: boolean }) {
  const { pictures, store } = usePictures(id);
  const run = pictures?.run;
  const say = words();
  if (!run || run.state === "done") return null;
  const done = run.of ? Math.round(((run.made + run.failed) / run.of) * 100) : 0;
  const left = run.state === "running" ? (run.seconds === null ? say.minutes : say.left(run.seconds)) : "";
  return (
    <div className="pom-line" role="status" data-testid="making-line">
      <i aria-hidden>
        <b style={{ width: `${done}%` }} />
      </i>
      <p>
        {(["pictures", "voices", "pieces"] as const)
          .filter((kind) => run.kinds?.[kind].of)
          .map((kind) => (
            <b key={kind} data-kind={kind}>
              {say.far[kind](run.kinds[kind].made, run.kinds[kind].of)}
            </b>
          ))}
        {left && <span>{left}</span>}
        <span>
          {run.paid.unknown && !run.paid.sum ? say.unknownSpent : say.spent(paidIn(run.paid, activeLocale()), run.paid.unknown > 0)}
        </span>
      </p>
      {run.state === "running" && !bare && (
        <button type="button" data-testid="making-stop" onClick={() => void store.press("stop")}>
          {say.stop}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- somebody of the story

/** `voice`: a line of theirs to listen to. `plain`: only the picture and the name; a press shows the rest. */
export function PersonCard({
  id,
  name,
  plain = false,
  voice,
  onOpen,
  onTaken,
}: {
  id: string;
  name: string;
  plain?: boolean;
  /** They have been agreed to: on to whoever is next. */ onTaken?(): void;
  voice?: { path: string; words: string } | null;
  onOpen?(): void;
}) {
  const { pictures, store } = usePictures(id);
  const one = pictures?.looks.find((look) => look.name === name);
  const [how, setHow] = useState("");
  const own = useRef<HTMLInputElement>(null);
  const say = words();
  if (!one) return null;
  const picture = one.picture && (
    <img src={file(id, one.picture)} alt={name} data-kind={one.kind} style={nearFace(one.face)} draggable={false} />
  );
  const making = one.state === "making";
  const heard = pictures?.sound?.speakers.find((other) => other.name === name);
  if (plain)
    return (
      <div className="pom-seat">
        <button type="button" className="pom-face" data-person={name} data-state={one.state} title={one.look} onClick={onOpen}>
          <span>
            {picture || <em aria-hidden>{one.state === "failed" ? "!" : making ? "" : "…"}</em>}
            {making && <i className="pom-spin" aria-label={say.drawing} />}
          </span>
          <b>{name}</b>
          {one.agreed && !heard?.voices.some((other) => other.path && !other.agreed) && (
            <small aria-label={say.agreed}>
              <Check size={11} aria-hidden />
            </small>
          )}
        </button>
        <Hear id={id} path={toHear(heard)?.path ?? null} name={name} small />
        {toHear(heard)?.state === "making" && <i className="pom-spin is-voice" aria-hidden />}
      </div>
    );
  const bring = async (files: FileList | null) => {
    const [given] = files ?? [];
    if (!given) return;
    const [path] = await filmProject(id).importFiles([given], { into: "assets/image" });
    if (path) await store.press("face", { name, path });
  };
  const other = (event: FormEvent) => event.preventDefault();
  return (
    <div className="pom-person" data-person={name} data-state={one.state}>
      <div className="pom-sheet">
        {picture || <p>{one.said ?? (making ? say.drawing : say.notYet)}</p>}
        {making && <i className="pom-spin" aria-label={say.drawing} />}
      </div>
      <h3>
        {name}
        {one.agreed && <small>{say.agreed}</small>}
      </h3>
      <p>{one.look}</p>
      {heard ? (
        <VoicePart id={id} name={name} />
      ) : (
        voice && <audio controls preload="none" src={file(id, voice.path)} aria-label={say.voice(name)} />
      )}
      {one.changed && !making && <p className="is-note">{say.wordsChanged}</p>}
      {one.said && picture && !making && (
        <p className="is-note" role="alert">
          {one.said}
        </p>
      )}
      {pictures?.formers?.[name] ? (
        <Formers id={id} name={name} />
      ) : pictures?.came && one.other ? (
        <p className="is-note" data-testid="came-face">
          {say.cameFace}
        </p>
      ) : (
        one.picture &&
        one.pictures.length > 0 &&
        one.one && (
          <p className="is-note" data-testid="touches">
            {say.touches(one.pictures.length, one.one.again === null ? null : money(one.one.again, one.one.currency))}
          </p>
        )
      )}
      <form onSubmit={other}>
        <input
          value={how}
          disabled={making}
          aria-label={say.wish(one.kind)}
          placeholder={say.wish(one.kind)}
          data-testid="face-wish"
          onChange={(event) => setHow(event.target.value)}
        />
        <div>
          {one.one && !making && (
            <Pay
              store={store}
              what="face"
              kind=""
              offer={how.trim() && one.picture ? { ...one.one, amount: one.one.change } : one.one}
              say={how.trim() && one.picture ? say.change : one.picture ? say.other(one.kind) : say.drawOne}
              more={{ names: [name], how: how.trim() }}
              then={() => setHow("")}
            />
          )}
          <button type="button" disabled={making} onClick={() => own.current?.click()}>
            {say.mine}
          </button>
          <input
            ref={own}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              void bring(event.target.files);
              event.target.value = "";
            }}
          />
          {one.picture && !one.agreed && !making && (
            <button
              type="button"
              className="is-yes"
              data-testid="face-agree"
              onClick={async () => {
                if (await store.press("faces", { names: [name] })) onTaken?.();
              }}
            >
              {say.takeOne(one.kind)}
            </button>
          )}
        </div>
      </form>
      {one.earlier.length > 0 && (
        <div className="pom-earlier">
          <span>{say.earlier}</span>
          {[...one.earlier].reverse().map((path) => (
            <button
              key={path}
              type="button"
              aria-label={say.back}
              title={say.back}
              disabled={making}
              onClick={() => void store.press("face", { name, path })}
            >
              <img src={file(id, path)} alt="" data-kind={one.kind} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- a picture that is not there yet

/** A picture the story's plans have ordered, or a face: no loose material, also when another has taken its place. */
export const isDrawn = (path: string) => /^assets\/image\/look-[0-9a-f]{6}-/.test(path) || keyOf(path) !== undefined;
/** Which picture of which scene's plan a file is (../pictures.mjs). */
const keyOf = (item: string) =>
  /^assets\/image\/([a-z][a-z0-9_]*)-p([0-9a-z][0-9a-z_-]*?)-[0-9a-f]{8}(?:-[0-9a-z-]+)?\.\w+$/.exec(item)?.slice(1, 3).join(".");
/** `item`: the file the story shows at this place. Nothing when it is there and as it should be. */
export function PictureState({
  id,
  item,
  view,
  otherwise = null,
}: {
  id: string;
  item: string;
  /** Where it stands: a scene and which of its pictures, from 0. */ view?: [string, number];
  /** When nobody knows more. */ otherwise?: string | null;
}) {
  const { pictures } = usePictures(id);
  const key = keyOf(item);
  const one = pictures?.list.find((other) => other.key === key);
  const say = words();
  const odd = view && pictures?.unfit?.find((other) => other.scene === view[0] && other.number === view[1] + 1 && other.item === item);
  const unfit = odd ? (
    <span className="pom-state is-old is-unfit" title={say.unfitHow(asSeen(odd.said))} data-testid="picture-unfit">
      {say.unfit}
    </span>
  ) : null;
  if (!one || !pictures) return unfit ?? otherwise;
  const failed = pictures.failed.find((other) => other.key === key);
  if (failed)
    return (
      <span className="pom-state is-failed" title={failed.said}>
        {say.notMade}
      </span>
    );
  if (one.now && pictures.unlike[one.key]) return <span className="pom-state is-old">{say.notThem(pictures.unlike[one.key])}</span>;
  if (one.state === "old") return <span className="pom-state is-old">{say.old}</span>;
  if (unfit || one.now) return unfit;
  const place = pictures.run?.state === "running" ? (pictures.run.waiting ?? []).indexOf(key!) : -1;
  const drawing = pictures.run?.state === "running" && (pictures.run.drawing ?? []).includes(key!);
  return (
    <span className="pom-state" title={place >= 0 ? say.waits(place + 1) : undefined}>
      {drawing ? (
        <>
          <i className="pom-spin" aria-hidden />
          {say.coming}
        </>
      ) : place >= 0 ? (
        say.place(place + 1)
      ) : (
        say.notDrawn
      )}
    </span>
  );
}

const asSeen = (line: string) => line.replace(/^[（(](.*)[)）]$/, "$1");
/** At a picture that stands at a line which says something else by now: what it was made for, and a press that says it fits all the same. */
export function UnfitNote({ id, view }: { id: string; view: [string, number] }) {
  const { pictures, store } = usePictures(id);
  const say = words();
  const one = pictures?.unfit?.find((other) => other.scene === view[0] && other.number === view[1] + 1);
  if (!one) return null;
  return (
    <p className="ps-hint pb-under pom-unfit" role="note">
      <span>{say.unfitWhy(asSeen(one.said), one.film !== null)}</span>{" "}
      <button
        type="button"
        className="ps-text-button"
        data-testid="picture-fits"
        onClick={() => void store.press("fits", { scene: one.scene, picture: one.number })}
      >
        {say.fits}
      </button>
    </p>
  );
}
/** The newest film there is of a picture. */
export function useFilmOf(id: string): (item: string) => string | undefined {
  const { pictures } = usePictures(id);
  return (item) => pictures?.films?.[item]?.[0];
}
/** Movements of this picture that are there already and not seen now: put back with a press, for nothing. One plays while it is pointed at. */
export function KeptFilms({ id, item, now, onPick }: { id: string; item: string; now: string | undefined; onPick(film: string): void }) {
  const films = (usePictures(id).pictures?.films?.[item] ?? []).filter((film) => film !== now?.replace(/-from-\d+(?=\.mp4$)/, ""));
  const say = words();
  if (!films.length) return null;
  const run = (on: boolean) => (event: { currentTarget: HTMLElement }) => {
    const film = event.currentTarget.querySelector("video");
    if (!film) return;
    if (on) void film.play().catch(() => {});
    else {
      film.pause();
      film.currentTime = 0;
    }
  };
  return (
    <div className="pom-films" data-testid="kept-films">
      <p className="ps-label">{say.keptFilms}</p>
      <div className="ps-versions-row">
        {films.map((film, n) => (
          <button
            key={film}
            type="button"
            aria-label={say.keptFilm(n + 1)}
            title={say.keptFilm(n + 1)}
            data-film={film}
            onMouseEnter={run(true)}
            onMouseLeave={run(false)}
            onFocus={run(true)}
            onBlur={run(false)}
            onClick={() => onPick(film)}
          >
            <video src={file(id, film)} muted loop playsInline preload="metadata" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** The truth about a whole scene, for its card seen from afar: something of it was not made; it is being drawn; it waits, and as which. Null: nothing to say. */
export interface SceneState {
  state: "failed" | "drawing" | "waiting";
  words: string;
  /** The whole of it, for who points at it or does not see it, where the card has room for less. */ told?: string;
  /** What lacks, counted: pictures that were not made, lines without a voice. */ lacks?: { pictures: number; lines: number };
}
export function useSceneStates(id: string | null): Readonly<Record<string, SceneState>> {
  const { pictures } = usePictures(id ?? "");
  return useMemo(() => {
    if (!id || !pictures?.there || !pictures.list) return {};
    /* before there is a story the answer is short */ const say = words();
    const found: Record<string, SceneState> = {};
    const sceneOf = new Map(pictures.list.map((one) => [one.key, one.scene]));
    const run = pictures.run?.state === "running" ? pictures.run : null;
    (run?.waiting ?? []).forEach((key, at) => {
      const scene = sceneOf.get(key);
      if (scene && !found[scene]) found[scene] = { state: "waiting", words: say.place(at + 1), told: say.waits(at + 1) };
    });
    for (const key of run?.drawing ?? []) {
      const scene = sceneOf.get(key);
      if (scene) found[scene] = { state: "drawing", words: say.coming };
    }
    const voiced = new Set(pictures.voiced ?? []);
    const failed = new Map<string, number>();
    for (const one of pictures.failed ?? []) failed.set(one.scene, (failed.get(one.scene) ?? 0) + 1);
    for (const [scene, n] of failed)
      if (found[scene]?.state !== "drawing") found[scene] = { state: "failed", words: say.notMadeOf(n), lacks: { pictures: n, lines: 0 } };
    const heard = soundWords();
    const mute = new Map<string, number>();
    for (const line of pictures.sound?.lines ?? [])
      if (
        line.state === "failed" ||
        (line.state === "odd" && line.odd === "silent") ||
        (line.state === "missing" &&
          !run &&
          pictures.agreedAll &&
          voiced.has(line.scene) &&
          pictures.planned === pictures.scenes &&
          !pictures.offers.all?.count)
      )
        mute.set(line.scene, (mute.get(line.scene) ?? 0) + 1);
    for (const [scene, n] of mute)
      if (found[scene]?.state !== "drawing")
        found[scene] = {
          state: "failed",
          words: [failed.has(scene) ? say.notMadeOf(failed.get(scene)!) : "", heard.failedOf(n)].filter(Boolean).join(" · "),
          lacks: { pictures: failed.get(scene) ?? 0, lines: n },
        }; // a line nobody hears is said on the card, also from afar
    for (const line of pictures.sound?.lines ?? [])
      if (line.state === "making" && !found[line.scene]) found[line.scene] = { state: "drawing", words: heard.making };
    return found;
  }, [id, pictures]);
}

/** Under a picture that could not be drawn, or whose answer was lost: once more, with what it costs. */
export function PictureRedo({ id, item }: { id: string; item: string }) {
  const { pictures, store } = usePictures(id);
  const key = keyOf(item);
  const failed = pictures?.failed.find((one) => one.key === key);
  const each = pictures?.looks.find((one) => one.one)?.one;
  if (!failed || !each || pictures?.run?.state === "running") return null;
  return (
    <span className="pom-redo">
      <small title={failed.said}>{failed.paid ? words().lost : words().notMade}</small>
      <Pay store={store} what="all" kind="" offer={{ ...each, amount: failed.amount }} more={{ keys: [failed.key] }} say={words().once} />
    </span>
  );
}

// ---------------------------------------------------------------- the one thing to decide now

function Faces({ id, looks, onOpen }: { id: string; looks: Look[]; onOpen(name: string): void }) {
  return (
    <div className="pom-faces">
      {looks.map((one) => (
        <PersonCard key={one.name} id={id} name={one.name} plain onOpen={() => onOpen(one.name)} />
      ))}
    </div>
  );
}

type Shape = { kind: string; title: string; body?: string; faces?: boolean };
/** What there is to say, from what the server says: one thing at a time, the one that keeps the story from going on first. */
function shapeOf(p: Pictures, working: boolean): Shape | null {
  const say = words();
  const { offers, run, sound } = p;

  if (!p.there || p.wrong || !p.looks.length) return null;
  const parts = (one: Offer) => say.parts(one);
  /* whose price nobody has published, and who bills it apart: that alone is said beside a button */ const bills = (
    one: Offer | null | undefined,
  ) => (one?.unknown?.length && one.amount !== null ? say.unknown(one.unknown) : undefined);
  const heard = sound.speakers.filter((one) => one.voices.some((voice) => voice.path));
  const missing =
    p.failed.length +
    sound.lines.filter((one) => one.state === "failed").length +
    sound.pieces.filter((one) => one.state === "failed").length;
  const why =
    p.failed[0]?.said ??
    sound.lines.find((one) => one.state === "failed")?.said ??
    sound.pieces.find((one) => one.state === "failed")?.said;
  if (run?.state === "running")
    return { kind: "running", title: say.title[run.what], faces: ["looks", "face", "hear", "voice"].includes(run.what) };
  if (run?.state === "stopped" && run.left > 0)
    return {
      kind: "stopped",
      title: run.why === "user" ? say.stoppedBy(run.left) : say.stoppedItself(run.left),
      body: run.why === "balance" ? undefined : run.said || undefined,
    };
  if (run && run.quiet > 0) return { kind: "quiet", title: say.quiet, body: run.here ? undefined : say.quietNot };
  if (p.part === "rest") return { kind: "write", title: say.cardFirst };
  if (Object.values(offers).some((one) => one?.blocked === "service")) return { kind: "service", title: say.noService };
  if (offers.looks)
    return {
      kind: "looks",
      title: p.looks.some((one) => one.state === "failed") ? say.someMissing(offers.looks.count) : say.cardPeople,
      body: p.looks.find((one) => one.state === "failed")?.said ?? bills(offers.looks),
      faces: true,
    };
  if (!p.agreed)
    return {
      kind: "agree",
      title: say.cardPeople,
      body: offers.hear ? say.hearAgain(offers.hear.voices) : bills(offers.sample),
      faces: true,
    };
  if (offers.hear && !heard.length) return { kind: "hear", title: say.hear, body: bills(offers.hear), faces: true };
  const news = heard.filter((one) => one.voices.some((voice) => voice.path && !voice.agreed));
  if (!p.agreedAll && news.length)
    return { kind: "agree", title: news.length > 2 ? say.cardPeople : say.isVoice(news.map(called)), faces: true };
  if (offers.sample)
    return {
      kind: "sample",
      title: p.made ? say.sampleMissing(parts(offers.sample)) : say.cardFirst,
      body: why ?? bills(offers.sample),
    };
  if (offers.again) return { kind: "again", title: say.unlike(offers.again.count, [...new Set(Object.values(p.unlike))]) };
  if (offers.former && !offers.former.blocked)
    return { kind: "former", title: say.former(parts(offers.former)), body: bills(offers.former) };
  if (offers.old && !offers.old.blocked)
    return {
      kind: "old",
      title: offers.old.voices || !offers.old.count ? say.oldVoices(parts(offers.old)) : say.oldOnes(offers.old.count),
      body: bills(offers.old),
    }; // before the rest: also while other scenes have no plan yet
  if (offers.all?.blocked === "plans" || p.planned < p.scenes)
    return { kind: "plans", title: (working ? say.planning : say.planned)(p.planned, p.scenes) };
  if (offers.all) {
    const { all } = offers;
    const n = all.count + all.voices + all.music + all.sounds;
    if (p.made > 0 && missing >= n) return { kind: "all", title: say.notAll(parts(all)), body: why };
    if (all.count) return { kind: "all", title: say.cardRest, body: bills(all) };
    return { kind: "all", title: all.voices ? say.silent(all.voices) : say.lackPieces(parts(all)), body: bills(all) };
  }
  if (offers.hear)
    return {
      kind: "hear",
      title: say.hearIn(
        [
          ...new Set(sound.speakers.flatMap((one) => one.voices.filter((voice) => !voice.agreed).map((voice) => tongue(voice.language)))),
        ].join(" · "),
      ),
      body: bills(offers.hear),
      faces: true,
    }; // a language that has come later: the story is whole without it
  return p.of > 0
    ? {
        kind: "done",
        title: say.done,
        body: say.paid(
          p.paid.sum > 0 || !p.paid.unknown ? paidIn(p.paid, activeLocale()) : null,
          p.paid.maybe ? money(p.paid.maybe, p.paid.currency) : null,
          p.paid.unknown,
          p.paid.by,
          p.paid.about,
        ),
      }
    : null;
}
/** On with the story: the price on the button is that of who usually writes; who else could, for another price, stands behind the arrow beside it. */
function WriteOn({ id, writers, turns, kind }: { id: string; writers: Writer[]; turns: Turns | null | undefined; kind: string }) {
  const say = words();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const priced = writers.map((one, n) => ({ one, sum: (n ? turns?.quick : turns?.fine) ?? one.credits }));
  const write = async (one: Writer, sum: number) => {
    const turn = onePress(sum);
    await (api(id).post(`projects/${encodeURIComponent(id)}/story/write`, { writer: one.id, turn }) as Promise<unknown>).catch(() => null);
    dispatchEvent(new Event("pominis:progress"));
    void sayInChat(say.sayWrite, { id, most: sum, turn: turn.id, goal: "write" });
  };
  const [usual] = priced;
  return (
    <span className="pom-split">
      <button
        type="button"
        className={kind}
        data-testid={`write-${usual.one.id}`}
        disabled={turns === undefined}
        onClick={() => void write(usual.one, usual.sum)}
      >
        {say.writeOn}
        {price(usual.sum)}
      </button>
      {priced.length > 1 && (
        <button
          type="button"
          className={kind}
          data-testid="write-with"
          aria-haspopup="menu"
          aria-label={say.writeWith}
          title={say.writeWith}
          disabled={turns === undefined}
          onClick={({ currentTarget }) => {
            const { left, top } = currentTarget.getBoundingClientRect();
            setAt({ x: left, y: top });
          }}
        >
          <ChevronDown size={14} aria-hidden />
        </button>
      )}
      {at && (
        <ContextMenu
          x={at.x}
          y={at.y}
          flipTo={at.y}
          items={priced.map(({ one, sum }) => ({
            id: one.id,
            label: one.name,
            note: say.takes(one.minutes * 60),
            shortcut: money(sum, "credits"),
            onSelect: () => void write(one, sum),
          }))}
          onClose={() => setAt(null)}
        />
      )}
    </span>
  );
}
const KEY = (id: string) => `pominis.later:${id}`;
const SEEN = (id: string) => `pominis.seen:${id}`;
const PIECES = "♪"; // no name of a person
export function NextCard({
  id,
  working,
  Video,
}: {
  id: string;
  /** An assistant works in this project now. */ working: boolean;
  /** films.tsx `ToVideo`: handed in, for this file goes into the tab that plays, too. */ Video: typeof import("./films.tsx").ToVideo;
}) {
  const { pictures: p, store } = usePictures(id);
  const say = words();
  const [open, setOpen] = useState<string | null>(null);
  const [later, setLater] = useState<string | null>(() => sessionStorage.getItem(KEY(id)));
  const { writers } = useWriters(id, p?.part === "rest");
  const turns = useTurns(id);
  const credits = useCredits();
  const progress = useProgress(id);
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN(id)) === "1"); // the first scene was watched
  /* faces and place can be drawn as soon as they are described, while the assistant still thinks how the first scene is told; everything after them waits for that */ const soon =
    p?.part === "first" && p.planned < 1 && working && !p.offers.looks && p.run?.state !== "running";
  const shape = p && !p.came && !soon && (p.written || p.part === "rest") ? shapeOf(p, working) : null;
  const standing = useStanding(id, shape?.kind === "done");
  /* it is made to be filmed: what is drawn and spoken is its storyboard */ const series = progress?.size?.length === "film";
  const ways = useOffers(id, series && ["write", "done"].includes(shape?.kind ?? ""), p?.first ?? "", p);
  if (!p || !shape) return null;
  const there =
    shape.kind === "done"
      ? progress && whatIsThere({ series, ways: series ? ways : null, moves: Object.keys(p.films ?? {}).length > 0 })
      : "done";
  if (!there) return null; // it is known in a moment
  const board = there === "storyboard";
  const title = board ? say.boardDone : series && shape.title === say.cardRest ? say.board : shape.title;
  const { offers, run } = p;
  /* the yes to these people sets the assistant to telling the other scenes, too, where all is written: its price has both */ const plansToo =
    p.part !== "first" && p.planned < p.scenes && turns?.currency === offers.sample?.currency && Boolean(turns);
  const sample =
    plansToo && offers.sample?.amount != null ? { ...offers.sample, amount: offers.sample.amount + turns!.plans } : offers.sample;
  /* what the one thing to decide costs, where it is more than there is: then more of them comes first */ const now:
    | Sum
    | null
    | undefined =
    shape.kind === "write"
      ? turns && ({ amount: turns.fine ?? turns.write, currency: turns.currency } as Sum)
      : shape.kind === "plans"
      ? turns && ({ amount: turns.plans, currency: turns.currency } as Sum)
      : shape.kind === "agree"
      ? sample ?? (turns && !p.agreed && p.planned < p.scenes ? ({ amount: turns.plans, currency: turns.currency } as Sum) : null)
      : shape.kind === "stopped"
      ? ({ amount: run!.rest ?? null, currency: run!.currency } as Sum)
      : offers[shape.kind as Run["what"]];
  const need = now?.currency === "credits" ? now.amount : null;
  const poor =
    (credits !== null && need != null && need > credits) ||
    (shape.kind === "stopped" && run?.why === "balance" && need == null && (credits ?? 0) < 20);
  const go = poor || (shape.kind === "write" && !seen) ? "" : "is-go"; // first what is there is watched, then more is written
  /* not even for one more of them: a press would do nothing */ const out =
    poor && run && credits !== null && credits < (run.rest ?? 0) / Math.max(1, run.of - run.made);
  const lack = lacking(need, credits);
  /* the credits have run out, and what there is can be played: that comes before buying more */ const plays =
    poor && shape.kind === "stopped" && playable(p);
  const sign = `${shape.kind} ${title}`;
  const put = (value: string | null) => {
    setLater(value);
    try {
      if (value) sessionStorage.setItem(KEY(id), value);
      else sessionStorage.removeItem(KEY(id));
    } catch {
      /* until the page is left */
    }
  };
  if (later === sign)
    return (
      <div className="pominis pom-next is-small">
        <button type="button" onClick={() => put(null)}>
          {title}
          <ChevronRight size={14} aria-hidden />
        </button>
      </div>
    );
  const one = open !== null && (p.looks.find((look) => look.name === open) ?? p.sound.speakers.find((look) => look.name === open));
  const pieces = p.sound.pieces.length > 0 && open === PIECES;
  const wait = (text = say.later) => (
    <button type="button" data-testid="next-later" onClick={() => put(sign)}>
      {text}
    </button>
  );
  const watch = (scene: string | null) => {
    play(scene);
    setSeen(true);
    try {
      localStorage.setItem(SEEN(id), "1");
    } catch {
      /* for this time */
    }
  };
  const see = (text: string, scene: string | null, main = false) => (
    <button type="button" className={main ? "is-go" : undefined} data-testid="next-play" onClick={() => watch(scene)}>
      {text}
    </button>
  );
  return (
    <section className="pominis pom-next" data-testid="next" data-kind={shape.kind} aria-label={title}>
      {one || pieces ? (
        <>
          <button type="button" className="pom-back" data-testid="face-close" onClick={() => setOpen(null)}>
            <ChevronLeft size={14} aria-hidden />
            {pieces ? say.back_ : say.everybody}
          </button>
          {pieces ? (
            <SoundList id={id} />
          ) : (
            one &&
            ("picture" in one ? (
              <PersonCard id={id} name={one.name} onTaken={() => setOpen(null)} />
            ) : (
              <div className="pom-person">
                <h3>{called(one)}</h3>
                <VoicePart id={id} name={one.name} />
              </div>
            ))
          )}
        </>
      ) : (
        <>
          <h2>{title}</h2>
          {shape.body && <p>{shape.body}</p>}
          {p.part === "first" && (shape.kind === "agree" || shape.kind === "sample") && series && (
            <p data-testid="stills-first">{say.stillsFirst}</p>
          )}
          {poor && <p data-testid="next-poor">{lack ? say.poor(money(lack, "credits")) : dry().title}</p>}
          {shape.kind === "looks" && p.style && (
            <button
              type="button"
              className="pom-style"
              data-testid="style"
              title={say.styleHow}
              onClick={() => void choose("styles").then((one) => one && store.style(one))}
            >
              <span>{say.style}</span>
              {p.styled && <b>{p.styled}</b>}
              <ChevronDown size={13} aria-hidden />
            </button>
          )}
          {shape.faces && <Faces id={id} looks={p.looks.filter((one) => one.due !== false)} onOpen={setOpen} />}
          {shape.faces && <Speakers id={id} sound={p.sound} faces={p.looks.map((look) => look.name)} onOpen={setOpen} />}
          {(shape.kind === "running" || shape.kind === "stopped") && <MakingLine id={id} />}
          {shape.kind === "write" && (
            <button
              type="button"
              className="pom-faces is-pictures"
              data-testid="first-pictures"
              aria-label={say.seeSample}
              onClick={() => watch(p.first)}
            >
              {p.list
                .filter((one) => one.scene === p.first && one.now)
                .slice(0, 5)
                .map((one) => (
                  <span key={one.key}>
                    <img src={file(id, one.now!)} alt="" />
                  </span>
                ))}
            </button>
          )}
          {shape.kind === "again" && (
            <div className="pom-faces is-pictures">
              {offers.again!.keys.map((key) => {
                const item = p.list.find((other) => other.key === key)?.now;
                return item ? (
                  <span key={key}>
                    <img src={file(id, item)} alt="" />
                  </span>
                ) : null;
              })}
            </div>
          )}
          {store.error && (
            <p className="is-note" role="alert">
              {store.error}
            </p>
          )}
          <footer>
            {shape.kind === "write" && see(say.seeSample, p.first, !seen || poor)}
            {(shape.kind === "write" || board) && series && (
              <Video id={id} offers={ways} part={board ? "story" : "scene"} credits={credits} main={board} />
            )}
            {plays && see(say.playNow, null, true)}
            {poor && (
              <button
                type="button"
                className={shape.kind === "write" || plays ? undefined : "is-go"}
                data-testid="next-buy"
                onClick={moreCredits}
              >
                {say.buy}
              </button>
            )}
            {shape.kind === "service" && (
              <button type="button" className="is-go" data-testid="service-connect" onClick={openOpenRouter}>
                {say.connect}
              </button>
            )}
            {shape.kind === "looks" && (
              <Pay
                store={store}
                what="looks"
                kind={go}
                offer={offers.looks!}
                say={p.looks.some((one) => one.state === "failed") ? say.tryAgain : say.drawThem}
              />
            )}
            {shape.kind === "hear" && <Pay store={store} what="hear" offer={offers.hear!} say={say.hearThem} />}
            {shape.kind === "agree" && offers.hear && <Pay store={store} what="hear" kind="" offer={offers.hear} say={say.tryAgain} />}
            {shape.kind === "agree" && p.agreed && p.made > 0 && (
              <button type="button" className="is-go" data-testid="faces-agree" onClick={() => void store.press("faces")}>
                {say.takeVoice}
              </button>
            )}
            {shape.kind === "agree" &&
              !(p.agreed && p.made > 0) &&
              (sample ? (
                <Pay
                  store={store}
                  what="sample"
                  kind={go}
                  offer={sample}
                  more={{ agree: true }}
                  say={say.agreeSample}
                  then={() =>
                    p.part !== "first" && p.planned < p.scenes && void sayInChat(say.sayAgree, { id, most: turns?.plans, goal: "plans" })
                  }
                />
              ) : (
                <button
                  type="button"
                  className={go}
                  data-testid="faces-agree"
                  disabled={p.planned < p.scenes && turns === undefined}
                  onClick={async () => {
                    if ((await store.press("faces")) && p.planned < p.scenes)
                      void sayInChat(say.sayAgree, { id, most: turns?.plans, goal: "plans" });
                  }}
                >
                  {p.planned < p.scenes ? say.agreePlan : say.agree}
                  {p.planned < p.scenes && price(turns?.plans)}
                </button>
              ))}
            {shape.kind === "sample" && <Pay store={store} what="sample" kind={go} offer={offers.sample!} say={say.drawSample} />}
            {shape.kind === "running" && run!.what === "sample" && see(say.seeSoon, p.first)}
            {shape.kind === "running" && run!.what === "all" && see(say.playNow, null)}
            {shape.kind === "stopped" && !out && (
              <button type="button" className={go} data-testid="making-go" onClick={() => void store.press("go", { run: run!.id })}>
                {say.goOn}
                {price(run!.rest, run!.currency)}
              </button>
            )}
            {shape.kind === "plans" && !p.past && see(say.seeSample, p.first)}
            {shape.kind === "plans" && !working && (
              <button
                type="button"
                className={go}
                data-testid="plans-go"
                disabled={turns === undefined}
                onClick={() => void sayInChat(say.sayPlans, { id, most: turns?.plans, goal: "plans" })}
              >
                {say.thinkOn}
                {price(turns?.plans)}
              </button>
            )}
            {shape.kind === "all" && !p.past && see(say.seeSample, p.first)}
            {shape.kind === "all" && (
              <Pay
                store={store}
                what="all"
                kind={go}
                offer={offers.all!}
                say={
                  shape.title !== say.cardRest && shape.title === say.notAll(say.parts(offers.all!))
                    ? say.tryAgain
                    : offers.all!.count
                    ? series
                      ? say.drawBoard
                      : say.drawAll
                    : offers.all!.voices
                    ? say.speakThem
                    : say.makeThem
                }
              />
            )}
            {shape.kind === "again" && (
              <Pay store={store} what="again" offer={offers.again!} more={{ keys: offers.again!.keys }} say={say.redraw} />
            )}
            {shape.kind === "again" && (
              <button
                type="button"
                onClick={async () => {
                  for (const name of new Set(Object.values(p.unlike))) await store.press("unlike", { name, pictures: [] });
                }}
              >
                {say.theyAreFine}
              </button>
            )}
            {shape.kind === "former" && (
              <Pay store={store} what="again" offer={offers.former!} more={{ keys: offers.former!.keys }} say={say.redo} />
            )}
            {shape.kind === "old" && (
              <Pay store={store} what="old" offer={offers.old!} say={offers.old!.count && !offers.old!.voices ? say.redraw : say.redo} />
            )}
            {shape.kind === "old" && offers.all && !offers.all.blocked && (
              <Pay store={store} what="all" kind="" offer={offers.all} say={say.drawAll} />
            )}
            {shape.kind === "write" && writers.length > 0 && <WriteOn id={id} writers={writers} turns={turns} kind={go} />}
            {shape.kind === "write" && !writers.length && (
              <button
                type="button"
                className="is-go"
                data-testid="write-on"
                disabled={turns === undefined}
                onClick={() => void sayInChat(say.sayWrite, { id, most: turns?.write, goal: "write" })}
              >
                {say.writeOn}
                {price(turns?.write)}
              </button>
            )}
            {shape.kind === "done" && (standing === "there" || !BRAND.community) && (
              <button
                type="button"
                className={BRAND.community && !board ? "is-go" : undefined}
                data-testid="done-next"
                onClick={() => dispatchEvent(new CustomEvent("pominis:next", { detail: { project: id, say: "" } }))}
              >
                {say.next}
              </button>
            )}
            {shape.kind === "done" && standing !== null && standing !== "there" && (
              <button
                type="button"
                className={board ? undefined : "is-go"}
                data-testid="done-publish"
                onClick={() => document.querySelector<HTMLElement>('[data-plugin-tool$=":share"]')?.click()}
              >
                {standing === "old" ? say.renew : say.publish}
              </button>
            )}
            {shape.kind === "done" && see(say.watch, null)}
            {!p.sound.by && p.sound.lines.length > 0 && ["looks", "agree", "all", "done"].includes(shape.kind) && (
              <button type="button" data-testid="voices-connect" onClick={() => openServices()}>
                {say.connectVoices}
              </button>
            )}
            {["all", "done", "sample"].includes(shape.kind) && p.sound.pieces.length > 0 && (
              <button type="button" data-testid="pieces-open" onClick={() => setOpen(PIECES)}>
                {say.pieces}
              </button>
            )}
            {shape.kind === "done" && !working && (
              <button
                type="button"
                data-testid="faces-check"
                title={say.checkHow(p.review?.count ?? 0)}
                disabled={turns === undefined}
                onClick={() => void sayInChat(say.sayCheck, { id, most: turns?.look, media: p.review?.amount })}
              >
                {say.checkFaces}
                {p.review
                  ? turns && p.review.amount !== null
                    ? price(p.review.amount + turns.look)
                    : say.atMost(p.review.amount === null ? null : money(p.review.amount, p.review.currency), p.review.by)
                  : ""}
              </button>
            )}
            {["looks", "hear", "agree", "sample", "all", "old", "former", "done", "stopped", "service"].includes(shape.kind) &&
              wait(shape.kind === "done" ? say.close : say.later)}
          </footer>
        </>
      )}
    </section>
  );
}
