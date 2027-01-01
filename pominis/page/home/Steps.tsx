/**
 * The first steps at the foot of the bar, for whoever is new: say an idea, see what came of it, change something, let it out. One list for a series and for a video,
 * the same on every page, in the look of OpenFilm's own (components/first/StartList.tsx); that is about a video alone, and one of its lines nothing ever ticks.
 * What is done is kept in their store. A line leads to where it is done; only doing it ticks it.
 */
import * as React from 'react';
import { ChevronDown, Circle, CircleCheck, X } from 'lucide-react';
import { api } from '../../../packages/openfilm/studio/ui/src/api.ts';
import { ConfirmDialog } from '../../../packages/openfilm/studio/ui/src/components/ConfirmDialog.tsx';
import { Unfold } from '../../../packages/openfilm/studio/ui/src/components/Unfold.tsx';
import css from '../../../packages/openfilm/studio/ui/src/components/first/first.module.css';
import { firstTime, useFirstTime, type Deed } from '../../../packages/openfilm/studio/ui/src/lib/first-time.ts';
import { openProject } from '../../../packages/openfilm/studio/ui/src/lib/navigate.ts';
import { sideHistory } from '../../../packages/openfilm/studio/ui/src/lib/side-history.ts';
import { openNext } from '../doors.ts';
import { share } from '../MyStories.tsx';
import { openSample } from '../sample.ts';
import { by } from '../tongue.ts';

const STEPS = ['make', 'see', 'ring', 'save'] as const satisfies readonly Deed[];
type Step = (typeof STEPS)[number];
const SAY = {
  head: { zh: '新手引导', en: 'First steps', ja: 'はじめに', ko: '시작하기', es: 'Primeros pasos' },
  away: { zh: '不再显示', en: 'Do not show again', ja: '今後表示しない', ko: '다시 표시 안 함', es: 'No volver a mostrar' },
  asks: {
    zh: '关闭新手引导？',
    en: 'Close first steps?',
    ja: 'はじめにを閉じますか？',
    ko: '시작하기를 닫을까요?',
    es: '¿Cerrar los primeros pasos?',
  },
  asksWhy: {
    zh: '关闭后不再显示。',
    en: 'They will not be shown again.',
    ja: '閉じると、今後は表示されません。',
    ko: '닫으면 다시 표시되지 않습니다.',
    es: 'No se volverán a mostrar.',
  },
  close: { zh: '关闭', en: 'Close', ja: '閉じる', ko: '닫기', es: 'Cerrar' },
  make: { zh: '说一句想法', en: 'Say an idea', ja: 'アイデアをひとこと', ko: '아이디어 한 문장', es: 'Di una idea' },
  see: { zh: '看一遍', en: 'Play it', ja: '再生してみる', ko: '재생해 보기', es: 'Míralo' },
  ring: { zh: '改一处', en: 'Change something', ja: '1 か所直す', ko: '한 곳 고치기', es: 'Cambia algo' },
  save: { zh: '发布或导出', en: 'Publish or export', ja: '公開か書き出し', ko: '게시 또는 내보내기', es: 'Publica o exporta' },
};
const box = () => document.querySelector<HTMLElement>('[data-chat-home] [data-way]:not([data-away]) [data-prompt-editor]');
const tab = (name: string) => window.dispatchEvent(new CustomEvent('pominis:tab', { detail: name }));

/** One line where the window is low: open it would lie over one's projects. */
const LOW = 800;
const FOLD = 'pominis.steps';
const isShut = () => {
  try {
    const kept = localStorage.getItem(FOLD);
    return kept ? kept === 'shut' : innerHeight < LOW;
  } catch {
    return innerHeight < LOW;
  }
};
const keep = (shut: boolean) => {
  try {
    localStorage.setItem(FOLD, shut ? 'shut' : 'open');
  } catch {
    /* as long as the page is there */
  }
  return shut;
};
/** To the last project there is, or the one that is open. Where there is none, what can be played and changed is the example; the rest begins in the box on the home. */
async function lead(step: Step, here: string | null): Promise<void> {
  const mine = (await api.projects().catch(() => [])).filter((one) => !one.missing && !(one as { example?: boolean }).example);
  const last = mine.find(({ id }) => id === here) ?? [...mine].sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0))[0];
  if (!last && (step === 'see' || step === 'ring')) return openSample(step === 'see' ? 'play' : 'story');
  if (step === 'make' || !last) {
    sideHistory.open({ page: 'home' });
    window.setTimeout(() => box()?.focus(), 300);
    return;
  }
  const story = Boolean((last as { story?: boolean }).story);
  if (story && step === 'save') return share(last.id);
  const at = story ? (step === 'see' ? 'play' : 'story') : null;
  if (last.id === here) {
    sideHistory.leave();
    if (at) tab(at);
  } else {
    if (at) openNext(last.id, at);
    openProject(last.id);
  }
  if (!story && step !== 'see') firstTime.point(step);
}

