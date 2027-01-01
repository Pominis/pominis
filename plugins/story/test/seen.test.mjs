/** Looked at is what came before an assistant's eyes, not what a command has laid out.   pominis/dev/sandbox.sh run node --test plugins/story/test/seen.test.mjs */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { openLog } from '../../../apps/desktop/src/chat-store.mjs';

process.env.OPENFILM_AGENT = 'app:one'; // as a command in the chat has it
const { layOut, readMode, setMode, unlook } = await import('../mode.mjs');
const { withPictures } = await import('../../../pominis/web/given.mjs');
const { GIVEN, givenIn, laidOut } = await import('../seen.mjs');
const { past } = await import('../plan.mjs');

const S1 = '.openfilm/faces/s1-seen.jpg';
const S2 = '.openfilm/faces/s2-seen.jpg';
const S3 = '.openfilm/faces/s3-seen.jpg';
const project = async () => {
  const root = await mkdtemp(join(tmpdir(), 'seen-'));
  await mkdir(join(root, '.openfilm/faces'), { recursive: true });
  for (const one of [S1, S2]) await writeFile(join(root, one), Buffer.alloc(40_000, one));
  await setMode(root, 'auto');
  return root;
};
/** How many lines stand in the logs of a project. */
const lines = async (root) => {
  const folder = join(root, '.openfilm/logs');
  const texts = await Promise.all(
    (await readdir(folder).catch(() => [])).filter((name) => name.endsWith('.jsonl')).map((name) => readFile(join(folder, name), 'utf8')),
  );
  return texts.join('').split('\n').length - 1;
};
/** What an assistant does, in OpenFilm's own log of the turn. It is over when every line of it stands in the file: on a slow computer that takes longer than any pause one would write here. */
const does = async (root, ...updates) => {
  const all = (await lines(root)) + updates.length;
  const log = openLog(root, `t${Math.random().toString(36).slice(2)}`);
  for (const update of updates) log.write('update', { update });
  log.end();
  for (const until = Date.now() + 20_000; (await lines(root)) < all; ) {
    assert.ok(Date.now() < until, 'the log was not written');
    await new Promise((done) => setTimeout(done, 5));
  }
};
const scenes = async (root) => Object.keys((await readMode(root)).looked.scenes ?? {});
const lay = (root, id, files, more = {}) => layOut(root, { what: 'scenes', id, mark: `m-${id}`, files, ...more });
/** As Claude Code's adapter, Codex' and OpenFilm's own assistant say that a file was opened. */
const OPENS = {
  'Claude Code': (path, id = 'toolu_1', status = 'completed') => [
    { sessionUpdate: 'tool_call', toolCallId: id, kind: 'read', title: 'Read File', rawInput: {}, locations: [] },
    { sessionUpdate: 'tool_call_update', toolCallId: id, title: `Read ${path}`, rawInput: { file_path: path }, locations: [{ path }] },
    { sessionUpdate: 'tool_call_update', toolCallId: id, status, content: [] },
  ],
  Codex: (path) => [
    { sessionUpdate: 'tool_call', toolCallId: 'c1', kind: 'read', title: `View Image ${path}`, status: 'completed', locations: [{ path }] },
  ],
  "OpenFilm's own": (path) => [
    { sessionUpdate: 'tool_call', toolCallId: 'p1', status: 'in_progress', kind: 'read', title: `Read ${path}`, rawInput: { path } },
    { sessionUpdate: 'tool_call_update', toolCallId: 'p1', status: 'completed', content: [] },
  ],
};

