/**
 * Which language a viewer gets, and how it is written.
 */
import type { ChoiceNode, StoryBody, Text } from "../core/format.ts";

/** Language and script of a tag ("zh-TW": Chinese in traditional signs); null for what is no tag. */
function likely(tag: string): Intl.Locale | null {
  try {
    return new Intl.Locale(tag).maximize();
  } catch {
    return null;
  }
}
/** The tag among `offered` that somebody who reads `wanted` (the best first) reads best: the same one, the same language in the same script, the same language. */
export function nearest(wanted: readonly string[], offered: readonly string[]): string | null {
  for (const one of wanted) {
    const me = likely(one);
    if (!me) continue;
    const same = (fits: (other: Intl.Locale) => boolean) =>
      offered.find((tag) => {
        const other = likely(tag);
        return other !== null && fits(other);
      });
    const found =
      offered.find((tag) => tag.toLowerCase() === one.toLowerCase()) ??
      same((other) => other.language === me.language && other.script === me.script) ??
      same((other) => other.language === me.language);
    if (found) return found;
  }
  return null;
}

/** The languages a story is told in that does not list them (`languages.text`). */
function tonguesOf({ episode, nodes }: StoryBody): string[] {
  const texts = Object.values(nodes).flatMap((node) => {
    const { title, text, prompt, summary, options } = node as Partial<Record<"title" | "text" | "prompt" | "summary", Text>> &
      Pick<Partial<ChoiceNode>, "options">;
    return [title, text, prompt, summary, ...(options ?? []).map((option) => option.label)];
  });
  return [...new Set([episode.title, ...texts].flatMap((text) => (typeof text === "object" ? Object.keys(text) : [])))];
}
/** The story's language for a viewer who reads the languages `reads`, best first: the best one the story has, else its default. */
export const toldIn = (story: StoryBody, reads: readonly string[]): string =>
  nearest(reads, [story.languages.default, ...(story.languages.text ?? tonguesOf(story))]) ?? story.languages.default;

/**
 * How a language is written, as far as a page has to know: from which side, and whether its signs hang together or stand higher than Latin ones,
 * so that no space comes between them and no line cuts into the next. By the script of the language tag; what a browser does not know is written as English is.
 */
const FROM_THE_RIGHT = /^(?:Arab|Hebr|Syrc|Thaa|Nkoo|Adlm|Rohg|Mand|Samr)$/;
/** One sign beside the other, none much above or below the line. */
const APART = /^(?:Latn|Cyrl|Grek|Armn|Geor|Hebr|Hans|Hant|Hani|Jpan|Kore)$/;

/** For the element that holds a text in this language: `lang`, `dir`, and `data-script="tall"` where its signs need the room. */
export function writing(tag: string): { lang: string; dir: "ltr" | "rtl"; "data-script"?: "tall" } {
  const script = likely(tag)?.script ?? "Latn";
  return { lang: tag, dir: FROM_THE_RIGHT.test(script) ? "rtl" : "ltr", ...(APART.test(script) ? {} : { "data-script": "tall" as const }) };
}
