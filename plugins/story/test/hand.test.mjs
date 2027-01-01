/** A story made by hand, without an assistant.   pominis/dev/sandbox.sh run node --test plugins/story/test/hand.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  UNFINISHED,
  UNIT,
  beginsOps,
  betweenOps,
  boardPlaces,
  cardSize,
  emptyStoryOp,
  followOps,
  intoOps,
  inverseOf,
  kept,
  lacks,
  loose,
  morePictures,
  newLinesOps,
  linesOps,
  numbered,
  pastedLines,
  readingOrder,
  spokenOps,
  spread,
} from './parts.mjs';
import { applyOps, linesOf, validateStory } from '../core.mjs';
import plugin, { history } from '../server.mjs';

const text = { scene: 'x', choice: '', ending: 'x', optionA: '', optionB: '' };
const run = (story, ops) => {
  const next = applyOps(story, ops);
  assert.ok(next.ok, JSON.stringify(next.error));
  return next.story;
};
const places = (story) => Object.fromEntries(Object.entries(boardPlaces(story)).map(([id, at]) => [id, kept(at)]));
/** What the page does for a press on Scene, Choice, Ending with that card chosen; nothing chosen: the first one. */
const add = (story, kind, from) => {
  const named = { ...text, scene: numbered(story, (n) => `第 ${n} 场`), ending: numbered(story, (n) => `结局 ${n}`) };
  if (!story) {
    const first = run(null, [emptyStoryOp('未命名的故事', 'zh-CN')]);
    return {
      id: 's1',
      story: run(first, [{ op: 'addScene', id: 's1', title: named.scene, at: { x: 0, y: 0 } }, ...beginsOps(first, kind, 's1')]),
    };
  }
  const { id, ops } = followOps(story, places(story), kind, from, named);
  return { id, story: run(story, ops) };
};
const say = (story, id, words) => run(story, newLinesOps(story, id, 0, words));
const small = () => {
  let { story } = add(null, 'scene');
  story = say(story, 's1', ['（门铃响了。）', '阿青：你好？']);
  ({ story } = add(story, 'choice', 's1'));
  story = run(story, [
    { op: 'setField', node: 'c1', option: 'a', field: 'label', value: '翻过来' },
    { op: 'setField', node: 'c1', option: 'b', field: 'label', value: '放回去' },
  ]);
  ({ story } = add(story, 'scene', 'c1'));
  story = say(story, 's2', ['（她的名字。）']);
  ({ story } = add(story, 'ending', 's2'));
  ({ story } = add(story, 'scene', 'c1'));
  story = say(story, 's3', ['（灯灭了。）']);
  ({ story } = add(story, 'scene', 's3'));
  story = say(story, 's4', ['老周：我要。']);
  ({ story } = add(story, 'ending', 's4'));
  return story;
};
const over = (story) => {
  const at = boardPlaces(story);
  const ids = Object.keys(at);
  return ids.flatMap((a, i) =>
    ids
      .slice(i + 1)
      .filter((b) => {
        const [p, q, s, t] = [at[a], at[b], cardSize(story, a), cardSize(story, b)];
        return p.x < q.x + t.width && q.x < p.x + s.width && p.y < q.y + t.height && q.y < p.y + s.height;
      })
      .map((b) => `${a} ${b}`),
  );
};

