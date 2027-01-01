/** The next episode: a project beside the first with the same people, which knows how that one ended (episode.mjs).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps, beginning, goOn, openStory, validateStory } from '../core.mjs';
import { textOf } from '../leave.mjs';
import { STORY, agree, next, progress, save, storyOf as storyFrom } from '../plan.mjs';

let box;
let episode;
let projects;
const home = [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY];
before(async () => {
  box = await mkdtemp(join(tmpdir(), 'episode-'));
  [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY] = [join(box, 'settings'), join(box, 'projects')];
  episode = await import('../episode.mjs');
  projects = await import('openfilm/kernel/server/projects');
});
after(async () => {
  [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY] = home;
  await rm(box, { recursive: true, force: true });
});
const readJson = async (...at) => JSON.parse(await readFile(join(...at), 'utf8'));
const writeJson = async (value, ...at) => {
  await mkdir(dirname(join(...at)), { recursive: true });
  await writeFile(join(...at), JSON.stringify(value, null, 1));
};
const storyOf = async (root) => openStory(await readJson(root, STORY)).story;
/** One ending after a scene, one behind an option, one a branch decides, and a path that breaks off. */
const FIRST = {
  title: '门',
  language: 'zh-CN',
  aspect: '16:9',
  genre: '悬疑短剧',
  premise: '有人敲门。',
  truth: '敲门的是她自己。',
  variables: { key: { type: 'bool', initial: false, x: { name: '钥匙', values: { true: '在你手里', false: '还在门外' } } } },
  people: [
    { name: '你', you: true, about: '不想开门。' },
    { name: '林姨', about: '想进来。' },
  ],
  start: 's1',
  nodes: {
    s1: { kind: 'scene', title: '走廊', what: '敲门声。', next: 'c1' },
    c1: {
      ...{ kind: 'choice', title: '开不开', prompt: '谁？' },
      options: [
        { id: 'a', label: '不出声', to: 's2' },
        { id: 'b', label: '拿走钥匙', to: 'b1', do: [{ set: 'key', to: true }] },
        { id: 'c', label: '报警', to: 'e3' },
        { id: 'd', label: '跳窗', to: 'e4' },
      ],
    },
    s2: { kind: 'scene', title: '安静', what: '脚步远了。', next: 'e1' },
    b1: { kind: 'branch', title: '钥匙', cases: [{ if: { var: 'key', is: '==', value: true }, to: 'e2' }], else: 'e1' },
    e1: { kind: 'ending', title: '明年', what: '她明年还来。' },
    e2: { kind: 'ending', title: '她进来了', what: '两个人坐下。' },
    e3: { kind: 'ending', title: '警车', what: '没有人。' },
    e4: { kind: 'ending', title: '摔了', what: '太高。', setback: true },
  },
};
async function first() {
  const { path: root } = await projects.createProject('门');
  await writeJson({ ...FIRST, agreed: 'yes' }, root, 'story/outline.json');
  const story = storyFrom(FIRST);
  Object.assign(story.nodes.s1, { text: '（三下敲门声。）\n林姨：是我。' });
  Object.assign(story.nodes.s2, { text: '（脚步声下楼。）' });
  await save(root, STORY, story);
  const files = ['assets/image/look-a.png', 'assets/image/look-b.png', 'assets/image/s1-p1-0123456789.png', 'assets/audio/own/knock.m4a'];
  const paint = (file) =>
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=teal:s=360x640:d=0.1', '-frames:v', '1', file]);
  for (const file of files) await mkdir(dirname(join(root, file)), { recursive: true });
  files.slice(0, 3).forEach((file) => paint(join(root, file)));
  await writeFile(join(root, files[3]), 'a knock');
  await writeJson(
    {
      style: '冷光，长影子。',
      looks: [
        { name: '林姨', kind: 'person', look: '六十岁上下，灰色短发，深绿色雨衣。', voice: { sex: 'f', age: 'old', how: 'low, slow' } },
        { name: '走廊', kind: 'place', look: '老楼的走廊，一盏灯在闪，墙皮发黄。' },
      ],
    },
    ...[root, 'story/looks.json'],
  );
  const face = (picture) => ({ picture, agreed: true, earlier: [] });
  await writeJson(
    {
      people: { 林姨: face(files[0]), 走廊: face(files[1]) },
      ...{ placed: { s1: 'x' }, unlike: { 林姨: ['s1.1'] }, heard: { own: { knock: files[3] }, music: { m: 'x' } } },
      voices: { 'zh-CN': { 林姨: { via: 'openrouter', id: 'Gacrux', agreed: true } } },
    },
    ...[root, 'story/cast.json'],
  );
  await writeJson(
    { sounds: { knock: { name: '敲门', find: 'knock' } }, scenes: { s1: { sounds: [{ line: 1, play: 'knock' }] } } },
    root,
    'story/sound.json',
  );
  return root;
}
/** As the Studio puts it into the story (server.mjs). */
const put = (root) => async (operations) => {
  const done = applyOps(await storyOf(root), operations);
  assert.ok(done.ok, JSON.stringify(done.error));
  await writeFile(join(root, STORY), await textOf(root, done.story));
};
test('one press: a project beside it with the same people and nothing of the old scenes, and the first one leads there', async () => {
  const root = await first();
  const said = await episode.nextEpisode(root, await storyOf(root), '她又来了', put(root));
  assert.deepEqual([said.made, said.title, said.number, said.say], [true, '门', 2, '写《门》的第 2 集。她又来了']);
  const story = await storyOf(root);
  const continues = Object.fromEntries(
    Object.entries(story.nodes).flatMap(([id, one]) => (one.kind === 'ending' ? [[id, one.continues ?? false]] : [])),
  );
  assert.deepEqual(continues, { e1: true, e2: true, e3: true, e4: false }, 'a path that breaks off leads nowhere');
  assert.equal(story.episode.number, 1);
  assert.equal(story.series.title, '门');
  assert.equal(story.variables.key.carry, 'out');
  assert.deepEqual(story.variables.ended1.values, ['none', 'e1', 'e2', 'e3']);
  assert.deepEqual(
    validateStory(story, { mode: 'edit' }).filter((one) => one.level === 'error'),
    [],
  );
  const ended = (...picks) => {
    const { stop, state } = picks.reduce((at, pick) => goOn(story, at, pick), beginning(story));
    return [stop.node, state.values.ended1];
  };
  assert.deepEqual(
    [ended(null, 'c'), ended(null, 'b'), ended(null, 'a', null)],
    [
      ['e3', 'e3'],
      ['e2', 'e2'],
      ['e1', 'e1'],
    ],
    'what is handed on is how it ended',
  );
  const [project] = (await projects.listProjects()).filter((one) => one.id === said.project.id);
  const two = project.path;
  assert.ok(!existsSync(join(two, STORY)));
  const [looks, cast, sound] = await Promise.all(['looks', 'cast', 'sound'].map((name) => readJson(two, `story/${name}.json`)));
  assert.deepEqual(
    [looks.style, looks.looks.length, cast.placed, cast.unlike, sound.scenes],
    ['冷光，长影子。', 2, undefined, undefined, {}],
  );
  assert.equal(cast.voices['zh-CN'].林姨.id, 'Gacrux');
  const has = (file) => existsSync(join(two, file));
  assert.deepEqual(['assets/image/look-a.png', 'assets/audio/own/knock.m4a', 'assets/image/s1-p1-0123456789.png'].map(has), [
    true,
    true,
    false,
  ]);
  // pressed again it is found, not made twice
  assert.deepEqual(await episode.ahead(await storyOf(root)), { title: '门', after: '门', number: 2, there: { id: said.project.id } });
  assert.equal((await episode.nextEpisode(root, await storyOf(root), '', put(root))).made, false);
});
test('its assistant is told how the first one ended and by which picks, reads it whole, and writes a story that begins there', async () => {
  const root = await first();
  const { project } = await episode.nextEpisode(root, await storyOf(root), '', put(root));
  const { path: two } = (await projects.listProjects()).find((one) => one.id === project.id);
  const told = next(await progress(two)).join('\n');
  for (const words of ['episode 2 of "门"', 'e1 "明年": 她明年还来。 (c1.a)', 'e3 "警车"', '"carry":"in"', '"aspect": "16:9"', '悬疑短剧'])
    assert.ok(told.includes(words), `${words}\n${told}`);
  assert.ok(!told.includes('e4'), 'nobody comes from a path that breaks off');
  assert.ok(!told.includes('does not know'), 'every ending says which one it is, also behind a branch');
  /* a visual novel goes on as one, and what was filmed is filmed */
  assert.match(told, /The episode before is a visual novel, and so is this one: `"length": "normal"`/);
  const file = await readJson(root, 'story/outline.json');
  await writeJson({ ...file, length: 'film' }, root, 'story/outline.json');
  assert.match(next(await progress(two)).join('\n'), /^Length: about 2 minutes[\s\S]*^Only when they want a visual novel/m);
  await writeJson(file, root, 'story/outline.json');
  const read = (await episode.whole(await episode.before(two))).join('\n');
  for (const words of ['敲门的是她自己', '林姨：是我。', 'c1.b 拿走钥匙', 'b to b1', 'b1 branch']) assert.ok(read.includes(words), words);
  const { key, ended1 } = (await episode.before(two)).begins.variables;
  await writeJson(
    {
      ...{ title: '第二年', language: 'zh-CN', aspect: '16:9', people: FIRST.people, variables: { key, ended1 }, start: 'b1' },
      nodes: {
        b1: { kind: 'branch', title: '上次', cases: [{ if: { var: 'ended1', is: '==', value: 'e3' }, to: 's1' }], else: 's2' },
        s1: { kind: 'scene', title: '警察记得你', what: '他翻开本子。', next: 'e1' },
        s2: { kind: 'scene', title: '又是三下', what: '同一扇门。', next: 'e1' },
        e1: { kind: 'ending', title: '开门', what: '你开了。' },
      },
    },
    ...[two, 'story/outline.json'],
  );
  const { ok, refused } = await agree(two);
  if (!ok) await save(two, STORY, storyFrom(await readJson(two, 'story/outline.json'))), assert.equal(refused, 'not_ready');
  const story = await storyOf(two);
  const { next: led } = (await storyOf(root)).episode;
  assert.deepEqual([story.storyId, story.episode.number, story.series], [led, 2, (await storyOf(root)).series]);
  const starts = (handed) => beginning(story, handed).stop.node;
  assert.deepEqual([starts({ ended1: 'e3' }), starts({ ended1: 'e1' }), starts({})], ['s1', 's2', 's2']);
});
test('begun by hand: with the first card the shape and what the first one leaves behind are there; what is thrown out later stays out', async () => {
  const root = await first();
  const { project } = await episode.nextEpisode(root, await storyOf(root), '', put(root));
  const { path: two } = (await projects.listProjects()).find((one) => one.id === project.id);
  const bare = applyOps(null, [
    { op: 'init', series: { id: 'x1', title: '' }, episode: { id: 'x2', title: '门 2' } },
    { op: 'addNode', id: 's1', node: { kind: 'scene', title: '新的场景 1' } },
  ]);
  assert.ok(bare.ok, JSON.stringify(bare.error));
  await writeFile(join(two, STORY), await textOf(two, bare.story));
  const story = await storyOf(two);
  assert.deepEqual([story.episode.aspect, story.episode.number, Object.keys(story.variables)], ['16:9', 2, ['key', 'ended1']]);
  assert.equal(story.languages.default, 'zh-CN');
  // told in two languages there, and here in one that is called a little differently: it has a name in it all the same
  const note = join(two, '.openfilm/share.json');
  const kept = await readJson(note);
  await writeFile(
    note,
    JSON.stringify({
      ...kept,
      episode: { ...kept.episode, series: { ...kept.episode.series, title: { zh: '门', en: 'The door' } }, begins: undefined },
    }),
  );
  assert.equal(JSON.parse(await textOf(two, bare.story)).series.title, '门');
  await writeFile(note, JSON.stringify(kept));
  const less = applyOps(story, [{ op: 'setField', field: 'variables.key', value: null }]).story;
  await writeFile(join(two, STORY), await textOf(two, less));
  assert.deepEqual(Object.keys((await storyOf(two)).variables), ['ended1']);
});
test('shared, the next one goes along: the first page leads to it and back in the Studio both are there; one that is not written stays at home', async () => {
  const { followers } = episode;
  const { bringBack } = await import('../share.mjs');
  const { together, writeZip } = await import('../pack/offline.mjs');
  const { pack } = await import('../pack/pack.mjs');
  const { openPackage } = await import('../pack/open.mjs');
  const root = await first();
  const { project } = await episode.nextEpisode(root, await storyOf(root), '', put(root));
  assert.deepEqual(await followers(await storyOf(root)), [], 'it has no story yet');
  const { path: two } = (await projects.listProjects()).find((one) => one.id === project.id);
  const story = storyFrom({
    ...FIRST,
    title: '第二年',
    variables: undefined,
    nodes: { s1: { ...FIRST.nodes.s1, next: 'e1' }, e1: FIRST.nodes.e1 },
  });
  story.nodes.s1.text = '（同一扇门。）';
  await save(two, STORY, story);
  const [, more] = [root, ...(await followers(await storyOf(root)))];
  assert.deepEqual([more.root, more.story.episode.title], [two, '第二年']);
  const made = [];
  for (const one of [{ root, story: await storyOf(root) }, more])
    made.push(await pack({ ...one, me: { name: 'Ada', remix: true }, keep: join(one.root, 'keep') }));
  const whole = await together(made);
  const script = (name) => JSON.parse(/=(.*);\n$/s.exec(whole.entries.find((one) => one.name === name).data.toString())[1]);
  assert.deepEqual(script('player/episode.js').beside, { [more.story.storyId]: 'episode-2/index.html' });
  assert.deepEqual(Object.values(script('episode-2/player/episode.js').beside), ['../index.html']);
  const zip = join(box, 'both.zip');
  await writeZip(zip, whole);
  const found = await openPackage(zip);
  assert.deepEqual([found.manifest.episode.title, found.further], ['门', 1]);
  await found.close();
  const names = async () => (await projects.listProjects()).map((one) => one.path);
  const had = await names();
  await bringBack(zip);
  const came = (await names()).filter((one) => !had.includes(one));
  assert.deepEqual((await Promise.all(came.map(storyOf))).map((one) => one.episode.title).sort(), ['第二年', '门'].sort());
});
