/** Pictures without credits, what begins with a higher plan, and a film model that refuses real-looking people: what our server says goes on to the page (../queue.mjs, ../shots.mjs, ../account.mjs). */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const MUSE = 'openrouter/meta/muse-image-2';
const GPT = 'openrouter/openai/gpt-image-2.6-sunburst';
const OMNI = 'openrouter/google/gemini-omni-1.2-flash';
const HEYGEN = 'openrouter/heygen/heygen-video-1';
const SEEDANCE = 'openrouter/bytedance/seedance-2.6-flash';
const closed = { plan: 'starter', name: 'Starter' };
const instead = { model: 'openrouter/minimax/hailuo-3-max', name: 'MiniMax H3 Max', credits: 80 };
let begins = 0;
let plan = 'pro';
const away = [];
const keyed = [];
const now = [];
let enough = true;
const service = createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const said = body && JSON.parse(body);
  const { pathname } = new URL(req.url, 'http://x');
  const say = (status, value) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  if (pathname === '/v1/media/models') {
    keyed.push(req.headers.authorization);
    return say(200, {
      models: {
        image: [
          { id: MUSE, name: 'Muse Image 2' },
          { id: GPT, name: 'GPT Image 2.6 Sunburst' },
        ],
        video: [
          { id: SEEDANCE, name: 'Seedance 2.6 Flash', spec: { frames: true, ...(plan === 'free' ? { closed } : {}) } },
          { id: OMNI, name: 'Gemini Omni 1.2 Flash', spec: { frames: true } },
          { id: HEYGEN, name: 'HeyGen Video', spec: { frames: true, voice: true, ...(plan === 'free' ? { closed } : {}) } },
        ],
      },
    });
  }
  if (pathname === '/v1/media/prices')
    return say(200, {
      image: {
        'meta/muse-image-2': { picture: { credits: 2, usd: 0.01 }, look: { credits: 2, usd: 0.01 } },
        'openai/gpt-image-2.6-sunburst': {
          picture: { credits: 11, usd: 0.054 },
          look: { credits: 8, usd: 0.037 },
          low: { picture: { credits: 9, usd: 0.042 }, look: { credits: 5, usd: 0.023 } },
        },
      },
      video: {
        'google/gemini-omni-1.2-flash': { sizes: { '720p': { second: { credits: 14, usd: 0.07 } } } },
        'heygen/heygen-video-1': { sizes: { '768p': { second: { credits: 7, usd: 0.035 }, referred: { credits: 10, usd: 0.05 } } } },
      },
    });
  if (pathname === '/api/desktop/profile')
    return say(200, {
      credits: 50,
      atOnce: 8,
      plan: { family: plan },
      ...(plan === 'free' ? {} : { unlimited: [{ model: MUSE }, { model: GPT, quality: 'low' }] }),
    });
  if (pathname === '/v1/media/quote')
    return say(200, {
      quote:
        said.verb === 'image'
          ? { credits: 0, settles: false, unlimited: { credits: 2 } }
          : {
              credits: 83,
              settles: false,
              ...(said.args['first-frame'] ? { instead } : {}),
              ...(plan === 'free' ? { closed: { ...closed, what: 'Seedance 2.6 Flash' } } : {}),
            },
    });
  if (pathname === '/v1/media/run/now') {
    now.push(said.key);
    if (enough) begins = 0;
    return enough ? say(202, { status: 'running' }) : say(402, { error: 'insufficient_credits' });
  }
  if (pathname === '/v1/media/run') {
    away.push(Number(req.headers['x-studio-away']));
    if (begins) return say(202, { status: 'running', queued: { begins, credits: 2 } });
    return say(200, {
      call_id: 'c',
      files: [{ path: 'assets/image/a.png', base64: 'aGVsbG8=' }],
      index: [],
      receipt: { credits: 0, quality: 'low' },
    });
  }
  if (pathname === '/v1/media/ack') return say(200, {});
  return say(404, {});
});
let root;
let queue;
let account;
let shots;
let provider;
before(async () => {
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  process.env.OPENFILM_API_URL = `http://127.0.0.1:${service.address().port}`;
  process.env.OPENFILM_API_KEY = 'ofk_of_nobody';
  process.env.POMINIS_SERVICE = process.env.OPENFILM_API_URL; // whose service it is (brand.mjs)
  root = await mkdtemp(join(tmpdir(), 'queue-'));
  provider = await import('../../../packages/openfilm/studio/server/providers/openfilm.mjs');
  provider.polling.ms = 20;
  account = await import('../account.mjs');
  queue = await import('../queue.mjs');
  shots = await import('../shots.mjs');
  await provider.default.refresh?.(true);
});
after(() => service.close());
const until = async (test_) => {
  for (let n = 0; n < 200; n += 1) {
    if (await test_()) return;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error('it does not come');
};

test('what waits in line is known by its project, with its time and its price; one press begins it, and it is over when it is made', async () => {
  begins = Date.now() + 240_000;
  const { openDoor } = await import('../../../packages/openfilm/studio/server/providers/door.mjs');
  const door = openDoor({ name: 'Pominis', spec: provider.default.key, value: 'ofk_of_nobody' });
  const args = { prompt: 'x', out: 'a' };
  const made = provider.default.run('image', args, {
    door,
    model: MUSE,
    root,
    signal: AbortSignal.timeout(20_000),
    say() {},
    read: async () => new Uint8Array(),
  });
  await until(() => queue.lineOf(root));
  assert.deepEqual(queue.lineOf(root), { count: 1, begins, credits: 2 });
  assert.equal(queue.lineOf('/another'), null);
  enough = false;
  assert.deepEqual(await queue.beginNow(root), { begun: 0, why: 'poor', by: 'openfilm' });
  assert.equal(queue.lineOf(root)?.count, 1);
  enough = true;
  assert.deepEqual(await queue.beginNow(root), { begun: 1 });
  assert.equal((await made).files.length, 1);
  assert.equal(args.quality, 'low'); // what the project keeps of it (media-made.mjs)
  assert.equal(queue.lineOf(root), null);
  assert.equal(new Set(now).size, 1);
  // in four minutes it was asked for once, and at once when it was paid for; and it is said how long nobody has been here
  assert.equal(away.length, 2);
  assert.ok(away.every((seconds) => seconds >= 0 && seconds < 60));
});

test('what waits long asks again halfway to its time or when it is paid for, one whose turn is near as often as ever; when nothing else is made and none begins soon the Studio may sleep', async () => {
  const signal = AbortSignal.timeout(20_000);
  assert.equal(queue.turnOf('none', 250, signal), null);
  const took = async (key, inMs, paid = 0) => {
    queue.stands(key, { root, order: 'o' }, { begins: Date.now() + inMs, credits: 2 });
    const from = Date.now();
    if (paid) setTimeout(() => void queue.beginNow(root), paid);
    await queue.turnOf(key, 20, signal);
    queue.stands(key, { root }, null);
    return Date.now() - from;
  };
  assert.ok((await took('soon', 0)) < 60);
  assert.ok((await took('near', 50_000)) < 60);
  const woken = await took('later', 100_000, 150);
  assert.ok(woken >= 140 && woken < 5000); // not at once, and not after 45 seconds: it was paid for
  assert.equal(queue.rests(1), false);
  queue.stands('long', { root, order: 'mine' }, { begins: Date.now() + 40 * 60_000, credits: 2 });
  assert.equal(queue.rests(1), true);
  assert.equal(queue.rests(2), false); // the other one is being made
  assert.equal(queue.rests(0), false);
  const stop = new AbortController();
  const waits = queue.turnOf('long', 20, stop.signal);
  stop.abort(new Error('stopped'));
  await assert.rejects(waits, /stopped/);
  assert.ok(queue.beginsAt('mine') > Date.now() + 39 * 60_000);
  queue.stands('long', { root }, null);
  assert.equal(queue.beginsAt('mine'), null);
});

test('a picture of such a model costs nothing: in the sum of a story and in the arrow of a card; of one that is only without credits at low quality a story has its price', async () => {
  assert.equal((await account.creditsFor('image', MUSE)).picture, 2);
  await account.balance();
  assert.equal((await account.creditsFor('image', MUSE)).picture, 0);
  assert.equal((await account.creditsFor('image', MUSE)).look, 0);
  assert.deepEqual(
    [
      (await account.creditsFor('image', GPT)).picture,
      (await account.creditsFor('image', GPT)).look,
      (await account.creditsFor('image', GPT)).low,
    ],
    [11, 8, undefined],
  );
  const { amount, currency, free } = await shots.sumOfRuns([{ verb: 'image', args: { prompt: 'x' }, via: 'openfilm', model: MUSE }], root);
  assert.deepEqual([amount + 0, currency, free], [0, 'credits', true]);
});

test('a picture for a film: which model takes a real-looking person is said, unless the story itself has drawn it in a drawn style', async () => {
  const film = (args = {}) => [{ verb: 'video', args: { prompt: 'x', duration: '4', ...args }, via: 'openfilm', model: SEEDANCE }];
  assert.equal((await shots.sumOfRuns(film(), root)).instead, undefined);
  const said = await shots.sumOfRuns(film({ 'first-frame': 'a.png' }), root);
  assert.deepEqual([said.name, said.instead], ['Seedance 2.6 Flash', instead]);
});

test('the plan ends: the models are asked for anew with the key, what is closed keeps its place in the list, a card says which plan it needs, and a story goes on with one that is open', async () => {
  const { chooseProvider } = await import('../../../packages/openfilm/studio/server/providers/index.mjs');
  const orders = await import('../orders.mjs');
  assert.ok(await chooseProvider('video', { via: 'openfilm' }));
  const firsts = async () => [(await orders.serviceFor('video')).model.id, (await orders.serviceFor('video', { any: true })).model.id];
  assert.deepEqual(await firsts(), [OMNI, SEEDANCE], 'a story has its own first one, a card of the canvas the first of the list');
  assert.equal((await shots.filmFor(1)).sum, 50); // whoever speaks keeps their voice
  assert.ok((await shots.filmFor(1, 10)).sum > 50, 'and of ten shots nine are made without a word');
  assert.equal((await shots.filmFor(0, 0)).sum + 0, 0, 'a visual novel has no video');
  const before = keyed.length;
  plan = 'free';
  await account.balance();
  assert.equal(keyed.length, before + 1);
  assert.equal(keyed.at(-1), 'Bearer ofk_of_nobody');
  const { video } = provider.default.models;
  assert.deepEqual(
    video.map(({ id, spec }) => [id, spec.closed ?? null]),
    [
      [SEEDANCE, closed],
      [OMNI, null],
      [HEYGEN, closed],
    ],
  );
  assert.deepEqual(await firsts(), [OMNI, OMNI]);
  assert.equal((await shots.filmFor(1)).sum, 70); // the one with the recording is closed: the usual one films it
  const said = await shots.sumOfRuns([{ verb: 'video', args: { prompt: 'x' }, via: 'openfilm', model: SEEDANCE }], root);
  assert.deepEqual(said.closed, { ...closed, what: 'Seedance 2.6 Flash' });
  assert.equal((await account.creditsFor('image', MUSE)).picture, 2);
});
test('a picture that took no credits counts as nothing, also when it was ordered while it still had a price; what a service of others leaves unsaid still has the price of its list', async () => {
  const { spentOf } = await import('../prices.mjs');
  const lot = { id: 'b', kind: 'batch', each: 2, currency: 'credits' };
  const picture = { kind: 'image', batch: 'b', state: 'made', currency: 'credits' };
  const sum = (...rows) => {
    const { sum, about } = spentOf([lot, ...rows]);
    return { sum, about };
  };
  assert.deepEqual(sum({ ...picture, real: 2 }, { ...picture, real: 0 }, { ...picture, real: 0 }), { sum: 2, about: false });
  assert.deepEqual(sum({ ...picture, real: 2 }, picture), { sum: 4, about: true });
  plan = 'pro';
  await account.balance();
  assert.equal(account.covered(MUSE), true);
  assert.equal(account.covered('meta/muse-image-2'), true);
  assert.equal(account.covered(GPT), false); // only its light quality is without
  plan = 'free';
  await account.balance();
  assert.equal(account.covered(MUSE), false);
  plan = 'pro';
});
