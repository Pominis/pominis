/** A page of the player's own address that shows the title and the ending itself (player/host.ts).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayback, routeSteps, stepPlayback } from '../core.mjs';
import {
  NOTHING_SEEN,
  autoWanted,
  doorOf,
  explored,
  fillBox,
  footOf,
  hostPlayer,
  keepPlace,
  keptPlace,
  rememberAuto,
  roomOf,
  stillThere,
  typeset,
  whereNow,
} from './parts.mjs';

const story = {
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '门', aspect: '9:16' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: { kind: 'scene', title: '一', text: '林夏：一。\n林夏：还是一。', next: 'c1' },
    c1: {
      kind: 'choice',
      prompt: '门在往下转。',
      options: [
        { id: 'a', label: '出去', to: 's2' },
        { id: 'b', label: '留下', to: 'e2' },
      ],
    },
    s2: { kind: 'scene', title: '二', text: '林夏：二。', next: 'e1' },
    e1: { kind: 'ending', title: '甲' },
    e2: { kind: 'ending', title: '乙' },
  },
};
const pictures = { s1: [{ url: 'one.jpg' }, { url: 'door.jpg', from: 2 }], s2: [{ url: 'two.jpg' }] };

/** The part of the player a page can reach, on the machine alone. */
function seated({ kept = false, change = () => {} } = {}) {
  const told = structuredClone(story);
  change(told.nodes);
  let now = createPlayback(told, null, { pictures });
  let known = NOTHING_SEEN;
  let paused = false;
  let muted = false;
  let started = false;
  const did = [];
  const send = (event) => {
    now = stepPlayback(now, event).state;
    known = explored(known, now);
  };
  const handle = {
    controller: { previous: () => send({ type: 'previous' }), enableSound: () => (muted = false), setMuted: (on) => (muted = on) },
    unlock: () => did.push('unlock'),
    restart: () => send({ type: 'restart' }),
    seek: (start) => send({ type: 'goto', start }),
    pause: () => (paused = true),
    play: () => (paused = false),
    getSnapshot: () => ({
      playback: now,
      paused,
      muted,
      sound: 'on',
      seen: started,
      visual: now.screen?.picture ? { kind: 'picture', url: now.screen.picture.url } : { kind: 'none' },
    }),
  };
  const page = hostPlayer(
    () => ({
      handle,
      started,
      kept,
      captions: null,
      door: now.phase === 'ended' ? doorOf(story, known, now.log, 'zh') : null,
      begin: (at) => {
        did.push(at ?? 'begin');
        started = true;
        if (at && at !== 'beginning') send({ type: 'goto', start: at });
        else send({ type: 'restart' });
      },
      showCaptions: () => {},
      cues: null,
    }),
    () => () => {},
  );
  const on = () => send({ type: 'next' });
  const take = (optionId) => (send({ type: 'tick', dt: 0.5 }), send({ type: 'pick', optionId }));
  return { page, did, on, take };
}

test('the page starts the story in its own tap, and sees how it stands', () => {
  const { page, did, on } = seated({ kept: true });
  assert.deepEqual([page.now().begun, page.now().seen, page.now().kept, page.way()], [false, false, true, '']);
  page.start();
  assert.deepEqual(did, ['unlock', 'begin']); // sound first, inside the tap
  assert.deepEqual([page.now().begun, page.now().line, page.now().picture], [true, false, 'one.jpg']);
  on();
  assert.deepEqual([page.now().line, page.now().picture], [true, 'door.jpg']);
  page.line();
  assert.equal(page.now().picture, 'one.jpg');
  page.hold(true);
  page.sound(false);
  assert.deepEqual([page.now().held, page.now().sound], [true, false]);
  page.hold(false);
  page.sound(true);
  assert.deepEqual([page.now().held, page.now().sound], [false, true]);
});

test('it says which moment is on screen: the scene, its line and the words, the question, and nothing before the beginning and at an ending', () => {
  const { page, on, take } = seated();
  page.start('beginning');
  assert.deepEqual(page.moment(), { node: 's1', line: 1, words: '林夏：一。' });
  on();
  assert.deepEqual(page.moment(), { node: 's1', line: 2, words: '林夏：还是一。' });
  on();
  assert.deepEqual(page.moment(), { node: 'c1', line: 0, words: '门在往下转。' });
  take('a');
  on();
  assert.equal(page.moment(), null);
});
test('at an ending it gets the way there and the road not taken, with the picture one was asked over, and can go it', () => {
  const { page, on, take } = seated();
  page.start('beginning');
  on();
  on();
  assert.deepEqual([page.now().choice, page.door()], ['c1', null]);
  take('a');
  on();
  assert.equal(page.now().ended, true);
  assert.equal(page.now().picture, 'two.jpg'); // the last picture stays
  assert.equal(page.way(), 'a');
  assert.equal(routeSteps(story, page.way()).at(-1).node, 'e1'); // what a server makes sure of
  const door = page.door();
  // an ending stands right behind the other answer: one is led to the question, and the picture is the one it is asked over
  assert.deepEqual([door.words, door.picture, door.theirs], ['留下', 'door.jpg', false]);
  assert.equal(page.now().ended, true); // asking changed nothing
  door.go();
  on();
  take('b');
  assert.deepEqual([page.now().ended, page.way(), page.asked()], [true, 'b', ['c1']]);
  assert.equal(page.door(), null);
  page.back();
  assert.deepEqual([page.now().ended, page.now().picture], [false, 'door.jpg']);
  page.again();
  assert.equal(page.now().picture, 'one.jpg');
});

