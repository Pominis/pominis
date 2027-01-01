/** How many credits the account has, for the page and for the story's cards, and the way to more of them. */
import * as React from 'react';
import { BRAND } from '../brand.mjs';
import { online } from './online.ts';
import { by, language } from './tongue.ts';

/** How many there are now: read as the page opens, again after something was made, and when somebody comes back to the page; null: nobody is signed in. */
export interface Purse {
  credits: number;
  /** The website's other money, in cents: it buys films there. */ balance: number | null;
  /** The family of their plan; `free`: none. */ plan: string | null;
}
let kept: Purse | null = null;
const heard = new Set<() => void>();
let asking = 0;
async function read(): Promise<void> {
  asking = Date.now();
  const said = await fetch('/api/pominis/credits')
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => undefined);
  if (said === undefined) return;
  const now: Purse | null = typeof said?.credits === 'number' ? said : null;
  if (JSON.stringify(now) === JSON.stringify(kept)) return;
  kept = now;
  heard.forEach((one) => one());
}
const TAKES = ['pominis:making', 'pominis:account', 'pominis:progress', 'pominis:working', 'pominis:runs'];
/** How many things lie made on the cards of the canvas that is open; null: none is. */
const things = () => {
  const { canvas } =
    (window as { pominisBoard?: { canvas?: { nodes: readonly { data?: { versions?: unknown[]; path?: string } }[] } | null } })
      .pominisBoard ?? {};
  return canvas ? canvas.nodes.reduce((sum, { data }) => sum + (data?.versions?.length ?? (data?.path ? 1 : 0)), 0) : null;
};
export const readCredits = () => void read();
export const useCredits = (): number | null => usePurse()?.credits ?? null;
export function usePurse(): Purse | null {
  const now = React.useSyncExternalStore(
    (changed) => {
      heard.add(changed);
      return () => heard.delete(changed);
    },
    () => kept,
  );
  React.useEffect(() => {
    let soon = 0;
    const look = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(readCredits, 400);
    };
    /* a card of the canvas has come: OpenFilm makes it, and says nothing of what it took */ let made = things();
    const board = () => {
      const now = things();
      if (made !== null && now !== null && now > made) look();
      made = now;
    };
    const back = () => document.visibilityState === 'visible' && look();
    if (Date.now() - asking > 5000) readCredits();
    /* what is made, what is written, a turn of the assistant: each takes some */ for (const one of TAKES)
      window.addEventListener(one, look);
    window.addEventListener('pominis:canvas', board);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      window.clearTimeout(soon);
      for (const one of TAKES) window.removeEventListener(one, look);
      window.removeEventListener('pominis:canvas', board);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, []);
  return now;
}
/** What the chat says when a turn has ended because the account has no credits left; `asked`: a card beside it has the button already. */
export const dry = () => ({
  title: by({
    zh: '积分不足',
    en: 'Not enough credits',
    ja: 'クレジットが足りません',
    ko: '크레딧이 부족합니다',
    es: 'No hay créditos suficientes',
  }),
  kept: by({
    zh: '已完成的内容均已保留。',
    en: 'Everything finished is kept.',
    ja: '完成した内容は保存されています。',
    ko: '완성된 내용은 모두 저장되어 있습니다.',
    es: 'Todo lo terminado se conserva.',
  }),
  buy: by({ zh: '获取积分', en: 'Get credits', ja: 'クレジットを入手', ko: '크레딧 받기', es: 'Conseguir créditos' }),
  asked: () => document.querySelector('[data-testid="auto-buy"], [data-testid="next-buy"], [data-testid="halted-buy"]') !== null,
});
/** Credits alone are sold on top of a plan; whoever has none sees the plans. */
export const hasPlan = (purse: Purse | null) => !!purse?.plan && purse.plan !== 'free';
/** To the website for more credits: online in this very tab and back to where one was, which reads them anew; from one's own computer by its way with the account (OpenFilm's door). */
export function moreCredits(): void {
  if (!online()) return void fetch('/api/providers/openfilm/billing', { method: 'POST' });
  const zh = /^zh/.test(language()) ? '/zh' : '';
  // one page with everything that is sold; over it, for whoever has a plan, the window for credits alone
  location.assign(`${BRAND.site}${zh}/pricing?${hasPlan(kept) ? 'credits=1&' : ''}to=${encodeURIComponent(location.href)}`);
}
