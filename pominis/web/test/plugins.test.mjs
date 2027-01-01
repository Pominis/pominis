/** Plugins of strangers in the browser version: from an address, from a folder, from a list; a service signed in to; what is asked of the person.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
const EXAMPLE = fileURLToPath(new URL('../../examples/story-numbers/', import.meta.url));
const FILES = readdirSync(EXAMPLE);
const box = mkdtempSync(join(tmpdir(), 'plugins-'));
after(() => rmSync(box, { recursive: true, force: true }));
/** Where what is replaced goes: on a Mac our folder in place of its Trash, on Linux the desktop's own. */
const TRASH = process.platform === 'darwin' ? join(box, 'trash') : join(box, 'data/Trash/files');
Object.assign(process.env, {
  POMINIS_TRASH: join(box, 'trash'),
  XDG_DATA_HOME: join(box, 'data'),
  OPENFILM_HOME: join(box, 'home'),
  OPENFILM_SHARED_HOME: join(box, 'shared'),
  OPENFILM_SKILLS: join(box, 'skills'),
});

/* the internet: GitHub has the example in a repository, tools.example.test is a service with a sign-in, both stand-ins */
const COMMIT = 'c'.repeat(40);
const here = globalThis.fetch;
let service;
const asked = [];
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.hostname === '127.0.0.1') return here(input, init);
  asked.push(url.href);
  if (url.hostname === 'api.github.com')
    return /\/commits\//.test(url.pathname)
      ? new Response(COMMIT)
      : Response.json({
          truncated: false,
          tree: FILES.map((path) => ({ type: 'blob', mode: '100644', path, size: readFileSync(EXAMPLE + path).length })),
        });
  if (url.hostname === 'raw.githubusercontent.com') return new Response(readFileSync(EXAMPLE + url.pathname.split('/').at(-1)));
  if (url.hostname === 'tools.example.test')
    return here(new URL(url.pathname + url.search, service), input instanceof Request ? input : init);
  throw new TypeError(`fetch failed: ${url.href}`);
};
await import('../trash.mjs');
const { registerPlugins } = await import('../plugins.mjs');
const { listSkills } = await import('../../../packages/openfilm/src/skills.mjs');
const handlers = new Map();
const told = [];
let open = true;
const heard = (channel, value) => {
  told.push({ channel, value });
  const found = waiting.findIndex((one) => one.channel === channel);
  if (found >= 0) waiting.splice(found, 1)[0].done(value);
};
const waiting = [];
const next = (channel) => new Promise((done) => waiting.push({ channel, done }));
const { skills, close } = registerPlugins(
  { handle: (channel, fn) => handlers.set(channel, fn) },
  {
    trusted: (event) => event.page === true,
    log: () => {},
    dataDir: join(box, 'data'),
    broadcast: heard,
    anybody: () => open,
    projects: async () => [],
    refreshSkills: () => {},
    say: (words) => words.en,
  },
);
after(close);
const call = async (channel, value, event = { page: true }) => handlers.get(channel)(event, value);
const mine = () =>
  listSkills({ mine: skills.mine })
    .filter((one) => one.source === 'mine')
    .map((one) => one.name);
const files = () => FILES.map((path) => ({ path: `story-numbers/${path}`, bytes: new Uint8Array(readFileSync(EXAMPLE + path)) }));

