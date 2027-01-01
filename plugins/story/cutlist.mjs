/**
 * A list of cuts, as every cutter has one in a table: take, from, to; for many scenes at once the scene before them. It is read out of what somebody
 * pastes (commas, tabs, semicolons or spaces; 62.5, 1:02.5, 00:01:02:12), looked at line by line, and laid on the scenes' time lines by OpenFilm's own
 * edits, so that ⌘Z there takes it back. The same table comes out of a time line again: whoever changes a number in it and lays it anew keeps what was
 * done to all the other clips.
 */
import { readdir } from 'node:fs/promises';
import { basename, extname, join, sep } from 'node:path';
import { kindOf } from '../film/lib/film-core.mjs';
import { isFilm, linesOf, pickText } from './core.mjs';
import { rateOf, seconds } from './cut.mjs';
import { cellsOf, nameOf } from './table.mjs'; // the kit's reader of tables (story-kit/src/table.mjs), built beside the page

const SIGNS = ['\t', ',', ';', '，', '；', ' '];
/** What a column is called at the top of somebody's sheet; one without such a row is read in the order scene, take, from, to. */
const HEAD = {
  scene: /^(场|场次|场景|scene|シーン|장면|escena)$/,
  take: /^(素材|片段|镜头|文件|文件名|take|clip|shot|file|filename|テイク|素材名|테이크|클립|toma|plano)$/,
  from: /^(入点|从|开始|in|from|start|sourcein|イン|開始|시작|desde|entrada)$/,
  to: /^(出点|到|结束|out|to|end|sourceout|アウト|終了|끝|hasta|salida)$/,
};
const round = (n) => Math.round(n * 1000) / 1000;
const bare = (name) => nameOf(name).replace(/[-_.]/g, '');
const stem = (path) => basename(path, extname(path));

/** 62.5 · 62,5 · 1:02.5 · 0:01:02.5 · 00:01:02:12 (the last two are frames). Null: that is no time. */
export function secondsIn(cell, rate = 24) {
  const parts = cell.normalize('NFKC').trim().replace(/(\d)\s*(s|秒)$/i, '$1').split(/[:;]/); // prettier-ignore
  if (parts.length > 4 || !parts.every((one, n) => (n === parts.length - 1 && n < 3 ? /^\d+(?:[.,]\d+)?$/ : /^\d+$/).test(one)))
    return null;
  const all = parts.map((one) => Number(one.replace(',', '.')));
  const frames = all.length === 4 ? all.pop() / Math.round(rate) : 0;
  return all.reduce((sum, one) => sum * 60 + one, 0) + frames;
}

/** The rows of a text: { row, scene, take, from, to }, all as they are written; `find(name)`: whether there is a take of that name. */
export function rowsIn(text, find) {
  const read = SIGNS.map((sign) => {
    const all = cellsOf(text.replace(sign === ' ' ? / +/g : new RegExp(`${sign} +(?=")`, 'g'), sign), sign).map((cells) => {
      const last = cells.findLastIndex(Boolean);
      return cells.slice(0, last + 1);
    });
    const kinds = (cells) => cells.map((cell) => Object.keys(HEAD).find((kind) => HEAD[kind].test(bare(cell).replace(/[^\p{L}]/gu, ''))));
    const top = all.findIndex((cells) => ['take', 'from'].every((kind) => kinds(cells).includes(kind)));
    const at = top < 0 ? null : kinds(all[top]);
    const time = (cell) => cell !== undefined && secondsIn(cell) !== null;
    const rows = all.flatMap((cells, n) => {
      if (n <= top || !cells.length) return [];
      const cell = (kind) => cells[at.indexOf(kind)] ?? '';
      // without a head: a scene stands first where the second cell is no time, or where times follow a take that is called by a number
      const first =
        cells.length > 1 && (!cells[0] || (cells[1] && !time(cells[1]) && !(find(cells[0]) && !find(cells[1]))) || (time(cells[2]) && time(cells[3]) && !find(cells[0]))); // prettier-ignore
      const [scene, take = '', from = '', to = ''] = at ? [cell('scene'), cell('take'), cell('from'), cell('to')] : first ? cells : ['', ...cells]; // prettier-ignore
      return [{ row: n + 1, scene, take, from, to }];
    });
    const good = rows.filter((one) => [one.from, one.to].every((cell) => !cell || time(cell)));
    return { rows, good: 2 * good.filter((one) => find(one.take)).length + good.filter((one) => one.from || one.to).length };
  });
  return read.reduce((best, one) => (one.good > best.good ? one : best)).rows;
}

