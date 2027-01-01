/**
 * Player layout: the stage fills a phone and cuts a little off the picture for
 * it; in a container of another shape it keeps the episode's aspect. Every overlay size is a multiple of one unit so
 * the same overlay reads the same at 280 px in a preview and full screen on a
 * phone. Unit 1 is the mockup's phone (322 px wide, 9:16); a 16:9 stage is
 * sized by its height (unit 1 at 480 px tall).
 */
export type PlayerAspect = "9:16" | "16:9";
export type Orientation = "portrait" | "landscape";

export const UNIT_WIDTH = 322;
export const UNIT_HEIGHT = 480;
export const MIN_UNIT = 0.35;
export const MAX_UNIT = 4;

/** So much of a picture may be cut off to fill a page of nearly its shape: more would cut faces and writing. */
const CROP = 0.12;
/** Above and below a little more, where the page around it takes some of a telephone's height: else grey strips stand beside an upright film. */
const CROP_HIGH = 0.16;
/** The longest phones (9:22) for a 9:16 picture: it is cut by CROP there, and what is left of the page lies under it. */
const TALLEST = 0.72;

/** Share of the stage kept clear for a phone app's own controls (SPEC section 6 safe area). */
export const SAFE_TOP = 0.12;
export const SAFE_BOTTOM = 0.18;

export interface StageBox {
  width: number;
  height: number;
  unit: number;
  orientation: Orientation;
}

export function aspectOf(value: unknown): PlayerAspect {
  return value === "16:9" ? "16:9" : "9:16";
}

/** The largest stage of `aspect` that fits `width` x `height` (whole pixels, never larger than the container). */
export function stageBox(width: number, height: number, aspect: PlayerAspect): StageBox {
  const ratio = aspect === "16:9" ? 16 / 9 : 9 / 16;
  const w = Number.isFinite(width) && width > 0 ? width : 0;
  const h = Number.isFinite(height) && height > 0 ? height : 0;
  let stageWidth: number;
  let stageHeight: number;
  if (h === 0 || w / h > ratio) {
    stageHeight = Math.floor(h);
    stageWidth = Math.floor(h * ratio);
  } else {
    stageWidth = Math.floor(w);
    stageHeight = Math.floor(w / ratio);
  }
  if (h === 0 && w > 0) {
    // Height unknown (a container that sizes to content): fit the width.
    stageWidth = Math.floor(w);
    stageHeight = Math.floor(w / ratio);
  }
  return sized(stageWidth, stageHeight, aspect);
}

function sized(width: number, height: number, aspect: PlayerAspect): StageBox {
  const raw = Math.min(width / UNIT_WIDTH, height / UNIT_HEIGHT);
  const unit = Math.min(MAX_UNIT, Math.max(MIN_UNIT, Number.isFinite(raw) ? raw : 1));
  return { width, height, unit: Math.round(unit * 1000) / 1000, orientation: aspect === "16:9" ? "landscape" : "portrait" };
}

export interface FillBox extends StageBox {
  /** How much of a picture's width and height is seen. */
  seenX: number;
  seenY: number;
  /** Height of the picture from the top of the stage; smaller than the stage only on a long phone. */
  picture: number;
}

/**
 * The stage as a viewer has it. An upright episode fills a page of nearly its shape, and a little of the picture is cut
 * off. On a longer phone the picture begins at the top, cut by as much, and runs out below, where the words stand. In a
 * page of another shape, and always for a wide episode, it is `stageBox`, the whole picture. Words and answers are always on it.
 */
export function fillBox(width: number, height: number, aspect: PlayerAspect): FillBox {
  const ratio = aspect === "16:9" ? 16 / 9 : 9 / 16;
  const shape = width / height;
  const [seenX, seenY] = [Math.min(1, shape / ratio), Math.min(1, ratio / shape)];
  if (aspect === "16:9" || !(seenX >= TALLEST && seenY >= 1 - CROP_HIGH)) {
    const box = stageBox(width, height, aspect);
    return { ...box, seenX: 1, seenY: 1, picture: box.height };
  }
  const box = sized(Math.floor(width), Math.floor(height), aspect);
  if (seenX >= 1 - CROP) return { ...box, seenX, seenY, picture: box.height };
  return { ...box, seenX: 1 - CROP, seenY: 1, picture: Math.round(width / (1 - CROP) / ratio) };
}

/** Height of the bar at the foot of the player (Bar.tsx), which has its place whether it is seen or not. */
const BAR = 60;

/**
 * A wide picture with little room for words: a phone on its side is `low`; as wide as an upright one it is `small`, too. There letters keep
 * a size one can read, and everything around them gives way (story-player.css).
 */
export function roomOf(box: StageBox): "low" | "low small" | undefined {
  if (box.orientation !== "landscape" || box.height >= 480) return undefined;
  return box.width < 500 ? "low small" : "low";
}

/**
 * Whether the words for the sound find room in the corner of a page without coming to the middle of a wide picture's head, where a film may
 * have written whose it is: beside the picture, above it, or because it is large. Else the sign stands there alone.
 */
export function besideWide(box: StageBox, page: { width: number; height: number }): boolean {
  return roomOf(box) === undefined || page.width - box.width >= 120 || page.height - box.height >= 90;
}

/** How much of the picture's foot the bar lies on: none of it where the picture ends above. */
export function footOf(box: StageBox, height: number, bar: boolean): number {
  return bar ? Math.max(0, Math.round(BAR - (height - box.height) / 2)) : 0;
}

export interface Spot {
  /** The middle that is wanted, and the size, in pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Between two buttons on the picture. */
const APART = 8;

/**
 * Where buttons on the picture go: their middles as near to where they are
 * wanted as they can be, whole inside the area and apart from each other. Null
 * when there is no room for that; then they stand in a list, as without places.
 */
export function placeSpots(spots: readonly Spot[], area: { width: number; height: number }): Array<{ x: number; y: number }> | null {
  const inside = (value: number, size: number, room: number) => Math.max(size / 2, Math.min(room - size / 2, value));
  if (spots.some((spot) => spot.width > area.width || spot.height > area.height)) return null;
  const at = spots.map((spot) => ({ x: inside(spot.x, spot.width, area.width), y: inside(spot.y, spot.height, area.height) }));
  for (let round = 0; round < 60; round += 1) {
    let moved = false;
    for (let a = 0; a < at.length; a += 1) {
      for (let b = a + 1; b < at.length; b += 1) {
        const acrossX = (spots[a].width + spots[b].width) / 2 + APART - Math.abs(at[a].x - at[b].x);
        const acrossY = (spots[a].height + spots[b].height) / 2 + APART - Math.abs(at[a].y - at[b].y);
        if (acrossX <= 0.5 || acrossY <= 0.5) continue;
        moved = true;
        const beside = spots[a].width + spots[b].width + APART <= area.width; // on a phone two of them are often wider than the picture
        const below = spots[a].height + spots[b].height + APART <= area.height;
        const axis = beside && (acrossX < acrossY || !below) ? "x" : "y";
        const [size, room, push] = axis === "x" ? (["width", area.width, acrossX] as const) : (["height", area.height, acrossY] as const);
        const sign = at[a][axis] <= at[b][axis] ? -1 : 1; // the first one goes left, or up
        at[a][axis] = inside(at[a][axis] + (sign * push) / 2, spots[a][size], room);
        at[b][axis] = inside(at[b][axis] - (sign * push) / 2, spots[b][size], room);
      }
    }
    if (!moved) return at.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
  }
  return null;
}
