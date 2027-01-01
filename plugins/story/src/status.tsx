/**
 * The one line below the board: the five steps with their ticks, and at its end the one thing that needs somebody now (not saved, changed
 * elsewhere, something the check found, times that wait in Cut). Nothing else: how much there is stands in the story's settings.
 */
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { projectEvents } from "openfilm/studio";
import { ofClips } from "ours:takes";
import { openStory, type Story } from "ours:core";
import { goTo } from "ours:nav";
import { statusOf, wantChecks } from "ours:status";
import { say, setWhere } from "./around.ts";
import { shown } from "./document.ts";
import { api } from "./host.ts";
import { bench, useT } from "./i18n.ts";
import { FilmWays } from "./films.tsx";
import { words as making } from "./makingWords.ts";
import { filmed } from "./only.tsx";
import { useProgress, useWorking, type Progress } from "./outline.tsx";

export type Step = { id: "outline" | "story" | "looks" | "sample" | "all"; state: "done" | "now" | "next"; made?: number; of?: number };
/** The five steps until the server has said them. */
function stepsOf(story: Story): Step[] {
  const scenes = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === "scene");
  const drawn = scenes.filter((id) => story.studio.clips[id]?.source || story.studio.clips[id]?.pictures?.length);
  const done = {
    outline: scenes.length > 0,
    story: scenes.length > 0 && scenes.every((id) => say(story, (story.nodes[id] as { text?: unknown }).text).trim()),
    looks: drawn.length > 0,
    sample: Boolean(story.start && drawn.includes(story.start)),
    all: scenes.length > 0 && drawn.length === scenes.length,
  };
  const ids = ["outline", "story", "looks", "sample", "all"] as const;
  const now = ids.findIndex((id) => !done[id]);
  return ids.map((id, at) => ({
    id,
    state: now < 0 || at < now ? "done" : at === now ? "now" : "next",
    ...(id === "all" ? { made: drawn.length, of: scenes.length } : {}),
  }));
}

/** In how many scenes somebody is seen speaking; null: no shot was ever laid (../film.mjs) or made. */
function useFilmed(id: string, story: Story | null): { made: number; of: number } | null {
  const [laid, setLaid] = useState(false);
  useEffect(() => {
    setLaid(false);
    const look = () => {
      const { canvas } =
        (window as { pominisBoard?: { canvas?: { project: string; nodes: readonly { id: string }[] } | null } }).pominisBoard ?? {};
      if (canvas?.project === id) setLaid(canvas.nodes.some((node) => node.id.startsWith("film-")));
    };
    look();
    addEventListener("pominis:canvas", look);
    return () => removeEventListener("pominis:canvas", look);
  }, [id]);
  if (!story) return null;
  const made = filmed(story).length;
  return laid || made ? { made, of: Object.values(story.nodes).filter(({ kind }) => kind === "scene").length } : null;
}

/** The story of a project, read from its file: also where our page is not there to have it open. */
export function useStoryFile(id: string | null): /** undefined: not read yet */ Story | null | undefined {
  const [story, setStory] = useState<Story | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    let off = false;
    const read = () =>
      void (api(id).get(`projects/${encodeURIComponent(id)}/story`) as Promise<{ story?: unknown }>).then(
        (said) => {
          const opened = said.story ? openStory(said.story) : null;
          if (!off) setStory((was) => (opened?.ok ? (JSON.stringify(was) === JSON.stringify(opened.story) ? was : opened.story) : null));
        },
        () => {},
      );
    read();
    const stop = projectEvents(id, (event: { type: string }) => {
      if (event.type === "files") read();
    });
    return () => {
      off = true;
      stop();
    };
  }, [id]);
  return story;
}

/** The order in which somebody goes who decides at each step: the first scene is there, with its people, before the others are written. Handed over, all is written first. */
const WALKED: readonly Step["id"][] = ["outline", "looks", "sample", "story", "all"];
/** The steps as they are walked, the first that is not done being the one that is on now. */
export const walked = (steps: Step[], isDone: (id: Step["id"]) => boolean): Step[] => {
  const all = WALKED.map((id) => steps.find((one) => one.id === id)!);
  const now = all.findIndex(({ id }) => !isDone(id));
  return all.map((one, at) => (isDone(one.id) ? { id: one.id, state: "done" } : { ...one, state: at === now ? "now" : "next" }));
};

/** What was done once stays ticked: another face later takes no tick away, the card above the message box says what lacks. "All" is ticked only while nothing lacks. */
function useTicked(id: string, steps: Step[] | null | undefined, done?: Progress["done"]): ReadonlySet<string> {
  const key = `pominis.ticked:${id}`;
  const [ticked, set] = useState<ReadonlySet<string>>(() => new Set((localStorage.getItem(key) ?? "").split(" ").filter(Boolean)));
  const now =
    steps
      ?.filter(({ id, state, made, of }) => id !== "all" && (done ? done[id] : state === "done") && (id !== "story" || !of || made === of))
      .map((one) => one.id) ?? [];
  const more = now.filter((one) => !ticked.has(one)).join(" ");
  useEffect(() => {
    if (!more) return;
    const next = new Set([...ticked, ...more.split(" ")]);
    set(next);
    try {
      localStorage.setItem(key, [...next].join(" "));
    } catch {
      /* for this time */
    }
  }, [more]); // eslint-disable-line react-hooks/exhaustive-deps
  return ticked;
}

