/**
 * Cut, on a scene of the story: what somebody cuts there is what a viewer sees, without a press (../takeover.mjs). The scene is drawn when they leave the
 * time line, or have left it alone for a while; on OpenFilm's bar stands only how far that is, and then a tick, with the ways back behind it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { projectEvents, toast } from "openfilm/studio";
import { useTopBar } from "openfilm/studio/react";
import { ContextMenu } from "openfilm/studio/ui";
import type { Story } from "ours:core";
import { nameOf, setWhere } from "./around.ts";
import { api } from "./host.ts";
import { activeLocale, tNow, tongue } from "./i18n.ts";
import { told } from "./words.ts";
import { asideName, joinedSays, saidThere, type Aside, type Opened } from "./joined.ts";

export type More =
  | "volume"
  | "speed"
  | "box"
  | "crop"
  | "look"
  | "motion"
  | "fade"
  | "start"
  | "off"
  | "clip"
  | "text"
  | "audio"
  | "voice"
  | "place"
  | "words"
  | "music"
  | "swap"
  | "length"
  | "tongue"
  | "dress";
export type Cannot = "font" | "motion" | "effect";
export interface Looked {
  /** What of the captions a viewer does not get; `burn`: unless they are drawn into the picture, which can be done here. */ cannot: Cannot[];
  burn: boolean;
  burnt?: boolean;
  more: More[];
  state: "now" | "old" | null;
  drawn: boolean;
  others: string[];
  changed: boolean;
  aside: Aside[];
  before: boolean;
  job: { state: "making" | "made" | "stopped" | "failed"; part: number; said: string } | null;
}
const ZH = {
  and: "、",
  cannot: { font: "字体（手机未安装时使用默认字体）", motion: "字幕动画", effect: "字幕发光与旋转" } as Record<Cannot, string>,
  but: (list: string) => `观众看到的是此剪辑版，以下除外：${list}`,
  burn: "将字幕压制到画面，效果与此处一致（观众无法关闭字幕）",
  making: (n: number) => `${n}%`,
  makingHow: "正在更新观众版本",
  usedHow: "观众版本已更新",
  play: "在试玩中查看",
  leave: "停用剪辑版",
  anew: "按故事重新生成时间线",
  others: (tongues: string) => `${tongues}观众仍看到图片版：视频仅含一种语言的配音。`,
  left: "已停用剪辑版，本场恢复原内容。",
  failed: "导出失败",
  anewDone: "时间线已按故事重新生成，原时间线保留在历史版本中。",
  aside: (n: number) => `已搁置 ${n}`,
  asideHow: "本场在故事中已修改，这些内容不再匹配。点击查看并恢复",
  back: (name: string) => `恢复：${name}`,
  noBack: "对应的句子或图片已不存在",
  before: "恢复上一条时间线",
  beforeDone: "已恢复上一条时间线，不含之后的修改。",
  asideGone: "全部移除",
  taken: "已同步剪辑中的时间。",
};
const EN: typeof ZH = {
  and: ", ",
  cannot: {
    font: "the font (a plain one stands in on phones without it)",
    motion: "caption animation",
    effect: "caption glow and rotation",
  },
  but: (list) => `Viewers see this cut, except ${list}`,
  burn: "Draw the captions into the picture, exactly as here (viewers cannot turn them off)",
  making: (n) => `${n}%`,
  makingHow: "Getting this scene ready for viewers",
  usedHow: "Viewers see this cut",
  play: "Watch it in Play",
  leave: "Stop using this cut",
  anew: "Rebuild the timeline from the story",
  others: (tongues) => `Viewers in ${tongues} still see the pictures, because a video has one language.`,
  left: "The scene plays as it did before the cut.",
  failed: "Export failed",
  anewDone: "The timeline was rebuilt from the story. The old one stays in the version history.",
  aside: (n) => `Set aside ${n}`,
  asideHow: "The scene has changed in the story, and these no longer fit. Click to see them and put them back",
  back: (name) => `Put back ${name}`,
  noBack: "Its line or picture is gone",
  before: "Go back to the previous timeline",
  beforeDone: "The previous timeline is back. What was changed since is not on it.",
  asideGone: "Remove all of these",
  taken: "The timing from Cut is in the story.",
};
export type Cutting = typeof ZH;
/** So long nothing has changed on a time line before its scene is drawn: whoever is cutting has the whole computer. */
const CALM = 12_000;
/** What was cut in these scenes is what a viewer sees from now on. */
export const keepCuts = (home: string, scenes: string[] = [], all = false) =>
  (api(home).post(`projects/${encodeURIComponent(home)}/story/cuts/keep`, { scenes, all }) as Promise<unknown>).catch(() => {});
