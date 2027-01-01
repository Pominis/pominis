/**
 * Share, at the top right of every tab (a button of OpenFilm's own bar, no rule of the page's build): one window, in their frame, all of it in sight at once.
 * What a friend sees first, to be changed where it stands; whose it is and whether others may write an ending of their own (../leave.mjs); one line for what
 * is not finished; publishing (publish.tsx); and the three ways out, a copy that plays without the internet, a telephone in the same Wi-Fi, a film.
 * The work is the server's (share.mjs): the window may be closed while a file is made, and shows it again when it is opened.
 */
import { BRAND } from "../../../pominis/brand.mjs";
import { online } from "../../../pominis/page/online.ts";
import { inDesktop } from "../../../pominis/page/desktop.ts";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, FileDown, ImageUp, Smartphone, SquarePlay } from "lucide-react";
import { projectEvents, toast } from "openfilm/studio";
import { useProject, useTopBar } from "openfilm/studio/react";
import { Card, CardActions, CardButton, LargeDialog, LargeDialogPage, SettingsSwitch } from "openfilm/studio/ui";
import { enumerateRoutes, isAddress, routeSteps, type Op, type Story } from "ours:core";
import { goTo } from "ours:nav";
import { wantChecks } from "ours:status";
import { setWhere, toFilm } from "./around.ts";
import { Publish } from "./publish.tsx";
import { fronts, small, taken, type Front } from "./cover.ts";
import { keepCuts } from "./cutting.tsx";
import { shown } from "./document.ts";
import { saved, saving } from "./saving.ts";
import { OWNER, api } from "./host.ts";
import { activeLocale, useT } from "./i18n.ts";
import { by, told } from "./words.ts";

type Missing = {
  scene: string | null;
  name: string;
  what: "unwritten" | "option" | "pictures" | "picture" | "clip" | "cut" | "voice" | "sound" | "music";
  count: number;
};
type Failure = { code: string; scene?: string; name?: string; detail?: string };
type Job = {
  for: "file" | "phone";
  state: "making" | "made" | "stopped" | "failed";
  done: number;
  of: number;
  seconds: number | null;
  writing: boolean;
  error: Failure | null;
};
type Phone = { address: string; squares: string[]; seen: number; /** Only this computer reaches it: a demo, a test. */ here: boolean };
type Now = { job: Job | null; phone: Phone | null };
/** As the story leaves: `own` is false for somebody else's that nobody has changed; `closed`: its maker, who does not want it changed, and it was; `from`: the first of the stories it comes from. */
type Maker = {
  author: string;
  remix: boolean;
  /** Its end says what it was made with. */ tool: boolean;
  url: string;
  own: boolean;
  closed: string | null;
  from: { title: string; author: string } | null;
};
type Look = Now & {
  story: boolean;
  ai: string | null;
  maker: Maker;
  plan: { bytes: number; seconds: number };
  missing: Missing[];
  stuck: { scene: string | null; name: string }[];
  /** Choices after which nothing is different, by the scene before them. */ same: { scene: string | null; name: string }[];
  /** The episodes after this one that can go along; `alone`: they do not. */ next: { title: string; number: number }[];
  alone: boolean;
  languages: { tag: string; missing: number; /** Changed in the story since they were translated. */ old: number }[];
  file: { path: string; bytes: number; at: number; changed: boolean } | null;
  reveal: boolean;
  /** Its page on Pominis; "": it has none. */ home: string;
};

const size = (bytes: number) =>
  bytes < 1e6
    ? `${Math.max(1, Math.round(bytes / 1e3))} KB`
    : bytes < 1e9
    ? `${Math.round(bytes / 1e6)} MB`
    : `${(bytes / 1e9).toFixed(1)} GB`;
