/**
 * Cut list: a list of cuts pasted into a scene, or into many (../cutlist.mjs). Each line is shown as it is understood, with the picture it begins with;
 * one press lays them on the time lines and exports the scenes one after the other, and then they are what a viewer sees. It opens with the table of
 * the scene as it is, which can be taken out to any sheet and come back changed.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "openfilm/studio";
import { useTopBar } from "openfilm/studio/react";
import { CardButton, LargeDialog, LargeDialogPage } from "openfilm/studio/ui";
import { api } from "./host.ts";
import { activeLocale } from "./i18n.ts";
import { told } from "./words.ts";

type Wrong = "take" | "time" | "order" | "end" | "scene";
interface Row {
  row: number;
  take: string;
  path: string | null;
  from: number | null;
  to: number | null;
  wrong?: Wrong;
  said?: string;
  long?: number;
}
interface Found {
  scenes: { id: string | null; name: string; seconds: number; rows: Row[] }[];
  wrong: number;
}
interface Job {
  state: "making" | "made" | "stopped" | "failed";
  part: number;
  said: string;
}
const EXAMPLE = "take-54, 0, 0.875\ntake-11, 0:00.5, 0:05\ntake-9, 00:00:02:09, 00:00:05:21";
const ZH = {
  title: "剪辑表",
  open: "粘贴剪辑表：每行一个片段，依次为素材、从、到",
  how: "每行一个片段：素材, 从, 到。多场时在行首添加场景名称。支持逗号或制表符分隔，可从 Excel、Numbers 直接粘贴。时间支持 62.5、1:02.5、00:01:02:12（末两位为帧）；「到」留空则至素材结尾。",
  here: "本场",
  all: "所有场景",
  copy: "复制此表",
  copied: "已复制，可粘贴到 Excel 或 Numbers。",
  cuts: (n: number, seconds: string) => `${n} 个片段，${seconds} 秒`,
  fresh: "新场景",
  empty: "在左侧粘贴剪辑表后，此处显示每个片段的起始画面。",
  line: (n: number) => `第 ${n} 行`,
  wrong: {
    take: "无此素材",
    time: "时间格式无效",
    order: "「到」须晚于「从」",
    end: "超出素材长度",
    scene: "未指定场景",
  } as Record<Wrong, string>,
  long: (seconds: string) => `素材长 ${seconds} 秒`,
  slips: (n: number) => `${n} 行需要修改`,
  use: (n: number) => (n > 1 ? `剪辑这 ${n} 场并应用到故事` : "剪辑并应用到故事"),
  replaces: "本场主轨道上的片段将替换为表中内容，其他轨道不变。如需撤销：当前场景按 ⌘Z，其他场景打开后点击上方的「✓」。",
  laying: "正在剪辑…",
  making: (left: number) => `正在导出，剩余 ${left} 场`,
  done: "已完成，观众看到的是此剪辑版。",
  failed: "导出失败",
  close: "关闭",
};
const EN: typeof ZH = {
  title: "Cut list",
  open: "Paste a cut list: one cut a line, take, from, to",
  how: "One cut a line: take, from, to. For several scenes at once, put the scene's name first. Commas or tabs, straight from Excel or Numbers. Times can be 62.5, 1:02.5 or 00:01:02:12 (the last two digits are frames). Leave “to” empty to use the take to its end.",
  here: "This scene",
  all: "All scenes",
  copy: "Copy this list",
  copied: "Copied. You can paste it into Excel or Numbers.",
  cuts: (n, seconds) => `${n} ${n === 1 ? "cut" : "cuts"}, ${seconds} s`,
  fresh: "new scene",
  empty: "Paste a list on the left to see the first picture of each cut here.",
  line: (n) => `Line ${n}`,
  wrong: {
    take: "no take of this name",
    time: "not a valid time",
    order: "“to” is not after “from”",
    end: "longer than the take",
    scene: "no scene named",
  },
  long: (seconds) => `the take is ${seconds} s long`,
  slips: (n) => `${n} ${n === 1 ? "line needs" : "lines need"} a change`,
  use: (n) => (n > 1 ? `Cut these ${n} scenes into the story` : "Cut it into the story"),
  replaces:
    "The clips on the scene's main track are replaced by the list; other tracks stay. To go back: ⌘Z in the scene that is open; open any other and click the ✓ above it.",
  laying: "Cutting…",
  making: (left) => `Exporting, ${left} to go`,
  done: "Done. This is what viewers see.",
  failed: "Export failed",
  close: "Close",
};
export type CutListWords = typeof ZH;
const words = (): CutListWords => told("cutlist", ZH, EN);
const short = (seconds: number) => String(Math.round(seconds * 1000) / 1000);

const NOTHING: never[] = [];
/** `home`: the story's project; `at`: the time line that is open, by its page and its scene. There it has a button on OpenFilm's bar; ⌘K opens it on the board, too. */
export function CutList({ home, at = null }: { home: string; at?: { page: string; scene: string } | null }) {
  const w = words();
  const [open, setOpen] = useState(false);
  const there = at !== null;
  useTopBar(
    "story-list",
    useMemo(() => (there ? [{ id: "cut-list", text: w.title, label: w.open, onClick: () => setOpen(true) }] : NOTHING), [w, there]),
  );
  useEffect(() => {
    const show = () => setOpen(true);
    addEventListener("pominis:cutlist", show);
    return () => removeEventListener("pominis:cutlist", show);
  }, []);
  return open ? <Window page={at?.page ?? ""} home={home} scene={at?.scene ?? null} onClose={() => setOpen(false)} /> : null;
}