test('a sheet that is opened counts, whichever assistant opens it; the command alone, a list of files and a failure do not', async () => {
  for (const [who, opens] of Object.entries(OPENS)) {
    const root = await project();
    await lay(root, 's1', [S1], { first: true });
    assert.deepEqual(await scenes(root), [], `${who}: laid out is not looked at`);
    await does(root, ...opens(join(root, S1)));
    assert.deepEqual(await scenes(root), ['s1'], who);
    assert.ok((await readMode(root)).looked.sample, 'it was the look at the first scene');
  }
  const root = await project();
  await lay(root, 's1', [S1]);
  await does(
    root,
    {
      sessionUpdate: 'tool_call',
      toolCallId: 'b',
      kind: 'execute',
      title: 'pominis story sheet s1',
      rawInput: { command: 'pominis story sheet s1' },
    },
    {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'b',
      status: 'completed',
      content: [{ type: 'content', content: { type: 'text', text: `Read ${S1} now` } }],
    },
    {
      sessionUpdate: 'tool_call',
      toolCallId: 'l',
      kind: 'execute',
      status: 'completed',
      title: `ls -l ${S1}`,
      rawInput: { command: `ls -l ${S1}` },
    },
    ...OPENS['Claude Code'](join(root, S1), 'toolu_2', 'failed'),
    ...OPENS['Claude Code'](join(root, S2), 'toolu_3'),
  );
  assert.deepEqual(await scenes(root), []);
});
test('of a scene on two sheets both are opened, and what was opened before it was laid out counts for nothing', async () => {
  const root = await project();
  await does(root, ...OPENS.Codex(join(root, S1)), ...OPENS['Claude Code'](join(root, S2)));
  await new Promise((done) => setTimeout(done, 20));
  await lay(root, 's1', [S1, S2]);
  assert.deepEqual(await scenes(root), []);
  await does(root, ...OPENS.Codex(join(root, S1)));
  assert.deepEqual(await scenes(root), []);
  await does(root, ...OPENS['Claude Code'](join(root, S2)));
  assert.deepEqual(await scenes(root), ['s1']);
});
test('what nobody opens is asked for once more and then no more, and it still counts as not seen', async () => {
  const root = await project();
  const at = async () => ({ ...(await readMode(root)), story: { scenes: ['s1'] } });
  await lay(root, 's1', [S1], { first: true });
  assert.equal(past(await at(), 'sample'), false);
  await lay(root, 's1', [S1], { first: true });
  assert.equal(past(await at(), 'sample'), true);
  assert.deepEqual(await scenes(root), []);
  await unlook(root);
  assert.deepEqual((await readMode(root)).laid, {}, 'another story begins anew');
});
test("OpenFilm's own assistant gets the pictures with the answer, only those a command of ours has laid out, and then they count", async () => {
  const root = await project();
  const give = withPictures(root);
  assert.equal(process.env[GIVEN], '1');
  const text = `${laidOut([S1])}: the pictures of s1 "…"`;
  assert.deepEqual(givenIn(text), [S1]);
  const answer = (value, toolName = 'bash') => give({ toolName, content: [{ type: 'text', text: value }] });
  assert.equal(await answer(`-rw-r--r-- ${S1}`), undefined);
  assert.equal(await answer(text, 'read'), undefined, 'not what stands in a file it reads');
  assert.equal(await answer('Before you, with this answer (../../secret.jpg): x'), undefined, 'nothing from elsewhere');
  const { content } = await answer(text);
  assert.deepEqual(
    content.map((one) => one.type),
    ['text', 'image'],
  );
  assert.equal(Buffer.from(content[1].data, 'base64').length, 40_000);
  const half = (await answer(`${laidOut([S1, S3])}: …`)).content;
  assert.match(half.at(-1).text, /s3-seen\.jpg could not be put here/);
  await lay(root, 's3', [S3]);
  await lay(root, 's1', [S1]);
  await lay(root, 's2', [S2]);
  const said = (id, list) => [
    { sessionUpdate: 'tool_call', toolCallId: id, status: 'in_progress', kind: 'execute', title: 'pominis story sheet', rawInput: {} },
    {
      sessionUpdate: 'tool_call_update',
      toolCallId: id,
      status: 'completed',
      content: list.map((one) => ({ type: 'content', content: one })),
    },
  ];
  await does(root, ...said('p1', content), ...said('p2', [{ type: 'text', text: `${laidOut([S2])}: …` }]), ...said('p3', half));
  assert.deepEqual(await scenes(root), ['s1'], 'an answer that came without its picture does not count');
});
test('a log whose time is a tick behind the clock, as on Linux, is read all the same', async () => {
  const root = await project();
  await lay(root, 's1', [S1]);
  await does(root, ...OPENS.Codex(join(root, S1)));
  const logs = join(root, '.openfilm/logs');
  const before = new Date(Date.now() - 1000);
  for (const name of (await readdir(logs)).filter((one) => one.endsWith('.jsonl'))) await utimes(join(logs, name), before, before);
  assert.deepEqual(await scenes(root), ['s1']);
});
