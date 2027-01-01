/**
 * Where the cards of a story stand on the board, and how large they are. The story keeps places in the small measure it always had
 * (`studio.layout`, the old Studio reads them too); on the board everything is UNIT times as large, so that a scene has room for its
 * lines and pictures and is read by going near, not by opening it. No card lies on another: one that grows moves those below it down.
 * Pure; plugins/story/test/board.test.mjs.
 */
import {
  autoLayout,
  cutOf,
  layers,
  linesOf,
  namesIn,
  readingSeconds,
  resolveLayout,
  successors,
  type Point,
  type SceneNode,
  type Story,
} from "../core/index.ts";
import { viewKind } from "../model/graphView.ts";
import { linkNames, plain } from "../model/storyText.ts";

export const UNIT = 6;
export const SCENE_W = 1160;
/** Every scene has this room on the board, whatever is in it: its cover with its name below (board.css). So nothing moves while pictures come. */
export const COVER_H = 840;
/** Near it is so high at least, which fills the window, and stands in the middle of its room; a longer one lies over the cards above and below it for as long as one is there. */
export const SCENE_H = 680;
/** And one that is words alone. */
const WORDS_H = 400;
export const CHOICE_W = 1000;
export const RULES_W = 860;
/** A picture under its line, before the row is filled. */
const PICTURE = { width: 104, wide: 220, gap: 9 } as const;
const INNER = SCENE_W - 60;
const BLOCK_GAP = 26;
const ROW_GAP_IN = 18;
/** Head of a scene seen near, and the row under its last line. */
const HEAD = 72;
const FOOT = 52;
/** What comes after a scene, below its lines: the line over it, and rows of so many ways on (AfterScene.tsx). */
export const AFTER = { head: 49, row: 52, across: 3 } as const;
/** The room of the name and the voice, and of a row of words. */
const SAID = 46;
const WORDS = 25;
/** A scene that is words alone is read and written as a script: a line under the other, who says it at the left, large enough to be read with the whole scene in the window (story-room.css). */
export const SCRIPT = { who: 168, tools: 190, words: 24, row: 36, pad: 16, gap: 4 } as const;
const GAP = { x: 150, y: 80, line: 260 } as const;
/** From this zoom on the names on the cards can be read. */
const LEGIBLE = 0.15;

/** One picture is seen about so many seconds (../../../../pictures.mjs), so a line has about so many of them. */
const VIEW = 2.5;
const later = (line: string) => Math.max(1, Math.round(readingSeconds(line) / VIEW));
/** A picture the Studio draws by a scene's plan. */
export const PLANNED = /^assets\/image\/[a-z][a-z0-9_]*-p[0-9a-z][0-9a-z_-]*?-[0-9a-f]{8}/;
/** What the page shows for a scene that is still to be written (../../../../server.mjs), and the lines one of half a minute has. */
const OPEN = /^(?:（待编写）|（还没写）|（まだ書かれていません）|\((?:not written yet|아직 쓰지 않음|aún sin escribir)\) )/;
export const unwritten = (story: Story, id: string) =>
  story.nodes[id]?.kind === "scene" && OPEN.test(plain(story, (story.nodes[id] as SceneNode).text));
const HALF_A_MINUTE = Array.from({ length: 8 }, () => ({ name: "", words: "一".repeat(19), whole: "一".repeat(12) }));

/** How wide words are at 16 px, a little more rather than less. */
export const wordsWidth = (text: string) =>
  [...text].reduce((sum, char) => sum + (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(char) ? 16.4 : 8.4), 0);

export interface Block {
  width: number;
  /** One picture of it. */ picture: number;
  height: number;
}
type Line = { words: string; whole: string };
/**
 * The room of each line of a scene seen near, and the height of its frame: SCENE_H, or as high as its lines, and from the moment the story begins to be
 * drawn as high as they will be with their pictures. So the board moves once, with that press, and not with every picture that comes.
 */
