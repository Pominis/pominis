/**
 * The way to an ending nobody here has seen yet: which choice the end page offers next, in its own words. Of all choices this viewer
 * knows it is the one with the fewest picks between it and such an ending, by an option that is new to them; of several the last one of
 * this viewing. An option that was picked before is new again where it now leads straight to such an ending, because something else was
 * done before: then it has no mark either (`pickedBefore`). An ending that is hidden, that breaks off, or that goes on in another episode opens no door (where all of
 * them go on, each does): when only such are left there is none, and nothing says so. Pure.
 */
import { pickText, type ChoiceNode, type EndingNode, type StoryBody } from "../core/format.ts";
import { hasOwn } from "../core/json.ts";
import type { LogEntry, PlaybackStart } from "../core/playback.ts";
import { beginning, explore, goOn, waysOn, type Ahead } from "../core/routes.ts";
import type { Exploration } from "./exploration.ts";
import { countedEndings } from "./storyMap.ts";

export interface Door {
  choice: string;
  /** What is asked there; without a question what one can do. */
  words: string;
  start: PlaybackStart;
  /** The other answer, by which one comes to it, and the place right behind it. */
  answer: string;
  behind: PlaybackStart;
}
const BEFORE = 3; // seconds of the scene before a choice that are shown again
const STOPS = 500;

/** The choices on the way of these picks, each as it was found, with the picks before it. */
export function choicesOn(
  story: StoryBody,
  picks: readonly string[],
  handed?: Record<string, unknown>,
): { ahead: Ahead; before: string[] }[] {
  const found: { ahead: Ahead; before: string[] }[] = [];
  let ahead = beginning(story, handed);
  let taken = 0;
  for (let stops = 0; stops < STOPS; stops += 1) {
    const id = ahead.stop.node;
    if (id === null || story.nodes[id].kind === "ending") break;
    const ways = waysOn(story, ahead.stop);
    let pick = ways[0];
    if (story.nodes[id].kind === "choice") {
      found.push({ ahead, before: picks.slice(0, taken) });
      if (taken >= picks.length) break;
      pick = picks[taken++];
    }
    if (!ways.includes(pick)) break;
    ahead = goOn(story, ahead, pick);
  }
  return found;
}
/** What was picked in this viewing, in order. */
export const picksIn = (log: readonly LogEntry[]): string[] =>
  log.flatMap((entry) => (entry.kind === "choice" && entry.done && entry.by !== "only" && entry.option ? [entry.option] : []));

/** The endings nobody here has seen, those left out of which nothing is said. */
const unseen = (story: StoryBody, { seen }: Exploration, log: readonly LogEntry[]): Set<string> =>
  new Set(
    countedEndings(story).filter(
      (id) => !(story.nodes[id] as EndingNode).hidden && !hasOwn(seen, id) && !log.some((entry) => entry.node === id),
    ),
  );
/** How many picks lie between what this way leads to and the nearest of these endings; Infinity: none is there. `most`: what is further away does not count. */
function far(story: StoryBody, from: Ahead, way: string, open: ReadonlySet<string>, most = Infinity): number {
  for (const { ahead, picks } of explore(story, goOn(story, from, way))) {
    if (picks.length >= most) break;
    if (ahead.stop.node !== null && open.has(ahead.stop.node)) return picks.length;
  }
  return Infinity;
}
/** The options of the choice that is open now which this viewer has picked before, and which lead to nothing new. */
export function pickedBefore(story: StoryBody, known: Exploration, log: readonly LogEntry[], handed?: Record<string, unknown>): string[] {
  const here = choicesOn(story, picksIn(log), handed).at(-1)?.ahead;
  const id = here?.stop.node;
  if (!here || !id || !known.taken.some((name) => name.startsWith(`${id}.`))) return [];
  const open = unseen(story, known, log);
  return waysOn(story, here.stop).flatMap((way) =>
    way !== null && known.taken.includes(`${id}.${way}`) && far(story, here, way, open, 1) > 0 ? [`${id}.${way}`] : [],
  );
}

export function doorOf(
  story: StoryBody,
  exploration: Exploration,
  log: readonly LogEntry[],
  language?: string,
  handed?: Record<string, unknown>,
): Door | null {
  const { seen, taken } = exploration;
  const open = unseen(story, exploration, log);
  if (!open.size) return null;
  const known = new Set([
    ...taken,
    ...log.flatMap((entry) => (entry.kind === "choice" && entry.option ? [`${entry.node}.${entry.option}`] : [])),
  ]);
  let best: { cost: number; ahead: Ahead; before: string[]; mine: boolean; way: string } | null = null;
  const look = (ahead: Ahead, before: string[], mine: boolean, any: boolean) => {
    const id = ahead.stop.node!;
    for (const way of waysOn(story, ahead.stop)) {
      if (way === null) continue;
      const cost = far(story, ahead, way, open, best?.cost ?? Infinity);
      if (cost < (best?.cost ?? Infinity) && (any || cost === 0 || !known.has(`${id}.${way}`))) best = { cost, ahead, before, mine, way };
    }
  };
  // this viewing first, from its end; then what was seen on other days, the furthest first
  const mine = choicesOn(story, picksIn(log), handed);
  const all = [...mine].reverse().map((item) => ({ ...item, mine: true }));
  const others = Object.entries(seen).filter(
    ([id]) => hasOwn(story.nodes, id) && story.nodes[id].kind === "choice" && !mine.some(({ ahead }) => ahead.stop.node === id),
  );
  for (const [id, way] of others.sort((a, b) => b[1].length - a[1].length)) {
    const last = choicesOn(story, way ? way.split("-") : [], handed).at(-1);
    if (last?.ahead.stop.node === id) all.push({ ...last, mine: false });
  }
  // by what is new to them; when that opens nothing more, by what they know
  for (const any of [false, true]) if (!best) for (const item of all) look(item.ahead, item.before, item.mine, any);
  const found = best as { cost: number; ahead: Ahead; before: string[]; mine: boolean; way: string } | null;
  if (!found) return null;
  return doorAt(story, found, language);
}

/** The door by one answer of a choice: `before` are the picks that lead to it, `mine`: those of this viewing. */
export function doorAt(story: StoryBody, found: { ahead: Ahead; before: string[]; mine: boolean; way: string }, language?: string): Door {
  const choice = found.ahead.stop.node!;
  const say = (text: ChoiceNode["prompt"]) => pickText(text, story.languages.default, language).trim();
  const words =
    say((story.nodes[choice] as ChoiceNode).prompt) ||
    found.ahead.stop.options
      .map(({ option }) => say(option.label))
      .filter(Boolean)
      .join(" / ");
  const start: PlaybackStart = { choice, secondsBefore: BEFORE, ...(found.mine ? {} : { picks: found.before }) };
  const other = found.ahead.stop.options.find(({ option }) => option.id === found.way);
  const next = goOn(story, found.ahead, found.way).stop.node;
  // a road that begins with another question or is an ending at once is taken at its choice
  const behind: PlaybackStart =
    next !== null && story.nodes[next].kind === "scene" ? { node: next, picks: [...found.before, found.way] } : start;
  return { choice, words, start, answer: other ? say(other.option.label) : words, behind };
}
