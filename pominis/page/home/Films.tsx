/**
 * What the first page has of the website: three of its films over the box, moving, each a way to its page, and, as long as somebody has no project of their own,
 * three films they can take apart: one press, and the film lies on the board as a project. Read through our server (../../community/front.mjs); when the
 * website does not answer neither is there. They keep their place meanwhile, so that the box does not move under somebody's hand.
 */
import * as React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useCommunityIndexEra } from '../../../packages/openfilm/studio/ui/src/lib/community-live.ts';
import { BRAND } from '../../brand.mjs';
import { by, language, tongue } from '../tongue.ts';

interface Film {
  id: string;
  title: string;
  /** As it stands on a picture: a part has the name of the whole, and nothing behind a colon. */ name: string;
  /** Where its silent seconds are; null: it has none. */ clip: string | null;
  /** Its maker lets everybody have its project. */ project: boolean;
}
const kept = new Map<string, Film[]>();
/* what was shown a moment ago in this tab stands at once when the page is loaded anew, as when one's own Studio takes the place of everybody's */
const HERE = 'pominis.front2.';
const before = (lang: string): Film[] | null => {
  try {
    return kept.get(lang) ?? JSON.parse(sessionStorage.getItem(HERE + lang) ?? 'null');
  } catch {
    return null;
  }
};
export function useFront(): Film[] | null {
  const lang = tongue() === 'zh' ? 'zh' : 'en';
  const era = useCommunityIndexEra(); // they are read again when its lists change
  const [films, set] = React.useState<Film[] | null>(before(lang) ?? (BRAND.community ? null : []));
  React.useEffect(() => {
    if (!BRAND.community) return undefined;
    let gone = false;
    void fetch(`/api/pominis/front?lang=${lang}`)
      .then((res) => (res.ok ? res.json() : { films: [] }))
      .catch(() => ({ films: [] }))
      .then((said: { films: Film[] }) => {
        kept.set(lang, said.films);
        try {
          sessionStorage.setItem(HERE + lang, JSON.stringify(said.films));
        } catch {
          /* it is asked for again */
        }
        if (!gone) set(said.films);
      });
    return () => {
      gone = true;
    };
  }, [lang, era]);
  return films;
}
/** A page of the website in the language of this one. In the app it opens in the browser. */
export const sitePage = (path = '') => `${BRAND.site}${/^zh/.test(language()) ? '/zh' : ''}${path}` || '/';
export const inBrowser = () => 'openfilmWeb' in window;
export const away = () => (inBrowser() ? {} : ({ target: '_blank', rel: 'noreferrer' } as const));

/**
 * Three films over the headline: the one in the middle moves, silent and over and
 * over, its picture under it until it can run through; every five seconds the next one comes from the right. The mouse on it, or the keyboard, holds it and
 * shows the way to its page; a press on one at the side brings it to the middle. In a tab behind, out of sight, or for whoever wants less motion nothing moves.
 */