export function rowsOf(story: Story, id: string): { blocks: Block[]; height: number } {
  const { blocks, height, words } = linesRoom(story, id);
  return { blocks, height: Math.max(words ? WORDS_H : SCENE_H, height) };
}
/** The rows its ways on take: the options of the choice behind it, and one more to add. */
function afterRoom(story: Story, id: string): number {
  const next = (story.nodes[id] as SceneNode).next;
  const to = next !== undefined && Object.hasOwn(story.nodes, next) ? story.nodes[next] : undefined;
  const ways = to?.kind === "choice" ? to.options.length + (to.timeout ? 1 : 0) + 1 : 1;
  return AFTER.head + Math.ceil(ways / AFTER.across) * AFTER.row;
}
function linesRoom(story: Story, id: string): { blocks: Block[]; height: number; /** Nothing but lines. */ words?: boolean } {
  const text = plain(story, (story.nodes[id] as SceneNode).text);
  const lines: Line[] = linesOf(text, namesIn(story));
  const pictures = story.studio.clips[id]?.pictures ?? [];
  const wide = story.episode.aspect === "16:9";
  // a video fills the card, with what comes after it at its side
  if (story.studio.clips[id]?.source || (!lines.length && !pictures.length && cutOf(story, id)))
    return { ...filled([], () => 0, wide), height: 0 };
  const after = afterRoom(story, id);
  const now = filled(lines, (_line, at) => pictures.filter((one) => (one.from ?? 1) === at + 1).length, wide);
  now.height += after;
  const words = lines.length > 0 && !pictures.length;
  if (!lines.length || (pictures.length && !pictures.some(({ item }) => PLANNED.test(item)))) return now;
  const open = OPEN.test(text);
  const drawn = Object.values(story.studio.clips).some((clip) => clip.pictures?.some(({ item }) => PLANNED.test(item)));
  if (!drawn && !open) return { ...now, words };
  const then = filled(open ? HALF_A_MINUTE : lines, (line) => (drawn ? later(line.whole) : 0), wide);
  then.height += after;
  return pictures.length || open ? { blocks: now.blocks, height: Math.max(now.height, then.height) } : then;
}
/** The lines fill the width: what a row has left over makes its pictures larger, and the frame ends where the last row does. */
function filled(
  lines: readonly Line[],
  pictures: (line: Line, at: number) => number,
  landscape: boolean,
): { blocks: Block[]; height: number } {
  const [w, shape] = landscape ? [PICTURE.wide, 9 / 16] : [PICTURE.width, 16 / 9];
  const all = lines.length ? lines : [{ words: "", whole: "" }];
  const counts = all.map(pictures);
  if (!counts.some(Boolean)) return script(all);
  const cells = all.map((line, at) => {
    const count = counts[at];
    const said = wordsWidth(line.words);
    // up to two rows of words stand over the pictures; the sign for one more picture has its place, too
    const text = Math.max(208, Math.min(520, said + 10 > 520 ? said / 2 + 30 : said + 10));
    return { count, said, text, width: Math.min(INNER, Math.max(text, count * (w + PICTURE.gap) + 34)) };
  });
  const rows: (typeof cells)[] = [];
  let room = 0;
  for (const cell of cells) {
    if (!rows.length || room + BLOCK_GAP + cell.width > INNER) rows.push([cell]), (room = cell.width);
    else rows[rows.length - 1].push(cell), (room += BLOCK_GAP + cell.width);
  }
  let height = HEAD + FOOT + ROW_GAP_IN * (rows.length - 1);
  const blocks = rows.flatMap((row, index) => {
    const wide = (k: number) =>
      row.map((cell) => Math.min(INNER, Math.max(cell.text, cell.count * (w * k + PICTURE.gap) + (cell.count ? 34 : 0))));
    const total = (k: number) => wide(k).reduce((sum, one) => sum + one, BLOCK_GAP * (row.length - 1));
    let k = 1;
    // one row alone has the card to itself, and the pictures are what one looks at
    const most = rows.length === 1 && !landscape ? 1.7 : 1.35;
    while (k < most && total(k + 0.02) <= INNER) k += 0.02;
    const widths = wide(k);
    // what is still left goes to the words
    const more = index && index === rows.length - 1 ? 0 : Math.max(0, INNER - total(k)) / row.length;
    const made = row.map((cell, at): Block => {
      const width = Math.floor(widths[at] + more);
      const picture = Math.floor(w * k);
      const perRow = Math.max(1, Math.floor((width + PICTURE.gap) / (picture + PICTURE.gap)));
      return {
        width,
        picture,
        height:
          SAID +
          Math.max(1, Math.ceil(cell.said / (width - 4))) * WORDS +
          (cell.count ? Math.ceil(cell.count / perRow) * (picture * shape + PICTURE.gap) : 0),
      };
    });
    height += Math.max(...made.map((block) => block.height));
    return made;
  });
  return { blocks, height: Math.round(height) };
}
function script(lines: readonly Line[]): { blocks: Block[]; height: number } {
  const room = INNER - SCRIPT.who - SCRIPT.tools;
  const blocks = lines.map(({ words }): Block => {
    const rows = Math.max(1, Math.ceil((wordsWidth(words) * (SCRIPT.words / 16)) / room));
    return { width: INNER, picture: 0, height: rows * SCRIPT.row + SCRIPT.pad };
  });
  const height = HEAD + FOOT + blocks.reduce((sum, one) => sum + one.height + SCRIPT.gap, 0);
  return { blocks, height: Math.round(height) };
}
export function cardSize(story: Story, id: string): { width: number; height: number } {
  const node = story.nodes[id];
  const kind = viewKind(node);
  if (kind === "scene") return { width: SCENE_W, height: COVER_H };
  if (kind === "ending") return { width: Math.min(1500, 210 + Math.max(3, wordsWidth(plain(story, node.title)) / 16) * 122), height: 200 };
  const rows = linkNames(node).length;
  if (kind === "choice") return { width: CHOICE_W, height: 226 + rows * 158 };
  return { width: RULES_W, height: Math.max(300, 130 + rows * 78) };
}

