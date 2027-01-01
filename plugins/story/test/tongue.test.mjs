/** A second language: every text, line by line, names one name, only what has changed asked for again; who says a line is known by its place; without it, the story is as before. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { applyOps, linesOf, openStory } from '../core.mjs';
import { noRoom } from '../room.mjs';
import { keepWords, tonguesOf, translate, without } from '../tongue.mjs';
import { soundOf } from '../voices.mjs';

const raw = () => ({
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '灯', aspect: '9:16', synopsis: '一盏灯。' },
  languages: { default: 'zh-CN' },
  start: 's1',
  studio: { clips: {}, layout: {}, playtest: { routes: {} } },
  nodes: {
    s1: {
      kind: 'scene',
      title: '码头',
      text: '风很大。\n（她回头。）\n门口的人（很轻）：阿海，上来。\n纸条上只有两个字，别来。',
      next: 'c1',
    },
    c1: {
      kind: 'choice',
      prompt: '上去吗？',
      options: [
        { id: 'a', label: '上去', to: 's2' },
        { id: 'b', label: '回家', to: 'e1' },
      ],
    },
    s2: { kind: 'scene', title: '塔上', text: '阿海：看。\n门口的人：看什么？', next: 'e1' },
    e1: { kind: 'ending', title: '完' },
    loose: { kind: 'scene', title: '草稿', text: '没有人看到。', next: 'e1' },
  },
});
const WORDS = {
  门口的人: 'the man at the door',
  阿海: 'Hai',
  很轻: 'softly',
  '风很大。': 'It blows.',
  '（她回头。）': '(She turns (slowly).)',
  'Hai，上来。': '“Hai, come up.”',
  '纸条上只有两个字，别来。': 'Note: do not come.',
  '看。': 'Look.',
  '看什么？': 'At what?',
  '上去吗？': 'Go up?',
  上去: 'Up',
  回家: 'Home',
  码头: 'Pier',
  塔上: 'Up there',
  完: 'End',
  灯: 'Light',
  '一盏灯。': 'One light.',
};
const story = () => {
  const opened = openStory(raw());
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  return opened.story;
};

test('a story gets a second language, line by line; what has changed is known and nothing else is asked again', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tongue-'));
  let now = story();
  const asked = [];
  const ask = async (lines, tag) => {
    asked.push(...lines);
    assert.equal(tag, 'en');
    return lines.map((one) => WORDS[one] ?? `? ${one}`);
  };
  const put = async () => {
    const ops = await translate(root, async () => now, 'en', { ask });
    const next = applyOps(now, ops);
    assert.ok(next.ok, JSON.stringify(next.error));
    now = next.story;
  };
  await put();
  assert.deepEqual(now.languages, { default: 'zh-CN', text: ['zh-CN', 'en'] });
  assert.equal(asked.includes('没有人看到。'), false, 'what nobody can get to is left out');
  assert.equal(now.nodes.s1.text.en, 'It blows.\n(She turns, slowly.)\nThe Man At The Door (softly): Hai, come up.\nNote, do not come.');
  assert.deepEqual(
    linesOf(now.nodes.s1.text.en).map((one) => one.name),
    ['', '', 'The Man At The Door (softly)', ''],
  );
  assert.equal(now.nodes.s2.text.en, 'Hai: Look.\nThe Man At The Door: At what?');
  assert.deepEqual(
    now.nodes.c1.options.map((one) => one.label),
    [
      { 'zh-CN': '上去', en: 'Up' },
      { 'zh-CN': '回家', en: 'Home' },
    ],
  );
  assert.deepEqual(now.episode.title, { 'zh-CN': '灯', en: 'Light' });
  assert.deepEqual((await tonguesOf(root, now)).tongues, [{ tag: 'en', lines: 14, open: 0, where: [] }]);
  // a line changed, one put before it: two are open, the others keep their words
  now = applyOps(now, [
    { op: 'setField', node: 's2', field: 'text', value: { ...now.nodes.s2.text, 'zh-CN': '（天亮了。）\n阿海：看。\n门口的人：我不看。' } },
  ]).story;
  assert.deepEqual((await tonguesOf(root, now)).tongues, [{ tag: 'en', lines: 15, open: 2, where: ['s2'] }]);
  asked.length = 0;
  WORDS['（天亮了。）'] = '(Morning.)';
  WORDS['我不看。'] = 'I will not look.';
  await put();
  assert.deepEqual(asked, ['（天亮了。）', '我不看。']);
  assert.equal(now.nodes.s2.text.en, '(Morning.)\nHai: Look.\nThe Man At The Door: I will not look.');
  // somebody who is called otherwise in it is the same person, with one more voice
  const sound = await soundOf(root, now, ['s1', 's2'], {
    looks: [
      { name: '阿海', kind: 'person', voice: { sex: 'm' } },
      { name: '门口的人', kind: 'person', voice: { sex: 'm' } },
    ],
  });
  assert.deepEqual(
    sound.people.map((one) => [one.name, Object.keys(one.voices)]),
    [
      ['门口的人', ['zh-CN', 'en']],
      ['阿海', ['zh-CN', 'en']],
      ['', ['zh-CN', 'en']],
    ],
  );
  // written while it was translated: it waits, nothing is lost
  const before = now;
  now = applyOps(now, [{ op: 'setField', node: 's1', field: 'title', value: { ...now.nodes.s1.title, 'zh-CN': '栈桥' } }]).story;
  const ops = await translate(
    root,
    async () => {
      const seen = now;
      now = applyOps(before, [
        { op: 'setField', node: 's1', field: 'title', value: { ...before.nodes.s1.title, 'zh-CN': '灯塔下' } },
      ]).story;
      return seen;
    },
    'en',
    { ask },
  );
  assert.equal(applyOps(now, ops).story.nodes.s1.title['zh-CN'], '灯塔下');
  const gone = applyOps(before, without(before, 'en')).story;
  assert.equal(JSON.stringify(gone.nodes).includes('Hai'), false);
  assert.equal(gone.languages.text, undefined);
  // it comes back with the very words it had, but for a line that was changed meanwhile: so its voices are right again
  await keepWords(root, before, 'en');
  now = applyOps(gone, [{ op: 'setField', node: 's2', field: 'text', value: '（天亮了。）\n阿海：看。\n门口的人：我看见了。' }]).story;
  asked.length = 0;
  WORDS['我看见了。'] = 'I see it.';
  await put();
  assert.deepEqual(asked, ['我看见了。']);
  assert.equal(now.nodes.s1.text.en, before.nodes.s1.text.en);
  assert.match(now.nodes.s2.text.en, /Hai: Look\.\nThe Man At The Door: I see it\./);
});

test('nothing is begun that the disk cannot hold', async () => {
  const root = await mkdtemp(join(tmpdir(), 'room-'));
  await mkdir(join(root, 'assets'));
  await writeFile(join(root, 'assets/a.png'), Buffer.alloc(1000));
  assert.equal(await noRoom(root, { files: ['assets/a.png'], seconds: 10 }, 5e9), null);
  const full = await noRoom(root, { files: ['assets/a.png', 'assets/a.png'], seconds: 180 }, 1.2e9);
  assert.equal(full.need, 2e9 + 1000 + 360e6);
  const { inWords } = await import('../room.mjs');
  assert.match(inWords(full, 'zh-CN'), /剩余 1\.2 GB.*2\.4 GB/);
  assert.match(inWords(full, 'en'), /has 1\.2 GB left.*2\.4 GB/);
  assert.match(inWords(full, 'es'), /1\.2 GB.*2\.4 GB/);
});
