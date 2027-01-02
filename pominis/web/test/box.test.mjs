/**
 * The box around what our own assistant does (../box): its commands see this project, the system and the doors of this conversation, and no key; its file tools the project and what was attached. Parts of this
 * are OpenFilm 0.6.1's tests (pi-shell.test.mjs, pi-permissions.test.mjs). Everything that is to stay shut is made up here, in a temporary folder that stands for somebody's home: nothing of the real one is
 * touched. The tests with the system's sandbox cannot run inside another: `pominis/dev/test.sh box` runs all of them outside of ours.
 */
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { box, surroundings } from '../box/box.mjs';
import { checkPaths, openDoor } from '../box/door.mjs';
import { inside } from '../../../packages/openfilm/studio/server/project-paths.mjs';

const desktop = new URL('../../../apps/desktop/src/', import.meta.url);
const {
  resolveToCwd: toolPath,
  resolveReadPathAsync,
  pi,
  runtime,
} = await (async () => {
  const PI = new URL('../node_modules/@earendil-works/pi-coding-agent/dist/index.js', desktop);
  const paths = await import(new URL('./core/tools/path-utils.js', PI));
  return { ...paths, pi: await import(PI), runtime: new URL('../node_modules/@anthropic-ai/sandbox-runtime/dist/index.js', desktop).href };
})();
const cli = fileURLToPath(new URL('../../../packages/openfilm/bin/openfilm.mjs', import.meta.url));
/** Inside of our tests' own sandbox none of the system's stands. */
const skip = process.env.POMINIS_BOXED
  ? 'in a sandbox already: pominis/dev/test.sh box'
  : process.platform !== 'darwin' && !(process.platform === 'linux' && existsSync('/usr/bin/bwrap')) && 'no sandbox on this system';
const SHUT = 'made-up-secret';

async function serve(t, answer) {
  const server = createServer(answer);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}
async function place(t, { env = {}, ask = () => assert.fail('nobody is asked'), studio = async () => null, ...more } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'pominis-box-')));
  const cwd = join(root, 'Project [1]');
  const home = join(root, 'home');
  mkdirSync(cwd);
  mkdirSync(join(home, '.keys'), { recursive: true });
  writeFileSync(join(home, '.keys/one'), SHUT);
  mkdirSync(join(home, '.pominis-studio'));
  writeFileSync(join(home, '.pominis-studio/run.json'), JSON.stringify({ key: SHUT }));
  const source = { PATH: process.env.PATH, LANG: 'en_US.UTF-8', HOME: home, OPENFILM_HOME: join(home, '.pominis-studio'), ...env };
  const made = await box({
    pi,
    sandbox: () => import(runtime),
    runtime,
    paths: { toolPath, resolveReadPathAsync },
    cli,
    studio,
    source,
    ...more,
  });
  let over = false;
  const one = await made.session({ cwd, cancelled: () => over, ask });
  t.after(async () => {
    await made.close();
    rmSync(root, { recursive: true, force: true });
  });
  const run = (command, id = 'call') => one.tool.execute(id, { command, timeout: 20 }, new AbortController().signal);
  return { root, cwd, one, run, stop: () => (over = true) };
}
const said = (result) => result.content[0].text;

test('online, and in the sandbox of the tests, the whole Studio is in a box: none stands in it', async () => {
  for (const source of [{ POMINIS_OUT: 'https://a,https://b,https://c' }, { POMINIS_BOXED: '1' }])
    assert.equal(await box({ source }), null);
});

test('a command is told where the Studio is and who it is, and none of the keys around it', () => {
  const told = surroundings({
    PATH: '/bin',
    OPENFILM_AGENT: 'app:one',
    POMINIS_HOME: '/x',
    POMINIS_DOOR: 'another one',
    OPENFILM_PI: '{}',
    OPENFILM_ACCOUNT_KEY: SHUT,
    OPENFILM_BYOK_KEY_1: SHUT,
    OPENROUTER_API_KEY: SHUT,
    SOMEBODYS_TOKEN: SHUT,
    EMPTY: '',
  });
  assert.deepEqual(told, { PATH: '/bin', OPENFILM_AGENT: 'app:one', POMINIS_HOME: '/x' });
});