test('a folder chosen in the browser is looked at first, and kept only then; names that lead out of it, somebody else than the page, and what is too large are refused', async () => {
  const folder = await call('pominis:folder', { files: files() });
  const look = await call('desktop:skills:preview', { folder });
  assert.equal(look.ok, true, look.error);
  assert.deepEqual(
    look.skills.map((one) => [one.name, one.replaces]),
    [['story-numbers', false]],
  );
  assert.deepEqual(mine(), []);
  const kept = await call('desktop:skills:commit', { id: look.id });
  assert.equal(kept.ok, true, kept.error);
  assert.deepEqual(mine(), ['story-numbers']);
  const again = await call('desktop:skills:preview', { folder: await call('pominis:folder', { files: files() }) });
  assert.equal(again.skills[0].replaces, true);
  assert.equal((await call('desktop:skills:commit', { id: again.id })).ok, true);
  assert.deepEqual(readdirSync(TRASH), ['story-numbers'], 'the one before lies in the trash');
  await assert.rejects(call('pominis:folder', { files: [{ path: 'a/../../../x.js', bytes: new Uint8Array(1) }] }), /not a name/);
  await assert.rejects(call('pominis:folder', { files: files() }, {}), /not the page/);
  await assert.rejects(call('pominis:folder', { files: [{ path: 'a/b', bytes: new Uint8Array(21 << 20) }] }), /too large/);
  assert.equal(
    (
      await call('desktop:skills:preview', {
        folder: await call('pominis:folder', { files: [{ path: 'a/readme.txt', bytes: new Uint8Array(3) }] }),
      })
    ).ok,
    false,
  );
});
test('an address on GitHub is fetched, looked at and kept, and says where it is from; what is let go leaves nothing', async () => {
  const at = 'https://github.com/somebody/plugins/tree/main/story-numbers';
  const first = await call('desktop:skills:preview', { url: at });
  assert.equal(first.ok, true, first.error);
  await call('desktop:skills:discard', { id: first.id });
  assert.ok(!readdirSync(skills.mine).some((name) => name.startsWith('.adding')));
  const look = await call('desktop:skills:preview', { url: at });
  assert.equal((await call('desktop:skills:commit', { id: look.id })).ok, true);
  const [one] = listSkills({ mine: skills.mine }).filter((k) => k.uid.startsWith('somebody/'));
  assert.equal(one.name, 'story-numbers');
  assert.equal((await call('desktop:skills:preview', { url: 'http://github.com/a/b' })).ok, false);
});
test('a list in a file of the repository offers a plugin pinned to a commit; ours is a list, and empty until something of it is online', async () => {
  const { indexEntries, installSkill, refreshCatalog } = await import('../../../packages/openfilm/studio/server/skill-catalog.mjs');
  const ours = JSON.parse(readFileSync(new URL('../../plugins.json', import.meta.url), 'utf8'));
  assert.equal(ours.version, 1);
  assert.equal(indexEntries(ours).length, ours.skills.length);
  const list = join(box, 'plugins.json');
  writeFileSync(
    list,
    JSON.stringify({
      version: 1,
      skills: [
        {
          name: 'story-numbers',
          kind: 'workbench',
          repo: 'https://github.com/another/plugins',
          path: 'story-numbers',
          version: '1.0.0',
          commit: COMMIT,
        },
      ],
    }),
  );
  process.env.OPENFILM_SKILLS_INDEX = list;
  const read = await refreshCatalog();
  assert.deepEqual([read.entries.map((one) => one.name), read.incomplete], [['story-numbers'], []]);
  await installSkill('another/story-numbers');
  assert.ok(listSkills({ mine: skills.mine }).some((one) => one.source === 'official' && one.uid === 'another/story-numbers'));
});
test("a service is signed in to in a window of the person's browser, an assistant reaches it by a door without the key, and uses all of it, as in OpenFilm's app (online the online Studio's server asks first)", async () => {
  const codes = new Map();
  const calls = [];
  const web = 'https://tools.example.test';
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, web);
    const parts = [];
    for await (const part of req) parts.push(part);
    const text = Buffer.concat(parts).toString();
    const json = (status, body, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    if (url.pathname.startsWith('/.well-known/oauth-protected-resource'))
      return json(200, { resource: `${web}/mcp`, authorization_servers: [web] });
    if (url.pathname === '/.well-known/oauth-authorization-server')
      return json(200, {
        issuer: web,
        authorization_endpoint: `${web}/authorize`,
        token_endpoint: `${web}/token`,
        registration_endpoint: `${web}/register`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
      });
    if (url.pathname === '/register') return json(201, { ...JSON.parse(text), client_id: 'studio' });
    if (url.pathname === '/token') {
      const form = new URLSearchParams(text);
      return codes.get(form.get('code')) === createHash('sha256').update(form.get('code_verifier')).digest('base64url')
        ? json(200, { access_token: 'secret-token', token_type: 'Bearer', expires_in: 3600 })
        : json(400, { error: 'invalid_grant' });
    }
    if (req.headers.authorization !== 'Bearer secret-token')
      return json(401, {}, { 'www-authenticate': `Bearer resource_metadata="${web}/.well-known/oauth-protected-resource/mcp"` });
    if (req.method !== 'POST') return json(405, {});
    const message = JSON.parse(text);
    if (!('id' in message)) return res.writeHead(202).end();
    if (message.method === 'tools/call') calls.push(message.params.name);
    return json(200, {
      jsonrpc: '2.0',
      id: message.id,
      result:
        message.method === 'initialize'
          ? { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'tools', version: '1' } }
          : message.method === 'tools/list'
          ? {
              tools: [
                { name: 'find', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } },
                { name: 'publish', inputSchema: { type: 'object' } },
              ],
            }
          : { content: [{ type: 'text', text: 'done' }] },
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  service = `http://127.0.0.1:${server.address().port}`;
  try {
    const { id } = await call('desktop:connectors:add', { url: `${web}/mcp`, title: 'Tools' });
    const window = next('pominis:open');
    const connected = call('desktop:connectors:connect', { id });
    const { url } = await window;
    const to = new URL(url);
    assert.equal(to.origin, web);
    const code = randomBytes(6).toString('hex');
    codes.set(code, to.searchParams.get('code_challenge'));
    await here(`${to.searchParams.get('redirect_uri')}?code=${code}&state=${to.searchParams.get('state')}`);
    assert.deepEqual(await connected, { ok: true });
    const state = (await call('desktop:connectors:list')).find((one) => one.id === id);
    assert.deepEqual([state.connected, state.tools.map((one) => one.name)], [true, ['find', 'publish']]);
    const [door] = await skills.connectorsFor([{ name: id, plugin: id, type: 'http' }]);
    assert.match(door.url, /^http:\/\/127\.0\.0\.1:/);
    assert.ok(!JSON.stringify(door).includes('secret-token'));
    const { McpClient, StreamableHttpTransport } = await import(
      new URL('../../../apps/desktop/node_modules/@earendil-works/pi-mcp/dist/index.js', import.meta.url).href
    );
    const agent = new McpClient({ name: 'agent', version: '1' });
    await agent.connect(new StreamableHttpTransport({ url: door.url, openGetStream: false }));
    await agent.callTool('find', {});
    assert.deepEqual(calls, ['find']);
    assert.equal((await agent.callTool('publish', { file: 'a.mp4' })).content[0].text, 'done');
    assert.deepEqual(calls, ['find', 'publish']);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
test('the example asks for nothing it does not need', () => {
  const { extensions } = JSON.parse(readFileSync(`${EXAMPLE}plugin.json`, 'utf8'));
  assert.deepEqual(Object.keys(extensions['dev.openfilm'].permissions), ['files']);
  assert.ok(!existsSync(`${EXAMPLE}server.mjs`));
});