/** `writing`: how many scenes are written, of how many, while somebody writes them; `outline`: the outline the story was written from is there to read; `over`: which step lies over the board now; `back`: the times of the scene one is at, cut meanwhile, taken home. */
export function StatusLine({
  id,
  story,
  save,
  writing,
  outline,
  over = null,
  back,
}: {
  id: string;
  story: Story | null;
  save: "saved" | "pending" | "saving" | "failed" | "conflict";
  writing: { made: number; of: number } | null;
  outline: boolean;
  over?: "outline" | null;
  back: (() => void) | null;
}) {
  const t = useT();
  const words = bench();
  const progress = useProgress(id);
  const [, draw] = useState(0);
  useEffect(() => {
    const look = () => draw((n) => n + 1);
    addEventListener("pominis:status", look);
    return () => removeEventListener("pominis:status", look);
  }, []);
  const check = statusOf(id);
  const said = (progress?.steps as Step[] | undefined) ?? (story ? stepsOf(story) : null);
  const ticked = useTicked(id, said, progress?.done);
  const working = useWorking(id);
  /* somebody who builds by hand is at none of these steps */ const begun =
    outline ||
    working ||
    Boolean(writing || progress?.outline) ||
    Object.values(story?.studio.clips ?? {}).some((clip) => clip.source || clip.pictures?.length);
  const steps = said && progress?.done && progress.mode !== "auto" ? walked(said, (one) => ticked.has(one) || progress.done![one]) : said;
  const list = begun ? steps : steps?.map((one) => (one.state === "now" ? { ...one, state: "next" as const } : one));
  const far = useFilmed(id, story);
  const finished = Boolean(list?.length && list.every(({ state }) => state === "done"));
  /* once the rest is done it is an offer: no ring that waits to be filled */ const allFar = Boolean(far && far.made === far.of);
  const look = () => {
    if (!dispatchEvent(new Event("pominis:checks", { cancelable: true }))) return;
    setWhere(id, { place: "story" });
    wantChecks();
    goTo({ level: "story" });
    dispatchEvent(new CustomEvent("pominis:tab", { detail: "story" }));
  };
  const found = check && story && !writing && check.tone !== "ok" && check.key !== "story.checks.none" ? check : null;
  const need =
    save === "failed" ? (
      <button type="button" className="is-error" data-testid="status-again" onClick={() => shown.doc?.retrySave()}>
        {words.unsaved}
      </button>
    ) : save === "conflict" ? (
      <button type="button" className="is-error" data-testid="status-conflict" onClick={() => dispatchEvent(new Event("pominis:conflict"))}>
        {words.conflict}
      </button>
    ) : found ? (
      <button type="button" className={`is-${found.tone}`} aria-expanded={found.open} data-testid="story-checks-chip" onClick={look}>
        {t(found.key, "params" in found ? found.params : "count" in found ? { count: found.count } : undefined)}
      </button>
    ) : back ? (
      <button type="button" className="is-wait" data-testid="cut-back" onClick={back}>
        {words.back}
      </button>
    ) : null;
  const nameOf = (one: Step["id"]) => (one === "all" && progress?.size?.length === "film" ? words.board : words.step[one]); // what a series has then is a storyboard; its video is a step of its own
  const step = ({ id: one, state: at, made, of }: Step) => {
    const state = one !== "all" && ticked.has(one) ? "done" : at === "done" && of && made !== of ? "next" : at;
    const opens =
      one === "outline" && outline
        ? ["outline-open", "pominis:paper"]
        : one === "looks" && story
        ? ["people-open", "pominis:people"]
        : one === "story" && over
        ? ["board-open", "pominis:board"]
        : null;
    const far = one === "story" && writing ? writing : of ? { made: made ?? 0, of } : null;
    return (
      <li key={one} className={`is-${state}`} aria-current={state === "now" ? "step" : undefined}>
        <i aria-hidden>{state === "done" && <Check size={8} strokeWidth={3} />}</i>
        {opens ? (
          <button
            type="button"
            data-testid={opens[0]}
            aria-expanded={one === "story" ? undefined : over === one}
            onClick={() => dispatchEvent(new Event(opens[1]))}
          >
            {nameOf(one)}
          </button>
        ) : (
          nameOf(one)
        )}
        {state === "now" && far && (
          <small>
            {" "}
            {far.made}/{far.of}
          </small>
        )}
        {state === "done" && <span className="sr-only">{words.done}</span>}
      </li>
    );
  };
  return (
    <div className="pominis pof-line pof-status" data-testid="status">
      {list && !(story && !outline && ofClips(story)) && (
        <ol aria-label={words.steps}>
          {list.map(step)}
          {story && (far || finished) && (
            <li className={allFar || finished ? "is-done" : "is-next"} data-testid="step-film">
              {(allFar || !finished) && <i aria-hidden>{allFar && <Check size={8} strokeWidth={3} />}</i>}
              <FilmWays id={id} story={story} finished={finished} label={far ? words.film : making().film} />
              {far && !finished && words.film}
              {far && (
                <small>
                  {" "}
                  {far.made}/{far.of}
                </small>
              )}
            </li>
          )}
        </ol>
      )}
      <b />
      <span role="status">{need}</span>
    </div>
  );
}
