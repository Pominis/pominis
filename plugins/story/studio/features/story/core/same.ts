/**
 * Choices behind which nothing differs, out of the walk over every state (walk.ts): whatever one picks, the same comes, and nothing that can
 * still come asks which it was. A variable that is set and never read, or read only where nobody can get any more, makes no difference.
 *
 * Two states are the same story from there on when they show the same and every way on from the one leads to the same story as that way from
 * the other. That is asked of the pairs of states one gets to by the same picks: whoever comes round to a pair again has found no
 * difference on that way. Most choices are done with their first pair.
 */
import type { ChoiceNode, SceneNode, StoryBody, Text } from "./format.ts";
import { isBlank, own } from "./json.ts";
import type { Paths } from "./walk.ts";

/** What a package or a project keeps of a scene besides its node. */
const MEDIA = ["clips", "pictures", "sounds", "voices"] as const;
type Media = Partial<Record<(typeof MEDIA)[number], Record<string, unknown>>>;

const contents = new WeakMap<object, Map<string, string>>();
/** What is in a file, where the package lists it, else its name: a packer names voices and captions by their scene, so one voice can have two names. */
export function contentOf(story: StoryBody): (path: string) => string {
  const { files } = story as { files?: { path: string; sha256: string }[] };
  if (!files) return (path) => path;
  if (!contents.has(files)) contents.set(files, new Map(files.map(({ path, sha256 }) => [path, sha256])));
  const hashes = contents.get(files)!;
  return (path) => hashes.get(path) ?? path;
}

/** Everything one sees, hears and reads at a scene or a choice; null where there is nothing yet, or at another node. */
function shownAt(story: StoryBody, id: string): unknown[] | null {
  const node = story.nodes[id];
  const content = contentOf(story);
  const kept = MEDIA.map((what) =>
    JSON.stringify(own((story as Media)[what] ?? {}, id), (_, value) => (typeof value === "string" ? content(value) : value)),
  );
  const { studio } = story as { studio?: { clips?: Record<string, { source?: unknown; pictures?: unknown[] }> } };
  if (node.kind === "scene") {
    const { title, text, music, choiceAt } = node as SceneNode;
    const bound = own(studio?.clips ?? {}, id);
    const words = Object.values(typeof text === "object" ? text : { text: text ?? "" });
    const seen = kept[0] || kept[1] || bound?.source || bound?.pictures?.length;
    if (!seen && words.every(isBlank)) return null;
    return [node.kind, seen ? null : title, text, music, choiceAt, bound, ...kept]; // a card has its title on it
  }
  if (node.kind !== "choice") return null;
  const { prompt, timer, options, default: first } = node as ChoiceNode;
  return [
    node.kind,
    prompt,
    timer,
    options.findIndex((option) => option.id === first),
    options.map(({ label, place, otherwise, lockedText }) => [label, place, otherwise, lockedText]),
    ...kept,
  ];
}

const equal = (a: unknown, b: unknown) => a === b || (typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));

/** Whether a viewer cannot tell the two apart: one node, or two with the very same clip or pictures, words and options. */
export function alike(story: StoryBody, a: string, b: string): boolean {
  if (a === b) return true;
  const [one, other]: ({ kind: string; text?: Text; prompt?: Text } | undefined)[] = [own(story.nodes, a), own(story.nodes, b)];
  // nearly all are told apart by their words
  if (!one || !other || one.kind !== other.kind || !equal(one.text, other.text) || !equal(one.prompt, other.prompt)) return false;
  const [here, there] = [shownAt(story, a), shownAt(story, b)];
  return here !== null && there !== null && here.every((part, index) => equal(part, there[index]));
}

/** The nodes that are `alike` an earlier one, with that one: part of what decides where a choice makes no difference (`waysKey`). */
export function twins(story: StoryBody): Array<[string, string]> {
  const first = new Map<string, string>();
  return Object.keys(story.nodes).flatMap((id): Array<[string, string]> => {
    const shown = shownAt(story, id);
    if (!shown) return [];
    const name = JSON.stringify(shown);
    if (first.has(name)) return [[id, first.get(name)!]];
    first.set(name, id);
    return [];
  });
}

/** What leads on from a state, by its place in the node ("/options/0/to" without the end): the same for two nodes that are alike. */
export const waysFrom = ({ nodeOf, edges, begins, until }: Paths, at: number): Array<{ way: string; to: number }> =>
  edges.slice(begins[at], until[at]).map(({ to, place }) => ({ way: place.slice(7 + nodeOf[at].length), to }));

