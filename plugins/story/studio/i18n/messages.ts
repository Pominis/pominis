/* From OpenDirector (https://github.com/ThinkFlowLab/OpenDirector), Copyright (c) 2026 ThinkFlowLab and the OpenDirector contributors, Apache-2.0; changed for Pominis Studio. */
/** Pure message lookup used by React and non-React modules. */
import { enUS } from "./messages/en-US/index.ts";
import { es } from "./messages/es.ts";
import { ja } from "./messages/ja.ts";
import { ko } from "./messages/ko.ts";
import { zhCN } from "./messages/zh-CN/index.ts";
import { tongueOf } from "../../speak.mjs";
import type { Locale, MessageEntry, MessageKey, MessageParams } from "./types.ts";

export const catalogs: Record<Locale, Record<string, MessageEntry>> = {
  "zh-CN": zhCN,
  "en-US": enUS,
  ja,
  ko,
  es,
};
/** The catalogue for a language tag. */
export const localeOf = (tag: string): Locale => (({ zh: "zh-CN", en: "en-US", ja: "ja", ko: "ko", es: "es" } as const)[tongueOf(tag)]);

/** What is shown when nobody has chosen, and where a language lacks a word. */
const DEFAULT_LOCALE: Locale = "en-US";
let activeLocale: Locale = DEFAULT_LOCALE;

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale;
}

export function getActiveLocale(): Locale {
  return typeof document === "undefined" ? activeLocale : localeOf(document.documentElement.lang); // on a page: the language OpenFilm shows
}

function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name])));
}

function entryFor(locale: Locale, key: string): MessageEntry | undefined {
  return catalogs[locale][key] ?? catalogs[DEFAULT_LOCALE][key];
}

/** Resolve one message. Unknown keys fall back to the key itself so gaps are visible. */
export function translate(locale: Locale, key: MessageKey, params?: MessageParams): string {
  const entry = entryFor(locale, key);
  if (entry === undefined) return key;
  return renderEntry(locale, entry, params);
}

function renderEntry(locale: Locale, entry: MessageEntry, params?: MessageParams): string {
  if (typeof entry === "string") return interpolate(entry, params);
  const count = Number(params?.count);
  const category = Number.isFinite(count) ? new Intl.PluralRules(locale).select(count) : "other";
  const template = category === "one" ? entry.one : entry.other;
  return interpolate(template, params);
}

/** For event handlers and non-React utilities that cannot call `useI18n`. */
export function tNow(key: MessageKey, params?: MessageParams): string {
  return translate(activeLocale, key, params);
}
