/**
 * What belongs to the whole story, where OpenFilm has the settings of an editor: the wheel at the top right of Story opens its window, and
 * this is what our plugin gives it (`provideParts`, place "settings"): name, shape, languages, what the story remembers, how much there is.
 */
import { useEffect, useMemo, useReducer } from "react";
import { openPluginSettings } from "openfilm/studio";
import { SettingsGroup, SettingsItem, SettingsSelect } from "openfilm/studio/ui";
import { enumerateRoutes, linesOf, namesIn, type Op, type Story } from "ours:core";
import { statusOf } from "ours:status";
import { deedsOf, thingName } from "../studio/features/story/model/memory.ts";
import { hundredth, oddsOf } from "../studio/features/story/model/odds.ts";
import { nameOf, say } from "./around.ts";
import { shown } from "./document.ts";
import { useT } from "./i18n.ts";
import { listed, told } from "./words.ts";
import { usePictures } from "./making.tsx";
import { useProgress } from "./outline.tsx";
import { Tongues } from "./tongues.tsx";

const ZH = {
  name: "标题",
  genre: "作品类型",
  genreHow: "显示在标题上方，留空则不显示。",
  genreSuch: "童话、悬疑短剧……",
  shape: "画面",
  tall: "竖屏 9:16",
  wide: "横屏 16:9",
  written: "故事语言",
  remembers: "故事变量",
  nothing: "记录观众的行为，用于后续剧情，例如车票是否还在、她是否信任你。",
  open: "打开",
  next: "下一集",
  nextHow: "新建项目，沿用人物、地点、声音和画风，并继承本集结局。",
  about: "故事信息",
  size: (n: Count) => `${n.scenes} 场，${n.choices} 个选择，${n.endings} 个结局`,
  longest: (time: string) => `最长路线 ${time}`,
  made: (n: Count) => `${n.pictures} 张图片${n.moving ? `，其中 ${n.moving} 张动态` : ""}`,
  voices: (n: Count) => (!n.spoken ? "未配音" : n.silent ? `${n.silent} 句台词未配音` : "台词已全部配音"),
  played: (n: Count) => `${n.ways} 条${n.capped ? "以上的" : ""}路线，已试玩 ${n.played} 条`,
  once: ([least, most]: [number, number]) => `单次观看可看到 ${least === most ? most : `${least}–${most}`}% 的场景`,
  empty: "暂无故事。",
};
const EN: typeof ZH = {
  name: "Title",
  genre: "What kind of work it is",
  genreHow: "Shown above the title. Leave empty to show nothing.",
  genreSuch: "A fairy tale, a mystery…",
  shape: "Format",
  tall: "Vertical 9:16",
  wide: "Horizontal 16:9",
  written: "Written in",
  remembers: "Story variables",
  nothing: "They record what a viewer does, for use later in the story: whether the ticket is still there, how much she trusts you.",
  open: "Open",
  next: "Next episode",
  nextHow: "A new project with the same people, places, voices and look. It carries over how this one ended.",
  about: "This story",
  size: (n) =>
    `${n.scenes} ${n.scenes === 1 ? "scene" : "scenes"}, ${n.choices} ${n.choices === 1 ? "choice" : "choices"}, ${n.endings} ${
      n.endings === 1 ? "ending" : "endings"
    }`,
  longest: (time) => `Longest path ${time}`,
  made: (n) => `${n.pictures} ${n.pictures === 1 ? "picture" : "pictures"}${n.moving ? `, ${n.moving} moving` : ""}`,
  voices: (n) =>
    !n.spoken
      ? "No voices yet"
      : n.silent
      ? `${n.silent} ${n.silent === 1 ? "line has" : "lines have"} no voice yet`
      : "Every line has a voice",
  played: (n) => `${n.capped ? "More than " : ""}${n.ways} ${n.ways === 1 ? "path" : "paths"}, ${n.played} played so far`,
  once: ([least, most]) => `One playthrough shows ${least === most ? most : `${least}–${most}`}% of the scenes`,
  empty: "There is no story yet.",
};
type Count = {
  scenes: number;
  choices: number;
  endings: number;
  pictures: number;
  moving: number;
  spoken: boolean;
  silent: number;
  played: number;
  ways: number;
  /** There are more: they are counted no further. */ capped: boolean;
  /** How much of it one viewing shows, least and most, in percent. */ once?: [number, number];
};
function countsOf(story: Story): Count {
  const ids = Object.keys(story.nodes);
  const kinds = (kind: string) => ids.filter((one) => story.nodes[one].kind === kind);
  const clips = Object.values(story.studio.clips);
  const own = story.languages.default;
  const pictures = clips.flatMap((clip) => clip.pictures ?? []);
  const all = enumerateRoutes(story, null);
  const { routes } = all;
  return {
    scenes: kinds("scene").length,
    choices: kinds("choice").length,
    endings: kinds("ending").length,
    pictures: new Set(pictures.map((one) => one.item)).size,
    moving: new Set(pictures.flatMap((one) => one.video ?? [])).size,
    spoken: clips.some((clip) => clip.voices?.[own]),
    silent: kinds("scene").flatMap((one) =>
      linesOf(say(story, (story.nodes[one] as { text?: unknown }).text), namesIn(story)).filter(
        (line) => line.name && story.studio.clips[one]?.voices?.[own]?.[line.whole] === undefined,
      ),
    ).length,
    played: routes.filter((one) => Object.hasOwn(story.studio.playtest.routes, one.key)).length,
    ways: routes.length,
    capped: all.capped,
    once: oddsOf(story, all)?.shown.map(hundredth) as [number, number] | undefined,
  };
}
const clock = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
/** The board's own way of changing the story (StoryPage.tsx): ⌘Z takes it back like everything else. */
const change = (ops: Op[], options?: { merge?: string }): boolean =>
  (window as { pominisBoard?: { edit?: ((ops: Op[], options?: { merge?: string }) => boolean) | null } }).pominisBoard?.edit?.(
    ops,
    options,
  ) ?? false;
