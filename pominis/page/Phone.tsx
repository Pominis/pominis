/**
 * A project on a telephone, or in a window as narrow: its picture, what it is and how far it is, to be played, and the word that one goes on at a computer.
 * The board, the cutting room and the chat need the room of a screen; what was asked for is made meanwhile, whoever looks.
 * Pressed to play, the play tab has the window to itself.
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Copy, MonitorUp, Play, Share2 } from 'lucide-react';
import { by } from './tongue.ts';
import { videoHere, videoWord } from './video.ts';

export const NARROW = '(max-width: 760px)';
export function useNarrow(): boolean {
  const [is, set] = React.useState(() => matchMedia(NARROW).matches);
  React.useEffect(() => {
    const media = matchMedia(NARROW);
    const look = () => set(media.matches);
    media.addEventListener('change', look);
    return () => media.removeEventListener('change', look);
  }, []);
  return is;
}
interface Progress {
  /** An ordinary video. */ film?: boolean;
  now: string | null;
  /** The first scene is there, and the others wait to be asked for. */ part?: 'first' | 'rest' | null;
  steps: { id: string; state: string; made?: number; of?: number }[];
  size?: { choices: number } | null;
  outline: { ready?: boolean; value: { title?: string; premise?: string; people?: { name: string; about?: string }[] } | null } | null;
  story: { title: string; unwritten: string[]; scenes: string[] } | null;
}
function useProgress(project: string, on: boolean): Progress | null {
  const [progress, set] = React.useState<Progress | null>(null);
  React.useEffect(() => {
    if (!on) return undefined;
    let gone = false;
    const read = () =>
      void fetch(`/api/plugins/story/projects/${encodeURIComponent(project)}/story/progress`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (said) => gone || set(said),
          () => {},
        );
    read();
    const again = setInterval(read, 4000);
    return () => {
      gone = true;
      clearInterval(again);
    };
  }, [project, on]);
  return progress;
}
/** How far it is, in a few words. */
function stands({ now, part, steps, story, film, outline, size }: Progress): string {
  if (film || videoHere()) return videoWord();
  const step = steps.find((one) => one.id === now);
  const many = step?.of ? ` ${step.made ?? 0}/${step.of}` : '';
  if (!now && story)
    return by({ zh: '全部已完成', en: 'All done', ja: 'すべてできています', ko: '모두 만들어졌습니다', es: 'Todo está hecho' });
  if (part === 'rest')
    return by({
      zh: '第一场已完成',
      en: 'The first scene is done',
      ja: '最初のシーンができました',
      ko: '첫 장면이 완성되었습니다',
      es: 'La primera escena está lista',
    });
  if (now === 'outline' && !outline?.ready)
    return by({
      zh: '正在构思大纲',
      en: 'The outline is being written',
      ja: '構成を考えています',
      ko: '개요를 쓰는 중',
      es: 'Se está escribiendo el esquema',
    });
  if (now === 'outline')
    return by({
      zh: '大纲待确认',
      en: 'The outline awaits your approval',
      ja: '構成を確認してください',
      ko: '개요를 확인해 주세요',
      es: 'El esquema espera tu aprobación',
    });
  const whole = now === 'story' && story && step?.of && step.made === step.of && !story.unwritten.length;
  if (whole && size?.choices === 0) {
    const n = story.scenes.length;
    return by({
      zh: `${n} 场，未添加选项`,
      en: `${n} ${n === 1 ? 'scene' : 'scenes'}, no choices yet`,
      ja: `${n} シーン、選択肢はまだありません`,
      ko: `장면 ${n}개, 아직 선택지가 없습니다`,
      es: `${n} ${n === 1 ? 'escena' : 'escenas'}, aún sin decisiones`,
    });
  } // clips of one's own, one after the other
  if (whole)
    return by({
      zh: '故事已完成',
      en: 'The story is written',
      ja: 'ストーリーができました',
      ko: '스토리를 다 썼습니다',
      es: 'La historia está escrita',
    }); // every scene is there, also one of clips, whose people nobody has to draw
  if (now === 'story')
    return (
      by({
        zh: '正在编写故事',
        en: 'The story is being written',
        ja: 'ストーリーを書いています',
        ko: '스토리를 쓰는 중',
        es: 'Se está escribiendo la historia',
      }) + many
    );
  if (now === 'looks')
    return by({
      zh: '故事已完成，请确认人物',
      en: 'The story is written. Characters come next',
      ja: 'ストーリーができました。次は人物です',
      ko: '스토리를 다 썼습니다. 다음은 인물입니다',
      es: 'La historia está escrita; ahora sus personajes',
    });
  return by({ zh: '图片和声音', en: 'Pictures and voices', ja: '画像と声', ko: '그림과 목소리', es: 'Imágenes y voces' }) + many;
}

/**
 * What is to be decided now stands on the page below this one, which is there and not seen: its button is said here with its price, and pressed there. The first of
 * these that is there: more credits, on with what has stopped, the outline taken as it is, all of it left to the AI.
 */
