const HAN = /\p{Script=Han}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Straight quotation marks in Chinese are “ ” to whoever reads it, and a sign that closes something stands with what it closes. */
export function typeset(text: string): string {
  if (!HAN.test(text) || KANA.test(text)) return text;
  let open = false;
  return text
    .replace(/"/g, (_, at: number) => ((open = !open && at < text.length - 1) ? "\u201c" : "\u201d"))
    .replace(/\s+(?=[\u201d\u2019\u300d\u300f\uff09\u300b\uff0c\u3002\uff01\uff1f])/gu, "");
}