const TURN = 5200;
/** A line on which the seconds of a film do not come in this time gets the pictures alone from then on, and no film is asked for again. */
const SLOW = 7000;
const line = () => (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The first row under the box begins with the same films: these are the ones after it, as long as there are three. Whether their projects are open is nothing to them. */
const ROW = 4;
const onTop = (films: Film[]) => {
  const moving = films.filter(({ clip }) => clip);
  return moving.length >= ROW + 3 ? moving.slice(ROW, ROW + 3) : moving.slice(0, 3);
};
/** Over the question on the home, whichever way one is at. */
export const Reel = () => <Posters films={useFront()} />;
export function Posters({ films }: { films: Film[] | null }) {
  const [broken, setBroken] = React.useState(false);
  const three = React.useMemo(() => films && onTop(films), [films]);
  const stage = React.useRef<HTMLDivElement>(null);
  const [turn, setTurn] = React.useState(0);
  const [held, setHeld] = React.useState(false);
  const [seen, setSeen] = React.useState(false);
  const [slow, setSlow] = React.useState(() => Boolean(line()?.saveData) || /2g$/.test(line()?.effectiveType ?? ''));
  /** In which turn the film runs. */
  const [runs, setRuns] = React.useState(-1);
  const stands = !broken && (!three || three.length === 3);
  React.useEffect(() => {
    if (!stands || !stage.current) return undefined;
    let inside = false;
    const less = matchMedia('(prefers-reduced-motion: reduce)');
    const look = () => setSeen(inside && !calm() && document.visibilityState === 'visible');
    const eye = new IntersectionObserver(([one]) => {
      inside = one.isIntersecting;
      look();
    });
    eye.observe(stage.current);
    document.addEventListener('visibilitychange', look);
    less.addEventListener('change', look);
    return () => {
      eye.disconnect();
      document.removeEventListener('visibilitychange', look);
      less.removeEventListener('change', look);
    };
  }, [stands]);
  const here = three?.[((turn % 3) + 3) % 3];
  const moves = seen && !slow && Boolean(here?.clip);
  const waits = moves && runs !== turn;
  React.useEffect(() => {
    if (!here || !seen || (held && !waits)) return undefined;
    const go = setTimeout(() => (waits ? setSlow(true) : setTurn(turn + 1)), waits ? SLOW : TURN);
    return () => clearTimeout(go);
  }, [here, seen, held, waits, turn]);
  if (!stands) return null;
  return (
    <div
      ref={stage}
      className="pmh-posters"
      data-testid="home-posters"
      onPointerEnter={({ pointerType }) => pointerType === 'mouse' && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={({ target }) => target.matches(':focus-visible') && setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {/* one more at each side, not seen: from there they come, and there they go */}
      {three &&
        [-2, -1, 0, 1, 2].map((at) => {
          const number = turn + at;
          const film = three[((number % 3) + 3) % 3];
          return (
            <Poster
              key={number}
              film={film}
              at={at}
              moves={at === 0 && moves}
              onRuns={() => setRuns(number)}
              onPick={() => setTurn(number)}
              onBroken={() => setBroken(true)}
            />
          );
        })}
    </div>
  );
}
function Poster({
  film,
  at,
  moves,
  onRuns,
  onPick,
  onBroken,
}: {
  film: Film;
  /** 0: in the middle; one and two beside it. */ at: number;
  moves: boolean;
  onRuns(): void;
  onPick(): void;
  onBroken(): void;
}) {
  const clip = React.useRef<HTMLVideoElement>(null);
  /** Its picture is there, and only then its film is asked for; beside the middle it is that picture again. */
  const [there, setThere] = React.useState(false);
  const [runs, setRuns] = React.useState(false);
  React.useEffect(() => {
    if (!moves) clip.current?.pause();
    else if (runs) void clip.current?.play().catch(() => {});
  }, [moves, runs]);
  return (
    <div className="pmh-poster" data-at={at} aria-hidden={Math.abs(at) > 1 || undefined}>
      <img src={`/api/pominis/poster/${film.id}`} alt="" onLoad={() => setThere(true)} onError={onBroken} />
      {film.clip && (runs || (there && moves)) ? (
        <video
          ref={clip}
          src={film.clip}
          data-runs={(runs && at === 0) || undefined}
          muted
          loop
          playsInline
          disablePictureInPicture
          preload="auto"
          onCanPlayThrough={({ currentTarget }) => moves && void currentTarget.play().catch(() => {})}
          onPlaying={() => {
            setRuns(true);
            onRuns();
          }}
        />
      ) : null}
      {runs && at === 0 ? <b aria-hidden>{film.name}</b> : null}
      {at === 0 ? (
        <a {...away()} href={sitePage(`/w/${film.id}`)} aria-label={film.title}>
          <span>
            {by({ zh: '观看', en: 'Watch', ja: '見る', ko: '보기', es: 'Ver' })}
            <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden />
          </span>
        </a>
      ) : Math.abs(at) === 1 ? (
        <button type="button" title={film.title} aria-label={film.title} onClick={onPick} />
      ) : null}
    </div>
  );
}

const LOADING = {
  zh: '正在载入影片……',
  en: 'Loading the film…',
  ja: '作品を読み込んでいます…',
  ko: '영화를 가져오는 중…',
  es: 'Trayendo la película…',
};
const FAILED = {
  zh: '影片载入失败，请重试。',
  en: 'The film could not be loaded. Try again.',
  ja: '最後まで読み込めませんでした。もう一度お試しください。',
  ko: '영화를 끝까지 가져오지 못했습니다. 다시 시도하세요.',
  es: 'La película no llegó entera. Inténtalo otra vez.',
};
/** A film of the website as a project here: its number, or null when it did not come. */
const fetched = async (film: string): Promise<string | null> => {
  const said = await fetch(`/api/pominis/front/${film}`, { method: 'POST' })
    .then(async (res) => (res.ok ? await res.json() : null))
    .catch(() => null);
  return said?.project?.id ?? null;
};
/** Somebody came from "Remix" on a film's page: that film, and what one reads while it comes. */
export function Remix({ film, open }: { film: string; open(project: string): void }) {
  const [failed, setFailed] = React.useState(false);
  const begun = React.useRef(false);
  const take = async () => {
    if (begun.current) return;
    begun.current = true;
    setFailed(false);
    const project = await fetched(film);
    if (project) return open(project);
    begun.current = false;
    setFailed(true);
  };
  React.useEffect(() => void take(), [film]);
  return (
    <p className="pmh-nobody" role="status" data-testid="remix">
      {by(failed ? FAILED : LOADING)}
      {failed ? (
        <button type="button" onClick={() => void take()}>
          {by({ zh: '重试', en: 'Try again', ja: '再試行', ko: '다시 시도', es: 'Reintentar' })}
        </button>
      ) : null}
    </p>
  );
}

/** `asks`: nobody is signed in, and a press leads there first; `first`: the film somebody had pressed before that, opened by itself now. */
export function TakeApart({
  films,
  open,
  first,
  asks,
}: {
  films: Film[] | null;
  open(project: string): void;
  first: string | null;
  asks: ((film: string) => void) | null;
}) {
  const [taking, setTaking] = React.useState('');
  const [failed, setFailed] = React.useState('');
  const three = films?.filter(({ project }) => project).slice(0, 3) ?? [];
  const take = async (film: Film) => {
    if (asks) return asks(film.id);
    if (taking) return;
    setTaking(film.id);
    setFailed('');
    const project = await fetched(film.id);
    setTaking('');
    if (project) return open(project);
    setFailed(film.id);
  };
  const wanted = three.find((film) => film.id === first);
  React.useEffect(() => {
    if (wanted) void take(wanted);
  }, [wanted?.id]);
  if (!three.length) return null;
  return (
    <section className="pmh-films" data-testid="home-films">
      <h2>
        {by({
          zh: '从社区作品开始',
          en: 'Start from a community film',
          ja: 'コミュニティ作品から始める',
          ko: '커뮤니티 작품에서 시작하기',
          es: 'Empieza con una película de la comunidad',
        })}
      </h2>
      <ul>
        {three.map((film) => (
          <li key={film.id}>
            <button type="button" aria-busy={taking === film.id} data-testid="home-film" onClick={() => void take(film)}>
              <span>
                <img src={`/api/pominis/poster/${film.id}`} alt="" />
              </span>
              <b>{film.title}</b>
              <small role="status">
                {taking === film.id
                  ? by(LOADING)
                  : failed === film.id
                  ? by(FAILED)
                  : by({
                      zh: '打开项目并编辑',
                      en: 'Open and edit',
                      ja: 'プロジェクトを開いて自由に変える',
                      ko: '프로젝트를 열어 마음대로 바꾸기',
                      es: 'Ábrela y cámbiala',
                    })}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
