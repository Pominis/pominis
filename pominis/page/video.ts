/**
 * An ordinary video, beside the stories: begun on the page "Video", which is OpenFilm's own first page ("Create") as it is. Its assistant is told that no story is
 * wanted, it opens on Cut, and OpenFilm's two ways of working, Chat (the film and the conversation alone) and Studio, are there for it. A story has the Studio
 * alone: Chat shows a film, and an outline that waits for a yes would stand nowhere. Which projects are videos stands in each (plugins/story/mode.mjs), and in this browser as well: here it is known before anything is read.
 */
import * as React from 'react';
import { lastWorkbench, startOn } from '../../packages/openfilm/studio/ui/src/lib/workbench-start.ts';
import { firstTime } from '../../packages/openfilm/studio/ui/src/lib/first-time.ts';
import { by } from './tongue.ts';

const KEY = (project: string) => `pominis.video:${project}`;
const here = () => /^\/projects\/([\w-]+)/.exec(globalThis.location?.pathname ?? '')?.[1];
/** The project of this page's address is one. */
export function videoHere(): boolean {
  const project = here();
  try {
    return Boolean(project && localStorage.getItem(KEY(project)));
  } catch {
    return false;
  }
}
const heard = (draw: () => void) => {
  window.addEventListener('pominis:story', draw);
  return () => window.removeEventListener('pominis:story', draw);
};
/** Chat and Studio are both there: not on a telephone, which has a page of its own for every project (Phone.tsx). */
const NARROW = '(max-width: 760px)';
export const twoWays = (): boolean => videoHere() && !matchMedia(NARROW).matches;
export const useTwoWays = (): boolean =>
  React.useSyncExternalStore((draw) => {
    const media = matchMedia(NARROW);
    media.addEventListener('change', draw);
    const quiet = heard(draw);
    return () => {
      media.removeEventListener('change', draw);
      quiet();
    };
  }, twoWays);
/** Drawn again when it is known to be one, or is one no longer. */
export const useVideo = (): boolean => React.useSyncExternalStore(heard, videoHere);
export const videoWord = () => by({ zh: '视频', en: 'Video', ja: '動画', ko: '동영상', es: 'Vídeo' });
/** The project is a video from now on, and opens on `workbench`; until there is a story in it after all (plugins/story/src/bench.tsx). Done once the project itself says so: with that its assistant is told (guidance.mjs). */
export function videoOn(project: string, workbench: string, template?: string): Promise<unknown> {
  startOn(project, workbench, template);
  try {
    localStorage.setItem(KEY(project), '1');
  } catch {
    /* it opens in the Studio */
  }
  return fetch(`/api/plugins/story/projects/${encodeURIComponent(project)}/story/video`, { method: 'POST', keepalive: true }).catch(
    () => undefined,
  );
}
/** On what a conversation of it opens that has shown nothing yet: on what the video was begun with or left on, Cut or its canvas. `theirs`: the editor somebody has chosen for that, or the first of them, which is the board of a story. */
export function startHere(theirs: string | null): string | null {
  if (!videoHere() || theirs !== 'story') return theirs;
  const last = lastWorkbench(here()!) ?? 'cut';
  return last === 'canvas' ? 'story' : last; // their canvas stands there (board.ts)
}
/** Of the editors those that are about what lies here: a video has not the two for a story, and in a story their canvas is the story's own board. */
export const forIt = ({ workbench }: { workbench?: string }): boolean =>
  videoHere() ? workbench !== 'story' && workbench !== 'play' : workbench !== 'canvas';
/** What two presses do on an empty board: theirs add a node, and in a story they lay down its first scene. */
export const emptyWord = (theirs: string) =>
  videoHere()
    ? theirs
    : by({
        zh: '放下第一场',
        en: 'to lay down the first scene',
        ja: '最初のシーンを置く',
        ko: '첫 장면 놓기',
        es: 'para colocar la primera escena',
      });
const FIRST = 'openfilm.first-time';
/* left in the middle of it, by a reload: it is over, and does not lie on whatever is opened next */
try {
  const was = JSON.parse(localStorage.getItem(FIRST) ?? 'null');
  if (was?.step) localStorage.setItem(FIRST, JSON.stringify({ ...was, step: null }));
} catch {
  /* nothing is kept */
}
/** The first time somebody comes to that page OpenFilm shows in ten seconds how it is done; its short list of first steps stands in the bar there until they are done or put away. */
export function welcome(): void {
  if (matchMedia(NARROW).matches) return; // drawn for a computer: on a telephone it is cut off
  try {
    if (localStorage.getItem('pominis.video')) return;
    localStorage.setItem('pominis.video', 'seen');
  } catch {
    return;
  }
  firstTime.go('welcome');
}