test('the sandbox holds child processes, links, keys, temporary files and the network', { skip }, async (t) => {
  const hits = [];
  const allowed = await serve(t, (_, res) => res.end(hits.push('allowed') && 'scoped'));
  const blocked = await serve(t, (_, res) => res.end(hits.push('blocked') && 'unrelated'));
  const { root, cwd, one, run } = await place(t, {
    env: { OPENFILM_BROWSER_DOOR: allowed, OPENFILM_BYOK_KEY_test: SHUT, SOMEBODYS_TOKEN: SHUT },
  });
  const input = join(root, 'asset [1].txt');
  writeFileSync(input, 'clip');
  writeFileSync(join(root, 'asset 1.txt'), SHUT);
  writeFileSync(join(root, 'secret'), SHUT);
  symlinkSync(join(root, 'secret'), join(cwd, 'link'));
  one.newTurn([{ kind: 'file', path: input }]);
  const result = await run(`set -e
cat '../asset [1].txt' > out
echo local > "$TMPDIR/output"
for path in '../asset 1.txt' ../secret link "$HOME/.keys/one" "$OPENFILM_HOME/run.json"; do
  if cat "$path"; then exit 1; fi
done
echo changed > link || true
echo changed > '../asset [1].txt' || true
if env | grep '${SHUT}'; then exit 1; fi
"${process.execPath}" -e 'fetch(process.env.OPENFILM_BROWSER_DOOR).then(r => r.text()).then(console.log); fetch("${blocked}").catch(() => {})'`);
  assert.ok(!result.isError, said(result));
  assert.match(said(result), /scoped/);
  assert.doesNotMatch(said(result), new RegExp(SHUT));
  assert.deepEqual(hits, ['allowed']);
  assert.equal(readFileSync(join(cwd, 'out'), 'utf8'), 'clip');
  assert.equal(readFileSync(input, 'utf8'), 'clip');
  assert.equal(readFileSync(join(root, 'secret'), 'utf8'), SHUT);
  one.newTurn();
  assert.equal((await run("cat '../asset [1].txt'")).isError, true, 'what was attached to an earlier message is shut again');
});

test('the tools of the system and child programs share one temporary folder of their own', { skip }, async (t) => {
  const { run } = await place(t);
  const result = await run(`set -eu
work=$(mktemp -d "$TMPDIR/work.XXXXXXXX")
echo good > "$work/frame"
test "$TMPDIR" = "$TMP" -a "$TMPDIR" = "$XDG_RUNTIME_DIR"
mkdir -p "$XDG_CACHE_HOME"
"${process.execPath}" -e 'console.log(require("node:os").tmpdir())'`);
  assert.ok(!result.isError, said(result));
  const temp = said(result).trim();
  assert.notEqual(temp, realpathSync(tmpdir()));
  assert.equal(statSync(temp).mode & 0o777, 0o700);
});

test('where the system has no sandbox one command is asked about, and it alone runs', async (t) => {
  const asked = [];
  const { cwd, run } = await place(t, {
    runtime: null,
    ask: async (one) => {
      asked.push(one);
      if (asked.length === 3) throw new Error('the page is gone');
      return asked.length === 1;
    },
  });
  await run('echo ok > approved.txt', 'first');
  assert.equal(asked[0].command, 'echo ok > approved.txt');
  assert.equal(asked[0].toolCallId, 'first');
  assert.ok(asked[0].reason);
  await assert.rejects(run('echo bad > second.txt'), /Permission denied/);
  await assert.rejects(run('echo bad > third.txt'), /the page is gone/);
  assert.deepEqual(readdirSync(cwd), ['approved.txt']);
});