const ZH = {
  share: "分享",
  tip: "发布或导出",
  cover: "更换封面",
  pick: "选择封面",
  ownCover: "从电脑选择",
  back: "返回",
  title: "标题",
  series: "系列名称",
  episode: (n: string) => `${n || "本集"}标题`,
  line: "一句话介绍",
  noLine: "用一句话吸引观众",
  start: "开始观看",
  ai: { generated: "AI 生成", assisted: "AI 辅助创作" } as Record<string, string>,
  close: "关闭",
  half: (name: string, n: number) => `${name}：${n} 处未翻译，将显示原文`,
  since: (name: string, n: number) => `${name}：${n} 句在翻译后有修改，请在「故事设置」中重新翻译`,
  ready: "可以分享，所有场景均已完成",
  lacking: (n: number, first: string) => `${n} 处未完成：${first}`,
  goOn: "查看",
  fill: "去补全",
  stuck: (name: string) => `暂不能分享：观看将在「${name}」中断`,
  whole: "整个故事",
  what: {
    unwritten: () => "未填写内容",
    option: (n) => `${n} 个选项未填写文字`,
    pictures: () => "没有图片",
    picture: (n) => `${n} 张图片未生成`,
    clip: () => "视频缺失",
    cut: () => "剪辑版已过期，未使用",
    voice: (n) => `${n} 句未配音`,
    sound: (n) => `${n} 个音效缺失`,
    music: (n) => `${n} 段音乐缺失`,
  } as Record<Missing["what"], (n: number) => string>,
  file: "离线版",
  fileWhat: "ZIP 文件，解压后用浏览器播放，也可以重新导入 Studio 编辑。",
  phoneWhat: "手机连接同一 Wi-Fi，扫码播放。",
  filmWhat: "选择一个结局，导出整条路线的视频。",
  make: "导出",
  again: "重新导出",
  about: (bytes: string, time: string) => `约 ${bytes}，${time}`,
  soon: "几秒",
  seconds: (n: number) => `约 ${n} 秒`,
  minutes: (n: number) => `约 ${n} 分钟`,
  making: (percent: number) => `已完成 ${percent}%`,
  left: (time: string) => `剩余${time}`,
  writing: "正在打包文件…",
  stop: "停止",
  stopped: "已停止。已完成的部分已保留，下次将继续导出。",
  made: (bytes: string) => `已导出，${bytes}`,
  old: "此文件不包含最近的修改。",
  reveal: "在访达中显示",
  save: "保存到「下载」",
  copy: "复制文件路径",
  copied: "已复制",
  phone: "在手机上试玩",
  getting: "正在准备手机版本",
  steps: ["手机与此电脑连接同一 Wi-Fi", "使用手机相机扫描二维码", "在手机上点击「开始观看」"],
  waiting: "等待手机连接…",
  opened: (n: number) => `${n} 台手机已打开`,
  until: "关闭此窗口后，手机上的地址将失效。",
  trouble: "无法打开？请确认手机与电脑连接同一 Wi-Fi；如电脑询问是否允许接入网络，请选择「允许」。",
  here: "当前为演示：此地址仅限本机打开。使用 pominis/start.sh 启动后，手机可扫码观看。",
  done: "停止",
  film: "导出视频",
  code: "显示二维码",
  choose: "选择结局",
  ending: "选择导出内容",
  clip: "15 秒片段，至第一个选择",
  clipLong: "约 15 秒",
  clipHow: (title: string, url: string) => `适合新观众。片尾显示「${title}」${url ? `和 ${url}` : ""}`,
  video: "导出视频",
  draft: "导出剪映草稿",
  other: (n: number) => `更换路线（共 ${n} 条）`,
  straight: "无选择",
  building: "正在按此路线编排…",
  cutIn: "此路线的视频已有剪辑。",
  keepCut: "打开现有剪辑",
  cutAnew: "按故事重新编排",
  by: (name: string) => `作者 ${name}`,
  name: "你的名字",
  noName: "显示在封面和结局",
  remix: "允许他人创作结局",
  tool: "在结尾注明“使用 Pominis Studio 制作”",
  along: (all: { title: string; number: number }[]) =>
    `同时包含${all.length > 1 ? `第 ${all[0].number} 到 ${all.at(-1)!.number} 集` : `第 ${all[0].number} 集《${all[0].title}》`}`,
  url: "观看地址",
  noUrl: "没有网址可留空",
  urlHow: "结局处将显示「发给朋友」和返回此处的链接。",
  urlWrong: "请输入有效网址，例如 https://example.com/story",
  theirs: (name: string) => `这是 ${name} 的作品。修改后可以用自己的名义发布。`,
  from: (title: string, name: string) => `改编自《${title}》${name ? `，原作 ${name}` : ""}。将在封面和结局注明。`,
  closed: (name: string) => `暂不能分享：${name} 未开放改编。请联系 ${name} 开启「允许他人创作结局」并重新发送故事。`,
  see: (where: string) => `前往「${where}」`,
  wrong: {
    no_ffmpeg: "此电脑未安装 ffmpeg，无法打包图片和声音。安装后请重试。",
    "sign-in": "登录后即可使用。",
    no_wifi: "未检测到 Wi-Fi。请将此电脑连接到 Wi-Fi 后重试。",
    disk_full: "磁盘空间不足，请清理后重试。",
    story_open: "故事中有路线未连接，请先连接。",
    closed: "原作者未开放改编。",
    file_broken: "有文件无法打开，请更换后重试。",
    player_missing: "播放器未就绪，请重新启动 Studio。",
    other: "导出失败，请重试。如仍失败，请将以下信息发送给我们。",
  } as Record<string, string>,
};
const EN: typeof ZH = {
  share: "Share",
  tip: "Publish or export",
  cover: "Change cover",
  pick: "Choose the cover",
  ownCover: "From your computer",
  back: "Back",
  title: "Title",
  series: "Series title",
  episode: (n) => `Title of ${n || "this episode"}`,
  line: "Tagline",
  noLine: "One sentence that makes people want to play",
  start: "Start watching",
  ai: { generated: "Made with AI", assisted: "AI-assisted" },
  close: "Close",
  half: (name, n) => `${name}: ${n} ${n === 1 ? "text is" : "texts are"} not translated and will be shown in the original`,
  since: (name, n) =>
    `${name}: ${n} ${n === 1 ? "line has" : "lines have"} changed since the translation. Translate again in Story settings`,
  ready: "Ready to share, every scene is done",
  lacking: (n, first) => `${n} ${n === 1 ? "part" : "parts"} not finished: ${first}`,
  goOn: "Show",
  fill: "Complete",
  stuck: (name) => `Not ready: viewers would get stuck at “${name}”`,
  whole: "The whole story",
  what: {
    unwritten: () => "not written yet",
    option: (n) => `${n} ${n === 1 ? "option has" : "options have"} no text`,
    pictures: () => "no pictures",
    picture: (n) => `${n} ${n === 1 ? "picture" : "pictures"} not drawn`,
    clip: () => "its video is gone",
    cut: () => "its cut is out of date and is not shown",
    voice: (n) => `${n} ${n === 1 ? "line" : "lines"} without a voice`,
    sound: (n) => `${n} missing ${n === 1 ? "sound" : "sounds"}`,
    music: (n) => `${n} missing ${n === 1 ? "piece" : "pieces"} of music`,
  },
  file: "Offline copy",
  fileWhat: "A ZIP that plays in any browser and can be opened in Studio again.",
  phoneWhat: "Scan a code on the same Wi-Fi.",
  filmWhat: "Pick an ending and export its whole path as one video.",
  make: "Export",
  again: "Export again",
  about: (bytes, time) => `About ${bytes}, ${time}`,
  soon: "a few seconds",
  seconds: (n) => `about ${n} seconds`,
  minutes: (n) => `about ${n} ${n === 1 ? "minute" : "minutes"}`,
  making: (percent) => `${percent}% done`,
  left: (time) => `${time} left`,
  writing: "Packing the file…",
  stop: "Stop",
  stopped: "Stopped. What is done is kept, and the next export continues from there.",
  made: (bytes) => `Done, ${bytes}`,
  old: "Exported before your latest changes, so they are not in it.",
  reveal: "Show in Finder",
  save: "Save to Downloads",
  copy: "Copy file path",
  copied: "Copied",
  phone: "Play on a phone",
  getting: "Getting it ready for the phone",
  steps: [
    "Connect the phone to the same Wi-Fi as this computer",
    "Scan this code with the phone’s camera",
    "Tap “Start watching” on the phone",
  ],
  waiting: "Waiting for a phone…",
  opened: (n) => `Open on ${n} ${n === 1 ? "phone" : "phones"}`,
  until: "The address stops working when you close this window.",
  trouble: "Cannot open it? Check that the phone is on the same Wi-Fi. If the computer asks about incoming connections, allow them.",
  here: "In this demo only this computer can open the address. When the Studio is started with pominis/start.sh, a phone can too.",
  done: "Stop",
  film: "Export a video",
  code: "Show the code",
  choose: "Choose an ending",
  ending: "Choose what to export",
  clip: "15 seconds, up to the first choice",
  clipLong: "about 15 seconds",
  clipHow: (title, url) => `For new viewers. Ends on “${title}”${url ? ` and ${url}` : ""}`,
  video: "Export a video",
  draft: "Export a CapCut draft",
  other: (n) => `Another path (${n} in all)`,
  straight: "No choices",
  building: "Preparing this path…",
  cutIn: "You have already edited the film of this path.",
  keepCut: "Open my cut",
  cutAnew: "Start over from the story",
  by: (name) => `By ${name}`,
  name: "Your name",
  noName: "Shown on the cover and at the end",
  remix: "Allow others to create endings",
  tool: "Say “Made with Pominis Studio” at the end",
  along: (all) =>
    `${
      all.length > 1 ? `Episodes ${all[0].number} to ${all.at(-1)!.number} go` : `Episode ${all[0].number}, “${all[0].title}”, goes`
    } along`,
  url: "Where to play it",
  noUrl: "Leave empty until there is an address",
  urlHow: "The end then has “Send to a friend” and a line that leads back here.",
  urlWrong: "Enter an address, such as https://example.com/story",
  theirs: (name) => `This is ${name}’s story. Change something, and you can publish it under your own name.`,
  from: (title, name) => `Changed from “${title}”${name ? ` by ${name}` : ""}. The cover and the endings say so.`,
  closed: (name) =>
    `Not ready: ${name} has not agreed to changes. Ask ${name} to turn on “Allow others to create endings” and send you the story again.`,
  see: (where) => `Go to “${where}”`,
  wrong: {
    no_ffmpeg: "ffmpeg is not on this computer, so pictures and sounds cannot be packed. Install it and try again.",
    "sign-in": "Sign in to do this.",
    no_wifi: "No Wi-Fi found. Connect this computer to Wi-Fi and try again.",
    disk_full: "The disk is full. Free up some space and try again.",
    story_open: "A path in the story leads nowhere. Connect it first.",
    closed: "The original author has not agreed to changes.",
    file_broken: "One file cannot be read. Replace it and try again.",
    player_missing: "The player is not ready. Please restart the Studio.",
    other: "Export failed. Try again. If it still fails, send us the line below.",
  },
};
export type Share = typeof ZH;
const words = (): Share => told("share", ZH, EN);
const lasting = (seconds: number) => {
  const w = words();
  return seconds <= 5 ? w.soon : seconds < 90 ? w.seconds(Math.ceil(seconds / 5) * 5) : w.minutes(Math.round(seconds / 60));
};
const nameOf = (tag: string) => {
  try {
    const one = new Intl.DisplayNames([tag], { type: "language" }).of(tag.split("-")[0]) ?? tag;
    return one.charAt(0).toLocaleUpperCase(tag) + one.slice(1);
  } catch {
    return tag;
  }
};

