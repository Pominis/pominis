/** The three tabs of a project: always there, in this order, not to be closed. Editors a person has added stand behind them, as theirs do. */
import * as React from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { Phone } from './Phone.tsx';
import { foldSign } from './home/Bar.tsx';
import { Mark } from './home/Mark.tsx';
import { by } from './tongue.ts';
import { videoHere } from './video.ts';
import { did } from './home/Steps.tsx';

const FIXED = [
  ['story', { zh: '故事', en: 'Story', ja: 'ストーリー', ko: '스토리', es: 'Historia' }],
  ['cut', { zh: '剪辑', en: 'Cut', ja: '編集', ko: '편집', es: 'Edición' }],
  ['play', { zh: '试玩', en: 'Play', ja: 'プレイ', ko: '플레이', es: 'Jugar' }],
] as const;
/** What the first is in an ordinary video (video.ts), which has nothing to be played. */
const BOARD = { zh: '画布', en: 'Canvas', ja: 'キャンバス', ko: '캔버스', es: 'Lienzo' };

/** Editors that come with OpenFilm and are on from the start: they stand behind the plus, and have a tab once somebody has opened them there. */
const BESIDE = ['screening', 'avatar'];

interface Story {
  project: string | null;
  empty: boolean;
  scenes?: readonly unknown[];
  place: 'story' | 'scene' | null;
}
const storyNow = () => (window as { pominisStory?: Story }).pominisStory ?? null;
/** Why Cut and Play are not there yet; undefined once there is a story. `scene`: and a scene in it, which is what has a time line. */
export const cannotCut = (scene = false): string | undefined =>
  !videoHere() && (storyNow()?.empty || (scene && storyNow()?.project && !storyNow()?.scenes?.length))
    ? by({
        zh: '故事生成后可用',
        en: 'Available once there is a story',
        ja: 'ストーリーができると使えます',
        ko: '스토리가 생기면 쓸 수 있습니다',
        es: 'Disponible cuando haya una historia',
      })
    : undefined;
/** Drawn again when the story says that one is somewhere else. */
function useStory(): Story | null {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener('pominis:story', draw);
    return () => window.removeEventListener('pominis:story', draw);
  }, []);
  const story = storyNow();
  return story?.project ? story : null;
}
/** An editor somebody has installed has its tab in every story, until it is closed there. Theirs keeps the open tabs with a conversation; here they are the project's. */
function useInstalled(project: string, names: string[]): string {
  const all = names.join('\n');
  React.useMemo(() => {
    try {
      const [tabs, seen] = ['openfilm.workbench-tabs:', 'pominis.editors:'].map((what) => what + project);
      const read = (key: string): string[] => JSON.parse(localStorage.getItem(key) ?? '[]');
      const fresh = names.filter((name) => !read(seen).includes(name));
      for (const key of fresh.length ? [tabs, seen] : []) localStorage.setItem(key, JSON.stringify([...new Set([...read(key), ...fresh])]));
    } catch {
      /* nothing is kept: the plus opens it */
    }
  }, [project, all]); // eslint-disable-line react-hooks/exhaustive-deps
  return all;
}
interface Props {
  projectId: string;
  now: string | null;
  plugins: readonly { workbench?: string }[];
  newTab: 'active' | 'inactive' | null;
  disabled?: boolean;
  onPick(name: string): void;
  onOpenNewTab(): void;
}
/** In place of theirs, with theirs behind the three for the editors somebody has added. */
export const tabsWith = <P extends Props>(Others: React.ComponentType<P>) =>
  function StudioTabs(props: P) {
    return <Tabs Others={Others} {...props} />;
  };
function Tabs<P extends Props>({ Others, ...props }: P & { Others: React.ComponentType<any> }) {
  const { now, plugins, newTab, disabled, onPick, onOpenNewTab } = props;
  const list = React.useRef<HTMLDivElement>(null);
  const video = videoHere();
  const tabs = FIXED.filter(([id]) => !(video && id === 'play') && plugins.some((one) => one.workbench === id));
  const others = plugins.filter((one) => one.workbench !== 'canvas' && !FIXED.some(([id]) => id === one.workbench)); // their canvas is Story
  const installed = useInstalled(
    props.projectId,
    others.flatMap(({ workbench }) => (workbench && !BESIDE.includes(workbench) ? [workbench] : [])),
  );
  useStory();
  const early = video ? undefined : cannotCut();
  const at = newTab === 'active' ? null : now === 'canvas' ? 'story' : now;
  const pick = (id: string) => onPick(id);
  React.useEffect(() => {
    if (at === 'play' && !early) did('see');
  }, [at, early]);
  const others_ = by({ zh: '其他编辑器', en: 'Other editors', ja: 'ほかのエディター', ko: '다른 편집기', es: 'Otros editores' });
  const key = (event: React.KeyboardEvent, index: number) => {
    const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined || !tabs[to]) return;
    event.preventDefault();
    pick(tabs[to][0]);
    (list.current?.children[to] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="pominis-tabs" data-workbench-tabs="">
      <Phone project={props.projectId} name="" play={() => at === 'play' || pick(video ? 'cut' : 'play')} />
      <div ref={list} role="tablist" aria-label={by({ zh: '页面', en: 'Pages', ja: 'ページ', ko: '페이지', es: 'Páginas' })}>
        {tabs.map(([id, name], index) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-workbench-tab={id}
            aria-selected={at === id}
            tabIndex={at === id || (at === null && index === 0) ? 0 : -1}
            disabled={disabled || (Boolean(early) && (id === 'cut' || id === 'play'))}
            title={id === 'cut' || id === 'play' ? early : undefined}
            onClick={() => {
              if (at !== id) pick(id);
              else window.dispatchEvent(new Event('pominis:board'));
            }}
            onKeyDown={(event) => key(event, index)}
          >
            {by(video && id === 'story' ? BOARD : name)}
          </button>
        ))}
      </div>
      {others.length > 0 && <Others key={installed} {...props} conversation={null} initialWorkbench={null} plugins={others} />}
      {others.length > 0 && (
        <button type="button" className="pominis-plus" disabled={disabled} aria-label={others_} title={others_} onClick={onOpenNewTab}>
          <Plus size={15} aria-hidden />
        </button>
      )}
    </div>
  );
}

/** At the top left, where the bar is folded: the story's name; a press shows the other stories and conversations. Where the bar stands open, what folds it (home/Bar.tsx). */
export function Name({ project, name, open }: { project?: string; name: string; open: boolean }) {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener('pominis:title', draw);
    return () => window.removeEventListener('pominis:title', draw);
  }, []);
  const said = project ? (window as { pominisTitles?: Record<string, string> }).pominisTitles?.[project] : '';
  if (open || !project) return foldSign;
  return (
    <span className="pominis-name">
      <Mark size={17} />
      <b>{said || name || 'Pominis Studio'}</b>
      <ChevronDown size={13} className="pominis-down" aria-hidden />
    </span>
  );
}
