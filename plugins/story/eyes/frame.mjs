/**
 * Which part of a picture a view shows, so that the face, or the thing it is about, stands above the words. The plan says who or what is meant
 * and how near (`close`), the picture itself says where that is (find.mjs). Sizes of the words are the player's (story-player.css), measured
 * on a stage of the episode's own shape, where they reach highest; on a longer phone there is more room.
 */
/* a closer view: how high a face stands in it, how much of the picture's width it shows, least and most (more only where the face would fill more than `full`), and how much where there is no face */
const NEAR = {
  top: { face: 0.42, least: 0.5, most: 0.68, full: 0.5, of: 0.6 },
  middle: { face: 0.32, least: 0.56, most: 0.76, full: 0.46, of: 0.68 },
};
const ACROSS = { left: 0.3, middle: 0.5, right: 0.7 };
const DOWN = { top: 0.3, middle: 0.5, bottom: 0.7 };
const EYES = 0.36;
const AIR = 0.025; // where in the frame what matters stands, and what is free between a chin and the words
const three = (n) => Math.round(n * 1000) / 1000;
const within = (n, low, high) => Math.min(Math.max(low, high), Math.max(low, n));

/** A part that lies in its picture to the last thousandth: the story takes no other. */
const partAt = (x, y, s) => {
  const size = three(Math.min(1, s));
  const room = Math.floor((1 - size) * 1000 + 1e-6) / 1000;
  return [x, y].map((one) => within(three(one), 0, room)).concat(size);
};

// ---------------------------------------------------------------- where the words begin

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef\u2014\u2026\u201c\u201d]/u;
const wideOf = (text) => [...text].reduce((sum, sign) => sum + (WIDE.test(sign) ? 1 : 0.52), 0);
/** In how many rows a text stands, clauses kept whole as the player does (phrases.ts). `room`: how many wide signs fit into one. */
export function rowsOf(words, room) {
  if (!words) return 0;
  let rows = 1;
  let used = 0;
  const parts = words.match(/[^，。！？；：、…—,.!?;: ]+[，。！？；：、…—,.!?;: ]*|[，。！？；：、…—,.!?;: ]+/gu) ?? [words];
  for (const part of parts) {
    const wide = wideOf(part);
    if (used + wide <= room) used += wide;
    else {
      if (used) rows += 1;
      rows += Math.max(0, Math.ceil(wide / room) - 1);
      used = wide % room || room;
    }
  }
  return rows;
}
const STAGE = { tall: { high: 572, room: 15.6 }, wide: { high: 480, room: 30.5 } };
const ROW = 27.2;
const NAME = 22;
const FOOT = 44; // in the player's units
/** The height at which the words of a line begin, as a share of the frame; 1: none stand there. `line`: { name, words }. */
export function wordsTop({ name = '', words = '' }, wide = false) {
  if (!words) return 1;
  const { high, room } = STAGE[wide ? 'wide' : 'tall'];
  return three(0.82 - (FOOT + rowsOf(words, room) * ROW + (name ? NAME : 0)) / high);
}
/** The same for a question with the options that stand under it, which the last picture of a scene waits under. `late`: a line runs for the time that is left. */
export function choiceTop({ prompt = '', options = 0, late = false }, wide = false) {
  if (!options && !prompt) return 1;
  const { high, room } = STAGE[wide ? 'wide' : 'tall'];
  const [each, gap] = options > 3 ? [34, 7] : [50, 12];
  const stack = !options ? 0 : wide ? 50 : options * each + (options - 1) * gap;
  return three(0.82 - (8 + stack + (late ? 26 : 0) + (prompt ? rowsOf(prompt, room * 0.8) * 28.4 + 16 : 0)) / high);
}

// ---------------------------------------------------------------- what the view is about

/** The faces that count, not the guests behind them; one that is cut by the edge above its eyes is a neck, no face. */
export const people = (faces, share = 0.55) => {
  const real = (faces ?? []).filter((one) => one.eyes[1] > 0.03 && one.sure >= (one.w > 0.06 ? 0.76 : 0.62));
  const most = Math.max(0, ...real.map((one) => one.h));
  return real.filter((one) => one.h >= most * share);
};
const middle = (one) => one.x + one.w / 2;
/** Whom a view means: the one at the side it names, else all that count, or the one who is much nearer than the others. */
function meant(faces, side) {
  const all = people(faces);
  if (all.length < 2) return all;
  const row = [...all].sort((a, b) => middle(a) - middle(b));
  if (side) {
    const there = side === 'left' ? row[0] : row.at(-1);
    return (side === 'left' ? middle(there) < 0.45 : middle(there) > 0.55) ? [there] : [];
  } // nobody stands there: the view is about the place
  const [first, second] = [...all].sort((a, b) => b.h - a.h);
  return first.h > second.h * 1.45 ? [first] : row;
}
const around = (some) => ({
  left: Math.min(...some.map((one) => one.x)),
  right: Math.max(...some.map((one) => one.x + one.w)),
  brow: Math.min(...some.map((one) => one.y)),
  chin: Math.max(...some.map((one) => one.y + one.h)),
  tall: Math.max(...some.map((one) => one.h)),
});