type Said = string | Record<string, string>;
/** The words in the language the Studio is shown in, when the story has it, else in its own; and which one that is. */
const tagOf = (story: Story, value: Said | undefined) => {
  const own = story.languages.default;
  const mine = activeLocale().split("-")[0];
  return typeof value === "object" ? Object.keys(value).find((tag) => tag.toLowerCase().split("-")[0] === mine) ?? own : own;
};
const read = (story: Story, value: Said | undefined) => (typeof value === "object" ? value[tagOf(story, value)] ?? "" : value ?? "");

const at = (id: string, what = "") => `projects/${encodeURIComponent(id)}/share${what}`;
const change = (id: string, ops: Op[]) => saving(changed(id, ops));
async function changed(id: string, ops: Op[]) {
  if (shown.doc?.story) {
    shown.doc.edit(ops);
    await shown.doc.flush();
    return;
  } // so that ⌘Z takes it back
  const story = `projects/${encodeURIComponent(id)}/story`;
  const now: any = await api(id).get(story);
  const said: any = await api(id).post(`${story}/apply`, { expectedRevision: now.revision, operations: ops });
  if (said?.refused) throw new Error(said.refused.message);
}

/** What somebody types for an address, as the format has it; "" for none, null when it is none. */
function addressOf(typed: string): string | null {
  const text = typed.trim();
  if (!text) return "";
  try {
    const { href } = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d/.test(text) ? text : `https://${text}`);
    return isAddress(href) && href.includes(".") ? href : null;
  } catch {
    return null;
  }
}
/**
 * Whose it is, and what others may do with it. Asked for once: name and answer are there for the next story. Where it can be played is asked only where there is no
 * community to publish it on: published there, its page is known (share.mjs `home`).
 */
