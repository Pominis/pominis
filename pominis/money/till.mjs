/**
 * Between the account's assistant and our server, on this machine: what a turn may take is what the button said, or less. Every step of a turn goes through
 * here with its number and with the most it may cost (`x-turn-id`, `x-turn-most`), and our server keeps to it: answers get no longer than that, and when too
 * little is left it does not begin the next one (`turn_over`). Then the turn ends with one sentence, what was made stays, and the next press goes on.
 *
 *   allow(root, { most, text, hand })   somebody has pressed a button that says this in the chat, and has read this price on it. `id`: whoever else works
 *                                 for this press goes by the same number, and all of them together take the one sum; `goal`: what is there when it is done. `hand`: everything was
 *                                 handed over: "begin" with this sum, "on": the Studio lets it go on, within the same
 *   haltedOf(root)                a step the Studio began itself was stopped, and what it was asked for (GOALS) is not there: the page offers to go on
 *   covers(root, credits)         whether what an assistant orders in this project, pictures and voices, is within what the person was told (`media` of a
 *                                 press; of a message one picture). What is not is not made: the assistant says what it costs, and the next message has it in its sum
 *   fits(root, credits)           whether it would be, for the Studio itself: it only looks
 *   begins(session, turn)         a turn begins in a conversation: { id, root, text, language }; without a button before it: the price beside the box (turns.mjs `wish`)
 *   readBy(root)                  { tokens, model }: how much the conversation of a project has in it, and who answers there; a turn after a while pays for all of it again
 */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { by } from '../../plugins/story/speak.mjs';
import { progress } from '../../plugins/story/plan.mjs';
import { TURN } from '../../plugins/story/writing/kept.mjs';
import { serviceAt } from './account.mjs';
import { READ, askMost, wishNow } from './turns.mjs';

const allowed = new Map(); // by folder: { most, text, at }
const turns = new Map(); // by conversation, as the assistant's program calls it: { id, root, most, language }
const LATE = 60 * 60_000; // what is pressed while the assistant works is said when it has finished

const hands = new Map(); // by folder: { id, most } of what was handed over
/** The steps the Studio begins itself, and what each of them is asked for: where that is there nobody is told that something was stopped. `now`: progress (plan.mjs). */
const planOf = (now, id) => Boolean(now.about?.plans?.[id]?.there && !now.about.plans[id].wrong.length);
const writes = (now) => ['writing', 'reading'].includes(now.writing?.state); // the writer is still at it, and nobody waits for the assistant
export const GOALS = {
  outline: ({ outline }) => Boolean(outline && (outline.ready || outline.agreed)),
  begin: (now) =>
    Boolean(now.story && now.about?.there) &&
    (writes(now) || (!now.story.unwritten.includes(now.story.scenes[0]) && planOf(now, now.story.scenes[0]))),
  write: (now) => Boolean(now.story && now.about?.there) && (writes(now) || !now.story.unwritten.length),
  plans: (now) => Boolean(now.story) && now.pictures?.planned === now.pictures?.scenes,
  scene: (now, id) => planOf(now, id),
  all: (now) => Boolean(now.story) && !now.story.unwritten.length && now.pictures?.planned === now.pictures?.scenes,
};
/** `goal`: one of them, `scene` with its number behind a colon. Unknown: somebody's own words, or nothing one can look up. */
async function reached(root, goal) {
  const [kind, id] = String(goal ?? '').split(':');
  if (!root || !Object.hasOwn(GOALS, kind)) return false;
  const now = await progress(root).catch(() => null);
  return Boolean(now) && GOALS[kind](now, id);
}
const halted = new Map(); // by folder: { goal, text } of a turn that was stopped with something missing, until the next one begins
export const haltedOf = (root) => halted.get(root) ?? null;
export function allow(root, { most, media = 0, text, hand, again = false, id = null, goal = null }) {
  if (hand === 'begin') hands.set(root, { id: `hand-${randomUUID()}`, most, purse: { media }, all: true, goal: 'all' });
  const all = hand ? hands.get(root) : again ? last.get(root) : null;
  if (all || most > 0)
    allowed.set(root, {
      ...(all ?? { most, purse: { media }, goal, ...(id ? { id } : {}) }),
      text: String(text ?? '').trim(),
      at: Date.now(),
    });
}
const last = new Map(); // by folder: { id, most, purse } of the turn before: the Studio lets it go on by itself, within the same (`again`)
const wanted = new Map(); // by folder: { turn, credits }: what an assistant would have ordered and was not told of
export const wants = (root) => wanted.get(root)?.credits ?? 0;
const turnIn = (root) => [...turns.values()].find((one) => one.root === root);
/** The same asked by the Studio itself, before it begins something nobody waits for: nothing is taken, and nothing is noted as wanted. */
export const fits = (root, credits) => !turnIn(root)?.most || credits <= turnIn(root).purse.media;
export function covers(root, credits) {
  const turn = turnIn(root);
  if (!turn?.most) return 'yes'; // nobody's credits are counted here, or nobody has said a sum
  if (credits <= turn.purse.media) {
    turn.purse.media -= credits;
    return 'yes';
  }
  const had = wanted.get(root);
  wanted.set(root, { turn: turn.turn, credits: credits + (had?.turn === turn.turn ? had.credits : 0) });
  return turn.all ? 'used' : 'ask';
}
export async function begins(session, { id, root, text = '', language = 'en' }) {
  const press = allowed.get(root);
  const pressed = press && Date.now() - press.at < LATE && text.includes(press.text);
  if (pressed) allowed.delete(root);
  const { most, media } = pressed ? { most: press.most, media: 0 } : await wishNow(root);
  turns.set(session, {
    turn: id,
    id: (pressed && press.id) || id,
    root,
    language,
    most,
    purse: pressed ? press.purse : { media },
    all: pressed && press.all,
    goal: pressed ? press.goal : null,
    text: pressed ? press.text : '',
  });
  const { id: named, purse, all, goal } = turns.get(session);
  last.set(root, { id: named, most, purse, all, goal });
  halted.delete(root);
  // whoever writes the scenes for this press takes them out of the same sum (../../plugins/story/writing/run.mjs)
  const at = join(root, TURN);
  if (pressed)
    await mkdir(dirname(at), { recursive: true }).then(
      () => writeFile(at, JSON.stringify({ id: named, most, at: Date.now() })),
      () => {},
    );
  else await rm(at, { force: true }).catch(() => {});
  wanted.delete(root);
}
export const ends = (session, id) => void (turns.get(session)?.turn === id && turns.delete(session));

