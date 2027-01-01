/**
 * The languages the Studio speaks: OpenFilm's own five. What a person reads of ours stands in each, for the page (src/words.ts, pominis/page/tongue.ts)
 * and for what the Studio's server says (pominis/money/words.mjs); a sentence nobody has put into one of them yet is said in English.
 */

/** @typedef {'en' | 'zh' | 'ja' | 'ko' | 'es'} Tongue */
/** @type {readonly Tongue[]} */
export const TONGUES = ['en', 'zh', 'ja', 'ko', 'es'];
/** Which of them a language tag means: "zh-CN" is zh, "es-MX" es; any other is en. @param {string | null | undefined} tag @returns {Tongue} */
export const tongueOf = (tag) => {
  const first = String(tag ?? '')
    .toLowerCase()
    .split(/[-_]/)[0];
  return TONGUES.find((one) => one === first) ?? 'en';
};
/**
 * The one of these sentences that is in a language.
 * @template T @param {string | null | undefined} tag @param {{ en: T } & Partial<Record<Tongue, T>>} words @returns {T}
 */
export const by = (tag, words) => words[tongueOf(tag)] ?? words.en;
/** Names one after the other: 、 or a comma. @param {string | null | undefined} tag @param {readonly string[]} names */
export const listed = (tag, names) => names.join(/^(zh|ja)$/.test(tongueOf(tag)) ? '、' : ', ');
const MARKS = { zh: '「」', ja: '「」', es: '«»', en: '“”', ko: '“”' };
/** A name in the marks its language puts round one. @param {string | null | undefined} tag @param {string} name */
export const marked = (tag, name) => `${by(tag, MARKS)[0]}${name}${by(tag, MARKS)[1]}`;
