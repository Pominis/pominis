/** "Play" as an editor of OpenFilm: our player as it is, on the story as it stands, with the ways through it at the side. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { Check } from "lucide-react";
import { projectEvents, showProjectHere, pluginApi, toast } from "openfilm/studio";
import { ConversationScope, useBlock, usePageInFront, useProject } from "openfilm/studio/react";
import { clipCaptions, clipHeard, cutOf, enumerateRoutes, isFilm, openStory, playProblems, type Story } from "ours:core";
import { StoryPlayer, hasVoices, useExploration } from "ours:player";
import { playerLabels } from "ours:playtest";
import { readSound, usePlaytestClips } from "ours:clips";
import { resolveSceneClips } from "ours:model-clips";
import { useCanvasItems } from "ours:items";
import { markDecision, routeRows } from "ours:model-playtest";
import { Held } from "./held.ts";
import { undoneAt } from "./undone.ts";
import { fronts, small } from "./cover.ts";
import { api, fileUrl, request } from "./host.ts";
import { WhatIf } from "./whatif.tsx";
import { useT } from "./i18n.ts";
import { by } from "./words.ts";
import css from "ours:css";
const OWNER = "play";
const text = (story: Story, value: any) => (typeof value === "string" ? value : value?.[story.languages.default] ?? "");

/** Where Play was asked to begin (studio/features/story/status.ts `toPlay`); taken once. */
type From = { scene?: string; ending?: string | null; route?: string | null };
function asked(): From | null {
  const at = window as { pominisPlay?: From };
  const from = at.pominisPlay ?? null;
  delete at.pominisPlay;
  return from;
}

type Row = ReturnType<typeof routeRows>[number];
/** "18 paths"; where the count was stopped it says so. */
export const waysSaid = (count: number, capped: boolean) =>
  by({
    zh: `${capped ? `${count} 条以上的` : `${count} 条`}路线`,
    en: `${capped ? `More than ${count}` : count} ${count === 1 && !capped ? "path" : "paths"}`,
    ja: `ルート ${count} 本${capped ? "以上" : ""}`,
    ko: `루트 ${count}개${capped ? " 이상" : ""}`,
    es: `${capped ? `Más de ${count}` : count} ${count === 1 && !capped ? "ruta" : "rutas"}`,
  });
const episodeSaid = (n: number) => by({ zh: `第 ${n} 集`, en: `Episode ${n}`, ja: `第 ${n} 話`, ko: `${n}화`, es: `Episodio ${n}` });
const fromSaid = (scene: string) =>
  by({ zh: `从「${scene}」开始`, en: `From “${scene}”`, ja: `「${scene}」から`, ko: `“${scene}”부터`, es: `Desde «${scene}»` });
/** The ways through a story as a tree: a beginning that several share stands once, and what follows it under it. */
function Ways({ rows, row, from = 0 }: { rows: readonly Row[]; row(one: Row, from: number): ReactNode; from?: number }) {
  const groups = new Map<string, Row[]>();
  for (const one of rows) {
    const step = one.path.filter((part) => part.option !== undefined)[from];
    const key = step ? `${step.node} ${step.option}` : one.key;
    groups.set(key, [...(groups.get(key) ?? []), one]);
  }
  return (
    <ul className="pof-ways">
      {[...groups].map(([key, list]) => {
        if (list.length === 1) return <li key={key}>{row(list[0], from)}</li>;
        // as far as all of them go the same way
        let to = from + 1;
        while (list.every((one) => one.picks.length > to && one.picks[to] === list[0].picks[to])) to += 1;
        return (
          <li key={key}>
            <p>{list[0].picks.slice(from, to).join(" → ")}</p>
            <Ways rows={list} row={row} from={to} />
          </li>
        );
      })}
    </ul>
  );
}

