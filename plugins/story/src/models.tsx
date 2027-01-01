/**
 * "Models" in the message box: what writes, draws, films, speaks and makes music, each with what it costs, on one small panel. The lists, the
 * choice and its store are OpenFilm's (its settings and its canvas read the same), so there is one choice and not three; it counts from the
 * next picture on. The writing row holds OpenFilm's own menu of assistants (pominis/page/Writing.tsx puts it there), the panel is its Popover.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { connectService, keyOf, menuGroupsOf, openSettings, type ModelPick } from "openfilm/studio";
import { useProviders } from "openfilm/studio/react";
import { ModelMenu, Popover } from "openfilm/studio/ui";
import { coins } from "../coins.mjs";
import { activeLocale } from "./i18n.ts";
import { by, told } from "./words.ts";

type Kind = "image" | "video" | "tts" | "music";
export type Used = {
  kind: Kind;
  via: string | null;
  model: string;
  name: string;
  by: string;
  price: {
    amount: number;
    unit: "picture" | "second" | "minute" | "piece";
    currency: string;
  } | null;
  /** Pictures: who draws the faces and places, where that is another one than the scenes'. */ faces?: { name: string };
  own: boolean;
  off: boolean;
};
const KINDS: Kind[] = ["image", "video", "tts", "music"];
const WORDS = {
  zh: {
    button: "模型",
    title: "使用的模型",
    write: "写作",
    image: "图片",
    video: "视频",
    tts: "配音",
    music: "音乐",
    none: "未连接",
    off: "已关闭",
    connect: "连接服务",
    free: "本机运行，免费",
    unknown: "价格未公布",
    unit: { picture: "张", second: "秒", minute: "分钟", piece: "段" },
    about: (sum: string, unit: string) => `约 ${sum}/${unit}`,
    fixed: (sum: string, unit: string) => `${sum}/${unit}`,
    others: (names: string[]) => `另已连接 ${names.join("、")}`,
    only: "无其他已连接服务",
    faces: (name: string) => `人物与地点：${name}`,
    change: "更换",
    back: "全部",
    note: "从下一次生成起生效，已生成的内容不变。",
  },
  en: {
    button: "Models",
    title: "Made with",
    write: "Writing",
    image: "Pictures",
    video: "Video",
    tts: "Voices",
    music: "Music",
    none: "Not connected",
    off: "Off",
    connect: "Connect a service",
    free: "on this computer, free",
    unknown: "price not published",
    unit: { picture: "a picture", second: "a second", minute: "a minute", piece: "a piece" },
    about: (sum: string, unit: string) => `about ${sum} ${unit}`,
    fixed: (sum: string, unit: string) => `${sum} ${unit}`,
    others: (names: string[]) => `also connected: ${names.join(", ")}`,
    only: "nothing else connected",
    faces: (name: string) => `people and places: ${name}`,
    change: "Change",
    back: "All",
    note: "Used from the next picture on. What is already made stays.",
  },
};
export type Models = (typeof WORDS)["zh"];
const words = (): Models => told("models", WORDS.zh, WORDS.en);
export const priceIn = (used: Pick<Used, "price" | "own">) => {
  const say = words();
  if (used.own) return say.free;
  if (!used.price) return say.unknown;
  const { amount, unit, currency } = used.price;
  const sum = (of: number, in_: string) => coins(of, in_, activeLocale(), of < 0.1 && !of.toFixed(3).endsWith("0") ? 3 : 2);
  return currency === "credits" ? say.fixed(sum(amount, currency), say.unit[unit]) : say.about(sum(amount, currency), say.unit[unit]);
};