export function Steps({ projectId }: { projectId: string | null }) {
  const { done } = useFirstTime();
  const [shut, setShut] = React.useState(isShut);
  /** The cross comes under the hand right beside the arrow that folds: a press on it asks first, for the list does not come back. */
  const [asks, setAsks] = React.useState(false);
  if (!done) return null;
  const did = STEPS.filter((one) => done.includes(one)).length;
  if (did === STEPS.length) return null;
  return (
    <section className={css.start} aria-label={by(SAY.head)} data-first-list="" data-shut={shut || undefined}>
      <div className={css.head}>
        <button type="button" aria-expanded={!shut} data-first-fold="" onClick={() => setShut(keep(!shut))}>
          <b>{by(SAY.head)}</b>
          <span className={css.along}>
            <i style={{ width: `${(did / STEPS.length) * 100}%` }} />
          </span>
          <small>
            {did}/{STEPS.length}
          </small>
          <ChevronDown size={12} strokeWidth={2} aria-hidden />
        </button>
        <button
          type="button"
          className={css.away}
          aria-label={by(SAY.away)}
          title={by(SAY.away)}
          data-first-away=""
          onClick={() => setAsks(true)}
        >
          <X size={12} strokeWidth={2} aria-hidden />
        </button>
      </div>
      <Unfold open={!shut}>
        {STEPS.map((step) => {
          const is = done.includes(step);
          const Sign = is ? CircleCheck : Circle;
          return (
            <button
              key={step}
              type="button"
              className={css.line}
              data-first-do={step}
              data-done={is || undefined}
              onClick={() => void lead(step, projectId)}
            >
              <Sign size={14} strokeWidth={1.8} aria-hidden />
              <span>{by(SAY[step])}</span>
            </button>
          );
        })}
      </Unfold>
      {asks ? (
        <ConfirmDialog
          open
          title={by(SAY.asks)}
          description={by(SAY.asksWhy)}
          confirmLabel={by(SAY.close)}
          initialFocus="cancel"
          onCancel={() => setAsks(false)}
          onConfirm={firstTime.putAway}
        />
      ) : null}
    </section>
  );
}

/**
 * What ticks it, besides what OpenFilm sees by itself (a film with something in it, a film exported): the story page says what was done there (`pominis:did`), and here is
 * heard that a film was started, and that somebody who has something already asks for more in the chat.
 */
export function useSteps(): void {
  const { done } = useFirstTime();
  const waits = done !== null && STEPS.some((step) => !done.includes(step));
  const made = Boolean(done?.includes('make'));
  React.useEffect(() => {
    if (!waits) return undefined;
    const told = (event: Event) => firstTime.did((event as CustomEvent<Step>).detail);
    const asked = (at: EventTarget | null) =>
      made &&
      at instanceof Element &&
      at.closest('#of-chat')?.querySelector('[data-prompt-editor]')?.textContent?.trim() &&
      firstTime.did('ring');
    const press = ({ target }: MouseEvent) => {
      if (!(target instanceof Element)) return;
      if (made && target.closest('[data-shortcut="Space"], [data-film-picture]')) firstTime.did('see');
      if (target.closest('[data-composer-action]')) asked(target);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && (event.target as Element).closest?.('[data-prompt-editor]'))
        asked(event.target);
    };
    window.addEventListener('pominis:did', told);
    window.addEventListener('click', press, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pominis:did', told);
      window.removeEventListener('click', press, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [waits, made]);
}
/** Said by what is ours beside the story page. */
export const did = (step: Step) => window.dispatchEvent(new CustomEvent('pominis:did', { detail: step }));
