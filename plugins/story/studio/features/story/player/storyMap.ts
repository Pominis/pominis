/**
 * The viewer's map of a story: which places it shows, in which order and how
 * they hang together. Pure.
 *
 * What is on it. Places are scenes, choices and endings; branches and extension
 * nodes are passed through, since no viewer sees them. A place that was seen is
 * there by name. From a seen place every way on is there too, but whatever lies
 * behind a way nobody has taken is one single "open" mark, however much it is:
 * no title, no number, no kind. So a story of 200 scenes is as long as what
 * somebody has seen of it. An option that was never on screen has no name
 * either.
 *
 * Layout. One column from top to bottom, like a line of the underground: the
 * trunk runs down, the ways of a fork leave it to the right, one below the
 * other, and come back where they meet again. When they do not meet, the
 * longest one goes on as the trunk, so the column gets hardly any narrower
 * however many forks there are. Every place is drawn once; a way that leads to
 * a place drawn elsewhere (always so in a loop) ends in a line that names it.
 */
import { TIMEOUT, isExtension, type ChoiceNode, type EndingNode, type ExtensionNode, type StoryBody } from "../core/format.ts";
import { hasOwn } from "../core/json.ts";
import type { LogEntry } from "../core/playback.ts";
import { isPlace, type Exploration } from "./exploration.ts";

export interface MapWay {
  /** The options that go this way ("c1" and "a"); none for a way that has no name. */
  options: Array<{ option: string; now: boolean }>;
  /** Taken in this viewing. */
  now: boolean;
  items: MapItem[];
  /** It comes back to the trunk. */
  joins: boolean;
}

export type MapItem =
  | {
      kind: "place";
      node: string;
      /** On the way of this viewing. */
      now: boolean;
      /** The ways of a fork; none where the story simply goes on. */
      ways: MapWay[];
      /** The options whose way goes on as the trunk below. */
      then: MapWay["options"];
    }
  /** Something nobody has seen yet. */
  | { kind: "open"; now: boolean }
  /** A place drawn elsewhere: `back` further up on this way (a loop). */
  | { kind: "link"; node: string; back: boolean; now: boolean };

/** The places right behind a link, branches and extension nodes passed through. */
function placesBehind(story: StoryBody, to: string | undefined): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const todo = [to];
  while (todo.length) {
    const id = todo.shift();
    if (id === undefined || seen.has(id) || !hasOwn(story.nodes, id)) continue;
    seen.add(id);
    const node = story.nodes[id];
    if (node.kind === "branch") todo.push(...node.cases.map((item) => item.to), node.else);
    // every player so far goes on with the fallback's outcome, so the others are no ways of this story
    else if (isExtension(node)) todo.push((node as ExtensionNode).outcomes[node.fallback.outcome]?.to);
    else found.push(id);
  }
  return found;
}

/** The ways on of a place: by option at a choice, else the one without a name. */
function waysOf(story: StoryBody, id: string): Array<{ option: string | null; to: string[] }> {
  const node = story.nodes[id];
  if (node.kind === "scene") return [{ option: null, to: placesBehind(story, node.next) }];
  if (node.kind !== "choice") return [];
  const { options, timeout } = node as ChoiceNode;
  const ways: Array<{ option: string | null; to: string[] }> = options.map((option) => ({
    option: option.id,
    to: placesBehind(story, option.to),
  }));
  return timeout ? [...ways, { option: TIMEOUT, to: placesBehind(story, timeout.to) }] : ways;
}

/** Endings the story can come to in this player; those where it goes on in another episode do not count, unless all of them do, and setbacks are none. */
export function countedEndings(story: StoryBody): string[] {
  const seen = new Set<string>(placesBehind(story, story.start));
  for (const id of seen) for (const way of waysOf(story, id)) for (const to of way.to) seen.add(to);
  const ends = Object.keys(story.nodes).filter((id) => {
    const node = story.nodes[id];
    return seen.has(id) && node.kind === "ending" && !node.setback;
  });
  const over = ends.filter((id) => !(story.nodes[id] as EndingNode).continues);
  return over.length ? over : ends;
}

interface Way {
  options: MapWay["options"];
  now: boolean;
  to: string;
}

