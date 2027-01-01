/**
 * What a viewer has seen of a story, over all viewings: the places, the options
 * that were on screen, and for each place how they last came there. The picks
 * are enough to come back in the state of that time, because the same picks
 * always give the same story; they are small, and they still work when a text
 * has been corrected since. Pure apart from the storage it is given.
 */
import { TIMEOUT, type ChoiceNode } from "../core/format.ts";
import { hasOwn, isObject } from "../core/json.ts";
import type { LogEntry, PlaybackStart, PlaybackState } from "../core/playback.ts";
import type { StoryBody } from "../core/index.ts";

export interface Exploration {
  /** By node: the picks that led there the last time, joined by "-". */
  seen: Readonly<Record<string, string>>;
  /** Options that were on screen: "c1.a". */
  options: readonly string[];
  /** Scenes that were watched to their end: only these can be skipped. */
  whole: readonly string[];
  /** Options that were picked, also in earlier viewings: "c1.a". */
  taken: readonly string[];
}

export const NOTHING_SEEN: Exploration = { seen: {}, options: [], whole: [], taken: [] };

/** Whether a step is a place of its own for a viewer: what was passed unseen is none. */
export function isPlace(entry: LogEntry): boolean {
  return !entry.skipped && (entry.kind === "scene" || entry.kind === "ending" || (entry.kind === "choice" && entry.by !== "only"));
}

/** `known` with what this run has shown so far; the same object when there is nothing new. */
export function explored(known: Exploration, state: Pick<PlaybackState, "log" | "choice">): Exploration {
  const seen: Record<string, string> = { ...known.seen };
  const picks: string[] = [];
  let changed = false;
  for (const entry of state.log) {
    const way = picks.join("-");
    if (isPlace(entry) && seen[entry.node] !== way) {
      seen[entry.node] = way;
      changed = true;
    }
    if (entry.kind === "choice" && entry.done && entry.by !== "only") picks.push(entry.option!);
  }
  const shown = (state.choice?.options ?? [])
    .map((option) => `${state.choice!.id}.${option.id}`)
    .filter((name) => !known.options.includes(name));
  const whole = state.log.flatMap((entry) =>
    entry.kind === "scene" && entry.done && !entry.skipped && !entry.partial && !known.whole.includes(entry.node) ? [entry.node] : [],
  );
  const taken = state.log.flatMap((entry) =>
    entry.kind === "choice" &&
    entry.done &&
    !entry.skipped &&
    entry.by !== "only" &&
    entry.option &&
    !known.taken.includes(`${entry.node}.${entry.option}`)
      ? [`${entry.node}.${entry.option}`]
      : [],
  );
  if (!changed && !shown.length && !whole.length && !taken.length) return known;
  return {
    taken: taken.length ? [...known.taken, ...new Set(taken)] : known.taken,
    seen,
    options: shown.length ? [...known.options, ...shown] : known.options,
    whole: whole.length ? [...known.whole, ...new Set(whole)] : known.whole,
  };
}

/** Seconds of the scene before a choice that are shown again when a viewer goes back to it. */
const BEFORE_CHOICE = 3;

/** The start point of a place that was seen, in the state of that time. */
export function wayBack(story: StoryBody, { seen }: Exploration, node: string): PlaybackStart {
  const picks = seen[node] ? seen[node].split("-") : [];
  return story.nodes[node].kind === "choice" ? { choice: node, secondsBefore: BEFORE_CHOICE, picks } : { node, picks };
}

// ---------------------------------------------------------------- kept in the browser

export interface ExplorationStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = "pominis.player.seen.v1.";

function hash(value: unknown): string {
  let sum = 0x811c9dc5;
  for (const letter of JSON.stringify(value)) sum = Math.imul(sum ^ letter.codePointAt(0)!, 0x01000193) >>> 0;
  return sum.toString(36);
}

/** Tells a place ("c1") or an option ("c1.a") from another one that has taken over its id: what a viewer knows it by. Null: it is gone. */
function print(story: StoryBody, name: string): string | null {
  const [id, option] = name.split(".");
  if (!hasOwn(story.nodes, id)) return null;
  const node = story.nodes[id] as ChoiceNode;
  if (option === undefined) return hash([node.kind, (node.kind === "choice" ? node.prompt : node.title) ?? ""]);
  const found = node.kind === "choice" ? node.options.find((item) => item.id === option) : undefined;
  return found ? hash(found.label) : null;
}

/**
 * What was kept for this story. A place or an option that is gone, or is called
 * something else now, is forgotten: it would give away a name nobody has seen.
 * When that leaves less than half of the places, the story has changed too much
 * and everything is forgotten.
 */
export function readExploration(store: ExplorationStore | null, storyId: string, story: StoryBody): Exploration {
  try {
    const kept: unknown = JSON.parse(store?.getItem(KEY + storyId) ?? "null");
    if (!isObject(kept) || !isObject(kept.seen) || !isObject(kept.options)) return NOTHING_SEEN;
    const same = (name: string, was: unknown) => typeof was === "string" && was === print(story, name);
    const all = Object.entries(kept.seen);
    const still = all.flatMap(([id, value]) =>
      Array.isArray(value) && typeof value[0] === "string" && same(id, value[1]) ? [[id, value[0]]] : [],
    );
    if (still.length * 2 < all.length) return NOTHING_SEEN;
    const whole = Array.isArray(kept.whole) ? still.flatMap(([id]) => ((kept.whole as unknown[]).includes(id) ? [id as string] : [])) : [];
    const places = Object.fromEntries(still) as Record<string, string>;
    const taken = isObject(kept.taken)
      ? Object.keys(kept.taken).filter((name) =>
          name.endsWith(`.${TIMEOUT}`) ? hasOwn(places, name.split(".")[0]) : same(name, (kept.taken as Record<string, unknown>)[name]),
        )
      : [];
    return {
      taken,
      seen: places,
      whole,
      options: Object.keys(kept.options).filter((name) => same(name, (kept.options as Record<string, unknown>)[name])),
    };
  } catch {
    return NOTHING_SEEN; // storage is refused, or what is there is not ours
  }
}

export function keepExploration(
  store: ExplorationStore | null,
  storyId: string,
  story: StoryBody,
  { seen, options, whole, taken }: Exploration,
): void {
  try {
    const places = Object.entries(seen).map(([id, way]) => [id, [way, print(story, id)]]);
    store?.setItem(
      KEY + storyId,
      JSON.stringify({
        seen: Object.fromEntries(places),
        whole,
        options: Object.fromEntries(options.map((name) => [name, print(story, name)])),
        taken: Object.fromEntries(taken.map((name) => [name, print(story, name)])),
      }),
    );
  } catch {
    // private browsing or a full quota: it is known until the page closes
  }
}