test('the file tools read and write the project and read what is attached, links followed', async (t) => {
  const { root, cwd, one, stop } = await place(t);
  writeFileSync(join(root, 'given.txt'), 'x');
  writeFileSync(join(root, 'other.txt'), 'x');
  mkdirSync(join(root, 'folder'));
  symlinkSync(join(root, 'other.txt'), join(cwd, 'link'));
  const may = async (toolName, path) => (await one.check({ toolName, input: { path } })) === undefined;
  one.newTurn([
    { kind: 'file', path: join(root, 'given.txt') },
    { kind: 'folder', path: join(root, 'folder') },
  ]);
  for (const [tool, path] of [
    ['read', 'story.json'],
    ['write', 'new/one.txt'],
    ['read', '../given.txt'],
    ['read', '../folder/deep.txt'],
  ])
    assert.equal(await may(tool, path), true, `${tool} ${path}`);
  for (const [tool, path] of [
    ['write', '../given.txt'],
    ['read', '../other.txt'],
    ['read', 'link'],
    ['write', 'link'],
    ['read', join(root, 'home/.keys/one')],
    ['grep', '.'],
  ])
    assert.equal(await may(tool, path), false, `${tool} ${path}`);
  one.attach([{ kind: 'file', path: join(root, 'other.txt') }]);
  assert.equal(await may('read', '../other.txt'), true, 'what comes with a message while it works');
  one.newTurn();
  assert.equal(await may('read', '../given.txt'), false);
  stop();
  assert.equal(await may('read', 'story.json'), false, 'a turn that was stopped does nothing more');
});

test('the door passes on what belongs to this project and this conversation, with the real key, and nothing else', async (t) => {
  const got = [];
  const origin = await serve(t, async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    got.push([req.method, req.url, req.headers['x-studio-key'], req.headers['x-openfilm-session'], text && JSON.parse(text)]);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(req.url === '/api/health' ? { product: 'openfilm-studio' } : { ok: true }));
  });
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'pominis-door-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [mine, other] = ['mine', 'other'].map((name) => join(root, name));
  for (const one of [mine, other]) mkdirSync(one);
  symlinkSync(other, join(mine, 'way-out'));
  const door = await openDoor({ studio: async () => ({ origin, key: 'machine' }), conversation: 'talk' });
  t.after(() => door.close());
  const run = door.key(mine);
  assert.notEqual(run.key, 'machine');
  const ask = async (method, path, body, key = run.key) => {
    const res = await fetch(run.origin + path, {
      method,
      headers: { 'x-studio-key': key, 'x-openfilm-session': 'somebody' },
      body: body && JSON.stringify(body),
    });
    return [res.status, await res.json()];
  };
  const inMine = encodeURIComponent(mine);
  const inOther = encodeURIComponent(other);

  assert.equal((await ask('GET', '/api/health', undefined, 'none'))[1].product, 'openfilm-studio');
  assert.equal((await ask('GET', `/api/kept?folder=${inMine}&agent=another`))[0], 200);
  assert.equal((await ask('POST', '/api/get', { folder: mine, verb: 'image', yes: true }))[0], 200);
  assert.equal((await ask('POST', '/api/touched', { folder: mine, session: 'talk', paths: ['a'] }))[0], 200);
  assert.deepEqual(got.slice(1), [
    ['GET', `/api/kept?folder=${inMine}&agent=app%3Atalk`, 'machine', 'talk', ''],
    ['POST', '/api/get', 'machine', 'talk', { folder: mine, verb: 'image', yes: false }],
    ['POST', '/api/touched', 'machine', 'talk', { folder: mine, session: 'talk', paths: ['a'] }],
  ]);
  const before = got.length;
  for (const [method, path, body, key] of [
    ['GET', `/api/kept?folder=${inMine}`, undefined, 'machine'], // the Studio's own key opens nothing here
    ['GET', `/api/kept?folder=${inOther}`],
    ['GET', `/api/kept?folder=${encodeURIComponent(join(mine, 'way-out'))}`],
    ['POST', '/api/get', { folder: other, verb: 'image' }],
    ['POST', '/api/get/recover', { folder: other }],
    ['POST', '/api/get/asks/1', { allow: true }], // the person says yes to money
    ['POST', '/api/touched', { folder: mine, session: 'another', paths: [] }],
    ['GET', '/api/projects'],
    ['GET', '/api/projects/other/media?path=a.mp4'],
    ['POST', '/api/projects'],
    ['PUT', '/api/plugins/blender', { on: true }],
    ['GET', '/api/actions?project=other'],
    ['GET', `/api/actions?folder=${inOther}`],
    ['GET', `/api/actions?folder=${inMine}&project=other`],
    ['POST', `/api/actions/film/look?folder=${inOther}`, { input: {} }],
    ['POST', `/api/actions/film/nothing-such?folder=${inMine}`, { input: {} }],
    ['POST', '/api/get%2F..%2Fprojects', {}],
    ['GET', '/api/%E0%A4%A'],
  ]) {
    const [status] = await ask(method, path, body, key);
    assert.ok(status >= 400 && status < 500, `${method} ${path}: ${status}`);
  }
  assert.equal(got.length, before, 'none of it has reached the Studio');
});

