/** The bar at the foot of the player: the whole film on one line, the questions on it, what an answer changes (core/way.ts, player/Bar.tsx).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayback, stepPlayback } from '../core.mjs';
import { clockOf, keyAction, pointAt, wayOf } from './parts.mjs';

const story = {
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '门', aspect: '16:9' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: { kind: 'scene', title: '一', next: 's2' },
    s2: { kind: 'scene', title: '二', next: 'c1' },
    c1: {
      kind: 'choice',
      prompt: '开不开？',
      timer: 6,
      timeout: { to: 's3' },
      options: [
        { id: 'a', label: '开', to: 's3' },
        { id: 'b', label: '不开', to: 's4' },
      ],
    },
    s3: { kind: 'scene', title: '三', text: '林夏：一。\n林夏：二。\n林夏：三。', next: 'c2' },
    s4: { kind: 'scene', title: '四', next: 'e1' },
    c2: {
      kind: 'choice',
      prompt: '走不走？',
      options: [
        { id: 'a', label: '走', to: 'e1' },
        { id: 'b', label: '再看', to: 's3' },
      ],
    },
    e1: { kind: 'ending', title: '甲' },
  },
};
const clips = { s1: { seconds: 10, url: 's1.mp4' }, s2: { seconds: 20, url: 's2.mp4' }, s4: { seconds: 8, url: 's4.mp4' } };
const pictures = { s3: [{ url: 'one.jpg' }, { url: 'last.jpg', from: 3 }] };
const run = (...events) => events.reduce((now, event) => stepPlayback(now, event).state, createPlayback(story, clips, { pictures }));
const start = { type: 'restart' };
const until = (seconds) => ({ type: 'mediaTime', seconds });
const pick = (optionId) => ({ type: 'pick', optionId });
const wait = { type: 'tick', dt: 0.5 };
/** To the first question, half a second into its time. */
const asked = [start, until(10), until(14.5)];

/** Rounded, for sums of parts of seconds. */
const near = (value) => Math.round(value * 1000) / 1000;
const said = (state, spoken) => {
  const { now, reach, total, dots, marks } = wayOf(state, spoken);
  return {
    now: near(now),
    reach: near(reach),
    total: total === null ? null : near(total),
    dots: dots.map(({ at }) => near(at)),
    marks: marks.map(({ at }) => near(at)),
  };
};
/** What each line of the third scene takes to be read. */
const line = 1.5 + 0.06 * (2 + 3 * 3);
/** The second question has no clock: it takes as long as it is read. */
const reads = 1.5 + 0.06 * (1 + 3 * 6);

test('nothing is on it before the story runs; then all of it, by the way nobody presses, with a mark at each question', () => {
  assert.equal(wayOf(createPlayback(story, clips, { pictures })), null);
  // ten seconds and twenty, the question over the last six of them; then three lines, and a question without a clock
  const last = near(30 + 3 * line);
  assert.deepEqual(said(run(start, until(4))), { now: 4, reach: 24, total: near(last + reads), dots: [], marks: [24, last] });
  const way = wayOf(run(start, until(4)));
  assert.deepEqual([near(way.share(0)), near(way.share(way.total)), near(way.share(way.total / 2))], [0, 1, 0.5]);
  assert.equal(near(way.moment(way.share(17))), 17);
});

test('one can drag back, and forward up to the question, never past it', () => {
  const now = run(start, until(10), until(5));
  const way = wayOf(now);
  assert.equal(way.now, 15);
  assert.deepEqual(way.start(3), { node: 's1', at: 3 });
  assert.deepEqual(way.start(22), { node: 's2', at: 12 });
  assert.deepEqual(way.start(1000), { node: 's2', at: 14 });
  assert.deepEqual([way.step(1), way.step(-1)], [20, 10]);
  const back = stepPlayback(now, { type: 'goto', start: way.start(3) }).state;
  assert.deepEqual([back.node, back.position], ['s1', 3]);
  assert.deepEqual([wayOf(back).now, wayOf(back).reach], [3, 24]);
  const on = stepPlayback(back, { type: 'goto', start: wayOf(back).start(22) }).state;
  assert.deepEqual([on.node, on.position, wayOf(on).now], ['s2', 12, 22]);
});

test('while it is asked the clip under it plays on, and so does the bar; nobody drags on from there', () => {
  assert.deepEqual(said(run(...asked)), {
    now: 24.5,
    reach: 24.5,
    total: near(30 + 3 * line + reads),
    dots: [],
    marks: [24, near(30 + 3 * line)],
  });
  // back to a moment under the question: it is asked anew, with all of its time
  assert.deepEqual(wayOf(run(...asked, until(18))).start(27), { node: 's2', at: 14 });
});