/** A frame of this size around these faces: they stand in its middle, chins above the words, and as much hair as there is room for. */
function onFaces(box, size, top, others = []) {
  const least = Math.min(1, box.right - box.left + 0.1);
  const s = Math.min(1, Math.max(size, least));
  const x = within((box.left + box.right) / 2 - s / 2, 0, 1 - s);
  const low = box.chin - s * (top - AIR);
  const high = box.brow - 0.3 * box.tall; // not higher than `low`: a chin under the words; not lower than `high`: a cut forehead. The chin counts more
  const beside = others.filter((one) => one.x + one.w > x && one.x < x + s).map((one) => one.y + one.h - s * (top - AIR)); // who else is seen there is free of the words, too, where the frame may go down for it
  const y = within(Math.max(Math.min(box.brow + box.tall * 0.4 - s * EYES, high), Math.min(high, Math.max(0, ...beside)), low), 0, 1 - s);
  return partAt(x, y, s);
}
/** How far the lowest of these chins stands under the beginning of the words in a frame; 0: it is free. */
const under = (box, [, y, s], top) => Math.max(0, (box.chin - y) / s - top);

const STRAY = 0.2; // how far from the plan's word the picture may lead: what is sharp is mostly what it is about, but lace is sharp, too
/** Where a thing is, when no face is there: the part of this size in which most of what is sharp stands above the words, near the place the plan names. `sharp`: { w, h, at: digits }. */
function onThing(sharp, aim, s, top, neck) {
  const y0 = within(Math.max(aim[1] - s * EYES, neck), 0, 1 - s);
  const x0 = within(aim[0] - s / 2, 0, 1 - s);
  if (!sharp) return partAt(x0, y0, s);
  const { w, h, at } = sharp;
  const cell = (c, r) => (at.charCodeAt(r * w + c) - 48) / 9;
  let best = null;
  for (let x = Math.max(0, x0 - STRAY); x <= Math.min(1 - s, x0 + STRAY) + 1e-6; x += 0.02)
    for (let y = Math.max(neck, y0 - STRAY); y <= Math.min(1 - s, y0 + (neck ? 0.04 : STRAY)) + 1e-6; y += 0.02) {
      let sum = 0;
      for (let r = 0; r < h; r += 1)
        for (let c = 0; c < w; c += 1) {
          const [u, v] = [((c + 0.5) / w - x) / s, ((r + 0.5) / h - y) / s];
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          sum += cell(c, r) * (v > top ? -0.35 : 1 - 0.7 * Math.abs(u - 0.5) - 0.7 * Math.abs(v - EYES));
        }
      const far = Math.hypot(x - x0, y - y0);
      const score = sum / (w * h * s * s) - far * 0.35;
      if (!best || score > best.score) best = { score, x, y };
    }
  return partAt(best.x, best.y, s);
}

/**
 * The part a view shows: [left, top, width], or null for the whole picture. `close`: null, words ("top left"), or three numbers somebody has
 * set by looking, which stand. `top`: where the words begin while it is seen. `seen`: what find.mjs knows of the picture, or nothing.
 */
export function frameOf({ close = null, seen = null, top = 1 }) {
  if (Array.isArray(close)) return close;
  const words = typeof close === 'string' ? close.split(/\s+/) : [];
  const side = words.find((one) => one === 'left' || one === 'right') ?? null;
  const height = words.find((one) => one === 'top' || one === 'bottom') ?? 'middle';
  const line = within(top, 0.5, 0.7);
  if (!close) {
    // the whole picture, a little nearer only where a face would stand under the words
    const some = people(seen?.faces);
    if (!some.length || top >= 1) return null;
    const box = around(some);
    if (box.chin <= line) return null;
    const s = within((1 - box.chin) / (1 - line + AIR), 0.6, 1);
    const area = onFaces(box, s, line);
    return under(box, area, line) < box.chin - line - 0.02 && area[2] < 0.97 ? area : null;
  }
  const some = height === 'bottom' ? [] : meant(seen?.faces, side);
  const near = NEAR[height] ?? NEAR.middle;
  if (!some.length) {
    // a face without eyes at the upper edge is not what it is about: the frame begins under it
    const cut = (seen?.faces ?? []).filter((one) => one.eyes[1] <= 0.03 && one.sure > 0.76 && one.h > 0.08);
    const neck = Math.max(0, ...cut.map((one) => one.y + one.h - 0.02));
    return onThing(seen?.sharp, [ACROSS[side ?? 'middle'], DOWN[height]], near.of, line, Math.min(neck, 1 - near.of));
  }
  const box = around(some);
  const others = people(seen.faces).filter((one) => !some.includes(one));
  const size = within(box.tall / near.face, near.least, Math.min(1, Math.max(near.most, box.tall / near.full)));
  let best = null;
  for (let s = size; s >= 0.5 - 1e-6; s -= 0.04) {
    // a face low in its picture comes above the words only in a smaller part of it: as little smaller as will do
    const area = onFaces(box, s, line, others);
    const cut = Math.max(0, (area[1] - box.brow) / area[2]);
    const score = under(box, area, line) * 4 + Math.max(0, cut - 0.03) * 2 + (size - s) * 0.5;
    if (!best || score < best.score - 1e-6) best = { score, area };
  }
  return best.area[2] > 0.97 ? null : best.area;
}
/** How much of the faces of a view stands under its words: 0 none, 1 whole faces; the mouth is under them from about a quarter on. For tests and for the sheet of a scene. */
export function hidden(seen, area, top) {
  const [x, y, s] = area ?? [0, 0, 1];
  const some = people(seen?.faces).filter((one) => {
    const c = (middle(one) - x) / s;
    return c > 0.02 && c < 0.98 && (one.y - y) / s < 1;
  });
  const most = Math.max(0, ...some.map((one) => one.h));
  return some
    .filter((one) => one.h >= most * 0.55)
    .map((one) => ({
      mouth: three((one.mouth[1] - y) / s),
      chin: three((one.y + one.h - y) / s),
      share: three(within(((one.y + one.h - y) / s - top) / (one.h / s), 0, 1)),
    }));
}
