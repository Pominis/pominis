/**
 * What of the story is chosen beside the chat, named in the message box: a scene, a choice, a picture. The next message is about it,
 * without a word or a click more; the cross says it is about the whole story. What a person has pointed at by hand goes before it.
 */
import * as React from 'react';
import { X } from 'lucide-react';
import { parts } from './steps.ts';
import { by } from './tongue.ts';

interface Thing {
  id: string;
  owner?: string;
  kind?: string;
  label: string;
  link?: string;
}
interface Pill {
  id: string;
}
const same = (one: Thing) => one.link ?? one.id;

export interface Chosen<R extends Thing> {
  ref: R | null;
  whole: boolean;
  drop(): void;
}
/** The story page says it (plugins/story/src/bench.tsx), whichever tab is shown. */
export function useChosen<R extends Thing>(project: string, pills: readonly Pill[]): Chosen<R> {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  const [dropped, setDropped] = React.useState<string | null>(null);
  React.useEffect(() => {
    window.addEventListener('pominis:subject', draw);
    return () => window.removeEventListener('pominis:subject', draw);
  }, []);
  const said = (window as { pominisSubject?: { project: string; ref: R | null } }).pominisSubject;
  const one = said?.project === project ? said.ref : null;
  const key = one && same(one);
  React.useEffect(() => {
    setDropped((was) => (was === key ? was : null));
  }, [key]);
  const ref = one && key !== dropped && pills.length === 0 ? one : null;
  return { ref, whole: said?.project === project && !ref && pills.length === 0, drop: () => setDropped(key) };
}

interface Follow {
  on: boolean;
  set(on: boolean): void;
}
/** The story page says when an assistant works on the board, and whether one goes along. */
function useFollow(): Follow | null {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener('pominis:follow', draw);
    return () => window.removeEventListener('pominis:follow', draw);
  }, []);
  return (window as { pominisFollow?: Follow | null }).pominisFollow ?? null;
}
/** Words of an empty conversation beside a story that is there already: it is not about making one. Null: theirs hold. */
export function useBeside(): { title: string; how: string } | null {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener('pominis:subject', draw);
    return () => window.removeEventListener('pominis:subject', draw);
  }, []);
  if (!(window as { pominisSubject?: { story?: boolean } }).pominisSubject?.story) return null;
  return by({
    zh: { title: '选择修改内容', how: '点击场景、句子或图片，描述修改要求。' },
    en: { title: 'What would you like to change?', how: 'Click a scene, a line or a picture, and describe the change.' },
    ja: { title: 'どこを変えますか？', how: 'シーン、行、画像をクリックして、そのまま伝えてください。' },
    ko: { title: '무엇을 바꿀까요?', how: '장면, 줄, 그림을 클릭하고 그대로 말하세요.' },
    es: { title: '¿Qué te gustaría cambiar?', how: 'Haz clic en una escena, una línea o una imagen y dilo.' },
  });
}
export function ChosenChip({ chosen }: { chosen: Chosen<Thing> }) {
  const { ref, whole, drop } = chosen;
  const follow = useFollow();
  if (!ref && !whole) return null;
  const all = by({ zh: '整个故事', en: 'The whole story', ja: 'ストーリー全体', ko: '스토리 전체', es: 'Toda la historia' });
  return (
    <div className="pominis-chosen">
      <span data-testid="chosen" data-whole={ref ? undefined : ''}>
        {ref ? ref.label : all}
        {ref && (
          <button
            type="button"
            aria-label={by({
              zh: '改为整个故事',
              en: 'The whole story instead',
              ja: 'これではなくストーリー全体',
              ko: '이것 대신 스토리 전체',
              es: 'Mejor toda la historia',
            })}
            title={all}
            onClick={drop}
          >
            <X size={12} aria-hidden />
          </button>
        )}
      </span>
      {follow && (
        <button
          type="button"
          className="pominis-follow"
          data-testid="follow"
          aria-pressed={follow.on}
          title={by({
            zh: '画布跟随 AI，手动移动后停止',
            en: 'The board follows the AI until you move it',
            ja: 'ボードが AI に付いて動きます。自分で動かすと止まります',
            ko: '보드가 AI를 따라갑니다. 직접 움직이면 멈춥니다',
            es: 'El tablero sigue a la IA hasta que lo muevas',
          })}
          onClick={() => follow.set(!follow.on)}
        >
          {by({ zh: '跟随', en: 'Follow', ja: '追う', ko: '따라가기', es: 'Seguir' })}
        </button>
      )}
    </div>
  );
}

export const chosenHint = ({ ref, whole }: Chosen<Thing>): string | null =>
  ref
    ? by({
        zh:
          ref.kind === 'picture'
            ? '描述对此图片的修改'
            : ref.kind === 'line'
            ? '描述对此句的修改'
            : ref.kind === 'scene'
            ? '描述对此场景的修改'
            : '描述对此处的修改',
        en: 'Describe the change',
        ja: 'ここをどう変えますか？',
        ko: '여기를 어떻게 바꿀까요?',
        es: '¿Qué cambiarías aquí?',
      })
    : whole
    ? by({
        zh: '描述你想要的修改',
        en: 'Describe what to change',
        ja: '変えたいところを伝えてください',
        ko: '바꾸고 싶은 것을 말하세요',
        es: 'Di qué te gustaría cambiar',
      })
    : null;

/** What a message says, with what it points at as a mark: one that waits for its turn, or was sent while the assistant worked, comes back as bare words. */
export const Said = ({ text }: { text: string }) => (
  <>
    {parts(text).map((one, n) =>
      one.name ? (
        <span key={n} className="pominis-said">
          {one.text}
        </span>
      ) : (
        one.text
      ),
    )}
  </>
);

/** The message as it is sent: about what is chosen, as if the person had pointed at it. */
export function withChosen<R extends Thing, P extends Pill>(
  chosen: Chosen<R>,
  text: string,
  pills: P[],
  refs: Map<string, R>,
  pill: (ref: R) => P,
  token: (id: string) => string,
): { text: string; pills: P[]; refs: Map<string, R> } {
  if (!chosen.ref) return { text, pills, refs };
  const mine = pill(chosen.ref);
  return { text: `${token(mine.id)} ${text}`, pills: [mine, ...pills], refs: new Map(refs).set(mine.id, chosen.ref) };
}