test('the road not taken is taken by its answer: a scene behind it begins at once, with its own first picture', () => {
  const { page, on, take } = seated();
  page.start('beginning');
  on();
  on();
  take('b');
  const door = page.door();
  assert.deepEqual([door.words, door.picture], ['出去', 'two.jpg']);
  door.go();
  assert.deepEqual([page.now().ended, page.now().picture, page.way()], [false, 'two.jpg', 'a']);
  on();
  assert.deepEqual([page.now().ended, page.way()], [true, 'a']);
});

test('in a clip the second goes along, three before it; at a question it is that of the scene before it; in the first scene only when something would be lost', () => {
  const clips = { s1: { url: 's1.mp4', seconds: 99 }, s2: { url: 's2.mp4', seconds: 20 } };
  const begin = (start) => stepPlayback(createPlayback(structuredClone(story), clips), { type: 'goto', start }).state;
  const at = (state, seconds) => stepPlayback(state, { type: 'mediaTime', seconds, token: state.screen.token }).state;
  const first = begin('beginning');
  assert.equal(whereNow(at(first, 10)), null);
  const later = whereNow(at(first, 60));
  assert.deepEqual([later.node, later.picks, later.at], ['s1', [], 57]);
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  keepPlace(storage, 'x', later, 'zh');
  const kept = keptPlace(storage, 'x', story, {});
  assert.deepEqual(kept, later);
  const again = begin(kept);
  assert.deepEqual([again.node, again.position], ['s1', 57]);
  const page = seated();
  page.page.start({ ...later, line: 1 });
  assert.deepEqual(page.did.at(-1), { node: 's1', at: 57, picks: [], played: later.played });
  const second = begin({ node: 's2', at: 2, picks: ['a'] });
  assert.equal('at' in whereNow(second), false, 'three seconds before the second one is the beginning of the scene');
  assert.equal(whereNow(at(second, 12)).at, 9);
  assert.equal(keptPlace({ getItem: () => JSON.stringify({ ...later, at: 'x' }) }, 'x', story, {}).at, undefined);
});

test('a place goes to another device with its line, and somebody can begin a moment before a choice', () => {
  const one = seated();
  one.page.start('beginning');
  assert.equal(one.page.place(), null); // at the first line nothing would be lost
  one.on();
  assert.deepEqual({ ...one.page.place(), played: 0 }, { node: 's1', line: 2, picks: [], played: 0 });
  one.on();
  assert.deepEqual([one.page.now().choice, one.page.place().line], ['c1', 2]); // asked, one is still behind its last line
  one.take('a');
  assert.deepEqual({ ...one.page.place(), played: 0 }, { node: 's2', line: 1, picks: ['a'], played: 0 });
  const other = seated();
  other.page.start({ node: 's1', line: 2, picks: [], played: 7 });
  assert.deepEqual([other.did.at(-1), other.page.now().picture], [{ node: 's1', at: 1, picks: [], played: 7 }, 'door.jpg']);
  const third = seated();
  third.page.start({ choice: 'c1', picks: [] });
  assert.equal(third.page.now().picture, 'door.jpg');
});

test('words and answers are always on the picture: a wide story on an upright phone is no more than its picture', () => {
  const upright = fillBox(390, 844, '16:9');
  assert.deepEqual([upright.width, upright.height, upright.picture], [390, 219, 219]);
  assert.deepEqual([roomOf(upright), roomOf(fillBox(390, 219, '16:9'))], ['low small', 'low small']);
  assert.equal(roomOf(fillBox(844, 390, '16:9')), 'low'); // the phone on its side, or the stage turned
  assert.equal(roomOf(fillBox(996, 560, '16:9')), undefined); // a computer
  assert.equal(roomOf(fillBox(390, 219, '9:16')), undefined); // an upright story is laid out as ever
  // the bar at the foot of the page lies on the picture only where the picture goes down to it
  assert.deepEqual(
    [footOf(upright, 844, true), footOf(fillBox(390, 219, '16:9'), 219, true), footOf(fillBox(390, 219, '16:9'), 219, false)],
    [0, 60, 0],
  );
});

test('words nobody speaks go on by themselves where the page has begun the story; not for a viewer who has turned that off', () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  assert.deepEqual([autoWanted(storage, false), autoWanted(storage, true)], [false, true]);
  rememberAuto(storage, false);
  assert.equal(autoWanted(storage, true), false);
  assert.equal(autoWanted(storage, true, false), true, 'where no button stands to turn it on again it does not count');
  rememberAuto(storage, true);
  assert.equal(autoWanted(storage, false), true);
});

