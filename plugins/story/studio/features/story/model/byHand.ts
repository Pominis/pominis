/**
 * A story made by hand: the first card makes the story, a new one follows the card that is chosen, one is put into a line between two,
 * and what still lacks is said in words. Every id is chosen here, as in edits.ts. Pure; plugins/story/test/hand.test.mjs.
 */
import {
  MESSAGE,
  TIMEOUT,
  applyOps,
  linesOf,
  links,
  successors,
  type ChoiceNode,
  type Op,
  type PictureRef,
  type Point,
  type SceneNode,
  type Story,
} from "../core/index.ts";
import { COLUMN_GAP, HANDLE_NEXT, NODE_SIZE, linkHandle, nodeHeight, nodeWidth, viewKind, type NewKind } from "./graphView.ts";
import { addNodeOp, handleOption, nudgeOps, type NewNodeText } from "./edits.ts";
import { clipOf } from "./clips.ts";
import { inOrder } from "./media.ts";
import { plain } from "./storyText.ts";

/** An empty story, as one is that comes from an outline; taking it back leaves the project without one. */
export const emptyStoryOp = (title: string, language: string, aspect: "9:16" | "16:9" = "9:16"): Op => ({
  op: "replace",
  story: {
    format: "pominis.story",
    formatVersion: 3,
    episode: { title, aspect },
    languages: { default: language },
    nodes: {},
    studio: { clips: {}, layout: {}, playtest: { routes: {} } },
  },
});
/** What has been written in it, without the names cards are given. */
const written = (story: Story | null) =>
  Object.values(story?.nodes ?? {})
    .flatMap((node) =>
      node.kind === "scene" ? [node.text] : node.kind === "choice" ? [node.prompt, ...node.options.map((option) => option.label)] : [],
    )
    .filter((text) => typeof text === "string")
    .join("")
    .replace(/[^\p{L}]/gu, "");
/** A story begun by hand is in the language it is written in, not in the window's: its first words decide, until there is more of it than a word or two. */
export function spokenOps(story: Story | null, ops: Op[]): Op[] {
  if (
    !story ||
    written(story).length > 12 ||
    (story.languages.text?.length ?? 0) > 1 ||
    Object.values(story.studio.clips).some((clip) => clip.voices) ||
    ops.some((op) => op.op === "setField" && op.field === "languages.default")
  )
    return ops;
  const next = applyOps(story, ops);
  if (!next.ok) return ops;
  const words = written(next.story);
  const own = story.languages.default;
  const tongue =
    !words || words === written(story)
      ? own
      : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(words)
      ? "ja"
      : /\p{Script=Hangul}/u.test(words)
      ? "ko"
      : /\p{Script=Han}/u.test(words) && own !== "ja" // a word or two in signs alone may be either
      ? "zh-CN"
      : /^\p{Script=Latin}+$/u.test(words) && /^(zh|ja|ko)\b/.test(own)
      ? "en"
      : own;
  return tongue === own || own.split("-")[0] === tongue.split("-")[0]
    ? ops
    : [...ops, { op: "setField", field: "languages.default", value: tongue }];
}
/** The first card. A scene is where the story begins; so is the first scene that comes after something else. */
export const beginsOps = (story: Story, kind: NewKind, id: string): Op[] =>
  kind === "scene" && (story.start === undefined || !Object.hasOwn(story.nodes, story.start))
    ? [{ op: "setField", field: "start", value: id }]
    : [];

/** "Scene 3": the first number whose name nobody has. */
export function numbered(story: Story | null, say: (count: number) => string): string {
  const taken = new Set(Object.values(story?.nodes ?? {}).map((node) => plain(story!, node.title).trim()));
  let count = 1;
  while (taken.has(say(count))) count += 1;
  return say(count);
}

