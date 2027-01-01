/**
 * `notes`, what somebody needs who writes on in a story (section 9 of the format): how somebody sounds, in words anybody understands, and in the
 * three words our services are asked with; and the notes of a package of 2026-12-23, which only a Studio could read.
 */
import { isObject } from "./json.ts";
import type { JsonObject } from "./format.ts";
import { by } from "../../../../speak.mjs";

export interface VoiceWish {
  sex: "f" | "m";
  age: "child" | "young" | "middle" | "old";
  how: string;
}

const EN = {
  f: { child: "a girl", young: "a young woman", middle: "a woman", old: "an old woman" },
  m: { child: "a boy", young: "a young man", middle: "a man", old: "an old man" },
} as const;
const ZH = {
  f: { child: "女孩", young: "年轻女人", middle: "女人", old: "老年女人" },
  m: { child: "男孩", young: "年轻男人", middle: "男人", old: "老年男人" },
} as const;
const JA = {
  f: { child: "女の子", young: "若い女性", middle: "女性", old: "年配の女性" },
  m: { child: "男の子", young: "若い男性", middle: "男性", old: "年配の男性" },
} as const;
const KO = {
  f: { child: "여자아이", young: "젊은 여자", middle: "여자", old: "나이 든 여자" },
  m: { child: "남자아이", young: "젊은 남자", middle: "남자", old: "나이 든 남자" },
} as const;
const ES = {
  f: { child: "una niña", young: "una mujer joven", middle: "una mujer", old: "una mujer mayor" },
  m: { child: "un niño", young: "un hombre joven", middle: "un hombre", old: "un hombre mayor" },
} as const;

/** In the language of the story, like all its words. */
export function voiceInWords({ sex, age, how }: VoiceWish, language?: string): string {
  const of = by<Record<string, Record<string, string>>>(language, { zh: ZH, en: EN, ja: JA, ko: KO, es: ES })[sex];
  return [of?.[age] ?? of?.middle, how?.trim()].filter(Boolean).join(by(language, { zh: "：", en: ": ", ja: "：" }));
}
export const narratorIn = (language?: string) => by(language, { zh: "旁白", en: "Narrator", ja: "語り", ko: "해설", es: "Narración" });

/** Null when the words do not say whether it is a man or a woman: then nobody can be chosen by them. */
export function voiceFromWords(said: string): VoiceWish | null {
  const sex = /\b(?:wom[ae]n|girl|female|lady|mujer|niña)\b|女|여자/i.test(said)
    ? "f"
    : /\b(?:m[ae]n|boy|male|hombre|niño)\b|男|남자/i.test(said)
    ? "m"
    : null;
  if (!sex) return null;
  const age = /\b(?:girl|boy|child|niñ[ao])\b|孩|の子|아이/i.test(said)
    ? "child"
    : /\b(?:elderly|old (?:wom[ae]n|m[ae]n|lady)|mayor)\b|老|年配|나이 든/i.test(said)
    ? "old"
    : /\b(?:young|joven)\b|年轻|若い|젊은/i.test(said)
    ? "young"
    : "middle";
  const [, who = said, how = ""] = /^(.*?)(?:: |：)(.*)$/s.exec(said) ?? [];
  return { sex, age, how: who === EN[sex][age] || who === ZH[sex][age] ? how : said };
}

/** Those of a package of 2026-12-23 stood among the notes of tools, as `x.again`. */
export function withNotes(story: JsonObject): JsonObject {
  const { x, ...rest } = story;
  if (story.notes !== undefined || !isObject(x) || !isObject(x.again)) return story;
  const { again, ...others } = x;
  const { style, truth, narrator, voices, people } = again as { [key: string]: any };
  const own = (story.languages as { default?: string } | undefined)?.default;
  const spoken = (name: string) => {
    const all = Object.entries((voices ?? {}) as Record<string, Record<string, any>>).flatMap(([language, said]) =>
      said[name] ? [[language, { service: said[name].via, id: said[name].id }] as const] : [],
    );
    return all.length ? { voices: Object.fromEntries(all) } : {};
  };
  const cast = [
    ...(people ?? []).map(({ name, kind, look, voice, about, you, picture, sheet }: { [key: string]: any }) => ({
      name,
      ...(kind === "place" || kind === "thing" ? { kind } : {}),
      ...(you ? { you } : {}),
      ...(about ? { about } : {}),
      ...(look ? { look } : {}),
      ...(picture ? { picture } : {}),
      ...(voice ? { voice: voiceInWords(voice, own) } : {}),
      ...spoken(name),
      ...(sheet ? { x: { sheet } } : {}),
    })),
    ...(narrator ? [{ name: narratorIn(own), kind: "narrator", voice: voiceInWords(narrator, own), ...spoken("") }] : []),
  ];
  return {
    ...rest,
    ...(Object.keys(others).length ? { x: others } : {}),
    notes: { ...(truth ? { truth } : {}), ...(style ? { style } : {}), cast },
  };
}