test('a story is in the language it is written in, not the one the window shows; one that has a voice, or was told a language, keeps it', () => {
  const begun = (tongue) =>
    run(null, [
      emptyStoryOp('Untitled', tongue),
      { op: 'addScene', id: 's1', title: 'Scene 1' },
      { op: 'setField', field: 'start', value: 's1' },
    ]);
  const write = (story, words) => run(story, spokenOps(story, newLinesOps(story, 's1', 0, [words])));
  const own = (story) => story.languages.default;
  assert.equal(own(write(begun('en'), '（门铃响了一声。）')), 'zh-CN');
  assert.equal(own(write(begun('zh-CN'), '(The bell rings.)')), 'en');
  assert.equal(own(write(begun('en'), '（……）')), 'en');
  assert.equal(own(write(begun('en'), 'ドアが開く。')), 'ja');
  assert.equal(own(write(begun('en'), '문이 열린다.')), 'ko');
  assert.equal(own(write(begun('ja'), '結婚式。')), 'ja', 'signs alone may be either');
  assert.equal(own(write(begun('es'), 'La puerta cede.')), 'es');
  const long = write(write(begun('en'), 'The bell rings once more.'), '门铃又响了一声。');
  assert.equal(own(long), 'en');
  const chosen = begun('en');
  assert.deepEqual(spokenOps(chosen, [{ op: 'setField', field: 'languages.default', value: 'zh-CN' }]).length, 1);
});
test('the first scene makes the story, and what is added goes on from the card that is chosen: 4 scenes, 1 choice, 2 endings without drawing a line', () => {
  const story = small();
  assert.equal(story.start, 's1');
  assert.equal(story.nodes.s1.next, 'c1');
  assert.deepEqual(
    story.nodes.c1.options.map((one) => one.to),
    ['s2', 's3'],
  );
  assert.equal(story.nodes.s2.next, 'e1');
  assert.equal(story.nodes.s3.next, 's4');
  assert.equal(story.nodes.s4.next, 'e2');
  assert.deepEqual(
    validateStory(story).filter((one) => one.level === 'error'),
    [],
  );
  assert.deepEqual(lacks(story, readingOrder(story)), []);
  assert.deepEqual(over(story), []);
  assert.equal(story.nodes.s4.title, '第 4 场');
  assert.equal(story.nodes.e2.title, '结局 2');
  assert.equal(followOps(story, places(story), 'scene', 'e1', text), null, 'nothing follows an ending');
  assert.equal(followOps(story, places(story), 'scene', 's1', text), null, 'nor a scene that goes on already');
});
test('what lacks is said card by card, as something to do; the checker calls it the same and nothing else', () => {
  let { story } = add(null, 'scene');
  assert.deepEqual(lacks(story, readingOrder(story)), [{ node: 's1', key: 'story.lacks.empty' }, { key: 'story.lacks.ending' }]);
  story = say(story, 's1', ['阿青：你好？']);
  assert.equal(lacks(story, readingOrder(story))[0].key, 'story.lacks.next');
  ({ story } = add(story, 'choice', 's1'));
  assert.deepEqual(lacks(story, readingOrder(story))[0], { node: 'c1', option: 'a', key: 'story.lacks.option' });
  for (const one of validateStory(story).filter((found) => found.level === 'error')) assert.ok(UNFINISHED.has(one.code), one.code);
  const loosely = run(small(), [{ op: 'addScene', id: 's9', title: '多出来的', text: '（一个人。）', next: 'e1', at: { x: 0, y: 400 } }]);
  assert.deepEqual(lacks(loosely, readingOrder(loosely)), [{ node: 's9', key: 'story.lacks.alone' }]);
  const nowhere = run(small(), [{ op: 'removeNode', id: 's1' }]);
  assert.equal(lacks(nowhere, readingOrder(nowhere))[0].key, 'story.lacks.start');
  assert.deepEqual(
    beginsOps(nowhere, 'scene', 's5'),
    [{ op: 'setField', field: 'start', value: 's5' }],
    'the next scene is where it begins',
  );
});
test('a card goes into a line: a new one, or one that lay beside it; only what comes after it makes room', () => {
  const story = small();
  const at = places(story);
  const { id, ops } = betweenOps(story, at, 'scene', 's3', 'next', { ...text, scene: '新的' });
  const now = run(story, ops);
  assert.equal(now.nodes.s3.next, id);
  assert.equal(now.nodes[id].next, 's4');
  assert.deepEqual(over(now), []);
  assert.ok(Math.abs(places(now).e1.x - at.e1.x) < 1, 'the other way stays');
  assert.ok(places(now).e2.x > at.e2.x);
  const choice = run(story, betweenOps(story, at, 'choice', 'c1', 'opt-a', text).ops);
  assert.equal(choice.nodes.c1.options[0].to, 'c2');
  assert.deepEqual(
    choice.nodes.c2.options.map((one) => one.to),
    ['s2', undefined], // the other option is the new one: where it leads is asked
  );
  const lying = run(story, [{ op: 'addScene', id: 's7', title: '散的', at: { x: 0, y: 500 } }]);
  assert.ok(loose(lying, 's7'));
  assert.ok(!loose(lying, 's3'));
  const put = run(lying, intoOps(lying, places(lying), 's7', 's1', 'next'));
  assert.equal(put.nodes.s1.next, 's7');
  assert.equal(put.nodes.s7.next, 'c1');
  assert.deepEqual(over(put), []);
  assert.deepEqual(intoOps(lying, places(lying), 's3', 's1', 'next'), [], 'one that has its place already stays there');
});
test('a text pasted into a scene becomes its lines, and pictures of later lines stay with them', () => {
  assert.equal(pastedLines('one line'), null);
  assert.deepEqual(pastedLines(' （门。）\r\n\r\n阿青：喂？ \n老周：走吧。'), ['（门。）', '阿青：喂？', '老周：走吧。']);
  let { story } = add(null, 'scene');
  story = run(story, linesOps(story, 's1', 1, '（门。）', ['阿青：喂？', '老周：走吧。']));
  assert.deepEqual(
    linesOf(story.nodes.s1.text).map((one) => one.name),
    ['', '阿青', '老周'],
  );
  story = run(story, [{ op: 'setPictures', node: 's1', pictures: [{ item: 'assets/a.png' }, { item: 'assets/b.png', from: 3 }] }]);
  story = run(story, newLinesOps(story, 's1', 1, ['（风。）', '（灯。）']));
  assert.equal(story.studio.clips.s1.pictures[1].from, 5);
  assert.equal(linesOf(story.nodes.s1.text)[4].name, '老周');
});
test('own pictures: after each other on the line they were let go on; on a scene from afar a line each, those without one first', () => {
  let { story } = add(null, 'scene');
  story = say(story, 's1', ['（一。）', '（二。）', '（三。）']);
  assert.deepEqual(morePictures([], 1, ['a', 'b']), [{ item: 'a' }, { item: 'b', at: 0.5 }]);
  story = run(story, [{ op: 'setPictures', node: 's1', pictures: [{ item: 'x' }] }]);
  assert.deepEqual(spread(story, 's1', ['a', 'b', 'c']), [
    { item: 'x' },
    { item: 'a', from: 2 },
    { item: 'b', from: 3 },
    { item: 'c', from: 3, at: 0.5 },
  ]);
  const empty = add(null, 'scene').story;
  const seen = run(empty, [{ op: 'setPictures', node: 's1', pictures: spread(empty, 's1', ['a']) }]);
  assert.notEqual(lacks(seen, ['s1'])[0].key, 'story.lacks.empty', 'a scene with a picture and no words is something');
});
test('everything can be taken back to the board without a story, and the file goes with it', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hand-'));
  const routes = plugin({ project: async () => ({ path: root }), readJson: async (req) => req.body, HttpError: Error });
  const at = { params: { project: 'p' } };
  const apply = async (operations) => {
    const now = await routes['GET /projects/:project/story'](at);
    const said = await routes['POST /projects/:project/story/apply']({
      ...at,
      req: { body: { expectedRevision: now.revision, operations } },
    });
    assert.ok(!said.refused, JSON.stringify(said.refused));
    return said;
  };
  const first = [
    emptyStoryOp('未命名的故事', 'zh-CN'),
    { op: 'addScene', id: 's1', title: '第 1 场' },
    { op: 'setField', field: 'start', value: 's1' },
  ];
  const back = inverseOf(null, first);
  assert.ok(back.ok);
  assert.equal((await apply(first)).story.start, 's1');
  assert.ok(existsSync(join(root, 'story/story.json')));
  assert.equal((await apply(back.inverse)).story, null);
  assert.ok(!existsSync(join(root, 'story/story.json')));
  assert.equal((await apply(first)).story.nodes.s1.title, '第 1 场', 'and forth again');
  assert.equal((await apply([{ op: 'replace', story: null }])).story, null);
  await mkdir(join(root, 'x'));
  await writeFile(join(root, 'x/y'), '');
  assert.equal(await readFile(join(root, 'x/y'), 'utf8'), '');
});

