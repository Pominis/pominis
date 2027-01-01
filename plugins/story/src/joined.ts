/** One sentence when a scene had changed elsewhere since somebody cut it: that both live on, and what lies aside (../cuts.mjs), which the bar of Cut brings back. */
import { by, marked } from "./words.ts";

/** Something that had no place on the changed scene. `back`: it can be put back by a press. */
export interface Aside {
  kind: "words" | "look" | "clip" | "own" | "box" | "start";
  line?: number;
  words?: string;
  was?: string;
  name?: string;
  back: boolean;
}
export interface Opened {
  made: true;
  joined?: { lost: Aside[]; /** Another scene its lines stood in before. */ from?: string };
  kept?: true;
}

const short = (text: string) => (Array.from(text).length > 16 ? `${Array.from(text).slice(0, 15).join("")}…` : text);
export const asideName = (one: Aside) => {
  const name = marked(short((one.kind === "words" ? one.words : one.name) ?? ""));
  const { line } = one;
  if (one.kind === "words")
    return by({
      zh: `${line ? `第 ${line} 句的` : ""}字幕${name}`,
      en: `${line ? `the caption of line ${line}` : "the caption"} ${name}`,
      ja: `${line ? `${line} 行目の` : ""}字幕${name}`,
      ko: `${line ? `${line}번째 줄의 ` : ""}자막 ${name}`,
      es: `${line ? `el subtítulo de la línea ${line}` : "el subtítulo"} ${name}`,
    });
  if (one.kind === "look")
    return by({
      zh: `${name}的字幕样式`,
      en: `the caption style of ${name}`,
      ja: `${name}の字幕スタイル`,
      ko: `${name}의 자막 스타일`,
      es: `el estilo de los subtítulos de ${name}`,
    });
  if (one.kind === "own")
    return by({
      zh: `你添加的${name}`,
      en: `${name}, which you added`,
      ja: `あなたが足した${name}`,
      ko: `직접 추가한 ${name}`,
      es: `${name}, que añadiste tú`,
    });
  if (one.kind === "clip")
    return by({
      zh: `对${name}的修改`,
      en: `your changes to ${name}`,
      ja: `${name}への変更`,
      ko: `${name}에서 바꾼 것`,
      es: `tus cambios en ${name}`,
    });
  return one.kind === "box"
    ? by({
        zh: `${name}的大小和位置`,
        en: `the size and position of ${name}`,
        ja: `${name}の大きさと位置`,
        ko: `${name}의 크기와 위치`,
        es: `el tamaño y la posición de ${name}`,
      })
    : by({
        zh: `${name}的裁剪`,
        en: `the trim of ${name}`,
        ja: `${name}のトリミング`,
        ko: `${name}의 잘라 낸 부분`,
        es: `el recorte de ${name}`,
      });
};
/** Empty when there is nothing to say. `scene`: its name, where several are meant. */
export function joinedSays(said: Opened | null | undefined, scene = ""): string {
  const who = scene ? marked(scene) : by({ zh: "本场", en: "This scene", ja: "このシーン", ko: "이 장면", es: "Esta escena" });
  if (said?.kept)
    return by({
      zh: `${who}在故事中已修改，但未能合并，时间线仍为你的剪辑。`,
      en: `${who} has changed in the story and could not be joined this time: the timeline is still as you cut it.`,
      ja: `${who}はストーリーで変わりましたが、今回はつなげられませんでした。タイムラインは編集したままです。`,
      ko: `${who}: 스토리에서 바뀌었지만 이번에는 합치지 못했습니다. 타임라인은 편집한 그대로입니다.`,
      es: `${who} ha cambiado en la historia y esta vez no se pudo unir: la línea de tiempo sigue como la montaste.`,
    });
  if (!said?.joined) return "";
  const { lost, from } = said.joined;
  if (from)
    return by({
      zh: `这些句子原在另一场，相应的剪辑已一并移动。`,
      en: `These lines were in another scene before. Their edits in Cut were moved along.`,
      ja: `これらの行は前に別のシーンにありました。そこで編集したものも一緒に移りました。`,
      ko: `이 줄들은 원래 다른 장면에 있었습니다. 거기서 편집한 것도 함께 옮겨졌습니다.`,
      es: `Estas líneas estaban antes en otra escena. Lo que hiciste con ellas en Edición ha venido también.`,
    });
  if (!lost.length) return ""; // all of it is there: nothing to say
  const names =
    lost
      .slice(0, 2)
      .map(asideName)
      .join(by({ zh: "、", en: ", ", ja: "、" })) +
    (lost.length > 2 ? by({ zh: "等", en: " and more", ja: " など", ko: " 등", es: " y más" }) : "");
  return by({
    zh: `${who}在故事中已修改，你的剪辑已合并。${lost.length} 处不再匹配，已搁置：${names}。可通过时间线上方的「已搁置」恢复。`,
    en: `${who} has changed in the story, and your cut goes with it. Set aside because it no longer fits: ${names}. “Set aside” above the timeline brings it back.`,
    ja: `${who}はストーリーで変わり、編集もそれに合わせました。合わなくなったものはよけてあります：${names}。タイムラインの上の「よけたもの」から戻せます。`,
    ko: `${who}: 스토리에서 바뀌었고 편집도 거기에 맞췄습니다. 더는 맞지 않아 따로 둔 것: ${names}. 타임라인 위의 “따로 둔 것”에서 되돌릴 수 있습니다.`,
    es: `${who} ha cambiado en la historia, y tu montaje la sigue. Apartado porque ya no encaja: ${names}. «Apartado», sobre la línea de tiempo, lo devuelve.`,
  });
}

/** What is to be said when Cut is there: the page one leaves takes its own messages along. */
const waiting = new Map<string, string>();
export const sayThere = (scene: string, text: string) => void (text && waiting.set(scene, text));
export const saidThere = (scene: string) => {
  const text = waiting.get(scene);
  waiting.delete(scene);
  return text ?? "";
};
