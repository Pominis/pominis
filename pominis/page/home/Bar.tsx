/**
 * The bar at the left, the same as on the website (its measures: bar.css), with the Studio's places in it: the home, a new
 * project, the assets, the films, and what OpenFilm has besides; a project with its picture; at the foot the prices, more, and who one is (Me.tsx). Open, it is
 * OpenFilm's own (components/DesktopNavigation.tsx, AppMenu.tsx) with its search, its projects and conversations; folded, ours (`Rail`), its signs alone.
 * Over it one row: the sign and the name (`House`), under which the other half of the house comes out, and the sign that folds it. How it moves: folds.ts.
 */
import './home.css';
import * as React from 'react';
import { COMMUNITY_ICON as Community } from '../../../packages/openfilm/studio/ui/src/components/feature-kinds.tsx';
import { useOpenFilmAccount, useProviders } from '../../../packages/openfilm/studio/ui/src/lib/providers.ts';
import { useLanguageChoice, useT } from '../../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { Tooltip } from '../../../packages/openfilm/studio/ui/src/components/Tooltip.tsx';
import { shortcutHint } from '../../../packages/openfilm/studio/ui/src/lib/shortcut-hint.ts';
import { settleWorkbenches } from '../../../packages/openfilm/studio/ui/src/studio/hub.ts';
import { BRAND } from '../../brand.mjs';
import { by, tongue } from '../tongue.ts';
import { online, useEarly } from '../online.ts';
import { away, inBrowser, sitePage } from './Films.tsx';
import { Mark, Word } from './Mark.tsx';
import { Early, More, called, toSite } from './Me.tsx';
import { Arrows, Sign } from './Sign.tsx';
import { FOLDED } from './side.ts';

const SAY = {
  home: { zh: '首页', en: 'Home', ja: 'ホーム', ko: '홈', es: 'Inicio' },
  fresh: { zh: '新建项目', en: 'New project', ja: '新規プロジェクト', ko: '새 프로젝트', es: 'Proyecto nuevo' },
  assets: { zh: '资产', en: 'Assets', ja: 'アセット', ko: '에셋', es: 'Recursos' },
  watch: { zh: '社区作品', en: 'Community', ja: 'コミュニティ作品', ko: '커뮤니티 작품', es: 'Comunidad' },
  plugins: { zh: '插件', en: 'Plugins', ja: 'プラグイン', ko: '플러그인', es: 'Complementos' },
  search: { zh: '搜索', en: 'Search', ja: '検索', ko: '검색', es: 'Buscar' },
  signIn: { zh: '登录', en: 'Sign in', ja: 'サインイン', ko: '로그인', es: 'Iniciar sesión' },
  desktop: { zh: '桌面版', en: 'Desktop', ja: 'デスクトップ版', ko: '데스크톱', es: 'Escritorio' },
  toll: { zh: '定价', en: 'Pricing', ja: '料金', ko: '요금', es: 'Precios' },
  halves: { zh: '切换到 Pominis', en: 'Switch to Pominis', ja: 'Pominis に切り替え', ko: 'Pominis로 전환', es: 'Cambiar a Pominis' },
};
const searchSign = <Sign name="search" />;
export const homeSign = <Sign name="home" />;
export const homeWord = () => by(SAY.home);
export const assetsSign = <Sign name="photo_library" />;
export const assetsWord = () => by(SAY.assets);