const known = new Map();
export async function readBy(root) {
  if (!known.has(root)) {
    const said = await readFile(join(root, READ), 'utf8').then(JSON.parse, () => ({}));
    if (!known.has(root)) known.set(root, said); // somebody else may have been quicker, and has added to it
  }
  return known.get(root);
}
/** `words`: the credits all answers in this project have taken so far, as our server says at the end of each. */
export async function noted(root, { words = 0, ...more }) {
  await readBy(root);
  const had = known.get(root); // the writer and the assistant are at it at once: read and written in one step, or one of the two sums is lost
  const now = { ...had, ...more, words: Math.round(((had.words ?? 0) + words) * 1e4) / 1e4 };
  known.set(root, now);
  const at = join(root, READ);
  await mkdir(dirname(at), { recursive: true });
  await writeFile(at, JSON.stringify(now));
}

const over = (most) => ({
  zh: `已暂停：本步骤的 ${most} 积分已用完，已完成的内容均已保留。`,
  en: `Paused: the ${most} credits for this step are used. What is made is kept.`,
  ja: `ここで止めます。この手順の ${most} クレジットを使い切りました。できたものは残っています。`,
  ko: `여기서 멈춥니다. 이 단계의 ${most} 크레딧을 다 썼습니다. 만든 것은 그대로 있습니다.`,
  es: `Paro aquí: los ${most} créditos de este paso se han usado. Lo hecho queda.`,
});
/** Why there is no answer this moment, by the word of our service (interface/studio/agent.ts): it says so in English, and here stands who reads it. */
const NOT_NOW = {
  unavailable: {
    zh: '模型暂时不可用，未扣除积分，请稍后重试。',
    en: 'The model is unavailable right now. No credits were used. Try again later.',
    ja: 'モデルは現在利用できません。クレジットは使われていません。後でもう一度お試しください。',
    ko: '지금은 모델을 사용할 수 없습니다. 크레딧은 사용되지 않았습니다. 잠시 후 다시 시도하세요.',
    es: 'El modelo no está disponible ahora. No se han usado créditos. Inténtalo más tarde.',
  },
  rate_limited: {
    zh: '模型繁忙，请稍后重试。',
    en: 'The model is busy. Try again in a moment.',
    ja: 'モデルが混み合っています。少し待ってからお試しください。',
    ko: '모델이 혼잡합니다. 잠시 후 다시 시도하세요.',
    es: 'El modelo está ocupado. Inténtalo en un momento.',
  },
};
const DONE = { zh: '已完成。', en: 'Done.', ja: '完了しました。', ko: '완료했습니다.', es: 'Listo.' };
/** The last answer of a turn, as the assistant's program reads one. */
const lastWord = (model, content) =>
  [
    { choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }] },
    { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
    { choices: [], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } },
  ]
    .map((one) => `data: ${JSON.stringify({ id: 'till', object: 'chat.completion.chunk', model, ...one })}\n\n`)
    .concat('data: [DONE]\n\n')
    .join('');

