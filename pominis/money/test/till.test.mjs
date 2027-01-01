/** A turn of the account's assistant takes what was said on the button, or less, and what it would order beside that is said first (../till.mjs, ../turns.mjs). */
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const WORDS = { 'google/gemini-4-hydrogen': { input: { credits: 375 }, cached: { credits: 18.75 }, output: { credits: 1875 } } };
const asked = [];
let answers = () => null;
let late = 0; // so long after its last word an answer says what it has cost
const service = createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/v1/media/prices') return res.end(JSON.stringify({ words: WORDS }));
  asked.push({
    path: url.pathname,
    turn: req.headers['x-turn-id'],
    most: Number(req.headers['x-turn-most']),
    key: req.headers.authorization,
  });
  const said = answers();
  if (said) return res.writeHead(said.status, { 'content-type': 'application/json' }).end(JSON.stringify(said.body));
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.write(
    'data: {"choices":[{"delta":{"content":"Es war"}}]}\n\ndata: {"model":"google/gemini-4-hydrogen","choices":[],"usage":{"prompt_tokens":20000,"completion_tokens":500}}\n\ndata: [DONE]\n\n',
  );
  if (late) await new Promise((done) => setTimeout(done, late));
  res.end(': credits 4.25\n\n');
});
let till;
let turns;
let door;
let root;
before(async () => {
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  process.env.OPENFILM_API_URL = `http://127.0.0.1:${service.address().port}`;
  till = await import('../till.mjs');
  turns = await import('../turns.mjs');
  door = await till.openTill();
  root = await mkdtemp(join(tmpdir(), 'till-'));
});
after(() => {
  door.close();
  service.close();
});
const step = async (session, words = '') => {
  const res = await fetch(`${door.base}/chat/completions`, {
    method: 'POST',
    headers: { 'x-session-id': session, authorization: 'Bearer k', 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: words }] }),
  });
  return { status: res.status, text: await res.text(), ...asked.at(-1) };
};

