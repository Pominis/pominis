/**
 * The web player's captions without a DOM: the caption files of the scenes
 * being watched, the viewer's choice (on or off, and the language when the
 * episode has several) kept on this device, and where the CC button goes. Captions are extra: a file that does not load leaves the
 * scene without them and never stops the episode.
 */
import type { CaptionCue, CaptionMap } from "../studio/features/story/player/captions.ts";
import { nearest } from "../studio/features/story/player/languages.ts";
import { parseVtt } from "../studio/features/story/player/vtt.ts";
import type { KeyValueStore } from "./viewer.ts";

const CHOICE_KEY = "pominis.player.captions.v1";
const LANGUAGE_KEY = "pominis.player.captionLanguage.v1";
const RETRY_MS = 1500;

/** On unless the viewer turned them off on this device. */
export function captionsWanted(storage: KeyValueStore | null): boolean {
  try {
    return storage?.getItem(CHOICE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function rememberCaptions(storage: KeyValueStore | null, on: boolean): void {
  try {
    storage?.setItem(CHOICE_KEY, on ? "on" : "off");
  } catch {
    // Private browsing or a full quota: the choice holds for this visit.
  }
}

const primary = (tag: string) => tag.toLowerCase().split("-")[0];

/**
 * The caption language to start with: the one the viewer picked last on this
 * device, else the page's own language, else the first (the episode's). It is
 * found as the language of a story is ("en" finds "en-US", "zh-TW" "zh-Hant").
 */
export function startLanguage(languages: readonly string[], storage: KeyValueStore | null, page: string): string | null {
  return (
    nearest(
      [pickedLanguage(storage), page].filter((tag) => tag !== null),
      languages,
    ) ??
    languages[0] ??
    null
  );
}

/** The language the viewer picked last on this device. */
export function pickedLanguage(storage: KeyValueStore | null): string | null {
  try {
    return storage?.getItem(LANGUAGE_KEY) ?? null;
  } catch {
    // Private browsing: as if nothing had been picked.
    return null;
  }
}

export function rememberLanguage(storage: KeyValueStore | null, language: string): void {
  try {
    storage?.setItem(LANGUAGE_KEY, language);
  } catch {
    // The choice holds for this visit.
  }
}

/** A language's name in that language, as language lists show them ("English", "Deutsch"); regions and scripts only when `among` holds two forms of it. */
export function ownName(tag: string, among: readonly string[] = [tag]): string {
  try {
    const { language, script } = new Intl.Locale(tag).maximize();
    const alone = among.filter((other) => primary(other) === primary(tag)).length < 2;
    // Chinese by its script (simplified, traditional): the region says little to a reader
    const shown = alone ? language : language === "zh" && script ? `zh-${script}` : tag;
    const name = new Intl.DisplayNames([tag], { type: "language" }).of(shown) ?? tag;
    return name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
  } catch {
    return tag;
  }
}

export async function readText(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "omit", cache: "no-cache" });
  if (!response.ok) throw new Error(String(response.status));
  return response.text();
}

/** Loads caption files when their scenes come up; each file once, a failed one again the next time it is wanted. */
export class CaptionFiles {
  private cues: CaptionMap = {};
  private readonly pending = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private readonly urls: Readonly<Record<string, string>>;
  private readonly read: (url: string) => Promise<string>;
  private readonly retryMs: number;

  constructor(urls: Readonly<Record<string, string>>, read: (url: string) => Promise<string> = readText, retryMs = RETRY_MS) {
    this.urls = urls;
    this.read = read;
    this.retryMs = retryMs;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Cues by scene, for StoryPlayer; a new object each time a file arrives. */
  getSnapshot = (): CaptionMap => this.cues;

  want(nodes: readonly string[]): void {
    for (const node of nodes) {
      if (!Object.hasOwn(this.urls, node) || Object.hasOwn(this.cues, node) || this.pending.has(node)) continue;
      this.pending.add(node);
      void this.load(node).then((cues) => {
        this.pending.delete(node);
        if (!cues) return;
        this.cues = { ...this.cues, [node]: cues };
        for (const listener of [...this.listeners]) listener();
      });
    }
  }

  /** The file's cues ([] for a file that is not WebVTT: asking again would not help); null when it could not be read twice. */
  private async load(node: string): Promise<readonly CaptionCue[] | null> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, this.retryMs));
      try {
        return parseVtt(await this.read(this.urls[node])) ?? [];
      } catch {
        // once more, then the next time the scene is wanted
      }
    }
    return null;
  }
}

export interface Place {
  left: number;
  top: number;
}

/** The side of the CC button, a finger's width. */
export const CC_SIZE = 44;

/**
 * Where the buttons for captions and for the story map go: on the bar above the
 * picture, else beside it, one below the other, else in its top right corner
 * (`inside`; what stands at the top of the picture makes room for them).
 */
export function buttonPlaces(
  picture: { left: number; top: number; width: number; height: number },
  pageWidth: number,
  captions: boolean,
): { captions: Place; map: Place; inside: boolean } {
  const right = picture.left + picture.width;
  const place = (left: number, top: number): Place => ({ left: Math.round(left), top: Math.round(top) });
  if (picture.top >= CC_SIZE + 8 || pageWidth - right < CC_SIZE + 12) {
    const inside = picture.top < CC_SIZE + 8;
    const top = inside ? picture.top + 8 : picture.top - CC_SIZE - 4;
    const corner = right - CC_SIZE - 6;
    return { captions: place(corner, top), map: place(corner - (captions ? CC_SIZE - 4 : 0), top), inside };
  }
  return { captions: place(right + 8, picture.top + 8), map: place(right + 8, picture.top + 8 + (captions ? CC_SIZE : 0)), inside: false };
}
