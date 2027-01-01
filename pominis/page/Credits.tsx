/** In the menu under one's name: how many credits the account has, and the way to more of them (our site, in the browser). */
import { coins } from '../../plugins/story/coins.mjs';
import { by } from './tongue.ts';
import { useLanguage } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { moreCredits, useCredits } from './purse.ts';

export function Credits({ className, onPick }: { className: string; onPick: () => void }) {
  const language = useLanguage();
  const credits = useCredits();
  if (credits === null) return null;
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={className}
      data-testid="account-credits"
      style={{ paddingInline: 12 }}
      onClick={() => {
        onPick();
        moreCredits();
      }}
    >
      <b>{coins(credits, 'credits', language)}</b>
      <span style={{ marginInlineStart: 'auto', opacity: 0.7 }}>
        {by({ zh: '获取积分', en: 'Get credits', ja: 'クレジットを入手', ko: '크레딧 받기', es: 'Conseguir créditos' }, language)}
      </span>
    </button>
  );
}
