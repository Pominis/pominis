/**
 * What comes after an ending, for a viewer who wants it (section 3 of the
 * format, "after"): a quiet entry on the end card, and what opens over it when
 * it is tapped. For `std.message` that is a short exchange with a character.
 * It can be closed at any time; the end card stands as before.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PlaybackEnding } from "../core/playback.ts";
import { partOf } from "./area.ts";
import { formatLabel, initialOf, midSentence, type PlayerLabels } from "./labels.ts";
import { phrases } from "./phrases.ts";
import { nameOf, remarkThatTalks, wordsOf } from "./talk.ts";
import { Icon } from "./views.ts";

/** An answer is not there at once: somebody types it. */
export const TYPING_MS = 900;
/** Pulled down this far, the sheet closes. */
const PULL_TO_CLOSE = 90;

function Face({ url, name }: { url: string | null; name: string }) {
  if (url) return <img className="psp-face" src={url} style={partOf(url)} alt="" draggable={false} />;
  return (
    <span className="psp-face" aria-hidden="true">
      {initialOf(name)}
    </span>
  );
}

export interface AfterProps {
  ending: PlaybackEnding;
  /** The picture of who writes. */
  face: string | null;
  labels: PlayerLabels;
}

export function AfterEntry({ ending, face, labels, onOpen }: AfterProps & { onOpen(): void }) {
  const name = nameOf(ending);
  const isTalk = ending.talk.length > 0 || Boolean(ending.after?.own);
  return (
    <button type="button" className="psp-after-entry" onClick={onOpen}>
      {isTalk && <Face url={face} name={name} />}
      <span dir="auto">{isTalk ? formatLabel(labels.talk, { name: midSentence(name) }) : name || labels.more}</span>
    </button>
  );
}

/** "You, in their eyes": one to three characters each say a sentence about what the viewer did. The one who can be talked to is tapped for it. */
export function Remarks({ ending, face, labels, onOpen }: AfterProps & { onOpen(): void }) {
  if (!ending.remarks.length) return null;
  const talks = remarkThatTalks(ending);
  return (
    <section className="psp-remarks" aria-label={labels.remarks}>
      <h3>{labels.remarks}</h3>
      <ul>
        {ending.remarks.map(({ by, text }, index) => {
          const inside = (
            <>
              <Face url={index === talks ? face : null} name={by} />
              <span>
                <b dir="auto">{by}</b>
                <bdi>{phrases(text)}</bdi>
              </span>
            </>
          );
          return (
            <li key={index}>
              {index === talks ? (
                <button type="button" onClick={onOpen} title={formatLabel(labels.talk, { name: midSentence(by) })}>
                  {inside}
                  <small>{formatLabel(labels.talk, { name: midSentence(by) })}</small>
                </button>
              ) : (
                <p>{inside}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AfterSheet({
  ending,
  face,
  labels,
  onReply,
  onNext,
  onClose,
}: AfterProps & { onReply(id: string): void; onNext(): void; onClose(): void }) {
  const { after, talk } = ending;
  const name = nameOf(ending);
  const words = wordsOf(talk);
  const [shown, setShown] = useState(words.length);
  const next = words[shown];
  const root = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState(0);
  const from = useRef<number | null>(null);
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!next) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setShown((count) => count + 1), next.mine || calm ? 0 : TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [shown, next === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // braces: newer browsers give a promise back here, which React would take for a clean-up
    end.current?.scrollIntoView({ block: "end" });
  }, [shown]);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation(); // keys here are not the player's
    if (event.key !== "Escape") return;
    event.preventDefault();
    onClose();
  };
  const down = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as Element).closest("button")) return;
    from.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => from.current !== null && setPull(Math.max(0, event.clientY - from.current));
  const up = () => {
    from.current = null;
    if (pull > PULL_TO_CLOSE) onClose();
    else setPull(0);
  };
  const open = !next ? talk.at(-1) : undefined;
  const text = after?.open && !after.own ? after.text : null;
  return (
    <div className="psp-talk" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={root}
        className="psp-talk-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={name || labels.more}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        style={pull ? { transform: `translateY(${pull}px)`, transition: "none" } : undefined}
      >
        <header className="psp-talk-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {talk.length > 0 && <Face url={face} name={name} />}
          <h2 dir="auto">{name}</h2>
          <button type="button" className="psp-talk-close" aria-label={labels.talkClose} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div className="psp-talk-words" aria-live="polite">
          {words.slice(0, shown).map((item, index) => (
            <p key={index} dir="auto" data-mine={item.mine ? "true" : undefined}>
              {item.text}
            </p>
          ))}
          {next && !next.mine && (
            <p className="psp-talk-typing" role="status" aria-label={formatLabel(labels.typing, { name })}>
              <i /> <i /> <i />
            </p>
          )}
          {text !== null && (
            <p className="psp-talk-text" dir="auto">
              {text}
            </p>
          )}
          <div ref={end} />
        </div>
        {open?.picked === null && (
          <div className="psp-talk-replies">
            {open.replies.map((reply) => (
              <button key={reply.id} type="button" dir="auto" onClick={() => onReply(reply.id)}>
                {reply.label}
              </button>
            ))}
          </div>
        )}
        {text !== null && (
          <div className="psp-talk-replies">
            <button type="button" onClick={onNext}>
              {labels.next}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
