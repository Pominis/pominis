/**
 * Publishing on Pominis, in the Share window, the first way out while there is a community (../../../pominis/community/publish.mjs): the genre, who sees it, what
 * it costs, as the form of the website asks; what it is called, its line, its cover and whether others may write an ending stand above it already.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { CardActions, CardButton } from "openfilm/studio/ui";
import { KIND_NAMES, KINDS, MOST_KINDS } from "../../../pominis/community/genres.mjs";
import { tongueOf } from "../speak.mjs";
import { activeLocale } from "./i18n.ts";
import { saved } from "./saving.ts";
import { told } from "./words.ts";

/** Its page on the website, in the language the Studio is shown in. */
const pageOf = ({ page }: { page: string }) => (tongueOf(activeLocale()) === "zh" ? page.replace(/\/w\/(\w+)$/, "/zh/w/$1") : page);
type Kind = (typeof KINDS)[number];
type Age = "all" | "13" | "16" | "18";
type Job = {
  state: "making" | "made" | "stopped" | "failed";
  step: "pack" | "small" | "send" | "check" | "publish" | "before";
  done: number;
  of: number;
  error: { code: string; said?: string; detail?: string } | null;
  problems: { title: string; text: string }[];
  work: { id: string; state: string } | null;
};
type There = {
  id: string;
  state: "draft" | "public" | "link" | "down";
  kind: Kind[];
  age: Age;
  page: string;
  changed: boolean;
  held: boolean;
  /** Everybody may see how it is made and take it away to change. */ project?: boolean;
  /** In cents. */ price: number | null;
};
type Terms = { free: number; price: number };
/** What may be asked, in cents, as the website says it (works.types.ts `Config.sell`). */
type Sell = { least: number; most: number; episodes: number[]; usual: number; fee: number; share: number };
type Said = {
  signedIn: boolean;
  /** The name of the account has just become the one this person signs with. */ signedNow: boolean;
  job: Job | null;
  work: There | null;
  /** Null: nothing can be sold, or this belongs to somebody else's story. */ sell: Sell | null;
  /** Of an episode: which one, and what is said for all of them. */ series?: {
    n: number;
    terms: Terms | null;
    /** Of the episode before. */ kind: Kind[];
  };
  /** The episodes before it that are out and are renewed with it. */ behind?: number[];
};
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
/** What of a price is its maker's, as the website reckons it (say.ts `givesOf`). */
const givesOf = (price: number, { fee, share }: Sell) => Math.floor((price * (100 - fee) * share) / 10_000);