test('an answer changes what is to come and nothing of what was: what was played goes on from where it was', () => {
  const before = wayOf(run(...asked));
  const after = run(...asked, pick('b'));
  const way = wayOf(after);
  assert.deepEqual(
    way.dots.map(({ at, choice, prompt, answer, seen }) => ({ at, choice, prompt, answer, seen })),
    [{ at: 24, choice: 'c1', prompt: '开不开？', answer: '不开', seen: { clip: 's2.mp4', at: 13.9 } }],
  );
  // answered after half a second, so the rest of that clip is not played; then eight seconds to the ending
  assert.deepEqual([way.now, way.reach, way.total, way.marks], [24.5, 32.5, 32.5, []]);
  assert.equal(near(way.share(24.5)), near(before.share(24.5)));
  assert.equal(near(way.dots[0].share), near(before.marks[0].share));
  assert.equal(way.share(32.5), 1);
  // half of what is left of the film is half of what is left of the bar
  assert.equal(near(way.share(28.5)), near((1 + before.share(24.5)) / 2));
  assert.equal(near(way.moment(way.share(28.5))), 28.5);
  assert.equal(near(way.moment(way.share(12))), 12);
  const there = stepPlayback(after, { type: 'goto', start: way.dots[0].start }).state;
  assert.deepEqual([there.node, there.position, wayOf(there).dots], ['s2', 11, []]);
  assert.equal(wayOf(there).total, before.total);
});

test('the bar never goes back while a film is played, whatever is answered, and ends full', () => {
  for (const picks of [['b'], ['a', 'a'], ['a', 'b', 'a'], [null, 'b', 'b', 'a']]) {
    let now = run(start);
    let [share, seconds] = [0, 0];
    const left = [...picks];
    for (let steps = 0; now.phase !== 'ended'; steps += 1) {
      assert.ok(steps < 4000, 'it ends');
      if (now.choice && now.internal.open.used > 0.4 && left[0] !== null) now = stepPlayback(now, pick(left.shift())).state;
      else if (now.phase === 'scene') {
        const was = now.choice;
        now = stepPlayback(now, { type: 'mediaTime', seconds: now.position + 0.25 }).state;
        if (was && !now.choice) left.shift(); // time ran out
      } else if (now.phase === 'card' && now.internal.lineSeconds > line) now = stepPlayback(now, { type: 'next' }).state;
      else now = stepPlayback(now, wait).state;
      const way = wayOf(now);
      assert.ok(way.now >= seconds - 1e-9, `${picks}: ${way.now} after ${seconds}`);
      assert.ok(way.share(way.now) >= share - 1e-9, `${picks}: the bar at ${way.share(way.now)} after ${share}`);
      assert.ok(way.now <= way.total + 1e-9 && way.reach <= way.total + 1e-9);
      [share, seconds] = [way.share(way.now), way.now];
    }
    assert.equal(near(share), 1);
  }
});

test('in pictures each line takes its time on the bar, by its voice where it has one, and a line that waits does not run it', () => {
  const now = run(...asked, pick('a'), { type: 'next' });
  assert.deepEqual(said(now), {
    now: near(24.5 + line),
    reach: near(24.5 + 3 * line),
    total: near(24.5 + 3 * line + reads),
    dots: [24],
    marks: [near(24.5 + 3 * line)],
  });
  const some = [wait, wait].reduce((at, event) => stepPlayback(at, event).state, now);
  assert.equal(said(some).now, near(24.5 + line + 1));
  const long = Array.from({ length: 30 }).reduce((at) => stepPlayback(at, wait).state, now);
  assert.equal(said(long).now, near(24.5 + 2 * line));
  const way = wayOf(now);
  assert.deepEqual(
    [way.start(24.5), way.start(24.5 + 2.5 * line), way.start(1000)],
    [
      { node: 's3', at: 0 },
      { node: 's3', at: 2 },
      { node: 's3', at: 2 },
    ],
  );
  assert.deepEqual(
    [way.start(way.step(1)), way.start(way.step(-1))],
    [
      { node: 's3', at: 2 },
      { node: 's3', at: 0 },
    ],
  );
  const spoken = { s3: { zh: { '林夏：一。': 4, '林夏：三。': 1 } } };
  assert.equal(said(now, spoken).now, 29);
  assert.equal(said(now, spoken).total, near(24.5 + 4.5 + line + 1.5 + reads));
});

test('a question without a clock counts as long as it is read, and then the bar stands still; the same scene once more is told apart by the answers before it', () => {
  const end = near(24.5 + 3 * line);
  const over = [...Array(3)].reduce((at) => stepPlayback(at, { type: 'next' }).state, run(...asked, pick('a')));
  assert.equal(over.phase, 'choice');
  const waited = [...Array(9)].reduce((at) => stepPlayback(at, wait).state, over);
  const read = near(end + reads);
  assert.deepEqual(said(stepPlayback(over, wait).state), {
    now: near(end + 0.5),
    reach: near(end + 0.5),
    total: read,
    dots: [24],
    marks: [end],
  });
  assert.deepEqual(said(waited), { now: read, reach: read, total: read, dots: [24], marks: [end] });
  const again = wayOf(stepPlayback(waited, pick('b')).state);
  assert.deepEqual(
    [again.dots.length, again.dots[1].seen, near(again.now), near(again.total)],
    [2, { picture: 'last.jpg' }, read, near(read + 3 * line + reads)],
  );
  assert.deepEqual(
    [again.start(24.6), again.start(read + 0.1)],
    [
      { node: 's3', at: 0, picks: ['a'] },
      { node: 's3', at: 0, picks: ['a', 'b'] },
    ],
  );
});