// ---------------------------------------------------------------- the assistant joins
const { ownFace, ownScenes, readHand } = await import('../hand.mjs');
const { check: checked, draw } = await import('../actions.mjs');
const { check, next, progress } = await import('../plan.mjs');
/** The small story as the page saved it, with one scene and one ending taken out again. */
test("the cards an assistant has changed are marked; its turn taken back with OpenFilm's Undo leaves what somebody has written since, and no mark", async () => {
  const root = await mkdtemp(join(tmpdir(), 'turn-'));
  const routes = plugin({ project: async () => ({ path: root }), readJson: async (req) => req.body, HttpError: Error });
  const at = { params: { project: 'p' } };
  const file = join(root, 'story/story.json');
  const now = () => routes['GET /projects/:project/story'](at);
  const apply = async (operations) =>
    routes['POST /projects/:project/story/apply']({ ...at, req: { body: { expectedRevision: (await now()).revision, operations } } });
  const turn = (begins) => routes['POST /projects/:project/story/turn']({ ...at, req: { body: { begins, turn: 't1' } } });
  await apply([{ op: 'replace', story: small() }]);
  const before = await readFile(file, 'utf8');
  await turn(true);
  await writeFile(file, before.replace('阿青：你好？', '阿青：谁？'));
  await turn(false);
  const after = await readFile(file, 'utf8');
  assert.deepEqual(Object.keys((await now()).assistantTurn.was), ['s1']);
  await apply([
    { op: 'setField', node: 's1', field: 'text', value: '（门铃响了两声。）\n阿青：谁？' },
    { op: 'setField', node: 's3', field: 'title', value: '黑' },
  ]);
  assert.deepEqual(Object.keys((await now()).assistantTurn.was), ['s1'], 'their line is still in it');
  await writeFile(file, history.merge['story/story.json'](after, await readFile(file, 'utf8'), before).text); // as studio/server/history-turns.mjs does it
  const { story, assistantTurn } = await now();
  assert.equal(story.nodes.s1.text, '（门铃响了两声。）\n阿青：你好？');
  assert.equal(story.nodes.s3.title, '黑');
  assert.equal(assistantTurn, null);
});

