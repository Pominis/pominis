import { useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { TIMEOUT, isSetback, pickText, type ChoiceNode, type EndingNode, type SceneNode, type StoryBody } from "../core/format.ts";
import type { LogEntry } from "../core/playback.ts";
import type { Exploration } from "./exploration.ts";
import { formatLabel, mergeLabels, type PlayerLabels } from "./labels.ts";
import { storyMap, type MapItem, type MapWay } from "./storyMap.ts";
import "./story-map.css";

export interface StoryMapProps {
  story: StoryBody;
  /** The viewer's language. */
  language?: string;
  exploration: Exploration;
  /** The steps of this viewing (`playback.log`). */
  log: readonly LogEntry[];
  /** Where this viewing is now. */
  here: string | null;
  endings: { seen: number; total: number };
  labels?: Partial<PlayerLabels>;
  /** Back to a place that was seen. */
  onGo(node: string): void;
  onClose(): void;
}

type Line = "now" | "quiet" | "open" | "none";

/**
 * The viewer's map (storyMap.ts says what is on it): one column that scrolls
 * up and down and never sideways. It fills its container. What nobody has seen
 * is a "?" on the screen and for a screen reader; nothing else about it is in
 * the page.
 */
export function StoryMap({ story, language, exploration, log, here, endings, labels, onGo, onClose }: StoryMapProps) {
  const text = useMemo(() => mergeLabels(labels), [labels]);
  const items = useMemo(() => storyMap(story, exploration, log), [story, exploration, log]);
  const root = useRef<HTMLElement>(null);
  const say = (value: Parameters<typeof pickText>[0]) => pickText(value, story.languages.default, language).trim();
  useEffect(() => {
    const place = root.current?.querySelector<HTMLElement>('[aria-current="location"]');
    place?.scrollIntoView({ block: "center" });
    (place ?? root.current)?.focus({ preventScroll: true });
  }, []);

  const name = (id: string): string => {
    const node = story.nodes[id];
    if (node.kind === "choice") return say((node as ChoiceNode).prompt) || text.mapChoice;
    const title = say((node as SceneNode | EndingNode).title);
    if (title || node.kind === "ending") return title || (isSetback(node) ? text.setbackTag : text.endingTag);
    const words = say((node as SceneNode).text).replace(/\s+/g, " ");
    return words.length > 24 ? `${words.slice(0, 24)}…` : words || text.mapScene;
  };
  const optionName = (id: string, option: string): string =>
    option === TIMEOUT ? text.mapNoPick : say((story.nodes[id] as ChoiceNode).options.find((item) => item.id === option)?.label);
  const optionNames = (id: string, options: MapWay["options"]): ReactNode =>
    options.map(({ option, now }) => (
      <span key={option} className="psm-option" dir="auto" data-now={now ? "true" : undefined}>
        {optionName(id, option)}
        {now && <span className="psm-hidden">{text.mapTaken}</span>}
      </span>
    ));

  const list = (all: readonly MapItem[]): ReactNode => (
    <ol className="psm-list">
      {all.map((item, index) => {
        const next = all[index + 1];
        // the last line of a list is drawn by the way it stands in
        const down: Line = !next ? "none" : item.now && next.now ? "now" : next.kind === "open" || item.kind === "open" ? "open" : "quiet";
        if (item.kind === "open") {
          return (
            <li key={index} className="psm-item" data-kind="open" data-down={down}>
              <span className="psm-dot" aria-hidden="true">
                ?
              </span>
              <span className="psm-hidden">{text.mapUnseen}</span>
            </li>
          );
        }
        if (item.kind === "link") {
          return (
            <li key={index} className="psm-item" data-kind="link" data-now={item.now ? "true" : undefined} data-down="none">
              <span className="psm-dot" aria-hidden="true">
                {item.back ? "↑" : "→"}
              </span>
              <span className="psm-link" dir="auto">
                {formatLabel(item.back ? text.mapBack : text.mapOn, { title: name(item.node) })}
              </span>
            </li>
          );
        }
        const { kind } = story.nodes[item.node];
        const setback = isSetback(story.nodes[item.node]);
        const isHere = item.node === here;
        const lead = !item.ways.length
          ? undefined
          : item.now && (item.ways.some((way) => way.now) || item.then.some((option) => option.now) || (next?.kind === "place" && next.now))
          ? "now"
          : "quiet";
        return (
          <li
            key={index}
            className="psm-item"
            data-kind={setback ? "setback" : kind}
            data-now={item.now ? "true" : undefined}
            data-down={item.ways.length ? "none" : down}
            data-lead={lead}
          >
            <button type="button" className="psm-place" aria-current={isHere ? "location" : undefined} onClick={() => onGo(item.node)}>
              <span className="psm-dot" aria-hidden="true" />
              <span className="psm-hidden">{text.mapGo}</span>
              <span className="psm-name" dir="auto">
                {name(item.node)}
              </span>
              {kind === "ending" && <small className="psm-tag">{setback ? text.setbackTag : text.endingTag}</small>}
              {isHere && <small className="psm-tag is-here">{text.mapHere}</small>}
            </button>
            {item.ways.length > 0 && kind === "scene" && <p className="psm-depends">{text.mapDepends}</p>}
            {item.ways.length > 0 && fork(item, next)}
          </li>
        );
      })}
    </ol>
  );

  /** The ways of a fork, one below the other: each has its piece of the trunk at its left. */
  const fork = (item: MapItem & { kind: "place" }, next: MapItem | undefined): ReactNode => {
    const { ways } = item;
    const taken = ways.reduce((last, way, index) => (way.now ? index : last), -1);
    const goesOn = next !== undefined;
    const onTrunk = goesOn && item.now && next.now;
    const rejoined = onTrunk && taken >= 0;
    return (
      <ul className="psm-ways" data-out={!goesOn ? "none" : onTrunk ? "now" : next.kind === "open" ? "open" : "quiet"}>
        {ways.map((way, index) => {
          const last = index === ways.length - 1 && !item.then.length && !goesOn;
          // down to the way that was taken, and from where it came back
          const above: Line = index <= taken || (onTrunk && taken < 0) ? "now" : rejoined ? "now" : "quiet";
          const straight = index === taken && !way.items.length;
          const below: Line = last ? "none" : index < taken || (onTrunk && (taken < 0 || index > taken || straight)) ? "now" : "quiet";
          const first = way.items[0];
          const turn: Line = way.now ? "now" : first?.kind === "open" ? "open" : "quiet";
          const end = way.items[way.items.length - 1];
          const backTo: Line =
            !way.joins || !way.items.length ? "none" : way.now && rejoined ? "now" : end?.kind === "open" ? "open" : "quiet";
          return (
            <li
              key={index}
              className="psm-way"
              data-above={above}
              data-below={below}
              data-turn={turn}
              data-back={backTo}
              data-bare={way.options.length ? undefined : "true"}
            >
              <p className="psm-label">{optionNames(item.node, way.options)}</p>
              {way.items.length > 0 && list(way.items)}
            </li>
          );
        })}
        {item.then.length > 0 && (
          <li
            className="psm-way is-trunk"
            data-above={onTrunk ? "now" : "quiet"}
            data-below={onTrunk ? "now" : "quiet"}
            data-turn="none"
            data-back="none"
          >
            <p className="psm-label">{optionNames(item.node, item.then)}</p>
          </li>
        )}
      </ul>
    );
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // keys here are the map's own, not the player's
    event.stopPropagation();
    if (event.key !== "Escape") return;
    event.preventDefault();
    onClose();
  };
  return (
    <section ref={root} className="psm" role="dialog" aria-label={text.map} tabIndex={-1} onKeyDown={onKeyDown} data-testid="story-map">
      <header className="psm-head">
        <h2>{text.map}</h2>
        {endings.total > 0 && <p>{formatLabel(text.mapEndings, endings)}</p>}
        <button type="button" className="psm-close" aria-label={text.mapClose} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="psm-body">
        <div className="psm-column">
          <p className="psm-hint">{text.mapHint}</p>
          {list(items)}
        </div>
      </div>
    </section>
  );
}

/** The sign for the map, on the buttons that open it. */
export function MapIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="7" cy="5" r="2.2" />
      <circle cx="7" cy="19" r="2.2" />
      <circle cx="17" cy="12" r="2.2" />
      <path d="M7 7.2v9.6M7 8.5c0 2.6 2.4 3.5 5 3.5h2.8" />
    </svg>
  );
}
