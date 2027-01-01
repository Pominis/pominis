/**
 * A card of the canvas that makes something (Picture, Video, Audio, Text): its price stands in the arrow that makes it, exactly what our server would take
 * (../money/shots.mjs `sumOfRuns`), a new one comes into view whole, its box with it, and is typed into at once. A tool that would make without a press on an
 * arrow lays its card and waits there. window.mjs puts these into plugins/canvas while the page is built.
 */
import * as React from 'react';
import { LockKeyhole } from 'lucide-react';
import { coins } from '../../plugins/story/coins.mjs';
import { Cost } from './Cost.tsx';
import { type Lock, getPlan, toPlan } from './locks.tsx';
import { by, language } from './tongue.ts';

export { wholeView } from './view.ts';

export interface Run {
  verb: string;
  args: Record<string, unknown>;
  via?: string;
  model?: string;
  count?: number;
}
type Sum = {
  amount: number | null;
  currency: string;
  /** It is made without credits, by the plan. */ free?: boolean;
  /** The story has a drawn style. */ drawn?: boolean;
  /** What would refuse a real-looking person in this picture, and the model that takes it, with its price. */ name?: string;
  instead?: { model: string; name: string; credits: number };
  /** It begins with a higher plan than theirs. */ closed?: Lock & { what: string };
};
const canvas = () =>
  (window as { pominisBoard?: { canvas?: { project: string; runOf?(id: string): Run | null; keep?(id: string): void } | null } })
    .pominisBoard?.canvas;
const runOf = (id: string) => canvas()?.runOf?.(id) ?? null;

/** What these would cost now, all of them; null: one of them has no price anybody has said. */
export async function sumOf(runs: readonly Run[]): Promise<Sum | null> {
  const project = canvas()?.project;
  if (!project || !runs.length) return null;
  const res = await fetch(`/api/pominis/making/${encodeURIComponent(project)}/cost`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ runs }),
  });
  return res.ok ? res.json() : null;
}
/** What only names a run and does not change its price is left out, so that nobody is asked at each letter. */
const sign = (runs: readonly Run[]) =>
  JSON.stringify(runs, (key, value) => (key === 'out' || (key === 'prompt' && typeof value === 'string') ? Boolean(value) : value));