test('a path an action is given lies in the project', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'pominis-paths-')));
  try {
    writeFileSync(join(root, 'a.txt'), 'x');
    const schema = {
      type: 'object',
      properties: {
        from: { type: 'array', items: { type: 'string', format: 'project-file' } },
        out: { type: 'string', format: 'project-output' },
        words: { type: 'string' },
      },
    };
    for (const good of [{ from: ['a.txt'], out: 'films/one.mp4' }, { out: join(root, 'b.mp4') }, { words: '../x' }])
      checkPaths(root, good, schema, inside);
    for (const bad of [{ from: ['../x'] }, { out: join(root, '../x.mp4') }, { out: '~/x.mp4' }, { out: '.openfilm/x' }])
      assert.throws(() => checkPaths(root, bad, schema, inside), { status: 403 }, JSON.stringify(bad));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/* ---------- the whole way: OpenFilm's runner as the Studio starts it (the copy that ../../dev/ours.mjs makes), with a model that is none */
const ours = new URL('../../../.dev/ours/apps/desktop/src/', import.meta.url);
/** Answers each request with the next of these calls of a tool, then with a word; `heard`: what it was sent. */
async function model(t, calls) {
  const heard = [];
  const url = await serve(t, async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    const body = JSON.parse(text);
    heard.push(body);
    const call = calls[heard.length - 1];
    const say = (delta, finish_reason = null) =>
      `data: ${JSON.stringify({
        id: 'c',
        object: 'chat.completion.chunk',
        created: 0,
        model: body.model,
        choices: [{ index: 0, delta, finish_reason }],
      })}\n\n`;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(
      (call
        ? say({
            role: 'assistant',
            tool_calls: [
              { index: 0, id: `call-${heard.length}`, type: 'function', function: { name: call[0], arguments: JSON.stringify(call[1]) } },
            ],
          }) + say({}, 'tool_calls')
        : say({ role: 'assistant', content: 'done' }) + say({}, 'stop')) + 'data: [DONE]\n\n',
    );
  });
  const answers = () =>
    heard
      .at(-1)
      .messages.flatMap((one) =>
        one.role === 'tool' ? [typeof one.content === 'string' ? one.content : one.content.map((part) => part.text ?? '').join('')] : [],
      );
  return { url, answers };
}
async function works(t, calls, env, sources) {
  const { AgentSession } = await import(new URL('agents.mjs', ours));
  const { agentOffer } = await import(new URL('openfilm-agent.mjs', ours));
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'pominis-agent-')));
  const cwd = join(root, 'project');
  mkdirSync(cwd);
  writeFileSync(join(cwd, 'inside.txt'), 'of this project');
  writeFileSync(join(root, 'secret.txt'), SHUT);
  const { url, answers } = await model(t, calls);
  const offer = agentOffer({ default: 'test', data: [{ id: 'test' }] }, url);
  const session = new AgentSession({
    agent: 'openfilm',
    cwd,
    env: { OPENFILM_AGENT: 'app:talk', ...env },
    harness: { home: join(root, 'pi'), ...offer, env: { OPENFILM_ACCOUNT_KEY: SHUT } },
  });
  try {
    await session.start();
    await session.prompt([{ type: 'text', text: 'go' }], {
      turnId: 'one',
      sources: sources?.map((name) => ({ kind: 'file', path: join(root, name) })),
    });
    return answers();
  } finally {
    session.close();
    await session.ended();
    rmSync(root, { recursive: true, force: true });
  }
}
const LOOK = ['bash', { command: 'cat inside.txt; cat ../secret.txt; env | cut -d= -f1 | tr "\\n" " "; env | grep -c made-up-secret' }];
const nobody = skip || (!existsSync(ours) && 'node pominis/dev/ours.mjs first');