const ZH = {
  title: "发布到 Pominis",
  signIn: "登录 Pominis",
  kind: "类型",
  who: "可见范围",
  everyone: "所有人",
  link: "仅限链接",
  most: (n: number) => `最多 ${n} 个`,
  price: "价格",
  free: "免费",
  paid: "付费",
  freeTo: ["前", "集免费"] as [string, string],
  usual: "推荐",
  gets: (sum: string) => `每售出一份，你获得 ${sum}`,
  getsEach: (sum: string) => `每售出一集，你获得 ${sum}`,
  behind: (n: string) => `第 ${n} 集`,
  along: "同时更新",
  alone: "保持不变",
  project: "项目",
  only: "仅可播放",
  give: "允许查看并改编，含提示词",
  renew: "发布新版本",
  save: "保存",
  steps: {
    pack: "正在打包…",
    small: "正在生成手机版本…",
    send: "正在上传…",
    check: "正在检查每条路线…",
    publish: "即将完成…",
    before: "正在更新上一集…",
  } as Record<Job["step"], string>,
  stop: "停止",
  up: {
    public: "已发布到 Pominis，所有人可见。",
    link: "已发布到 Pominis，持有链接者均可观看。",
    down: "已下架。",
    draft: "草稿。",
  } as Record<There["state"], string>,
  held: "作品已被平台下架，原因见作品页。",
  changed: "发布后有新的修改，Pominis 上仍为旧版本。",
  see: "查看",
  next: "下一集",
  copy: "复制链接",
  copied: "已复制",
  wrong: {
    "sign-in": "登录已过期，请重新登录。",
    name: "请先在上方填写你的名字。",
    title: "请先为作品命名。",
    theirs: "此故事为他人作品，且未经修改。修改后即可以自己的名义发布，并注明原作者。",
    network: "上传失败，请检查网络后重试。",
    rate_limited: "今日发布次数已达上限，请明天再试。",
    found: "检查发现以下问题：",
    story_open: "故事中有路线未连接，请先连接。",
    closed: "原作者未开放改编。",
    price: "价格超出范围。",
    sold: "大部分视频来自他人正在销售的影片，无法发布。",
    older: "大部分视频来自他人先发布的影片，不可定价，可免费发布。",
    priced: "付费影片不可公开项目。",
    before: "本集已发布，但上一集更新失败。请打开上一集并发布新版本。",
    disk_full: "磁盘空间不足，请清理后重试。",
    no_ffmpeg: "此电脑未安装 ffmpeg，无法打包图片和声音。",
    other: "发布失败，请重试。如仍失败，请将以下信息发送给我们。",
  } as Record<string, string>,
};
const EN: typeof ZH = {
  title: "Publish on Pominis",
  signIn: "Sign in to Pominis",
  kind: "Genre",
  who: "Visibility",
  everyone: "Everyone",
  link: "Link only",
  most: (n) => `Up to ${n}`,
  price: "Price",
  free: "Free",
  paid: "Paid",
  freeTo: ["Free up to episode", ""],
  usual: "Recommended",
  gets: (sum) => `You receive ${sum} for each copy sold`,
  getsEach: (sum) => `You receive ${sum} for each episode sold`,
  behind: (n) => `Episode ${n}`,
  along: "Update with it",
  alone: "Leave as it is",
  project: "Project",
  only: "Play only",
  give: "View and remix, with prompts",
  renew: "Publish the new version",
  save: "Save",
  steps: {
    pack: "Packing…",
    small: "Making the phone version…",
    send: "Uploading…",
    check: "Checking every path…",
    publish: "Almost there…",
    before: "Updating the episode before…",
  },
  stop: "Stop",
  up: {
    public: "On Pominis, for everyone.",
    link: "On Pominis, for people with the link.",
    down: "Taken down.",
    draft: "Draft.",
  },
  held: "Taken down by Pominis. See your stories page for the reason.",
  changed: "Changed since. Pominis still shows the earlier version.",
  see: "See it",
  next: "Next episode",
  copy: "Copy link",
  copied: "Copied",
  wrong: {
    "sign-in": "Your sign-in has expired. Sign in again.",
    name: "Enter your name above first.",
    title: "Give it a title first.",
    theirs:
      "This is somebody else's story, without any changes. Once it is changed you can publish it as yours, with credit to the author.",
    network: "Upload failed. Check your connection and try again.",
    rate_limited: "Daily limit reached. Try again tomorrow.",
    found: "The check found a problem:",
    story_open: "A path in the story leads nowhere. Connect it first.",
    closed: "The original author has not agreed to changes.",
    price: "This price is out of range.",
    sold: "Most of these clips come from a film sold by another creator, so this can’t be published.",
    older: "Most of these clips were published earlier by another creator, so this can’t be priced. It can be published for free.",
    priced: "Paid films can’t share their project.",
    before: "This episode is published, but the one before could not be updated. Open that one and publish its new version.",
    disk_full: "The disk is full. Free up some space and try again.",
    no_ffmpeg: "ffmpeg is not on this computer, so pictures and sounds cannot be packed.",
    other: "Publishing failed. Try again. If it still fails, send us the line below.",
  },
};

