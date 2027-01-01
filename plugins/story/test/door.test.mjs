/** pominis/dev/sandbox.sh run node --test plugins/story/test/door.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayback, stepPlayback } from '../core.mjs';
import { NOTHING_SEEN, doorOf, explored, keepExploration, pickedBefore, readExploration } from './parts.mjs';

const scene = (title, to) => ({ kind: 'scene', title, text: `林夏：${title}。`, next: to });
const ending = (title, more = {}) => ({ kind: 'ending', title, ...more });
const choice = (prompt, ...options) => ({
  kind: 'choice',
  ...(prompt ? { prompt } : {}),
  options: options.map(([label, to, more], n) => ({ id: 'abc'[n], label, to, ...more })),
});
const story = (nodes) => ({
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '门', aspect: '9:16' },
  languages: { default: 'zh-CN' },
  start: 's1',
  nodes,
});
/** c1 parts, c2 stands on one side with two endings, c3 on the other with two. */
const four = (more = {}) =>
  story({
    s1: scene('一', 'c1'),
    c1: choice('门在往下转。', ['出去', 's2'], ['留下', 's3']),
    s2: scene('二', 'c2'),
    s3: scene('三', 'c3'),
    c2: choice('他伸着手。', ['给他', 's4'], ['不给', 's5']),
    c3: choice('', ['接住', 's6'], ['放手', 's7']),
    s4: scene('四', 'e1'),
    s5: scene('五', 'e2'),
    s6: scene('六', 'e3'),
    s7: scene('七', 'e4'),
    e1: ending('甲'),
    e2: ending('乙'),
    e3: ending('丙'),
    e4: ending('丁'),
    ...more,
  });
/** One viewing with these picks: what is on screen at its end, and what this viewer knows by then. */
function watch(one, picks, known = NOTHING_SEEN, start = 'beginning') {
  let now = stepPlayback(createPlayback(one, null, {}), { type: 'restart' }).state;
  if (start !== 'beginning') now = stepPlayback(now, { type: 'goto', start }).state;
  const todo = [...picks];
  let seen = explored(known, now);
  for (let n = 0; n < 60 && now.phase !== 'ended'; n += 1) {
    now = stepPlayback(now, { type: 'next' }).state;
    seen = explored(seen, now);
    if (now.choice) {
      now = stepPlayback(stepPlayback(now, { type: 'tick', dt: 0.5 }).state, { type: 'pick', optionId: todo.shift() }).state;
      seen = explored(seen, now);
    }
  }
  assert.equal(now.phase, 'ended');
  return { seen, log: now.log, ending: now.ending.id };
}

