/** Above the time line in Cut: the scenes of the story, each a press away (made when it is opened first). Without a story, OpenFilm's own time lines. */
import * as React from 'react';
import { frameStore } from '../../packages/openfilm/studio/ui/src/shell/frame.ts';
import { by } from './tongue.ts';

interface Story {
  project: string | null;
  scenes: { id: string; name: string }[];
  cutting: string | null;
  cut(project: string, scene: string): boolean;
  clips?: boolean;
}
/** Projects whose clips have been laid open beside the time line: once, then they are where somebody has put them. */
const laid = new Set<string>();
const now = () => (window as { pominisStory?: Story }).pominisStory;
export function SceneTabs({ theirs }: { theirs: React.ReactNode }) {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  const [going, setGoing] = React.useState<string | null>(null);
  const list = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    window.addEventListener('pominis:story', draw);
    return () => window.removeEventListener('pominis:story', draw);
  }, []);
  const story = now();
  const at = story?.cutting ?? null;
  React.useEffect(() => {
    setGoing(null);
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [at]);
  const open = at && story?.clips && story.project && !laid.has(story.project) ? story.project : null;
  React.useEffect(() => {
    if (!open) return;
    const soon = setInterval(() => {
      const frame = frameStore.get();
      if (!frame?.loaded) return;
      laid.add(open);
      clearInterval(soon);
      frame.openLibrary(true);
    }, 100);
    return () => clearInterval(soon);
  }, [open]);
  if (!story?.project || !story.scenes.length) return <>{theirs}</>;
  const go = (id: string) => {
    if (id !== at && !going) {
      setGoing(id);
      if (!story.cut(story.project!, id)) setGoing(null);
      else setTimeout(() => setGoing(null), 6000);
    }
  };
  return (
    <div
      ref={list}
      className="pominis-scenes"
      role="tablist"
      aria-label={by({ zh: '场景', en: 'Scenes', ja: 'シーン', ko: '장면', es: 'Escenas' })}
    >
      {story.scenes.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === at}
          aria-busy={going === id || undefined}
          data-cut-scene={id}
          onClick={() => go(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
/** A new time line beside the scenes would be no scene of the story. */
export const ownTimelines = () => !now()?.project;
