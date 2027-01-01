/**
 * What somebody picks in OpenFilm's library for something new, files, a skill, a sentence about it, OpenFilm hands to its own first page. Here that is ours
 * (../FirstPage.tsx): the words come into the box, to be finished and sent, and the files stand in them as marks, as when they are picked with "@" (things.ts).
 */
import { takeHanded } from '../../../packages/openfilm/studio/ui/src/lib/chat-hand.ts';
import { SCENES } from '../../../packages/openfilm/studio/ui/src/lib/scene-cards.ts';
import { sayScene } from '../../../packages/openfilm/studio/ui/src/lib/scene-say.ts';
import { linkIn, pickedFirst } from '../../../packages/openfilm/studio/ui/src/lib/scenes.ts';
import { currentLanguage, lookup } from '../../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { by } from '../tongue.ts';
import type { Thing } from './things.ts';

export interface Handed {
  words: string;
  things: Thing[];
}
const SAVED = /^saved\//; // where a file lies in the library (rules.mjs has its place there told as its key)
/** Taken once; null: nothing was picked. */
export function handed(): Handed | null {
  const given = takeHanded();
  if (!given) return null;
  const { files, uses } = given;
  const language = currentLanguage();
  const skill = SCENES.find(({ id }) => uses?.id === `scene:${id}`);
  const link = linkIn(given.words);
  const words = skill
    ? sayScene(
        skill,
        {
          ...(link ? { video: link } : { note: given.words }),
          files: [by({ zh: '我的素材', en: 'my files', ja: '私の素材', ko: '내 소재', es: 'mis archivos' })], // they stand behind the sentence, or are still to come
          picked: { ...pickedFirst(skill, language), ...(skill.look && uses?.look ? { [skill.look]: uses.look } : {}) },
        },
        language,
        lookup,
      ).text
    : given.words;
  const things = files.flatMap(({ key, name, kind }): Thing[] =>
    kind === 'file' || !SAVED.test(key)
      ? []
      : [
          {
            ...{ id: key, name: name.replace(/\.[^.]+$/, ''), use: kind, from: 'saved', path: key },
            ...(kind === 'image' ? { picture: `/api/saved/media?what=frame&path=${encodeURIComponent(key)}&ms=0&w=320&v=1` } : {}),
          },
        ],
  );
  /* a text is no mark: it is called by its name */
  const others = files.filter(({ key }) => !things.some(({ id }) => id === key)).map(({ name }) => `“${name}”`);
  return { words: [words.trim(), ...others].filter(Boolean).join(' '), things };
}
