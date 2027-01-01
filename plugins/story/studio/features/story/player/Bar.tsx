/**
 * The bar at the foot of the player, as YouTube has it for a film in chapters: one for the whole film, filled as far as one
 * has come, "1:42 / 5:30" beside the buttons, and a mark where a question is asked: large once it is answered, with what one
 * has taken over it, small while it is to come (core/way.ts says where). One can go back anywhere, and forward up to the next
 * question. While one is asked the bar stands at its mark, for the question has a clock of its own, and after the answer it
 * glides to where one is.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactElement } from "react";
import type { PlaybackStart } from "../core/playback.ts";
import { clockOf, pointAt, type Way, type WayDot, type WayMark } from "../core/way.ts";
import type { PlayerLabels } from "./labels.ts";
import { AutoButton, Icon } from "./views.ts";

/** A button of the page around the player: the page makes the room, the player has the button. */
export interface RoomButton {
  on: boolean;
  turn(): void;
}

/** What people say of this moment: how many of them, and how the page calls it. */
export interface TalkButton extends RoomButton {
  n: number;
  label: string;
}

export const CrowdButton = ({ talk: { n, label, on, turn }, className }: { talk: TalkButton; className: string }) => (
  <button
    type="button"
    className={className}
    aria-label={n ? `${label} ${n}` : label}
    aria-pressed={on}
    title={label}
    onClick={(event) => {
      if (event.detail > 0) event.currentTarget.blur();
      turn();
    }}
  >
    <Icon name="talk" />
    {n ? <span>{n > 99 ? "99+" : n}</span> : null}
  </button>
);

const placeOf = (share: number) => ({ insetInlineStart: `${(share * 100).toFixed(3)}%`, "--psp-at": share.toFixed(5) } as CSSProperties);

/** A question to come. Nothing is said of it but that and when. */
function Mark({ mark, labels }: { mark: WayMark; labels: PlayerLabels }): ReactElement {
  return (
    <span className="psp-dot" data-comes="true" style={placeOf(mark.share)} aria-hidden="true">
      <span className="psp-dot-card">
        <b dir="auto">{labels.asks}</b>
        <small>{clockOf(mark.at)}</small>
      </span>
    </span>
  );
}

/** So long an answer that was touched is shown, and so long the bar takes from a question on. */
const SHOWN_MS = 5000;
const GLIDE_MS = 400;

/** The moments of so many answers, the last ones, are fetched before anybody points at them. A browser plays no more than some forty films in a page of a telephone, and a story may ask a hundred questions. */
const READY = 6;
/** The moment of a clip at which was answered. What it holds goes with it, and not some time later. */
function Moment({ address }: { address: string }): ReactElement {
  const film = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = film.current!;
    element.src = address;
    return () => {
      element.removeAttribute("src");
      element.load();
    };
  }, [address]);
  return <video ref={film} preload="metadata" muted playsInline />;
}

/** `look`: the bar is looked at and the line is free. The moment of a clip is fetched only then, and not right after the answer, when what follows needs the line; `late`: one of the last answers. */
function Dot(props: {
  dot: WayDot;
  labels: PlayerLabels;
  look: boolean;
  late: boolean;
  /** A finger has touched it: what it was stands over it, and the next touch goes there. */
  open: boolean;
  stamp?: (clip: string) => string;
  onOpen: () => void;
  onGo: () => void;
}): ReactElement {
  const { dot, labels, look, late, open, stamp = String, onOpen, onGo } = props;
  const byFinger = useRef(false);
  const [seen, setSeen] = useState(look);
  if (look && !seen) setSeen(true);
  /** Somebody points at it, or has come to it by a key. */
  const [near, setNear] = useState(false);
  const answer = dot.answer || labels.mapNoPick;
  return (
    <button
      type="button"
      className="psp-dot"
      style={placeOf(dot.share)}
      data-open={open ? "true" : undefined}
      aria-label={[labels.mapGo, dot.prompt, answer].filter(Boolean).join(" ")}
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      onFocus={() => setNear(true)}
      onBlur={() => setNear(false)}
      onPointerDown={(event) => {
        event.stopPropagation();
        byFinger.current = event.pointerType === "touch";
      }}
      onClick={(event) => (byFinger.current && event.detail > 0 && !open ? onOpen() : onGo())}
    >
      <span className="psp-dot-card" aria-hidden="true">
        {!dot.seen ? null : "picture" in dot.seen ? (
          <img src={dot.seen.picture} alt="" loading="lazy" />
        ) : !(open || near || (seen && late)) ? null : (
          <Moment address={`${stamp(dot.seen.clip)}#t=${dot.seen.at.toFixed(2)}`} />
        )}
        {dot.prompt ? <small dir="auto">{dot.prompt}</small> : null}
        <b dir="auto">{answer}</b>
      </span>
    </button>
  );
}

