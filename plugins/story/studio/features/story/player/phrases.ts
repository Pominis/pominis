/**
 * Where a row of Chinese or Japanese may end. A browser ends it between any two characters; a reader wants it behind a comma,
 * and never inside a word. So a short text comes in clauses that stay whole while they fit into a row, and a longer clause may
 * only break between words. (`word-break: auto-phrase` does this for Japanese alone, and only in Chrome.)
 * Texts in other scripts, and browsers that know no words, are left as they were.
 */
import { createElement as h, Fragment, type ReactNode } from "react";
import { typeset } from "./quotes.ts";

const HAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Up to a sign that ends a part of a sentence, with the quotation mark or bracket that closes behind it. */
const CLAUSE =
  /[^\uff0c\u3002\uff01\uff1f\uff1b\uff1a\u3001\u2026\u2014]+(?:[\uff0c\u3002\uff01\uff1f\uff1b\uff1a\u3001\u2026\u2014]+[\u201d\u2019\u300d\u300f\uff09\u300b]*)?|[\uff0c\u3002\uff01\uff1f\uff1b\uff1a\u3001\u2026\u2014]+/gu;
/** Longer texts are prose: whole clauses would leave their rows ragged. */
const SHORT = 60;
/** A clause of so few characters, signs aside, fits into any row. */
const FITS = 6;
const fits = (clause: string) => clause.replace(/[^\p{L}\p{N}]/gu, "").length <= FITS;
const OPENING = /^[\u201c\u2018\u300c\u300e\uff08\u300a]+$/u;
/** One to ten, half, each, this, that: they begin what they count. */
const COUNTS = /^[\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u51e0\u534a\u6bcf\u8fd9\u90a3]$/u;
/** Particles (de, le, zhe, ma, ne ...): they always lean on the word before. */
const LEANS = /^[\u7684\u5730\u5f97\u4e86\u7740\u8fc7\u5417\u5462\u5427\u554a\u5440\u561b\u4e48\u4eec\u513f]$/u;
/** A word with the characters that lean on it is not longer than this. */
const FULL = 3;

const words = new Map<string, Intl.Segmenter | null>();
function segmenter(language: string): Intl.Segmenter | null {
  if (!words.has(language))
    words.set(language, typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(language, { granularity: "word" }) : null);
  return words.get(language)!;
}

/** The pieces of a clause no row may end in. A dictionary knows words but few names, so single characters stay with the word before. */
export function pieces(clause: string): string[] {
  const known = segmenter(KANA.test(clause) ? "ja" : "zh");
  if (!known) return [clause];
  const out: string[] = [];
  let open = false;
  for (const { segment, isWordLike } of known.segment(clause)) {
    const last = out.at(-1);
    const single = Array.from(segment).length === 1;
    const joins =
      last !== undefined &&
      (open ||
        (!isWordLike && !OPENING.test(segment)) ||
        LEANS.test(segment) ||
        (single ? isWordLike && !COUNTS.test(segment) && Array.from(last).length < FULL : Array.from(last).length === 1));
    if (joins) out[out.length - 1] += segment;
    else out.push(segment);
    open = OPENING.test(segment);
  }
  // no last character alone
  if (out.length > 1 && Array.from(out.at(-1)!.replace(/[^\p{L}\p{N}]/gu, "")).length === 1) out.splice(-2, 2, out.at(-2)! + out.at(-1)!);
  return out;
}

const broken = (text: string): ReactNode[] => pieces(text).flatMap((piece, index) => (index ? [h("wbr", { key: index }), piece] : [piece]));

/** A part of a sentence of so many characters stays in one row of a caption. */
const ROW = 10;
/** A caption: it stands on a dark ground of its own, so it stays one text. Its rows end behind a part of a sentence, in a longer one between words. */
export function captionRows(said: string): ReactNode {
  const text = typeset(said);
  if (!HAN.test(text) || text.includes("\n")) return text;
  const parts = (text.match(CLAUSE) ?? [text]).flatMap((clause) => (Array.from(clause).length <= ROW ? [clause] : pieces(clause)));
  return h("span", { className: "psp-words" }, ...parts.flatMap((part, index) => (index ? [h("wbr", { key: index }), part] : [part])));
}

/** A text for a row of its own in the player: a line, a question, an option, a title. */
export function phrases(said: string): ReactNode {
  const text = typeset(said);
  if (!HAN.test(text)) return text;
  if (text.length > SHORT || text.includes("\n")) return h("span", { className: "psp-words" }, ...broken(text));
  const clauses = text.match(CLAUSE) ?? [text];
  if (clauses.length === 1 && fits(text)) return text;
  return h(
    Fragment,
    null,
    ...clauses.map((clause, key) => h("span", { key, className: "psp-words psp-clause" }, ...(fits(clause) ? [clause] : broken(clause)))),
  );
}