/** The ways on of a card that lead nowhere yet, as ports, in their order. */
export function openWays(story: Story, id: string): string[] {
  const node = Object.hasOwn(story.nodes, id) ? story.nodes[id] : undefined;
  if (!node || node.kind === "ending") return [];
  return links(node)
    .filter((link) => (link.to === undefined || !Object.hasOwn(story.nodes, link.to)) && link.name !== TIMEOUT)
    .map(linkHandle);
}
const goes = (from: string, handle: string, to: string): Op => {
  const option = handleOption(handle);
  return option === undefined ? { op: "connect", from, to } : { op: "connect", from, option, to };
};
const onward = (id: string, kind: NewKind, to: string | undefined): Op[] =>
  to === undefined || kind === "ending"
    ? []
    : kind === "scene"
    ? [{ op: "connect", from: id, to }]
    : kind === "branch"
    ? [{ op: "connect", from: id, option: "else", to }]
    : [{ op: "connect", from: id, option: "a", to }]; // the other option is the new one: where it leads is asked
const heightOf = (kind: NewKind) =>
  kind === "choice"
    ? NODE_SIZE.choice.base + 2 * NODE_SIZE.choice.option
    : kind === "branch"
    ? NODE_SIZE.rules.base + 2 * NODE_SIZE.rules.option
    : NODE_SIZE[kind].height;

/** At this distance from the left the nearest free place up or down. `taken`: loose things on the board, in the story's measure. */
export function besides(
  story: Story,
  positions: Readonly<Record<string, Point>>,
  at: Point,
  size: { width: number; height: number },
  taken: readonly (Point & { width: number; height: number })[] = [],
): Point {
  const boxes = [
    ...Object.keys(story.nodes)
      .filter((id) => positions[id])
      .map((id) => ({ ...positions[id], width: nodeWidth(viewKind(story.nodes[id])), height: nodeHeight(story, id) })),
    ...taken,
  ];
  const free = (y: number) =>
    !boxes.some(
      (one) => at.x < one.x + one.width + 8 && one.x < at.x + size.width + 8 && y < one.y + one.height + 14 && one.y < y + size.height + 14,
    );
  for (let step = 0; step < 200; step += 1)
    for (const y of step ? [at.y + step * 12, at.y - step * 12] : [at.y]) if (free(y)) return { x: at.x, y };
  return at;
}

/** A new card after the one that is chosen, joined to its first way that leads nowhere yet: what one adds goes on from where one is. Null: there is no such way. */
export function followOps(
  story: Story,
  positions: Readonly<Record<string, Point>>,
  kind: NewKind,
  from: string,
  text: NewNodeText,
  taken: readonly (Point & { width: number; height: number })[] = [],
  handle: string | undefined = openWays(story, from)[0],
): { id: string; ops: Op[] } | null {
  const place = positions[from];
  if (handle === undefined || !place) return null;
  const node = story.nodes[from];
  const all = links(node);
  const row = all.findIndex((link) => linkHandle(link) === handle);
  const height = heightOf(kind);
  const lead = nodeHeight(story, from);
  const middle = place.y + lead / 2 + (handle === HANDLE_NEXT ? 0 : (row - (all.length - 1) / 2) * (height + 14));
  const at = besides(
    story,
    positions,
    { x: place.x + nodeWidth(viewKind(node)) + COLUMN_GAP, y: middle - height / 2 },
    { width: nodeWidth(kind), height },
    taken,
  );
  const { id, op } = addNodeOp(story, kind, at, text);
  return { id, ops: [op, goes(from, handle, id), ...beginsOps(story, kind, id)] };
}

