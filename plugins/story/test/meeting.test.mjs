/** pominis/dev/sandbox.sh run node --test plugins/story/test/meeting.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { check, meet, show } from '../actions.mjs';
import { enumerateRoutes } from '../core.mjs';
import { deedsOf, hundredth, laterIn, oddsOf } from './parts.mjs';
import { aside, detours, forgotten, meetings, onlySome, pathsOf, sheet } from '../meeting.mjs';
import { setMode } from '../mode.mjs';
import { OUTLINE, STORY, agree, findings, next, progress, sizeOf, storyOf } from '../plan.mjs';
import { outlineOf, shares } from '../pictures.mjs';
import { outlineFor, textOf } from '../../../pominis/dev/stand-in/stories.mjs';

const scene = (title, text, to) => ({ kind: 'scene', title, text, next: to });
const ending = (title, more = {}) => ({ kind: 'ending', title, ...more });
const choice = (prompt, ...options) => ({
  kind: 'choice',
  prompt,
  options: options.map(([label, to, more], n) => ({ id: 'abcdef'[n], label, to, ...more })),
});
const story = (nodes, more = {}) => ({
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '话筒', aspect: '9:16' },
  languages: { default: 'zh-CN' },
  start: 's1',
  nodes,
  studio: { clips: {}, layout: {}, playtest: { routes: {} } },
  ...more,
});
/** The fault of a story of ours, small: who comes through s3 never hears of the twenty minutes. */
const door = () =>
  story({
    s1: scene('红点', '（手机放在茶桌上。）\n程母：你陪我听。', 'c1'),
    c1: choice('她把手机递过来。', ['按下去', 's2'], ['交给程砚', 's3']),
    s2: scene('十一秒', '程宁：是照姐开车，你放心。二十分钟就到，别锁门啊。', 'c2'),
    s3: scene('原话', '程砚：是照姐开车，你放心。别锁门啊。', 'c2'),
    c2: choice('两百个人在外面。', ['出去说', 's4'], ['求她', 's5']),
    s4: scene('话筒', '林照：她让妈妈放心，说二十分钟就到，别锁门。', 'e1'),
    s5: scene('三个人', '林照：求您。', 'e2'),
    e1: ending('两百个人', { summary: '没有人出声。' }),
    e2: ending('两把椅子'),
  });