/** What is asked last in a request to a model. */
function askedIn(chunks) {
  try {
    const { content = '' } = JSON.parse(Buffer.concat(chunks).toString()).messages.findLast((one) => one.role === 'user') ?? {};
    return typeof content === 'string' ? content : content.map((one) => one.text ?? '').join('\n');
  } catch {
    return '';
  }
}
/** What an answer has cost stands in a comment at its end; null: this row is something else. */
export const costIn = (row) => (/^: credits (-?[\d.]+)/.test(row) ? Number(/^: credits (-?[\d.]+)/.exec(row)[1]) : null);
const HOP = /^(host|connection|content-length|transfer-encoding|accept-encoding)$/i;
/** `tell(turn, usage)`: what each step has read and written, for who counts (../dev). */
export async function openTill({ log = () => {}, tell = () => {} } = {}) {
  const server = createServer(async (req, res) => {
    try {
      if (!/^\/v1\/agent\//.test(req.url)) return void res.writeHead(404).end();
      const chunks = [];
      for await (const one of req) chunks.push(one);
      const session = req.headers['x-session-id'] ?? req.headers['x-session-affinity'];
      const turn = turns.get(session) ?? { id: String(session), root: null, language: 'en', most: await askMost(askedIn(chunks)) }; // no conversation: a few words for the canvas, lines put into another language
      const left = new AbortController();
      let whole = false; // the assistant's program hangs up with the last word; what it has cost comes after it
      res.on('close', () => !res.writableEnded && !whole && left.abort());
      const answer = await fetch(serviceAt(req.url), {
        method: req.method,
        headers: {
          ...Object.fromEntries(Object.entries(req.headers).filter(([name]) => !HOP.test(name))),
          'x-turn-id': turn.id,
          ...(turn.most ? { 'x-turn-most': String(turn.most) } : {}),
        },
        body: req.method === 'GET' ? undefined : Buffer.concat(chunks),
        redirect: 'error',
        signal: left.signal,
      });
      if (answer.status === 402) {
        const said = await answer.json().catch(() => null);
        if (said?.error?.code === 'turn_over') {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          const done = await reached(turn.root, turn.goal);
          if (!done && turn.root && !turn.all) halted.set(turn.root, { goal: turn.goal, text: turn.text });
          return void res.end(lastWord('', by(turn.language, done ? DONE : over(turn.most))));
        }
        return void res.writeHead(402, { 'content-type': 'application/json' }).end(JSON.stringify(said));
      }
      if (answer.status >= 400) {
        const said = await answer.json().catch(() => null);
        const known = NOT_NOW[said?.error?.code];
        if (known) said.error.message = by(turn.language, known);
        return void res.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(said ?? {}));
      }
      res.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? 'application/json' });
      if (!answer.body) return void res.end();
      const words = new TextDecoder();
      let rest = '';
      for await (const piece of Readable.fromWeb(answer.body)) {
        const rows = (rest + words.decode(piece, { stream: true })).split('\n');
        rest = rows.pop() ?? '';
        if (rows.some((row) => row.startsWith('data: [DONE]'))) whole = true; // known before it is handed on: with it the program hangs up
        res.write(piece);
        for (const row of rows) {
          const words_ = costIn(row);
          if (words_ !== null && turn.root) await noted(turn.root, { words: words_ }).catch(() => {});
          if (!row.startsWith('data: {') || !row.includes('"prompt_tokens"')) continue;
          const { usage, model } = JSON.parse(row.slice(6));
          if (!usage) continue;
          const tokens = (usage.prompt_tokens ?? 0) + (usage.completion_tokens ?? 0);
          if (turn.root && tokens > 0) await noted(turn.root, { tokens, model }).catch(() => {});
          tell(turn, { model, ...usage });
        }
      }
      res.end();
    } catch (error) {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      if (!res.writableEnded) res.end(JSON.stringify({ error: { message: 'The service could not be reached.', code: 'unavailable' } }));
      if (error?.name !== 'AbortError') log(`till: ${error?.message}`);
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    base: `http://127.0.0.1:${server.address().port}/v1/agent`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