function Window({ page, home, scene, onClose }: { page: string; home: string; scene: string | null; onClose(): void }) {
  const w = words();
  const at = `projects/${encodeURIComponent(home)}`;
  const [text, setText] = useState("");
  const [all, setAll] = useState(scene === null);
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<string[]>([]);
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const field = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const post = <T,>(what: string, body: unknown) =>
    (api(home).post(`${at}/${what}`, body) as Promise<T & { refused?: { message: string } }>).then((said) => {
      if (said.refused) throw new Error(said.refused.message);
      return said;
    });
  const fault = (error: Error) => void toast(error.message, { error: true });
  const taken = (whole: boolean) => {
    setAll(whole);
    void (api(home).get(`${at}/story/cutlist${whole ? "" : `?scene=${scene}`}`) as Promise<{ text: string }>).then((said) => {
      setText(said.text);
      field.current?.focus();
      field.current?.select(); // a paste takes its place
    }, fault);
  };
  useEffect(() => taken(scene === null), []);
  useEffect(() => {
    let late = false;
    const soon = setTimeout(
      () => void post<Found>("story/cutlist", { text, scene }).then((said) => late || setFound(said), fault),
      text ? 200 : 0,
    );
    return () => {
      late = true;
      clearTimeout(soon);
    };
  }, [text]);
  useEffect(() => {
    void list.current?.querySelector("[data-wrong]")?.scrollIntoView({ block: "nearest" }); // the button counts them, and here they are
  }, [found]);
  const left = asked.filter((id) => jobs[id]?.state === "making" || !jobs[id]);
  const going = busy || left.length > 0;
  useEffect(() => {
    if (busy || !left.length) return;
    const look = async () => {
      const said = (await api(home).get(`${at}/story/cuts`)) as { jobs: Record<string, Job> };
      setJobs(said.jobs);
      if (asked.every((id) => said.jobs[id]?.state === "made")) toast(w.done);
    };
    const tick = setInterval(() => void look().catch(() => {}), 600);
    return () => clearInterval(tick);
  }, [busy, left.length, asked]);
  const use = async () => {
    setBusy(true);
    setJobs({});
    try {
      const { scenes, ops } = await post<{ scenes: string[]; ops: unknown[] | null }>("story/cutlist/lay", { text, scene });
      // the one that is open is changed by the page that shows it, so that ⌘Z there knows it
      const no = ops?.length
        ? await (window as { pominisLay?(page: string, ops: unknown[]): Promise<string | null> }).pominisLay!(page, ops)
        : null;
      if (no) throw new Error(no);
      setFound(await post<Found>("story/cutlist", { text, scene })); // the new ones have their numbers now
      for (const id of scenes) await post(`scenes/${id}/cut/draw`, { lang: activeLocale() });
      setAsked(scenes);
    } catch (error) {
      fault(error as Error);
    }
    setBusy(false);
  };
  const scenes = found?.scenes ?? [];
  const state = (id: string | null) => {
    const job = id !== null && asked.includes(id) ? jobs[id] : null;
    if (!job) return null;
    return job.state === "made" ? "✓" : job.state === "making" ? `${Math.round(job.part * 100)}%` : `${w.failed} ${job.said}`;
  };
  return (
    <LargeDialog label={w.title} closeLabel={w.close} onClose={onClose} focusFirst={field}>
      <LargeDialogPage title={w.title}>
        <div className="pof-list" data-testid="cut-list">
          <p>{w.how}</p>
          <div>
            <section>
              <nav>
                {(scene === null ? [true] : [false, true]).map((whole) => (
                  <button key={String(whole)} type="button" aria-pressed={all === whole} disabled={going} onClick={() => taken(whole)}>
                    {whole ? w.all : w.here}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="cut-list-copy"
                  disabled={!text}
                  onClick={() => void navigator.clipboard.writeText(text).then(() => toast(w.copied), fault)}
                >
                  {w.copy}
                </button>
              </nav>
              <textarea
                ref={field}
                data-testid="cut-list-text"
                aria-label={w.open}
                placeholder={EXAMPLE}
                spellCheck={false}
                readOnly={going}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setAsked(NOTHING);
                }}
              />
            </section>
            <ol ref={list} data-testid="cut-list-found">
              {!scenes.length && <li className="is-empty">{w.empty}</li>}
              {scenes.map((one) => (
                <li key={one.id ?? one.name}>
                  <h3>
                    <b>{one.name || one.id?.toUpperCase()}</b>
                    {!one.id && one.name && <em>{w.fresh}</em>}
                    <span>{w.cuts(one.rows.length, short(one.seconds))}</span>
                    <i role="status">{state(one.id)}</i>
                  </h3>
                  <ul>
                    {one.rows.map((row) => (
                      <li key={row.row} data-wrong={row.wrong}>
                        {row.path && row.from !== null ? (
                          <img
                            loading="lazy"
                            alt=""
                            src={`/api/projects/${encodeURIComponent(home)}/media?what=frame&path=${encodeURIComponent(
                              row.path,
                            )}&ms=${Math.round(row.from * 1000)}&w=160`}
                          />
                        ) : (
                          <s />
                        )}
                        <span>{row.take || w.line(row.row)}</span>
                        <span>
                          {row.wrong
                            ? [w.wrong[row.wrong], row.said, row.long ? w.long(short(row.long)) : ""].filter(Boolean).join(" · ")
                            : `${short(row.from!)} – ${short(row.to!)}`}
                        </span>
                        {!row.wrong && <span>{short(row.to! - row.from!)} s</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
          <footer>
            <small>{w.replaces}</small>
            <CardButton
              data-testid="cut-list-use"
              weight="primary"
              disabled={going || !scenes.length || Boolean(found?.wrong)}
              onClick={() => void use()}
            >
              {busy ? w.laying : left.length ? w.making(left.length) : found?.wrong ? w.slips(found.wrong) : w.use(scenes.length)}
            </CardButton>
          </footer>
        </div>
      </LargeDialogPage>
    </LargeDialog>
  );
}
