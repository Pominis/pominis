/**
 * What one can do with a story, in OpenFilm's own search (⌘K, "Actions"). It lists what plugins offer to be run (`actions` of openfilm/studio);
 * of ours it takes what a person means, and not what an assistant asks for: that answers in an assistant's words, and one of them orders
 * pictures without saying what they cost.
 */
import { actions, openPluginSettings, type ActionInfo } from "openfilm/studio";
import { goTo } from "ours:nav";
import { setWhere, storyOf } from "./around.ts";
import { openOnBoard } from "./settings.tsx";

/** On the board, wherever one is: at once when it is there, else as soon as it has come. */
export function there(project: string, does: () => void) {
  if (document.querySelector("[data-testid=story-page][data-level]")?.checkVisibility()) return does();
  setWhere(project, { place: "story" });
  goTo({ level: "story" });
  window.dispatchEvent(new CustomEvent("pominis:tab", { detail: "story" }));
  const until = Date.now() + 8000;
  const look = () => {
    if (document.querySelector("[data-testid=story-page][data-level]")?.checkVisibility()) does();
    else if (Date.now() < until) setTimeout(look, 120);
  };
  setTimeout(look, 120);
}
const event = (name: string) => () => void window.dispatchEvent(new Event(name));
const OURS: Record<string, { title: Record<string, string>; does(project: string): void }> = {
  settings: {
    title: { en: "Story settings", "zh-CN": "故事设置", ja: "ストーリーの設定", ko: "스토리 설정", es: "Ajustes de la historia" },
    does: (id) => there(id, () => openPluginSettings("story")),
  },
  memory: {
    title: {
      en: "Story variables",
      "zh-CN": "故事变量",
      ja: "ストーリーが覚えること",
      ko: "스토리가 기억하는 것",
      es: "Lo que recuerda la historia",
    },
    does: (id) => there(id, () => openOnBoard("memory")),
  },
  people: {
    title: { en: "People and places", "zh-CN": "人物和地点", ja: "人物と場所", ko: "인물과 장소", es: "Personas y lugares" },
    does: (id) => there(id, event("pominis:people")),
  },
  check: {
    title: { en: "Check the story", "zh-CN": "检查故事", ja: "ストーリーをチェック", ko: "스토리 검사", es: "Revisar la historia" },
    does: (id) => there(id, () => openOnBoard("checks")),
  },
  cutlist: {
    title: { en: "Cut list", "zh-CN": "剪辑表", ja: "編集リスト", ko: "편집 목록", es: "Lista de montaje" },
    does: event("pominis:cutlist"),
  },
  film: {
    title: { en: "Convert to video", "zh-CN": "转为视频", ja: "動画にする", ko: "영상으로 만들기", es: "Convertir en vídeo" },
    does: (id) => there(id, event("pominis:film")),
  },
  next: {
    title: { en: "Next episode", "zh-CN": "下一集", ja: "次のエピソード", ko: "다음 에피소드", es: "Siguiente episodio" },
    does: (project) => void window.dispatchEvent(new CustomEvent("pominis:next", { detail: { project, say: "" } })),
  },
  tidy: {
    title: { en: "Tidy up the board", "zh-CN": "整理画布", ja: "ボードを整える", ko: "보드 정리", es: "Ordenar el tablero" },
    does: (id) => there(id, () => openOnBoard("tidy")),
  },
  share: {
    title: { en: "Share the story", "zh-CN": "分享故事", ja: "ストーリーを共有", ko: "스토리 공유", es: "Compartir la historia" },
    does: () => document.querySelector<HTMLElement>('[data-plugin-tool$=":share"]')?.click(),
  },
};
/** Theirs that act on the project's film, or answer a program: a story has its film scene by scene, in Cut. */
const NOT_HERE = /^(film\.(look|render)|media\.get|canvas\.read)$/;
const { list, run } = actions;
actions.list = async (project) => {
  const all = await list(project);
  const story = storyOf(project);
  if (!story) return all.filter((one) => one.plugin !== "story");
  return [
    ...Object.entries(OURS).map(
      ([name, { title }]): ActionInfo => ({
        id: `story.${name}!`,
        plugin: "story",
        name,
        title,
        description: "",
        effects: "read",
        input: {},
      }),
    ),
    ...all.filter((one) => one.plugin !== "story" && !NOT_HERE.test(one.id)),
  ];
};
actions.run = (project, id, ...more) => {
  const ours = /^story\.(\w+)!$/.exec(id);
  if (!ours) return run(project, id, ...more);
  OURS[ours[1]].does(project);
  return new Promise(() => {}); // done, and nothing to say in a toast
};