/** The place a scene takes near. */
export function nearBox<B extends Point & { width: number; height: number }>(story: Story, id: string, box: B): B {
  if (viewKind(story.nodes[id]) !== "scene") return box;
  const { height } = rowsOf(story, id);
  return { ...box, y: box.y + (box.height - height) / 2, height };
}

/** Above the plot: who is in it, and what nothing uses yet, as many of each as one looks through at a glance (cast.ts). */
export const ABOVE = 760;
export const FACE = { width: 380, height: 560, gap: 34 } as const;
export const LOOSE = { width: 230, height: 390, gap: 26, before: 220 } as const;
export const MOST = 8;
type Size = { width: number; height: number };
type Box = Point & Size;
/** The window a board is laid out for where nobody says how large it is. */
const AREA: Size = { width: 1052, height: 724 };
/** The core's layers as columns on the board, in as many lines as show the whole of it largest in the window. */
export function tidyBoard(story: Story, area: Size = AREA): Record<string, Point> {
  const columns = layers(story);
  const column = Object.fromEntries(columns.flatMap((ids, at) => ids.flatMap((id) => (id === null ? [] : [[id, at]]))));
  const size = Object.fromEntries(Object.keys(story.nodes).map((id) => [id, cardSize(story, id)]));
  const ends = Object.keys(story.nodes).flatMap((id) =>
    successors(story, id).map((next) => ({ from: column[id], to: column[next], next })),
  );
  /** A line that passes through has as much room as the cards beside it, so that it runs behind none of them. */
  const high1 = (id: string | null) => (id === null ? COVER_H : size[id].height);
  const drawn = columns.map((ids, at) => {
    return {
      ids,
      width: Math.max(...ids.map((id) => (id === null ? 0 : size[id].width))) + GAP.x,
      height: ids.reduce((sum, id) => sum + high1(id) + GAP.y, -GAP.y),
      /** How badly a new line would begin here: links from before that lead past it, and a choice cut off its scene. */
      cut:
        2 * new Set(ends.filter(({ from, to }) => Math.min(from, to) < at && Math.max(from, to) >= at).map(({ next }) => next)).size +
        (viewKind(story.nodes[ids.find((id) => id !== null)!]) === "scene" ? 0 : 1),
    };
  });
  type Row = typeof drawn;
  const wide = (line: Row) => line.reduce((sum, column) => sum + column.width, -GAP.x);
  const high = (line: Row) => Math.max(...line.map((column) => column.height));
  let best: Row[] = [drawn];
  let largest = 0;
  for (let count = 1; count <= Math.min(12, drawn.length); count += 1) {
    const lines: Row[] = [];
    let from = 0;
    for (let left = count; left > 1 && from < drawn.length - 1; left -= 1) {
      // an even share of what is left; near it the best place counts, then the nearest
      const share = wide(drawn.slice(from)) / left;
      const price = (to: number) => drawn[to].cut + (5 * Math.abs(wide(drawn.slice(from, to)) - share)) / share;
      let to = from + 1;
      for (let at = from + 1; at < drawn.length; at += 1) if (price(at) < price(to)) to = at;
      lines.push(drawn.slice(from, to));
      from = to;
    }
    lines.push(drawn.slice(from));
    const zoom = Math.min(
      area.width / Math.max(...lines.map(wide)),
      area.height / (ABOVE + lines.reduce((sum, line) => sum + high(line) + GAP.line, -GAP.line)),
    );
    // one line is the easiest to read, and nothing runs back in it: more of them only when that shows it clearly larger, and a short story stays in one
    if (zoom > largest * (best.length < lines.length ? 1.06 : 1)) [largest, best] = [zoom, lines];
    if (count === 1 && zoom >= LEGIBLE) break;
  }
  const places: Record<string, Point> = {};
  let top = 0;
  for (const line of best) {
    const middle = top + high(line) / 2;
    let x = 0;
    for (const { ids, height, width } of line) {
      let y = middle - height / 2;
      for (const id of ids) {
        if (id !== null) places[id] = { x: Math.round(x), y: Math.round(y) };
        y += high1(id) + GAP.y;
      }
      x += width;
    }
    top += high(line) + GAP.line;
  }
  return places;
}