/** To a panel of the board (StoryPage.tsx hears it). */
export const openOnBoard = (what: "memory" | "checks" | "tidy") =>
  void window.dispatchEvent(new CustomEvent("pominis:open", { detail: what }));

export type Settings = typeof ZH;
export function StorySettings() {
  useT();
  const words: Settings = told("settings", ZH, EN);
  const [, draw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    addEventListener("pominis:document", draw);
    return () => removeEventListener("pominis:document", draw);
  }, []);
  const { doc, id } = shown;
  const story = doc?.story ?? null;
  const counts = useMemo(() => (story ? countsOf(story) : null), [story]);
  const off = doc?.saveState === "conflict";
  const { pictures: drawn } = usePictures(id ?? "");
  useProgress(id ?? "");
  if (!story || !counts || !id)
    return (
      <SettingsGroup>
        <SettingsItem title={words.empty} />
      </SettingsGroup>
    );
  const own = story.languages.default;
  const title = say(story, story.episode.title);
  const longest = statusOf(id)?.longest;
  const things = [
    ...Object.keys(story.variables ?? {}).map((one) => thingName(story, one)),
    ...deedsOf(story).map(({ of: { node, way } }) => {
      const option = (story.nodes[node] as { options?: { id: string; label: unknown }[] }).options?.find((one) => one.id === way);
      return `“${say(story, option?.label) || nameOf(story, node)}”`;
    }),
  ];
  /** A text of the whole story, in the language it is written in; empty, it is not there. */
  const write = (field: string, now: unknown, typed: string, needed = false) =>
    change(
      [
        {
          op: "setField",
          field,
          value: !typed && !needed ? null : now && typeof now === "object" ? { ...now, [own]: typed } : typed,
        } as Op,
      ],
      {
        merge: `story:${field}`,
      },
    );
  // told in several languages, or spoken already, it keeps the one it is written in
  const fixed = (story.languages.text?.length ?? 0) > 1 || Object.values(story.studio.clips).some((clip) => clip.voices);
  const tongues = [
    ["zh-CN", "中文"],
    ["en", "English"],
    ["ja", "日本語"],
    ["ko", "한국어"],
    ["es", "Español"],
  ];
  if (!tongues.some(([tag]) => tag === own)) tongues.unshift([own, new Intl.DisplayNames([own], { type: "language" }).of(own) ?? own]);
  return (
    <div className="pom-settings" data-testid="story-settings-page">
      <SettingsGroup>
        <SettingsItem
          title={words.name}
          control={
            <input
              value={title}
              maxLength={80}
              disabled={off}
              aria-label={words.name}
              data-testid="story-title"
              onChange={(event) => write("episode.title", story.episode.title, event.target.value, true)}
              onBlur={() => doc!.seal()}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
              }}
            />
          }
        />
        <SettingsItem
          title={words.genre}
          description={words.genreHow}
          control={
            <input
              value={say(story, story.episode.genre)}
              maxLength={40}
              disabled={off}
              placeholder={words.genreSuch}
              aria-label={words.genre}
              data-testid="story-genre"
              onChange={(event) => write("episode.genre", story.episode.genre, event.target.value)}
              onBlur={() => doc!.seal()}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
              }}
            />
          }
        />
        <SettingsItem
          title={words.shape}
          control={
            <SettingsSelect
              label={words.shape}
              value={story.episode.aspect === "16:9" ? "16:9" : "9:16"}
              options={[
                { value: "9:16", label: words.tall },
                { value: "16:9", label: words.wide },
              ]}
              onChange={(value) => change([{ op: "setField", field: "episode.aspect", value } as Op])}
            />
          }
        />
        {!fixed && (
          <SettingsItem
            title={words.written}
            control={
              <SettingsSelect
                label={words.written}
                value={own}
                options={tongues.map(([value, label]) => ({ value, label }))}
                onChange={(value) => change([{ op: "setField", field: "languages.default", value } as Op])}
              />
            }
          />
        )}
        {!off && <Tongues story={story} />}
        <SettingsItem
          title={words.remembers}
          description={things.length ? listed(things) : words.nothing}
          control={
            <button
              type="button"
              data-testid="settings-memory"
              onClick={() => {
                openPluginSettings(""); // none: the window closes, the panel stands beside the board
                openOnBoard("memory");
              }}
            >
              {words.open}
            </button>
          }
        />
      </SettingsGroup>
      <SettingsGroup title={words.about}>
        <SettingsItem title={words.size(counts)} description={longest ? words.longest(clock(longest)) : undefined} />
        {counts.pictures > 0 && (
          <SettingsItem
            title={words.made({ ...counts, pictures: drawn?.there ? drawn.made : counts.pictures })}
            description={words.voices(counts)}
          />
        )}
        <SettingsItem title={words.played(counts)} description={counts.once && words.once(counts.once)} />
        {counts.endings > 0 && (
          <SettingsItem
            title={words.next}
            description={words.nextHow}
            control={
              <button
                type="button"
                data-testid="settings-next"
                onClick={() => {
                  openPluginSettings("");
                  window.dispatchEvent(new CustomEvent("pominis:next", { detail: { project: id, say: "" } }));
                }}
              >
                {words.open}
              </button>
            }
          />
        )}
      </SettingsGroup>
    </div>
  );
}
