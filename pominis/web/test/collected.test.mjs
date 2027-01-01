/** pominis/dev/sandbox.sh run node --test pominis/web/test/collected.test.mjs */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { collect, laid, left, waiting } from '../collected.mjs';

const about = (out, model = 'openrouter/bytedance/seedance-2.6') => ({
  verb: 'video',
  args: { out, prompt: 'A lighthouse', duration: '5' },
  via: 'openfilm',
  model,
});
const project = async (orders) => {
  const root = await mkdtemp(join(tmpdir(), 'collected-'));
  await mkdir(join(root, '.openfilm/media-runs'), { recursive: true });
  await mkdir(join(root, 'assets/video'), { recursive: true });
  for (const [n, one] of orders.entries())
    await writeFile(join(root, `.openfilm/media-runs/${n}.request.json`), JSON.stringify({ key: `${n}`, created: 1000 + n, about: one }));
  return root;
};

test('what was ordered before the Studio ended comes by itself, once, and onto the card that asked for it', async () => {
  const root = await project([about('one'), about('two', 'openrouter/google/veo-3.1-fast')]);
  const cards = [
    { id: 'a', make: 'video', prompt: 'Something else', model: about('').model },
    { id: 'b', make: 'video', prompt: 'A lighthouse', model: about('').model, path: 'assets/video/there.mp4' },
    { id: 'c', make: 'video', prompt: 'A lighthouse', model: about('').model },
  ];
  const asked = [];
  const api = async (path, method = 'GET', body) => {
    asked.push(`${method} ${path}`);
    if (path === '/api/get/recover') {
      assert.equal(body.folder, root);
      await writeFile(join(root, 'assets/video/one.mp4'), 'film');
      await rm(join(root, '.openfilm/media-runs/0.request.json'));
      return { recovered: ['one'], failed: [{ out: 'two', why: 'not made' }] };
    }
    if (method === 'GET') return { nodes: cards, edges: [], rev: 'r1' };
    assert.equal(body.base, 'r1');
    assert.deepEqual(
      body.nodes.map(({ id, path }) => [id, path]),
      [
        ['a', undefined],
        ['b', 'assets/video/there.mp4'],
        ['c', 'assets/video/one.mp4'],
      ],
    );
    return {};
  };
  assert.equal(await collect({ projects: [{ id: 'p', path: root }], api, since: 5000 }), 1);
  assert.deepEqual(
    asked.map((one) => one.split(' ')[0]),
    ['POST', 'GET', 'PUT'],
  );
});
test('a page is loaded anew while two films are made: both cards are known to wait, each for its own', async () => {
  const root = await project([about('one'), about('two')]);
  const nodes = [
    { id: 'a', make: 'video', prompt: 'A lighthouse', model: about('').model, path: 'assets/video/before.mp4' },
    { id: 'b', make: 'video', prompt: 'A lighthouse', model: about('').model },
    { id: 'c', make: 'video', prompt: 'A harbour', model: about('').model },
  ];
  const cards = await waiting({ id: 'p', path: root }, async () => ({ nodes }));
  assert.deepEqual(
    cards.map(({ node, created }) => [node, created]),
    [
      ['b', 1000],
      ['a', 1001],
    ],
  );
  const [again] = laid(nodes, [{ about: about('two'), path: 'assets/video/two.mp4' }]).filter(({ id }) => id === 'b');
  assert.equal(again.path, 'assets/video/two.mp4');
  assert.deepEqual(await waiting({ id: 'p', path: await project([]) }, () => assert.fail('asked')), []);
});
test('nothing is asked where nothing is left, nor for what was ordered since the start', async () => {
  const root = await project([about('one')]);
  assert.deepEqual(await left(root, 500), []);
  assert.equal(await collect({ projects: [{ id: 'p', path: root }], api: () => assert.fail('asked'), since: 500 }), 0);
  assert.equal(laid([{ id: 'a', make: 'image', prompt: 'A lighthouse' }], [{ about: about('one'), path: 'x' }]), null);
});
test('collecting sends no new order: where the service never had it, or it stands under another address, nothing is made and nothing is paid', async () => {
  const asked = [];
  const service = createServer((req, res) => {
    asked.push(`${req.method} ${new URL(req.url, 'http://x').pathname}`);
    res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"no such run"}');
  });
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  process.env.OPENFILM_API_URL = `http://127.0.0.1:${service.address().port}`;
  const { default: openfilm } = await import('../../../packages/openfilm/studio/server/providers/openfilm.mjs');
  const root = await project([]);
  await writeFile(join(root, 'openfilm.json'), '{}');
  const ctx = (more) => ({
    root,
    signal: new AbortController().signal,
    fetch,
    model: about('').model,
    say: () => {},
    about: about('one'),
    ...more,
  });
  await assert.rejects(openfilm.run('video', about('one').args, ctx({ recoverOnly: true })), /never had this run/);
  assert.deepEqual(
    asked.filter((one) => one.startsWith('POST')),
    [],
  );
  assert.deepEqual(await left(root, Date.now() + 1000), [], 'and it is not asked for again');
  service.closeAllConnections();
  service.close();
});