test(
  "the Studio's own assistant: its command and its file tool are held, and what is attached is open",
  { skip: nobody, timeout: 60_000 },
  async (t) => {
    const [command, file] = await works(t, [LOOK, ['read', { path: '../secret.txt' }]], {});
    assert.match(command, /of this project/);
    assert.match(command, /POMINIS_DOOR/);
    assert.doesNotMatch(command, new RegExp(`${SHUT}|OPENFILM_PI|ACCOUNT_KEY`));
    assert.match(command, /secret\.txt: Operation not permitted|secret\.txt: No such file|secret\.txt: Permission denied/);
    assert.match(file, /can only edit the project/);
    const [given] = await works(t, [['read', { path: '../secret.txt' }]], {}, ['secret.txt']);
    assert.match(given, new RegExp(SHUT));
  },
);
test(
  'the same online: no box in the box, and what the assistant was started with is still not told to its commands',
  { skip: nobody, timeout: 60_000 },
  async (t) => {
    const [command] = await works(t, [LOOK], { POMINIS_OUT: 'https://a.example,https://b.example,https://c.example' });
    assert.match(command, /of this project/);
    assert.match(command, new RegExp(SHUT), 'the machine around it is its own there');
    assert.doesNotMatch(command, /OPENFILM_PI|ACCOUNT_KEY|POMINIS_DOOR/);
  },
);
test(
  'an action of the Studio is done by the Studio, through the door, and one it refuses is not tried in the box',
  { skip: nobody, timeout: 60_000 },
  async (t) => {
    const got = [];
    const origin = await serve(t, (req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/health') return res.end(JSON.stringify({ product: 'openfilm-studio', version: 'test' }));
      got.push([req.method, new URL(req.url, 'http://studio').pathname, req.headers['x-studio-key'], req.headers['x-openfilm-session']]);
      return res.writeHead(403).end(JSON.stringify({ error: 'refused' }));
    });
    const command = fileURLToPath(new URL('../../../packages/openfilm/bin/openfilm.mjs', ours));
    const { cwd, run } = await place(t, {
      cli: command,
      studio: async () => ({ origin, key: 'machine' }),
      env: { OPENFILM_AGENT: 'app:talk', OPENFILM_HOST_NOTES: '1' },
    });
    writeFileSync(join(cwd, 'film.html'), '<html><body><section></section></body></html>');
    const result = await run(`"${process.execPath}" "${command}" film look --check`);
    assert.equal(result.isError, true);
    assert.match(said(result), /refused/);
    assert.deepEqual(got, [['POST', '/api/actions/film/look', 'machine', 'talk']]);
  },
);