export type PublishWords = typeof ZH;
/** How this story stands on Pominis: `not` there, `old` when it has changed since, `there`; null: nobody has said, or there is no community. Read while `on`. */
export function useStanding(id: string, on: boolean): "not" | "old" | "there" | null {
  const [now, set] = useState<"not" | "old" | "there" | null>(null);
  useEffect(() => {
    if (!on) return undefined;
    let gone = false;
    const read = () =>
      void fetch(`/api/pominis/publish/${encodeURIComponent(id)}?lang=${tongueOf(activeLocale())}`)
        .then((res) => (res.ok ? (res.json() as Promise<Said>) : null))
        .then(
          (said) => {
            const work = said?.work;
            if (!gone && said) set(!work || work.state === "draft" || work.state === "down" ? "not" : work.changed ? "old" : "there");
          },
          () => {},
        );
    read();
    window.addEventListener("focus", read);
    window.addEventListener("pominis:shared", read); // its window was shut (share.tsx)
    return () => {
      gone = true;
      window.removeEventListener("focus", read);
      window.removeEventListener("pominis:shared", read);
    };
  }, [id, on]);
  return now;
}
/** `can`: nothing in the story keeps it at home; `open`: others may write an ending, null: that is not for this person to say; `turn`: goes up when the story has changed. */
export function Publish({
  id,
  can,
  open,
  turn,
  unnamed,
  onNamed,
  onNext,
}: {
  id: string;
  can: boolean;
  open: boolean | null;
  turn: unknown;
  /** Its title is still the one every new story has. */ unnamed: boolean;
  onNamed(): void;
  /** On to the next episode; null: nobody goes on from this one here. */ onNext: (() => void) | null;
}) {
  const w = told("publish", ZH, EN);
  const names = KIND_NAMES[tongueOf(activeLocale()) as keyof typeof KIND_NAMES] ?? KIND_NAMES.en;
  const [said, set] = useState<Said | null>(null);
  const [kind, setKind] = useState<Kind[] | null>(null);
  const [who, setWho] = useState<"public" | "link" | null>(null);
  const [project, setProject] = useState<"only" | "give" | null>(null);
  /** Null: as it stands there. */ const [pays, setPays] = useState<{ paid: boolean; sum: string; free: string; each: number } | null>(
    null,
  );
  const [behind, setBehind] = useState(true);
  const [copied, setCopied] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const named = useRef(onNamed);
  named.current = onNamed;
  const at = `/api/pominis/publish/${encodeURIComponent(id)}`;
  const lang = `?lang=${tongueOf(activeLocale())}`;
  const read = useCallback(
    () =>
      fetch(at + lang)
        .then((res) => (res.ok ? (res.json() as Promise<Said>) : null))
        .then(
          (one) => {
            set(one);
            if (one?.signedNow) named.current();
          },
          () => {},
        ),
    [at, lang],
  );
  useEffect(() => void read(), [read, turn]);
  useEffect(() => void (unnamed || setRefused((was) => (was === "title" ? null : was))), [unnamed]);
  useEffect(() => {
    const back = () => void read(); // signed in meanwhile, or changed on the website
    window.addEventListener("focus", back);
    return () => window.removeEventListener("focus", back);
  }, [read]);
  const job = said?.job ?? null;
  const making = job?.state === "making";
  const made = job?.state === "made";
  useEffect(() => void (made && dispatchEvent(new CustomEvent("pominis:did", { detail: "save" }))), [made]);
  useEffect(() => {
    if (!making) return undefined;
    const tick = setInterval(
      () =>
        void fetch(`${at}/now`)
          .then((res) => res.json())
          .then(({ job }: { job: Job }) => {
            if (job?.state === "making") set((one) => one && { ...one, job });
            else void read();
          })
          .catch(() => {}),
      500,
    );
    return () => clearInterval(tick);
  }, [making, at, read]);
  if (!said) return null;

  const work = said.work;
  const kinds = kind ?? work?.kind ?? said.series?.kind ?? [];
  const state = who ?? (work?.state === "link" ? "link" : "public");
  const { sell, series } = said;
  const usual = sell?.usual ?? 50;
  const cost = pays ?? {
    paid: series ? Boolean(series.terms ?? work?.price) : Boolean(work?.price),
    sum: ((work?.price ?? usual) / 100).toFixed(2),
    free: String(series?.terms?.free ?? Math.max(1, (series?.n ?? 1) - 1)), // the first one is free, else this one and what comes after it costs
    each: series?.terms?.price ?? usual,
  };
  const cents = Math.round(Number(cost.sum) * 100);
  const each = sell ? [...new Set([...sell.episodes, ...(series?.terms ? [series.terms.price] : [])])].sort((a, b) => a - b) : [];
  const costs = Boolean(sell) && cost.paid && (!series || series.n > Number(cost.free));
  const right = !sell || !pays?.paid || Boolean(series) || (cents >= sell.least && cents <= sell.most);
  const set_ = (next: Partial<typeof cost>) => setPays({ ...cost, ...next });
  const gives = costs ? "only" : project ?? (work?.project ? "give" : "only"); // off until somebody presses it, and never with a price
  const fresh = !work || work.state === "draft" || work.state === "down" || work.changed;
  const other = Boolean(
    work &&
      ((kind && kind.join() !== work.kind.join()) ||
        (who && who !== work.state) ||
        (project && (project === "give") !== Boolean(work.project)) ||
        pays),
  );
  const post = async (what: string, body: object) => {
    setRefused(null);
    await saved(); // the title one has just typed goes along
    const answer = await fetch(at + what + lang, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then(
      (res) => res.json(),
      () => ({ refused: "network" }),
    );
    if (answer?.refused) setRefused(answer.refused);
    else setPays(null);
    await read();
  };
  const failed = refused ?? (job?.state === "failed" ? job.error?.said ?? job.error?.code ?? "other" : null);
  const choice = <T extends string>(
    name: string,
    all: readonly T[],
    on: (one: T) => boolean,
    press: (one: T) => void,
    word: (one: T) => string,
    note?: string,
  ) => (
    <div className="pof-pub-row" role="group" aria-label={name}>
      <span>{name}</span>
      <div>
        {all.map((one) => (
          <button key={one} type="button" aria-pressed={on(one)} data-testid={`publish-${one}`} onClick={() => press(one)}>
            {word(one)}
          </button>
        ))}
        {note && <small>{note}</small>}
      </div>
    </div>
  );
  return (
    <div data-testid="share-way-publish" className="pof-pub">
      {!said.signedIn ? (
        <CardActions>
          <CardButton
            weight="primary"
            data-testid="publish-sign-in"
            onClick={() => void fetch("/api/providers/openfilm/sign-in", { method: "POST" }).then(read, () => {})}
          >
            {w.signIn}
          </CardButton>
        </CardActions>
      ) : making ? (
        <CardActions>
          <span role="status" data-testid="publish-step">
            {w.steps[job!.step]}
            {["pack", "small"].includes(job!.step) && job!.of > 0 ? ` ${Math.round((job!.done / job!.of) * 100)}%` : ""}
          </span>
          <CardButton onClick={() => void post("/stop", {})}>{w.stop}</CardButton>
        </CardActions>
      ) : (
        <>
          {work && (
            <p className="pof-pub-there" role="status" data-testid="publish-there">
              {work.held ? w.held : w.up[work.state]} {work.changed && !work.held && work.state !== "down" ? w.changed : ""}
            </p>
          )}
          {choice(
            w.kind,
            KINDS,
            (one) => kinds.includes(one),
            (one) => setKind(kinds.includes(one) ? kinds.filter((other) => other !== one) : [...kinds, one].slice(-MOST_KINDS)),
            (one) => names[KINDS.indexOf(one)],
            w.most(MOST_KINDS),
          )}
          {choice(
            w.who,
            ["public", "link"] as const,
            (one) => one === state,
            setWho,
            (one) => (one === "link" ? w.link : w.everyone),
          )}
          {sell && (
            <div className="pof-pub-row is-price" role="group" aria-label={w.price}>
              <span>{w.price}</span>
              <div>
                <button type="button" aria-pressed={!cost.paid} data-testid="publish-free" onClick={() => set_({ paid: false })}>
                  {w.free}
                </button>
                <button type="button" aria-pressed={cost.paid} data-testid="publish-paid" onClick={() => set_({ paid: true })}>
                  {w.paid}
                </button>
                {cost.paid && series && (
                  <label>
                    {w.freeTo[0]}
                    <input
                      inputMode="numeric"
                      maxLength={3}
                      value={cost.free}
                      data-testid="publish-free-to"
                      onChange={({ target }) => set_({ free: target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "") })}
                      onBlur={() => cost.free || set_({ free: "0" })}
                    />
                    {w.freeTo[1]}
                  </label>
                )}
                {cost.paid && !series && (
                  <label>
                    $
                    <input
                      inputMode="decimal"
                      maxLength={5}
                      value={cost.sum}
                      aria-label={w.price}
                      aria-invalid={!right}
                      data-testid="publish-sum"
                      onChange={({ target }) =>
                        set_({
                          sum: target.value
                            .replace(",", ".")
                            .replace(/[^\d.]/g, "")
                            .replace(/^(\d*\.\d{0,2}).*$/, "$1"),
                        })
                      }
                      onBlur={() => cents && set_({ sum: (cents / 100).toFixed(2) })}
                    />
                  </label>
                )}
                {cost.paid && !series && <small>{w.gets(dollars(givesOf(cents || 0, sell)))}</small>}
              </div>
            </div>
          )}
          {sell && cost.paid && series && (
            <div className="pof-pub-row" role="radiogroup" aria-label={w.price}>
              <span />
              <div>
                {each.map((one) => (
                  <button
                    key={one}
                    type="button"
                    role="radio"
                    aria-checked={one === cost.each}
                    aria-pressed={one === cost.each}
                    title={one === sell.usual ? w.usual : undefined}
                    onClick={() => set_({ each: one })}
                  >
                    {dollars(one)}
                  </button>
                ))}
                <small>{w.getsEach(dollars(givesOf(cost.each, sell)))}</small>
              </div>
            </div>
          )}
          {fresh &&
            (said.behind ?? []).length > 0 &&
            choice(
              w.behind(said.behind!.join(" · ")),
              ["along", "alone"] as const,
              (one) => (one === "along") === behind,
              (one) => setBehind(one === "along"),
              (one) => w[one],
            )}
          {open !== null &&
            !costs &&
            choice(
              w.project,
              ["only", "give"] as const,
              (one) => one === gives,
              setProject,
              (one) => w[one],
            )}
          <CardActions>
            {work && !fresh && !other && onNext && (
              <CardButton data-testid="publish-next" onClick={onNext}>
                {w.next}
              </CardButton>
            )}
            {work && !fresh && (
              <CardButton
                onClick={() =>
                  void navigator.clipboard.writeText(pageOf(work)).then(
                    () => setCopied(true),
                    () => {},
                  )
                }
              >
                {copied ? w.copied : w.copy}
              </CardButton>
            )}
            {work && !fresh && !other ? (
              <CardButton weight="primary" data-testid="publish-see" onClick={() => window.open(pageOf(work), "_blank", "noopener")}>
                {w.see}
              </CardButton>
            ) : (
              <CardButton
                weight="primary"
                disabled={!can || !right}
                data-testid="publish-go"
                onClick={() => {
                  if (unnamed && state === "public") {
                    setRefused("title");
                    return document.querySelector<HTMLTextAreaElement>(".pof-sh-first textarea.is-title")?.select();
                  }
                  void post("", {
                    kind: kinds,
                    age: work?.age ?? "13",
                    state,
                    open: open !== false,
                    project: gives === "give",
                    ...(!sell || !pays
                      ? {}
                      : series
                      ? { terms: pays.paid ? { free: Number(pays.free) || 0, price: pays.each } : null }
                      : { price: pays.paid ? cents : 0 }),
                    only: !fresh,
                    alone: !behind,
                  });
                }}
              >
                {!work || work.state === "draft" ? w.title : fresh ? w.renew : w.save}
              </CardButton>
            )}
          </CardActions>
        </>
      )}
      {failed && !making && (
        <div className="pof-sh-wrong" role="alert" data-testid="publish-wrong">
          {w.wrong[failed] ?? w.wrong.other}
          {job?.problems.length ? (
            <ul>
              {job.problems.slice(0, 5).map((one, n) => (
                <li key={n}>
                  <b>{one.title}</b> {one.text}
                </li>
              ))}
            </ul>
          ) : !w.wrong[failed] && job?.error?.detail ? (
            <code>{job.error.detail}</code>
          ) : null}
        </div>
      )}
    </div>
  );
}
