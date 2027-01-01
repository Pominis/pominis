/**
 * On somebody's own computer nothing is asked of us before they ask for it (../web/met.mjs). Until then the first page has no works of others in it, only the way to
 * them; a press on it, opening the community or signing in is the asking. When nobody answers, that is said in words where they have pressed.
 */
import * as React from 'react';
import { refreshCommunity } from '../../packages/openfilm/studio/ui/src/lib/community-live.ts';
import { BRAND } from '../brand.mjs';
import { online } from './online.ts';
import { by, language } from './tongue.ts';

const SAY = {
  title: { zh: '来自社区', en: 'From the community', ja: 'コミュニティから', ko: '커뮤니티에서', es: 'De la comunidad' },
  see: {
    zh: '查看大家的作品',
    en: 'See what others have made',
    ja: 'みんなの作品を見る',
    ko: '다른 사람의 작품 보기',
    es: 'Ver lo que han hecho otros',
  },
  wait: { zh: '正在连接…', en: 'Connecting…', ja: '接続しています…', ko: '연결하는 중…', es: 'Conectando…' },
  lost: {
    zh: '暂时无法连接 Pominis，请稍后再试。',
    en: 'Pominis cannot be reached right now. Try again later.',
    ja: '現在 Pominis に接続できません。しばらくしてからお試しください。',
    ko: '지금은 Pominis에 연결할 수 없습니다. 나중에 다시 시도해 주세요.',
    es: 'Ahora mismo no se puede conectar con Pominis. Inténtalo más tarde.',
  },
};
let now = online() || !BRAND.community;
const hears = new Set<() => void>();
const is = () => {
  if (now) return;
  now = true;
  for (const one of [...hears]) one();
};
let looked = false;
const look = () => {
  if (looked || now) return;
  looked = true;
  void fetch('/api/pominis/met')
    .then((res) => res.json())
    .then(({ met }: { met?: boolean }) => met && is())
    .catch(() => {});
};
export const useMet = (): boolean =>
  React.useSyncExternalStore(
    (hear) => {
      look();
      hears.add(hear);
      return () => hears.delete(hear);
    },
    () => now,
    () => now,
  );
let asking: Promise<string> | null = null;
/** Somebody asks for something of ours. Empty: it answers; else what is to be said to them. */
export const meet = (): Promise<string> =>
  now
    ? Promise.resolve('')
    : (asking ??= fetch('/api/pominis/met', { method: 'POST', headers: { 'x-pominis-lang': language() } })
        .then(async (res) => {
          const { met, error } = (await res.json()) as { met?: boolean; error?: string };
          if (met) {
            await refreshCommunity(); // what was read before they asked is empty, and is kept a while in the server and the page: both read it again
            is();
          }
          return met ? '' : error || by(SAY.lost);
        })
        .catch(() => by(SAY.lost))
        .finally(() => {
          asking = null;
        }));
/** The window of the community is opened, by whatever way: what of it is somebody else's is asked for now (rules.mjs, `openPlugins`). */
export const opensOf = (line: string | undefined) => {
  if (!line || /^(examples|tutorials|creators|activit|author:|publish|studio|me$|write|film-publish|code-publish)/.test(line)) void meet();
};

/** In the place of their gallery on the first page. */
export function Offer() {
  const met = useMet();
  const [words, say] = React.useState('');
  const [busy, set] = React.useState(false);
  if (met) return null;
  return (
    <section className="pmh-offer" aria-label={by(SAY.title)} data-testid="community-offer">
      <h2>{by(SAY.title)}</h2>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          set(true);
          say('');
          void meet().then((said) => {
            say(said);
            set(false);
          });
        }}
      >
        {by(busy ? SAY.wait : SAY.see)}
      </button>
      <p role="status">{words}</p>
    </section>
  );
}
