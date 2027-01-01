/**
 * What the player says itself. Each language is one file (words/en.json, words/zh.json), which anybody can translate; the file is the whole of it.
 * English and Chinese are in the player; others come with the story (`pominisEpisode.words`: the packer and the kit's page put them there). A
 * word a translation does not have is said in English, that word alone.
 */
import { DEFAULT_PLAYER_LABELS, type PlayerLabelKey, type PlayerLabels } from "../studio/features/story/player/labels.ts";
import { nearest } from "../studio/features/story/player/languages.ts";
import en from "./words/en.json";
import zh from "./words/zh.json";

export type Key = Exclude<keyof typeof en, "_">;
/** One text, or one for each form a number asks for in this language: one, few, many, other. */
type Word = string | Record<string, string>;
/** A translation as somebody has written it: whatever is in it. */
export type Translation = Record<string, unknown>;

const OWN: Record<string, Translation> = { en, zh };

/** Fills {name} placeholders; unknown ones stay as written. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
}

export interface Words {
  /** The language they are in. */
  language: string;
  (key: Key, values?: Record<string, string | number>): string;
  /** Names in quotation marks, as a list: “A”, “B” and “C”. */
  list(names: readonly string[]): string;
  /** The same words as the player's labels. */
  labels: Partial<PlayerLabels>;
}

const isWord = (value: unknown): value is Word =>
  typeof value === "string"
    ? value.trim() !== ""
    : typeof value === "object" && value !== null && typeof (value as Record<string, unknown>).other === "string";

/** The words for somebody who reads `wanted`, the best first. `more`: translations that came with the story, by language. */
export function wordsFor(wanted: readonly string[], more: Record<string, Translation> = {}): Words {
  const all = { ...more, ...OWN };
  const language = nearest(wanted, Object.keys(all)) ?? "en";
  const mine = all[language];
  const say = (key: Key, values: Record<string, string | number> = {}): string => {
    const [word, tag]: [Word, string] = isWord(mine[key]) ? [mine[key], language] : [en[key], "en"];
    if (typeof word === "string") return fill(word, values);
    return fill(word[new Intl.PluralRules(tag).select(Number(values.n ?? values.total))] ?? word.other, values);
  };
  const names = Object.keys(DEFAULT_PLAYER_LABELS).filter((key) => Object.hasOwn(en, key)) as (PlayerLabelKey & Key)[];
  return Object.assign(say, {
    language,
    list: (items: readonly string[]) =>
      new Intl.ListFormat(language, { type: "conjunction" }).format(items.map((text) => say("quote", { text }))),
    labels: {
      ...Object.fromEntries(names.map((key) => [key, typeof mine[key] === "string" && mine[key] ? mine[key] : en[key]])),
      replay: say("watchAgain"),
    },
  });
}