export function BarView(props: {
  way: Way;
  labels: PlayerLabels;
  paused: boolean;
  sound: boolean;
  /** How loud, 0 to 1, for a mouse beside the button; a finger has the keys of its telephone. */
  volume: number;
  onVolume: (volume: number) => void;
  /** How fast it goes, and the next of the speeds; only where the viewer may choose. */
  speed?: { at: number; turn(): void };
  /** Null: the story has none, or the page has a button of its own. */
  captions: boolean | null;
  /** Lines go on by themselves; only where it does not stand beside the line. */
  auto?: RoomButton;
  onHold: () => void;
  onSound: () => void;
  onCaptions: () => void;
  onSeek: (start: PlaybackStart) => void;
  /** A question is asked. */
  asks?: boolean;
  /** It has a clock that runs: the bar's own line steps back for it. */
  hurries?: boolean;
  /** The wide stage and the whole screen, where the page around has them. */
  wide?: RoomButton;
  full?: RoomButton;
  talk?: TalkButton;
  fromRight?: boolean;
  look?: boolean;
  /** The smallest file there is of a clip, for its moment over a dot. */
  stamp?: (clip: string) => string;
}): ReactElement {
  const {
    way,
    labels,
    paused,
    sound,
    volume,
    onVolume,
    captions,
    onHold,
    onSound,
    onCaptions,
    onSeek,
    wide,
    full,
    fromRight = false,
    look = true,
    asks = false,
    hurries = false,
    stamp,
  } = props;
  const track = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<number | null>(null);
  /** No further than the next question: the knob stays there. */
  const point = (event: PointerEvent) =>
    Math.min(way.reach, way.moment(pointAt(event.clientX, track.current!.getBoundingClientRect(), fromRight)));
  const go = (to: number) => {
    const start = way.start(to);
    if (start) onSeek(start);
  };
  const at = held ?? (asks && way.marks.length ? way.marks[0].at : way.now);
  const [glides, setGlides] = useState(asks);
  if (asks && !glides) setGlides(true);
  useEffect(() => {
    if (asks || !glides) return;
    const over = window.setTimeout(() => setGlides(false), GLIDE_MS);
    return () => window.clearTimeout(over);
  }, [asks, glides]);
  /** The answered question whose card a finger has opened. */
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    if (open === null) return;
    const close = () => setOpen(null);
    const beside = (event: Event) => !(event.target as Element | null)?.closest?.(".psp-dot[data-open]") && close();
    const over = window.setTimeout(close, SHOWN_MS);
    window.addEventListener("pointerdown", beside, true);
    return () => {
      window.clearTimeout(over);
      window.removeEventListener("pointerdown", beside, true);
    };
  }, [open]);
  const share = way.share(at);
  const loud = sound ? volume : 0;
  const time = way.total === null ? clockOf(at) : `${clockOf(at)} / ${clockOf(way.total)}`;
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowLeft: fromRight ? 1 : -1, ArrowRight: fromRight ? -1 : 1, ArrowDown: -1, ArrowUp: 1 }[event.key];
    const to = event.key === "Home" ? 0 : by === undefined ? null : way.step(by as 1 | -1);
    if (to === null) return;
    event.preventDefault(); // the arrows are for the bar as long as it has the focus
    event.stopPropagation();
    if (to < way.reach) go(to);
  };
  const button = (name: Parameters<typeof Icon>[0]["name"], label: string, onClick: () => void, more = {}) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        // a tap or click gives the keys back to the player: Space stops the film, and does not press this once more
        if (event.detail > 0) event.currentTarget.blur();
        onClick();
      }}
      {...more}
    >
      <Icon name={name} />
    </button>
  );
  return (
    <div
      className="psp-bar"
      data-held={held === null && open === null ? undefined : "true"}
      data-glides={glides && held === null ? "true" : undefined}
      data-hurries={hurries ? "true" : undefined}
    >
      <div
        ref={track}
        className="psp-track"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          setHeld(point(event));
        }}
        onPointerMove={(event) => held !== null && setHeld(point(event))}
        onPointerUp={(event) => {
          if (held === null) return;
          setHeld(null);
          go(point(event));
        }}
        onPointerCancel={() => setHeld(null)}
      >
        {/* beside the dots and not around them: what lies in a slider no screen reader finds */}
        <span
          className="psp-track-hand"
          role="slider"
          tabIndex={0}
          aria-label={labels.way}
          aria-valuemin={0}
          aria-valuemax={Math.round(way.total ?? way.reach)}
          aria-valuenow={Math.round(way.now)}
          aria-valuetext={time}
          onKeyDown={onKey}
        />
        <span className="psp-track-line">
          <span style={{ transform: `scaleX(${share.toFixed(4)})` }} />
        </span>
        {way.dots.map((dot, n) => (
          <Dot
            key={n}
            dot={dot}
            labels={labels}
            look={look || open === n}
            late={n >= way.dots.length - READY}
            open={open === n}
            stamp={stamp}
            onOpen={() => setOpen(n)}
            onGo={() => {
              setOpen(null);
              onSeek(dot.start);
            }}
          />
        ))}
        {way.marks.map((mark, n) => (
          <Mark key={way.dots.length + n} mark={mark} labels={labels} />
        ))}
        <span className="psp-knob" style={{ insetInlineStart: `${(share * 100).toFixed(3)}%` }} />
      </div>
      <div className="psp-buttons">
        {button(paused ? "play" : "pause", paused ? labels.play : labels.pause, onHold)}
        <span className="psp-loud">
          {button(sound && volume > 0 ? "sound" : "soundOff", labels.sound, onSound, { "aria-pressed": sound })}
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(loud * 100)}
            aria-label={labels.sound}
            style={{ "--psp-loud": loud } as CSSProperties}
            onChange={(event) => onVolume(Number(event.currentTarget.value) / 100)}
            onPointerUp={(event) => event.currentTarget.blur()}
          />
        </span>
        <span className="psp-time" dir="ltr">
          {time}
        </span>
        {props.speed ? (
          <button
            type="button"
            className="psp-speed"
            aria-label={`${labels.speed} ${props.speed.at}\u00d7`}
            aria-keyshortcuts="Shift+< Shift+>"
            title={labels.speed}
            onClick={(event) => {
              if (event.detail > 0) event.currentTarget.blur();
              props.speed!.turn();
            }}
          >
            {props.speed.at}×
          </button>
        ) : null}
        {props.talk ? <CrowdButton talk={props.talk} className="psp-crowd" /> : null}
        {props.auto ? <AutoButton on={props.auto.on} labels={labels} onAuto={props.auto.turn} /> : null}
        {captions === null
          ? null
          : button("captions", labels.captions, onCaptions, {
              "aria-pressed": captions,
              "data-off": captions ? undefined : "true",
              "data-captions": "",
            })}
        {wide
          ? button(wide.on ? "narrow" : "wide", wide.on ? labels.narrow : labels.wide, wide.turn, {
              "aria-keyshortcuts": "T",
              "aria-pressed": wide.on,
            })
          : null}
        {full ? button("full", labels.full, full.turn, { "aria-keyshortcuts": "F", "aria-pressed": full.on }) : null}
      </div>
    </div>
  );
}