/** What comes after a line and stands right of it makes room for a card that is put into it; the other ways stay. */
function roomOps(
  story: Story,
  positions: Readonly<Record<string, Point>>,
  source: string,
  target: string,
  width: number,
  held: readonly string[] = [],
): Op[] {
  const [from, to] = [positions[source], positions[target]];
  if (!from || !to) return [];
  const right = from.x + nodeWidth(viewKind(story.nodes[source]));
  const lacks = right + width + 2 * COLUMN_GAP - to.x;
  if (to.x < right || lacks <= 0) return [];
  const after = new Set<string>();
  const walk = [target];
  while (walk.length) {
    const id = walk.pop()!;
    if (after.has(id)) continue;
    after.add(id);
    walk.push(...successors(story, id));
  }
  return nudgeOps(
    positions,
    [...after].filter((id) => id !== source && !held.includes(id) && positions[id] && positions[id].x >= to.x - 1),
    lacks,
    0,
  );
}
/** What stands where the new card comes makes room for it to the right: it is not in its way. */
const without = (story: Story, id: string): Story => ({
  ...story,
  nodes: Object.fromEntries(Object.entries(story.nodes).filter(([one]) => one !== id)),
});
/** A new card into the line that leaves `source` by `handle`: the line leads to it, and it leads on to where the line led. */
export function betweenOps(
  story: Story,
  positions: Readonly<Record<string, Point>>,
  kind: "scene" | "choice" | "branch",
  source: string,
  handle: string,
  text: NewNodeText,
  /** Loose things on the board: given, the card keeps clear of them and of the other cards, as two ways may lead to one place. */
  taken?: readonly (Point & { width: number; height: number })[],
): { id: string; ops: Op[] } | null {
  const to = links(story.nodes[source]).find((link) => linkHandle(link) === handle)?.to;
  const from = positions[source];
  const next = to === undefined ? undefined : positions[to];
  if (to === undefined || !from || !next) return null;
  const place = { x: from.x + nodeWidth(viewKind(story.nodes[source])) + COLUMN_GAP, y: next.y };
  const at = taken ? besides(without(story, to), positions, place, { width: nodeWidth(kind), height: heightOf(kind) }, taken) : place;
  const { id, op } = addNodeOp(story, kind, at, text);
  return { id, ops: [...roomOps(story, positions, source, to, nodeWidth(kind)), op, goes(source, handle, id), ...onward(id, kind, to)] };
}
/** Whether a card can be let go on a line: nothing leads to it, and it does not lead on by itself. */
export const loose = (story: Story, id: string): boolean =>
  Object.hasOwn(story.nodes, id) &&
  ["scene", "choice"].includes(story.nodes[id].kind) &&
  !successors(story, id).length &&
  !Object.keys(story.nodes).some((other) => successors(story, other).includes(id));
/** A card that is there already, let go on a line, goes into it. */
export function intoOps(story: Story, positions: Readonly<Record<string, Point>>, id: string, source: string, handle: string): Op[] {
  const to = links(story.nodes[source]).find((link) => linkHandle(link) === handle)?.to;
  if (to === undefined || to === id || source === id || !loose(story, id) || !positions[source] || !positions[to]) return [];
  const kind = story.nodes[id].kind as "scene" | "choice";
  const [from, next] = [positions[source], positions[to]];
  const width = nodeWidth(kind);
  const right = from.x + nodeWidth(viewKind(story.nodes[source]));
  const ops: Op[] = [goes(source, handle, id)];
  if (kind === "scene") ops.push({ op: "connect", from: id, to });
  else
    for (const link of links(story.nodes[id]))
      if (link.to === undefined && link.name !== undefined && link.name !== TIMEOUT)
        ops.push({ op: "connect", from: id, option: link.name, to });
  return [
    ...(next.x >= right
      ? [
          ...roomOps(story, positions, source, to, width, [id]),
          { op: "moveNodes", positions: { [id]: { x: Math.round(right + COLUMN_GAP), y: Math.round(next.y) } } } as Op,
        ]
      : []),
    ...ops,
  ];
}

// ---------------------------------------------------------------- pictures somebody brings

