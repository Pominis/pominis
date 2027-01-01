/**
 * The home of the Studio is OpenFilm's own first page (components/chat-home) with a third way before its two: an interactive series, a video, a canvas. The first has our
 * box in the place of theirs (FirstPage.tsx), the others are as OpenFilm has them; what is begun there is an ordinary video (video.ts). Which way one was at stays for as
 * long as the page does.
 */
import * as React from 'react';
import { MODES, createHomeMode, useHomeMode, type Mode } from '../../packages/openfilm/studio/ui/src/components/chat-home/home-mode.ts';
import { by } from './tongue.ts';
import { videoWord, welcome } from './video.ts';

const ways = createHomeMode();
export const theWays = () => ways;
export const wayWord = (way: Mode): string =>
  way === 'story'
    ? by({ zh: '互动剧集', en: 'Interactive series', ja: 'インタラクティブ', ko: '인터랙티브', es: 'Serie interactiva' })
    : way === 'chat'
    ? videoWord()
    : by({ zh: '画布', en: 'Canvas', ja: 'キャンバス', ko: '캔버스', es: 'Lienzo' });
/** The question over the box: ours where a story begins. */
export const useQuestion = (theirs: string): string => {
  const ours = by({
    zh: '把你的故事变成互动剧集',
    en: 'Make your story interactive',
    ja: '物語をインタラクティブに',
    ko: '이야기를 인터랙티브하게',
    es: 'Haz interactiva tu historia',
  });
  return useHomeMode(ways) === 'story' ? ours : theirs;
};

/** What stands in each box, so that words go along to the other way when nothing stands there yet. */
interface Box {
  now: string;
  put(words: string): void;
}
const boxes: Partial<Record<Mode, Box>> = {};
export function useBox(way: Mode, now: string, put: (words: string) => void): void {
  React.useEffect(() => {
    boxes[way] = { now, put };
  });
}
export function goWay(way: Mode): void {
  const [from, to] = [boxes[ways.get()], boxes[way]];
  if (way === ways.get()) return;
  ways.set(way);
  if (way === 'chat') welcome();
  if (!from?.now.trim() || !to || to.now.trim()) return;
  to.put(from.now);
  from.put('');
}
/** The arrows lead from one to the next, around. */
export const besideWay = (way: Mode, key: string): Mode =>
  key === 'Home'
    ? MODES[0]
    : key === 'End'
    ? MODES[MODES.length - 1]
    : MODES[(MODES.indexOf(way) + (key === 'ArrowRight' ? 1 : MODES.length - 1)) % MODES.length];
