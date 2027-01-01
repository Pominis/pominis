/**
 * An ending somebody has written to another story (`parents`, section 9 of the format, names the answers it begins at), shown by a page
 * that knows whose it is (host.ts). Whoever opens it has come for that ending: the answer is marked, the clock at that question stands
 * still the first time, and at any other ending the way there comes first. Pure.
 */
import type { Exploration } from "../studio/features/story/player/exploration.ts";
import { choicesOn, doorAt, picksIn, type Door } from "../studio/features/story/player/door.ts";
import type { ChoiceNode, StoryBody } from "../studio/features/story/core/format.ts";
import { hasOwn } from "../studio/features/story/core/json.ts";
import type { LogEntry } from "../studio/features/story/core/playback.ts";
import { beginning, explore, waysOn, type Ahead } from "../studio/features/story/core/routes.ts";

export interface Added {
  /** "c1.a": the answers of theirs. */
  options: string[];
  /** The endings one comes to by these alone. */
  endings: string[];
}

const splitName = (name: string): [string, string] => [name.slice(0, name.indexOf(".")), name.slice(name.indexOf(".") + 1)];
const nodesWith = (
  story: StoryBody,
  names: readonly string[],
  change: (node: ChoiceNode, options: ReadonlySet<string>) => ChoiceNode,
): StoryBody => {
  const nodes = { ...story.nodes };
  for (const id of new Set(names.map((name) => splitName(name)[0])))
    nodes[id] = change(nodes[id] as ChoiceNode, new Set(names.flatMap((name) => (splitName(name)[0] === id ? [splitName(name)[1]] : []))));
  return { ...story, nodes };
};
const endingsOf = (story: StoryBody, handed?: Record<string, unknown>): Set<string> => {
  const found = new Set<string>();
  for (const { ahead } of explore(story, beginning(story, handed)))
    if (ahead.stop.node !== null && story.nodes[ahead.stop.node].kind === "ending") found.add(ahead.stop.node);
  return found;
};

/** Null: the file names no such answer, or nothing new lies behind it. */
export function addedIn(story: StoryBody, handed?: Record<string, unknown>): Added | null {
  const options = (story.parents?.at(-1)?.options ?? []).filter((name) => {
    const [id, option] = splitName(name);
    const node = hasOwn(story.nodes, id) ? story.nodes[id] : null;
    return node?.kind === "choice" && (node as ChoiceNode).options.some((one) => one.id === option);
  });
  if (!options.length) return null;
  const without = endingsOf(
    nodesWith(story, options, (node, theirs) => ({ ...node, options: node.options.filter((one) => !theirs.has(one.id)) })),
    handed,
  );
  const endings = [...endingsOf(story, handed)].filter((id) => !without.has(id));
  return endings.length ? { options, endings } : null;
}

/** The same story, but nobody is hurried at the questions with an answer of theirs. */
export const unhurried = (story: StoryBody, { options }: Added): StoryBody => nodesWith(story, options, ({ timer: _, ...node }) => node);

/** Whether one of these questions has been answered: `taken` as an Exploration has it, or the log of this viewing. */
export const answeredThere = ({ options }: Added, taken: readonly string[], log: readonly LogEntry[] = []): boolean =>
  options.some((name) => {
    const [id] = splitName(name);
    return taken.some((one) => one.startsWith(`${id}.`)) || log.some((entry) => entry.kind === "choice" && entry.done && entry.node === id);
  });

/** The way to their ending for somebody who has come to another one; null once one of theirs has been reached, or when no way leads there. */
export function wayThere(
  story: StoryBody,
  { options, endings }: Added,
  { seen }: Exploration,
  log: readonly LogEntry[],
  language?: string,
  handed?: Record<string, unknown>,
): Door | null {
  if (endings.some((id) => hasOwn(seen, id) || log.some((entry) => entry.node === id))) return null;
  const open = ({ stop }: Ahead): string | undefined =>
    waysOn(story, stop).find((way): way is string => way !== null && options.includes(`${stop.node}.${way}`));
  // as they have come here themselves, where that leads past it; else the shortest way
  for (const { ahead, before } of [...choicesOn(story, picksIn(log), handed)].reverse()) {
    const way = open(ahead);
    if (way !== undefined) return doorAt(story, { ahead, before, mine: true, way }, language);
  }
  for (const { ahead, picks } of explore(story, beginning(story, handed))) {
    if (ahead.stop.node === null || story.nodes[ahead.stop.node].kind !== "choice") continue;
    const way = open(ahead);
    if (way !== undefined) return doorAt(story, { ahead, before: picks, mine: false, way }, language);
  }
  return null;
}
