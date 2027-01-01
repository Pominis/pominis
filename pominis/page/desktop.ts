/** What of OpenFilm needs somebody's own computer (../web/shut.mjs says all of it, and why): online it stands where it always stands, and says so in place of its button (DesktopMark.tsx). */
import { online } from './online.ts';
import { by } from './tongue.ts';

interface Said {
  desktop?: string[];
}
const said = (): Said => (typeof window === 'undefined' ? {} : (window as { openfilmWeb?: Said }).openfilmWeb ?? {});
/** `id`: a plugin's or a skill's, whose it is and its name (`openfilm/blender`). */
export const onDesktop = (id: string) => online() && (said().desktop ?? []).includes(id.toLowerCase());
export const inDesktop = () =>
  by({
    zh: '桌面版可用',
    en: 'In the desktop app',
    ja: 'デスクトップ版で使えます',
    ko: '데스크톱 버전에서 사용',
    es: 'En la app de escritorio',
  });
/** The same in a word, where there is room for one; the sentence is its title. */
export const desktopWord = () => by({ zh: '桌面版', en: 'Desktop', ja: 'アプリ版', ko: '데스크톱', es: 'Escritorio' });

/** What a menu of theirs offers and only one's own computer can do: greyed, with the reason beside it, as OpenFilm greys what cannot be pressed (ContextMenu.tsx `hint`). */
const HOME = /^(reveal|reveal-original|show-in-files|open-folder|locate|revealFinder|revealFolder|revealFile|copyAbsolutePath)$/;
export const asHere = <T extends { id: string; submenu?: readonly object[] }>(one: T): T =>
  !online() || !('label' in one)
    ? one
    : HOME.test(one.id)
    ? { ...one, disabled: true, hint: inDesktop() }
    : one.submenu
    ? { ...one, submenu: (one.submenu as readonly T[]).map(asHere) }
    : one;
/** The same for one of theirs that has no name of its own (`folder` is a new folder elsewhere). */
export const atHome = <T extends object>(one: T): T => (online() ? { ...one, disabled: true, hint: inDesktop() } : one);
/** What the page of services is called online, where it has models alone (ours.ts). */
export const modelsWord = () => by({ zh: '模型', en: 'Models', ja: 'モデル', ko: '모델', es: 'Modelos' });
