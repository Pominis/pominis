/**
 * The foot of the bar, the same as on the website (its works/Self.tsx): one's face and name with both kinds of money, the menu behind it, and "More". What changes there
 * changes here. Only "Settings" is the Studio's own. On one's own computer OpenFilm's menu stands in its place (`children`): it has the accounts of the computer.
 */
import './me.css';
import * as React from 'react';
import { Popover } from '../../../packages/openfilm/studio/ui/src/components/Popover.tsx';
import { accountOf } from '../../../packages/openfilm/studio/ui/src/lib/account.ts';
import { useOwnCommunityProfile } from '../../../packages/openfilm/studio/ui/src/lib/community-profiles.ts';
import { useOpenFilmAccount, useProviders } from '../../../packages/openfilm/studio/ui/src/lib/providers.ts';
import { useLanguageChoice } from '../../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { BRAND } from '../../brand.mjs';
import { fromSite, openAssets } from '../Assets.tsx';
import { guest, online } from '../online.ts';
import { hasPlan, moreCredits, usePurse, type Purse } from '../purse.ts';
import { by, tongue } from '../tongue.ts';
import { faceColour } from '../works.ts';
import { sitePage } from './Films.tsx';
import { Sign, type SignName } from './Sign.tsx';

const SAY = {
  account: { zh: '账号', en: 'Account', ja: 'アカウント', ko: '계정', es: 'Cuenta' },
  profile: { zh: '个人主页', en: 'Profile', ja: 'プロフィール', ko: '프로필', es: 'Perfil' },
  assets: { zh: '资产', en: 'Assets', ja: 'アセット', ko: '에셋', es: 'Recursos' },
  settings: { zh: '设置', en: 'Settings', ja: '設定', ko: '설정', es: 'Ajustes' },
  out: { zh: '退出登录', en: 'Sign out', ja: 'サインアウト', ko: '로그아웃', es: 'Cerrar sesión' },
  balance: { zh: '余额', en: 'Balance', ja: '残高', ko: '잔액', es: 'Saldo' },
  fill: { zh: '充值', en: 'Add funds', ja: 'チャージ', ko: '충전', es: 'Añadir fondos' },
  credits: { zh: '积分', en: 'Credits', ja: 'クレジット', ko: '크레딧', es: 'Créditos' },
  amount: {
    zh: (n: string) => `${n} 积分`,
    en: (n: string) => `${n} credits`,
    ja: (n: string) => `${n} クレジット`,
    ko: (n: string) => `${n} 크레딧`,
    es: (n: string) => `${n} créditos`,
  },
  buy: { zh: '购买', en: 'Buy', ja: '購入', ko: '구매', es: 'Comprar' },
  plans: { zh: '查看套餐', en: 'See plans', ja: 'プランを見る', ko: '요금제 보기', es: 'Ver planes' },
  more: { zh: '更多', en: 'More', ja: 'その他', ko: '더보기', es: 'Más' },
  desktop: { zh: '桌面版', en: 'Desktop app', ja: 'デスクトップ版', ko: '데스크톱 버전', es: 'App de escritorio' },
  help: { zh: '帮助', en: 'Help', ja: 'ヘルプ', ko: '도움말', es: 'Ayuda' },
  blog: { zh: '博客', en: 'Blog', ja: 'ブログ', ko: '블로그', es: 'Blog' },
  news: { zh: '更新', en: 'What’s new', ja: '更新情報', ko: '새 소식', es: 'Novedades' },
  language: { zh: '语言', en: 'Language', ja: '言語', ko: '언어', es: 'Idioma' },
  terms: { zh: '条款', en: 'Terms', ja: '利用規約', ko: '이용약관', es: 'Términos' },
  privacy: { zh: '隐私', en: 'Privacy', ja: 'プライバシー', ko: '개인정보', es: 'Privacidad' },
};
/** To the website, in this very tab: what blocks advertisements takes a new one for a pop-up. From a project in a tab of its own, or the work one is at would be gone. */
export const toSite = (path = '') => ({
  href: sitePage(path),
  ...('openfilmWeb' in window && !location.pathname.startsWith('/projects/') ? {} : ({ target: '_blank', rel: 'noreferrer' } as const)),
});

const dollars = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const whole = (credits: number) => Math.max(0, Math.floor(credits)).toLocaleString('en-US');

