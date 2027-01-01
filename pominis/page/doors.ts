/**
 * One way to each thing. The three tabs are always there and mean the same from everywhere: Story and Play are the project's own, so from a
 * scene's timeline (a page of its own to OpenFilm) they lead home first; Cut shows the scene one is at and never an empty film. What is
 * shown is still their shell's to do (shell/workbenches.tsx `showWorkbench`); this only says where it has to happen first.
 *
 * The story page beside it (plugins/story) says a tab by an event, `pominis:tab`, and takes Cut through `window.pominisStory.cut`.
 */
import * as React from 'react';
import { Clapperboard, ListPlus } from 'lucide-react';
import type { ContextMenuEntry } from '../../packages/openfilm/studio/ui/src/components/ContextMenu.tsx';
import { studioHost } from '../../packages/openfilm/studio/ui/src/lib/host.ts';
import { settleWorkbenches } from '../../packages/openfilm/studio/ui/src/studio/hub.ts';
import { showProjectHere } from '../../packages/openfilm/studio/ui/src/lib/navigate.ts';
import { openOn, startOn } from '../../packages/openfilm/studio/ui/src/lib/workbench-start.ts';
import { by } from './tongue.ts';

type Show = (name: string) => void;
interface Story {
  cut?(project: string): boolean;
  put?(project: string, paths: readonly string[]): boolean;
}
const story = () => (window as { pominisStory?: Story }).pominisStory;
/** What a page is to show as soon as it is in front. */
let waiting: { page: string; name: string } | null = null;

/** OpenFilm's other editor of a film, Screening: the project's own film is empty here, so it shows the scene Cut would open (`ledAway`). */
const OF_A_FILM = ['screening'];
let instead: string | null = null;

/** Shows the workbench `name` on another page of the window (a timeline, or its project). */
export function toPage(page: string, name: string): void {
  if (name === 'cut' && instead) name = instead;
  instead = null;
  waiting = { page, name };
  sent = { ...sent, page: name === 'cut' ? page : null };
  // a page that is not in the window yet reads what its conversation showed last, and whose timeline it is, before anything else
  const chat = studioHost?.conversations?.get();
  if (chat) {
    openOn(chat.projectId, name, chat.current);
    if (page !== chat.projectId)
      try {
        localStorage.setItem(`openfilm.page-of:${page}`, chat.projectId);
      } catch {
        /* it learns it as it is read */
      }
  }
  void showProjectHere(page);
}
(window as { pominisToPage?: typeof toPage }).pominisToPage = toPage;

/** Asked for the workbench `name` on `page`, a page of `project`: true when it is shown somewhere else than there. */
export function ledAway(name: string, page: string, project: string): boolean {
  if (page !== project) {
    if (name !== 'story' && name !== 'play' && name !== 'canvas') return false;
    toPage(project, name === 'canvas' ? 'story' : name);
    return true;
  }
  if (name === 'canvas') {
    setTimeout(() => window.dispatchEvent(new CustomEvent('pominis:tab', { detail: 'story' })), 0);
    return true;
  } // their canvas is Story (board.ts)
  if (name !== 'cut' && !OF_A_FILM.includes(name)) return false;
  instead = name === 'cut' ? null : name;
  const led = Boolean(story()?.cut?.(project));
  if (!led) instead = null;
  return led;
}

/**
 * What is sent to Cut from the board (their "Send to the edit" at a cut, "Add to the timeline" at a clip) goes to the end of the scene Cut opens: the film beside the scenes
 * is empty, and nobody is led there. False: there is no scene, and it goes where it goes in OpenFilm. It waits here for that very page (`sentTo`): asked
 * of Cut by its name, as they do, the empty film took it that was still in front.
 */
let sent: { page: string | null; paths: readonly string[]; title?: unknown } = { page: null, paths: [] };
/** `title`: words that go over its beginning (their digital presenter's). */
export function toScene(project: string, paths: readonly string[], title?: unknown): boolean {
  if (!title && story()?.put?.(project, paths)) return true; // a scene of clips takes them as its own
  instead = null;
  if (!story()?.cut?.(project)) return false;
  sent = { page: null, paths: paths.map((path) => `../../${path}`), title }; // as the time line of a scene names them: timelines/<scene>/
  return true;
}
/** What waits for this page. */
export const sentTo = (page: string): readonly string[] => (sent.page === page ? sent.paths : []);
/** It is laid there now; what goes over its beginning. */
export function taken<T>(): T | undefined {
  const { title } = sent;
  sent = { page: null, paths: [] };
  return title as T | undefined;
}

/** What a project is to show when it is opened next, whatever was last open in it: OpenFilm keeps that by conversation, and for the first one of a new project. */
export function openNext(project: string, name: string): void {
  startOn(project, name);
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(`openfilm.workbench:${project}`)) localStorage.setItem(key, name);
  } catch {
    /* it opens as it was left */
  }
}