/** Marks of what nobody has seen: they stand between the ids of places, which never contain a space. */
const isOpen = (id: string) => id.includes(" ");

/** The part of the story that is on the map: seen places, and one mark for each way into the unknown. */
function knownPart(story: StoryBody, { seen, options }: Exploration, log: readonly LogEntry[]) {
  const known = (id: string) => hasOwn(seen, id);
  const shown = new Set(options);
  const taken = new Set<string>();
  /** Which places followed which in this viewing. */
  const steps = new Set<string>();
  let last: string | null = null;
  let way: string | null = null;
  for (const entry of log) {
    // passed on the way to a start point is also passed in this viewing
    if (!isPlace({ ...entry, skipped: false })) continue;
    if (last !== null) steps.add(`${last} ${way ?? ""} ${entry.node}`);
    last = entry.node;
    way = entry.kind === "choice" ? entry.option ?? null : null;
    if (way !== null) taken.add(`${entry.node}.${way}`);
  }
  const out = new Map<string, Way[]>();
  /** The seen places that the unknown behind these places leads back to. */
  const exits = (from: string[]): string[] => {
    const found = new Set<string>();
    const passed = new Set(from);
    for (const id of passed) for (const next of waysOf(story, id).flatMap((item) => item.to)) (known(next) ? found : passed).add(next);
    return [...found];
  };
  const open = (from: string, name: string, to: string[]): string => {
    const id = `${from} ${name}`;
    out.set(
      id,
      exits(to).map((place) => ({ options: [], now: false, to: place })),
    );
    return id;
  };
  for (const id of Object.keys(seen)) {
    if (!hasOwn(story.nodes, id)) continue;
    const ways: Way[] = [];
    const add = (to: string, option: string | null, now: boolean) => {
      const same = ways.find((item) => item.to === to);
      const named = option === null ? [] : [{ option, now }];
      if (same) {
        same.options.push(...named);
        same.now ||= now;
      } else ways.push({ options: named, now, to });
    };
    const hidden: string[] = [];
    for (const { option, to } of waysOf(story, id)) {
      const name = option === null ? null : `${id}.${option}`;
      if (name !== null && option !== TIMEOUT && !shown.has(name) && !taken.has(name)) {
        hidden.push(...to.filter((place) => !known(place)));
        continue;
      }
      const unseen = to.filter((place) => !known(place));
      for (const place of to.filter(known)) add(place, option, steps.has(`${id} ${option ?? ""} ${place}`));
      if (unseen.length)
        add(
          open(id, option ?? "", unseen),
          option,
          unseen.some((place) => steps.has(`${id} ${option ?? ""} ${place}`)),
        );
    }
    // options that were never on screen: that there is more, and nothing else
    if (hidden.length) add(open(id, "hidden", hidden), null, false);
    out.set(id, ways);
  }
  const now = new Set(log.filter((entry) => isPlace({ ...entry, skipped: false })).map((entry) => entry.node));
  const first = placesBehind(story, story.start);
  const root = first.find(known) ?? open("", "start", first);
  return { out, root, now };
}

