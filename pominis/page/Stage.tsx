/**
 * Where OpenFilm's page of a film has its player, ours: the story itself, to be played (plugins/story/player, in a frame of its own, as on our
 * website). Whoever comes to its page has pressed on it, so it plays at once, as there, and whether it may be heard the player finds out itself. The
 * ending is this page's. What the player says is told on: an ending reached here is reached on the website.
 * `StoryTalk`: what people said is read once one has been at an ending, as there. `OwnEnding`: "Write your own ending", beside Remix.
 */
import * as React from 'react';
import { PenLine, RotateCcw, Undo2 } from 'lucide-react';
import { useLanguage } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
import type { FilmPlayer, FilmPlayerHandle } from '../../packages/openfilm/studio/ui/src/components/library/FilmPlayer.tsx';
import { tongueOf } from '../../plugins/story/speak.mjs';
import { told } from './tongue.ts';
import { at, bareOf, factsIn, idOf, readWork, useWork, wantEnding } from './works.ts';

const WORDS = {
  zh: {
    broken: '打开失败，请重试',
    found: (n: number, of: number) => `已解锁 ${n}/${of} 个结局`,
    all: (of: number) => `${of} 个结局`,
    minutes: (from: number, to: number) => `${from === to ? to : `${from}–${to}`} 分钟`,
    stop: '此处无法继续',
    ending: '结局',
    again: '从头开始',
    back: '返回上一个选择',
    other: '通往未解锁的结局',
    own: '写自己的结局',
    ownHow: '作为你的项目打开，到达结局后描述你想要的结局',
    talk: (n: number) => (n ? `${n} 条评论。到达任一结局后可查看和发表。` : '到达任一结局后可发表评论。'),
    talkIn: '登录并到达任一结局后，可查看和发表评论。',
  },
  en: {
    broken: 'Could not open. Try again',
    found: (n: number, of: number) => `${n} of ${of} endings found`,
    all: (of: number) => `${of} ${of === 1 ? 'ending' : 'endings'}`,
    minutes: (from: number, to: number) => `${from === to ? to : `${from}–${to}`} min`,
    stop: 'The story stops here',
    ending: 'An ending',
    again: 'From the beginning',
    back: 'Back to the last choice',
    other: "This leads to an ending you haven't seen",
    own: 'Write your own ending',
    ownHow: 'Opens as your own project. At an ending, describe the one you want',
    talk: (n: number) =>
      n ? `${n} ${n === 1 ? 'comment' : 'comments'}. Reach an ending to read and write.` : 'Reach an ending to comment.',
    talkIn: 'Sign in and reach an ending to read and write comments.',
  },
};
export type StageWords = typeof WORDS.zh;
const useWords = () => told('stage', WORDS, useLanguage());

/** Beside a story's title what the website says there: how long it is and how many endings it has. Empty where the list says neither. */
export function factsOf(film: Parameters<typeof factsIn>[0], language: string): string {
  const w = told('stage', WORDS, language);
  const { minutes, endings } = factsIn(film);
  return [minutes && w.minutes(minutes[0], minutes[1]), endings && w.all(endings)].filter(Boolean).join(' · ');
}

type Now = { begun: boolean; kept: boolean };
type Place = { node: string; line: number; picks: string[]; played: number };
interface Player {
  start(at?: 'beginning' | Place): void;
  again(): void;
  back(): void;
  door(): { words: string; go(): void } | null;
  way(): string;
  place(): Place | null;
  hold(on: boolean): void;
  /** Its own bar has every button; the whole screen is this page's to give. */
  buttons(mine: { full?: { on: boolean; turn(): void } }): void;
  now(): Now;
  watch(changed: () => void): () => void;
}
type Told = { name: string; id?: string; choice?: string; option?: string; ending?: string; setback?: boolean; code?: string };
type Story = { folder: string; manifest: string; texts: unknown; begin?: Place | null };
type Frame = HTMLIFrameElement & { pominisEpisode?: object };
type End = { title: string; sentence: string; stop: boolean; door: string | null; n: number | null };

/** What the story's own file calls this ending. */
function endOf(story: Story, id: string, lang: string): { title: string; sentence: string } {
  try {
    const { languages, nodes } = JSON.parse(story.manifest);
    const read = (text: string | Record<string, string> | undefined) =>
      typeof text === 'object' ? text[Object.keys(text).find((tag) => tag.split('-')[0] === lang) ?? languages.default] ?? '' : text ?? '';
    return { title: read(nodes[id]?.title), sentence: read(nodes[id]?.summary) };
  } catch {
    return { title: '', sentence: '' };
  }
}