/** The project's own videos by their paths; what the Studio has drawn of a cut is none of them. */
export async function takesIn(root) {
  const all = await readdir(join(root, 'assets'), { recursive: true }).catch(() => []);
  const films = all.map((path) => `assets/${path.split(sep).join('/')}`).filter((path) => isFilm(path) && !/\/\.|^assets\/story\/cuts\//.test(path)); // prettier-ignore
  return films.filter((path) => !films.includes(`assets/video/${stem(path)}-plain.mp4`)).sort();
}
/** "take-6.mp4", "take-6", "take 6", and 6 where it is the only one of that number. */
export function finderOf(takes) {
  const by = (same) => (takes.filter(same).length ? takes.filter(same) : null);
  return (name) => {
    if (!name) return null;
    const [whole, plain] = [nameOf(basename(name)), bare(name)];
    const found =
      by((path) => nameOf(basename(path)) === whole) ??
      by((path) => nameOf(stem(path)) === whole) ??
      by((path) => bare(stem(path)) === plain) ??
      (/^\d+$/.test(plain) && by((path) => stem(path).match(/\d+/g)?.map(Number).join() === String(Number(plain))));
    return found?.length === 1 || (found && nameOf(stem(found[0])) === whole) ? found[0] : null;
  };
}

/**
 * What somebody has pasted, scene by scene in the order they stand: { scenes: [{ id, name, seconds, rows: [{ row, take, path, from, to, wrong }] }], wrong }.
 * `id` null: there is no such scene yet, and one is made. `wrong`: 'take', 'time', 'order', 'end' (with `long`), 'scene'; as a number, of how many rows.
 * `here`: the scene that is meant where none is named.
 */
export async function listIn(root, story, text, here = null) {
  const takes = await takesIn(root);
  const find = finderOf(takes);
  const say = (id) => pickText(story.nodes[id].title, story.languages.default).trim();
  const known = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene');
  const sceneOf = (name) =>
    known.find((id) => [id, `${id} ${say(id)}`].some((one) => nameOf(one) === nameOf(name))) ?? known.find((id) => nameOf(say(id)) === nameOf(name)) ?? null; // prettier-ignore
  const scenes = new Map();
  let last = here;
  let name = here ? say(here) : '';
  let wrong = 0;
  for (const { row, scene, take, from, to } of rowsIn(text, find)) {
    if (scene) [last, name] = [sceneOf(scene), scene];
    const key = last ?? `new ${nameOf(name)}`;
    if (!scenes.has(key)) scenes.set(key, { id: last, name: last ? say(last) : name, seconds: 0, rows: [] });
    const one = { row, take, path: find(take), from: null, to: null };
    if (!name && !last) one.wrong = 'scene';
    else if (!one.path) one.wrong = 'take';
    else {
      const [long, rate] = await Promise.all([seconds, rateOf].map((ask) => ask(join(root, one.path)).catch(() => 0)));
      const frame = (n) => Math.round(n * (rate || 24)) / (rate || 24);
      const [a, b] = [from, to].map((cell, n) => (cell ? secondsIn(cell, rate) : n ? long : 0));
      if (a === null || b === null) one.wrong = 'time';
      else if (b > long + 0.1 || a >= long) Object.assign(one, { wrong: 'end', long: round(long) });
      else if (frame(b) <= frame(a)) one.wrong = 'order';
      else Object.assign(one, { from: frame(a), to: Math.min(frame(b), long) });
    }
    if (one.wrong) one.said = [from, to].filter(Boolean).join(' – ');
    wrong += one.wrong ? 1 : 0;
    const held = scenes.get(key);
    held.rows.push(one);
    held.seconds += one.wrong ? 0 : one.to - one.from;
  }
  return { scenes: [...scenes.values()], wrong };
}

const isPicture = (track) => !track.captions && !track.clips.some((clip) => kindOf(clip) === 'sound');
const NEAR = 0.03;
/** OpenFilm's edits that make these rows the scene's main track: the lowest picture track, one after the other from the beginning. What lies above it and under it stays. */
export function layOps(film, rows) {
  const track = film.tracks.findLastIndex(isPicture);
  const had = track < 0 ? [] : film.tracks[track].clips;
  const free = [...had];
  let at = 0;
  const ops = rows.map(({ path, from, to }) => {
    const src = `../../${path}`;
    const n = free.findIndex(({ src: file, time }) => file === src && Math.abs((time?.[0] ?? 0) - from) < NEAR && time?.[1] !== undefined && Math.abs(time[1] - to) < NEAR); // prettier-ignore
    const [same] = n < 0 ? [] : free.splice(n, 1);
    const start = round(at);
    at += (to - from) / (same?.speed ?? 1);
    if (same) return { op: 'move', clip: same.id, at: start };
    const clip = { src, time: [round(from), round(to)], style: 'object-fit: cover' }; // it fills the frame, as every clip does in the player
    return { op: 'insert', clip, at: start, track: track < 0 ? { insert: film.tracks.length } : track };
  });
  return [...ops, ...free.map(({ id }) => ({ op: 'remove', clip: id }))];
}
/** What of the project lies on the main track of a time line, one after the other: [{ path, from, to }]; null: something else is among it, or a clip is not as it came (its speed). `long(path)`: how long a file is, for one that lies there whole. */
export async function rowsOn(film, long) {
  const track = film.tracks.findLast(isPicture);
  const clips = [...(track?.clips ?? [])].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const plainly = clips.every(
    ({ src, speed = 1, disabled }) => /^\.\.\/\.\.\/assets\//.test(src) && isFilm(src) && speed === 1 && !disabled,
  );
  if (!clips.length || !plainly) return null;
  return Promise.all(
    clips.map(async ({ src, time: [from = 0, to] = [] }) => ({ path: src.slice(6), from, to: to ?? round(await long(src.slice(6))) })),
  );
}
/** The table of a time line: [take, from, to], as it can be laid again. `long(src)`: how long a file is. */
export async function tableOf(film, long) {
  const track = film.tracks.findLast(isPicture);
  const clips = (track?.clips ?? []).filter(({ src }) => isFilm(src)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  return Promise.all(clips.map(async ({ src, time }) => [stem(src), time?.[0] ?? 0, time?.[1] ?? round(await long(src))].map(String)));
}

/** What the story gets before the list can be laid: a scene for each name nobody has yet, after the one before it in the list where that leads nowhere; and one that shows nothing so far is its first take. Puts the new names' ids into `scenes`. */
export function scenesOps(story, scenes) {
  const ops = [];
  const leads = (id) => story.nodes[id]?.next !== undefined || ops.some((op) => op.op === 'connect' && op.from === id);
  let count = 1;
  let before = null;
  for (const one of scenes) {
    const fresh = one.id === null;
    if (fresh) {
      while (story.nodes[`s${count}`] || ops.some((op) => op.id === `s${count}`)) count += 1;
      one.id = `s${count}`;
      ops.push({ op: 'addNode', id: one.id, node: { kind: 'scene', title: one.name } });
      if (before && !leads(before)) ops.push({ op: 'connect', from: before, to: one.id });
    }
    const { source, pictures } = story.studio?.clips?.[one.id] ?? {};
    if (!source && !pictures?.length && !linesOf(pickText(story.nodes[one.id]?.text, story.languages.default) ?? '').length)
      ops.push({ op: 'bindScene', node: one.id, source: { type: 'video', item: one.rows[0].path } });
    before = one.id;
  }
  return ops;
}
