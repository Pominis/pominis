/** The languages of a story, in its settings: one more with one press, how much of it there is, and what was changed since (../tongue.mjs). */
import { useCallback, useEffect, useState } from "react";
import { toast } from "openfilm/studio";
import { SettingsItem } from "openfilm/studio/ui";
import type { Story } from "ours:core";
import { shown } from "./document.ts";
import { api } from "./host.ts";
import { tongue } from "./i18n.ts";
import { price, useTurns } from "./turns.ts";
import { told } from "./words.ts";

type Tongue = { tag: string; lines: number; open: number; where: string[] };
type Now = {
  own: string | null;
  tongues: Tongue[];
  job: { tag: string; state: "making" | "made" | "stopped" | "failed"; part: number; said: string } | null;
};
const ZH = {
  head: "语言",
  own: "原文",
  all: "翻译完整",
  open: (n: number) => `${n} 句新增或已修改`,
  more: (n: number) => `翻译 ${n} 句`,
  add: (name: string) => `添加${name}`,
  how: "配音需另行生成。",
  making: (n: number) => `正在翻译 ${n}%`,
  stop: "停止",
  leave: "移除",
  failed: "翻译失败",
  done: (name: string) => `${name}已添加，可在试玩中切换语言。`,
};
const EN: typeof ZH = {
  head: "Languages",
  own: "Original",
  all: "Complete",
  open: (n) => `${n} changed or new`,
  more: (n) => `Translate ${n === 1 ? "it" : `these ${n}`}`,
  add: (name) => `Add ${name}`,
  how: "Voices are generated separately.",
  making: (n) => `Translating ${n}%`,
  stop: "Stop",
  leave: "Remove",
  failed: "Translation failed",
  done: (name) => `${name} is ready. You can switch languages in Play.`,
};

export type TongueWords = typeof ZH;
export function Tongues({ story }: { story: Story }) {
  const w: TongueWords = told("tongues", ZH, EN);
  const id = shown.id;
  const at = id && `projects/${encodeURIComponent(id)}/story/tongues`;
  const [now, setNow] = useState<Now | null>(null);
  const turns = useTurns(id ?? "");
  const look = useCallback(() => {
    if (at) void (api(id!).get(at) as Promise<Now>).then(setNow, () => {});
  }, [at]);
  const making = now?.job?.state === "making";
  useEffect(() => {
    const soon = setTimeout(look, 300);
    return () => clearTimeout(soon);
  }, [look, story]);
  useEffect(() => {
    if (!making) return;
    const tag = now!.job!.tag;
    const tick = setInterval(
      () =>
        void (api(id!).get(at!) as Promise<Now>).then(
          (next) => {
            setNow(next);
            if (next.job?.state === "failed") toast(`${w.failed}: ${next.job.said}`, { error: true });
            else if (next.job?.state === "made") toast(w.done(tongue(tag)));
          },
          () => {},
        ),
      600,
    );
    return () => clearInterval(tick);
  }, [making]);
  const ask = (body: unknown) => {
    if (!at) return;
    void shown.doc
      ?.flush()
      .then(() => api(id!).post(at, body))
      .then(
        (said) => {
          const no = (said as { refused?: { message: string } }).refused;
          if (no) toast(no.message, { error: true });
          look();
        },
        (error: Error) => toast(error.message, { error: true }),
      );
  };
  const own = story.languages.default;
  const there = now?.tongues ?? [];
  const same = (a: string, b: string) => a.split("-")[0].toLowerCase() === b.split("-")[0].toLowerCase();
  const offer = ["en", "zh-CN", "ja", "ko", "es"].filter((tag) => !same(tag, own) && !there.some((one) => same(one.tag, tag)));
  return (
    <div data-testid="tongues">
      <SettingsItem
        title={w.head}
        description={offer.length > 0 || making ? w.how : undefined}
        control={
          making ? (
            <>
              <span role="status">{w.making(Math.round(now!.job!.part * 100))}</span>
              <button type="button" onClick={() => ask({ tag: now!.job!.tag, stop: true })}>
                {w.stop}
              </button>
            </>
          ) : (
            offer.map((tag) => (
              <button key={tag} type="button" data-testid={`tongue-${tag}`} onClick={() => ask({ tag })}>
                {w.add(tongue(tag))}
                {price(turns?.tongue)}
              </button>
            ))
          )
        }
      />
      {[{ tag: own, lines: 0, open: 0 }, ...there].map((one, n) => (
        <SettingsItem
          key={one.tag}
          title={tongue(one.tag)}
          description={<span data-open={one.open || undefined}>{n === 0 ? w.own : one.open ? w.open(one.open) : w.all}</span>}
          control={
            n === 0 || making ? undefined : (
              <>
                {one.open > 0 && (
                  <button type="button" data-testid="tongue-more" onClick={() => ask({ tag: one.tag })}>
                    {w.more(one.open)}
                    {turns?.tongue
                      ? price(Math.max(1, Math.ceil((turns.tongue * one.open) / Math.max(one.open, one.lines + one.open))))
                      : ""}
                  </button>
                )}
                <button type="button" data-testid="tongue-leave" onClick={() => ask({ tag: one.tag, leave: true })}>
                  {w.leave}
                </button>
              </>
            )
          }
        />
      ))}
    </div>
  );
}