function Whose({
  id,
  story,
  maker,
  onChange,
}: {
  id: string;
  story: Story;
  maker: Maker;
  /** Seen at once; the server's word comes after it. */ onChange(ops: Op[], now: Partial<Maker>): void;
}) {
  const w = words();
  const [wrong, setWrong] = useState(false);
  const { remix } = maker;
  const author = story.credits?.author as Said | undefined;
  const keep = (what: object) =>
    void api(id)
      .post(at(id, "/maker"), what)
      .catch(() => {});
  return (
    <div className="pof-sh-whose" data-testid="share-whose">
      <label>
        <span>{w.name}</span>
        <Words
          className="is-line-one"
          label={w.name}
          empty={w.noName}
          most={80}
          value={maker.author}
          onSave={(next) => {
            keep({ name: next });
            onChange(
              [
                {
                  op: "setField",
                  field: "credits.author",
                  value: next ? (typeof author === "object" ? { ...author, [story.languages.default]: next } : next) : null,
                } as Op,
              ],
              { author: next },
            );
          }}
        />
      </label>
      <div className="is-switch" data-testid="share-remix">
        <span>{w.remix}</span>
        <SettingsSwitch
          label={w.remix}
          checked={remix}
          onChange={(on) => {
            keep({ remix: on });
            onChange([{ op: "setField", field: "credits.remix", value: on } as Op], { remix: on });
          }}
        />
      </div>
      <div className="is-switch" data-testid="share-tool">
        <span>{w.tool}</span>
        <SettingsSwitch
          label={w.tool}
          checked={maker.tool}
          onChange={(on) => {
            keep({ tool: on });
            onChange([], { tool: on });
          }}
        />
      </div>
      {!BRAND.community && (
        <>
          <label>
            <span>{w.url}</span>
            <Words
              className="is-line-one"
              label={w.url}
              empty={w.noUrl}
              most={500}
              value={maker.url}
              onSave={(next) => {
                const url = addressOf(next);
                setWrong(url === null);
                if (url !== null) onChange([{ op: "setField", field: "url", value: url || null } as Op], { url });
              }}
            />
          </label>
          {(wrong || maker.url) && (
            <small role={wrong ? "alert" : undefined} data-wrong={wrong || undefined}>
              {wrong ? w.urlWrong : w.urlHow}
            </small>
          )}
        </>
      )}
      {maker.from && <p>{w.from(maker.from.title, maker.from.author)}</p>}
    </div>
  );
}
/** Words that are changed where they stand: Enter or leaving takes them over, Escape does not. */
function Words({
  value,
  label,
  empty,
  most,
  lines = 1,
  className,
  onSave,
}: {
  value: string;
  label: string;
  empty?: string;
  most: number;
  lines?: number;
  className: string;
  onSave(next: string): void;
}) {
  const [text, setText] = useState(value);
  const box = useRef<HTMLTextAreaElement>(null);
  const leave = useRef(false);
  useEffect(() => setText(value), [value]);
  const done = () => {
    const next = text.replace(/\s+/g, " ").trim();
    if (leave.current || next === value || (!next && !empty)) {
      leave.current = false;
      setText(value);
      return;
    }
    onSave(next);
  };
  const key = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      box.current?.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      leave.current = true;
      box.current?.blur();
    }
  };
  return (
    <textarea
      ref={box}
      rows={lines}
      className={className}
      aria-label={label}
      title={label}
      placeholder={empty}
      maxLength={most}
      value={text}
      spellCheck={false}
      onChange={(event) => setText(event.target.value)}
      onBlur={done}
      onKeyDown={key}
    />
  );
}
function Bar({ job, onStop, text }: { job: Job; onStop(): void; text?: string }) {
  const w = words();
  const part = job.writing ? 1 : job.of ? job.done / job.of : 0;
  const percent = Math.min(99, Math.floor(part * 100));
  return (
    <div className="pof-sh-bar" data-testid="share-bar">
      <i role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <b style={{ width: `${Math.max(2, percent)}%` }} />
      </i>
      <p>
        <span>
          {job.writing
            ? w.writing
            : [text, w.making(percent), job.seconds ? w.left(lasting(job.seconds)) : ""]
                .filter(Boolean)
                .join(by({ zh: "，", en: ", ", ja: "、" }))}
        </span>
        <CardButton data-testid="share-stop" onClick={onStop}>
          {w.stop}
        </CardButton>
      </p>
    </div>
  );
}
/** The code, black on white with the white edge it needs. */
function Code({ squares }: { squares: string[] }) {
  const n = squares.length + 8;
  const d = squares.flatMap((row, y) => [...row].flatMap((one, x) => (one === "1" ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join("");
  return (
    <svg className="pof-sh-code" viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label="QR">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

/** What a new story is called (pominis/page/FirstPage.tsx `untitled`): no name to go out with. */
const NEW = /^(未命名的故事|Untitled story|無題のストーリー|제목 없는 스토리|Historia sin título)?( \d+)?$/;

/** The way to an ending as an ordinary film: laid out as a time line, and OpenFilm's export window opens on it. */
const CLIP = "to-choice"; // no node is called so
function Film({ id, story, url, onDone }: { id: string; story: Story; url: string; onDone(): void }) {
  const w = words();
  const [ending, setEnding] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [cut, setCut] = useState<{ folder: string; to: "video" | "draft" } | null>(null);
  const ways = useMemo(() => {
    const by = new Map<string, { key: string; seconds: number; picks: string[] }[]>();
    for (const { key, endingId, seconds } of enumerateRoutes(story, {}).routes) {
      const picks = (routeSteps(story, key) ?? []).flatMap(({ node, option }) => {
        const one = story.nodes[node] as { options?: { id: string; label: Said }[] };
        const label = option && one.options?.find((it) => it.id === option)?.label;
        return label ? [read(story, label)] : [];
      });
      by.set(endingId, [...(by.get(endingId) ?? []), { key, seconds: seconds ?? 0, picks }]);
    }
    for (const all of by.values()) all.sort((a, b) => a.seconds - b.seconds);
    return by;
  }, [story]);
  const asks = [...ways.values()].flat().every((one) => one.picks.length > 0);
  const chosen = ending ?? [...ways.keys()][0];
  const clip = chosen === CLIP;
  const list = clip ? [...ways.values()][0].slice(0, 1) : ways.get(chosen) ?? [];
  const way = list[turn % Math.max(1, list.length)];
  const go = async (to: "video" | "draft", more: object = {}) => {
    setBusy(true);
    try {
      const said = (await api(id).post(`projects/${encodeURIComponent(id)}/story/way`, {
        route: way.key,
        lang: activeLocale(),
        ...(clip ? { clip: true } : {}),
        ...more,
      })) as { folder: string; cut?: boolean; refused?: { message: string } };
      if (said.refused) throw new Error(said.refused.message);
      if (said.cut) {
        setCut({ folder: said.folder, to });
        return;
      }
      onDone();
      await toFilm(id, said.folder, to);
    } catch (error) {
      toast((error as Error).message, { error: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pof-sh-film" data-testid="share-film">
      <h3>{w.ending}</h3>
      <ul>
        {asks && (
          <li>
            <button
              type="button"
              aria-pressed={clip}
              data-testid="way-clip"
              onClick={() => {
                setEnding(CLIP);
                setTurn(0);
                setCut(null);
              }}
            >
              <b>{w.clip}</b>
              <i>{w.clipLong}</i>
              <span>
                {w.clipHow(read(story, story.episode.title as Said), url.replace(/^https:\/\/(?:www\.)?/, "").replace(/\/$/, ""))}
              </span>
            </button>
          </li>
        )}
        {[...ways].map(([node, all]) => {
          const mine = node === chosen;
          const one = mine ? way : all[0];
          return (
            <li key={node}>
              <button
                type="button"
                aria-pressed={mine}
                data-testid={`way-${node}`}
                onClick={() => {
                  setEnding(node);
                  setTurn(0);
                  setCut(null);
                }}
              >
                <b>{read(story, story.nodes[node].title as Said) || node.toUpperCase()}</b>
                <i>{lasting(one.seconds)}</i>
                <span>{one.picks.join(" → ") || w.straight}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {cut ? (
        <CardActions>
          <span>{w.cutIn}</span>
          <CardButton data-testid="way-anew" onClick={() => void go(cut.to, { anew: true })}>
            {w.cutAnew}
          </CardButton>
          <CardButton
            weight="primary"
            data-testid="way-keep"
            onClick={() => {
              onDone();
              void toFilm(id, cut.folder, cut.to);
            }}
          >
            {w.keepCut}
          </CardButton>
        </CardActions>
      ) : (
        <CardActions>
          {list.length > 1 && (
            <CardButton data-testid="way-other" disabled={busy} onClick={() => setTurn((n) => n + 1)}>
              {w.other(list.length)}
            </CardButton>
          )}
          <span role="status">{busy ? w.building : ""}</span>
          {/* a draft has pieces with a transparent background in it, which only the Studio on one's own computer makes */}
          <CardButton disabled={online() || busy || !way} data-testid="way-draft" onClick={() => void go("draft")}>
            {online() ? `${w.draft} · ${inDesktop()}` : w.draft}
          </CardButton>
          <CardButton weight="primary" disabled={busy || !way} data-testid="way-video" onClick={() => void go("video")}>
            {w.video}
          </CardButton>
        </CardActions>
      )}
    </div>
  );
}

/** The code for the telephone comes below the rest: in a small window it is brought into sight. */
const intoSight = (one: HTMLElement | null) => one?.scrollIntoView({ block: "center" });

function Window({ id, story, onClose }: { id: string; story: Story; onClose(): void }) {
  const w = words();
  const [look, setLook] = useState<Look | null>(null);
  const [now, setNow] = useState<Now>({ job: null, phone: null });
  const [picking, setPicking] = useState(false);
  const [filming, setFilming] = useState(false);
  const [said, setSaid] = useState<Failure | null>(null);
  const phoneOn = now.phone !== null;
  const files = useProject(id)?.files;
  const { all: list, cover } = useMemo(
    () => fronts(story, (item) => (files?.find((one) => one.path === item) as { durationMs?: number } | undefined)?.durationMs),
    [story, files],
  );
  const own_ = useRef<HTMLInputElement>(null);
  const choose = async (one: Front | File) => {
    setPicking(false);
    try {
      await change(id, [{ op: "setCover", cover: await taken(id, one) } as Op]);
    } catch (error) {
      toast((error as Error).message, { error: true });
    }
  };
  const wide = story.episode.aspect === "16:9";
  const { series, episode } = story;
  const title = read(story, episode.title as Said);
  const name = read(story, series?.title as Said);
  const own = name && name !== title;
  const number =
    episode.number === undefined
      ? ""
      : by({
          zh: `第${episode.number}集`,
          en: `Episode ${episode.number}`,
          ja: `第 ${episode.number} 話`,
          ko: `${episode.number}화`,
          es: `Episodio ${episode.number}`,
        });
  const line = read(story, episode.synopsis as Said);
  const readAll = useRef(0);
  const [typed, setTyped] = useState<Partial<Maker>>({});
  const maker = look && { ...look.maker, ...typed };
  const again = async () => {
    const mine = (readAll.current += 1);
    try {
      const next = (await api(id).get(at(id))) as Look;
      if (mine === readAll.current) {
        setLook(next);
        setTyped({});
        setNow({ job: next.job, phone: next.phone });
      }
    } catch (error) {
      setSaid({ code: "other", detail: String((error as Error).message) });
    }
  };
  useEffect(
    () => () =>
      void fetch(`/api/plugins/${OWNER}/${at(id, "/closed")}`, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: "{}",
      }).catch(() => {}),
    [id],
  );
  useEffect(() => {
    const soon = setTimeout(() => void again(), look ? 400 : 0);
    return () => clearTimeout(soon);
  }, [id, story]);
  useEffect(() => {
    let soon: ReturnType<typeof setTimeout>;
    const stop = projectEvents(id, (event: { type: string }) => {
      if (event.type === "files") {
        clearTimeout(soon);
        soon = setTimeout(() => void again(), 1200);
      }
    });
    return () => {
      clearTimeout(soon);
      stop();
    };
  }, [id]); // a picture that has come meanwhile
  // how far it is; the telephone's server stays only while this is asked for
  const making = now.job?.state === "making";
  const made = now.job?.state === "made";
  useEffect(() => void (made && dispatchEvent(new CustomEvent("pominis:did", { detail: "save" }))), [made]);
  const was = useRef(making);
  useEffect(() => {
    const tick = setInterval(() => void (api(id).get(at(id, "/now")) as Promise<Now>).then(setNow, () => {}), making ? 300 : 1500);
    return () => clearInterval(tick);
  }, [id, making]);
  useEffect(() => {
    if (was.current && !making) void again();
    was.current = making;
  }, [making]);
  const act = async (what: string, body: unknown = {}) => {
    setSaid(null);
    try {
      const answer: any = await api(id).post(at(id, what), body);
      if (answer?.refused) setSaid({ code: answer.refused.code });
      else if (answer?.job) setNow((one) => ({ ...one, job: answer.job }));
    } catch (error) {
      // a visitor online has been asked to sign in just now: that is the reason, and no fault
      if ((window as { openfilmWeb?: { guest?: boolean } }).openfilmWeb?.guest) return setSaid({ code: "sign-in" });
      setSaid({ code: "other", detail: String((error as Error).message) });
    }
  };
  const make = (what: "file" | "phone") => saved().then(() => act("/make", { for: what }));
  const save = (path: string) =>
    Object.assign(document.createElement("a"), {
      href: `/api/plugins/${OWNER}/${at(id, "/file")}`,
      download: path.split("/").at(-1)!,
    }).click();
  const put = (field: string, value: Said | undefined, next: string) =>
    void change(id, [
      { op: "setField", field, value: next ? (typeof value === "object" ? { ...value, [tagOf(story, value)]: next } : next) : null } as Op,
    ]).catch((error: Error) => toast(error.message, { error: true }));
  const lead = (scene: string | null) => {
    onClose();
    setWhere(id, scene ? { place: "scene", node: scene, picture: null } : { place: "story", node: null });
    goTo(scene ? { level: "scene", scene } : { level: "story" });
    dispatchEvent(new CustomEvent("pominis:tab", { detail: "story" }));
  };
  /** To the list of all that is still open, on the board. */
  const toChecks = () => {
    onClose();
    setWhere(id, { place: "story", node: null });
    wantChecks();
    goTo({ level: "story" });
    dispatchEvent(new CustomEvent("pominis:tab", { detail: "story" }));
    dispatchEvent(new Event("pominis:list"));
  };
  const job = now.job;
  const failed = said ?? (job?.state === "failed" ? job.error : null);
  const file = look?.file ?? null;
  /** Online a file one has asked for goes to the downloads by itself as soon as it is made. */
  const asked = useRef(false);
  const ready = online() && !making && file && !file.changed ? file.path : null;
  useEffect(() => {
    if (!asked.current || !ready) return;
    asked.current = false;
    save(ready);
  }, [ready]);
  const stuck = look?.stuck ?? [];
  const missing = look?.missing ?? [];
  const closed = look?.maker.closed ?? null;
  const can = look !== null && !stuck.length && !closed;
  const rows = [...new Map(missing.map((one) => [one.scene ?? "", one])).keys()].map((scene) => ({
    scene: scene || null,
    name: (scene && read(story, story.nodes[scene]?.title as Said)) || missing.find((one) => (one.scene ?? "") === scene)!.name || w.whole,
    what: missing
      .filter((one) => (one.scene ?? "") === scene)
      .map((one) => w.what[one.what](one.count))
      .join(by({ zh: "、", en: ", ", ja: "、" })),
  }));
  /** Only what is not translated is said. */ const half = (look?.languages ?? []).filter((one) => one.missing || one.old);
  const card = (Sign: typeof FileDown, head: string, what: string, rest: ReactNode, test: string) => (
    <div data-testid={test}>
      <Card icon={<Sign size={16} aria-hidden />} title={head}>
        <small>{what}</small>
        {rest}
      </Card>
    </div>
  );
  /** A page further in, as in their settings: the way back stands before its name, and Escape goes it, too. */
  const further = picking ? w.pick : filming ? w.film : null;
  const back = () => (setPicking(false), setFilming(false));
  /** Under a wide cover, else beside a tall one. */
  const whose = (
    <>
      {maker?.own && (
        <Whose
          id={id}
          story={story}
          maker={maker}
          onChange={(ops, now) => {
            setTyped((one) => ({ ...one, ...now }));
            if (!ops.length) return;
            void change(id, ops).catch((error: Error) => {
              toast(error.message, { error: true });
              void again();
            });
          }}
        />
      )}
      {look && look.next.length > 0 && (
        <div className="pof-sh-whose" data-testid="share-along">
          <div className="is-switch">
            <span>{w.along(look.next)}</span>
            <SettingsSwitch
              label={w.along(look.next)}
              checked={!look.alone}
              onChange={(on) => void act("/alone", { on: !on }).then(again)}
            />
          </div>
        </div>
      )}
    </>
  );
  return (
    <LargeDialog label={w.share} closeLabel={w.close} onClose={onClose} onEscape={() => further !== null && (back(), true)}>
      <LargeDialogPage
        pageKey={further ?? "share"}
        title={
          further === null ? (
            w.share
          ) : (
            <span className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="share-back"
                aria-label={w.back}
                onClick={back}
                className="-ml-2 flex items-center gap-0.5 rounded-[8px] px-2 py-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
              >
                <ChevronLeft size={20} aria-hidden />
                {w.share}
              </button>
              <span className="text-[var(--text-faint)]">/</span>
              {further}
            </span>
          )
        }
      >
        <div
          className="pof-share"
          data-testid="share"
          data-wide={wide || undefined}
          onMouseDownCapture={(event) => {
            /* a field that is left while a button is pressed grows or shrinks, the button moves away under the hand, and the press is lost: it is left when the press has arrived */
            const field = document.activeElement;
            if (/^(TEXTAREA|INPUT)$/.test(field?.tagName ?? "") && (event.target as Element).closest("button")) event.preventDefault();
          }}
          onClickCapture={(event) => {
            const field = document.activeElement as HTMLElement | null;
            if (/^(TEXTAREA|INPUT)$/.test(field?.tagName ?? "") && (event.target as Element).closest("button")) field!.blur();
          }}
        >
          {filming ? (
            <Film id={id} story={story} url={maker?.url || look?.home || ""} onDone={onClose} />
          ) : picking ? (
            <ul className="pof-sh-pick" data-testid="share-pictures">
              <li>
                <button type="button" className="is-own" data-testid="share-own-cover" onClick={() => own_.current?.click()}>
                  <ImageUp size={18} aria-hidden /> {w.ownCover}
                </button>
                <input
                  ref={own_}
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    const [chosen] = event.target.files ?? [];
                    event.target.value = "";
                    if (chosen) void choose(chosen);
                  }}
                />
              </li>
              {list.map((one) => (
                <li key={`${one.item} ${one.ms ?? ""}`}>
                  <button
                    type="button"
                    aria-pressed={one.item === cover?.item && one.ms === cover.ms}
                    aria-label={w.cover}
                    onClick={() => void choose(one)}
                  >
                    <img
                      src={small(id, one, 320)}
                      alt=""
                      loading="lazy"
                      onError={(event) => {
                        (event.currentTarget.closest("li") as HTMLElement).hidden = true;
                      }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className="pof-sh-first">
                <div className="pof-sh-cover">
                  <figure>
                    {cover && (
                      <img
                        key={`${cover.item} ${cover.ms ?? ""}`}
                        src={small(id, cover, 480)}
                        alt=""
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                        }}
                      />
                    )}
                    <figcaption aria-hidden>
                      <b>{own ? name : title}</b>
                      {own && <span>{[number, title].filter(Boolean).join(" · ")}</span>}
                      {line && <span>{line}</span>}
                      {look && maker && (maker.author || look.ai) && (
                        <small>{[maker.author && w.by(maker.author), look.ai && w.ai[look.ai]].filter(Boolean).join(" · ")}</small>
                      )}
                      <i>{w.start}</i>
                    </figcaption>
                    <button type="button" data-testid="share-cover" onClick={() => setPicking(true)}>
                      {w.cover}
                    </button>
                  </figure>
                  {wide && whose}
                </div>
                <div>
                  {own && (
                    <Words
                      className="is-title"
                      label={w.series}
                      most={80}
                      value={name}
                      onSave={(next) => put("series.title", series!.title as Said, next)}
                    />
                  )}
                  <Words
                    className={own ? "is-second" : "is-title"}
                    label={own ? w.episode(number) : w.title}
                    most={80}
                    value={title}
                    onSave={(next) => put("episode.title", episode.title as Said, next)}
                  />
                  <Words
                    className="is-line"
                    lines={3}
                    label={w.line}
                    empty={w.noLine}
                    most={200}
                    value={line}
                    onSave={(next) => put("episode.synopsis", episode.synopsis as Said, next)}
                  />
                  {!wide && whose}
                  {look && (closed || stuck.length > 0 || rows.length > 0) && (
                    <div
                      className="pof-sh-truth"
                      role="status"
                      data-testid="share-truth"
                      data-tone={stuck.length || closed ? "stop" : "some"}
                    >
                      <p>
                        {closed
                          ? w.closed(closed)
                          : stuck.length
                          ? w.stuck(stuck[0].name)
                          : w.lacking(rows.length, `${rows[0].name} · ${rows[0].what}`)}
                      </p>
                      {!closed && (
                        <button type="button" data-testid="share-go-on" onClick={() => (stuck.length ? toChecks() : lead(rows[0].scene))}>
                          {stuck.length ? w.goOn : w.fill}
                        </button>
                      )}
                    </div>
                  )}
                  {half.length > 0 && (
                    <p className="pof-sh-tongues">
                      {half.map((one) => (
                        <span key={one.tag}>{one.missing ? w.half(nameOf(one.tag), one.missing) : w.since(nameOf(one.tag), one.old)}</span>
                      ))}
                    </p>
                  )}
                  {maker && !maker.own && (
                    <p className="pof-sh-theirs" data-testid="share-whose">
                      {w.theirs(maker.author)}
                    </p>
                  )}
                  {BRAND.community && maker?.own && !phoneOn && (
                    <Publish
                      id={id}
                      can={can}
                      open={maker.from ? null : maker.remix}
                      turn={look}
                      unnamed={NEW.test(own ? name : title)}
                      onNamed={() => void again()}
                      onNext={
                        maker.from
                          ? null
                          : () => {
                              onClose();
                              dispatchEvent(new CustomEvent("pominis:next", { detail: { project: id, say: "" } }));
                            }
                      }
                    />
                  )}
                </div>
              </div>
              {phoneOn ? (
                <div data-testid="share-phone-on" ref={intoSight}>
                  <Card title={w.phone}>
                    <div className="pof-sh-phone">
                      <Code squares={now.phone!.squares} />
                      <div>
                        <ol>
                          {w.steps.map((one) => (
                            <li key={one}>{one}</li>
                          ))}
                        </ol>
                        <p role="status" data-open={now.phone!.seen > 0 || undefined}>
                          {now.phone!.seen ? w.opened(now.phone!.seen) : w.waiting}
                        </p>
                        <small>{now.phone!.here ? w.here : now.phone!.seen ? w.until : w.trouble}</small>
                        <CardButton
                          data-testid="share-phone-off"
                          onClick={() => void act("/closed").then(() => setNow((one) => ({ ...one, phone: null })))}
                        >
                          {w.done}
                        </CardButton>
                      </div>
                    </div>
                  </Card>
                </div>
              ) : (
                <div className="pof-sh-ways">
                  {card(
                    FileDown,
                    w.file,
                    w.fileWhat,
                    making && job!.for === "file" ? (
                      <Bar job={job!} onStop={() => void act("/stop")} />
                    ) : (
                      <>
                        {file && !online() && <code title={file.path}>{file.path.split("/").at(-1)}</code>}
                        {file?.changed && <small className="is-old">{w.old}</small>}
                        {!file && job?.for === "file" && job.state === "stopped" && <small>{w.stopped}</small>}
                        <CardActions>
                          <span data-testid={file ? "share-file" : undefined}>
                            {file
                              ? w.made(size(file.bytes))
                              : look && !stuck.length
                              ? w.about(size(look.plan.bytes), lasting(look.plan.seconds))
                              : ""}
                          </span>
                          {file && !file.changed && !online() && (
                            <CardButton
                              data-testid="share-copy"
                              onClick={() =>
                                void navigator.clipboard.writeText(file.path).then(
                                  () => toast(w.copied),
                                  () => {},
                                )
                              }
                            >
                              {w.copy}
                            </CardButton>
                          )}
                          {file && !file.changed ? (
                            <CardButton
                              data-testid={look!.reveal ? "share-reveal" : "share-save"}
                              onClick={() => (look!.reveal ? void act("/reveal") : save(file.path))}
                            >
                              {look!.reveal ? w.reveal : w.save}
                            </CardButton>
                          ) : (
                            <CardButton
                              disabled={!can || making}
                              data-testid="share-make"
                              onClick={() => {
                                asked.current = true;
                                void make("file");
                              }}
                            >
                              {file ? w.again : w.make}
                            </CardButton>
                          )}
                        </CardActions>
                      </>
                    ),
                    "share-way-file",
                  )}
                  {/* a telephone in the same Wi-Fi does not reach a Studio online: there publishing for people with the link does it */}
                  {card(
                    Smartphone,
                    w.phone,
                    w.phoneWhat,
                    making && job!.for === "phone" ? (
                      <Bar job={job!} text={w.getting} onStop={() => void act("/stop")} />
                    ) : (
                      <CardActions>
                        <CardButton disabled={online() || !can || making} data-testid="share-phone" onClick={() => void make("phone")}>
                          {online() ? inDesktop() : w.code}
                        </CardButton>
                      </CardActions>
                    ),
                    "share-way-phone",
                  )}
                  {card(
                    SquarePlay,
                    w.film,
                    w.filmWhat,
                    <CardActions>
                      <CardButton disabled={!can} data-testid="share-to-film" onClick={() => setFilming(true)}>
                        {w.choose}
                      </CardButton>
                    </CardActions>,
                    "share-way-film",
                  )}
                </div>
              )}
              {failed && (
                <p className="pof-sh-wrong" role="alert" data-testid="share-wrong">
                  {w.wrong[failed.code] ?? w.wrong.other}
                  {failed.scene && (
                    <button type="button" onClick={() => lead(failed.scene!)}>
                      {w.see(failed.name ?? "")}
                    </button>
                  )}
                  {failed.detail && <code>{failed.detail}</code>}
                </p>
              )}
            </>
          )}
        </div>
      </LargeDialogPage>
    </LargeDialog>
  );
}

/** The button on the bar, and its window. `bar`: whose button it is, one for each page that may be in front. */
export function Share({ id, story, bar }: { id: string; story: Story | null; bar: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const w = words();
  const there = story !== null;
  // asked for from the list of one's stories (../../../pominis/page/MyStories.tsx)
  useEffect(() => {
    if (!there || sessionStorage.getItem("pominis.share") !== id) return;
    sessionStorage.removeItem("pominis.share");
    setOpen(true);
  }, [there, id]);
  useTopBar(
    bar,
    useMemo(
      () =>
        there
          ? [
              {
                id: "share",
                text: w.share,
                label: w.tip,
                onClick: () => {
                  void shown.doc?.flush();
                  setOpen(true);
                },
              },
            ]
          : [],
      [there, w],
    ),
  );
  void t;
  useEffect(() => {
    if (open) void keepCuts(id, [], true); // what goes out is as it was cut: that begins while one still reads
  }, [open, id]);
  return open && story ? (
    <Window
      id={id}
      story={story}
      onClose={() => {
        setOpen(false);
        dispatchEvent(new Event("pominis:shared"));
        document.querySelector<HTMLElement>('[data-plugin-tool$=":share"]')?.focus();
      }}
    />
  ) : null;
}
