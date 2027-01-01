/**
 * The Studio has a story written from an outline that was agreed to: the account's writer gives the scenes one after the other, each stands in the story as
 * soon as it is whole, and goes on without a page and without the chat. Afterwards an editor reads it (ask.mjs). What was cut off stays as far as it
 * came and is gone on with. Without an account, or with a service that does not offer these writers, the assistant writes by itself, as before.
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { accountDoor, balance, serviceAt, wordPrices } from '../../../pominis/money/account.mjs';
import { costIn } from '../../../pominis/money/till.mjs';
import { findings, isOpen, progress } from '../plan.mjs';
import { marksOf } from '../meeting.mjs';
import { lookedAt } from '../mode.mjs';
import { say } from '../outline.mjs';
import { WRITERS, askForReading, askForScenes, mended, mendsIn, pieces, priceOf } from './ask.mjs';
import { FIRST, OVER, TURN, noteWriting, readWriting } from './kept.mjs';

/** Who could write a story of so many scenes, the preset one first: [{ id, name, credits, minutes, first: the credits for the first scene alone }], each the most it takes; none: the assistant writes by itself. */
export async function writersNow(scenes) {
  if (process.env.POMINIS_WRITER === 'assistant' || !(await accountDoor())) return [];
  const words = await wordPrices();
  return WRITERS.flatMap((one) => {
    const credits = priceOf(one, words, one, scenes);
    return credits === null ? [] : [{ id: one.id, name: one.name, credits, minutes: one.minutes, first: priceOf(one, words, one.first) }];
  });
}
const PLENTY = 600; // credits: whoever has as many can pay for a story, so the careful writer begins it, too
/** Who writes the first scene: with few credits whoever takes the fewest, so that they reach to where one can play it. */
export async function firstWriter(offered) {
  if (!offered.length || ((await balance()) ?? 0) >= PLENTY) return offered[0] ?? null;
  return offered.reduce((least, one) => (one.first < least.first ? one : least));
}

const runs = new Map(); // by folder: { stop }
export const writes = () => runs.size > 0;
class Cut extends Error {}

/** The answer of a writer as it comes, piece by piece of its words. `turn`: { id, most }: all answers for one press together take no more credits than were said (our server keeps to it). */
async function* answer(model, messages, session, signal, turn) {
  const door = await accountDoor();
  if (!door) throw new Cut('sign-in');
  const res = await door.fetch(serviceAt('/v1/agent/chat/completions'), {
    method: 'POST',
    headers: {
      authorization: 'Bearer {key}',
      'content-type': 'application/json',
      'x-session-id': session,
      'x-turn-id': turn.id,
      'x-turn-most': String(turn.most),
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      max_tokens: 32_000,
      reasoning: { effort: WRITERS.find((one) => one.model === model)?.effort ?? 'low' },
    }),
    signal,
  });
  if (!res.ok || !res.body) {
    const said = await res.json().catch(() => null);
    throw new Cut(
      said?.error?.code === 'turn_over'
        ? OVER
        : res.status === 402
        ? 'balance'
        : res.status === 401
        ? 'sign-in'
        : String(said?.message ?? said?.error?.message ?? res.status).slice(0, 200),
    );
  }
  const words = new TextDecoder();
  let rest = '';
  for await (const piece of res.body) {
    const rows = (rest + words.decode(piece, { stream: true })).split('\n');
    rest = rows.pop() ?? '';
    for (const row of rows) {
      const cost = costIn(row);
      if (cost !== null) turn.spent += cost;
      if (!row.startsWith('data: {')) continue;
      let said;
      try {
        said = JSON.parse(row.slice(6));
      } catch {
        continue;
      }
      if (said.error) throw new Cut(String(said.error.message ?? 'the writer stopped').slice(0, 200));
      const more = said.choices?.[0]?.delta?.content;
      if (typeof more === 'string' && more) yield more;
    }
  }
}

/**
 * `studio`: { put(root, operations): into the story as the Studio's own hand, storyOf(root), changed(root) }.
 * Answers at once with how it stands; null: nobody writes here, or there is nothing to write.
 */
