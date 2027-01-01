/** In the chat: what this message takes at most, beside the arrow that sends it, and how many credits there are, which opens what they went for (the website's list). */
import * as React from 'react';
import { BRAND } from '../brand.mjs';
import { coins } from '../../plugins/story/coins.mjs';
import { Cost } from './Cost.tsx';
import { by, language as shown } from './tongue.ts';
import { useCredits } from './purse.ts';

const CHANGES = ['pominis:progress', 'pominis:working', 'pominis:account'];
/** `agent`: who answers; only the account's own takes credits. */
export function MessageSum({ project, agent, on }: { project: string; agent: string | null | undefined; on: boolean }) {
  const [wish, set] = React.useState<{ wish: number; currency: string } | null>(null);
  const asks = on && agent === 'openfilm';
  React.useEffect(() => {
    if (!asks) return undefined;
    let off = false;
    const read = () =>
      void fetch(`/api/pominis/making/${encodeURIComponent(project)}/turns`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (said) => off || set(said),
          () => {},
        );
    read();
    for (const one of CHANGES) window.addEventListener(one, read);
    return () => {
      off = true;
      for (const one of CHANGES) window.removeEventListener(one, read);
    };
  }, [asks, project]);
  if (!asks || !wish?.wish) return null;
  return (
    <small className="shrink-0 self-center text-[11.5px] text-[var(--text-muted)]" data-testid="message-sum">
      <Cost sum={wish.wish} currency={wish.currency} most />
    </small>
  );
}
export function Purse() {
  const credits = useCredits();
  if (credits === null) return null;
  const zh = /^zh/.test(shown()) ? '/zh' : '';
  return (
    <a
      className="openfilm-composer-tool !w-auto px-2 text-[12px]"
      href={`${BRAND.site}${zh}/w/account/credits`}
      target="_blank"
      rel="noreferrer"
      title={by({ zh: '使用明细', en: 'Usage', ja: '使いみち', ko: '사용 내역', es: 'En qué se han usado' })}
      data-testid="chat-credits"
    >
      {coins(credits, 'credits', shown())}
    </a>
  );
}