/** In the arrow: `id`: of this card as it stands; `run`: of what a window over a picture would make; `words`: of a few lines the assistant writes. */
export function AskSum({ id, run, words = false }: { id?: string; run?: Run; words?: boolean }) {
  const [sum, set] = React.useState<Sum | null>(null);
  const asked = React.useRef('');
  const given = run && sign([run]);
  React.useEffect(() => {
    let off = false;
    let soon = 0;
    const read = async () => {
      if (words) {
        const said = await fetch(`/api/pominis/making/${encodeURIComponent(canvas()?.project ?? 'any')}/turns`).then((res) => res.json());
        return said?.text ? { amount: said.text, currency: said.currency } : null;
      }
      const now = run ?? (id ? runOf(id) : null);
      const mark = now ? sign([now]) : '';
      if (mark === asked.current) return undefined;
      asked.current = mark;
      const said = now && (await sumOf([now]));
      return asked.current === mark ? said : undefined;
    };
    const look = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(
        () =>
          void read().then(
            (said) => {
              if (said === undefined || off) return;
              set(said);
              if (id) heard(id, said);
            },
            () => {},
          ),
        350,
      );
    };
    look();
    if (id) window.addEventListener('pominis:canvas', look);
    return () => {
      off = true;
      asked.current = '';
      window.clearTimeout(soon);
      window.removeEventListener('pominis:canvas', look);
    };
  }, [id, given, words]); // eslint-disable-line react-hooks/exhaustive-deps
  if (sum?.closed)
    return (
      <small data-sum="" title={sum.closed.name}>
        <LockKeyhole size={13} aria-hidden />
      </small>
    );
  if (!sum?.amount && !sum?.free) return null;
  return <Cost sum={sum.amount ?? 0} currency={sum.currency} most={words} card />;
}
/** The last answer about a card of films, for what stands beside its arrow: whether its story is drawn, and which model takes its picture. */
const films = new Map<string, Sum>();
const HEARD = 'pominis:films';
const heard = (id: string, sum: Sum | null) => {
  if (sum) films.set(id, sum);
  else films.delete(id);
  window.dispatchEvent(new CustomEvent(HEARD, { detail: id }));
};
function useFilm(id: string) {
  const [, again] = React.useState(0);
  React.useEffect(() => {
    const look = (event: Event) => (event as CustomEvent).detail === id && again((n) => n + 1);
    window.addEventListener(HEARD, look);
    return () => window.removeEventListener(HEARD, look);
  }, [id]);
  return films.get(id) ?? null;
}
/** Under a card of films, before the press: its model begins with a higher plan; or it refuses real-looking people, and one press takes the one that makes them, with its price. */
export function Instead({ id, take }: { id: string; take(pick: { via: string; model: string }): void }) {
  const said = useFilm(id);
  const there = Boolean(said?.closed ?? said?.instead);
  // the box has grown by a line: it stays whole on the screen
  React.useEffect(() => {
    if (there) canvas()?.keep?.(id);
  }, [there, id]);
  if (said?.closed) {
    const { what, name } = said.closed;
    return (
      <p className="pof-instead" data-testid="closed">
        <span>
          {by({
            zh: `${what.replace(' in ', ' ')} 需开通 ${name} 套餐`,
            en: `${what} requires the ${name} plan`,
            ja: `${what.replace(' in ', ' ')} には ${name} プランが必要です`,
            ko: `${what.replace(' in ', ' ')}은(는) ${name} 요금제가 필요합니다`,
            es: `${what.replace(' in ', ' en ')} requiere el plan ${name}`,
          })}
        </span>
        <button type="button" onClick={() => toPlan()}>
          {getPlan(name)}
        </button>
      </p>
    );
  }
  if (!said?.instead) return null;
  const { model, name, credits } = said.instead;
  const price = coins(credits, 'credits', language());
  return (
    <p className="pof-instead" data-testid="instead">
      <span>
        {by({
          zh: `${said.name} 不支持含写实人物的画面`,
          en: `${said.name} does not support images of realistic people`,
          ja: `${said.name} は写実的な人物の画像に対応していません`,
          ko: `${said.name}은(는) 실사 인물 이미지를 지원하지 않습니다`,
          es: `${said.name} no admite imágenes con personas realistas`,
        })}
      </span>
      <button type="button" onClick={() => take({ via: 'openfilm', model })}>
        {by({ zh: `改用 ${name}`, en: `Use ${name}`, ja: `${name} を使用`, ko: `${name} 사용`, es: `Usar ${name}` })} · {price}
      </button>
    </p>
  );
}
/** In a story with a drawn style the model that films drawings best stands first among those of the account; the usual one stays the usual one. */
export function forDrawn<
  T extends { providers: { id: string; models: Record<string, { id: string; spec?: { closed?: Lock } }[] | undefined> }[] } | null,
>(state: T, id: string): T {
  const first = films.get(id)?.drawn ? 'openrouter/bytedance/seedance-2.6-flash' : null;
  if (!state || !first) return state;
  return {
    ...state,
    providers: state.providers.map((one) => {
      const video = one.id === 'openfilm' ? one.models.video : undefined;
      const best = video?.find((model) => model.id === first && !model.spec?.closed);
      return best ? { ...one, models: { ...one.models, video: [best, ...video!.filter((model) => model !== best)] } } : one;
    }),
  };
}
/** A press on its arrow: what begins with a higher plan leads there, and nothing is ordered. */
export function needsPlan(id: string): boolean {
  const closed = films.get(id)?.closed;
  if (closed) toPlan();
  return Boolean(closed);
}
/** The account pays for it: it is laid with its price and waits for a press there, instead of being made at once. */
export const waits = (id: string) => runOf(id)?.via === 'openfilm';

/**
 * A new card: it is brought onto the screen if it was laid outside of it, its field is the one that is typed into (the key that laid it stood on the button of
 * the row of tools, and each blank laid another one), and it stands whole.
 */
export function settle({ board, id, show, keep }: { board(): HTMLElement | null; id: string; show(): void; keep(): void }) {
  const own = `[data-id="${CSS.escape(id)}"]`;
  let left = 25;
  const look = () => {
    const root = board();
    const field = root?.querySelector<HTMLTextAreaElement>(`.react-flow__node-toolbar${own} [data-canvas-composer] textarea`);
    if (root && !root.querySelector(`.react-flow__node${own}`) && left % 5 === 0) show();
    if (!field && (left -= 1) > 0) return void window.setTimeout(look, 50);
    field?.focus({ preventScroll: true });
    keep();
    window.setTimeout(keep, 420); // it has grown to its size by then
    return undefined;
  };
  (document.activeElement as HTMLElement | null)?.blur?.();
  window.setTimeout(look, 30);
}