/** What each kind is made with now and what that costs, from the Studio's server. */
function useUsed(id: string, sign: string): Used[] {
  const [used, set] = useState<Used[]>([]);
  useEffect(() => {
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/models`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => {
          if (!off && said) set(said.models);
        },
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id, sign]);
  return used;
}

/** The price beside each name of OpenFilm's menu, whose lines carry their service and model: nothing of the menu itself is changed. */
function Prices({ id, kind }: { id: string; kind: Kind }) {
  const [rows, set] = useState<Record<string, Pick<Used, "price" | "own">>>({});
  useEffect(() => {
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/models?kind=${kind}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => {
          if (!off && said) set(said.prices);
        },
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id, kind]);
  return (
    <style>
      {Object.entries(rows)
        .map(([key, one]) => `.pom-menu [data-model=${JSON.stringify(key)}]::after{content:${JSON.stringify(priceIn(one))}}`)
        .join("\n")}
    </style>
  );
}

function Panel({
  id,
  open,
  setOpen,
  onClose,
}: {
  id: string;
  /** The kind whose models are listed; null: all kinds. */ open: Kind | null;
  setOpen(kind: Kind | null): void;
  onClose(): void;
}) {
  const say = words();
  const services = useProviders();
  const { state } = services;
  const box = useRef<HTMLDivElement>(null);
  const used = useUsed(id, JSON.stringify([state?.use, state?.model, state?.providers.map((one) => one.source)]));
  useLayoutEffect(() => {
    dispatchEvent(new Event("pominis:models"));
    return () => {
      queueMicrotask(() => dispatchEvent(new Event("pominis:models")));
    };
  }, [open]);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("button, [tabindex='0']")?.focus({ preventScroll: true });
  }, [open]);
  const pick = async (kind: Kind, chosen: ModelPick | null) => {
    if (!chosen) return;
    await services.chooseModel(kind as never, keyOf(chosen.via, chosen.model), chosen.via);
    setOpen(null);
  };
  return (
    <div ref={box} className="pominis pom-models" role="dialog" aria-label={say.title} data-testid="models-panel">
      {open ? (
        <>
          <header>
            <button type="button" onClick={() => setOpen(null)}>
              <ChevronLeft size={14} aria-hidden />
              {say.back}
            </button>
            <b>{say[open]}</b>
          </header>
          <div className="pom-menu" data-testid={`models-${open}`}>
            <Prices id={id} kind={open} />
            <ModelMenu
              verb={open}
              state={state}
              pick={null}
              onPick={(chosen) => void pick(open, chosen)}
              onConnect={(provider) => {
                onClose();
                connectService(provider);
              }}
              onManage={() => {
                onClose();
                openSettings("models");
              }}
            />
          </div>
        </>
      ) : (
        <>
          <header>
            <b>{say.title}</b>
          </header>
          <div className="pom-row" data-kind="write">
            <span>{say.write}</span>
            <div data-pominis-writing="" />
          </div>
          {KINDS.map((kind) => {
            const one = used.find((other) => other.kind === kind);
            const others = menuGroupsOf(state, kind)
              .connected.filter((group) => group.id !== one?.via)
              .map((group) => group.name);
            const there = Boolean(one?.via);
            return (
              <button
                key={kind}
                type="button"
                className="pom-row"
                data-kind={kind}
                data-testid={`model-${kind}`}
                onClick={() => setOpen(kind)}
              >
                <span>{say[kind]}</span>
                <div>
                  <b>{!one ? "…" : one.off ? say.off : there ? one.name : say.none}</b>
                  {one && (
                    <small>
                      {there
                        ? `${priceIn(one)} · ${
                            one.faces ? say.faces(one.faces.name) : others.length ? say.others(others.slice(0, 3)) : one.by
                          }`
                        : one.off
                        ? say.change
                        : say.connect}
                    </small>
                  )}
                </div>
                <ChevronRight size={14} aria-hidden />
              </button>
            );
          })}
          <p>{say.note}</p>
        </>
      )}
    </div>
  );
}

/** The button, in its place in the message box (pominis/page/window.mjs). */
export function ModelsButton({ id }: { id: string }) {
  const { state } = useProviders();
  const sign = state && JSON.stringify([state.use, state.model, state.providers.map((one) => one.source)]);
  const before = useRef(sign);
  useEffect(() => {
    if (sign && before.current && before.current !== sign) dispatchEvent(new Event("pominis:making"));
    if (sign) before.current = sign;
  }, [sign]); // a service that was connected in the settings, another model: every price is asked for anew
  const [slot, setSlot] = useState<Element | null>(null);
  const [shown, setShown] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const say = words();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const find = () => setSlot((was) => (was?.isConnected ? was : document.querySelector("[data-pominis-models]")));
    find();
    const soon = setInterval(find, 500);
    return () => clearInterval(soon);
  }, []);
  const show = (on: boolean) => {
    setShown(on);
    setKind(null);
    if (!on && window.event?.type === "keydown") button.current?.focus({ preventScroll: true });
  };
  return (
    slot &&
    createPortal(
      <Popover
        open={shown}
        onOpenChange={show}
        placement="top"
        clampToViewport
        onEscapeKeyDown={() => (kind ? setKind(null) : show(false))}
        trigger={
          <button
            ref={button}
            type="button"
            className="pom-models-button"
            aria-haspopup="dialog"
            aria-expanded={shown}
            data-testid="models"
          >
            {say.button}
          </button>
        }
      >
        <Panel id={id} open={kind} setOpen={setKind} onClose={() => show(false)} />
      </Popover>,
      slot,
    )
  );
}

/** What one of these costs with that model; null: nobody has published it, or nothing is picked. */
export function useModelPrice(id: string, kind: Kind, pick: { via: string; model: string } | null): number | null {
  const [rows, set] = useState<Record<string, Pick<Used, "price" | "own">>>({});
  const wanted = pick !== null;
  useEffect(() => {
    if (!wanted) return;
    let off = false;
    void fetch(`/api/pominis/making/${encodeURIComponent(id)}/models?kind=${kind}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => {
          if (!off && said) set(said.prices);
        },
        () => {},
      );
    return () => {
      off = true;
    };
  }, [id, kind, wanted]);
  const one = pick && rows[`${pick.via}|${pick.model}`];
  return one ? (one.own ? 0 : one.price?.amount ?? null) : null;
}
/** For one thing only: another model than the one everything is made with (a picture's own bar). Null: the usual one. */
export function OtherModel({
  kind,
  pick,
  onPick,
}: {
  kind: Kind;
  pick: { via: string; model: string } | null;
  onPick(pick: { via: string; model: string } | null): void;
}) {
  const { state } = useProviders();
  const say = words();
  const groups = menuGroupsOf(state, kind).connected;
  if (groups.reduce((sum, group) => sum + group.models.length, 0) < 2) return null;
  return (
    <select
      className="pom-other"
      aria-label={say[kind]}
      data-testid="other-model"
      value={pick ? `${pick.via}|${pick.model}` : ""}
      onChange={(event) => {
        const [via, model] = event.target.value.split("|");
        onPick(model ? { via, model } : null);
      }}
    >
      <option value="">
        {by({ zh: "默认模型", en: "Default model", ja: "いつものモデル", ko: "평소 쓰는 모델", es: "El modelo habitual" })}
      </option>
      {groups.map((group) => (
        <optgroup key={group.id} label={group.name}>
          {group.models
            .filter((one) => one.id)
            .map((one) => (
              <option key={one.id} value={`${group.id}|${one.id}`}>
                {one.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}