export async function beginWriting(root, studio, { writer, turn: press } = {}) {
  if (runs.has(root)) return readWriting(root);
  const [now, had] = await Promise.all([progress(root), readWriting(root)]);
  const offered = await writersNow(now.story?.unwritten.length || undefined);
  if (!offered.length || !now.outline?.agreed || !now.held || now.byHand || now.script || now.held.x?.came) return null; // a script is told by whoever can look things up in it
  if (!now.story.unwritten.length && had?.state !== 'stopped') return null;
  const alone = now.part === 'first' && now.story.unwritten.includes(now.story.scenes[0]);
  if (!alone && now.part === 'first') return had; // the others are written once the first one was seen
  const chosen = alone
    ? await firstWriter(offered)
    : offered.find((one) => one.id === (writer ?? (had?.why === FIRST ? null : had?.by))) ?? offered[0];
  const { model } = WRITERS.find((one) => one.id === chosen.id);
  const stop = new AbortController();
  runs.set(root, { stop });
  const said = await noteWriting(root, {
    begins: true,
    spent: had?.spent ?? 0,
    state: now.story.unwritten.length ? 'writing' : 'reading',
    by: chosen.id,
    name: chosen.name,
    model,
    credits: alone ? chosen.first : chosen.credits,
    of: now.story.scenes.length,
    written: now.story.scenes.filter((id) => !now.story.unwritten.includes(id)),
    now: '',
    why: '',
    at: Date.now(),
  });
  /* the press it comes from has one number and one sum, for whoever writes and for the assistant beside it; begun by itself it has its own */
  const from = press ?? (await readFile(join(root, TURN), 'utf8').then(JSON.parse, () => null));
  const mine = from?.most > 0 && (press || Date.now() - from.at < 60 * 60_000) ? from : { id: `write-${randomUUID()}`, most: said.credits };
  const turn = { id: mine.id, most: mine.most, spent: had?.spent ?? 0 };
  void work(root, studio, now.outline.value, model, stop.signal, turn, alone ? now.story.scenes[0] : null)
    .then(
      () =>
        noteWriting(root, {
          ...(alone ? { state: 'stopped', why: FIRST } : { state: 'done' }),
          now: '',
          ended: Date.now(),
          spent: turn.spent,
        }),
      (error) => {
        if (!(error instanceof Cut) && !stop.signal.aborted) console.error(`writing: ${error.stack}`);
        return noteWriting(root, {
          state: 'stopped',
          now: '',
          ended: Date.now(),
          spent: turn.spent,
          why: stop.signal.aborted ? 'person' : error instanceof Cut ? error.message : 'other',
        });
      },
    )
    .finally(() => {
      runs.delete(root);
      studio.changed(root);
    });
  return said;
}
export async function stopWriting(root) {
  runs.get(root)?.stop.abort();
  for (let n = 0; n < 40 && runs.has(root); n += 1) await new Promise((go) => setTimeout(go, 50));
  return readWriting(root);
}

/** `only`: this scene and no more. */
async function work(root, studio, outline, model, signal, turn, only = null) {
  const beat = setInterval(() => void noteWriting(root, {}).catch(() => {}), 20_000);
  try {
    const own = (story) => story.languages.default;
    const openIn = (story) => Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene' && isOpen(story, id));
    const session = `story-${randomUUID()}`;
    for (let round = 0; round < 2; round += 1) {
      const { held, story: at_ } = await progress(root);
      const open = at_.scenes.filter((id) => at_.unwritten.includes(id) && (!only || id === only));
      if (!open.length) break;
      const there = Object.fromEntries(
        at_.scenes.filter((id) => !open.includes(id)).map((id) => [id, say(held.nodes[id].text, own(held))]),
      );
      const read = pieces();
      for await (const more of answer(model, askForScenes(outline, held, open, there, { alone: Boolean(only) }), session, signal, turn))
        for (const { id, text } of read.take(more)) await scene(root, studio, id, text);
    }
    const story = await studio.storyOf(root);
    if (only && !isOpen(story, only)) return;
    if (openIn(story).length) throw new Cut('the writer left scenes out');
    await noteWriting(root, { state: 'reading', now: '' });
    studio.changed(root);
    await reads(root, studio, model, `${session}-r`, signal, turn).catch((error) => {
      if (!(error instanceof Cut) || signal.aborted) throw error; // all of it is written and stands: without the editor's reading it is a story, too
    });
  } finally {
    clearInterval(beat);
  }
}
/** One scene or ending has come: into the story, unless somebody has written it meanwhile. */
async function scene(root, studio, id, text) {
  const story = await studio.storyOf(root);
  const node = story?.nodes[id];
  if (!node || (node.kind === 'scene' ? !isOpen(story, id) : node.kind !== 'ending')) return;
  const field = node.kind === 'scene' ? 'text' : 'summary';
  const value = typeof node[field] === 'string' || node[field] === undefined ? text : { ...node[field], [story.languages.default]: text };
  await studio.put(root, [{ op: 'setField', node: id, field, value }]);
  if (node.kind === 'scene') {
    const { written = [] } = (await readWriting(root)) ?? {};
    await noteWriting(root, { written: [...written, id], now: say(node.title, story.languages.default) });
  }
  studio.changed(root);
}
/** The editor's reading: what it wants different is put in where it fits, and nothing that would break a path. The places where ways meet are read with it. */
async function reads(root, studio, model, session, signal, turn) {
  const story = await studio.storyOf(root);
  let said = '';
  for await (const more of answer(model, askForReading(story), session, signal, turn)) said += more;
  const now = await progress(root);
  const planned = now.story.scenes.filter((id) => now.about?.plans[id]?.there); // its pictures stand at its lines by their numbers
  const seen = (id) => now.held.studio.clips[id]?.pictures?.length > 0; // drawn and spoken, and somebody has said yes to it
  const { done, operations } = mended(
    now.held,
    mendsIn(said).filter(({ id }) => !seen(id)),
    planned,
  );
  if (operations.length) {
    const wrong = (one) => findings(one, { planned: true }).filter(({ level }) => level === 'error').length;
    const before = wrong(now.held);
    await studio.put(root, operations);
    const after = await studio.storyOf(root);
    if (after && wrong(after) > before)
      await studio.put(
        root,
        operations.map((one) => ({ ...one, value: valueAt(now.held, one) })),
      ); // it stays as it was
  }
  await noteWriting(root, { mended: done.length });
  await lookedAt(root, 'meet', marksOf(await studio.storyOf(root)));
}
const valueAt = (story, { node, option, field }) => {
  const card = story.nodes[node];
  return option === undefined ? card[field] : card.options.find((one) => one.id === option)[field];
};