/** Pictures that come one after the other with a line, after those that are there. */
export function morePictures(had: readonly PictureRef[], line: number, items: readonly string[]): PictureRef[] | null {
  const here = had.filter((one) => (one.from ?? 1) === line);
  const last = here.length ? Math.max(...here.map((one) => one.at ?? 0)) : null;
  return inOrder([
    ...had,
    ...items.map((item, n) => ({
      item,
      from: line,
      at:
        last === null
          ? Math.round((n / items.length) * 100) / 100
          : Math.round((last + ((1 - last) * (n + 1)) / (items.length + 1)) * 100) / 100,
    })),
  ]);
}
/** Where they go on a scene that is seen from afar: a line each, first those that show nothing yet, what is left over to the last one. */
export function spread(story: Story, id: string, items: readonly string[]): PictureRef[] | null {
  const count = Math.max(1, linesOf(plain(story, (story.nodes[id] as SceneNode).text)).length);
  let now: PictureRef[] = [...(clipOf(story, id).pictures ?? [])];
  const taken = new Set(now.map((one) => one.from ?? 1));
  const free = Array.from({ length: count }, (_, n) => n + 1).filter((line) => !taken.has(line));
  const each = new Map<number, string[]>();
  items.forEach((item, n) => {
    const line = free[n] ?? count;
    each.set(line, [...(each.get(line) ?? []), item]);
  });
  for (const [line, some] of each) now = morePictures(now, line, some) ?? [];
  return now.length ? now : null;
}

// ---------------------------------------------------------------- what still lacks

/** What a story lacks while it is being made: no fault of it, only not done yet. */
export const UNFINISHED: ReadonlySet<string> = new Set([
  "shape_link_missing",
  "shape_options",
  "label_empty",
  "dead_end",
  "dead_end_fallback",
  "never_ends",
  "never_shown",
  "ending_unreachable",
  "shape_timer_path",
]);
export type Lack = {
  node?: string;
  option?: string;
  key:
    | "story.lacks.start"
    | "story.lacks.ending"
    | "story.lacks.empty"
    | "story.lacks.next"
    | "story.lacks.option"
    | "story.lacks.way"
    | "story.lacks.alone";
};
/** In the order one reads the story, each card once: the first thing it lacks. `reading`: board/places.ts `readingOrder`. */
export function lacks(story: Story, reading: readonly string[]): Lack[] {
  const found: Lack[] = [];
  const ids = reading.filter((id) => Object.hasOwn(story.nodes, id));
  if (!Object.keys(story.nodes).length) return found; // nothing is there yet, so nothing of it is missing
  const there = (to: string | undefined) => to !== undefined && Object.hasOwn(story.nodes, to);
  if (!there(story.start)) found.push({ key: "story.lacks.start" });
  const met = new Set<string>();
  const walk = [story.start];
  while (walk.length) {
    const id = walk.pop();
    if (id === undefined || met.has(id) || !Object.hasOwn(story.nodes, id)) continue;
    met.add(id);
    walk.push(...successors(story, id));
  }
  for (const id of ids) {
    const node = story.nodes[id];
    const [way] = links(node).filter((link) => !there(link.to));
    if (node.kind === "scene") {
      const clip = story.studio.clips[id];
      if (!linesOf(plain(story, (node as SceneNode).text)).length && !clip?.pictures?.length && !clip?.source && !clip?.cut)
        found.push({ node: id, key: "story.lacks.empty" });
      else if (way) found.push({ node: id, key: "story.lacks.next" });
      else if (met.size && !met.has(id)) found.push({ node: id, key: "story.lacks.alone" });
    } else if (node.kind === "choice") {
      const bare = (node as ChoiceNode).options.find((option) => !plain(story, option.label).trim());
      if (bare || !(node as ChoiceNode).options.length)
        found.push({ node: id, ...(bare ? { option: bare.id } : {}), key: "story.lacks.option" });
      else if (way) found.push({ node: id, option: way.name, key: "story.lacks.way" });
      else if (met.size && !met.has(id)) found.push({ node: id, key: "story.lacks.alone" });
    } else if (node.kind === MESSAGE) {
      continue; // what somebody writes after an ending leads nowhere, and may
    } else if (way && node.kind !== "ending") found.push({ node: id, option: way.name, key: "story.lacks.way" });
    else if (met.size && !met.has(id)) found.push({ node: id, key: "story.lacks.alone" });
  }
  if (ids.length && !ids.some((id) => story.nodes[id].kind === "ending")) found.push({ key: "story.lacks.ending" });
  return found;
}