const begun = async () => {
  const root = await mkdtemp(join(tmpdir(), 'joins-'));
  const routes = plugin({ project: async () => ({ path: root }), readJson: async (req) => req.body, HttpError: Error });
  const at = { params: { project: 'p' } };
  const apply = async (operations) => {
    const now = await routes['GET /projects/:project/story'](at);
    const said = await routes['POST /projects/:project/story/apply']({
      ...at,
      req: { body: { expectedRevision: now.revision, operations } },
    });
    assert.ok(!said.refused, JSON.stringify(said.refused));
  };
  await apply([{ op: 'replace', story: small() }]);
  await apply([
    { op: 'setField', node: 's3', field: 'text', value: null },
    { op: 'removeNode', id: 'e2' },
  ]);
  const file = join(root, 'story/story.json');
  return {
    root,
    apply,
    read: async () => JSON.parse(await readFile(file, 'utf8')),
    write: (story) => writeFile(file, JSON.stringify(story)),
  };
};
test('a story begun by hand is finished only when they ask, and the assistant is told what is theirs and what lacks', async () => {
  const { root } = await begun();
  const said = next(await progress(root)).join('\n');
  assert.match(said, /building this story themselves.*word for word/);
  assert.match(said, /- s3 "第 3 场", after "放回去" of c1; goes on to s4 "第 4 场"/);
  assert.match(said, /- s4 "第 4 场": This leads nowhere yet/);
  assert.match(said, /when they have asked you to finish it/);
  assert.match(said, /asked for something else.*do only that/);
  assert.doesNotMatch(said, /〔|outline/);
  assert.deepEqual((await check(root)).lines, next(await progress(root)), 'a check asks for no repair of a story somebody is still at');
  const { steps } = await progress(root);
  assert.deepEqual(
    steps.slice(0, 2).map((one) => one.state),
    ['done', 'now'],
  );
});
test('what they wrote is theirs: finished by an assistant it stands; when some of it is gone the assistant is told once', async () => {
  const { root, read, write, apply } = await begun();
  const story = await read();
  assert.deepEqual((await readHand(root)).scenes.s1, ['（门铃响了。）', '阿青：你好？']);
  assert.equal((await readHand(root)).words['c1 a'], '翻过来');
  assert.ok(!Object.values((await readHand(root)).words).some((one) => /^结局/.test(one)), "a name the page gave is nobody's words");
  story.nodes.s3.text = '（灯灭了，又亮了。）\n阿青：谁在那儿？';
  story.nodes.s4.next = 'e9';
  story.nodes.e9 = { kind: 'ending', title: '灯又亮了' };
  await write(story);
  const fine = (await checked({}, { project: root })).lines.join('\n');
  assert.doesNotMatch(fine, /no longer stand/);
  assert.match(fine, /It holds/);
  assert.match(fine, /stop, the story is whole[^\n]*\[Play it\]/, 'nobody who asked for words gets faces planned');
  assert.doesNotMatch(fine, /who and where/);
  assert.doesNotMatch(fine, /sketch|Begin with a line|narrator/, "nobody mends the person's own scenes");
  assert.deepEqual(ownScenes(await readHand(root), await read()), ['s1', 's2', 's4']);
  story.nodes.s1.text = '（门铃响了一声。）\n阿青：你好？';
  story.nodes.c1.options[0].label = '翻过来看看背面';
  await write(story);
  const told = (await checked({}, { project: root })).lines.join('\n');
  assert.match(told, /no longer stand in the story:\n- s1: （门铃响了。）\n- c1 a: 翻过来\nPut them back/);
  assert.doesNotMatch((await checked({}, { project: root })).lines.join('\n'), /no longer stand/);
  await apply([{ op: 'setField', node: 's1', field: 'text', value: '阿青：喂？' }]);
  assert.deepEqual((await readHand(root)).scenes.s1, ['阿青：喂？']);
});
test("their own picture is somebody's face before anybody has described them, and it stays the face; pictures of one scene do not wait for the rest of the story", async () => {
  const { root, write, read } = await begun();
  await mkdir(join(root, 'assets/images'), { recursive: true });
  await writeFile(join(root, 'assets/images/me.png'), 'x');
  assert.equal(await ownFace(root, '阿青', 'assets/images/none.png'), false);
  assert.equal(await ownFace(root, '阿青', '../me.png'), false);
  assert.equal(await ownFace(root, '阿青', 'assets/images/me.png'), true);
  assert.deepEqual((await progress(root)).brought, { 阿青: 'assets/images/me.png' });
  const asked = (await draw({ scene: 's1' }, { project: root })).lines.join('\n');
  assert.match(asked, /their own pictures.*\n- 阿青: assets\/images\/me.png\nNOW: who and where\. Write story\/looks\.json/);
  assert.match(asked, /Then `pominis story draw s1` again/);
  assert.doesNotMatch(asked, /Not done yet/);
  await writeFile(
    join(root, 'story/looks.json'),
    JSON.stringify({ style: 'x', looks: [{ name: '阿青', look: '短头发，深色外套，二十多岁。' }] }),
  );
  assert.match((await draw({ scene: 's1' }, { project: root })).lines.join('\n'), /Repair story\/looks\.json[^\n]*\n- must: No place/);
  assert.match((await check(root)).lines.join('\n'), /must: story\/looks\.json: No place/);
  const face = (await progress(root)).about.looks[0];
  assert.equal(face.picture, 'assets/images/me.png');
  assert.equal(face.brought, true);
  assert.equal(face.agreed, false);
  await write(await read());
  assert.deepEqual((await progress(root)).brought, {}, 'described, they stand among the others');
});
