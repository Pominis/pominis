/**
 * Clips of the person's own as scenes: put into one, several scenes made one, one made several, and a clip let go on a way that leads on.
 * How they are cut stands on the scene's time line, not here. Pure; plugins/story/test/takes.test.mjs.
 */
import { apartNames, clipsIn, linesOf, links, successors, type Op, type Point, type SceneNode, type Story } from "../core/index.ts";
import { beginsOps, besides, betweenOps, followOps } from "./byHand.ts";
import { clipOf } from "./clips.ts";
import { addNodeOp, nudgeOps, type NewNodeText } from "./edits.ts";
import { COLUMN_GAP, NODE_SIZE, linkHandle, nodeWidth } from "./graphView.ts";
import { plain } from "./storyText.ts";

type Lying = readonly (Point & { width: number; height: number })[];
/** What a scene of that clip is called: its file's name, without the number it has for its maker and without its ending. */
export const clipTitle = (path: string): string => {
  const name = path.split("/").at(-1)!.replace(/\.\w+$/, "").replace(/-plain$/, ""); // prettier-ignore
  return (
    name
      .replace(/^\d+[a-z]?[\s._、）)-]+|^\d+(?=\p{Script=Han})/iu, "")
      .replaceAll("_", " ")
      .trim() || name
  );
};
/** Several that would be called the same are told apart by a number: "1 night road", "2 night road" are "night road 1", "night road 2". */
export const clipTitles = (paths: readonly string[]): string[] => apartNames(paths.map(clipTitle));
/** A scene that is clips of the person's own, or has nothing in it yet: a clip let go on it belongs into it whole. Else it is told line by line, and a clip goes to a line. */
export function takesClips(story: Story, id: string): boolean {
  const node = Object.hasOwn(story.nodes, id) ? story.nodes[id] : undefined;
  if (node?.kind !== "scene") return false;
  const { source, pictures } = clipOf(story, id);
  return Boolean(source) || (!pictures?.length && !linesOf(plain(story, (node as SceneNode).text)).length);
}
/** A story out of clips somebody has brought: what is let go on its board is a scene. */
export const ofClips = (story: Story): boolean =>
  Object.entries(story.nodes).some(([id, node]) => node.kind === "scene" && clipOf(story, id).source);

const bound = (story: Story, id: string, items: readonly string[]): Op => {
  const { more: _more, ...had } = clipOf(story, id).source ?? { type: "video" as const, item: "" };
  const [item, ...more] = items;
  return { op: "bindScene", node: id, source: { ...had, item, ...(more.length ? { more } : {}) } };
};
/** Into a scene, behind what is in it. */
export const putClipsOps = (story: Story, id: string, items: readonly string[]): Op[] =>
  items.length && takesClips(story, id) ? [bound(story, id, [...clipsIn(clipOf(story, id).source), ...items])] : [];

/** These clips and no others; the first ones of a scene that was told in pictures, too, which stay under them. */
export const onlyClipsOps = (story: Story, id: string, items: readonly string[]): Op[] =>
  items.length && story.nodes[id]?.kind === "scene" ? [bound(story, id, items)] : [];
/** Whether a scene shows a video or is told in pictures; null: there is nothing in it yet. */
export function formOf(story: Story, id: string): "film" | "pictures" | null {
  const { source, pictures } = clipOf(story, id);
  if (source) return "film";
  return pictures?.length || linesOf(plain(story, (story.nodes[id] as SceneNode).text)).length ? "pictures" : null;
}
/** The other form. What the scene had stays: its pictures under the video, its video aside while it is told in pictures. Null: it has no video yet. */
export function formOps(story: Story, id: string, form: "film" | "pictures"): Op[] | null {
  const { source, aside } = clipOf(story, id);
  if (form === "pictures") return source ? [{ op: "bindScene", node: id, source: null, aside: source }] : [];
  return aside ? [{ op: "bindScene", node: id, source: aside, aside: null }] : null;
}