test('the end page leads to the nearest choice with an ending behind it nobody has seen, in its own words, until all are seen', () => {
  const one = four();
  let at = watch(one, ['a', 'a']);
  assert.equal(at.ending, 'e1');
  let door = doorOf(one, at.seen, at.log);
  assert.deepEqual(door, {
    choice: 'c2',
    words: '他伸着手。',
    start: { choice: 'c2', secondsBefore: 3 },
    answer: '不给',
    behind: { node: 's5', picks: ['a', 'b'] },
  });
  at = watch(one, ['a', 'b'], at.seen);
  assert.equal(at.ending, 'e2');
  door = doorOf(one, at.seen, at.log);
  assert.equal(door.choice, 'c1', 'both behind the last choice are seen: back to it would open nothing');
  assert.equal(door.words, '门在往下转。');
  at = watch(one, ['b', 'a'], at.seen);
  door = doorOf(one, at.seen, at.log);
  assert.deepEqual([door.choice, door.words], ['c3', '接住 / 放手'], 'without a question: what one can do');
  const back = watch(one, ['a', 'a'], at.seen);
  door = doorOf(one, back.seen, back.log);
  assert.deepEqual(
    door,
    {
      choice: 'c3',
      words: '接住 / 放手',
      start: { choice: 'c3', secondsBefore: 3, picks: ['b'] },
      answer: '放手',
      behind: { node: 's7', picks: ['b', 'b'] },
    },
    'a choice of another viewing, in the state of that time',
  );
  const there = watch(one, ['b'], back.seen, door.start);
  assert.equal(there.ending, 'e4');
  assert.equal(doorOf(one, there.seen, there.log), null);
});
test('nothing is said of a hidden ending, of a way that breaks off, or of one that needs what this viewer has not done', () => {
  const hidden = four({
    e2: ending('乙', { hidden: true }),
    c1: choice('门在往下转。', ['出去', 's2'], ['留下', 's8']),
    s8: scene('八', 'e9'),
    e9: ending('塌了', { setback: true }),
  });
  const at = watch(hidden, ['a', 'a']);
  assert.equal(doorOf(hidden, at.seen, at.log), null);
  const once = four({
    c2: choice('他伸着手。', ['给他', 's4'], ['不给', 's5', { if: { picked: 'c1.b' }, otherwise: 'locked', lockedText: '你出去了' }]),
  });
  const locked = watch(once, ['a', 'a']);
  assert.equal(doorOf(once, locked.seen, locked.log).choice, 'c1');
});
test('an option picked before is marked, unless what was done before makes it lead to an ending nobody has seen; then the door leads there', () => {
  const one = story({
    s1: scene('一', 'c1'),
    c1: choice('谁先说？', ['让她按', 's2'], ['我先说', 's3']),
    s2: scene('二', 'c2'),
    s3: scene('三', 'c2'),
    c2: choice('外面有两百个人。', ['出去说', 's4'], ['求她', 's5']),
    s4: scene('四', 'b1'),
    s5: scene('五', 'b2'),
    b1: { kind: 'branch', cases: [{ if: { picked: 'c1.b' }, to: 'e1' }], else: 'e2' },
    b2: { kind: 'branch', cases: [{ if: { picked: 'c1.b' }, to: 'e3' }], else: 'e5' },
    e1: ending('门没锁'),
    e2: ending('两百个人'),
    e3: ending('明天去看她'),
    e5: ending('两把空椅子'),
  });
  let at = watch(one, ['a', 'a']);
  at = watch(one, ['a', 'b'], at.seen);
  assert.deepEqual([doorOf(one, at.seen, at.log).choice, at.seen.taken.length], ['c1', 3]);
  const open = (picks) => [{ node: 'c1', kind: 'choice', done: true, option: picks }];
  assert.deepEqual(pickedBefore(one, at.seen, []), ['c1.a']);
  assert.deepEqual(pickedBefore(one, at.seen, open('a')), ['c2.a', 'c2.b']);
  assert.deepEqual(pickedBefore(one, at.seen, open('b')), [], 'both lead somewhere new now');
  at = watch(one, ['b', 'a'], at.seen);
  assert.equal(at.ending, 'e1');
  assert.deepEqual(doorOf(one, at.seen, at.log), {
    choice: 'c2',
    words: '外面有两百个人。',
    start: { choice: 'c2', secondsBefore: 3 },
    answer: '求她',
    behind: { node: 's5', picks: ['b', 'b'] },
  });
  assert.deepEqual(pickedBefore(one, at.seen, open('b')), ['c2.a']);
  assert.equal(doorOf(one, watch(one, ['b', 'b'], at.seen).seen, []), null);
});
test('what was picked is known on another day, unless the option is called something else by then', () => {
  const kept = new Map();
  const store = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
  const one = four();
  const at = watch(one, ['a', 'b']);
  assert.deepEqual([...at.seen.taken].sort(), ['c1.a', 'c2.b']);
  keepExploration(store, 'x', one, at.seen);
  assert.deepEqual([...readExploration(store, 'x', one).taken].sort(), ['c1.a', 'c2.b']);
  const other = four();
  other.nodes.c2.options[1].label = '关上门';
  assert.deepEqual(readExploration(store, 'x', other).taken, ['c1.a']);
  const old = JSON.parse(kept.get([...kept.keys()][0]));
  delete old.taken;
  kept.set([...kept.keys()][0], JSON.stringify(old));
  assert.deepEqual(readExploration(store, 'x', one).taken, [], 'kept by an older player');
});

test('a story whose every ending goes on in the next episode still has endings nobody has seen: they open doors; beside one that is over they do not', () => {
  const goes = (title) => ending(title, { continues: true });
  const on = four({ e1: goes('甲'), e2: goes('乙'), e3: goes('丙'), e4: goes('丁') });
  let at = watch(on, ['a', 'a']);
  assert.equal(doorOf(on, at.seen, at.log)?.answer, '不给');
  const mixed = four({ e1: goes('甲'), e2: goes('乙'), e3: ending('丙'), e4: goes('丁') });
  at = watch(mixed, ['a', 'a']);
  assert.equal(doorOf(mixed, at.seen, at.log)?.choice, 'c1', 'only the one where the story is over');
});
