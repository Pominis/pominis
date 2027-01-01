/**
 * What a story sounds like, for a person: small parts beside those of the pictures (making.tsx), all of what the Studio's server says.
 *
 *   Hear          a press plays a sound, one at a time
 *   VoicePart     how somebody sounds: a line of theirs to hear, who speaks it, another voice, sounds like somebody else
 *   Speakers      in the card: everybody who is only heard, who tells the story among them
 *   LineSound     at a line of a scene: no voice yet, being made, no answer came; once more, with its price
 *   SoundList     music, places and sounds of the whole story: where each is heard, another from the free library, one's own file instead
 *   OtherSound    the same at the line of a scene where it is heard
 */
import { useEffect, useReducer, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { project as filmProject } from "openfilm/studio";
import { by, listed } from "./words.ts";
import { openServices } from "./host.ts";
import { sayInChat } from "./turns.ts";
import { Cost } from "../../../pominis/page/Cost.tsx";
import { Formers, Pay, about, inCredits, file, usePictures, type Pictures } from "./making.tsx";
import { soundWords } from "./makingWords.ts";

export type Voice = {
  language: string;
  id: string | null;
  via: string | null;
  name: string;
  gender: string;
  age: string;
  agreed: boolean;
  path: string | null;
  words: string;
  scene: string;
  line: number;
  state: "empty" | "making" | "made" | "failed";
  said: string;
  paid: boolean;
};
export type Speaker = {
  name: string;
  kind: "person" | "voice" | "narrator" | "place" | "thing";
  lines: number;
  silent: number;
  twin: { name: string; same: boolean } | null;
  pitch: number | null;
  voices: Voice[];
};
export type SoundLine = {
  key: string;
  scene: string;
  line: number;
  language: string;
  whole: string;
  who: string;
  state: "missing" | "open" | "ready" | "old" | "making" | "waiting" | "failed" | "odd";
  odd: "other" | "silent" | "short" | "long" | null;
  said: string;
  paid: boolean;
};
export type Piece = {
  key: string;
  kind: "music" | "sfx" | "bed";
  id: string;
  name: string;
  prompt: string;
  scenes: string[];
  path: string | null;
  /** Of the free library: which of so many is taken, and whose it is. */ at?: number | null;
  offered?: number;
  from?: { name: string; by: string; license: string };
  state: "missing" | "looking" | "making" | "made" | "old" | "failed";
  seconds: number | null;
  said: string;
  paid: boolean;
  brought: boolean;
};
export type Sound = {
  speakers: Speaker[];
  lines: SoundLine[];
  pieces: Piece[];
  /** What one costs with the service that would make it; null: none is connected. */ makes?: Record<
    "music" | "sfx",
    NonNullable<Sound["one"]> | null
  >;
  wrong: boolean;
  planned: boolean;
  by: string | null;
  one: { amount: number | null; by: string; currency: string } | null;
  lacks: { music: number; sounds: number };
};

// ---------------------------------------------------------------- one sound at a time

let element: HTMLAudioElement | null = null;
let playing: string | null = null;
const told = new Set<() => void>();
const tell = () => {
  for (const one of [...told]) one();
};
const silence = () => {
  element?.pause();
  element = null;
  playing = null;
  tell();
};
function hear(url: string) {
  const again = playing === url;
  silence();
  if (again) return;
  element = new Audio(url);
  playing = url;
  element.onended = silence;
  element.onerror = silence;
  void element.play().catch(silence);
  tell();
}
export function Hear({
  id,
  path,
  name,
  small = false,
  words,
}: {
  id: string;
  path: string | null;
  name: string;
  small?: boolean;
  words?: string;
}) {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    told.add(draw);
    return () => {
      told.delete(draw);
    };
  }, []);
  if (!path) return null;
  const url = file(id, path);
  const on = playing === url;
  return (
    <button
      type="button"
      className={`pom-hear${small ? " is-small" : ""}`}
      aria-pressed={on}
      aria-label={`${on ? soundWords().stop : soundWords().hear}: ${name}`}
      data-testid="hear"
      data-path={path}
      onClick={(event) => {
        event.stopPropagation();
        hear(url);
      }}
    >
      <i aria-hidden>{on ? <Square size={9} fill="currentColor" /> : <Play size={10} fill="currentColor" />}</i>
      {words && <span>{words}</span>}
    </button>
  );
}

// ---------------------------------------------------------------- somebody's voice