interface Props {
  film: { id: string };
  label: string;
  onStart?: (() => void) | undefined;
  onStop?: (() => void) | undefined;
  /** "Write your own ending", where this story may be changed. */ own?: (() => void) | undefined;
}
/** What only a video needs is given by their page and not looked at. */
type Theirs = Props & Omit<React.ComponentProps<typeof FilmPlayer>, keyof Props | 'ref'>;
export const StoryStage = React.forwardRef<FilmPlayerHandle, Theirs>(function StoryStage({ film, label, onStart, onStop, own }, ref) {
  const w = useWords();
  const language = useLanguage();
  const lang = tongueOf(language);
  const id = idOf(film);
  const work = useWork(id);
  const [story, setStory] = React.useState<Story | null>(null);
  const [broken, setBroken] = React.useState(false);
  const [now, setNow] = React.useState<Now | null>(null);
  const [end, setEnd] = React.useState<End | null>(null);
  const player = React.useRef<Player | null>(null);
  const frame = React.useRef<Frame | null>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const said = React.useCallback(
    (event: object) =>
      fetch(at(id, '/happened', language), {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(event),
      }).then(
        (res) => (res.ok ? res.json() : null),
        () => null,
      ),
    [id, language],
  );
  React.useImperativeHandle(ref, () => ({ seek: () => {}, pause: () => player.current?.hold(true), time: () => 0 }), []);

  const fetched = React.useCallback(() => {
    setBroken(false);
    setStory(null);
    return fetch(at(id, '/play', language)).then(
      async (res) => (res.ok ? setStory((await res.json()) as Story) : setBroken(true)),
      () => setBroken(true),
    );
  }, [id, language]);
  React.useEffect(() => void fetched(), [fetched]);

  const counted = React.useRef(false);
  /** It has begun for somebody who is there: not for a window that was open when the Studio started. */
  const count = () => {
    if (!counted.current) void said({ e: 'start' });
    counted.current = true;
  };
  /** Not behind OpenFilm's back, which puts its window away and keeps it: then it waits until it is seen. */
  const begin = (one: Player) => {
    if (one.now().begun || !box.current?.getClientRects().length) return;
    one.start(one.now().kept ? undefined : story?.begin ?? undefined);
    setEnd(null);
    onStart?.();
    if (navigator.userActivation?.hasBeenActive !== false) count();
  };
  const seen = React.useRef(() => {});
  seen.current = () => player.current && begin(player.current);
  const hears = React.useRef<(told: Told, one: Player) => void>(() => {});
  hears.current = (told, one) => {
    if (told.name === 'ready') begin(one);
    if (told.name === 'pick') count();
    if (told.name === 'error') setBroken(true);
    if (told.name === 'pick') void said({ e: 'pick', id: told.choice, option: told.option });
    if (told.name === 'choice') void said({ e: 'choice', id: told.id });
    if (told.name === 'node' && one.now().begun) setEnd(null);
    if (told.name !== 'end' || !told.ending) return;
    setEnd({ ...endOf(story!, told.ending, lang), stop: told.setback === true, door: one.door()?.words ?? null, n: null });
    onStop?.();
    if (told.setback) return;
    void said({ e: 'end', ending: told.ending, way: one.way() }).then((answer: { reached?: { n: number; title: string } } | null) => {
      if (!answer?.reached) return;
      setEnd((before) => before && { ...before, n: answer.reached!.n });
      void readWork(id, language);
    });
    void said({ e: 'place', place: null });
  };
  /** The whole screen is this box, so that an ending stands on it, too. */
  const room = () =>
    player.current?.buttons({
      full: {
        on: document.fullscreenElement === box.current,
        turn: () => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen()),
      },
    });
  React.useEffect(() => {
    document.addEventListener('fullscreenchange', room);
    return () => document.removeEventListener('fullscreenchange', room);
  }, []);
  React.useEffect(() => {
    let stop = () => {};
    const listen = (event: MessageEvent) => {
      const inside = frame.current?.contentWindow as (Window & { pominisPlayer?: Player }) | null | undefined;
      if (!inside || event.source !== inside || event.data?.format !== 'interactive-story') return;
      if (event.data.name === 'ready' && inside.pominisPlayer) {
        const one = inside.pominisPlayer;
        player.current = one;
        stop();
        stop = one.watch(() => setNow(one.now()));
        setNow(one.now());
        room();
      }
      if (player.current) hears.current(event.data as Told, player.current);
      else if (event.data.name === 'error') setBroken(true);
    };
    window.addEventListener('message', listen);
    return () => {
      window.removeEventListener('message', listen);
      stop();
    };
  }, []);
  // whoever leaves goes on from there, here and on every device of theirs
  React.useEffect(
    () => () => {
      const place = player.current?.place();
      if (place) void said({ e: 'place', place });
      player.current = null;
    },
    [said],
  );
  /** The player finds its story on its own frame before its first script runs; nobody else's page can put one there. */
  const seat = React.useCallback(
    (one: HTMLIFrameElement | null) => {
      frame.current = one;
      if (one && story) (one as Frame).pominisEpisode = { folder: story.folder, manifest: story.manifest, texts: story.texts, host: true };
    },
    [story],
  );

  const playing = Boolean(now?.begun && !end);
  // while it is played the keys are the player's: the frame can take them only once it is no longer inert
  React.useEffect(() => {
    if (playing) frame.current?.focus({ preventScroll: true });
  }, [playing]);
  // OpenFilm puts its window away and keeps it: nobody hears a story they do not see
  React.useEffect(() => {
    const one = box.current;
    if (!one) return undefined;
    const eye = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) seen.current();
      else if (!one.getClientRects().length) player.current?.hold(true);
    });
    eye.observe(one);
    return () => eye.disconnect();
  }, []);
  const reached = work?.reached.length ?? 0;
  const act = (run: (one: Player) => void) => () => {
    if (!player.current) return;
    setEnd(null);
    run(player.current);
    frame.current?.focus({ preventScroll: true });
  };
  return (
    <div
      ref={box}
      className="pof-stage"
      data-film-player=""
      data-story-stage={id}
      data-wide={work?.wide || undefined}
      data-playing={playing || undefined}
    >
      <div className="pof-stage-box">
        {story ? (
          <iframe
            key={story.folder}
            ref={seat}
            title={label}
            src={`/api/pominis/player/index.html?lang=${lang}`}
            allow="autoplay; fullscreen; screen-wake-lock"
            inert={!playing}
          />
        ) : null}
        {!now?.begun ? (
          <div className="pof-stage-first" data-testid="stage-first">
            <img src={bareOf(film)} alt="" />
            {broken ? (
              <button type="button" onClick={() => void fetched()}>
                {w.broken}
              </button>
            ) : null}
          </div>
        ) : null}
        {end ? (
          <div className="pof-stage-end" data-testid="stage-end" role="status">
            <small>{end.stop ? w.stop : work && end.n ? w.found(reached, work.endings) : w.ending}</small>
            {end.title ? <b>{end.title}</b> : null}
            {end.sentence ? <p>{end.sentence}</p> : null}
            <div>
              {end.door ? (
                <button type="button" onClick={act((one) => one.door()?.go())}>
                  {w.other}
                  <i>{end.door}</i>
                </button>
              ) : null}
              <button type="button" onClick={act((one) => one.back())}>
                <Undo2 size={15} aria-hidden />
                {w.back}
              </button>
              {!end.stop && own ? (
                <button type="button" onClick={own}>
                  <PenLine size={15} aria-hidden />
                  {w.own}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      <div className="pof-stage-foot">
        <span data-testid="stage-found">{work ? (reached ? w.found(reached, work.endings) : w.all(work.endings)) : ''}</span>
        {now?.begun ? (
          <button type="button" aria-label={w.again} title={w.again} onClick={act((one) => one.again())}>
            <RotateCcw size={17} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
});

/** What people said, for whoever has been at an ending; before that only that there is something. */
export function StoryTalk({ film, children }: { film: { id: string }; children: React.ReactNode }) {
  const w = useWords();
  const work = useWork(idOf(film));
  if (!work) return null;
  if (work.reached.length || work.mine) return <React.Fragment key={work.reached.length}>{children}</React.Fragment>;
  return (
    <p className="pof-stage-talk" data-testid="stage-talk">
      {work.signedIn ? w.talk(work.counts.comments ?? 0) : w.talkIn}
    </p>
  );
}

export function OwnEnding({
  film,
  className,
  onRemix,
}: {
  film: { id: string; videoOnly?: boolean | undefined };
  className: string;
  onRemix: () => void;
}) {
  const w = useWords();
  if (film.videoOnly) return null;
  return (
    <button type="button" className={className} title={w.ownHow} data-testid="own-ending" onClick={() => ownEnding(onRemix)}>
      <PenLine size={16} aria-hidden />
      {w.own}
    </button>
  );
}
export function ownEnding(onRemix: () => void): void {
  wantEnding(true);
  onRemix();
}
