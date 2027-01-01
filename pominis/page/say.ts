/**
 * The story page and the chat beside it. A press on the page that means a sentence ("write it like this") says it in the conversation that
 * is open, as if the person had typed and sent it (`pominis:say`); what they had begun to type stays. `pominis:halt` is the box's own stop. And the page is told when an
 * assistant works in this project (`pominis:working`, and `window.pominisWorking` for who comes later), and how a turn it has seen at work has ended (`pominis:ended`).
 */
import React from 'react';

type Chat = {
  ready: boolean;
  /** The assistant is answering: what is sent now would only stand in the box. */ busy: boolean;
  draft: { current: string };
  setText(text: string): void;
  send(): void;
  /** Ends what the assistant is at in this project. */ stop(): void;
  project: string;
  /** The last turn of this conversation, as OpenFilm keeps it. */ last:
    | { id: string; status: string; cancelReason?: string | null; prompt?: string }
    | undefined;
  /** It is the first thing that was ever said in this project. */ first: boolean;
};
/** `clean`: the assistant has said its last word. Not: somebody has stopped it (their mark stays on a turn also when its answer came in the same moment), it stalled, or a service failed. */
export interface Ended {
  project: string;
  clean: boolean;
  /** The very idea, or what was said with this turn. */ first: boolean;
  prompt: string;
  /** Something is begun in the box. */ typed(): boolean;
}
const OVER = /^(ready|cancelled|error)$/;
export function useSay(chat: Chat) {
  const [waiting, setWaiting] = React.useState<{ text: string; draft: string; placed: boolean } | null>(null);
  const now = React.useRef(chat);
  now.current = chat;
  React.useEffect(() => {
    const say = (event: Event) => {
      const text = String((event as CustomEvent<{ text?: string }>).detail?.text ?? '').trim();
      if (!text || !now.current.ready) return;
      event.preventDefault(); // heard: who asked need not put it into the box
      setWaiting({ text, draft: now.current.draft.current, placed: false });
    };
    const halt = () => {
      setWaiting(null);
      now.current.stop();
    };
    window.addEventListener('pominis:say', say);
    window.addEventListener('pominis:halt', halt);
    return () => {
      window.removeEventListener('pominis:say', say);
      window.removeEventListener('pominis:halt', halt);
    };
  }, []);
  const seen = React.useRef<string | null>(null); // the turn this page has seen at work: one that ended before it came is nobody's news
  const { last, busy } = chat;
  React.useEffect(() => {
    if (!last) return;
    if (busy) {
      if (!OVER.test(last.status)) seen.current = last.id;
      return;
    }
    if (seen.current !== last.id || !OVER.test(last.status)) return;
    seen.current = null;
    const detail: Ended = {
      project: now.current.project,
      clean: last.status === 'ready' && !last.cancelReason,
      first: now.current.first,
      prompt: String(last.prompt ?? ''),
      typed: () => now.current.draft.current.trim() !== '',
    };
    window.dispatchEvent(new CustomEvent('pominis:ended', { detail }));
  }, [busy, last?.id, last?.status, last?.cancelReason]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!waiting || (chat.busy && !waiting.placed)) return; // said as soon as the assistant has finished
    if (!waiting.placed) {
      chat.setText(waiting.text);
      setWaiting({ ...waiting, placed: true });
      return;
    }
    if (chat.draft.current.trim() !== waiting.text) return;
    setWaiting(null);
    chat.send();
    if (waiting.draft.trim()) setTimeout(() => now.current.setText(waiting.draft), 0); // what was begun stands there again
  });
}

export function tellWorking(project: string, working: boolean) {
  const at = window as { pominisWorking?: Record<string, boolean> };
  if (Boolean(at.pominisWorking?.[project]) === working) return;
  at.pominisWorking = { ...at.pominisWorking, [project]: working };
  window.dispatchEvent(new CustomEvent('pominis:working', { detail: { project, working } }));
}