/** Their picture, or the first sign of their name on its colour. */
function Face({ name, picture, size }: { name: string; picture?: string | null; size: number }) {
  const [broken, setBroken] = React.useState<string | null>(null);
  return (
    <i
      className="pmb-face"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: faceColour(name) }}
      aria-hidden
    >
      {picture && picture !== broken ? (
        <img src={picture} alt="" referrerPolicy="no-referrer" onError={() => setBroken(picture)} />
      ) : (
        [...name][0]?.toUpperCase()
      )}
    </i>
  );
}
/** Beside the name: which plan they have, in its colour (the website's MyPlan.tsx). Without one nothing. */
const PLANS: Record<string, string> = { starter: 'Starter', pro: 'Pro', max: 'Max' };
const PlanMark = ({ purse }: { purse: Purse | null }) => {
  const name = PLANS[purse?.plan ?? ''];
  return name ? (
    <i className="pmb-plan" data-plan={purse?.plan} data-testid="side-plan">
      {name}
    </i>
  ) : null;
};
/** Both kinds of money in one line: dollars buy films on the website, credits make them here. */
function Have({ purse }: { purse: (Pick<Purse, 'balance'> & { credits: number | null }) | null }) {
  if (!purse || purse.credits === null) return <small>{'\u00a0'}</small>;
  return (
    <small data-testid="side-credits" title={by(SAY.amount)(whole(purse.credits))}>
      {purse.balance === null ? null : (
        <>
          {dollars(purse.balance)}
          <i>·</i>
        </>
      )}
      <Sign name="toll" size={13} />
      {whole(purse.credits)}
    </small>
  );
}
const Words = ({ name, purse }: { name: string; purse: React.ComponentProps<typeof Have>['purse'] }) => (
  <>
    <span>
      <Face name={name} size={32} />
    </span>
    <span>
      <b>{name || '\u00a0'}</b>
      <Have purse={purse} />
    </span>
  </>
);
/** Signed in, and their own Studio is only starting: who they are stands there already. */
export const Early = ({ name, credits, balance }: { name: string; credits: number | null; balance: number | null }) => (
  <div className="pmb-early" title={name}>
    <Words name={name} purse={{ credits, balance }} />
  </div>
);

/** A menu over the button it belongs to. By the keyboard it is gone through with the arrows. */
function Hangs({
  label,
  button,
  children,
}: {
  label: string;
  button(open: boolean): React.ReactElement<React.ButtonHTMLAttributes<HTMLButtonElement>>;
  children(shut: () => void): React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const from = React.useRef<HTMLButtonElement | null>(null);
  const keys = React.useRef(false);
  const id = React.useId();
  const one = button(open);
  return (
    <Popover
      block
      clampToViewport
      placement="auto"
      open={open}
      onOpenChange={setOpen}
      onEscapeKeyDown={(event) => {
        event.stopPropagation();
        setOpen(false);
        from.current?.focus({ preventScroll: true });
      }}
      trigger={React.cloneElement(one, {
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? id : undefined,
        onClick: (event) => {
          from.current = event.currentTarget;
          keys.current = event.detail === 0;
        },
      })}
    >
      <div
        ref={(panel) => {
          if (panel && keys.current) panel.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
          keys.current = false;
        }}
        id={id}
        role="menu"
        aria-label={label}
        className="of-menu pmb-menu"
        onKeyDown={(event) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (event.key === 'Tab') setOpen(false);
          if (!step) return;
          event.preventDefault();
          const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
          const at = all.indexOf(document.activeElement as HTMLElement);
          all[(at + step + all.length) % all.length]?.focus();
        }}
      >
        {children(() => setOpen(false))}
      </div>
    </Popover>
  );
}

