/**
 * A story of the community as its page here knows it, beside what OpenFilm's page of a film knows (its picture, name, maker, likes): how many
 * endings it has and which of them somebody has reached, whether others may change it. Read once by everything on the page (../community/routes.mjs).
 */
import * as React from 'react';
import { useLanguage } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { tongueOf } from '../../plugins/story/speak.mjs';
import { openNext } from './doors.ts';

export interface Work {
  id: string;
  endings: number;
  reached: { n: number; title: string }[];
  minutes: [number, number] | null;
  wide: boolean;
  open: boolean;
  mine: boolean;
  /** Its own page on the website. */ page: string;
  signedIn: boolean;
  counts: { comments?: number };
}
/** OpenFilm knows a film as `<owner>.<name>`; the name is the number of the story. */
export const idOf = (film: { id: string }) => film.id.slice(film.id.indexOf('.') + 1);
export const langOf = tongueOf;
export const at = (id: string, what = '', language = 'en') => `/api/pominis/work/${encodeURIComponent(id)}${what}?lang=${langOf(language)}`;

/** What the list of the community says of a story beside what it says of a film: words like `endings-3` and `minutes-1-2` (the backend's shelf.ts). */
export function factsIn(film: { contents?: { parts?: readonly string[] | undefined } | undefined }) {
  const said = (what: string) =>
    film.contents?.parts
      ?.find((one) => one.startsWith(`${what}-`))
      ?.split('-')
      .slice(1)
      .map(Number) ?? [];
  const [least, most = least] = said('minutes');
  return { endings: said('endings')[0] ?? 0, minutes: least && most ? ([least, most] as const) : null };
}
/** Its few silent seconds, which its card plays under the hand as the website's does; null: it has none, and stays a picture. */
export const clipOf = (film: { id: string; contents?: { parts?: readonly string[] | undefined } | undefined }) =>
  film.contents?.parts?.includes('clip') ? `/api/pominis/clip/${encodeURIComponent(idOf(film))}` : null;
/** Under the website's own name stand the old stories whose maker has none: that is nobody one can go to or follow. */
export const nobody = (owner: string | null | undefined) => owner?.toLowerCase() === 'pominis';
/** Eight calm colours: whoever has no picture has one of them, the same here and on the website (its Card.tsx, `faceColour`), made of the name one reads. */
const COLOURS = ['#4e7a94', '#6c6aa8', '#8a6a9c', '#a3627a', '#a86f55', '#8c7a3f', '#5e8555', '#3f8579'];
export const faceColour = (name: string) =>
  COLOURS[[...name].reduce((sum, sign) => (sum * 31 + sign.codePointAt(0)!) % 4093, 7) % COLOURS.length]!;

/** The picture without the title in it, for where the title stands beside it in words, as the website's first page has it. */
export const bareOf = (film: { id: string }) => at(idOf(film), '/picture');

const kept = new Map<string, Work>();
const heard = new Set<() => void>();
const tell = () => heard.forEach((one) => one());
export async function readWork(id: string, language: string): Promise<void> {
  const said = await fetch(at(id, '', language)).then(
    (res) => (res.ok ? (res.json() as Promise<Work>) : null),
    () => null,
  );
  if (!said) return;
  kept.set(id, said);
  tell();
}
export function useWork(id: string): Work | null {
  const language = useLanguage();
  const work = React.useSyncExternalStore(
    (changed) => {
      heard.add(changed);
      return () => heard.delete(changed);
    },
    () => kept.get(id) ?? null,
  );
  React.useEffect(() => void readWork(id, language), [id, language]);
  return work;
}

/** In OpenFilm's words a film that has nothing but its video cannot be made one's own: so is a story whose maker keeps it to themselves. */
const shown = new WeakMap<object, object>();
export function asShown<T extends object | null>(film: T): T {
  if (!film || !(film as { contents?: { parts?: string[] } }).contents?.parts?.includes('closed')) return film;
  if (!shown.has(film)) shown.set(film, { ...film, videoOnly: true });
  return shown.get(film) as T;
}

/** To be opened where one writes one's own ending: at an ending of the story, played on one's own copy of it (plugins/story/src/whatif.tsx). */
let ending = false;
export const wantEnding = (on: boolean) => {
  ending = on;
};
/** Somebody's story has become a project here: it opens at the story, or, for an ending of one's own, to be played. */
export function landed(project: string): void {
  if (ending) sessionStorage.setItem('pominis.ending', project); // what to do there is said as it opens (plugins/story/src/play.tsx)
  openNext(project, ending ? 'play' : 'story');
  ending = false;
}
