/**
 * A scene's text as it is read over pictures (section 3 of the format): line by
 * line, and who speaks.
 */
import type { Moment, StoryBody } from "./format.ts";
import { isBlank } from "./json.ts";

export interface Line {
  /** Who says it; "" when nobody does. */
  name: string;
  words: string;
  /** Name and words as they are written. */
  whole: string;
}

/** Who speaks, where the story says it (`people`), by every name they are given in any language; undefined: it does not say it. */
export type Names = ReadonlySet<string> | undefined;
/** As names are compared: in one form of Unicode, and without the marks that only turn the direction of writing. */
const plain = (name: string) =>
  name
    .normalize("NFC")
    .replace(/[\u200e\u200f\u061c]/g, "")
    .trim();
const known = new WeakMap<object, ReadonlySet<string>>();
/** Who speaks in this story, by every name in every language, for `linesOf`; undefined if the story has no `people`. */
export function namesIn({ people }: Pick<StoryBody, "people">): Names {
  if (!people) return undefined;
  if (!known.has(people))
    known.set(people, new Set(people.flatMap(({ name }) => (typeof name === "string" ? [name] : Object.values(name))).map(plain)));
  return known.get(people);
}
const HOW = /[(\uff08][^()\uff08\uff09]*[)\uff09]$/u;
/** A line of somebody the story names: the name, perhaps how it is said, a colon of either width, words. Any blanks, or none. */
function saidBy(whole: string, names: ReadonlySet<string>): Line | null {
  for (const { index } of whole.matchAll(/[:\uff1a]/g)) {
    const name = whole.slice(0, index).trim();
    const words = whole.slice(index + 1).trim();
    if (words && (names.has(plain(name)) || names.has(plain(name.replace(HOW, ""))))) return { name, words, whole };
  }
  return null;
}

// Where the story does not say who speaks: "NAME: words", "NAME (how): words". "At 9:30" has no space after its colon.
const SPOKEN =
  /^([^.,;:!?"\u201c\u201d\u3002\uff0c\uff1b\uff1a\uff01\uff1f\u300c\u300d()\uff08\uff09]{1,24})( ?[(\uff08][^)\uff09]*[)\uff09])?(?:: +|\uff1a *)(?=[^ ])(.+)$/u;
/** Prose and not a script: a word that begins small ("The note says: ..."), or words in quotation marks. */
const PROSE = /(?:^| )\p{Ll}/u;
const QUOTED = /^["\u201c\u300c\u300e]/;

function readLine(whole: string, names: Names): Line {
  if (names) return saidBy(whole, names) ?? { name: "", words: whole, whole };
  const [, name = "", how = "", words = ""] = SPOKEN.exec(whole) ?? [];
  return name && !PROSE.test(name) && !QUOTED.test(words) ? { name: (name + how).trim(), words, whole } : { name: "", words: whole, whole };
}

/** The lines of a text, trimmed and without empty ones. `names`: who speaks in the story (`namesIn`). */
export function linesOf(text: string, names?: Names): Line[] {
  return text
    .split("\n")
    .filter((line) => !isBlank(line))
    .map((line) => readLine(line.trim(), names));
}

// NAME: "words", where the marks hold everything that is said
const MARKED =
  /^([^:\uff1a]{1,24}?)( ?[(\uff08][^)\uff09]*[)\uff09])?(: +|\uff1a *)(?:"([^"]+)"|\u201c([^\u201c\u201d]+)\u201d|\u300c([^\u300c\u300d]+)\u300d|\u300e([^\u300e\u300f]+)\u300f)([.!?\u3002\uff01\uff1f]?)$/u;
/**
 * A text with what people of the story say freed of quotation marks: `NAME: "words"` is read as a sentence (it may be what stands on a note),
 * and only somebody who knows who is in the story can tell that it is a line of theirs. `names`: who speaks in it.
 */
export function unquoted(text: string, names: ReadonlySet<string>): string {
  return text
    .split("\n")
    .map((line) => {
      const [, name = "", how = "", colon = "", a, b, c, d, end = ""] = MARKED.exec(line.trim()) ?? [];
      const words = a ?? b ?? c ?? d;
      return words && names.has(name.trim()) ? `${name}${how}${colon}${words}${end}` : line;
    })
    .join("\n");
}

/** A line whose voice has ended stands this much longer. */
export const AFTER_VOICE_SECONDS = 0.5;

/**
 * What is only seen: a line that is nothing but a bracket ("(She puts the letter into her glove.)"). It is drawn: with its picture there no
 * voice says it and no words stand over it. Where there is no picture yet it is read without its brackets.
 */
const SEEN = /^(?:\uff08[^\uff08\uff09]*\uff09|\([^()]*\))$/u;
export const isSeen = (text: string) => SEEN.test(text.trim());
/** The words that stand over a picture with a line; none where the picture says it. */
export const wordsUnder = (words: string): string => (isSeen(words) ? "" : words);
/** Such a line stands this long. */
export const SEEN_SECONDS = 2;
const ASIDE = / ?(?:\uff08[^\uff08\uff09]*\uff09|\([^()]*\))/gu;
/**
 * A line as a viewer reads it, without the direction for the speaker ("Leo (quietly): ..."). A line that nobody says keeps its brackets, and so
 * does a line that has nothing else.
 */
export function shownLine({ name, words }: Pick<Line, "name" | "words">): Pick<Line, "name" | "words"> {
  if (!name) return { name, words };
  const said = words.replace(ASIDE, " ").replace(/\s+/g, " ").trim();
  return { name: name.replace(ASIDE, "").trim(), words: said || words };
}
/** The same, over a picture: a line that is only a description in brackets has no text there. */
export function overPicture(line: Pick<Line, "name" | "words">): Pick<Line, "name" | "words"> {
  const { name, words } = shownLine(line);
  return { name, words: wordsUnder(words) };
}
/** A text as it is read where there are no pictures. */
export const asRead = (text: string, names?: Names) =>
  text
    .split("\n")
    .map((line) => {
      if (isSeen(line)) return line.trim().slice(1, -1).trim();
      const { name, words, whole } = readLine(line.trim(), names);
      const shown = shownLine({ name, words });
      return shown.name === name && shown.words === words
        ? line
        : shown.name + whole.slice(name.length, whole.length - words.length) + shown.words;
    })
    .join("\n");

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

/** How long a text without a voice is shown when the story advances by itself. Chinese, Japanese and Korean characters count three times. */
export function readingSeconds(text: string): number {
  return isSeen(text) ? SEEN_SECONDS : cardSeconds(text);
}
/** The same for a card, where a line that is only seen is read like any other. */
export const cardSeconds = (text: string): number => 1.5 + 0.06 * (Array.from(text).length + 2 * (text.match(WIDE)?.length ?? 0));

/** Which of a scene's pictures is shown at a line (both counted from 0) once `share` of the line has passed. `from` in the pictures counts lines from 1. */
export function pictureAt(pictures: readonly Moment[], line: number, share = 0): number {
  let found = 0;
  pictures.forEach(({ from = 1, at = 0 }, index) => {
    if (from <= line || (from === line + 1 && at <= share)) found = index;
  });
  return found;
}