export function Me({ onSettings, children }: { onSettings(section: 'general'): void; children: React.ReactNode }) {
  const { own } = useOpenFilmAccount();
  const profile = useOwnCommunityProfile(accountOf(own));
  const providers = useProviders();
  const purse = usePurse();
  React.useEffect(fromSite, []);
  const name = called(profile?.displayName || own?.profile?.name || own?.account) ?? '';
  if (!online() || !BRAND.site) return children;
  if (own && !own.source) return null;
  const picture = profile?.avatar ?? own?.profile?.avatar;
  const row = (icon: SignName, words: string, to: string | (() => void), shut: () => void) =>
    typeof to === 'string' ? (
      <li>
        <a role="menuitem" {...toSite(to)} onClick={shut}>
          <Sign name={icon} />
          {words}
        </a>
      </li>
    ) : (
      <li>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            shut();
            to();
          }}
        >
          <Sign name={icon} />
          {words}
        </button>
      </li>
    );
  return (
    <Hangs
      label={by(SAY.account)}
      button={() => (
        <button type="button" data-sidebar-account="" data-account-trigger="" aria-label={`${by(SAY.account)}: ${name}`} title={name}>
          <span>
            <Face name={name} picture={picture} size={32} />
          </span>
          <span>
            <span className="pmb-name">
              <b>{name || '\u00a0'}</b>
              <PlanMark purse={purse} />
            </span>
            <Have purse={purse} />
          </span>
        </button>
      )}
    >
      {(shut) => (
        <>
          <div className="pmb-who">
            <Face name={name} picture={picture} size={40} />
            <span>
              <span className="pmb-name">
                <b>{name}</b>
                <PlanMark purse={purse} />
              </span>
              <small>{own?.account}</small>
            </span>
          </div>
          <dl className="pmb-money">
            <div>
              <dt>{by(SAY.balance)}</dt>
              <dd>{purse?.balance == null ? '\u00a0' : dollars(purse.balance)}</dd>
              <a role="menuitem" {...toSite('/w/account/credits?fill=1')} onClick={shut}>
                {by(SAY.fill)}
              </a>
            </div>
            <div data-testid="account-credits">
              <dt>{by(SAY.credits)}</dt>
              <dd>{purse ? by(SAY.amount)(whole(purse.credits)) : '\u00a0'}</dd>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  shut();
                  moreCredits();
                }}
              >
                {by(hasPlan(purse) ? SAY.buy : SAY.plans)}
              </button>
            </div>
          </dl>
          <ul>
            {row('account_box', by(SAY.profile), '/w/by/me', shut)}
            {row('photo_library', by(SAY.assets), openAssets, shut)}
            {row('account_circle', by(SAY.account), '/w/account', shut)}
            {row('settings', by(SAY.settings), () => onSettings('general'), shut)}
          </ul>
          <ul>{row('logout', by(SAY.out), () => void providers.removeKey('openfilm'), shut)}</ul>
        </>
      )}
    </Hangs>
  );
}

const READ = [
  ['desktop', '/download'],
  ['help', '/support'],
  ['blog', '/blog'],
  ['news', '/release-history'],
] as const;
/** The program for one's own computer, what one reads, the language, the law. The settings are in the menu behind one's face; who has none finds them here. */
export function More({ onSettings }: { onSettings(section: 'general'): void }) {
  const [, choose] = useLanguageChoice();
  const link = (words: string, path: string, shut: () => void) => (
    <li key={path}>
      <a role="menuitem" {...toSite(path)} onClick={shut}>
        {words}
      </a>
    </li>
  );
  return (
    <Hangs
      label={by(SAY.more)}
      button={() => (
        <button type="button" className="pmb-place" title={by(SAY.more)} data-navigation-more="">
          <Sign name="more_horiz" />
          <span>{by(SAY.more)}</span>
        </button>
      )}
    >
      {(shut) => (
        <>
          {online() && !guest() ? null : (
            <ul>
              <li>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    shut();
                    onSettings('general');
                  }}
                >
                  {by(SAY.settings)}
                </button>
              </li>
            </ul>
          )}
          {BRAND.site ? <ul>{READ.map(([what, path]) => link(by(SAY[what]), path, shut))}</ul> : null}
          <ul>
            <li className="pmb-two">
              <Sign name="language" />
              <span>{by(SAY.language)}</span>
              {(
                [
                  ['en', 'English', 'en'],
                  ['zh', '中文', 'zh-CN'],
                ] as const
              ).map(([now, words, tag]) => (
                <button
                  key={now}
                  type="button"
                  role="menuitem"
                  lang={now}
                  aria-current={tongue() === now || undefined}
                  onClick={() => {
                    shut();
                    choose(tag);
                  }}
                >
                  {words}
                </button>
              ))}
            </li>
          </ul>
          {BRAND.site ? (
            <ul className="pmb-law">
              {link(by(SAY.terms), '/terms', shut)}
              {link(by(SAY.privacy), '/privacy-policy', shut)}
            </ul>
          ) : null}
        </>
      )}
    </Hangs>
  );
}

/** Under one's name at the foot. */
const ME = 'pominis.me';
/** One's name as it was a moment ago, while only the address is known yet: it does not turn into an e-mail and back. */
export function called(name: string | null | undefined): string | null | undefined {
  try {
    if (name && !name.includes('@')) sessionStorage.setItem(ME, name);
    else if (name) return sessionStorage.getItem(ME) ?? name;
    else sessionStorage.removeItem(ME); // signed out
  } catch {
    /* as it is known */
  }
  return name;
}
/** Both kinds of money, where OpenFilm's own menu stands. */
export function HowMany() {
  const purse = usePurse();
  return purse ? <Have purse={purse} /> : null;
}
