/**
 * OpenFilm's library beside the board of a story: a file of the story is called by its place in it ("S6 · picture 3", the words under it) and they lie scene by scene, a press
 * on one leads there (a sound is played), a search finds it by the scene and its words, and what no scene uses can be shown alone. On the disk each keeps its
 * name, so "rename" is left out for them. Everything else is theirs; in Cut all of it is.
 */
import React from 'react';
import { frameStore } from '../../packages/openfilm/studio/ui/src/shell/frame.ts';
import type { Listed } from './board.ts';
import { by } from './tongue.ts';

const board = () => (window as { pominisBoard?: { listed?: Listed | null } }).pominisBoard?.listed ?? null;
let alone = false;
const told = new Set<() => void>();
const show = (on: boolean) => {
  alone = on;
  for (const tell of told) tell();
};
// the board shows a few of them, and here are all (StoryPage.tsx)
window.addEventListener('pominis:unused', (event) => {
  show(true);
  frameStore.get()?.showFile((event as CustomEvent<string>).detail, true);
});
const subscribe = (tell: () => void) => {
  told.add(tell);
  window.addEventListener('pominis:tools', tell);
  return () => {
    told.delete(tell);
    window.removeEventListener('pominis:tools', tell);
  };
};
type File = {
  path: string;
  kind?: string;
  name?: string;
  addedMs?: number;
  /** Its name here is not the one on the disk. */ called?: boolean;
};
/**
 * In a story of one's own clips they are what one reaches for: all of them lie there at once, without the folder the Studio keeps its own files in, unless
 * somebody has made folders.
 */
const ofClips = () => (window as { pominisStory?: { ofClips?: boolean } }).pominisStory?.ofClips === true;
const STUDIO = /(?:^|\/)assets\/story\//;
const KEPT = /^(?:videos?|story)(?:\/|$)/;
/** What every browser plays, made of a clip some do not (plugins/story/clips.mjs): one thing with it, under its name. */
const PLAIN = /(?:^|\/)assets\/video\/([^/]+)-plain\.mp4$/;
const stem = (path: string) =>
  path
    .split('/')
    .at(-1)!
    .replace(/\.\w+$/, '');
function onceEach<T extends { path: string; name?: string }>(files: T[]): T[] {
  const made = new Map(files.flatMap((one) => (PLAIN.test(one.path) ? [[PLAIN.exec(one.path)![1], one] as const] : [])));
  if (!made.size) return files;
  const from = new Map(files.flatMap((one) => (!PLAIN.test(one.path) && made.has(stem(one.path)) ? [[stem(one.path), one] as const] : [])));
  return files.flatMap((one) => {
    const of = PLAIN.exec(one.path)?.[1];
    if (of) return [{ ...one, name: from.get(of)?.name ?? `${of}.mp4`, called: true }];
    return from.get(stem(one.path)) === one ? [] : [one];
  });
}
/** Projects whose pictures have been opened: the first time one stands among them at once, not before the folders the Studio keeps them in. */
const begun = new Set<string>();
interface Pool {
  projectId: string;
  scope?: string;
  listing: { files: File[]; pages: File[]; dirs: string[] } | null;
  wordsOf?(file: File): string | undefined;
  onSelectFile(file: File | null): void;
  browser?: object;
}
export function inStory<P extends object>(Theirs: React.ComponentType<P>) {
  return function StoryPool(given: P) {
    const props = given as P & Pool;
    const story = React.useSyncExternalStore(subscribe, board);
    const only = React.useSyncExternalStore(subscribe, () => alone);
    const [folder, begin] = React.useState<{ path: string; seq: number }>();
    const has = (name: string) => props.scope === 'project' && Boolean(props.listing?.dirs.includes(name));
    const there = story?.project === props.projectId && has('image') ? 'image' : null;
    React.useEffect(() => {
      if (!there || begun.has(props.projectId)) return;
      begun.add(props.projectId);
      begin({ path: there, seq: 1 });
    }, [there, props.projectId]);
    const files = React.useMemo(
      () =>
        props.listing?.files.map((file) => {
          const one = story?.called(file.path);
          return one ? { ...file, name: one.name, called: true, addedMs: one.order } : file; // in the order of the story
        }) ?? [],
      [props.listing, story],
    );
    const { listing } = props;
    const plain = listing && props.scope === 'project' && ofClips() && listing.dirs.every((dir) => KEPT.test(dir));
    const seen = <T extends { path: string }>(all: T[]) => (plain ? onceEach(all.filter(({ path }) => !STUDIO.test(path))) : all);
    if (story?.project !== props.projectId || !listing || props.scope !== 'project')
      return <Theirs {...given} {...(plain ? { listing: { ...listing, files: seen(listing.files) }, browser: { flat: true } } : {})} />;
    const none = by({ zh: '未使用', en: 'Not used yet', ja: '未使用', ko: '아직 쓰지 않음', es: 'Aún sin usar' }); // as the board calls them
    const free = seen(files).filter((file) => story.said(file.path) === null);
    const ours = {
      wordsOf: (file: File) =>
        [props.wordsOf?.(file), story.said(file.path) ?? none, story.words(file.path), file.path].filter(Boolean).join(' '),
      onSelectFile: (file: File | null) => {
        props.onSelectFile(file);
        if (file) story.go(file.path, file.kind === 'audio');
      },
      browser: {
        badge: (file: File) => (story.said(file.path) === null ? none : story.called(file.path)?.under || story.said(file.path)),
        flat: plain || (only && free.length > 0),
        folder,
        tileMin: 92,
      }, // as their library's own page has it: a line under the name
      listing: only && free.length ? { ...listing, files: free, pages: [] } : { ...listing, files: seen(files) },
    };
    return (
      <div className="pominis-pool flex h-full min-h-0 flex-col" data-wide={story.wide || undefined}>
        {free.length > 0 && (
          <div className="flex shrink-0 px-2.5 pt-2.5">
            <button
              type="button"
              data-testid="library-unused"
              aria-pressed={only}
              onClick={() => show(!only)}
              className={`h-6 shrink-0 rounded-full px-2.5 text-[12px] transition ${
                only
                  ? 'bg-[var(--bg-pressed)] text-[var(--text)]'
                  : 'bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {none} {free.length}
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <Theirs {...given} {...ours} />
        </div>
      </div>
    );
  };
}