export function NewProject({ className, onNew }: { className?: string; onNew(): void }) {
  return (
    <button type="button" className={className} title={by(SAY.fresh)} data-navigation-new="" onClick={onNew}>
      <Sign name="add_box" />
      <span>{by(SAY.fresh)}</span>
    </button>
  );
}
export function Watch({ className }: { className?: string }) {
  if (!BRAND.site) return null;
  return (
    <a className={className} {...toSite()} title={by(SAY.watch)} data-navigation-watch="">
      <Sign name="smart_display" />
      <span>{by(SAY.watch)}</span>
    </a>
  );
}
/** On this platform the community are the films and those who make them. What there is to add, plugins and skills, OpenFilm has in stores, and these have a place of their own here. */
export function Plugins({
  className,
  here,
  onHere,
  alone,
}: {
  className?: string;
  here: boolean;
  onHere(): void;
  /** Its sign alone. */ alone?: boolean;
}) {
  const word = by(SAY.plugins);
  return (
    <button
      type="button"
      className={className}
      title={word}
      aria-label={word}
      aria-current={here ? 'page' : undefined}
      data-navigation-page="store"
      onClick={onHere}
    >
      <Community size={22} aria-hidden />
      {alone ? null : <span>{word}</span>}
    </button>
  );
}
/** Over the places of the open bar: what one looks for, in a window over the page (OpenFilm's, which ⌘K opens too). */
export function Search({ onSearch }: { onSearch(): void }) {
  return (
    <button
      type="button"
      className="pmb-search"
      data-navigation-search=""
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K"
      onClick={onSearch}
    >
      {searchSign}
      <span>{by(SAY.search)}</span>
      <kbd>{shortcutHint('K', { mod: true })}</kbd>
    </button>
  );
}
/** A small menu of the bar: Escape and a press beside it put it away. */
function useMenu() {
  const [open, setOpen] = React.useState(false);
  const all = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return undefined;
    const away = (event: Event) => {
      const escape = event instanceof KeyboardEvent && event.key === 'Escape';
      if (event instanceof KeyboardEvent ? !escape : all.current?.contains(event.target as Node)) return;
      setOpen(false);
      if (!escape) return;
      event.stopPropagation();
      all.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', away, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', away, true);
    };
  }, [open]);
  return { open, setOpen, all };
}
/** What is for everybody and seldom needed: the program for the computer once there is one, as on the website, the prices, and what one reads. */
export function Last({ onSettings }: { onSettings(section: 'general'): void }) {
  return (
    <div className="pmb-last">
      {BRAND.site && BRAND.app.downloads && online() ? (
        <a className="pmb-place" {...toSite('/download')} title={by(SAY.desktop)} data-navigation-desktop="">
          <Sign name="download" />
          <span>{by(SAY.desktop)}</span>
        </a>
      ) : null}
      {BRAND.site ? (
        <a className="pmb-place" {...toSite('/pricing')} title={by(SAY.toll)} data-navigation-credits="">
          <Sign name="toll" />
          <span>{by(SAY.toll)}</span>
        </a>
      ) : null}
      <More onSettings={onSettings} />
    </div>
  );
}
/** To the website in this tab, also out of a project: what is not saved yet is saved first, and what is being made goes on. Where that cannot be, the page itself asks before it is left. */
async function leaves(event: React.MouseEvent<HTMLAnchorElement>) {
  if (!inBrowser() || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // the app opens it in the browser, and a tab of its own is the browser's doing
  event.preventDefault();
  const { href } = event.currentTarget;
  await Promise.race([settleWorkbenches().catch(() => {}), new Promise((go) => setTimeout(go, 6000))]);
  location.assign(href);
}
/**
 * The home. Out of a project one goes there by its address, in half a second: OpenFilm lays its page of projects over the project, whose address stays, and whoever loaded the page anew
 * was in the project again. On the home itself, and in the app, it shows what lies there (`onHere`).
 */
export function HomePlace({
  className,
  here,
  alone,
  onHere,
}: {
  className?: string;
  here: boolean;
  /** Its sign alone. */ alone?: boolean;
  onHere(): void;
}) {
  const word = homeWord();
  return (
    <a
      className={className}
      href="/"
      title={word}
      aria-label={word}
      aria-current={here ? 'page' : undefined}
      data-navigation-page="home"
      onClick={(event) => {
        if (inBrowser() && location.pathname.startsWith('/projects/')) return void leaves(event);
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onHere();
      }}
    >
      {homeSign}
      {alone ? null : <span>{word}</span>}
    </a>
  );
}
/** The sign and the name over the bar. A press lets the other half of the house, Pominis itself, come out below it in the same box; what stands under it makes room (bar.css). */
export function House() {
  const { open, setOpen, all } = useMenu();
  const id = React.useId();
  const name = (
    <>
      <Mark />
      <Word name="studio" />
    </>
  );
  if (!BRAND.site)
    return (
      <a className="pmb-house" href="/" aria-label={`Studio · ${by(SAY.home)}`} title={by(SAY.home)}>
        {name}
      </a>
    );
  return (
    <div
      className="pmb-halves"
      data-open={open || undefined}
      ref={all}
      onBlur={({ relatedTarget }) => relatedTarget && !all.current?.contains(relatedTarget) && setOpen(false)}
    >
      <button
        type="button"
        className="pmb-house"
        aria-label={`Studio · ${by(SAY.halves)}`}
        aria-expanded={open}
        aria-controls={id}
        data-testid="house"
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          setOpen(true);
          requestAnimationFrame(() => all.current?.querySelector('a')?.focus());
        }}
      >
        {name}
        <Arrows />
      </button>
      <div id={id} className="pmb-other" inert={!open}>
        <div>
          <a href={sitePage()} aria-label="Pominis" data-testid="to-pominis" onClick={(event) => void leaves(event)} {...away()}>
            <Mark size={20} />
            <Word size={22} />
          </a>
          <OnPhone />
        </div>
      </div>
    </div>
  );
}
/** On a telephone there is no bar at the left, where these stand at a computer. */
function OnPhone() {
  const [, choose] = useLanguageChoice();
  return (
    <div className="pmb-phone">
      <a {...toSite('/pricing')}>{by({ zh: '定价', en: 'Pricing', ja: '料金', ko: '요금', es: 'Precios' })}</a>
      <a {...toSite('/support')}>{by({ zh: '帮助', en: 'Help', ja: 'ヘルプ', ko: '도움말', es: 'Ayuda' })}</a>
      <button type="button" lang={tongue() === 'zh' ? 'en' : 'zh'} onClick={() => choose(tongue() === 'zh' ? 'en' : 'zh-CN')}>
        {tongue() === 'zh' ? 'English' : '中文'}
      </button>
    </div>
  );
}
/** What folds the bar, and opens it. */
export const foldSign = <Sign name="dock_to_right" size={20} />;
/** Over the bar while it lies over the page, as over the one that stands beside it. */
export function Top({ onFold }: { onFold(): void }) {
  const t = useT();
  return (
    <div className="pmb-top">
      <House />
      <button type="button" className="pmb-fold" aria-label={t('desktopNavigation.sidebarHide')} onClick={onFold}>
        {foldSign}
      </button>
    </div>
  );
}
interface Folded {
  page: string | null;
  onPage(page: 'home' | 'projects' | 'library' | 'store'): void;
  onNew(): void;
  onSearch(): void;
  onOpen(): void;
  children: React.ReactNode;
}
/** The bar folded: each sign with its name for whoever rests on it. */
export function Rail({ page, onPage, onNew, onSearch, onOpen, children }: Folded) {
  const t = useT();
  const open = t('desktopNavigation.sidebarShow');
  const mark = React.useRef<HTMLButtonElement>(null);
  /* folded with the keyboard: it stays at what folds and opens */
  React.useEffect(() => {
    if (document.activeElement?.matches('[data-project-sidebar-trigger]')) mark.current?.focus({ preventScroll: true });
  }, []);
  return (
    <aside className="pmb-rail" data-testid="rail" data-studio-host-panel="" style={{ width: FOLDED }}>
      {/* the sign alone; under the hand, or the keyboard, it says what it does */}
      <Tooltip label={open} shortcut={shortcutHint('\\', { mod: true })} side="bottom">
        <button ref={mark} type="button" aria-label={open} data-testid="rail-open" className="pmb-mark" onClick={onOpen}>
          <Mark />
          {foldSign}
        </button>
      </Tooltip>
      <button type="button" title={by(SAY.search)} aria-label={by(SAY.search)} onClick={onSearch}>
        {searchSign}
      </button>
      <nav>
        <HomePlace alone here={page === 'home'} onHere={() => onPage('home')} />
        <NewProject onNew={onNew} />
        {/* what is in the library is chosen in the open bar: on its page the sign opens that */}
        <button
          type="button"
          title={assetsWord()}
          aria-label={assetsWord()}
          data-rail-page="library"
          aria-current={page === 'library' ? 'page' : undefined}
          onClick={() => (page === 'library' ? onOpen() : onPage('library'))}
        >
          {assetsSign}
        </button>
        <Watch />
        <Plugins alone here={page === 'store' || page === 'community'} onHere={() => onPage('store')} />
      </nav>
      <div className="pmb-foot">{children}</div>
    </aside>
  );
}
/** A project's first picture beside its name; a folder where there is none. */
export function Cover({ project, children }: { project: string; children: React.ReactNode }) {
  const [none, setNone] = React.useState(false);
  return (
    <span className="pmb-cover">
      {none ? (
        children
      ) : (
        <img src={`/api/pominis/cover/${encodeURIComponent(project)}`} alt="" loading="lazy" onError={() => setNone(true)} />
      )}
    </span>
  );
}
/** Nobody is signed in, and there is an account to sign in to. */
export function SignIn() {
  const early = useEarly();
  if (early?.name) called(early.name);
  return early ? <Early {...early} /> : <SignInHere />;
}
function SignInHere() {
  const { own } = useOpenFilmAccount();
  const providers = useProviders();
  if (!BRAND.service || !own || own.source) return null;
  return (
    <>
      {providers.problem ? (
        <p className="pmb-away" role="status">
          {providers.problem}
        </p>
      ) : null}
      <button
        type="button"
        className="pmb-in"
        title={by(SAY.signIn)}
        data-testid="sign-in"
        onClick={() => void providers.signIn('openfilm')}
      >
        <Sign name="login" />
        <span>{by(SAY.signIn)}</span>
      </button>
    </>
  );
}
