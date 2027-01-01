/**
 * Pictures that take no credits by the plan (../money/queue.mjs), while one waits for its turn: at the corner of the project, on whichever page of it one is,
 * when it begins, and one press that pays for what waits and makes it now.
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import { coins } from '../../plugins/story/coins.mjs';
import { by, language } from './tongue.ts';

type Line = { count: number; begins: number; credits: number };
/* The cards on the board that wait: of the pictures that are being made those that were asked for last, as many as stand in line. */
let waits = 0;
const making = new Map<object, number>();
const hears = new Set<() => void>();
const tell = () => hears.forEach((hear) => hear());
/** Whether the picture that was asked for at this moment still waits; null: it is no picture. */
export function useQueued(since: number | null): boolean {
  const [queued, set] = React.useState(false);
  React.useEffect(() => {
    if (since === null) return undefined;
    const mine = {};
    making.set(mine, since);
    const hear = () => {
      const after = [...making.values()].filter((other) => other > since).length;
      set(after < waits);
    };
    hears.add(hear);
    tell();
    return () => {
      making.delete(mine);
      hears.delete(hear);
      tell();
    };
  }, [since]);
  return queued;
}
export const QUEUED = () => by({ zh: '排队中', en: 'Queued', ja: '待機中', ko: '대기 중', es: 'En cola' });
const EVERY = 4000;
export function Queue({ project }: { project: string }) {
  const [line, set] = React.useState<Line | null>(null);
  const [busy, setBusy] = React.useState(false);
  const at = `/api/pominis/making/${encodeURIComponent(project)}`;
  const read = React.useCallback(
    () =>
      void fetch(`${at}/line`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (said) => set(said?.line ?? null),
          () => {},
        ),
    [at],
  );
  React.useEffect(() => {
    waits = line && line.begins - Date.now() > 5_000 ? line.count : 0;
    tell();
    return () => {
      waits = 0;
      tell();
    };
  }, [line]);
  React.useEffect(() => {
    read();
    let n = 0;
    // behind another tab it is asked for once a minute: the Studio is still open, and what waits goes on
    const timer = window.setInterval(() => (document.visibilityState === 'visible' || ++n % 15 === 0) && read(), EVERY);
    return () => window.clearInterval(timer);
  }, [read]);
  const wait = line ? Math.ceil((line.begins - Date.now()) / 60_000) : 0;
  // the next one begins in a moment: nothing to say
  if (!line || line.begins - Date.now() < 20_000) return null;
  const { count } = line;
  // the board's lower right corner, over its keys for size: no card's tools come there; on another page of the project the same place
  const board = document.querySelector('.react-flow')?.getBoundingClientRect();
  const price = coins(line.credits, 'credits', language());
  const now = async () => {
    setBusy(true);
    await fetch(`${at}/now`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
    setBusy(false);
    window.dispatchEvent(new CustomEvent('pominis:making')); // the balance is read anew
    read();
  };
  return createPortal(
    <div
      className="pof-queue"
      style={{ right: innerWidth - (board?.right ?? innerWidth) + 12, bottom: innerHeight - (board?.bottom ?? innerHeight - 26) + 62 }}
      role="status"
      data-testid="queue"
    >
      <span>
        {by({
          zh: `${count > 1 ? `${count} 个任务` : ''}排队中 · 约 ${wait} 分钟`,
          en: `${count > 1 ? `${count} queued` : 'Queued'} · about ${wait} min`,
          ja: `${count > 1 ? `${count} 件` : ''}待機中 · 約 ${wait} 分`,
          ko: `${count > 1 ? `${count}개 ` : ''}대기 중 · 약 ${wait}분`,
          es: `${count > 1 ? `${count} en cola` : 'En cola'} · unos ${wait} min`,
        })}
      </span>
      <button type="button" disabled={busy} onClick={() => void now()} data-testid="queue-now">
        {by({
          zh: `${price}立即生成`,
          en: `Generate now · ${price}`,
          ja: `今すぐ生成 · ${price}`,
          ko: `지금 생성 · ${price}`,
          es: `Generar ahora · ${price}`,
        })}
      </button>
    </div>,
    document.body,
  );
}