test('at an ending the page hears what the characters think', () => {
  const { page, on, take } = seated({
    change: (nodes) => {
      nodes.e1.remarks = [{ by: '林夏', text: '你出去了。' }];
    },
  });
  page.start('beginning');
  assert.deepEqual(page.now().remarks, []);
  on();
  on();
  take('a');
  on();
  assert.deepEqual(page.now().remarks, [{ by: '林夏', text: '你出去了。' }]);
});

/** A longer one, as its maker has it now; `change` makes another version of it. */
const two = (change = () => {}) => {
  const s = structuredClone(story);
  Object.assign(s.nodes, {
    s2: { kind: 'scene', title: '二', text: '林夏：二。', next: 'c2' },
    c2: {
      kind: 'choice',
      prompt: '谁在里面？',
      options: [
        { id: 'x', label: '敲门', to: 's5' },
        { id: 'y', label: '等着', to: 'e2' },
      ],
    },
    s5: { kind: 'scene', title: '五', text: '林夏：五。\n林夏：还是五。', next: 'e1' },
  });
  change(s.nodes, s);
  return s;
};
test('a place from an earlier version: there while the picks still lead there, else the last question on that way that is still asked, else the beginning; and always something plays', () => {
  const at = { node: 's5', at: 1, picks: ['a', 'x'], played: 40 };
  const question = { choice: 'c2', secondsBefore: 3, picks: ['a'], played: 40 };
  const first = { choice: 'c1', secondsBefore: 3, picks: [], played: 40 };
  const road = { choice: 'c2', secondsBefore: 3, picks: ['a'] };
  const cases = [
    ['nothing has changed', at, () => {}, at],
    ['a word has changed', at, (n) => (n.s5.text = '林夏：五！'), at],
    ['the scene is gone', at, (n) => (delete n.s5, (n.c2.options[0].to = 'e1')), question],
    ['the scene has another name', at, (n) => ((n.s6 = n.s5), delete n.s5, (n.c2.options[0].to = 's6')), question],
    ['the answer is gone', at, (n) => n.c2.options.splice(0, 1, { id: 'z', label: '喊人', to: 's5' }), question],
    ['the question is gone', at, (n) => ((n.s2.next = 'e1'), delete n.c2), first],
    ['the way leads elsewhere', at, (n) => (n.c2.options[0].to = 'e2'), question],
    ['the first answer is gone', at, (n) => (n.c1.options[0].id = 'k'), first],
    ['no question is left', at, (n) => ((n.s1.next = 'e1'), delete n.c1, delete n.c2, delete n.s2, delete n.s5), 'beginning'],
    [
      'it begins with another scene',
      at,
      (n, s) => ((n.s0 = { kind: 'scene', title: '零', text: '林夏：零。', next: 's1' }), (s.start = 's0')),
      at,
    ],
    ['a scene before every question is gone', { node: 's0', at: 0, picks: [], played: 3 }, () => {}, 'beginning'],
    ['the road not taken, as it was', road, () => {}, road],
    ['with other answers', road, (n) => (n.c2.options = [{ id: 'p', label: '走', to: 'e1' }, { id: 'q', label: '跑', to: 'e2' }]), road], // prettier-ignore
    ['its question is gone', road, (n) => ((n.s2.next = 'e1'), delete n.c2), { ...first, played: undefined }],
    ['the way to it is gone', road, (n) => n.c1.options.splice(0, 1), { ...first, played: undefined }],
  ];
  for (const [what, from, change, wanted] of cases) {
    const now = two(change);
    const to = stillThere(now, from, {});
    assert.deepEqual(to, JSON.parse(JSON.stringify(wanted)), what);
    const { state } = stepPlayback(
      createPlayback(now, null, { pictures }),
      to === 'beginning' ? { type: 'restart' } : { type: 'goto', start: to },
    );
    assert.ok(['card', 'choice'].includes(state.phase) && state.screen, `${what}: something plays`);
  }
});
test('an upright film fills the width of a telephone, also where the page takes some of its height; on a computer it is whole', () => {
  const seen = (width, height) => {
    const { width: wide, seenY } = fillBox(width, height, '9:16');
    return [wide, Math.round(seenY * 100)];
  };
  assert.deepEqual(seen(390, 602), [390, 87]);
  assert.deepEqual(seen(375, 563), [375, 84]); // 375 x 667, the page's own least height: 150 % of the width
  assert.deepEqual(seen(923, 519), [291, 100]);
});
test('straight quotation marks in Chinese are “ ”, and none begins a row', () => {
  assert.equal(typeset('老刘："你在里头刻着谁吗？\n"'), '老刘：“你在里头刻着谁吗？”');
  assert.equal(typeset('"你好"，他说，"再见。"'), '“你好”，他说，“再见。”');
  assert.equal(typeset('刻着谁吗？"'), '刻着谁吗？”');
  assert.equal(typeset('He said "no".'), 'He said "no".');
});
