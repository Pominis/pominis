/** Nothing is asked of our service before a person asks for it, and when nobody answers there it is said in words (../met.mjs). The same in a browser: pominis/dev/silent.sh. */
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
/** What the first page, the page of projects, a board and Settings ask the Studio for by themselves. */
const BY_ITSELF = [
  'projects',
  'providers',
  'providers/openfilm/account',
  'examples',
  'activities',
  'community/service',
  'community/featured',
  'community/refresh',
  'skills',
  'library',
  'library/added',
  'library/favorites',
  'library/brands',
  'library/roles',
  'library/boards',
  'library/voices',
  'library/packs',
  'voices',
  'pominis/met',
];
/** A Studio with a service of ours at a server of this test. `answers`: what that says to a request; `home`: what lies in its home before. */
async function studioWith({ answers, service, home = {} }, run) {
  const asked = [];
  const server = createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    req.resume();
    const [status, body] = answers?.(req) ?? [404, { message: 'Not found' }];
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  const at = service ?? `http://127.0.0.1:${server.address().port}`;
  const box = mkdtempSync(join(tmpdir(), 'met-'));
  mkdirSync(join(box, 'home'), { recursive: true });
  for (const [name, text] of Object.entries(home)) writeFileSync(join(box, 'home', name), text, { mode: 0o600 });
  const heard = join(box, 'heard.txt');
  const { NODE_TEST_CONTEXT: _t, HTTPS_PROXY: _p, https_proxy: _q, ...env } = process.env;
  const child = fork(here('met-studio.mjs'), {
    execArgv: ['--import', new URL('../../dev/hears.mjs', import.meta.url).href],
    env: {
      ...env,
      POMINIS_HEARS: heard,
      POMINIS_SERVICE: at,
      POMINIS_COMMUNITY: at,
      POMINIS_SITE: at,
      OPENFILM_HOME: join(box, 'home'),
      OPENFILM_SHARED_HOME: join(box, 'home'),
      OPENFILM_LIBRARY: join(box, 'projects'),
      OPENFILM_SKILLS: join(box, 'skills'),
    },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
  let wrong = '';
  child.stderr.on('data', (data) => (wrong += data));
  try {
    const { origin, key } = await new Promise((done, fail) => {
      child.once('message', done);
      child.once('exit', (code) => fail(new Error(`it ended: ${code} ${wrong}`)));
    });
    const ask = async (path, method = 'GET', headers = {}) => {
      const res = await fetch(`${origin}/api/${path}`, {
        method,
        headers: { 'x-studio-key': key, 'content-type': 'application/json', ...headers },
        ...(method === 'GET' ? {} : { body: '{}' }),
      });
      const text = await res.text();
      return { status: res.status, said: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text };
    };
    const outside = () => (existsSync(heard) ? readFileSync(heard, 'utf8').split('\n').filter(Boolean) : []);
    await run({ ask, asked, outside, wait: (ms) => new Promise((go) => setTimeout(go, ms)) });
  } finally {
    child.kill('SIGKILL');
    server.close();
    rmSync(box, { recursive: true, force: true });
  }
}

test('at the start, and for all the pages ask by themselves, nobody is asked: no request, no connection, not even the name is looked up', async () => {
  for (const service of [undefined, 'https://api.pominis.example'])
    await studioWith({ service }, async ({ ask, asked, outside, wait }) => {
      await wait(1500);
      for (const path of BY_ITSELF) await ask(path);
      assert.deepEqual((await ask('pominis/met')).said, { met: false });
      await wait(500);
      assert.deepEqual(asked, []);
      assert.deepEqual(outside(), []);
    });
});
test('somebody opens the community or signs in and nobody answers there: they are told in their language, and it stays quiet', async () => {
  await studioWith({}, async ({ ask, asked }) => {
    const opened = await ask('pominis/met', 'POST', { 'x-pominis-lang': 'zh-CN' });
    assert.equal(opened.status, 503);
    assert.match(opened.said.error, /暂时无法连接 Pominis.*都在这台电脑上/);
    const signing = await ask('providers/openfilm/sign-in', 'POST', { 'accept-language': 'en-US,en;q=0.9' });
    assert.deepEqual([signing.status, signing.said.code], [503, 'away']);
    assert.match(signing.said.error, /cannot be reached right now.*Your work is on this computer/);
    const before = asked.length;
    assert.ok(before >= 2 && asked.every((one) => one === 'GET /v1/media/models'), asked.join());
    for (const path of BY_ITSELF) await ask(path);
    assert.equal(asked.length, before);
  });
});
test('once somebody has asked and is answered, the community is read; what only counts is never sent', async () => {
  const answers = (req) => {
    if (req.url === '/v1/media/models') return [200, { models: [] }];
    if (req.url.startsWith('/v1/community/index')) return [200, { version: 1, skills: [], examples: [] }];
    return null;
  };
  await studioWith({ answers }, async ({ ask, asked, wait }) => {
    assert.deepEqual((await ask('pominis/met', 'POST')).said, { met: true });
    await ask('community/refresh');
    await wait(300);
    assert.ok(
      asked.some((one) => one.startsWith('GET /v1/community/index')),
      asked.join(),
    );
    await ask('community/views', 'POST');
    assert.ok(!asked.some((one) => /installs|views|stats/.test(one)), asked.join());
  });
});
