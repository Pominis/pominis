/** pominis/dev/sandbox.sh run node --test plugins/story/test/plan.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  OUTLINE,
  STORY,
  agree,
  check,
  findings,
  finished,
  keep,
  next,
  open,
  order,
  parse,
  progress,
  resize,
  shape,
  sizeOf,
  storyOf,
  toRead,
} from '../plan.mjs';
import { lookedAt } from '../mode.mjs';
import { whatIsThere } from './parts.mjs';
import { otherKind } from '../outline.mjs';
import { outlineFor, textOf } from '../../../pominis/dev/stand-in/stories.mjs';
import { changedWords, doneAgain, onlyLooks, renamed, stepWords, storyStep, titled } from '../../../pominis/page/steps.ts';

const project = async (files = {}) => {
  const root = await mkdtemp(join(tmpdir(), 'story-'));
  await mkdir(join(root, 'story'));
  for (const [name, value] of Object.entries(files))
    await writeFile(join(root, name), typeof value === 'string' ? value : JSON.stringify(value));
  return root;
};
const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const write = async (root, ids) => {
  const story = await read(root, STORY);
  for (const id of ids) story.nodes[id].text = textOf(true, id);
  await writeFile(join(root, STORY), JSON.stringify(story));
};
const ALL = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'];
const states = (at) => at.steps.map((one) => one.state).join(' ');

test('the outline in the skill, and both of the stand-in, hold', () => {
  for (const one of [outlineFor(false), outlineFor(true), outlineFor(true, 'short')])
    assert.deepEqual(findings(storyOf(one), { outline: one, length: one.length }), []);
});
test('a board with nothing on it, or with one empty scene, is no story somebody would keep: nothing is ticked, and an outline replaces nothing', async () => {
  const bare = (nodes) => ({
    format: 'interactive-story',
    formatVersion: 1,
    storyId: 'bare',
    episode: { title: 'Untitled', aspect: '9:16' },
    languages: { default: 'en' },
    nodes,
    ...(nodes.s1 ? { start: 's1' } : {}),
    x: { studio: { clips: {}, layout: {}, playtest: { routes: {} } } },
  });
  const outline = { ...outlineFor(false), agreed: false };
  const empty = await progress(await project({ [STORY]: bare({}) }));
  assert.equal(empty.now, 'outline');
  assert.equal(states(empty), 'now next next next next');
  assert.equal(empty.story, null);
  for (const nodes of [{}, { s1: { kind: 'scene', title: 'Scene 1' } }]) {
    const at = await progress(await project({ [STORY]: bare(nodes), [OUTLINE]: outline }));
    assert.ok(at.outline.ready);
    assert.equal(at.outline.replaces, false);
  }
  const words = { s1: { kind: 'scene', title: 'Scene 1', text: 'ANN: Wait.' } };
  assert.equal((await progress(await project({ [STORY]: bare(words), [OUTLINE]: outline }))).outline.replaces, true);
});
test('a first story is 3 to 5 minutes and 40 to 80 pictures big, a short one smaller', () => {
  const nodes = {
    s1: { kind: 'scene', title: '1', what: 'x', next: 'c1' },
    c1: {
      kind: 'choice',
      title: 'c',
      prompt: 'c',
      options: [
        { id: 'a', label: 'a', to: 's2' },
        { id: 'b', label: 'b', to: 's3' },
      ],
    },
    e1: { kind: 'ending', title: 'e', what: 'x' },
    e2: { kind: 'ending', title: 'f', what: 'x' },
  };
  for (const [id, to] of [
    ['s2', 's4'],
    ['s3', 's5'],
    ['s4', 's6'],
    ['s5', 's7'],
    ['s6', 's8'],
    ['s7', 's9'],
    ['s8', 'e1'],
    ['s9', 'e2'],
  ])
    nodes[id] = { kind: 'scene', title: id, what: 'x', next: to };
  const story = storyOf({ title: 't', start: 's1', nodes });
  const size = sizeOf(story);
  assert.ok(size.seconds >= 180 && size.seconds <= 300, String(size.seconds));
  assert.ok(size.pictures >= 40 && size.pictures <= 80, String(size.pictures));
  assert.ok(sizeOf(story, 'short').pictures < size.pictures && sizeOf(story, 'long').pictures > size.pictures);
});
test('from nothing to a story: the steps, and what is said to be next, come from the files', async () => {
  const root = await project();
  let at = await progress(root);
  assert.equal(at.now, 'outline');
  assert.match(next(at)[0], /no story yet/);
  await writeFile(join(root, OUTLINE), JSON.stringify(outlineFor(true)));
  at = await progress(root);
  assert.equal(states(at), 'now next next next next');
  assert.ok(at.outline.ready);
  assert.match(next(at)[0], /leave the word to the person/);
  assert.deepEqual(await agree(root), { ok: true });
  at = await progress(root);
  assert.equal(states(at), 'done now next next next');
  assert.deepEqual(at.story.unwritten.slice(0, 4), ['s1', 's3', 's4', 's7']);
  assert.equal(at.story.unwritten.length, 9); // the way of a viewer who does nothing comes first
  assert.match(next(at).join('\n'), /〔s1〕 "还有十分钟": 何姐推着布草车/);
  await write(root, ['s1', 's3']);
  at = await progress(root);
  assert.deepEqual(at.steps[1], { id: 'story', state: 'now', made: 2, of: 9 });
  await write(root, ['s4', 's2', 's5', 's6', 's7', 's8', 's9']);
  at = await progress(root);
  assert.equal(states(at), 'done done now next next');
  assert.match(next(at)[0], /paths meet again/);
  await lookedAt(root, 'meet', toRead(at).marks);
  at = await progress(root);
  assert.match(next(at)[0], /who and where/);
  const story = await read(root, STORY);
  story.studio.clips = Object.fromEntries(ALL.map((id) => [id, { pictures: [{ item: 'a.webp' }] }]));
  await writeFile(join(root, STORY), JSON.stringify(story));
  assert.equal(states(await progress(root)), 'done done done now next', 'the file is not there');
  await writeFile(join(root, 'a.webp'), 'x');
  at = await progress(root);
  assert.equal(states(at), 'done done done done done', 'a story that came with its pictures needs no looks');
  assert.match(next(at)[0], /nothing is open/);
});
test('no story without a yes: an outline that does not hold cannot be agreed to, and a new outline asks again', async () => {
  const bad = outlineFor(true);
  bad.nodes.s2.next = 's99';
  const root = await project({ [OUTLINE]: bad });
  assert.deepEqual(await agree(root), { refused: 'not_ready' });
  assert.match((await check(root)).lines.join('\n'), /Round 1 of 2[\s\S]*s2 "十七号柜"[\s\S]*s99/);
  await writeFile(join(root, OUTLINE), JSON.stringify(outlineFor(true)));
  await agree(root);
  assert.deepEqual(await agree(root), { already: true });
  await write(root, ALL);
  await writeFile(join(root, OUTLINE), JSON.stringify(outlineFor(true, 'other')));
  assert.equal(await keep(root), true);
  const stays = await progress(root);
  assert.equal(stays.outline.value.title, '十分钟');
  assert.equal(stays.now, 'looks');
  assert.equal(await keep(root), false);
  await writeFile(join(root, OUTLINE), JSON.stringify(outlineFor(true, 'other')));
  const at = await progress(root);
  assert.equal(at.now, 'outline');
  assert.ok(at.outline.replaces);
  assert.match(next(at)[0], /a yes replaces the story/);
  let kept = null;
  await agree(root, async (files) => {
    kept = files;
  });
  assert.match(kept['story.json'], /十分钟/);
  assert.equal((await read(root, STORY)).episode.title, '信是我写的');
});
test('repairing ends after two rounds, and what is left is said', async () => {
  const root = await project({ [OUTLINE]: outlineFor(true) });
  await agree(root);
  await write(root, ALL);
  const story = await read(root, STORY);
  story.nodes.s2.text = '很短。';
  story.nodes.s3.next = 'nowhere';
  await writeFile(join(root, STORY), JSON.stringify(story));
  assert.match((await check(root)).lines[0], /Round 1/);
  assert.match((await check(root)).lines[0], /Round 2/);
  const third = await check(root);
  assert.match(third.lines[0], /enough repairing/);
  assert.equal(third.ok, false);
  assert.match((await check(root)).lines[0], /Round 1/);
});
test('the texts of the stand-in are scenes, a line or two is none, and a story too small for its length is said to be', async () => {
  const root = await project({ [OUTLINE]: outlineFor(true) });
  await agree(root);
  await write(root, ALL);
  assert.match((await check(root)).lines[0], /It holds/);
  const story = await read(root, STORY);
  story.nodes.s4.text = '（楼梯间。）\n林舟：姐。\n林夏：走吧。';
  assert.deepEqual(
    findings(story).map((one) => [one.node, one.code]),
    [['s4', 'craft_thin']],
  );
  story.nodes.s4.text = textOf(true, 's4')
    .split('\n')
    .filter((line) => line[0] !== '（')
    .join('\n')
    .replace('林舟：', '林船：');
  assert.deepEqual(
    findings(story, { people: ['林舟', '林夏'] })
      .map((one) => one.code)
      .slice(0, 2),
    ['craft_name', 'craft_place'],
  );
  story.nodes.s4.text = textOf(true, 's4').replace('林舟：', '老站长：');
  const stranger = findings(story, { people: ['林舟', '林夏'] });
  assert.deepEqual(
    stranger.map((one) => one.code),
    ['speaker_unknown'],
    'a name like nobody else is a new person',
  );
  assert.match(stranger[0].text, /\{ "name": "老站长" \}/);
  assert.deepEqual(
    findings(story, { people: ['林舟', '林夏'], own: ['s4'] }),
    [],
    'in words of their own hand the line asks, not the writer',
  );
  const small = outlineFor(true, 'short');
  assert.deepEqual(
    findings(storyOf(small), { outline: small, length: 'normal' }).map((one) => one.code),
    ['craft_small'],
  );
  small.nodes.s1.what = '何姐进来。\n何姐：看完再出去。';
  assert.ok(findings(storyOf(small), { outline: small, length: 'short' }).some((one) => one.code === 'craft_sketch'));
});
test('a program counts what a writer overlooks', () => {
  const one = outlineFor(true);
  one.nodes.c1.options[1].to = 's2';
  one.variables.idle = { type: 'bool', initial: false };
  const said = findings(storyOf(one), { outline: one }).map((item) => item.code);
  assert.ok(said.includes('craft_same') && said.includes('craft_unused'), said.join());
});
test('line breaks typed into a text are read as such; anything else wrong is named by its line', () => {
  assert.deepEqual(parse('{"a":"one\ntwo\\n\\"three\\""}'), { a: 'one\ntwo\n"three"' });
  assert.throws(() => parse('{\n"a": "x"\n"b": 1}'), /line 3/);
});
test('shorter is kept with the outline and measured by', async () => {
  const root = await project({ [OUTLINE]: outlineFor(true) });
  assert.equal(await resize(root, 'short'), true);
  assert.equal(await resize(root, 'tiny'), false);
  assert.match(next(await progress(root)).join(' '), /1 to 2 minutes/);
});
test('upright or wide is chosen with the outline, and the story is told in it', async () => {
  const root = await project({ [OUTLINE]: outlineFor(true) });
  assert.equal(await shape(root, '16:9'), true);
  assert.equal(await shape(root, '4:3'), false);
  assert.equal(storyOf((await progress(root)).outline.value).episode.aspect, '16:9');
});
test('a short film: few scenes and lines, each of which is a shot; the page has the size of the other kind beside it, and one press makes it that', async () => {
  const root = await project({ [OUTLINE]: outlineFor(true) });
  const { size } = await progress(root);
  assert.deepEqual([size.length, size.said, size.other.length, size.other.said], ['normal', 0, 'film', 25]);
  assert.equal(await resize(root, 'film'), true);
  assert.match(
    next(await progress(root)).join(' '),
    /becomes a film in which one sees everybody speak: 2 or 3 choices, 3 endings, 20 to 30 lines/,
  );
  for (const zh of [true, false]) {
    const one = outlineFor(zh, 'film');
    assert.deepEqual(findings(storyOf(one), { outline: one, length: 'film' }), []);
    const { said, seconds, other } = { ...sizeOf(storyOf(one), 'film'), other: otherKind('film') };
    assert.ok(said >= 20 && said <= 30 && seconds < 150, `${said} lines, ${seconds} s`);
    assert.deepEqual([other.length, other.said], ['normal', 0]);
  }
  // written with twice as many lines as one pays for
  const one = outlineFor(true, 'film');
  const story = storyOf(one);
  const who = one.people[0].name;
  for (const node of Object.values(story.nodes))
    if (node.kind === 'scene') node.text = `（一间屋子。）\n${`${who}：你说什么？\n`.repeat(6)}`.trim();
  const said = findings(story, { length: 'film', people: one.people.map(({ name }) => name) }).find(({ text }) =>
    /each of them is a shot/.test(text),
  );
  assert.match(said?.text ?? '', /^48 lines are spoken/);
});
test('a series begins as the kind that is filmed, a visual novel only for who asks for one: in the skill, in what is said first, in its example', async () => {
  const [first, ...more] = next(await progress(await project()));
  assert.match(first, /no story yet/);
  const said = more.join('\n');
  assert.match(said, /^Length: about 2 minutes on the longest path, so 3 to 5 scenes on it and 6 to 9 in all\. It becomes a film/m);
  assert.match(said, /^Only when they want a visual novel, something to read, or no video: `"length": "normal"`\. Length: 3 to 5 minutes/m);
  const skill = await readFile(new URL('../skills/story/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /^`length` is `film`: .*Only when they want a visual novel, something to read, or no video, it is `normal`/m);
  assert.equal(JSON.parse(/```json\n([\s\S]*?)```/.exec(skill)[1]).length, 'film');
  // left out, it is asked for once more; from a script it is as long as that is
  const { length: _, ...bare } = outlineFor(true);
  assert.deepEqual(
    findings(storyOf(bare), { outline: bare, length: 'normal' }).map(({ code }) => code),
    ['craft_length'],
  );
});
test('a script as long as an episode is to be filmed, a longer one is not made into a hundred shots; every word of it stays, however many are spoken', async () => {
  const line = '林夏：您是不是有话要跟我说，何姐？\n何姐：没有，您先忙，我等会儿再来。\n';
  const said = async (times) => next(await progress(await project({ 'story/script.txt': line.repeat(times) }))).join('\n');
  assert.match(await said(6), /"length": "film"/);
  assert.match(await said(40), /"length": "(?:normal|long)"/);
  const one = outlineFor(true, 'film');
  const story = storyOf(one);
  for (const node of Object.values(story.nodes)) if (node.kind === 'scene') node.text = `（一间屋子。）\n${line.repeat(4)}`.trim();
  const people = one.people.map(({ name }) => name);
  const shots = (script) => findings(story, { length: 'film', people, script }).some(({ text }) => /each of them is a shot/.test(text));
  assert.deepEqual([shots(null), shots({ chosen: false, judge() {} })], [true, false]);
});
test('a finished storyboard is called one, and nobody but the person makes a video of it, also where everything was handed over; a visual novel is finished', async () => {
  const at = async (kind, moves = false) => {
    const outline = { ...outlineFor(true, kind), agreed: 'yes' };
    const root = await project({ [OUTLINE]: outline });
    const now = await progress(root);
    const held = storyOf(outline);
    held.studio.clips = { s1: { pictures: [{ item: 'a.png', ...(moves ? { video: 'a.mp4' } : {}) }] } };
    return finished({ ...now, held, story: { scenes: ['s1'] }, about: null, looked: {}, laid: {} }).join('\n');
  };
  const board = await at('film');
  assert.match(
    board,
    /the storyboard is finished.*\[Play it\].*turns it into video, which has a price of its own \(lay and make none yourself\)/,
  );
  assert.doesNotMatch(board, /story film/);
  assert.doesNotMatch(await at('film', true), /storyboard/);
  assert.doesNotMatch(await at('first'), /storyboard|video/);
});
test('the last card: a series is a storyboard until one way through it is video, a visual novel is done', () => {
  const ways = (whole, count) => ({ whole, all: { count } });
  const said = (series, one, moves = false) => whatIsThere({ series, ways: one, moves });
  assert.deepEqual(
    [said(true, ways(false, 30)), said(true, ways(true, 12), true), said(true, ways(false, 0))],
    ['storyboard', 'done', 'done'],
    'before the videos, after them, and where nothing in it can be one',
  );
  assert.equal(said(true, { ...ways(false, 0), making: 7 }, true), 'storyboard', 'the last of them are being made');
  assert.deepEqual([said(true, undefined), said(true, undefined, true), said(true, null)], ['storyboard', null, 'done']);
  assert.deepEqual([said(false, undefined), said(false, null, true)], ['done', 'done']);
});
test('scenes are written in the order of the way nobody chooses first', () =>
  assert.deepEqual(order(storyOf(outlineFor(false))).slice(0, 4), ['s1', 's2', 's4', 's7']));
test('a mark is a mark', () => assert.equal(open('s3'), '〔s3〕'));

test('the chat says what is done with a story in words', () => {
  const say = (kind, files, command, input = {}, lang = 'zh-CN') => {
    const step = storyStep(kind, files, command, input);
    return step && stepWords(`actDone.${step.act}`, lang);
  };
  assert.equal(say('execute', [], '/x/pominis story show s3'), '已查看第 3 场');
  assert.equal(say('execute', [], 'pominis story check', {}, 'en'), 'Checked every path');
  assert.equal(say('execute', [], 'pominis story agree'), '已按大纲开始');
  assert.equal(say('execute', [], 'pominis story meet'), '已检查路线汇合处');
  assert.equal(say('execute', [], 'pominis story before'), '已读取上一集');
  assert.equal(say('execute', [], 'pominis story sounds'), '已规划音乐和音效');
  for (const bare of ['pominis story', 'cd /x && "/y/pominis" story --help']) assert.equal(say('execute', [], bare), '已查看故事', bare);
  assert.equal(say('edit', ['/p/story/story.json'], undefined, { old_string: '〔s3〕', new_string: 'x' }), '已编写第 3 场');
  assert.equal(say('edit', ['/p/story/outline.json'], undefined, { content: '{}' }), '已编写大纲');
  globalThis.pominisSceneOf = () => 's2';
  assert.equal(say('edit', ['/p/story/story.json'], undefined, { old_string: 'Wait' }, 'en'), 'Changed scene 2');
  delete globalThis.pominisSceneOf;
  assert.equal(storyStep('execute', [], 'ls -la', { command: 'ls -la' }), undefined);
  // what is not there yet, and what was done again right after, is no failure for whoever reads along
  assert.deepEqual(['story.look', 'story.look:s1', 'story.learn', 'story.reoutline', 'command.run', undefined].map(onlyLooks), [
    true,
    true,
    true,
    false,
    false,
    false,
  ]);
  const row = (label, outcome) => ({ kind: 'act', label: `act.${label}`, outcome });
  const rows = [
    row('story.reoutline', 'failed'),
    row('story.write:s2', 'failed'),
    row('command.run', 'failed'),
    row('story.reoutline', 'completed'),
    row('command.run', 'completed'),
  ];
  assert.deepEqual(
    rows.map((one) => doneAgain(one, rows)),
    [true, false, false, false, false],
  );
  assert.equal(storyStep('edit', ['film.html'], undefined, {}), undefined);
  assert.equal(stepWords('act.files.edit', 'en'), null);
});
test('what a turn changed is said in words, unless it changed other files, too', () => {
  const story = {
    path: 'story/story.json',
    change: 'changed',
    hunks: [{ lines: ['-   "text": "〔s1〕",', '+   "text": "x",', '-   "text": "〔s2〕",', '+ y'] }],
  };
  assert.equal(changedWords([story], 'zh'), '已编写故事');
  assert.equal(changedWords([{ path: 'story/outline.json', change: 'added' }], 'en'), 'Wrote the outline');
  assert.equal(changedWords([story, { path: 'film.html' }], 'zh'), null);
  assert.equal(
    changedWords(
      [
        { path: 'story/pictures/s2.json', change: 'added' },
        { path: 'assets/audio/line-0518e26655.mp3', change: 'added' },
      ],
      'en',
    ),
    'Planned the pictures for 1 scene',
    'no file of the Studio is named',
  );
  assert.equal(changedWords([{ path: 'assets/image/a.png' }], 'zh'), null);
});
test('a conversation is never named by a file', () => {
  assert.equal(titled('这张再暗一点 [1: S2 · 第 4 张图](story/story.json#picture=s2.4)'), '这张再暗一点');
  assert.equal(titled('[1: S3 · 第 3 张图](story/story.json#picture=s3.3) 再暗一点'), '再暗一点');
  assert.equal(
    titled('把 [1: S2 十七号柜](story/story.json#scene=s2) 和 [2: S3 他的领口](story/story.json#scene=s3) 换一下'),
    '把 S2 十七号柜 和 S3 他的领口 换一下',
  );
  assert.equal(titled('[1: S3 · 第 3 张图](story/story.json#picture=s3.3)'), 'S3 · 第 3 张图');
  assert.equal(renamed('S3 · 第 3 张图(story/story.json#picture=s3.3) 再暗一点'), '再暗一点');
  assert.equal(renamed('S3 · 第 3 张图(story/stor'), 'S3 · 第 3 张图');
  assert.equal(renamed('S2 十七号柜(story/story.json#scene=s2) 紧张一点'), '紧张一点');
  assert.equal(renamed('再慢一点（像上次那样）'), '再慢一点（像上次那样）');
  assert.equal(titled('make story/story.json#line=s2.3 shorter'), 'make S2 line 3 shorter');
});
test('what is seen stands in brackets: two seconds, no voice, no words over its picture, and it waits for nobody; a narrator who reads out the picture is named', async () => {
  const { asRead, createPlayback, isSeen, readingSeconds, stepPlayback, unvoiced } = await import('../core.mjs');
  assert.deepEqual(
    [isSeen('（她把信塞进手套里。）'), isSeen('(He lifts the lid.)'), isSeen('老人：（低声）行。'), isSeen('（低声）行。')],
    [true, true, false, false],
  );
  assert.equal(readingSeconds('（她把信塞进手套里，看了一眼门口的人，又看了一眼钟。）'), 2);
  assert.equal(asRead('（天黑了。）\n林夏：走。'), '天黑了。\n林夏：走。');
  const root = await project({ [OUTLINE]: outlineFor(true) });
  await agree(root);
  await write(root, ALL);
  const story = await read(root, STORY);
  const codes = (text) => {
    const one = structuredClone(story);
    one.nodes.s4.text = text;
    return findings(one)
      .filter((found) => found.node === 's4')
      .map((found) => found.code);
  };
  const body =
    '\n林舟：姐，你今天像个有钱人。\n林夏：你收了多少？\n林舟：够妈做一次手术。\n林夏：你为什么不说。\n林舟：你会让我不拿。\n林夏：那天开车的，到底是谁？\n林舟：姐，音乐已经响了。';
  assert.deepEqual(codes(`（楼梯间，林舟坐在台阶上。）\n那是他出狱后的第三天。${body}`), []);
  assert.deepEqual(codes(`（楼梯间。）\n林舟穿着不合身的西装坐在台阶上，袖子长出一截，抬头看着姐姐。${body}`), ['craft_told']);
  assert.deepEqual(codes(`楼梯间很冷。${body}`), ['craft_place']);
  story.nodes.s4.text = '（楼梯间。）\n林舟：姐。\n林夏：走吧。';
  story.studio.clips.s4 = { voices: { 'zh-CN': { '林舟：姐。': 'a.mp3' } } };
  assert.deepEqual(unvoiced(story, 's4', 'zh-CN', true), ['林夏：走吧。'], 'no voice is missing for it, also where a narrator reads');
  const run = createPlayback({ ...story, start: 's4' }, {}, { pictures: { s4: [{ url: 'x' }] } });
  let now = stepPlayback(run, { type: 'restart' }).state;
  assert.equal(now.screen.line, 0);
  assert.equal(now.goesOnIn, 2);
  now = stepPlayback(now, { type: 'tick', dt: 2.1 }).state;
  assert.equal(now.screen.line, 1);
  assert.equal(now.goesOnIn, null, 'a spoken line waits for the viewer, as before');
});
/** Claude Code asks the person before it runs what looks odd to it, and nobody may be there: twenty lines of shell of an assistant's own once stood waiting. */
test('every command that is taught, by the skill and by what the commands answer, is one plain line: a program, its words, and words in quotation marks', async () => {
  const here = join(import.meta.dirname, '..');
  const pages = (await readdir(join(here, 'skills/story/references'))).map((name) => `skills/story/references/${name}`);
  const code = ['actions', 'plan', 'whatif', 'meeting', 'episode', 'told', 'film', 'pictures', 'kinds', 'script'].map(
    (name) => `${name}.mjs`,
  );
  let count = 0;
  for (const file of ['skills/story/SKILL.md', ...pages, ...code]) {
    const text = (await readFile(join(here, file), 'utf8')).replaceAll('\\`', '`');
    for (const [, all] of text.matchAll(/`((?:pominis|openfilm|npx|node) [^`\n]*)`/g)) {
      const command = all.replace(/\$\{[^}]*(?:\}|$)/g, 'x'); // a name or a number the program puts there
      assert.doesNotMatch(command.replace(/"[^"$\\!]*"/g, 'x'), /[$;|&<>(){}[\]*?~#'"\\!]/, `${file}: ${all}`);
      count += 1;
    }
    assert.doesNotMatch(text, /```(?:sh|bash|shell)/, `${file}: a block of shell`);
  }
  assert.ok(count > 100, `${count}`);
});
test('the example an assistant writes after holds itself: nothing of it is named by `check`', async () => {
  const skill = await readFile(new URL('../skills/story/SKILL.md', import.meta.url), 'utf8');
  const one = JSON.parse(/```json\n([\s\S]*?)```/.exec(skill)[1]);
  assert.deepEqual(findings(storyOf(one), { outline: one, length: one.length }), []);
});