/** How far the scenes are that are being cut together, 0 to 1: what plays is what was cut. Null: all of them are there, or what is left could not be made. */
function useCuts(id: string, story: Story): number | null {
  const several = Object.entries(story.studio.clips).some(([node, clip]) => clip.source?.more?.length && !cutOf(story, node));
  const [part, setPart] = useState<number | null>(several ? 0 : null);
  useEffect(() => {
    let off = false;
    const at = `projects/${encodeURIComponent(id)}/story/cuts`;
    const look = async (begin: boolean) => {
      const said = (await (begin ? api(id).post(`${at}/keep`, { all: true }) : api(id).get(at))) as {
        jobs: Record<string, { state: string; part: number }>;
      };
      if (off) return;
      const all = Object.values(said.jobs);
      const making = all.filter(({ state }) => state === "making");
      setPart(making.length ? making.reduce((sum, one) => sum + one.part, 0) / making.length : null);
      if (making.length) setTimeout(() => void look(false).catch(() => off || setPart(null)), 500);
    };
    void look(true).catch(() => off || setPart(null));
    return () => {
      off = true;
    };
  }, [id, several]);
  return part;
}
/** The first picture of the cover. While a scene is still being drawn it may not be there yet: nothing stands in its place, and it is looked for again. */
function Front({ src }: { src: string }) {
  const [tries, again] = useState(0);
  const [seen, setSeen] = useState(false);
  const later = useRef(0);
  useEffect(() => () => clearTimeout(later.current), []);
  return (
    <img
      key={`${src} ${tries}`}
      src={src}
      alt=""
      fetchPriority="high"
      style={seen ? undefined : { visibility: "hidden" }}
      onLoad={() => setSeen(true)}
      onError={() => {
        setSeen(false);
        later.current = window.setTimeout(() => again((n) => n + 1), 3000);
      }}
    />
  );
}
/** What was pressed with the mouse to come here, the tab or a way at the side, does not keep the keys: the space bar would press it once more instead of stopping the film. */
function letGo() {
  const at = document.activeElement;
  if (at instanceof HTMLElement && at.closest("[data-workbench-tabs], .pof-play aside") && !at.matches(":focus-visible")) at.blur();
}
function Play({ id, story: newest }: { id: string; story: Story }) {
  const t = useT();
  // somebody's story, opened to write one's own ending to it (../../../pominis/page/works.ts)
  useEffect(() => {
    if (sessionStorage.getItem("pominis.ending") !== id) return;
    sessionStorage.removeItem("pominis.ending");
    toast(
      by({
        zh: "到达任一结局后，即可写自己的结局",
        en: "Reach an ending, and write your own there",
        ja: "エンディングまで見ると、自分のものを書けます。そこで、どうなってほしかったかを伝えてください",
        ko: "엔딩까지 보면 나만의 엔딩을 쓸 수 있습니다. 거기서 어떻게 되기를 바랐는지 말해 주세요",
        es: "Llega a un final y escribe allí el tuyo: di lo que habrías querido",
      }),
    );
  }, [id]);
  const items = useCanvasItems(id);
  const known = useMemo(() => (items.index ? resolveSceneClips(items.index.snapshot, newest, items.index) : null), [items.index, newest]);
  const latest = usePlaytestClips(id, newest, known?.scenes ?? null, known?.media ?? null, items.index);
  const held = useRef<Held<{ story: Story; clips: typeof latest }> | null>(null);
  held.current ??= new Held({ story: newest, clips: latest });
  const [, again] = useState(0);
  const now = held.current.offer({ story: newest, clips: latest });
  const { story } = now;
  const settled = now.clips.settled ? now.clips : latest;
  const clips = useMemo(() => {
    const captions = Object.keys(settled.clips).flatMap((node) => {
      const said = clipCaptions(story, node);
      return said ? [[node, said] as const] : [];
    });
    return {
      ...settled,
      clips: Object.fromEntries(Object.entries(settled.clips).map(([node, one]) => [node, { ...one, ...clipHeard(story, node) }])),
      captions: Object.fromEntries(captions),
    };
  }, [settled, story]);
  // where nothing is joined on yet the play stops and says so: that is no fault of a story somebody is still building
  const undone = useMemo(() => undoneAt(story, t), [story, t]);
  const labels = useMemo(() => (undone ? { ...playerLabels(t), errorTitle: t("story.play.sofar") } : playerLabels(t)), [t, undone]);
  const label = (node: string, option: string) =>
    text(story, (story.nodes[node] as any)?.options?.find((one: any) => one.id === option)?.label) ||
    (option === "timeout" ? t(((story.nodes[node] as any)?.timer ?? 9) <= 3 ? "story.kinds.lateScene" : "story.kinds.still") : option);
  const { rows, capped } = useMemo(() => {
    const { routes, capped } = enumerateRoutes(story, null);
    return { rows: routeRows(story, routes, label), capped };
  }, [story]);
  const tongues = [...new Set([story.languages.default, ...(story.languages.text ?? [])])];
  const [tongue, setTongue] = useState<string | null>(null);
  const heard = tongue && tongues.includes(tongue) ? tongue : story.languages.default;
  // a letter has a page in each language: this viewer sees theirs, as in the file a friend gets
  const pictures = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(clips.pictures).map(([node, list]) => {
          const own = story.studio.clips[node]?.pictures ?? [];
          return [
            node,
            own.length !== list.length
              ? list
              : list.map((one, n) => {
                  const other = own[n].items?.[heard];
                  const url = `${other ? fileUrl(id, other) : ""}${/#.*$/.exec(one.url)?.[0] ?? ""}`;
                  return other
                    ? isFilm(other)
                      ? { ...one, video: url } // somebody speaks in it, in this language
                      : { ...one, url, video: undefined }
                    : one;
                }),
          ];
        }),
      ),
    [clips, story, heard],
  );
  const [way, setWay] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [scene, setScene] = useState<string | null>(null);
  const begin = (from: From) => {
    letGo();
    held.current!.at(null); // a beginning is a new play: it has what was made since, also when it is the scene one was in
    const there = from.scene && newest.nodes[from.scene]?.kind === "scene" ? from.scene : null;
    setScene(there);
    setWay(from.route ?? (from.ending ? rows.find((row) => row.endingId === from.ending)?.key ?? null : null));
    setRun((n) => n + 1);
  };
  useEffect(() => {
    const look = () => {
      letGo();
      const from = asked();
      if (from) begin(from);
    };
    look();
    addEventListener("pominis:play", look);
    return () => removeEventListener("pominis:play", look);
  }, [rows]);
  // a way that was played from the beginning to its end counts as played
  const told = useRef({ story, rows });
  const playing = useRef(story);
  told.current = { story: newest, rows };
  const onEvent = useCallback(
    (event: { name: string }, state: any) => {
      if (event.name === "runStarted") {
        playing.current = told.current.story;
        return;
      }
      if (event.name !== "end") return;
      const shown = !state.log.some((step: any) => step.kind === "choice" && step.skipped);
      if (
        markDecision(
          { routeKey: state.routeKey, choicesShown: shown },
          playing.current,
          told.current.story,
          enumerateRoutes(told.current.story, null).routes,
        ) !== "mark"
      )
        return;
      void (async () => {
        const at = `projects/${encodeURIComponent(id)}/story`;
        const now: any = await api(id).get(at);
        await api(id).post(`${at}/apply`, {
          expectedRevision: now.revision,
          operations: [{ op: "markRouteTested", route: state.routeKey, at: new Date().toISOString() }],
        });
      })().catch(() => {});
    },
    [id],
  );
  // as a viewer gets it: the cover with its title and one button; who asked for a scene or a way is in it at once
  const player = useRef<{ play(): void; unlock(): void } | null>(null);
  const [handle, setHandle] = useState<any>(null);
  const held_ = useCallback((one: any) => {
    player.current = one;
    setHandle(one);
  }, []);
  const [open, setOpen] = useState(false);
  const covered = run === 0 && !open;
  useEffect(() => {
    const one = player.current as unknown as {
      subscribe?(listener: () => void): () => void;
      getSnapshot(): { playback: { node: string | null; phase: string } };
    } | null;
    if (!one?.subscribe) return;
    let place: string | null = null;
    const look = () => {
      const { node, phase } = one.getSnapshot().playback;
      const at = phase === "idle" || phase === "ended" ? null : node;
      if (at !== place) {
        place = at;
        held.current!.at(at);
        again((n) => n + 1);
      }
    };
    look();
    return one.subscribe(look);
  }, [run, known !== null && clips.settled]);
  // what this person has seen while they try it, for the marks on options and the way to an ending they have not seen: kept until the page is loaded anew
  const seen = useSyncExternalStore(
    useCallback((listener: () => void) => (handle ? handle.subscribe(listener) : () => {}), [handle]),
    () => (handle ? handle.getSnapshot() : null),
  );
  const { exploration } = useExploration(story, handle, seen);
  const start = () => {
    player.current?.unlock();
    player.current?.play();
    setOpen(true);
  };
  // on the cover the space bar is that press, and never the film's under it
  useEffect(() => {
    if (!covered) return;
    const onSpace = (event: KeyboardEvent) => {
      const at = document.activeElement;
      if (event.code !== "Space" || event.repeat || (at && at !== document.body && at !== begins.current)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (begins.current?.disabled === false) start();
    };
    addEventListener("keydown", onSpace, true);
    return () => removeEventListener("keydown", onSpace, true);
  });
  // the first press has the keys once it can be pressed, unless somebody writes in the chat meanwhile
  const begins = useRef<HTMLButtonElement>(null);
  const cut = useCuts(id, newest);
  const set = Boolean(known && clips.settled) && cut === null;
  useEffect(() => {
    const at = document.activeElement;
    if (set && (!at || at === document.body || at.closest("[data-workbench-tabs]"))) begins.current?.focus();
  }, [set]);
  const { cover: front } = useMemo(() => fronts(story, () => undefined), [story]);
  const series = text(story, story.series?.title);
  const title = text(story, story.episode.title) || series;
  const played = (key: string) => Object.hasOwn(story.studio.playtest.routes, key);
  const wide = story.episode.aspect === "16:9";
  return (
    <div className="pof-play">
      <div className="pof-phone" style={{ aspectRatio: wide ? "16 / 9" : "9 / 16" }}>
        {set && (
          <StoryPlayer
            key={run}
            ref={held_ as never}
            explored={exploration}
            covered={covered}
            keyboard={covered ? "off" : "page"}
            story={story}
            clips={clips.clips}
            captions={Object.fromEntries(Object.entries(clips.captions).map(([node, said]) => [node, said[heard] ?? []]))}
            captionLanguage={heard}
            pictures={pictures}
            sounds={clips.sounds}
            voices={clips.voices}
            music={clips.music}
            auto={hasVoices(story, clips.voices)}
            forcedRoute={way}
            start={scene ? { node: scene } : "beginning"}
            onEvent={onEvent as never}
            labels={labels}
            readSound={readSound}
            problems={playProblems(story)}
            {...(undone ? { describe: undone } : {})}
            endSlot={(_, route) => (
              <WhatIf key={route} id={id} story={story} now={newest} route={route} onPlay={(scene) => begin({ scene })} />
            )}
            onRetryClip={clips.retry}
            autoPlay={run > 0}
            language={heard}
          />
        )}
        {covered && (
          <section className="pof-cover" aria-label={title}>
            {front && <Front src={front.ms === undefined ? fileUrl(id, front.item) : small(id, front, 640)} />}
            <div>
              <h1>{series || title}</h1>
              {series && series !== title && (
                <small>
                  {[story.episode.number === undefined ? "" : episodeSaid(story.episode.number), title].filter(Boolean).join(" · ")}
                </small>
              )}
              {text(story, story.episode.synopsis) && <p>{text(story, story.episode.synopsis)}</p>}
              <button ref={begins} type="button" data-testid="play-start" disabled={!set} onClick={start}>
                {cut !== null
                  ? `${Math.round(cut * 100)}%`
                  : by({ zh: "开始观看", en: "Start watching", ja: "見はじめる", ko: "보기 시작", es: "Empezar a ver" })}
              </button>
            </div>
          </section>
        )}
      </div>
      <aside>
        {tongues.length > 1 && (
          <p
            className="pof-tongues"
            role="radiogroup"
            aria-label={by({ zh: "语言", en: "Language", ja: "言語", ko: "언어", es: "Idioma" })}
          >
            {tongues.map((tag) => (
              <button
                key={tag}
                type="button"
                role="radio"
                aria-checked={heard === tag}
                data-testid={`play-${tag}`}
                onClick={() => {
                  setTongue(tag);
                  if (run) setRun((n) => n + 1);
                }}
              >
                {new Intl.DisplayNames([tag], { type: "language" }).of(tag.split("-")[0])}
              </button>
            ))}
          </p>
        )}
        {scene && (
          <p data-testid="play-from">
            {fromSaid(text(story, story.nodes[scene]?.title))}{" "}
            <button type="button" onClick={() => begin({})}>
              {by({ zh: "从头开始", en: "Start over", ja: "最初から", ko: "처음부터", es: "Desde el principio" })}
            </button>
          </p>
        )}
        {!scene && !covered && (
          <p>
            <button type="button" onClick={() => begin({})}>
              {by({ zh: "从头开始", en: "Start over", ja: "最初から", ko: "처음부터", es: "Desde el principio" })}
            </button>
          </p>
        )}
        <h2>{!rows.length ? t("story.play.noWay") : waysSaid(rows.length, capped)}</h2>
        <Ways
          rows={rows}
          row={(row, from) => (
            <button type="button" aria-current={way === row.key ? "true" : undefined} onClick={() => begin({ route: row.key })}>
              <i aria-hidden>{played(row.key) && <Check size={13} />}</i>
              <span>
                {row.picks.slice(from).join(" → ")}
                <small>
                  {text(story, story.nodes[row.endingId!]?.title)}
                  {played(row.key) ? by({ zh: " · 已观看", en: " · played", ja: " · 再生済み", ko: " · 봤음", es: " · jugada" }) : ""}
                </small>
              </span>
            </button>
          )}
        />
      </aside>
    </div>
  );
}
function Page({ id }: { id: string }) {
  const now = useProject(id);
  const front = usePageInFront(id);
  const { slot, shown } = useBlock(OWNER, "main", id);
  const part = /[\\/]timelines[\\/][^\\/]+[\\/]?$/.test(now?.folder ?? "");
  const [story, setStory] = useState<Story | null>(null);
  useEffect(() => {
    if (!front || !shown || !now) return;
    if (part) {
      // a scene's timeline is a project of its own to OpenFilm: the story's page comes to the front (on the tab it was left on)
      const soon = setTimeout(
        () =>
          void pluginApi("film")
            .get(`projects/${encodeURIComponent(id)}/timelines`)
            .then((said: any) => showProjectHere(said.timelines.find((one: any) => one.main).id)),
        500,
      );
      return () => clearTimeout(soon);
    }
    const read = () =>
      void request<{ story?: any }>(`/creation/projects/${encodeURIComponent(id)}/story`) // as the story's page asks: which pictures are still to come is known from it
        .then((said) => {
          const opened = said.story && openStory(said.story);
          if (opened?.ok) setStory((was) => (JSON.stringify(was) === JSON.stringify(opened.story) ? was : opened.story));
        })
        .catch(() => {}); // the one that is there stays
    read();
    const over = projectEvents(id, (event: { type: string }) => event.type === "files" && read());
    return () => {
      over();
      setStory(null); // whoever comes back begins with the story as it is then, and not with the one of their last visit
    };
  }, [front, shown, id, !now]);
  return slot && front && shown && !part
    ? createPortal(<div className="pominis">{story && <Play id={id} story={story} />}</div>, slot)
    : null;
}
let styled = false;
export default class PominisPlay extends HTMLElement {
  private root: Root | null = null;
  static observedAttributes = ["conversation"];
  connectedCallback() {
    if (this.root) return;
    if (!styled) {
      styled = true;
      const style = document.createElement("style");
      style.textContent = css;
      const theirs = document.head.querySelector('style[data-plugin="story"]');
      if (theirs) theirs.before(style);
      else
        document.head.append(
          style,
        ); /* both sheets have the same ground (../build.mjs): the story page's stands after it, whichever tab was open first, or its cards lose their own height and place */
    }
    this.style.display = "contents";
    this.root = createRoot(this);
    this.draw();
  }
  attributeChangedCallback() {
    this.draw();
  }
  private draw() {
    this.root?.render(
      <ConversationScope.Provider value={this.getAttribute("conversation")}>
        <Page id={this.getAttribute("project-id")!} />
      </ConversationScope.Provider>,
    );
  }
  disconnectedCallback() {
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.root?.unmount();
        this.root = null;
      }
    });
  }
}