/** Of these cards the scenes that can become one: two or more, all of them clips. */
export const joinable = (story: Story, ids: readonly string[]): string[] => {
  const scenes = ids.filter((id) => clipOf(story, id).source && story.nodes[id]?.kind === "scene");
  return scenes.length > 1 ? scenes : [];
};
/** `items`: the clips as they are cut, where that is other than they came. Several scenes are one, the first of them (`ids` in the order one reads them): their clips one after the other, and it leads on where the last one led. */
export function oneSceneOps(story: Story, ids: readonly string[], title: string, items?: readonly string[]): Op[] {
  const [first, ...others] = joinable(story, ids);
  if (!first) return [];
  const gone = new Set(others);
  let next: string | undefined = first;
  for (const seen = new Set<string>(); next !== undefined && (next === first || gone.has(next)) && !seen.has(next); ) {
    seen.add(next);
    next = (story.nodes[next] as SceneNode).next;
  }
  if (next === undefined || next === first || gone.has(next)) next = (story.nodes[others.at(-1)!] as SceneNode).next;
  const into = Object.entries(story.nodes).flatMap(([id, node]) =>
    id === first || gone.has(id)
      ? []
      : links(node).flatMap((link): Op[] =>
          link.to !== undefined && gone.has(link.to)
            ? [{ op: "connect", from: id, to: first, ...(link.name === undefined ? {} : { option: link.name }) }]
            : [],
        ),
  );
  // an ending that only they came to, and that the one scene does not lead to, has nobody left who comes
  const alone = Object.keys(story.nodes).filter((id) => {
    const from = story.nodes[id].kind === "ending" && id !== next ? Object.keys(story.nodes).filter((one) => successors(story, one).includes(id)) : []; // prettier-ignore
    return from.length > 0 && from.every((one) => one === first || gone.has(one));
  });
  return [
    bound(story, first, items ?? [first, ...others].flatMap((id) => clipsIn(clipOf(story, id).source))),
    ...(plain(story, story.nodes[first].title).trim() === clipTitle(clipOf(story, first).source!.item)
      ? [{ op: "setField", node: first, field: "title", value: title } as Op]
      : []),
    ...into,
    ...(story.start !== undefined && gone.has(story.start) ? [{ op: "setField", field: "start", value: first } as Op] : []),
    ...[...others, ...alone].map((id): Op => ({ op: "removeNode", id })),
    ...(next === undefined || next === first || gone.has(next) ? [] : [{ op: "connect", from: first, to: next } as Op]),
  ];
}

/** A scene of several clips is as many scenes, one after the other, each called after its clip. `items`: as above. */
export function singleOps(
  story: Story,
  positions: Readonly<Record<string, Point>>,
  id: string,
  items: readonly string[] = clipsIn(clipOf(story, id).source),
): { ids: string[]; ops: Op[] } {
  const [first, ...rest] = items;
  if (!rest.length) return { ids: [id], ops: [] };
  const titles = clipTitles(items);
  const taken = new Set(Object.keys(story.nodes));
  let count = 1;
  const ids = rest.map(() => {
    while (taken.has(`s${count}`)) count += 1;
    taken.add(`s${count}`);
    return `s${count}`;
  });
  const next = (story.nodes[id] as SceneNode).next;
  const at = Object.hasOwn(story.studio.layout, id) ? positions[id] : undefined; // where nobody has moved a card the board lays them itself
  const step = nodeWidth("scene") + COLUMN_GAP;
  const right = at ? Object.keys(positions).filter((other) => other !== id && positions[other].x > at.x + nodeWidth("scene") / 2) : [];
  return {
    ids: [id, ...ids],
    ops: [
      ...(at ? nudgeOps({ ...positions }, right, step * rest.length, 0) : []),
      bound(story, id, [first]),
      { op: "setField", node: id, field: "title", value: titles[0] },
      ...rest.map((item, n): Op => {
        const place = at ? { at: { x: Math.round(at.x + step * (n + 1)), y: Math.round(at.y) } } : {};
        const last = n === rest.length - 1 && next !== undefined ? { next } : {};
        return { op: "addScene", id: ids[n], title: titles[n + 1], source: { type: "video", item }, ...place, ...last };
      }),
      ...[id, ...ids].slice(0, -1).map((from, n): Op => ({ op: "connect", from, to: ids[n] })),
    ],
  };
}