export function storyMap(story: StoryBody, exploration: Exploration, log: readonly LogEntry[]): MapItem[] {
  const { out, root, now } = knownPart(story, exploration, log);
  const order: string[] = []; // the last one first
  const back = new Set<string>(); // links that close a circle
  {
    const state = new Map<string, "open" | "done">();
    const walk = (from: string) => {
      const frames = [{ id: from, at: 0 }];
      state.set(from, "open");
      while (frames.length) {
        const frame = frames[frames.length - 1];
        const next = (out.get(frame.id) ?? [])[frame.at++];
        if (!next) {
          state.set(frame.id, "done");
          order.push(frame.id);
          frames.pop();
        } else if (state.get(next.to) === "open") back.add(`${frame.id}>${next.to}`);
        else if (!state.has(next.to)) {
          state.set(next.to, "open");
          frames.push({ id: next.to, at: 0 });
        }
      }
    };
    walk(root);
    // seen before the story was changed, and no known way leads there now
    for (const id of out.keys()) if (!isOpen(id) && !state.has(id)) walk(id);
  }
  /** Smaller comes first on every way. */
  const rank = new Map(order.map((id, index) => [id, order.length - index]));
  const ahead = (id: string) => (out.get(id) ?? []).filter((way) => !back.has(`${id}>${way.to}`));
  /** Everything behind a place, itself included. */
  const behind = new Map<string, Set<string>>();
  for (const id of order) behind.set(id, new Set([id, ...ahead(id).flatMap((way) => [...behind.get(way.to)!])]));

  const drawn = new Set<string>();
  /** Draws from `id` down to where `stops` take over (the places where ways around this one meet again). */
  const draw = (start: string, stops: readonly string[], startNow: boolean): { items: MapItem[]; joins: boolean } => {
    const items: MapItem[] = [];
    let id = start;
    let onWay = startNow;
    const link = (node: string, isBack: boolean, isNow: boolean) => {
      if (!isOpen(node)) items.push({ kind: "link", node, back: isBack, now: isNow });
    };
    for (;;) {
      if (stops.length && id === stops[stops.length - 1]) return { items, joins: true };
      if (drawn.has(id) || stops.some((stop) => behind.get(stop)!.has(id))) {
        // the unknown says only that it is there, not where it leads
        const last = items[items.length - 1];
        if (last?.kind !== "open") link(id, false, onWay);
        return { items, joins: false };
      }
      drawn.add(id);
      const ways = out.get(id) ?? [];
      if (isOpen(id)) {
        items.push({ kind: "open", now: onWay });
        const next = [...ways].sort((a, b) => rank.get(a.to)! - rank.get(b.to)!);
        const to = next.find((way) => way.to === stops[stops.length - 1]) ?? next[0];
        if (!to) return { items, joins: false };
        id = to.to;
        onWay = onWay && now.has(id);
        continue;
      }
      const item: MapItem & { kind: "place" } = { kind: "place", node: id, now: now.has(id), ways: [], then: [] };
      items.push(item);
      const isBack = (way: Way) => back.has(`${id}>${way.to}`);
      if (!ways.length) return { items, joins: false };
      if (ways.length === 1 && !ways[0].options.length) {
        if (isBack(ways[0])) {
          link(ways[0].to, true, ways[0].now);
          return { items, joins: false };
        }
        onWay = ways[0].now;
        id = ways[0].to;
        continue;
      }
      const forward = ways.filter((way) => !isBack(way));
      const side = (way: Way, more: readonly string[]): MapWay => {
        if (isBack(way))
          return { options: way.options, now: way.now, joins: false, items: [{ kind: "link", node: way.to, back: true, now: way.now }] };
        return { options: way.options, now: way.now, ...draw(way.to, more, way.now) };
      };
      // the first place that two of the ways come to
      const reached = new Map<string, number>();
      for (const way of forward) for (const place of behind.get(way.to)!) reached.set(place, (reached.get(place) ?? 0) + 1);
      const shared = [...reached].filter(([, count]) => count > 1).map(([place]) => place);
      const meet = forward.length === 1 && ways.length === 1 ? forward[0].to : shared.sort((a, b) => rank.get(a)! - rank.get(b)!)[0];
      const outside = meet !== undefined && stops.some((stop) => behind.get(stop)!.has(meet));
      if (meet !== undefined && !outside) {
        const all = ways.map((way) => side(way, [...stops, meet]));
        onWay = now.has(id) && now.has(meet) && all.some((way) => way.now && way.joins);
        // a way without a name that leads straight on is the trunk itself
        item.ways = all.filter((way) => way.options.length || way.items.length);
        id = meet;
        continue;
      }
      // no meeting: the longest way goes on as the trunk; where all are short, they stand side by side
      const length = (way: Way) => behind.get(way.to)!.size;
      const main = outside ? undefined : [...forward].sort((a, b) => length(b) - length(a))[0];
      if (!main || length(main) < 2) {
        item.ways = ways.map((way) => side(way, stops));
        return { items, joins: item.ways.some((way) => way.joins) };
      }
      item.ways = ways.filter((way) => way !== main).map((way) => side(way, stops));
      item.then = main.options;
      onWay = main.now;
      id = main.to;
    }
  };
  const { items } = draw(root, [], true);
  for (const id of [...order].reverse())
    if (!isOpen(id) && !drawn.has(id)) items.push({ kind: "open", now: false }, ...draw(id, [], false).items);
  return items;
}