/** States behind which something is not known: a way that leads nowhere yet, or one on which the player would stop. */
export function unsure({ loose, back }: Paths): Set<number> {
  const found = new Set(loose);
  if (back[0].length) found.add(0);
  for (const at of found) for (const { from } of back[at]) found.add(from); // a set goes on through what is added to it
  return found;
}

/** The choices at which two ways or more can be taken and all of them lead to the same story, in whatever state one gets there. */
export function sameEitherWay(story: StoryBody, paths: Paths): string[] {
  if (!paths.complete) return [];
  const { nodeOf, edges, begins, until } = paths;
  const same = sameness(story, paths);
  const open = unsure(paths);
  const found = new Map<string, boolean>();
  for (let at = 1; at < nodeOf.length; at += 1) {
    const id = nodeOf[at];
    if (story.nodes[id].kind !== "choice" || found.get(id) === false) continue;
    if (open.has(at)) found.set(id, false);
    else if (until[at] - begins[at] > 1) {
      let all = true;
      for (let next = begins[at] + 1; all && next < until[at]; next += 1) all = same(edges[begins[at]].to, edges[next].to);
      found.set(id, all);
    }
  }
  return Object.keys(story.nodes).filter((id) => found.get(id));
}

/** Two states that are compared, and how far their ways on have been. */
interface Pair {
  a: number;
  b: number;
  name: number;
  next: number;
  /** When it was gone into, and the earliest pair that is still open to which its ways come round: it holds if that one does. */
  at: number;
  low: number;
}

/** Whether two states are the same story from there on. What is found out about a pair is kept, so that no pair is looked at twice. */
function sameness(story: StoryBody, { nodeOf, edges, begins, until, remarks, handed }: Paths): (one: number, other: number) => boolean {
  const as = new Map<number, number>(); // a state that is the same as another one, by that one
  const differ = new Set<number>();
  const first = (at: number): number => {
    for (let up = as.get(at); up !== undefined; up = as.get(at)) at = up;
    return at;
  };
  const looksSame = (a: number, b: number): boolean => {
    const count = until[a] - begins[a];
    if (count !== until[b] - begins[b] || remarks[a] !== remarks[b] || handed[a] !== handed[b] || !alike(story, nodeOf[a], nodeOf[b]))
      return false;
    for (let way = 0; way < count; way += 1)
      if (edges[begins[a] + way].place.slice(7 + nodeOf[a].length) !== edges[begins[b] + way].place.slice(7 + nodeOf[b].length))
        return false;
    return true;
  };
  return (one, other) => {
    // as the circles of a graph are found (Tarjan, 1972): `open` has every pair of which it is not known yet, `around` those one is inside of
    const [around, open]: Pair[][] = [[], []];
    const known = new Map<number, Pair>();
    let count = 0;
    /** Goes into a pair; false when it differs. */
    const into = (a: number, b: number): boolean => {
      if (a === b || first(a) === first(b)) return true;
      const name = Math.min(a, b) * nodeOf.length + Math.max(a, b);
      const met = known.get(name);
      if (met) around.at(-1)!.low = Math.min(around.at(-1)!.low, met.at);
      else if (differ.has(name) || !looksSame(a, b)) {
        differ.add(name);
        return false;
      } else {
        const pair = { a, b, name, next: 0, at: count, low: count };
        count += 1;
        known.set(name, pair);
        around.push(pair);
        open.push(pair);
      }
      return true;
    };
    let good = into(one, other);
    while (good && around.length) {
      const pair = around.at(-1)!;
      if (pair.next < until[pair.a] - begins[pair.a]) {
        good = into(edges[begins[pair.a] + pair.next].to, edges[begins[pair.b] + pair.next].to);
        pair.next += 1;
        continue;
      }
      around.pop();
      if (pair.low < pair.at) around.at(-1)!.low = Math.min(around.at(-1)!.low, pair.low);
      else
        for (const sure of open.splice(open.lastIndexOf(pair))) {
          known.delete(sure.name);
          if (first(sure.a) !== first(sure.b)) as.set(first(sure.a), first(sure.b));
        }
    }
    for (const { name } of around) differ.add(name); // each of them leads to where the two differ
    return good;
  };
}