test('where ways meet: each place once with every way that leads there, and words that stood on some of them only', () => {
  const one = door();
  const places = meetings(one);
  assert.deepEqual(
    places.map(({ id, ways, then }) => [id, ways.length, then]),
    [
      ['c2', 2, []],
      ['s4', 2, ['e1']],
      ['s5', 2, ['e2']],
    ],
  );
  assert.deepEqual(
    places[1].ways.map((way) => way.path.join(' ')),
    ['s1 c1.a s2 c2.a', 's1 c1.b s3 c2.a'],
  );
  assert.deepEqual(onlySome(one, places[1]), [{ words: '二十分钟就到', from: ['s2'], not: [2] }]);
  assert.deepEqual(onlySome(one, places[2]), []);
  const said = sheet(one, ['s4']);
  const text = said.lines.join('\n');
  assert.deepEqual([said.places, said.left], [['s4'], 0]);
  assert.match(text, /path 2: s1 > c1\.b > s3 > c2\.a/);
  assert.match(text, /look here first: "二十分钟就到" stands in s2 and nowhere on path 2/);
  assert.match(text, /s3 "原话"\n  1\. 程砚：/);
  assert.doesNotMatch(text, /s5 "三个人"/, 'only what the ways to it pass');
  const [first, rest] = [sheet(one, ['c2', 's4', 's5'], 10), sheet(one, ['s4', 's5'], 10)];
  assert.deepEqual([first.places, first.left, rest.places, rest.left], [['c2'], 2, ['s4'], 1], 'as many as one answer holds');
  const english = story({
    s1: scene('a', 'Ann: Go.', 'c1'),
    c1: choice('?', ['x', 's2'], ['y', 's3']),
    s2: scene('b', "Ann: The boat leaves at nine o'clock.", 's4'),
    s3: scene('c', 'Ann: Hurry.', 's4'),
    s4: scene('d', 'Tom: You said the boat leaves at nine.', 'e1'),
    e1: ending('e'),
  });
  assert.deepEqual(onlySome(english, meetings(english)[0]), [{ words: 'the boat leaves at nine', from: ['s2'], not: [2] }]);
});
test('a choice nobody remembers is named; a sentence at the end, a scene of its own or another way is enough, and one that never comes together is none', () => {
  const one = door();
  const names = (value) => forgotten(value).map(({ node, at }) => `${node}@${at}`);
  assert.deepEqual(names(one), ['c1@c2']);
  const remark = door();
  remark.nodes.e1.remarks = [{ by: '程母', text: '她陪我听了。', if: { picked: 'c1.a' } }];
  assert.deepEqual(names(remark), []);
  const aside_ = door();
  aside_.nodes.s2.next = 'b1';
  aside_.nodes.s3.next = 'b1';
  aside_.nodes.b1 = { kind: 'branch', cases: [{ if: { visited: 's2' }, to: 's6' }], else: 'c2' };
  aside_.nodes.s6 = scene('她还握着手机', '（程母握着手机，没有放下。）', 'c2');
  assert.deepEqual(names(aside_), ['c1@c2'], 'the branch decides at once and forgets again: it stands on the way, no echo of it is later');
  const locked = door();
  locked.nodes.c2.options[1] = { ...locked.nodes.c2.options[1], if: { picked: 'c1.b' }, otherwise: 'locked', lockedText: '她已经听见了' };
  assert.deepEqual(names(locked), []);
  const loop = door();
  loop.nodes.s5.next = 'c1';
  assert.doesNotThrow(() => forgotten(loop));
});
test('a choice after which nothing differs is told to whoever writes, once and as no order; one that came with a script stays', async () => {
  const one = door();
  one.nodes.c1.options[1].to = 's2';
  delete one.nodes.s3;
  assert.deepEqual(forgotten(one), [{ node: 'c1', at: 's2', same: true }]);
  for (const script of [null, await readFile(new URL('./scripts/e-pawnshop.ink', import.meta.url), 'utf8')]) {
    const root = await mkdtemp(join(tmpdir(), 'story-'));
    await mkdir(join(root, 'story'));
    const outline = outlineFor(true);
    await writeFile(join(root, OUTLINE), JSON.stringify(outline));
    await agree(root);
    const written = JSON.parse(await readFile(join(root, STORY), 'utf8'));
    for (const [id, node] of Object.entries(written.nodes)) if (node.kind === 'scene') node.text = textOf(true, id);
    // both options lead to the locker, and nothing asks for the card or for the pick any more
    const { c1, c2, e3 } = written.nodes;
    delete c1.options[0].do;
    c1.options[1].to = 's2';
    c2.options[0].to = 's5';
    c2.options.push({ id: 'c', label: '自己拿着话筒', to: 's6' });
    delete e3.remarks;
    delete written.nodes.s3;
    delete written.nodes.b1;
    delete written.variables;
    await writeFile(join(root, STORY), JSON.stringify(written));
    if (script) await writeFile(join(root, 'story/script.txt'), script);
    const run = async () => (await check({}, { project: root })).lines.join('\n');
    const first = await run();
    assert.match(
      first,
      /nothing of it is an order:\n- c1 "先去哪": whatever is picked there, the same comes, and nothing asks for it later/,
    );
    assert.match(first, script ? /the choice is the author's and stays/ : /or take the choice out/);
    assert.doesNotMatch(await run(), /the same comes/, 'once');
  }
});
test('a scene of one to three lines that only those see who did something is no sketch, makes no story too big and asks for no pictures of its own', async () => {
  const outline = outlineFor(true);
  const before = sizeOf(storyOf(outline));
  outline.nodes.s7.next = 'b2';
  outline.nodes.b2 = { kind: 'branch', title: '看过录像没有', cases: [{ if: { picked: 'c1.a' }, to: 's10' }], else: 'c3' };
  outline.nodes.s10 = { kind: 'scene', title: '捧花里的卡', what: '林夏的手碰到捧花里那张卡。', next: 'c3' };
  const drawn = storyOf(outline);
  assert.deepEqual(detours(drawn), { s10: 'b2' });
  const after = sizeOf(drawn);
  assert.deepEqual(
    [
      after.scenes - before.scenes,
      after.full - before.full,
      after.onOneWay - before.onOneWay,
      after.pictures - before.pictures,
      after.each,
    ],
    [1, 0, 0, 0, before.each],
  );
  assert.deepEqual(findings(drawn, { outline }), []);
  const root = await mkdtemp(join(tmpdir(), 'story-'));
  await mkdir(join(root, 'story'));
  await writeFile(join(root, OUTLINE), JSON.stringify(outline));
  await agree(root);
  assert.match(next(await progress(root)).join('\n'), /〔s10〕 "捧花里的卡" \(one to three lines, for those only who come this way\)/);
  const written = JSON.parse(await readFile(join(root, STORY), 'utf8'));
  for (const [id, node] of Object.entries(written.nodes))
    if (node.kind === 'scene') node.text = id === 's10' ? '（她的手碰到捧花里那一角黑色。）\n周叙：你在找什么？' : textOf(true, id);
  assert.ok(aside(written, 's10'));
  assert.deepEqual(findings(written), []);
  const share = shares(written, ['s7', 's10'], 60);
  assert.deepEqual([share.s10.most, share.s10.echo, share.s7.echo], [1, true, undefined]);
  assert.match(outlineOf({ scene: 's10', ...share.s10, lines: [] }, 'x')[0], /pictures of other scenes/);
  written.nodes.s7.next = 's10';
  assert.deepEqual(
    findings(written)
      .filter((one) => one.node === 's10')
      .map((one) => one.code),
    ['craft_thin'],
    'everybody sees it: then it is a sketch',
  );
});
test('what the person has already is said before an outline is written, and never again; before anything is drawn, the meeting places are read once, in both modes', async () => {
  for (const mode of ['steps', 'auto']) {
    const home = await mkdtemp(join(tmpdir(), 'story-'));
    const root = join(home, 'now');
    const old = join(home, 'before');
    for (const at of [root, old]) await mkdir(join(at, 'story'), { recursive: true });
    await writeFile(
      join(old, OUTLINE),
      JSON.stringify({ title: '签', language: 'zh', agreed: '2026-12-22', truth: '全岛抽签决定谁嫁给老师。' }),
    );
    await setMode(root, mode);
    const outline = outlineFor(true);
    delete outline.nodes.e3.remarks;
    const run = async (what) => (await what({}, { project: root })).lines.join('\n');
    for (const before of [await run(show), await run(check)]) {
      assert.match(before, /an empty page until its title stands there/);
      assert.match(before, /"签": 全岛抽签决定谁嫁给老师。/);
    }
    await writeFile(join(root, OUTLINE), JSON.stringify(outline));
    const first = await run(check);
    assert.doesNotMatch(first, /全岛抽签/);
    assert.match(first, mode === 'auto' ? /pominis story agree/ : /leave the word to the person/);
    await agree(root);
    const written = JSON.parse(await readFile(join(root, STORY), 'utf8'));
    for (const [id, node] of Object.entries(written.nodes)) if (node.kind === 'scene') node.text = textOf(true, id);
    await writeFile(join(root, STORY), JSON.stringify(written));
    assert.match(await run(check), /NOW: paths meet again.*\n.*fewest words/);
    const read = await run(meet);
    assert.match(read, /WHERE PATHS MEET\ns4 and c2: 2 paths lead here/);
    assert.match(read, /If somebody has asked you to read this: answer them, and change nothing/);
    assert.match(await run(check), /NOW: who and where/, 'once');
    written.nodes.s4.text += '\n林舟：姐，我在这儿。';
    await writeFile(join(root, STORY), JSON.stringify(written));
    assert.match(await run(check), /NOW: who and where/, 'a repair is not read again by itself');
    assert.match(await run(meet), /s4 and c2: 2 paths/);
  }
});
test('how many come to each ending if every way were taken as often, and how much one viewing shows; not said of a story with circles', () => {
  const one = door();
  one.nodes.c1.options.push({ id: 'c', label: '走开', to: 'e3' });
  one.nodes.e3 = ending('门外');
  const { endings, shown } = oddsOf(one, enumerateRoutes(one));
  assert.deepEqual(Object.fromEntries(Object.entries(endings).map(([id, share]) => [id, hundredth(share)])), { e1: 33, e2: 33, e3: 33 });
  assert.deepEqual(shown, [1 / 5, 3 / 5]);
  const loop = door();
  loop.nodes.s5.next = 'c1';
  assert.equal(oddsOf(loop, enumerateRoutes(loop)), null);
});

test('what a pick does later stands at the option, whether a thing has a name, the pick itself is asked for, or the scene behind it', () => {
  const one = story(
    {
      s1: scene('红点', '开始。', 'c1'),
      c1: choice('她把手机递过来。', ['按下去', 's2'], ['交给程砚', 's3', { do: [{ add: 'trust', by: 1 }] }], ['放下', 's4']),
      s2: scene('十一秒', '听。', 'c2'),
      s3: scene('原话', '他说。', 'c2'),
      s4: scene('没听', '沉默。', 'c2'),
      c2: choice('出去吗？', ['出去', 'b1'], ['求她', 'e2', { if: { picked: 'c1.a' } }]),
      b1: {
        ...{ kind: 'branch', title: '信不信', else: 'e2' },
        cases: [
          { if: { all: [{ var: 'trust', is: '>=', value: 1 }, { not: { picked: 'c1.a' } }] }, to: 'e1' },
          { if: { visited: 's4' }, to: 'e2' },
        ],
      },
      e1: ending('两百个人'),
      e2: ending('两把椅子', { remarks: [{ by: '她', text: '你听见了。', if: { picked: 'c1.a' } }] }),
    },
    { variables: { trust: { type: 'int', initial: 0, min: 0, max: 3 } } },
  );
  const at = Object.fromEntries(
    Object.entries(laterIn(one)).map(([way, places]) => [way, places.map(({ node, way: to }) => [node, to].filter(Boolean).join('.'))]),
  );
  assert.deepEqual(at, { 'c1.a': ['c2.b', 'b1.0', 'e2'], 'c1.b': ['b1.0'], 'c1.c': ['b1.1'] });
  assert.deepEqual(
    deedsOf(one).map(({ of, seen, used }) => [[of.node, of.way].filter(Boolean).join('.'), seen, used.length]),
    [
      ['c1.a', false, 3],
      ['s4', true, 1],
    ],
  );
  assert.deepEqual(laterIn(door()), {});
});
test('a story with more paths than one reads: every pick is on one that is read, and the sheet says that it is not all of them', () => {
  // nine choices in a row, two ways each: 512 paths
  const row = { s1: scene('开始', '走。', 'c1') };
  for (let n = 1; n <= 9; n += 1) {
    const next = n < 9 ? `c${n + 1}` : 'e1';
    row[`c${n}`] = choice(`第${n}次？`, ['左', `l${n}`], ['右', `r${n}`]);
    for (const side of ['l', 'r']) row[`${side}${n}`] = scene(`${side}${n}`, `${side}${n}。`, next);
  }
  const long = story({ ...row, e1: ending('到了') });
  assert.equal(enumerateRoutes(long).capped, true);
  // a room one looks round in
  const room = story({
    s1: scene('房间', '一间房。', 'c1'),
    c1: choice('看哪里？', ['抽屉', 's2'], ['窗', 's3'], ['床底', 's4'], ['走', 's5']),
    s2: scene('抽屉', '一把钥匙。', 'c1'),
    s3: scene('窗', '雨。', 'c1'),
    s4: scene('床底', '一只鞋。', 'c1'),
    s5: scene('门', '门开了。', 'e1'),
    e1: ending('走廊'),
  });
  for (const one of [long, room]) {
    const { keys, whole } = pathsOf(one);
    assert.equal(whole, false);
    const text = sheet(
      one,
      meetings(one).map(({ id }) => id),
      1e6,
    ).lines.join('\n');
    assert.match(text, /Not every path is here/);
    assert.match(text, new RegExp(`These are ${keys.length} of them`));
    const met = new Set(
      meetings(one).flatMap(({ ways }) => ways.flatMap(({ picks }) => picks.map(({ node, option }) => `${node}.${option}`))),
    );
    for (const [id, node] of Object.entries(one.nodes))
      if (node.kind === 'choice' && id !== 'c9')
        for (const option of node.options) if (option.to !== 's5') assert.ok(met.has(`${id}.${option.id}`), `${id}.${option.id}`);
  }
  const last = meetings(room).find(({ id }) => id === 's5') ?? meetings(room).find(({ id }) => id === 'c1');
  assert.ok(
    last.ways.some(({ scenes }) => ['s2', 's3', 's4'].every((id) => scenes.includes(id))),
    'also who has looked at everything',
  );
  const all = door();
  assert.equal(pathsOf(all).whole, true);
  assert.doesNotMatch(sheet(all, ['c2']).lines.join('\n'), /Not every path/);
});
