/** OpenRouter's two kinds of 402 (packages/openfilm/studio/server/providers/common.mjs, `patient`): no room beside what is under way, and no money. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { patience, patient } from '../../../packages/openfilm/studio/server/providers/common.mjs';
import openrouter, { polling } from '../../../plugins/openrouter/openrouter.mjs';

const no = (limit_source) => ({ status: 402, said: { error: { code: 402, message: 'Not now', metadata: { limit_source } } } });
const FULL = { ...no('openrouter_in_flight_budget'), headers: { 'retry-after': '1' } };
const PICTURE = { status: 200, said: { data: [{ b64_json: 'aGVsbG8=', media_type: 'image/png' }], usage: { cost: 0.03 } } };
let next = [];
const asked = [];
const service = createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  asked.push({ path: `${req.method} ${req.url}`, body, at: Date.now() });
  const { status, said, headers = {} } = next.shift() ?? { status: 404, said: {} };
  res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(typeof said === 'string' ? said : JSON.stringify(said));
});
const run = (verb, args, signal = AbortSignal.timeout(20_000)) =>
  openrouter.run(
    verb,
    { prompt: 'A lift', out: 'a', ...args },
    { key: 'stand-in', root: '/tmp', signal, say: () => {}, read: async () => new Uint8Array() },
  );
before(async () => {
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  process.env.OPENFILM_OPENROUTER_URL = `http://127.0.0.1:${service.address().port}`;
  polling.ms = 5;
});
after(() => service.close());
beforeEach(() => {
  asked.length = 0;
  Object.assign(patience, { times: 5, first: 1, most: 5 });
});

test('no room for a moment: the same is asked again and made, after as long as was said', async () => {
  patience.most = 60_000;
  next = [FULL, PICTURE];
  const { files } = await run('image');
  assert.equal(files.length, 1);
  assert.equal(asked.length, 2);
  assert.equal(asked[0].body, asked[1].body);
  assert.ok(asked[1].at - asked[0].at >= 990, `${asked[1].at - asked[0].at} ms`);
});
test('no room to the end: it is busy, and nobody is told that the balance is empty', async () => {
  next = Array(9).fill(FULL);
  await assert.rejects(
    run('image'),
    (error) => error.status === 429 && error.answered && error.code === undefined && /Too much is under way/.test(error.message),
  );
  assert.equal(asked.length, 6);
});
test('no money, a key at its limit, one thing dearer than all there is: said at once, as before', async () => {
  for (const one of [
    { status: 402, said: { error: { message: 'Insufficient credits' } } },
    no('openrouter_credits'),
    no('openrouter_key_limit'),
    { status: 402, said: '<html>' },
  ]) {
    asked.length = 0;
    next = [one, PICTURE];
    await assert.rejects(run('image'), (error) => error.code === 'balance');
    assert.equal(asked.length, 1);
  }
});
test('a film waits for room, too, and is ordered once', async () => {
  next = [
    FULL,
    FULL,
    { status: 202, said: { id: 'job-1', status: 'pending' } },
    { status: 200, said: { id: 'job-1', status: 'completed' } },
    { status: 200, said: 'mp4' },
  ];
  await run('video', { duration: '5' });
  assert.deepEqual(
    asked.map(({ path }) => path.replace(/\?.*/, '')),
    [...Array(3).fill('POST /api/v1/videos'), 'GET /api/v1/videos/job-1', 'GET /api/v1/videos/job-1/content'],
  );
});
test('whoever stops, or has waited long enough, does not wait on', async () => {
  Object.assign(patience, { first: 60_000, most: 60_000 });
  next = [FULL];
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 50);
  await assert.rejects(run('image', {}, stop.signal), (error) => error.status === 429);
  assert.equal((await patient(async () => Response.json(FULL.said, { status: 402 }), 1000)('http://x')).status, 429);
});