export const words = (): Cutting => told("cutting", ZH, EN);
/** `page`: the time line's own page; `home`: the story's project. */
export function CutBar({ page, home, scene, story }: { page: string; home: string; scene: string; story: Story }) {
  const w = words();
  const at = `projects/${encodeURIComponent(home)}/scenes/${scene}/cut`;
  const [now, setNow] = useState<Looked | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; of: "use-cut" | "cut-aside" } | null>(null);
  const meeting = useRef(false);
  const look = useCallback(() => void (api(home).get(`${at}/back`) as Promise<Looked>).then(setNow, () => {}), [home, at]);
  const making = now?.job?.state === "making";
  const busy = useRef(making);
  busy.current = making;
  useEffect(() => {
    setNow(null);
    look();
  }, [look, story]);
  useEffect(() => {
    const soon = setTimeout(() => {
      const met = saidThere(scene);
      if (met) toast(met);
    }, 400);
    return () => clearTimeout(soon);
  }, [scene, page]);
  useEffect(() => {
    let soon: ReturnType<typeof setTimeout>;
    let calm: ReturnType<typeof setTimeout>;
    let cut = false;
    const take = () => {
      cut = false;
      return keepCuts(home, [scene]).then(look);
    };
    const stop = projectEvents(page, (event: { type: string }) => {
      if (event.type !== "files" && event.type !== "followed") return;
      // the captions are a file of the project, the film itself is followed by its own word
      clearTimeout(soon);
      soon = setTimeout(look, 700);
      if (event.type === "followed" && busy.current) void api(home).post(`${at}/stop`, {}); // drawn of what it no longer is
      cut = true;
      clearTimeout(calm);
      calm = setTimeout(() => void take(), CALM);
    });
    return () => {
      clearTimeout(soon);
      clearTimeout(calm);
      stop();
      if (cut) void take();
    };
  }, [page, look]);
  useEffect(() => {
    if (!making) return;
    const tick = setInterval(look, 700);
    return () => clearInterval(tick);
  }, [making, look]);
  useEffect(() => {
    // the scene goes on in the story while its time line is open: the two meet here
    if (!now?.changed || making || meeting.current) return;
    meeting.current = true;
    void (api(home).post(at, { title: nameOf(story, scene) }) as Promise<Opened>).then(
      (said) => {
        const met = joinedSays(said);
        if (met && !said.kept) toast(met);
        look();
        if (!said.kept) meeting.current = false;
      },
      () => {
        meeting.current = false;
      },
    );
  }, [now?.changed, making]);
  const act = (what: string, body: unknown = {}) =>
    api(home)
      .post(`${at}${what}`, body)
      .then(
        (said) => {
          const no = (said as { refused?: { message: string } }).refused;
          if (no) toast(no.message, { error: true });
          look();
        },
        (error: Error) => toast(error.message, { error: true }),
      );
  const draw = (burnt = Boolean(now?.burnt)) => void act("/draw", { lang: activeLocale(), burnt });
  const press = (of: "use-cut" | "cut-aside") => {
    const box = document.querySelector(`[data-plugin-tool$=":${of}"]`)?.getBoundingClientRect();
    setMenu({ ...(box ? { x: box.left, y: box.bottom + 6 } : { x: 200, y: 60 }), of });
  };
  const lost = (now?.cannot ?? []).map((one) => w.cannot[one]).join(w.and);
  const seen = now?.state === "now" && now.drawn;
  const failed = now?.job?.state === "failed" && !seen;
  const others = now?.others.length ? w.others(now.others.map(tongue).join(w.and)) : "";
  useTopBar(
    "story-use",
    useMemo(
      () =>
        making
          ? [
              {
                id: "use-cut",
                text: w.making(Math.round((now!.job!.part || 0) * 100)),
                label: w.makingHow,
                pressed: true,
                onClick: () => {},
              },
            ]
          : failed
          ? [{ id: "use-cut", text: w.failed, label: now!.job!.said, onClick: () => draw() }]
          : seen
          ? [
              {
                id: "use-cut",
                text: "✓",
                label: [lost && !now!.burnt ? w.but(lost) : w.usedHow, others].filter(Boolean).join(" · "),
                pressed: false,
                onClick: () => press("use-cut"),
              },
            ]
          : [],
      [making, now, w],
    ),
  );
  const several = Boolean(story.studio.clips[scene]?.source?.more?.length); // nobody sees such a scene but as it is cut
  useTopBar(
    "story-single",
    useMemo(
      () =>
        several
          ? [
              {
                id: "single",
                text: tNow("story.board.single"),
                label: tNow("story.board.single"),
                onClick: () => {
                  ((window as { pominisBoard?: { single?: string } }).pominisBoard ??= {}).single = scene; // the board does it, where ⌘Z takes it back
                  dispatchEvent(new CustomEvent("pominis:tab", { detail: "story" }));
                },
              },
            ]
          : [],
      [several, scene, w],
    ),
  );
  useTopBar(
    "story-aside",
    useMemo(
      () =>
        now?.aside?.length
          ? [{ id: "cut-aside", text: w.aside(now.aside.length), label: w.asideHow, onClick: () => press("cut-aside") }]
          : [],
      [now, w],
    ),
  );
  const anew = () =>
    api(home)
      .post(at, { title: nameOf(story, scene), anew: true })
      .then(() => keepCuts(home, [scene]))
      .then(look)
      .then(
        () => toast(w.anewDone),
        (error: Error) => toast(error.message, { error: true }),
      );
  const before = now?.before
    ? [{ id: "before", label: w.before, onSelect: () => void act("/before").then(() => toast(w.beforeDone)) }]
    : [];
  const play = () => {
    setWhere(home, { node: scene });
    (window as { pominisPlay?: unknown }).pominisPlay = { scene };
    dispatchEvent(new CustomEvent("pominis:tab", { detail: "play" }));
  };
  return menu
    ? createPortal(
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={
            menu.of === "cut-aside"
              ? [
                  ...(now?.aside ?? []).map((one, n) => ({
                    id: `aside-${n}`,
                    label: one.back ? w.back(asideName(one)) : asideName(one),
                    disabled: !one.back,
                    ...(one.back ? {} : { hint: w.noBack }),
                    onSelect: () => void act("/aside", { n, back: true }),
                  })),
                  { id: "line", separator: true },
                  ...before,
                  { id: "gone", label: w.asideGone, onSelect: () => void act("/aside", {}) },
                ]
              : [
                  { id: "play", label: w.play, onSelect: play },
                  ...(now?.burn && !now.burnt ? [{ id: "burn", label: w.burn, onSelect: () => draw(true) }] : []),
                  ...before,
                  { id: "anew", label: w.anew, onSelect: () => void anew() },
                  ...(several ? [] : [{ id: "leave", label: w.leave, onSelect: () => void act("/leave").then(() => toast(w.left)) }]),
                ]
          }
        />,
        document.body,
      )
    : null;
}
