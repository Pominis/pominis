/** What leaves for OpenFilm's servers: nothing by itself; their free library when somebody asks for it.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('nothing leaves at the start or with a project; opening the library fetches its list and files, a search sends the words; accounts, community and counts are refused', async () => {
  const box = mkdtempSync(join(tmpdir(), 'library-'));
  const { NODE_TEST_CONTEXT: _t, ...env } = process.env;
  const child = fork(fileURLToPath(new URL('library-studio.mjs', import.meta.url)), {
    env: {
      ...env,
      ...{ POMINIS_SERVICE: 'none', POMINIS_COMMUNITY: 'none', POMINIS_SITE: 'none' }, // a Studio that leads to nobody
      OPENFILM_HOME: join(box, 'home'),
      OPENFILM_SHARED_HOME: join(box, 'shared'),
      OPENFILM_LIBRARY: join(box, 'projects'),
      OPENFILM_SKILLS: join(box, 'skills'),
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  child.setMaxListeners(0);
  const said = (what) =>
    new Promise((done, fail) => {
      child.once('message', done);
      child.once('exit', (code) => fail(new Error(`it ended: ${code}`)));
      if (what) child.send(what);
    });
  try {
    const { origin, key } = await said();
    const ask = async (path, body) => {
      const res = await fetch(`${origin}/api/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-studio-key': key, 'content-type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return res.headers.get('content-type')?.includes('json') ? res.json() : res.text();
    };
    await new Promise((done) => setTimeout(done, 1500));
    assert.deepEqual((await said('left')).left, [], 'at the start');
    assert.ok(!(await ask('library')).items.some((one) => one.cat === 'music'), 'a project that names its things');
    assert.equal((await ask('community/service')).state, 'unavailable');
    assert.deepEqual((await said('left')).left, []);
    await ask('library?open');
    const { items, packs } = await ask('library');
    const rain = items.find((one) => one.cid === 'sound/rain');
    assert.ok(rain && packs.length > 5);
    assert.equal(rain.license, 'CC0-1.0');
    assert.equal(await ask(`library/file?path=${encodeURIComponent(rain.id)}`), 'sound rain');
    let { left } = await said('left');
    assert.ok(left.length > 3);
    for (const one of left) {
      assert.match(one.url, /^https:\/\/openfilm\.dev\/library\/community\/(v2\/(catalog\.json|shards\/)|v1\/blobs\/)/);
      assert.equal(one.method, 'GET');
      assert.equal(one.key, false);
    }
    await ask('get/library', { verb: 'music-search', args: { prompt: 'calm piano' } });
    ({ left } = await said('left'));
    left = left.filter((one) => one.method === 'POST');
    assert.deepEqual(
      left.map((one) => [one.url, Object.keys(JSON.parse(one.body)), JSON.parse(one.body).text, one.key]),
      [['https://openfilm.dev/v1/library/search', ['text', 'cat', 'limit'], 'calm piano', false]],
    );
    for (const [url, method = 'GET'] of [
      ['https://openfilm.dev/'],
      ['https://openfilm.dev/api/desktop/profile'],
      ['https://openfilm.dev/v1/agent/models'],
      ['https://openfilm.dev/v1/media/models'],
      ['https://openfilm.dev/v1/community/index'],
      ['https://openfilm.dev/v1/community/installs', 'POST'],
      ['https://openfilm.dev/library/community/v2/catalog.json', 'POST'],
      ['https://openfilm.dev/library/../v1/account'],
      ['https://assets.openfilm.dev/posters/a.jpg'],
      ['https://openfilm.ai/x'],
    ])
      assert.match(String((await said({ try: [url, { method }] })).tried), /does not call this address/, url);
    assert.deepEqual((await said('left')).left, [], 'refused before it leaves');
  } finally {
    child.removeAllListeners('exit');
    child.kill('SIGKILL');
    rmSync(box, { recursive: true, force: true });
  }
});

test('of our community the lists are read, and what only counts is never sent from somebody’s own computer', async () => {
  const asked = [];
  const server = createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    req.resume();
    res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  const at = `http://127.0.0.1:${server.address().port}`;
  const { NODE_TEST_CONTEXT: _t, POMINIS_OUT: _o, ...env } = process.env;
  const code = `await import(${JSON.stringify(new URL('../quiet.mjs', import.meta.url).href)});
    await fetch('${at}/v1/community/index');
    for (const what of ['views', 'installs']) await fetch('${at}/v1/community/' + what, { method: 'POST', body: '{}' });`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], {
    env: { ...env, POMINIS_COMMUNITY: at, POMINIS_SERVICE: at, POMINIS_SITE: at },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const ended = await new Promise((go) => child.once('exit', go));
  server.close();
  assert.equal(ended, 0);
  assert.deepEqual(asked, ['GET /v1/community/index']);
});