test('a press says its price, and the turn that comes of it goes out with it and with its number', async () => {
  till.allow(root, { most: 45, text: 'Use them' });
  await till.begins('s1', { id: 't1', root, text: 'Use them' });
  assert.deepEqual((({ status, turn, most, key }) => ({ status, turn, most, key }))(await step('s1')), {
    status: 200,
    turn: 't1',
    most: 45,
    key: 'Bearer k',
  });
  till.ends('s1', 't1');
});
test('what is typed takes the sum that stands beside the arrow, not that of a button somebody has pressed for something else', async () => {
  till.allow(root, { most: 45, text: 'Use them' });
  const { most } = await turns.wishNow(root);
  await till.begins('s1', { id: 't2', root, text: 'make it darker' });
  assert.equal((await step('s1')).most, most);
  till.ends('s1', 't2');
});
test('a long conversation is read anew after a while, and the sum before the press has it in it', async () => {
  const kept = JSON.parse(await readFile(join(root, turns.READ), 'utf8'));
  assert.equal(kept.tokens, 20500);
  assert.equal(kept.words, 8.5); // two answers, as our server says at the end of each
  const [here, new_] = [await turns.turnMost('wish', { root }), await turns.turnMost('wish')];
  assert.ok(here >= new_ + 5, `${here} and ${new_}`);
});
test('used up with something missing: one sentence in the language of the page, not an error, and the page can go on', async () => {
  till.allow(root, { most: 20, text: 'x', goal: 'outline' });
  await till.begins('s1', { id: 't3', root, text: 'x', language: 'zh' });
  answers = () => ({ status: 402, body: { error: { code: 'turn_over', most: 20 } } });
  const over = await step('s1');
  assert.equal(over.status, 200);
  assert.match(over.text, /已暂停：本步骤的 20 积分/);
  assert.match(over.text, /"finish_reason":"stop"/);
  assert.deepEqual(till.haltedOf(root), { goal: 'outline', text: 'x' });
  answers = () => ({ status: 402, body: { error: { code: 'insufficient_credits', message: 'Not enough credits' } } });
  assert.equal((await step('s1')).status, 402); // and that there is not enough stays what it is
  answers = () => ({ status: 503, body: { error: { code: 'unavailable', message: 'The model cannot be reached right now.' } } });
  const away = await step('s1');
  assert.equal(away.status, 503, 'it stays an error, which the program tries again');
  assert.match(away.text, /模型暂时不可用/);
  answers = () => null;
  till.ends('s1', 't3');
  await till.begins('s1', { id: 't3b', root, text: 'go on' });
  assert.equal(till.haltedOf(root), null, 'whatever is said next has gone on');
  till.ends('s1', 't3b');
});
/* a story as it stands after each step */
const whole = {
  outline: { ready: true, agreed: false },
  story: { scenes: ['s1', 's2'], unwritten: [] },
  about: { there: true, plans: { s1: { there: true, wrong: [] }, s2: { there: true, wrong: [] } } },
  pictures: { planned: 2, scenes: 2 },
};
const first = {
  ...whole,
  story: { scenes: ['s1', 's2'], unwritten: ['s2'] },
  about: { there: true, plans: { s1: { there: true, wrong: [] } } },
  pictures: { planned: 1, scenes: 2 },
};
test('what each step of the Studio is asked for: there it is done, and one thing less is not', () => {
  const { outline, begin, write, plans, scene, all } = till.GOALS;
  assert.ok(outline({ outline: { ready: true } }) && !outline({ outline: { ready: false } }) && !outline({}));
  assert.ok(begin(first), 'the first scene stands and is planned, the others are asked for later');
  assert.ok(
    !begin({ ...first, about: { there: true, plans: {} } }) && !begin({ ...first, about: null }) && !begin({ outline: { agreed: true } }),
  );
  assert.ok(
    write(whole) && !write(first) && write({ ...first, writing: { state: 'writing' } }),
    'the writer is still at it: nobody waits for the assistant',
  );
  assert.ok(plans(whole) && !plans(first));
  assert.ok(scene(first, 's1') && !scene(first, 's2'));
  assert.ok(all(whole) && !all(first));
});
test('everything handed over: all its turns share one number and one sum', async () => {
  till.allow(root, { most: 200, media: 700, text: 'Do it all', hand: 'begin' });
  await till.begins('s1', { id: 't4', root, text: 'Do it all' });
  const first = await step('s1');
  assert.equal(till.covers(root, 600), 'yes');
  till.ends('s1', 't4');
  till.allow(root, { most: 0, text: 'Go on', hand: 'on' });
  await till.begins('s1', { id: 't5', root, text: 'Go on' });
  const second = await step('s1');
  assert.deepEqual([second.turn, second.most], [first.turn, 200]);
  assert.deepEqual([till.fits(root, 100), till.fits(root, 100), till.fits(root, 101)], [true, true, false], 'who only looks takes nothing');
  assert.equal(till.covers(root, 90), 'yes');
  assert.equal(till.covers(root, 11), 'used'); // nobody is there to be asked: it stays as it is
  till.ends('s1', 't5');
});
test('the Studio lets a turn go on by itself: the same number and the same sum, so that nobody pays twice for one press', async () => {
  till.allow(root, { most: 20, text: 'An idea' });
  await till.begins('s1', { id: 'a1', root, text: 'An idea' });
  const first = await step('s1');
  till.ends('s1', 'a1');
  till.allow(root, { most: 0, text: 'Go on with the outline', again: true });
  await till.begins('s1', { id: 'a2', root, text: 'Go on with the outline' });
  const second = await step('s1');
  assert.deepEqual([second.turn, second.most], [first.turn, 20]);
  till.ends('s1', 'a2');
});
test('what an assistant would order beside what was said is said first, and is in the sum of the next message', async () => {
  till.allow(root, { most: 45, text: 'Use them' });
  await till.begins('s1', { id: 't6', root, text: 'Use them' });
  assert.equal(till.fits(root, 80), false);
  assert.equal(till.wants(root), 0, 'what the Studio would have begun by itself stands in no price');
  assert.equal(till.covers(root, 80), 'ask');
  assert.equal(till.covers(root, 8), 'ask');
  till.ends('s1', 't6');
  assert.equal(till.wants(root), 88);
  await till.begins('s1', { id: 't7', root, text: 'yes' });
  assert.equal(till.wants(root), 0);
  till.ends('s1', 't7');
  assert.equal(till.fits(root, 80), true);
  assert.equal(till.covers(root, 80), 'yes'); // no conversation of the account: whoever works here is paid otherwise
});
test('the writer and the assistant are done in the same moment: both sums are in that of the project', async () => {
  const other = await mkdtemp(join(tmpdir(), 'till-'));
  await Promise.all([till.noted(other, { words: 30 }), till.noted(other, { words: 5, tokens: 9 }), till.noted(other, { words: 1.5 })]);
  assert.deepEqual(await till.readBy(other), { words: 36.5, tokens: 9 });
});
test('the program of the assistant hangs up with the last word; what the answer has cost comes after it, and is counted', async () => {
  const other = await mkdtemp(join(tmpdir(), 'till-'));
  await till.begins('late', { id: 'l1', root: other, text: 'x' });
  late = 120;
  await new Promise((done) => {
    const req = request(`${door.base}/chat/completions`, { method: 'POST', headers: { 'x-session-id': 'late' } }, (res) =>
      res.on('data', (part) => {
        if (!String(part).includes('[DONE]')) return;
        res.destroy();
        done();
      }),
    );
    req.end('{"messages":[]}');
  });
  await new Promise((done) => setTimeout(done, 400));
  late = 0;
  till.ends('late', 'l1');
  assert.equal((await till.readBy(other)).words, 4.25);
});
test('a few words for the canvas are no conversation and cost little', async () => {
  const write = await step('elsewhere', 'Write what the person asks, for a text node on the canvas of their film project');
  assert.equal(write.most, await turns.turnMost('text')); // what stands in the card's arrow
  assert.ok(write.most <= 10, String(write.most));
  const lines = await step('elsewhere', 'Sie sieht den Zug nicht. '.repeat(400));
  assert.ok(lines.most > write.most, 'four hundred lines come back whole in another language');
});
