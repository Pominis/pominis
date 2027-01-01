/**
 * An assistant's turn taken back, where it has changed a story. Undo is OpenFilm's (studio/server/history-turns.mjs): it takes each file back
 * for itself, and a story whose scenes stay while its outline, its people and the plans of its pictures go is torn. So the files under story/
 * go back together or not at all:
 *   gone    the turn has written the whole story, and nobody else has written in it since: all of it goes (`outline`: but the outline it was written from)
 *   back    the story was there before: it is again as it was; what somebody has written since stands
 *   stays   nothing of it is touched, and `why`: the turn has written the `whole` story, and somebody has written in it since; `both` it and another
 *           conversation wrote there at the same time; or what it changed was changed again and cannot be told apart (`mixed`)
 * What the Studio itself has written meanwhile (a picture in its place) is nobody's (plugins/story/hands.mjs). Pictures, voices and music stay as
 * files in every case: they were paid for. What becomes of it is asked with these words first (page/UndoAsk.tsx), and what goes whole stands
 * behind the clock.
 */
import { existsSync } from 'node:fs';
import { readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from '../../packages/openfilm/studio/server/atomic.mjs';
import { keepAside } from '../../packages/openfilm/studio/server/history.mjs';
import { fromFile, openStory, pickText } from '../../plugins/story/core.mjs';
import { acting, reading } from '../../packages/openfilm/studio/server/history-open.mjs';
import { readBlobs, readVersion, writeTree } from '../../packages/openfilm/studio/server/history-store.mjs';
import { TURNS_REFS } from '../../packages/openfilm/studio/server/history-turns.mjs';
import { oneHand, onlyHand } from '../../plugins/story/hands.mjs';
import { another } from '../../plugins/story/kept.mjs';
import { mergeStory } from '../../plugins/story/merge.mjs';
import { unlook } from '../../plugins/story/mode.mjs';
import { CAST, standing } from '../../plugins/story/pictures.mjs';
import { OUTLINE, STORY } from '../../plugins/story/plan.mjs';
import { pieceOf } from '../../plugins/story/voices.mjs';

/** What the program has noted of the story's faces, voices and places: no text of anybody, handled apart (`notes`). */
const mine = ({ path }) => /^story\/.+\.(json|txt)$/.test(path) && path !== CAST;
const readNow = (root, path) => readFile(join(root, path), 'utf8').catch(() => null);
const parsed = (text) => {
  try {
    return text === null ? null : fromFile(JSON.parse(text));
  } catch {
    return null;
  }
};
const form = (value) => `${JSON.stringify(value, null, 1)}\n`;

/** A turn as Studio keeps it (history-turns.mjs), and not undone: { meta, text(which, path) }, how a file was `before` it and `after` it, null where there was none. */
export async function turnKept(root, turn) {
  const ref = `${TURNS_REFS}${turn.replace(/:/g, '-')}`;
  if (!/^[\w:-]{1,120}$/.test(turn) || !existsSync(join(root, '.openfilm/history/HEAD'))) return null;
  return reading(root, async (repo) => {
    const commit = await repo.store.peel(await repo.store.ref(ref));
    if (!commit || !(await repo.store.commit(commit))?.subject.startsWith('turn ')) return null;
    const all = await readVersion(repo, commit);
    const text = async (which, path) => {
      const entry = all.get(path === undefined ? which : `${which}/${path}`);
      return !entry || entry.media ? null : (await readBlobs(repo, [entry.oid])).get(entry.oid)?.toString('utf8') ?? null;
    };
    const meta = JSON.parse(await text('turn.json'));
    /** The record without the files in `done`: what is left of the turn is OpenFilm's to undo, and it would merge these a second time. `store`: of an action that may write (`acting`). */
    const without = async ({ store, ...rest }, done) => {
      const data = Buffer.from(`${JSON.stringify({ ...meta, files: meta.files.filter((one) => !done.has(one.path)) }, null, 1)}\n`);
      const left = new Map([...all].filter(([name]) => !done.has(name.replace(/^(before|after)\//, ''))));
      left.set('turn.json', { oid: await store.write('blob', data), mode: '100644', size: data.length });
      const next = await store.writeCommit({
        tree: await writeTree({ ...rest, store }, left),
        parents: [commit],
        message: `turn ${turn}`,
      });
      await store.setRef(ref, next, { was: commit });
    };
    return meta && { meta, text, without };
  });
}

/** The chat's record of its turns (apps/desktop chat-store.mjs). */
const CHAT = '.openfilm/chat/turns';
/** From when to when a turn of the chat ran: to the last thing its log holds, for one that was broken off has written no end. */
async function ran(root, turn) {
  const read = (file) => readFile(file, 'utf8').catch(() => '');
  const { createdAt, updatedAt } = parsed(await read(join(root, CHAT, `${turn.replace(/:/g, '-')}.json`)))?.turn ?? {};
  const last = parsed((await read(join(root, '.openfilm/logs', `${turn.replace(/:/g, '-')}.jsonl`))).trimEnd().split('\n').at(-1))?.t;
  return createdAt ? [Date.parse(createdAt), last || Date.parse(updatedAt)] : null;
}
/**
 * Whether another assistant was at work in the project while this turn ran. The journal says `shared` of a file two turns may have written, and
 * until 23 December 2026 it took one for running that had been broken off hours before (turns.mjs): then the change is this turn's alone.
 */
export async function together(root, turn) {
  const me = await ran(root, turn);
  if (!me) return true;
  for (const name of await readdir(join(root, CHAT)).catch(() => [])) {
    const id = name.replace(/\.json$/, '');
    const other = id === turn.replace(/:/g, '-') ? null : await ran(root, id);
    if (other && other[0] < me[1] && other[1] > me[0]) return true;
  }
  return false;
}

/** `files`: a turn's, `text(which, path)`: how one was `before` it and `after` it, null where there was none. Null: the turn has nothing to do with a story. */
export async function planBack(root, { meta: { files, turn }, text }) {
  const list = files.filter(mine);
  if (!list.length) return null;
  const next = new Map();
  let wrote = false;
  let why = list.some((one) => one.shared) && (await together(root, turn)) ? 'both' : list.some((one) => one.lost) ? 'mixed' : null;
  let clash = false;
  for (const { path } of list) {
    const [was, left, now] = [await text('before', path), await text('after', path), await readNow(root, path)];
    if (now === was) continue;
    if (now === left || (path === STORY && now !== null && left !== null && (await onlyHand(root, left, now)))) {
      next.set(path, was);
      continue;
    }
    wrote = true;
    const merged = [was, left, now].includes(null) ? null : mergeStory(left, now, was);
    if (merged === null) why ??= was === null && now !== null ? 'whole' : 'mixed';
    else if (path === STORY && !openStory(JSON.parse(merged.text)).ok) why ??= 'mixed';
    else {
      next.set(path, merged.text);
      clash ||= merged.clash;
    }
  }
  if (why) next.clear();
  const there = (path) => (next.has(path) ? next.get(path) !== null : existsSync(join(root, path)));
  const gone = next.get(STORY) === null || (next.get(OUTLINE) === null && !there(STORY));
  return { next, wrote, clash, why, kind: why ? 'stays' : gone ? 'gone' : 'back', outline: gone && there(OUTLINE) };
}

/** The program's notes on a story that is another one now: a scene it had arranged is still one it may arrange. */
export function notes(cast, was, now) {
  const next = structuredClone(cast);
  const { heard } = next;
  if (now === null) {
    next.placed = {};
    delete next.taps;
    next.unlike = {};
    delete heard?.sounds;
    delete heard?.music;
    return next;
  }
  for (const id of Object.keys(now.nodes ?? {})) {
    const [old, here] = [was?.studio?.clips?.[id], now.studio?.clips?.[id]];
    if (next.placed?.[id] && next.placed[id] === standing(old?.pictures)) next.placed[id] = standing(here?.pictures);
    if (heard?.music?.[id] !== undefined && heard.music[id] === was?.nodes?.[id]?.music) heard.music[id] = now.nodes[id].music;
    if (heard?.sounds?.[id] && JSON.stringify(old?.sounds) !== JSON.stringify(here?.sounds)) {
      const seen = {};
      const put = (here?.sounds ?? []).flatMap((one) => {
        const piece = pieceOf(one.item);
        if (!piece) return [];
        if (piece.kind === 'bed') return [`bed ${piece.id}`];
        const mark = `${one.from ?? 1} ${piece.id}`;
        seen[mark] = (seen[mark] ?? 0) + 1;
        return [seen[mark] > 1 ? `${mark} ${seen[mark]}` : mark];
      });
      heard.sounds[id] = [...new Set([...heard.sounds[id], ...put])];
    }
  }
  return next;
}

/** Takes the story's part of a turn back. `done`: the paths Undo has nothing more to do with; `kept`: those somebody has changed since, which stand. */
async function takeBack(root, turn) {
  const { files } = turn.meta;
  const { text } = turn;
  if (!files.some(mine)) return null;
  return oneHand(root, async () => {
    const plan = await planBack(root, turn);
    const list = files.filter(mine).map((one) => one.path);
    const cast = files.find((one) => one.path === CAST);
    const done = new Set([...list, ...(cast ? [CAST] : [])]);
    if (plan.kind === 'stays') return { stays: true, kept: list };
    const was = parsed(await readNow(root, STORY));
    const goes = [...plan.next].filter(([, to]) => to === null).map(([path]) => path);
    const texts = await Promise.all(goes.map(async (path) => [path.replaceAll('/', ' '), await readNow(root, path)]));
    if (goes.length) await keepAside(root, Object.fromEntries(texts.filter(([, one]) => one !== null)), 'a story before it was taken back'); // not into the Trash: it may refuse one of them
    for (const [path, to] of plan.next) if (to !== null) await writeAtomic(join(root, path), to);
    for (const path of goes) await rm(join(root, path), { force: true });
    const now = parsed(await readNow(root, STORY));
    const noted = await readNow(root, CAST);
    if (noted !== null && parsed(noted)) {
      const [before, after] = cast && now ? [await text('before', CAST), await text('after', CAST)] : [null, null];
      const merged = before !== null && after !== null ? mergeStory(after, noted, before)?.text ?? noted : noted; // who was made meanwhile stays, with face and voice
      const to = form(notes(JSON.parse(merged), was, now));
      if (to !== noted) await writeAtomic(join(root, CAST), to);
    }
    if (plan.kind === 'gone') {
      await another(root);
      await unlook(root);
    }
    return { done, kept: plan.clash ? [STORY] : [] };
  });
}
/**
 * The first half of an Undo (money/routes.mjs, asked by the page before OpenFilm's own): the story goes back, whole or not at all, and leaves the record,
 * so that OpenFilm finds in it what else the turn has changed. Null: no story is in it. `kept`: what stands because it was changed since.
 */
export const storyBack = (root, turn) =>
  acting(root, async (repo) => {
    const said = await takeBack(root, turn);
    if (said?.done) await turn.without(repo, said.done);
    return said && { stays: said.stays === true, kept: said.kept };
  });

/** What would become of it, for the question: { kind, why, outline, cards: [{ id, title }], seen, scenes, pictures, voices }. Null: no story is in it, OpenFilm's own words hold. */
export async function toAsk(root, turn) {
  const plan = await planBack(root, turn);
  if (!plan) return null;
  const { files } = turn.meta;
  const { text } = turn;
  const at = files.some((one) => one.path === STORY);
  const [was, left, now] = [
    at ? parsed(await text('before', STORY)) : null,
    at ? parsed(await text('after', STORY)) : null,
    parsed(await readNow(root, STORY)),
  ];
  const title = (story, id) => pickText(story.nodes[id]?.title ?? story.nodes[id]?.prompt ?? '', story.languages?.default ?? 'en').trim();
  const ids = was && left ? [...new Set([...Object.keys(was.nodes), ...Object.keys(left.nodes)])] : [];
  const other = (of) => ids.filter((id) => JSON.stringify(of(was, id)) !== JSON.stringify(of(left, id)));
  const named = (id) => ({ id, title: title(left.nodes[id] ? left : was, id) });
  const words = other((story, id) => story.nodes[id]).map(named);
  /** Only its pictures or voices are others: the Studio has put them there meanwhile. */
  const seen = other((story, id) => story.studio?.clips?.[id])
    .filter((id) => !words.some((one) => one.id === id))
    .map(named);
  const cards = words.length ? words : seen;
  const planned = files.flatMap(({ path }) => /^story\/pictures\/(\w+)\.json$/.exec(path)?.[1] ?? []);
  for (const id of planned)
    if (now?.nodes?.[id] && ![...cards, ...seen].some((one) => one.id === id)) cards.push({ id, title: title(now, id) });
  const clips = Object.values(now?.studio?.clips ?? {});
  const there = (list) => new Set(list.filter((path) => typeof path === 'string' && existsSync(join(root, path)))).size;
  return {
    kind: plan.kind,
    why: plan.why,
    outline: plan.outline,
    cards,
    seen: words.length ? seen : [],
    scenes: Object.values(now?.nodes ?? {}).filter((one) => one.kind === 'scene').length,
    pictures: there(clips.flatMap((clip) => (clip.pictures ?? []).map((one) => one.item))),
    voices: there(clips.flatMap((clip) => Object.values(clip.voices ?? {}).flatMap((lines) => Object.values(lines)))),
  };
}