test('time that ran out is an answer without words; a question that lasts longer than its clip holds the picture, and the bar runs on', () => {
  assert.equal(wayOf(run(...asked, until(20))).dots[0].answer, '');
  const short = { ...clips, s2: { seconds: 4, url: 's2.mp4' } };
  const film = (...events) => events.reduce((now, event) => stepPlayback(now, event).state, createPlayback(story, short, { pictures }));
  assert.deepEqual(said(film(start)), {
    now: 0,
    reach: 10,
    total: near(16 + 3 * line + reads),
    dots: [],
    marks: [10, near(16 + 3 * line)],
  });
  const held = film(start, until(10), until(4), wait, wait);
  assert.equal(held.phase, 'choice');
  assert.equal(said(held).now, 15);
  const on = stepPlayback(held, pick('b')).state;
  assert.deepEqual(said(on), { now: 15, reach: 23, total: 23, dots: [10], marks: [] });
});

test('two questions with nothing between them stand side by side', () => {
  const nodes = {
    ...story.nodes,
    c1: {
      ...story.nodes.c1,
      options: [
        { id: 'a', label: '开', to: 'c2' },
        { id: 'b', label: '不开', to: 's4' },
      ],
    },
  };
  const two = { ...story, nodes };
  const now = [...asked, pick('a')].reduce((at, event) => stepPlayback(at, event).state, createPlayback(two, clips, { pictures }));
  const way = wayOf(now);
  assert.deepEqual([near(way.dots[0].at), near(way.marks[0].at)], [24, 24.5]);
  assert.ok(way.marks[0].share - way.dots[0].share >= 0.0139);
});

test('the film goes by the way that ends: where nobody pressing breaks off or goes round for ever, another answer is taken; an unfinished story says no length', () => {
  const nodes = {
    a: { kind: 'scene', title: 'a', next: 'q' },
    q: {
      kind: 'choice',
      prompt: '?',
      timer: 5,
      default: 'x',
      options: [
        { id: 'x', label: 'x', to: 'dead' },
        { id: 'y', label: 'y', to: 'b' },
      ],
    },
    dead: { kind: 'ending', title: 'no', setback: true },
    b: { kind: 'scene', title: 'b', next: 'r' },
    r: {
      kind: 'choice',
      prompt: '?',
      timer: 5,
      default: 'x',
      options: [
        { id: 'x', label: 'x', to: 'b' },
        { id: 'y', label: 'y', to: 'e' },
      ],
    },
    e: { kind: 'ending', title: 'e' },
  };
  const film = { ...story, start: 'a', nodes };
  const cut = { a: { seconds: 20, url: 'a' }, b: { seconds: 30, url: 'b' } };
  assert.deepEqual(said(stepPlayback(createPlayback(film, cut), start).state), { now: 0, reach: 15, total: 50, dots: [], marks: [15, 45] });
  const { r: _r, e: _e, ...some } = nodes;
  const open = { ...film, nodes: { ...some, q: { ...nodes.q, default: 'y' }, b: { kind: 'scene', title: 'b' } } };
  assert.deepEqual(said(stepPlayback(createPlayback(open, cut), start).state).total, null);
});

test('at the ending the bar is full', () => {
  const end = run(...asked, pick('b'), until(8));
  assert.equal(end.phase, 'ended');
  assert.deepEqual([wayOf(end).now, wayOf(end).reach, wayOf(end).share(32.5)], [32.5, 32.5, 1]);
});

test('the clock and the finger', () => {
  assert.deepEqual([clockOf(0), clockOf(9.2), clockOf(65), clockOf(330), clockOf(3725)], ['0:00', '0:09', '1:05', '5:30', '1:02:05']);
  assert.deepEqual(
    [pointAt(150, { left: 100, width: 200 }), pointAt(150, { left: 100, width: 200 }, true), pointAt(0, { left: 100, width: 200 })],
    [0.25, 0.75, 0],
  );
});

test('the arrows go from answer to answer while something is asked', () => {
  const asks = { options: [{ id: 'a', number: 1 }], ended: false, canPause: true, lines: true };
  assert.deepEqual(
    [keyAction({ key: 'ArrowRight' }, asks), keyAction({ key: 'ArrowLeft' }, asks)],
    [
      { type: 'beside', by: 1 },
      { type: 'beside', by: -1 },
    ],
  );
  assert.deepEqual(keyAction({ key: 'ArrowRight' }, { ...asks, fromRight: true }), { type: 'beside', by: -1 });
  assert.deepEqual(keyAction({ key: 'ArrowRight' }, { ...asks, options: null }), { type: 'next' });
});