/**
 * Whether nobody has moved the cards of a story whose places are from the time when they were small: they stand where the old Studio laid
 * them out by itself (columns 52 apart, rows 28), but for one that somebody may have touched. Such a story is laid out anew, once.
 */
export function untouched(story: Story): boolean {
  const layout = story.studio.layout;
  const ids = Object.keys(story.nodes).filter((id) => Object.hasOwn(layout, id));
  if (ids.length < 3) return false;
  const grid = autoLayout(story, { columnWidth: 1, rowHeight: 1 });
  const WIDE = { scene: 176, choice: 232, branch: 232, extension: 232, ending: 140 } as const;
  const columns = [...new Set(Object.values(grid).map((point) => point.x))].sort((a, b) => a - b);
  const starts = new Map<number, number>();
  let x = 0;
  const widest = (column: number) =>
    Math.max(
      ...Object.keys(story.nodes)
        .filter((id) => grid[id].x === column)
        .map((id) => WIDE[viewKind(story.nodes[id])]),
    );
  for (const column of columns) starts.set(column, x), (x += widest(column) + 52);
  // the lines of a long story began at the left again: only the distances within a line are compared
  const off = ids.map((id) => layout[id].x - (starts.get(grid[id].x)! + (widest(grid[id].x) - WIDE[viewKind(story.nodes[id])]) / 2));
  const usual = (value: number) => off.filter((one) => Math.abs(one - value) <= 1).length;
  const lines = new Set(off.map((one) => Math.round(one)).filter((value) => usual(value) > 1));
  return off.filter((one) => ![...lines].some((value) => Math.abs(one - value) <= 1)).length <= 1;
}

/** Nothing on anything else: from the top down, a card that would lie on one above it goes below that one. */
export function apart(
  places: Readonly<Record<string, Point>>,
  size: (id: string) => { width: number; height: number },
  held: readonly string[] = [],
): Record<string, Point> {
  const next: Record<string, Point> = {};
  const done: Array<{ x: number; y: number; width: number; height: number }> = [];
  // what a person has just put somewhere stays there, the others give way
  const order = Object.keys(places).sort(
    (a, b) => Number(held.includes(b)) - Number(held.includes(a)) || places[a].y - places[b].y || places[a].x - places[b].x,
  );
  for (const id of order) {
    const { width, height } = size(id); // no more than that: the page hands a box here, with the place the card had
    const at = { x: places[id].x, y: places[id].y, width, height };
    for (let moved = true; moved; ) {
      moved = false;
      for (const other of done) {
        if (
          at.x >= other.x + other.width + 24 ||
          at.x + at.width + 24 <= other.x ||
          at.y >= other.y + other.height + 24 ||
          at.y + at.height + 24 <= other.y
        )
          continue;
        at.y = other.y + other.height + 60;
        moved = true;
      }
    }
    done.push(at);
    next[id] = { x: at.x, y: at.y };
  }
  return next;
}

