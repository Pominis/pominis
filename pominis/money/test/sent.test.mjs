/** What a picture goes by leaves this computer once, and whoever waits for a picture hears of it at once (../sent.mjs, ../queue.mjs; our service: be, interface/studio/media.ts). */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const sha = (words) => createHash('sha256').update(words).digest('hex');
/** Our service: `takes` so long over a picture, and `holds` its answer until then, or not, as an older one. */
const how = { takes: 0, holds: true, sha: true, sending: 0, lost: 0 };
const seen = { asked: [], put: [], posts: [], gets: 0 };
const there = new Set();
const runs = new Map();
const service = createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const url = new URL(req.url, 'http://x');
  const say = (status, value) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  if (url.pathname === '/v1/media/uploads') {
    const { files } = JSON.parse(body);
    seen.asked.push(files);
    return say(200, {
      uploads: files.map(({ path, sha: known }) => {
        const id = how.sha && known ? `in/ann/same/${known}` : `in/ann/${Math.random()}`;
        return there.has(id) ? { path, id, there: true } : { path, id, url: `http://127.0.0.1:${service.address().port}/put/${id}` };
      }),
    });
  }
  if (url.pathname.startsWith('/put/')) {
    await sleep(how.sending);
    if (how.lost > 0) {
      how.lost -= 1;
      return res.destroy();
    }
    seen.put.push(body);
    there.add(url.pathname.slice(5));
    return say(200, {});
  }
  if (url.pathname !== '/v1/media/run') return say(url.pathname === '/v1/media/ack' ? 200 : 404, {});
  const key = req.headers['idempotency-key'] ?? url.searchParams.get('key');
  if (req.method === 'POST') {
    seen.posts.push(JSON.parse(body));
    runs.set(key, Date.now() + how.takes);
    return say(202, { status: 'running' });
  }
  seen.gets += 1;
  const left = runs.get(key) - Date.now();
  if (left > 0 && how.holds) await sleep(Math.min(left, Number(url.searchParams.get('wait')) * 1000));
  if (runs.get(key) > Date.now()) return say(202, { status: 'running' });
  return say(200, { call_id: key, files: [{ path: 'assets/image/a.png', base64: 'aGVsbG8=' }], index: [], receipt: { credits: 2 } });
});
let provider;
let queue;
let root;
before(async () => {
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  process.env.OPENFILM_API_URL = `http://127.0.0.1:${service.address().port}`;
  process.env.POMINIS_SERVICE = process.env.OPENFILM_API_URL;
  root = await mkdtemp(join(tmpdir(), 'sent-'));
  provider = (await import('../../../packages/openfilm/studio/server/providers/openfilm.mjs')).default;
  queue = await import('../queue.mjs');
});
after(() => service.close());
beforeEach(() => {
  Object.assign(how, { takes: 0, holds: true, sha: true, sending: 0, lost: 0 });
  Object.assign(seen, { asked: [], put: [], posts: [], gets: 0 });
  there.clear();
});
let number = 0;
/** One picture that goes by these files, whose words are what is in them. */
async function draw(refs, more = {}) {
  const { openDoor } = await import('../../../packages/openfilm/studio/server/providers/door.mjs');
  number += 1;
  return provider.run(
    'image',
    { prompt: `picture ${number}`, out: `a${number}`, ref: refs },
    {
      door: openDoor({ name: 'Pominis', spec: provider.key, value: 'ofk_of_nobody' }),
      model: 'openrouter/meta/muse-image-2',
      root,
      signal: AbortSignal.timeout(20_000),
      say() {},
      read: async (path) => new TextEncoder().encode(`what is in ${path}`),
      ...more,
    },
  );
}

test('five pictures of a scene leave at once and go by the same faces: each face is sent once, and every picture has all it goes by', async () => {
  how.sending = 60;
  const refs = [
    ['rosa.jpg', 'room.jpg'],
    ['rosa.jpg', 'girl.jpg', 'room.jpg'],
    ['girl.jpg', 'room.jpg'],
    ['rosa.jpg', 'room.jpg'],
    ['room.jpg'],
  ];
  await Promise.all(refs.map((one) => draw(one)));
  assert.deepEqual(seen.put.sort(), ['what is in girl.jpg', 'what is in room.jpg', 'what is in rosa.jpg']);
  assert.equal(seen.posts.length, 5);
  for (const { args, inputs } of seen.posts) {
    assert.deepEqual(
      inputs,
      args.ref.map((path) => ({ path, upload: `in/ann/same/${sha(`what is in ${path}`)}` })),
      'in the order of the picture',
    );
  }
  await draw(['rosa.jpg']);
  assert.equal(seen.put.length, 3, 'and later it is there still');
  there.clear();
  await draw(['rosa.jpg']);
  assert.equal(seen.put.length, 4, 'gone there, it is sent again');
});
test('whoever was sending a face is stopped: the others send it themselves', async () => {
  how.sending = 80;
  const stop = new AbortController();
  const one = draw(['rosa.jpg'], { signal: stop.signal });
  await sleep(40);
  const other = draw(['rosa.jpg']);
  await sleep(10);
  stop.abort(new Error('stopped'));
  await assert.rejects(one);
  assert.equal((await other).files.length, 1);
  assert.deepEqual(seen.posts.at(-1).inputs, [{ path: 'rosa.jpg', upload: `in/ann/same/${sha('what is in rosa.jpg')}` }]);
});
test('a service that does not know files by what is in them gets them as ever; a recording that is sent as something else says nothing of itself', async () => {
  Object.assign(how, { sha: false, sending: 40 });
  await Promise.all([draw(['rosa.jpg']), draw(['girl.jpg']), draw(['rosa.jpg'])]);
  await draw(['rosa.jpg']);
  assert.equal(seen.put.length, 4);
  assert.equal(
    new Set(seen.posts.map(({ inputs }) => inputs[0].upload)).size,
    4,
    'what lies there for one picture goes with it: none shares it',
  );
  const { told } = await import('../sent.mjs');
  const known = sha('x');
  assert.deepEqual(told({ path: 'a', size: 1, version: `${known}:original` }), { path: 'a', bytes: 1, sha: known });
  assert.deepEqual(told({ path: 'a', size: 1, version: `${known}:mp3-16k-mono-32k-v1` }), { path: 'a', bytes: 1 });
});
test('one hears of a picture as it is made, with one question; of an older service after a second at the most, and a film is asked after less and less', async () => {
  how.takes = 1500;
  let from = Date.now();
  await draw([]);
  assert.ok(Date.now() - from < 1900, `${Date.now() - from} ms`);
  assert.ok(seen.gets <= 2, 'a clock may ring a millisecond early, and it is asked once more');
  how.holds = false;
  from = Date.now();
  await draw([]);
  assert.ok(Date.now() - from < 2700, `${Date.now() - from} ms`);
  assert.ok(seen.gets <= 5);

  const { pause, waits, over } = queue;
  assert.equal(pause('k', 500), 500, 'nothing was asked yet');
  assert.match(waits('k', 0), /^&wait=\d+$/);
  assert.equal(pause('k', 3000, 100), 900, 'every second at first');
  assert.equal(pause('k', 250, 100), 150);
  waits('k', 40_000);
  assert.equal(pause('k', 3000, 40_000), 2000);
  waits('k', 600_000);
  assert.equal(pause('k', 3000, 600_000), 3000, 'and never less often than theirs');
  assert.equal(pause('k', 3000, 620_000), 0, 'an answer that was held is asked for again at once');
  over('k');
  assert.equal(pause('k', 500), 500);
});