/**
 * "New project", wherever it stands, is a new story: OpenFilm's page of projects with the cursor in our box there (FirstPage.tsx). `what`: another
 * beginning, chosen in the menu beside it. Kept until the box takes it, which may only come with the page.
 */
export type Wanted = string | Next;
let wanted: Wanted | null = null;
export const BEGIN = 'pominis:begin';
export function begin(what: Wanted = ''): true {
  wanted = what;
  window.dispatchEvent(new Event(BEGIN));
  return true;
}
export function takeWanted(): Wanted | null {
  const now = wanted;
  wanted = null;
  return now;
}

/**
 * "Next episode" (plugins/story/episode.mjs): that box again, set to go on from the story of `project`; `say`: what somebody has said of it already. Asked for in
 * the menu of a project on the shelf, in ⌘K, in the story's settings and by a link in an answer (`pominis:next`). When it is there already, it is opened.
 */
export interface Next {
  project: string;
  title: string;
  number: number;
  say: string;
}
/** What the box is set to go on from, as long as this tab is open: a page that is loaded anew has it still. */
const NEXT = 'pominis.after';
export const keptNext = (): Next | null => JSON.parse(sessionStorage.getItem(NEXT) ?? 'null');
export const keepNext = (next: Next | null) =>
  next ? sessionStorage.setItem(NEXT, JSON.stringify(next)) : sessionStorage.removeItem(NEXT);
export const goOn = (project: string, say = '') => window.dispatchEvent(new CustomEvent('pominis:next', { detail: { project, say } }));
export function useNext(toShelf: () => void, open: (project: string) => void): void {
  const now = React.useRef({ toShelf, open });
  now.current = { toShelf, open };
  React.useEffect(() => {
    const next = async (event: Event) => {
      const { project, say, film } = (event as CustomEvent<{ project: string; say: string; film?: boolean }>).detail;
      if (film) {
        sessionStorage.setItem('pominis.film', project); // the line at its foot opens what there is to film (plugins/story/src/only.tsx)
        openNext(project, 'story');
        return now.current.open(project);
      }
      const said = await fetch(`/api/plugins/story/projects/${encodeURIComponent(project)}/story/next`)
        .then((res) => res.json())
        .catch(() => null);
      if (said?.there) return now.current.open(said.there.id);
      const wish: Next = { project, say, title: said?.after ?? '', number: said?.number ?? 0 };
      /* out of a project one goes there by the address, as to the home itself (home/Bar.tsx): over it the address stayed, and whoever loaded the page anew was in the old episode */
      if (wish.number && 'openfilmWeb' in window && location.pathname.startsWith('/projects/')) {
        keepNext(wish);
        await Promise.race([settleWorkbenches().catch(() => {}), new Promise((go) => setTimeout(go, 6000))]);
        return location.assign('/');
      }
      now.current.toShelf();
      begin(wish); // without a number the box says what lacks
    };
    window.addEventListener('pominis:next', next);
    return () => window.removeEventListener('pominis:next', next);
  }, []);
}
/** The same in the menu their shelf has for a project, behind "Duplicate", and "Convert to video", which leads to the line at the story's foot. */
export const withNext =
  <T, A>(project: { id: string; story?: boolean }, items: (t: T, actions: A) => ContextMenuEntry[]) =>
  (t: T, actions: A): ContextMenuEntry[] =>
    items(t, actions).flatMap((one) =>
      one.id !== 'duplicate' || !project.story
        ? [one]
        : [
            one,
            {
              id: 'next',
              icon: React.createElement(ListPlus, { size: 15 }),
              label: by({ zh: '下一集', en: 'Next episode', ja: '次のエピソード', ko: '다음 에피소드', es: 'Siguiente episodio' }),
              onSelect: () => void goOn(project.id),
            },
            {
              id: 'film',
              icon: React.createElement(Clapperboard, { size: 15 }),
              label: by({ zh: '转为视频', en: 'Convert to video', ja: '動画にする', ko: '영상으로 만들기', es: 'Convertir en vídeo' }),
              onSelect: () => window.dispatchEvent(new CustomEvent('pominis:next', { detail: { project: project.id, film: true } })),
            },
          ],
    );

export function useDoors(page: string, front: boolean, show: Show): void {
  const now = React.useRef(show);
  now.current = show;
  React.useEffect(() => {
    if (!front) return undefined;
    if (waiting?.page === page) {
      const { name } = waiting;
      waiting = null;
      now.current(name);
    }
    const tab = (event: Event) => now.current(String((event as CustomEvent<string>).detail));
    window.addEventListener('pominis:tab', tab);
    return () => window.removeEventListener('pominis:tab', tab);
  }, [page, front]);
}