const who = (one: { gender: string; age: string }) => {
  const say = soundWords();
  return [say.gender[one.gender], say.age[one.age]].filter(Boolean).join(by({ zh: "，", en: ", ", ja: "、" }));
};
export const called = (one: Pick<Speaker, "name" | "kind">) => (one.kind === "narrator" ? soundWords().narrator : one.name);
type Offered = { id: string; name: string; gender: string; age: string; about: string; now: boolean; taken: boolean };
export function VoicePart({ id, name }: { id: string; name: string }) {
  const { pictures, store } = usePictures(id);
  const say = soundWords();
  const [list, setList] = useState<Offered[] | null>(null);
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  /* the list opens below the edge of the card: without this the press looks as if nothing had happened */
  const listAt = useRef<HTMLDivElement>(null);
  const many = list?.length ?? 0;
  useEffect(() => {
    if (many) listAt.current?.scrollIntoView({ block: "nearest" });
  }, [many]);
  const sound = pictures?.sound;
  const one = sound?.speakers.find((other) => other.name === name);
  if (!sound || !one || (!sound.by && !one.voices.some((voice) => voice.path))) return null;
  const several = one.voices.length > 1;
  const take = async (language: string, voice?: string) => {
    setBusy(true);
    setList(null);
    await store.press("voice", { name, language, ...(voice ? { id: voice } : {}) });
    setBusy(false);
  };
  return (
    <div className="pom-voice" data-testid="voice" data-voice-of={name}>
      {one.voices.map((voice) => (
        <div key={voice.language} data-state={voice.state}>
          {voice.path && voice.state !== "making" ? (
            <Hear id={id} path={voice.path} name={called(one)} words={voice.words} />
          ) : (
            <p>
              {voice.state === "making" || busy ? (
                <>
                  <i className="pom-spin" aria-hidden />
                  {say.speaking}
                </>
              ) : (
                voice.said || say.notHeard
              )}
            </p>
          )}
          {voice.name && (
            <p className="pom-by">
              {[several ? voice.language.split("-")[0].toUpperCase() : "", who(voice), voice.name].filter(Boolean).join(" · ")}
              {voice.agreed && <em>{say.agreed}</em>}
            </p>
          )}
          {one.twin && !voice.agreed && (
            <p className="is-note" data-testid="twin">
              {say.twin(called({ name: one.twin.name, kind: one.twin.name ? "person" : "narrator" }), one.twin.same)}
            </p>
          )}
          {sound.by && (
            <footer>
              <button
                type="button"
                disabled={busy || voice.state === "making"}
                data-testid="voice-other"
                onClick={() => void take(voice.language)}
              >
                {say.other}
                {sound.one && (inCredits(sound.one) ? <Cost sum={sound.one.amount} /> : ` · ${about(sound.one)}`)}
              </button>
              <button
                type="button"
                aria-expanded={list !== null}
                data-testid="voice-list"
                onClick={async () => {
                  if (list) return setList(null);
                  setList([]);
                  const said = await fetch(
                    `/api/pominis/making/${encodeURIComponent(id)}/voices?name=${encodeURIComponent(name)}&language=${encodeURIComponent(
                      voice.language,
                    )}`,
                  ).then(
                    (res) => res.json(),
                    () => null,
                  );
                  setList(said?.voices ?? []);
                }}
              >
                {say.choose}
              </button>
              {voice.path && !voice.agreed && voice.state === "made" && (
                <button
                  type="button"
                  className="is-yes"
                  data-testid="voice-agree"
                  onClick={() => void store.press("faces", { names: [name] })}
                >
                  {say.take}
                </button>
              )}
            </footer>
          )}
          {list && (
            <div className="pom-voices" role="listbox" aria-label={say.choose} ref={listAt}>
              {list.length === 0 && <p>…</p>}
              {list.map((other) => (
                <button
                  key={other.id}
                  type="button"
                  role="option"
                  aria-selected={other.now}
                  disabled={other.now || busy}
                  data-voice={other.id}
                  onClick={() => void take(voice.language, other.id)}
                >
                  <b>{who(other) || say.any}</b>
                  <span>{other.name}</span>
                  <small title={other.about}>
                    {other.now ? say.nowThis : other.taken ? say.taken : say.said[other.about] ?? other.about}
                  </small>
                </button>
              ))}
            </div>
          )}
          {list && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!wish.trim()) return;
                void sayInChat(say.sayVoice(called(one), wish.trim()));
                setWish("");
                setList(null);
              }}
            >
              <input
                value={wish}
                placeholder={say.wish}
                aria-label={say.wish}
                data-testid="voice-wish"
                onChange={(event) => setWish(event.target.value)}
              />
            </form>
          )}
        </div>
      ))}
      {pictures?.looks.some((look) => look.name === name) ? null : <Formers id={id} name={name} />}
    </div>
  );
}
/** What one hears of somebody first: the voice nobody has said yes to yet, in whatever language. */
export const toHear = (one: Pick<Speaker, "voices"> | undefined) =>
  one?.voices.find((voice) => !voice.agreed && (voice.path || voice.state === "making")) ?? one?.voices[0];
