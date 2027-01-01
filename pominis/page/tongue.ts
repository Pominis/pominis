/** Our parts of OpenFilm's window in the language it is shown in: Chinese and English stand where they are used, the others in words/. */
import { by as pick, listed as join, tongueOf } from '../../plugins/story/speak.mjs';
import type { First } from './FirstPage.tsx';
import type { Key } from './OneKey.tsx';
import type { Mine } from './MyStories.tsx';
import type { StageWords } from './Stage.tsx';
import type { Came } from './Version.tsx';
import { es } from './words/es.ts';
import { ja } from './words/ja.ts';
import { ko } from './words/ko.ts';

export interface Words {
  first: Partial<First>;
  key: Partial<Key>;
  version: Partial<Came>;
  stage: Partial<StageWords>;
  mine: Partial<Mine>;
  /** Rows of steps in the chat (steps.ts): while it is done, and afterwards. */
  steps: Record<string, readonly [doing: string, done: string]>;
}
export const MORE: Readonly<Record<string, Words>> = { ja, ko, es };
/** OpenFilm shows its language there, before anything is drawn anew. */
export const language = () => document.documentElement.lang;
export const tongue = () => tongueOf(language());
type Sentences<T> = { en: T; zh: T; ja?: T; ko?: T; es?: T };
export const by = <T>(words: Sentences<T>, tag = language()): T => pick(tag, words);
export const listed = (names: readonly string[]) => join(language(), names);
/** A table of ours: what a language has not got is said in English. */
export function told<K extends 'first' | 'key' | 'version' | 'stage' | 'mine', T extends object>(
  name: K,
  all: { zh: T; en: T },
  tag = language(),
): T {
  const now = tongueOf(tag);
  return now === 'zh' ? all.zh : now === 'en' ? all.en : { ...all.en, ...(MORE[now]?.[name] as Partial<T> | undefined) };
}
