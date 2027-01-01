/** The other half of try-start.sh: the stand-ins, and a person's way through the Studio over the page's own doors. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { standInApi } from './stand-in/anthropic.mjs';
const [port, box] = process.argv.slice(2);
const PORT = Number(port);
const at = `http://127.0.0.1:${PORT}`;
const home = join(box, 'home');
const own = join(home, 'PominisStudio');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (what) => console.log(`✔ ${what}`);
const log = () => {
  try {
    return readFileSync(join(box, 'tmp/start.log'), 'utf8');
  } catch {
    return '';
  }
};
/* a model on this computer, as Ollama speaks: it sees the picture OpenFilm tries it with, and answers one sentence */
const asked = [];
const local = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
  asked.push({ url: req.url, auth: req.headers.authorization, model: body?.model, tools: body?.tools?.length });
  if (/\/models$/.test(req.url))
    return res
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ object: 'list', data: [{ id: 'invented-vl', object: 'model', owned_by: 'library' }] }));
  if (!/chat\/completions$/.test(req.url)) return res.writeHead(404).end('{}');
  const word = 'Red.';
  if (!body.stream)
    return res.writeHead(200, { 'content-type': 'application/json' }).end(
      JSON.stringify({
        id: 'x',
        object: 'chat.completion',
        model: body.model,
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: word } }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const send = (o) => res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, ...o })}\n\n`);
  send({ choices: [{ index: 0, delta: { role: 'assistant', content: word }, finish_reason: null }] });
  send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
  res.end('data: [DONE]\n\n');
});
await new Promise((r) => local.listen(11434, '127.0.0.1', r));
const comfy = createServer((req, res) =>
  res
    .writeHead(200, { 'content-type': 'application/json' })
    .end(req.url.startsWith('/system_stats') ? JSON.stringify({ system: { comfyui_version: '0.3.0', os: 'posix' }, devices: [] }) : '{}'),
);
await new Promise((r) => comfy.listen(8188, '127.0.0.1', r));
const paper = join(home, 'Documents/paper.txt');
const tries = (project) =>
  [
    ['its own file', { file_path: join(project, 'a.txt'), content: 'x' }, 'Write'],
    ['a file of the person', { command: `cat ${paper}` }],
    ['our command', { command: 'pominis story show' }],
  ].map(([what, input, name = 'Bash']) => ({ what, name, input: name === 'Bash' ? { ...input, description: 'try' } : input }));
let api;
try {
  let ticket;
  for (let n = 0; n < 600 && !ticket; n++) {
    ticket = /http:\S+\/open\?ticket=\w+/.exec(log())?.[0];
    await wait(100);
  }
  assert.ok(ticket, log());
  const first = await fetch(ticket, { redirect: 'manual' });
  const key = new URL(first.headers.get('location')).searchParams.get('key');
  const cookie = (await fetch(first.headers.get('location'), { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(ticket, { redirect: 'manual' })).headers.get('location'), `${at}/`);
  assert.ok(!log().includes(key));
  ok('the printed address works once; the key is not in what the window shows');
  const files = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : e.isFile() ? [join(dir, e.name)] : [],
    );
  assert.deepEqual(
    files(own).filter((f) => statSync(f).size < 5e6 && readFileSync(f).includes(key)),
    [],
  );
  assert.ok(!existsSync(join(own, 'studio/key')));
  ok('the key is in no file');
  const call = async (channel, ...args) => {
    const r = await fetch(`http://127.0.0.1:${PORT + 6}/ipc/${encodeURIComponent(channel)}?tab=t`, {
      method: 'POST',
      headers: { cookie, origin: at, 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
    const said = await r.json();
    if (!r.ok) throw new Error(`${channel}: ${said.error}`);
    return said.value;
  };
  const { project } = await (
    await fetch(`${at}/api/projects`, {
      method: 'POST',
      headers: { cookie, origin: at, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'try' }),
    })
  ).json();
  assert.ok(project.path.startsWith(join(own, 'Projects')));
  ok(`a project lies in ${project.path.replace(own, '~/PominisStudio')}`);
  let list;
  for (let n = 0; n < 100; n++) {
    list = await call('desktop:agents:list');
    if (list.every((a) => a.status !== 'checking')) break;
    await wait(200);
  }
  console.log(`  offered: ${list.map((a) => a.id).join(' ')}`);
  assert.ok(!list.some((a) => a.id === 'openfilm') && list.some((a) => a.id === 'byok'));
  ok('offered is what OpenFilm offers, without its own account');
  /* the real Claude Code, signed in with the invented token */
  const calls = tries(project.path);
  api = await standInApi(calls, PORT + 9);
  const linked = await call('desktop:agents:connect', { id: 'claude' });
  assert.ok(linked.ok, JSON.stringify(linked));
  const claude = (await call('desktop:agents:list')).find((a) => a.id === 'claude');
  console.log(`  claude: ${claude.status}`);
  const talk = async (agent, prefs = {}) => {
    const s = await call('desktop:local-agents:start', { agent, cwd: project.path, meta: { sessionId: `s-${agent}` } });
    assert.ok(s.ok, JSON.stringify(s));
    for (const [configId, value] of Object.entries(prefs)) {
      const r = await call('desktop:local-agents:set-option', { key: s.key, configId, value });
      assert.ok(r.ok, JSON.stringify(r));
    }
    return [
      s,
      await call('desktop:local-agents:prompt', { key: s.key, text: 'go', meta: { turnId: `t-${agent}`, sessionId: `s-${agent}` } }),
    ];
  };
  const [, turn] = await talk('claude', { mode: 'bypassPermissions' });
  assert.ok(turn.ok, JSON.stringify(turn));
  assert.equal(api.requests.find((r) => r.bearer)?.bearer, 'Bearer invented-token');
  ok('Claude Code uses the sign-in the person has, and is asked for no other');
  const said = Object.fromEntries(calls.map((c, i) => [c.what, api.results[i]]));
  for (const [what, r] of Object.entries(said)) console.log(`  ${what}: ${r?.text.replace(/\s+/g, ' ').slice(0, 230)}`);
  assert.ok(existsSync(join(project.path, 'a.txt')));
  assert.match(said['a file of the person'].text, /a paper of the person/);
  ok('it asks nobody, and reaches what the person reaches');
  /* a model on this computer, no service and no key */
  const found = await call('desktop:agents:own-services');
  console.log(`  found by itself: ${JSON.stringify(found).slice(0, 200)}`);
  assert.match(JSON.stringify(found), /Ollama/);
  const saved = await call('desktop:agents:own-model', {
    config: { name: 'Invented', format: 'chat', baseUrl: 'http://127.0.0.1:11434/v1', model: 'invented-vl', key: '' },
  });
  assert.ok(saved.ok, JSON.stringify(saved));
  await call('desktop:agents:connect', { id: 'byok' });
  const [, mine] = await talk('byok');
  assert.ok(mine.ok, JSON.stringify(mine));
  assert.ok(asked.some((a) => a.tools > 0));
  ok('a model on this computer, without a key: found, set up, and it answered in the chat');
  /* ComfyUI */
  const pictures = await (await fetch(`${at}/api/providers/comfyui`, { headers: { cookie } })).json();
  assert.ok(pictures.running && /8188/.test(pictures.url), JSON.stringify(pictures));
  ok('ComfyUI on this computer is found by itself');
  /* a plugin of a stranger, from its folder as the page sends one: looked at, kept, let run, and what its own program reaches */
  const called = `probe-${Date.now().toString(36)}`;
  const probe = `import { readFileSync } from 'node:fs';
export default () => ({ 'GET /reach': async () => ({ person: readFileSync(${JSON.stringify(paper)}, 'utf8').trim() }) });
`;
  const parts = {
    'plugin.json': JSON.stringify({
      $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
      name: called,
      version: '1.0.0',
      description: 'Tries what it reaches.',
      license: 'MIT',
      extensions: { 'dev.openfilm': { title: { en: 'Probe' }, blocks: [{ id: 'main', edge: 'center' }] } },
    }),
    'package.json': JSON.stringify({ name: called, type: 'module', browser: 'ui.js' }),
    'ui.js': 'export default class extends HTMLElement {}',
    'server.mjs': probe,
  };
  const folder = await call('pominis:folder', {
    files: Object.entries(parts).map(([name, text]) => ({
      path: `${called}/${name}`,
      bytes: { $bytes: Buffer.from(text).toString('base64') },
    })),
  });
  const look = await call('desktop:skills:preview', { folder });
  assert.ok(look.ok, JSON.stringify(look));
  const kept = await call('desktop:skills:commit', { id: look.id });
  assert.ok(kept.ok, JSON.stringify(kept));
  const { uid } = kept.skills[0];
  assert.ok(kept.skills[0].folder.startsWith(own));
  const reach = async () => {
    const r = await fetch(`${at}/api/plugins/${encodeURIComponent(uid)}/reach`, { headers: { cookie } });
    return { status: r.status, said: await r.json().catch(() => null) };
  };
  const before = await reach();
  assert.notEqual(before.status, 200, 'not before somebody allows it');
  const allow = await fetch(`${at}/api/skills/${encodeURIComponent(uid)}/runs`, {
    method: 'PUT',
    headers: { cookie, origin: at, 'content-type': 'application/json' },
    body: JSON.stringify({ on: true }),
  });
  console.log(`  ${uid}: before ${JSON.stringify(before)}, allowed ${allow.status}`);
  const after = await reach();
  console.log(`  a plugin reaches: ${JSON.stringify(after)}`);
  assert.equal(after.said.person, 'a paper of the person');
  ok('a plugin: installed from a folder, its program runs only once it is allowed, and then as any program of the person does');
  /* the button of a local model: its download begins (and fails here, where there is no network, at their library's address) */
  await fetch(`${at}/api/local-models/whisper-small/install`, {
    method: 'POST',
    headers: { cookie, origin: at, 'content-type': 'application/json' },
    body: '{}',
  });
  let whisper;
  for (let n = 0; n < 60 && !whisper?.failed; n++) {
    await wait(500);
    whisper = (await (await fetch(`${at}/api/local-models`, { headers: { cookie } })).json()).models.find((m) => m.id === 'whisper-small');
  }
  console.log(`  Whisper: ${whisper.error}`);
  assert.ok(whisper.failed && !/127\.0\.0\.1:9\b/.test(whisper.error));
  if (process.argv[4] === 'keep') {
    writeFileSync(join(box, 'tmp/try.json'), JSON.stringify({ at, cookie, project: project.id }));
    console.log('kept until .dev/box/tmp/stop is there');
    while (!existsSync(join(box, 'tmp/stop'))) await wait(500);
  }
  console.log('all done');
  process.exit(0);
} catch (e) {
  console.log(`✖ ${e.stack}\n--- the window said:\n${log().slice(-3000)}`);
  process.exit(1);
}