/** Who is heard and never seen, under the faces. */
export function Speakers({ id, sound, faces, onOpen }: { id: string; sound: Sound; faces: string[]; onOpen(name: string): void }) {
  const say = soundWords();
  const only = sound.speakers.filter((one) => !faces.includes(one.name));
  if (!only.length) return null;
  return (
    <p className="pom-only">
      <span>{say.onlyHeard}</span>
      {only.map((one) => (
        <span key={one.name} className="pom-chip" data-state={toHear(one)?.state}>
          <Hear id={id} path={toHear(one)?.path ?? null} name={called(one)} small />
          <button type="button" data-speaker={one.name} onClick={() => onOpen(one.name)}>
            {called(one)}
            {toHear(one)?.state === "making" ? "…" : toHear(one)?.state === "failed" ? " !" : ""}
          </button>
        </span>
      ))}
    </p>
  );
}

// ---------------------------------------------------------------- at a line

/** What there is to say about the voice of a line: nothing when it is there and right. */
export function LineSound({ id, scene, whole, otherwise = null }: { id: string; scene: string; whole: string; otherwise?: string | null }) {
  const { pictures, store } = usePictures(id);
  const say = soundWords();
  const sound = pictures?.sound;
  const one = sound?.lines.find((line) => line.scene === scene && line.whole === whole);
  if (!sound?.by || !one) return otherwise ? <span className="ps-heard is-silent">{otherwise}</span> : null;
  if (one.state === "open" || one.state === "ready") return null;
  const agreed = sound.speakers.find((other) => other.name === one.who)?.voices.find((voice) => voice.language === one.language)?.agreed;
  if (!agreed && one.state !== "making") return null;
  if (one.state === "making" || one.state === "waiting")
    return (
      <span className="ps-heard pom-line-sound" role="status" data-testid="line-sound" data-state={one.state}>
        {one.state === "making" && <i className="pom-spin" aria-hidden />}
        {one.state === "making" ? say.speaking : say.waits}
      </span>
    );
  const text =
    one.state === "failed"
      ? one.paid
        ? say.lost
        : say.notMade
      : one.state === "odd"
      ? say.odd[one.odd ?? "short"]
      : one.state === "old"
      ? say.old
      : say.silent;
  const again = one.state === "odd" ? "again" : one.state === "old" ? "old" : "all";
  return (
    <span
      className={`ps-heard pom-line-sound${one.state === "failed" || one.state === "odd" ? " is-failed" : ""}`}
      data-testid="line-sound"
      data-state={one.state}
      title={one.odd === "other" ? say.heardAs(one.said) : one.said || undefined}
    >
      {text}
      {sound.one && (
        <Pay
          short
          store={store}
          what={again}
          kind=""
          offer={sound.one}
          more={{ keys: [one.key] }}
          say={one.state === "missing" ? say.speak : say.once}
        />
      )}
    </span>
  );
}

// ---------------------------------------------------------------- music and sounds

/** The next of the three the free library has for it, heard at once. */
function Other({ id, piece, small = false }: { id: string; piece: Piece; small?: boolean }) {
  const { store } = usePictures(id);
  const say = soundWords();
  const [busy, setBusy] = useState(false);
  if (!piece.offered || (piece.offered < 2 && piece.at !== null)) return null;
  const press = async () => {
    setBusy(true);
    silence();
    const taken = await store.press("sounds", { id: piece.id, kind: piece.kind, take: "next" });
    setBusy(false);
    const now = taken && store.value?.sound.pieces.find((one) => one.id === piece.id && one.kind === piece.kind)?.path;
    if (now) hear(file(id, now));
  };
  return (
    <button
      type="button"
      className={small ? "ps-small-button" : undefined}
      disabled={busy}
      title={say.otherHow}
      data-testid={`piece-other-${piece.id}`}
      onClick={() => void press()}
    >
      {busy ? <i className="pom-spin" aria-hidden /> : null}
      {say.another}
      {piece.at === null || piece.at === undefined ? "" : ` ${piece.at + 1}/${piece.offered}`}
    </button>
  );
}
const whose = (one: Piece) =>
  one.from ? soundWords().library(one.from.name, one.from.by === "openfilm" ? "" : one.from.by, one.from.license) : "";