/** The plot laid beside what lies loose on the board, as near as it gets to where it would stand: no card, and nobody above it, over somebody's note. */
export function clearOf(
  places: Readonly<Record<string, Point>>,
  size: (id: string) => { width: number; height: number },
  loose: readonly { x: number; y: number; width: number; height: number }[],
): Record<string, Point> {
  const cards = Object.entries(places).map(([id, at]) => {
    const { width, height } = size(id);
    return { x: at.x, y: at.y, width, height };
  });
  if (!cards.length || !loose.length) return { ...places };
  const left = Math.min(...cards.map((one) => one.x));
  const top = Math.min(...cards.map((one) => one.y)) - ABOVE;
  const right = Math.max(...cards.map((one) => one.x + one.width));
  const foot = Math.max(...cards.map((one) => one.y + one.height));
  const all = [...cards, { x: left, y: top, width: right - left, height: ABOVE - 100 }];
  const MARGIN = 60;
  const hit = (dx: number, dy: number) =>
    loose.filter((it) =>
      all.some(
        (one) =>
          one.x + dx < it.x + it.width + MARGIN &&
          it.x < one.x + dx + one.width + MARGIN &&
          one.y + dy < it.y + it.height + MARGIN &&
          it.y < one.y + dy + one.height + MARGIN,
      ),
    );
  if (!hit(0, 0).length) return { ...places };
  const ways = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ].map(([across, down]) => {
    let at = 0;
    for (let on = hit(0, 0), turn = 0; on.length && turn <= loose.length; turn += 1, on = hit(across * at, down * at)) {
      at =
        across > 0
          ? Math.max(...on.map((it) => it.x + it.width)) + MARGIN - left
          : across < 0
          ? right - Math.min(...on.map((it) => it.x)) + MARGIN
          : down > 0
          ? Math.max(...on.map((it) => it.y + it.height)) + MARGIN - top
          : foot - Math.min(...on.map((it) => it.y)) + MARGIN;
    }
    return { at, dx: across * at, dy: down * at };
  });
  const { dx, dy } = ways.sort((a, b) => a.at - b.at)[0];
  return Object.fromEntries(Object.entries(places).map(([id, at]) => [id, { x: at.x + dx, y: at.y + dy }]));
}

const round = (all: readonly Box[]): Box => {
  const [x, y] = [Math.min(...all.map((one) => one.x)), Math.min(...all.map((one) => one.y))];
  return {
    ...{ x, y },
    width: Math.max(...all.map((one) => one.x + one.width)) - x,
    height: Math.max(...all.map((one) => one.y + one.height)) - y,
  };
};
/** The story as it lies on the board, its people above it (`who`: how many looks it has), and its scenes as large as they are open, where that is more: the room nothing else is laid in. */
export function storyRoom(story: Story, who = 0, places: Readonly<Record<string, Point>> = boardPlaces(story)): Box[] {
  const cards = Object.entries(places).map(([id, at]) => ({ id, ...at, ...cardSize(story, id) }));
  if (!cards.length) return [];
  const plot = round(cards);
  const open = cards
    .map(({ id, ...card }) => nearBox(story, id, card))
    .filter(({ y, height }) => y < plot.y || y + height > plot.y + plot.height);
  const row = Math.max(MOST, who) * (FACE.width + FACE.gap) + LOOSE.before + MOST * (LOOSE.width + LOOSE.gap);
  return [{ x: plot.x, y: plot.y - ABOVE - 100, width: Math.max(plot.width, row), height: ABOVE }, plot, ...open];
}
/**
 * Where something large goes (the shots of a scene, a template, somebody's sheets): as OpenFilm lays it, right of what is there and level with its top. But
 * under something or beside it where that leaves the whole board larger in the window, so that nine scenes of shots are no strip; never over anything. The
 * first of `taken` are the people: nothing begins beside them, or the bar their canvas has over what is chosen would stand above the window.
 */