const DECIDES = ['auto-buy', 'next-buy', 'halted-buy', 'auto-go', 'halted-go', 'paused-go', 'outline-go', 'hand-over'];
const below = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
const SHARE = '[data-plugin-tool$=":share"]';
interface Decides {
  id: string;
  /** Its words, and behind them what it costs. */ say: string;
  off: boolean;
}
function useDecides(on: boolean): { all: Decides[]; share: boolean } {
  const [now, set] = React.useState<{ all: Decides[]; share: boolean }>({ all: [], share: false });
  React.useEffect(() => {
    if (!on) return undefined;
    const look = () => {
      const all = DECIDES.flatMap((id) => {
        const one = below(id);
        return one ? [{ id, say: (one.textContent ?? '').trim().replace(/\s*([\d,.]+)$/, ' · $1'), off: one.disabled }] : [];
      });
      const next = { all: all.slice(0, 2), share: document.querySelector(SHARE) !== null };
      set((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    look();
    const again = setInterval(look, 700);
    return () => clearInterval(again);
  }, [on]);
  return now;
}

export function Phone({ project, name, play }: { project: string; name: string; play(): void }) {
  const narrow = useNarrow();
  const [playing, setPlaying] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const progress = useProgress(project, narrow && !playing);
  const decides = useDecides(narrow && !playing);
  React.useEffect(() => {
    document.documentElement.toggleAttribute('data-phone', narrow);
    document.documentElement.toggleAttribute('data-phone-plays', narrow && playing);
    return () => {
      document.documentElement.removeAttribute('data-phone');
      document.documentElement.removeAttribute('data-phone-plays');
    };
  }, [narrow, playing]);
  if (!narrow) return null;
  const title = progress?.story?.title || progress?.outline?.value?.title || name;
  const back = by({ zh: '返回', en: 'Back', ja: '戻る', ko: '뒤로', es: 'Atrás' });
  const head = (press: () => void) => (
    <header>
      <button type="button" aria-label={back} title={back} onClick={press}>
        <ChevronLeft size={24} aria-hidden />
      </button>
      <b>{title}</b>
    </header>
  );
  if (playing) return createPortal(<div className="pmp-over">{head(() => setPlaying(false))}</div>, document.body);
  const outline = progress?.outline?.value;
  const can = Boolean(progress?.story && progress.story.unwritten.length < progress.story.scenes.length);
  return createPortal(
    <div className="pmp" data-testid="phone-project">
      {head(() => location.assign('/'))}
      <main>
        <img src={`/api/pominis/cover/${encodeURIComponent(project)}`} alt="" onError={(event) => event.currentTarget.remove()} />
        <h1>{title}</h1>
        {progress && <p role="status">{stands(progress)}</p>}
        {can && (
          <button
            type="button"
            className="pmp-play"
            data-testid="phone-play"
            onClick={() => {
              setPlaying(true);
              play();
            }}
          >
            <Play size={18} fill="currentColor" aria-hidden />
            {by({ zh: '试玩', en: 'Play it', ja: 'プレイ', ko: '플레이', es: 'Jugar' })}
          </button>
        )}
        {decides.all.map(({ id, say, off }, n) => (
          <button
            key={id}
            type="button"
            className={n || can ? 'pmp-second' : 'pmp-play'}
            data-testid={`phone-${id}`}
            disabled={off}
            onClick={() => below(id)?.click()}
          >
            {say}
          </button>
        ))}
        {can && decides.share && (
          <button
            type="button"
            className="pmp-second"
            data-testid="phone-share"
            onClick={() => document.querySelector<HTMLButtonElement>(SHARE)?.click()}
          >
            <Share2 size={18} aria-hidden />
            {by({ zh: '分享', en: 'Share', ja: '共有', ko: '공유', es: 'Compartir' })}
          </button>
        )}
        {outline?.premise && <p className="pmp-premise">{outline.premise}</p>}
        {(outline?.people ?? []).length > 0 && (
          <ul>
            {outline!.people!.map((one) => (
              <li key={one.name}>
                <b>{one.name}</b> {one.about}
              </li>
            ))}
          </ul>
        )}
        <section>
          <MonitorUp size={22} aria-hidden />
          <div>
            <b>
              {by({
                zh: '在电脑上继续',
                en: 'Continue on a computer',
                ja: '続きはパソコンで',
                ko: '컴퓨터에서 이어서 하기',
                es: 'Sigue en un ordenador',
              })}
            </b>
            <p>
              {by({
                zh: '写作、图片和剪辑需要更大的屏幕。在电脑上登录同一账号即可打开此项目，进行中的任务会继续。',
                en: 'Writing, drawing and cutting need a larger screen. Sign in on a computer with the same account to open this project. Work in progress continues.',
                ja: '執筆、画像、編集には大きな画面が必要です。同じアカウントでサインインすると、このプロジェクトがあります。始めた作業はそのまま続きます。',
                ko: '글쓰기, 그림, 편집에는 큰 화면이 필요합니다. 같은 계정으로 로그인하면 이 프로젝트가 있습니다. 시작한 작업은 계속됩니다.',
                es: 'Escribir, dibujar y montar piden una pantalla más grande. Inicia sesión allí con la misma cuenta y el proyecto te espera; lo empezado sigue en marcha.',
              })}
            </p>
            <button type="button" onClick={() => void navigator.clipboard.writeText(location.href).then(() => setCopied(true))}>
              <Copy size={16} aria-hidden />
              {copied
                ? by({ zh: '已复制', en: 'Copied', ja: 'コピーしました', ko: '복사됨', es: 'Copiado' })
                : by({ zh: '复制链接', en: 'Copy link', ja: 'リンクをコピー', ko: '링크 복사', es: 'Copiar enlace' })}
            </button>
          </div>
        </section>
      </main>
    </div>,
    document.body,
  );
}