/** Clips as a new scene of their own, at a place of the board; the first one begins the story. */
export function clipsSceneOps(story: Story, at: Point, items: readonly string[], text: NewNodeText): { id: string; ops: Op[] } {
  const { id, op } = addNodeOp(story, "scene", at, { ...text, scene: items.length === 1 ? clipTitle(items[0]) : text.scene });
  return { id, ops: [op, bound(story, id, items), ...beginsOps(story, "scene", id)] };
}
/**
 * Clips let go on a way on (an option, the line behind a card): a scene there. It leads on to where the way led; where that is an ending others come
 * to as well, or nowhere, it gets an ending of its own.
 */
export function onWayOps(
  story: Story,
  positions: Readonly<Record<string, Point>>,
  source: string,
  handle: string,
  items: readonly string[],
  text: NewNodeText,
  lying: Lying = [],
): { id: string; ops: Op[] } | null {
  const node = Object.hasOwn(story.nodes, source) ? story.nodes[source] : undefined;
  const link = node && node.kind !== "ending" ? links(node).find((one) => linkHandle(one) === handle) : undefined;
  if (!node || !link) return null;
  const named = { ...text, scene: items.length === 1 ? clipTitle(items[0]) : text.scene };
  const to = link.to !== undefined && Object.hasOwn(story.nodes, link.to) ? link.to : undefined;
  const others = Object.keys(story.nodes).reduce((sum, id) => sum + successors(story, id).filter((one) => one === to).length, 0);
  const ways = links(node).filter((one) => one.to === to).length;
  const ends = to === undefined || (story.nodes[to].kind === "ending" && (others > 1 || ways > 1));
  const made = ends
    ? followOps(story, positions, "scene", source, named, lying, handle)
    : betweenOps(story, positions, "scene", source, handle, named, lying);
  if (!made) return null;
  const ops = [...made.ops, bound(story, made.id, items)];
  if (!ends) return { id: made.id, ops };
  const place = made.ops.flatMap((op) => ("at" in op && op.at && typeof op.at === "object" ? [op.at as Point] : []))[0];
  const { width, height } = { width: nodeWidth("ending"), height: NODE_SIZE.ending.height };
  const at = besides(story, positions, { x: place.x + nodeWidth("scene") + COLUMN_GAP, y: place.y }, { width, height }, lying);
  const end = addNodeOp(story, "ending", at, text);
  return { id: made.id, ops: [...ops, end.op, { op: "connect", from: made.id, to: end.id }] };
}
/** The way that leads to an ending, when it is the only one: a clip let go on the ending comes before it. */
export function wayInto(story: Story, id: string): { from: string; handle: string } | null {
  const all = Object.entries(story.nodes).flatMap(([from, node]) =>
    node.kind === "ending" ? [] : links(node).flatMap((link) => (link.to === id ? [{ from, handle: linkHandle(link) }] : [])),
  );
  return story.nodes[id]?.kind === "ending" && all.length === 1 ? all[0] : null;
}
/** The way of a card a clip goes on when it is let go on the card itself: the first that leads nowhere, else the first that shares its ending with another, else the first. Null: it has none. */
export function wayFor(story: Story, id: string): string | null {
  const node = Object.hasOwn(story.nodes, id) ? story.nodes[id] : undefined;
  if (!node || node.kind === "ending" || node.kind === "scene") return null;
  const all = links(node);
  const open = all.find((one) => one.to === undefined || !Object.hasOwn(story.nodes, one.to));
  const shared = all.find((one) => all.filter((two) => two.to === one.to).length > 1);
  const found = open ?? shared ?? all[0];
  return found ? linkHandle(found) : null;
}