/** A sound where it is heard: a press plays it, another takes the next that fits; nothing for a file of the person's own but to hear it. */
export function OtherSound({ id, item }: { id: string; item: string }) {
  const { pictures } = usePictures(id);
  const piece = pictures?.sound.pieces.find((one) => one.path === item);
  return (
    <span className="pom-other-sound" title={piece ? whose(piece) : undefined}>
      <Hear id={id} path={item} name={piece?.name ?? ""} small />
      {piece && <Other id={id} piece={piece} small />}
    </span>
  );
}

const named = (pictures: Pictures, ids: string[]) => listed(ids.map((id) => pictures.names?.[id] ?? id.toUpperCase()));
export function SoundList({ id }: { id: string }) {
  const { pictures, store } = usePictures(id);
  const say = soundWords();
  const input = useRef<HTMLInputElement>(null);
  const [at, setAt] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sound = pictures?.sound;
  if (!pictures || !sound?.pieces.length) return null;
  const bring = async (files: FileList | null) => {
    const [given] = files ?? [];
    const piece = sound.pieces.find((one) => one.key === at);
    if (!given || !piece) return;
    setBusy(piece.key);
    try {
      const [path] = await filmProject(id).importFiles([given], { into: `assets/audio/${piece.kind}` });
      if (path) await store.press("piece", { id: piece.key, path });
    } finally {
      setBusy(null);
    }
  };
  /* no longer the library's, and made at the same press: the price has stood on it */
  const anew = async (one: Piece) => {
    setBusy(one.key);
    try {
      if (!(await store.press("sounds", { id: one.id, kind: one.kind, take: "none" }))) return;
      const what = (["old", "all"] as const).find((lot) => store.value?.offers[lot]?.keys.includes(one.key));
      if (what && inCredits(sound.makes![one.kind as "music"]!)) await store.press("draw", { what, keys: [one.key] });
    } finally {
      setBusy(null);
    }
  };
  const none = { music: sound.lacks.music > 0, sfx: sound.lacks.sounds > 0, bed: false };
  return (
    <div className="pom-pieces" data-testid="sound-list">
      {(["music", "bed", "sfx"] as const).map((kind) => {
        const list = sound.pieces.filter((one) => one.kind === kind);
        return (
          list.length > 0 && (
            <section key={kind}>
              <h3>{say.kinds[kind]}</h3>
              {none[kind] && kind !== "bed" && (
                <p className="is-note">
                  {say.noService[kind]}{" "}
                  <button type="button" onClick={() => openServices()}>
                    {say.connect}
                  </button>
                </p>
              )}
              <ul>
                {list.map((one) => (
                  <li key={one.key} data-piece={one.id} data-state={one.state}>
                    {one.path ? (
                      <Hear id={id} path={one.path} name={one.name} small />
                    ) : (
                      <i className={one.state === "making" || one.state === "looking" ? "pom-spin" : "pom-none"} aria-hidden />
                    )}
                    <div>
                      <b title={one.prompt}>{one.name}</b>
                      <small>
                        {one.state === "making" || busy === one.key
                          ? say.beingMade
                          : one.state === "looking"
                          ? say.looking
                          : one.said ||
                            (one.state === "missing" && one.offered === 0 ? say.noneFits : say.heardIn(named(pictures, one.scenes)))}
                        {one.brought ? ` · ${say.yours}` : ""}
                      </small>
                      {one.from && one.path && <small title={whose(one)}>{whose(one)}</small>}
                    </div>
                    <footer>
                      <Other id={id} piece={one} />
                      {one.from && one.kind !== "bed" && sound.makes?.[one.kind] && (
                        <button
                          type="button"
                          title={say.makeHow}
                          data-testid={`piece-make-${one.id}`}
                          onClick={() => void anew(one)}
                          disabled={busy !== null}
                        >
                          {say.makeOne}
                          {inCredits(sound.makes[one.kind]!) && <Cost sum={sound.makes[one.kind]!.amount} />}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy !== null}
                        data-testid={`piece-own-${one.id}`}
                        onClick={() => {
                          setAt(one.key);
                          input.current?.click();
                        }}
                      >
                        {say.ownFile}
                      </button>
                    </footer>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      <input
        ref={input}
        type="file"
        accept="audio/*"
        hidden
        data-testid="piece-file"
        onChange={(event) => {
          void bring(event.target.files);
          event.target.value = "";
        }}
      />
      <p>{say.changeInChat}</p>
    </div>
  );
}
