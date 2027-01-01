/** Our pages in the language OpenFilm is shown in: Chinese and English stand beside what says them, the others in words/, the board's catalogue in ../studio/i18n. */
import { by as pick, listed as join, marked as mark, tongueOf } from "../speak.mjs";
import type { Around } from "./i18n.ts";
import { activeLocale } from "./i18n.ts";
import type { Making, Sound } from "./makingWords.ts";
import type { Share } from "./share.tsx";
import type { PublishWords } from "./publish.tsx";
import type { Cutting } from "./cutting.tsx";
import type { CutListWords } from "./cutlist.tsx";
import type { Auto } from "./auto.tsx";
import type { Settings } from "./settings.tsx";
import type { Models } from "./models.tsx";
import type { WhatIf } from "./whatif.tsx";
import type { TongueWords } from "./tongues.tsx";
import type { VersionWords } from "./version.tsx";
import { es } from "./words/es.ts";
import { ja } from "./words/ja.ts";
import { ko } from "./words/ko.ts";

export interface Words {
  around: Partial<Around>;
  making: Partial<Making>;
  sound: Partial<Sound>;
  share: Partial<Share>;
  publish: Partial<PublishWords>;
  cutting: Partial<Cutting>;
  cutlist: Partial<CutListWords>;
  auto: Partial<Auto>;
  settings: Partial<Settings>;
  models: Partial<Models>;
  whatif: Partial<WhatIf>;
  tongues: Partial<TongueWords>;
  version: Partial<VersionWords>;
}
export const MORE: Readonly<Record<string, Words>> = { ja, ko, es };
const whole = new Map<string, object>();
/** A table of ours, the same object for the same language; what a language has not got is said in English. */
export function told<T extends object>(name: keyof Words, zh: T, en: T): T {
  const now = tongueOf(activeLocale());
  if (now === "zh") return zh;
  if (now === "en") return en;
  const key = `${now} ${name}`;
  if (!whole.has(key)) whole.set(key, { ...en, ...MORE[now]?.[name] });
  return whole.get(key) as T;
}
type Sentences<T> = { en: T; zh: T; ja?: T; ko?: T; es?: T };
export const by = <T>(words: Sentences<T>): T => pick(activeLocale(), words);
export const listed = (names: readonly string[]) => join(activeLocale(), names);
export const marked = (name: string) => mark(activeLocale(), name);