export function roomBeside(taken: readonly Box[], { width, height }: Size): Point {
  const [GAP, NEAR, NAME] = [160, 100, 60]; // NAME: what the name over a group takes from afar
  const spots = taken
    .slice(1)
    .flatMap((one) => [
      { x: one.x + one.width + GAP, y: one.y },
      { x: one.x, y: one.y + one.height + GAP + NAME },
    ])
    .filter(({ x, y }) =>
      taken.every(
        (one) => x >= one.x + one.width + NEAR || one.x >= x + width + NEAR || y >= one.y + one.height + NEAR || one.y >= y + height + NEAR,
      ),
    )
    .map((at) => {
      const all = round([...taken, { ...at, width, height }]);
      return { ...at, price: Math.max(all.width / AREA.width, all.height / AREA.height) };
    });
  const least = Math.min(...spots.map((one) => one.price)) * 1.001;
  const [best] = spots.filter((one) => one.price <= least).sort((a, b) => a.y - b.y || a.x - b.x);
  return best ? { x: best.x, y: best.y } : { x: 0, y: 0 };
}
/**
 * The shots of a scene in their group (../../../../film.mjs), as rows from the top down, whoever has moved them: where one has gone the next ones close up.
 * What lies side by side is a row and moves as one. `y`: from the group's upper edge. Gives where each stands now, where one more row begins, and how high that makes the group.
 */
export const SHOTS = { pad: 52, under: 70, edge: 32 } as const;
export function closedUp(nodes: readonly { id: string; y: number; height: number }[]) {
  const tops: Record<string, number> = {};
  let [foot, ends, up] = [SHOTS.pad, -Infinity, 0];
  for (const { id, y, height } of nodes.toSorted((a, b) => a.y - b.y)) {
    if (y >= ends) up = Math.max(0, y - foot);
    tops[id] = y - up;
    ends = Math.max(ends, y + height);
    foot = ends - up + SHOTS.under;
  }
  return { tops, foot, height: foot - SHOTS.under + SHOTS.edge };
}

/** Places in the story's measure from places on the board, and back. */
export const kept = (at: Point): Point => ({ x: Math.round((at.x / UNIT) * 10) / 10, y: Math.round((at.y / UNIT) * 10) / 10 });

/** Where every card stands on the board: as it was put, else beside what it belongs to, else laid out. */
export function boardPlaces(story: Story): Record<string, Point> {
  const known = Object.keys(story.studio.layout).filter((id) => Object.hasOwn(story.nodes, id));
  const missing = Object.keys(story.nodes).length - known.length;
  const sizes = Object.fromEntries(Object.keys(story.nodes).map((id) => [id, cardSize(story, id)]));
  if (!known.length) return tidyBoard(story);
  let placed = story;
  if (missing) {
    const layout: Record<string, Point> = Object.fromEntries(known.map((id) => [id, story.studio.layout[id]]));
    for (let found = true; found; ) {
      found = false;
      for (const id of Object.keys(story.nodes)) {
        if (Object.hasOwn(layout, id)) continue;
        const before = Object.keys(layout).find((other) => successors(story, other).includes(id));
        const after = successors(story, id).find((other) => Object.hasOwn(layout, other));
        if (before !== undefined) layout[id] = { x: layout[before].x + (sizes[before].width + GAP.x) / UNIT, y: layout[before].y };
        else if (after !== undefined) layout[id] = { x: layout[after].x - (sizes[id].width + GAP.x) / UNIT, y: layout[after].y };
        else continue;
        found = true;
      }
    }
    placed = { ...story, studio: { ...story.studio, layout } };
  }
  const all = resolveLayout(placed, { columnWidth: (SCENE_W + GAP.x) / UNIT, rowHeight: 240, nodeWidth: SCENE_W / UNIT, nodeHeight: 200 });
  return apart(Object.fromEntries(Object.entries(all).map(([id, at]) => [id, { x: at.x * UNIT, y: at.y * UNIT }])), (id) => sizes[id]);
}

/** Every card in the order the story is told, for the keyboard and for who has it read out. */
export function readingOrder(story: Story): string[] {
  const met = new Set<string>();
  const tell = (from: string) => {
    const waiting = [from];
    for (let id = waiting.pop(); id !== undefined; id = waiting.pop())
      if (!met.has(id)) met.add(id), waiting.push(...successors(story, id).toReversed());
  };
  if (story.start !== undefined && Object.hasOwn(story.nodes, story.start)) tell(story.start);
  for (const id of Object.keys(story.nodes)) tell(id);
  return [...met];
}
