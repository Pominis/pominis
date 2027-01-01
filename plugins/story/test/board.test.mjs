/** pominis/dev/sandbox.sh run node --test plugins/story/test/board.test.mjs   (after pominis/build.sh story): where the cards stand, and two hands in one story */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  Held,
  RevisionConflict,
  UNIT,
  StorySync,
  rowsOf,
  untouched,
  apart,
  boardPlaces,
  cardSize,
  clearOf,
  closedUp,
  kept,
  nearBox,
  movesElsewhereOps,
  openStory,
  readingOrder,
  roomBeside,
  storyRoom,
  tidyBoard,
  usesOfFiles,
} from './parts.mjs';
import { storyOf } from '../plan.mjs';
import { applyOps, readingSeconds, successors } from '../core.mjs';
import { mergeStory } from '../merge.mjs';
import { outlineFor, planFor, textOf } from '../../../pominis/dev/stand-in/stories.mjs';

const written = () => {
  const story = storyOf(outlineFor(true));
  for (const id of Object.keys(story.nodes)) if (story.nodes[id].kind === 'scene') story.nodes[id].text = textOf(true, id);
  return openStory(story).story;
};
const over = (story, places) => {
  const ids = Object.keys(places);
  return ids.flatMap((a, i) =>
    ids
      .slice(i + 1)
      .filter((b) => {
        const [p, q, s, t] = [places[a], places[b], cardSize(story, a), cardSize(story, b)];
        return p.x < q.x + t.width && q.x < p.x + s.width && p.y < q.y + t.height && q.y < p.y + s.height;
      })
      .map((b) => `${a} on ${b}`),
  );
};

test('no card lies on another: laid out, as an older story kept its places, and after one was put on a second', () => {
  const story = written();
  assert.deepEqual(over(story, tidyBoard(story)), []);
  const old = {
    ...story,
    studio: {
      ...story.studio,
      layout: Object.fromEntries(Object.keys(story.nodes).map((id, i) => [id, { x: (i % 4) * 228, y: Math.floor(i / 4) * 90 }])),
    },
  };
  assert.deepEqual(over(old, boardPlaces(old)), []);
  const places = boardPlaces(story);
  const put = apart({ ...places, s1: { ...places.s2 } }, (id) => cardSize(story, id), ['s1']);
  assert.deepEqual(put.s1, places.s2);
  assert.deepEqual(over(story, put), []);
  const boxes = Object.fromEntries(Object.entries(places).map(([id, at]) => [id, { ...at, ...cardSize(story, id) }])); // as the page asks: with the place each card had
  assert.deepEqual(
    apart({ ...places, s1: { ...places.s2 } }, (id) => boxes[id], ['s1']),
    put,
    'a card put somewhere by hand stays there',
  );
});
const meets = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
test('the shots of its scenes lie beside the story: over nobody and nothing, and from afar the board is hardly smaller', () => {
  const story = written();
  const room = storyRoom(story);
  const zoom = (all) => {
    const wide = (at, size) => Math.max(...all.map((one) => one[at] + one[size])) - Math.min(...all.map((one) => one[at]));
    return Math.min(1052 / wide('x', 'width'), 724 / wide('y', 'height'));
  };
  const taken = [...room];
  const first = roomBeside(taken, { width: 878, height: 1274 });
  const right = Math.max(...room.map((one) => one.x + one.width));
  assert.ok(first.x === right + 160 || first.y > room[1].y + room[1].height, 'right of the story, as OpenFilm lays it, or below it');
  for (const rows of [3, 1, 5, 1, 4, 3, 2, 5, 1]) {
    const size = { width: 878, height: 14 + rows * 420 };
    const at = { ...roomBeside(taken, size), ...size };
    assert.deepEqual(
      taken.filter((one) => meets(at, one)),
      [],
    );
    taken.push(at);
  }
  assert.ok(zoom(taken) > 0.62 * zoom(room), `${zoom(taken)} after ${zoom(room)}`);
  const people = storyRoom(story, 14)[0]; // more of them than one looks through at a glance: their row is longer
  assert.ok(people.width > room[0].width && people.y + people.height < room[1].y);
});
test('what is laid beside the story keeps clear of its scenes also when they are open, and higher than their cards', () => {
  const lines = (n) => Array.from({ length: n }, (_, at) => `Rosa: Line ${at + 1}.`).join('\n');
  const scene = (next, count) => ({ kind: 'scene', title: 'x', text: lines(count), next });
  const nodes = { s1: scene('s2', 2), s2: scene('s3', 30), s3: scene('s4', 24), s4: scene('e1', 2), e1: { kind: 'ending', title: 'End' } };
  const { story } = openStory({
    ...{ format: 'pominis.story', formatVersion: 3, storyId: 'abcdefghij', episode: { title: 'x', aspect: '9:16' } },
    ...{ languages: { default: 'en' }, start: 's1', nodes },
    studio: { layout: {}, playtest: { routes: {} }, clips: {} },
  });
  const places = boardPlaces(story);
  const cards = Object.entries(places).map(([id, at]) => [id, { ...at, ...cardSize(story, id) }]);
  const open = cards.map(([id, card]) => nearBox(story, id, card));
  assert.ok(open.some((one, n) => one.height > cards[n][1].height + 400));
  for (const size of [
    { width: 197, height: 350 },
    { width: 878, height: 434 },
    { width: 2600, height: 434 },
  ]) {
    const at = { ...roomBeside(storyRoom(story), size), ...size };
    assert.deepEqual(
      open.filter((one) => meets(at, one)),
      [],
      JSON.stringify(size),
    );
  }
});
test('the rows of a group close up where one has gone, each as it was, and the group is as high as they are', () => {
  const row = (id, y) => [
    { id: `${id}-words`, y, height: 186 },
    { id: `${id}-voice`, y: y + 230, height: 120 },
    { id: `${id}-picture`, y, height: 350 },
  ];
  assert.deepEqual(closedUp([]), { tops: {}, foot: 52, height: 14 });
  const whole = [...row('a', 52), ...row('b', 472)];
  assert.deepEqual(closedUp(whole).tops, Object.fromEntries(whole.map((one) => [one.id, one.y])));
  assert.equal(closedUp(whole).height, 854);
  const { tops, foot, height } = closedUp([...row('b', 472), ...row('d', 2600)]);
  assert.deepEqual([tops['b-words'], tops['b-voice'], tops['d-picture'], foot, height], [52, 282, 472, 892, 854]);
});
test('a scene without a place stands beside what it belongs to, and the others stay', () => {
  const story = written();
  const places = tidyBoard(story);
  const layout = Object.fromEntries(
    Object.entries(places)
      .filter(([id]) => id !== 's3')
      .map(([id, at]) => [id, kept(at)]),
  );
  const now = boardPlaces({ ...story, studio: { ...story.studio, layout } });
  assert.ok(now.s3);
  assert.ok(Math.abs(now.s1.x - places.s1.x) <= UNIT);
});
test('near a scene grows with its lines, its room on the board does not; and it is told in the order of the story', () => {
  const story = written();
  const more = structuredClone(story);
  const text = more.nodes.s1.text;
  const add = '\n林夏：再说一句。'.repeat(20);
  more.nodes.s1.text = typeof text === 'string' ? text + add : Object.fromEntries(Object.entries(text).map(([l, t]) => [l, t + add]));
  assert.ok(rowsOf(more, 's1').height > rowsOf(story, 's1').height + 300);
  assert.deepEqual(cardSize(more, 's1'), cardSize(story, 's1'));
  const order = readingOrder(story);
  assert.equal(order[0], story.start);
  assert.equal(order.length, Object.keys(story.nodes).length);
});
test("the assistant and a person write in the same scene at once: other lines keep both, on the same line the person's words stand", async () => {
  const story = written();
  const text = (one) => (typeof one.nodes.s1.text === 'string' ? one.nodes.s1.text : Object.values(one.nodes.s1.text)[0]);
  const lines = text(story).split('\n');
  const put = (changes) => lines.map((line, i) => changes[i] ?? line).join('\n');
  const as = (value) =>
    typeof story.nodes.s1.text === 'string'
      ? value
      : Object.fromEntries(Object.keys(story.nodes.s1.text).map((l, i) => [l, i ? story.nodes.s1.text[l] : value]));
  for (const [theirs, same] of [
    [{ 2: '周叙：你听我说。' }, false],
    [{ 0: '助手写的第一句。', 2: '周叙：你听我说。' }, true],
  ]) {
    const server = { revision: 1, story };
    let refuse = true;
    const sync = new StorySync(
      {
        read: async () => ({ ...server }),
        apply: async (expected, ops) => {
          if (refuse) {
            refuse = false;
            server.revision = 2;
            server.story = { ...story, nodes: { ...story.nodes, s1: { ...story.nodes.s1, text: as(put(theirs)) } } };
            throw new RevisionConflict();
          }
          server.saved = ops;
          server.revision += 1;
          server.story = sync.story;
          return { ...server };
        },
      },
      { ...server },
      { delay: 1 },
    );
    sync.edit([{ op: 'setField', node: 's1', field: 'text', value: as(put({ 0: '我写的第一句。' })) }]);
    await sync.flush();
    await sync.flush();
    assert.deepEqual(text(sync.story).split('\n').slice(0, 3), ['我写的第一句。', lines[1], '周叙：你听我说。']);
    assert.equal(sync.clashes, same ? 1 : 0);
  }
});
test("what one's own cut has done to the story meanwhile is nobody else's change; an assistant's is, also under one's own", async () => {
  const story = written();
  for (const [elsewhere, said] of [
    [undefined, 1],
    [1, 0], // both changes since are mine
    [2, 1], // the first of the two was not
  ]) {
    const server = { revision: 1, story, elsewhere: 1 };
    let refuse = true;
    const sync = new StorySync(
      {
        read: async () => ({ ...server }),
        apply: async () => {
          if (!refuse) return { ...server, revision: 4, story: sync.story };
          refuse = false;
          Object.assign(server, { revision: 3, elsewhere });
          throw new RevisionConflict();
        },
      },
      { ...server },
      { delay: 1 },
    );
    sync.edit([{ op: 'setField', node: 's1', field: 'title', value: '门外' }]);
    await sync.flush();
    assert.deepEqual([sync.rebases, sync.revision, sync.state], [said, 4, 'saved']);
  }
});
test('two people in the same text: lines put in and taken out go together, and whoever loses a line hears what it said', () => {
  const go = (...all) => {
    const { text, clash, lost } = mergeStory(...all.map((lines) => JSON.stringify({ text: lines.split('').join('\n') })));
    return [JSON.parse(text).text.split('\n').join(''), clash, lost];
  };
  assert.deepEqual(go('abc', 'xabc', 'aby'), ['xaby', false, []]);
  assert.deepEqual(go('abc', 'ac', 'abz'), ['az', false, []]);
  assert.deepEqual(go('abc', 'anbc', 'ambc'), ['anmbc', false, []], 'both put one in at the same place');
  assert.deepEqual(go('ab', 'xb', 'ay'), ['xy', false, []], 'neighbours');
  assert.deepEqual(go('abc', 'axc', 'ayc'), ['axc', true, ['y']]);
  assert.deepEqual(go('abc', 'abcd', 'abcd'), ['abcd', false, []], 'both did the same');
});
test("two windows on the same line: the one that saved last keeps its words and is told the other's; the other is told that its own went", async () => {
  const story = written();
  const own = (one) => (typeof one.nodes.s1.text === 'string' ? one.nodes.s1.text : one.nodes.s1.text[one.languages.default]);
  const write = (one, line) => {
    const lines = own(one).split('\n');
    lines[0] = line;
    const text = lines.join('\n');
    return [
      {
        op: 'setField',
        node: 's1',
        field: 'text',
        value: typeof one.nodes.s1.text === 'string' ? text : { ...one.nodes.s1.text, [one.languages.default]: text },
      },
    ];
  };
  const server = { revision: 1, story };
  const transport = {
    read: async () => ({ ...server }),
    apply: async (expected, ops) => {
      if (expected !== server.revision) throw new RevisionConflict();
      const next = applyOps(server.story, ops);
      assert.ok(next.ok);
      server.story = next.story;
      server.revision += 1;
      return { ...server };
    },
  };
  const [left, right] = [0, 1].map(() => new StorySync(transport, { ...server }, { delay: 1 }));
  left.edit(write(story, '左边写的。'));
  right.edit(write(story, '右边写的。'));
  await left.flush();
  await right.flush();
  await right.flush();
  assert.equal(own(server.story).split('\n')[0], '右边写的。');
  assert.deepEqual([right.clashes, right.clashed], [1, '左边写的。']);
  assert.equal(right.overwritten, 0);
  assert.equal(left.adopt(await transport.read()), true);
  assert.deepEqual([left.overwritten, left.replaced], [1, '左边写的。']);
  left.edit(write(left.story, '左边再写。'));
  await left.flush();
  left.edit(write(left.story, '左边改了主意。'));
  await left.flush();
  assert.equal(left.overwritten, 1, "one's own change of mind is nobody else's");
});
test('a story from the time of the small cards is laid out anew only when nobody has arranged it', () => {
  const story = written();
  const lay = (layout) => ({ ...story, studio: { ...story.studio, layout } });
  // as the old Studio laid it out: columns 52 apart, each card in the middle of its column
  const wide = (id) => ({ scene: 176, choice: 232, ending: 140 }[story.nodes[id].kind] ?? 232);
  const rank = new Map();
  const go = (id, at) => {
    if ((rank.get(id) ?? -1) >= at) return;
    rank.set(id, at);
    const node = story.nodes[id];
    for (const to of [node.next, node.else?.to, ...(node.options ?? []).map((o) => o.to), ...(node.cases ?? []).map((o) => o.to)])
      if (to) go(to, at + 1);
  };
  go(story.start, 0);
  const widest = [];
  for (const [id, at] of rank) widest[at] = Math.max(widest[at] ?? 0, wide(id));
  const start = widest.map((_, i) => widest.slice(0, i).reduce((sum, one) => sum + one + 52, 0));
  const old = Object.fromEntries([...rank].map(([id, at], i) => [id, { x: start[at] + (widest[at] - wide(id)) / 2, y: (i % 3) * 204 }]));
  assert.equal(untouched(lay(old)), true);
  assert.equal(untouched(lay({ ...old, s1: { x: -38, y: 9 } })), true);
  assert.equal(
    untouched(lay(Object.fromEntries(Object.entries(old).map(([id, at], i) => [id, { x: at.x + ((i * 37) % 90), y: at.y }])))),
    false,
  );
  assert.equal(untouched(lay(Object.fromEntries(Object.entries(tidyBoard(story)).map(([id, at]) => [id, kept(at)])))), false);
});
test('the lines of a scene fill its width, and the frame ends where they do', () => {
  const story = written();
  story.studio.clips.s1 = {
    pictures: Array.from({ length: 9 }, (_, i) => ({ item: `p${i}.jpg`, ...(i ? { from: 1 + Math.floor(i / 2) } : {}) })),
  };
  const { blocks, height } = rowsOf(story, 's1');
  assert.ok(height > 400 && height < 1700, String(height));
  assert.ok(blocks.every((one) => one.width <= 1100 && one.picture >= 104 && one.picture <= 141));
});
test('every scene has the room its cover takes from afar; near one of a video fills the window, and one of words is as high as they are', () => {
  const story = written();
  story.nodes.s1.text = '';
  story.studio.clips.s1 = { source: { type: 'video', item: 'a.mp4' } };
  const scenes = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene');
  assert.ok(scenes.every((id) => cardSize(story, id).height === 840));
  assert.equal(rowsOf(story, 's1').height, 680);
  const box = { x: 0, y: 100, ...cardSize(story, 's1') };
  assert.deepEqual(nearBox(story, 's1', box), { ...box, y: 100 + (box.height - 680) / 2, height: 680 });
  story.nodes.s2.text = 'Ann: Hello.';
  assert.ok(rowsOf(story, 's2').height < 680);
});
test('a line that leads past a scene does not run behind it', () => {
  const scene = (next) => ({ kind: 'scene', title: 'x', next });
  const story = openStory({
    format: 'pominis.story',
    formatVersion: 3,
    storyId: 'abcdefghij',
    episode: { title: 'x', aspect: '16:9' },
    languages: { default: 'en' },
    start: 's1',
    nodes: {
      s1: scene('c1'),
      c1: {
        kind: 'choice',
        prompt: '?',
        options: [
          { id: 'a', label: 'over the bridge', to: 's2' },
          { id: 'b', label: 'to the shop', to: 's3' },
        ],
      },
      s2: scene('s3'),
      s3: { kind: 'scene', title: 'shop' },
    },
    studio: { clips: {}, layout: {}, playtest: { routes: {} } },
  }).story;
  const places = tidyBoard(story);
  const middle = (id) => places[id].y + cardSize(story, id).height / 2;
  assert.equal(middle('c1'), middle('s3'));
  assert.ok(places.s2.y + cardSize(story, 's2').height < middle('c1'), 'the bridge stands above the line to the shop');
});
test('what is made while somebody watches comes in with the next scene, never into the running one', () => {
  const held = new Held('text only');
  assert.equal(held.offer('first picture'), 'first picture'); // nothing runs: at once
  assert.equal(held.at('s1'), 'first picture');
  assert.equal(held.offer('a voice, too'), 'first picture');
  assert.equal(held.at('s1'), 'first picture');
  assert.equal(held.offer('and more'), 'first picture'); // the next line of s1 changes nothing
  assert.equal(held.at('s2'), 'and more');
  assert.equal(held.offer('later'), 'and more');
  assert.equal(held.at(null), 'later'); // the end: at once again
});
test('near a scene in words is as high as its lines; once the first one is drawn every other is as high as it will be with its pictures; and on the board no card moves', async () => {
  for (const zh of [true, false]) {
    const story = openStory(storyOf(outlineFor(zh))).story;
    const text = (id, value) => {
      story.nodes[id].text = typeof story.nodes[id].text === 'string' ? value : { [story.languages.default]: value };
    };
    const scenes = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene');
    for (const id of scenes) text(id, textOf(zh, id));
    const written = structuredClone(story);
    let before = null;
    let grown = 0;
    for (const id of scenes) {
      const lines = textOf(zh, id)
        .split('\n')
        .map((whole, n) => ({ line: n + 1, seconds: Math.round(readingSeconds(whole) * 10) / 10, text: whole }));
      const seconds = lines.reduce((sum, one) => sum + one.seconds, 0);
      const plan = planFor(zh, { scene: id, most: 9, views: Math.round(seconds / 2.5), lines });
      story.studio.clips[id] = {
        pictures: plan.views.map((one) => ({
          item: `assets/image/${id}-p${one.show.split('.').pop()}-0123abcd.png`,
          ...(one.line > 1 ? { from: one.line } : {}),
          ...(one.at ? { at: 0.5 } : {}),
        })),
      };
      if (!before) {
        before = structuredClone(story);
        assert.ok(rowsOf(written, id).height < rowsOf(before, id).height, `${id} is as high as its lines`);
        continue;
      }
      const [a, b] = [rowsOf(before, id).height, rowsOf(story, id).height];
      assert.ok(b >= a, `${id} does not shrink`);
      if (b > a) grown += 1;
      assert.ok(b - a < 56, `${id}: ${a} and then ${b}`);
    }
    assert.ok(grown <= 2, `${grown} of ${scenes.length} grow a little, within the room between two cards`);
    assert.deepEqual(over(story, tidyBoard(before)), []);
  }
});
test('整理 lays the story beside notes and pictures somebody has put on the board, and nowhere else when nothing is in its way', () => {
  const story = written();
  const places = tidyBoard(story);
  const size = (id) => cardSize(story, id);
  const boxes = (at) => Object.entries(at).map(([id, one]) => ({ ...one, ...size(id) }));
  const s4 = places.s4;
  const note = { x: s4.x + 200, y: s4.y + 100, width: 400, height: 300 };
  const far = { x: -9000, y: -9000, width: 400, height: 300 };
  assert.deepEqual(clearOf(places, size, [far]), places);
  const now = clearOf(places, size, [note, far]);
  assert.notDeepEqual(now, places);
  for (const one of boxes(now))
    assert.ok(one.x >= note.x + note.width || one.x + one.width <= note.x || one.y >= note.y + note.height || one.y + one.height <= note.y);
  const by = new Set(Object.keys(places).map((id) => `${now[id].x - places[id].x},${now[id].y - places[id].y}`));
  assert.equal(by.size, 1, 'the plot keeps its shape');
  const top = Math.min(...Object.values(places).map((one) => one.y));
  const above = clearOf(places, size, [{ x: 100, y: top - 500, width: 300, height: 200 }]);
  assert.notDeepEqual(above, places, 'the people above the plot need their room, too');
});
test('a movement that goes along to other scenes is there once in each, where its picture stands longest; in its own scene nothing is seen twice', () => {
  const scene = (text, next) => ({ kind: 'scene', title: 'x', text, next });
  const p = (item, from, more = {}) => ({ item, ...(from > 1 ? { from } : {}), ...more });
  const film = { video: 'f.mp4' };
  const { ok, story } = openStory({
    format: 'pominis.story',
    formatVersion: 3,
    episode: { title: 'x', aspect: '9:16' },
    languages: { default: 'zh-CN' },
    start: 's1',
    nodes: {
      s1: scene('（一。）\n（二。）\n（三。）', 's2'),
      s2: scene('（一。）\n林夏：这一句很长很长，要说好一会儿才说得完。\n（三。）', 's3'),
      s3: scene('（一。）\n（二。）', 'e1'),
      e1: { kind: 'ending', title: '完' },
    },
    studio: {
      layout: {},
      playtest: { routes: {} },
      clips: {
        s1: { pictures: [p('a.png', 1, film), p('b.png', 2), p('a.png', 3)] },
        s2: { pictures: [p('a.png', 1), p('a.png', 2, { area: [0, 0, 0.5] }), p('b.png', 3)] },
        s3: { pictures: [p('b.png', 1), p('a.png', 2, { video: 'g.mp4' })] },
      },
    },
  });
  assert.ok(ok);
  const ops = movesElsewhereOps(story, 's1', 0);
  assert.deepEqual(
    ops.map((op) => [op.node, op.pictures.map((one) => one.video ?? null)]),
    [['s2', [null, 'f.mp4', null]]],
    'where it moves already it stays as it is',
  );
  assert.deepEqual(movesElsewhereOps(story, 's1', 2), [], 'one that stands still has nothing to give');
});

test('each file of the project knows its scenes, its place among their pictures and its line, for the library beside the board', () => {
  const story = written();
  const [first, second] = readingOrder(story).filter((id) => story.nodes[id].kind === 'scene');
  const line = '林夏：您是……';
  const next = applyOps(story, [
    { op: 'setPictures', node: first, pictures: [{ item: 'a.png' }, { item: 'both.png', from: 2, video: 'b.mp4' }] },
    { op: 'setPictures', node: second, pictures: [{ item: 'both.png' }] },
    { op: 'setSounds', node: second, sounds: [{ item: 'knock.m4a' }] },
    { op: 'setVoice', node: first, language: story.languages.default, words: line, item: 'line.m4a' },
  ]);
  assert.ok(next.ok, JSON.stringify(next.error));
  const uses = usesOfFiles(next.story);
  assert.deepEqual(uses.get('a.png'), { scenes: [first], picture: 0 });
  assert.deepEqual(uses.get('both.png'), { scenes: [first, second], picture: 1 });
  assert.deepEqual(uses.get('b.mp4'), { scenes: [first], picture: 1 });
  assert.deepEqual(uses.get('line.m4a'), { scenes: [first], words: line });
  assert.deepEqual(uses.get('knock.m4a'), { scenes: [second] });
  assert.equal(uses.get('nobody.png'), undefined);
});
test('a short story stands in one line from left to right, and no line runs back through its cards; a long one is folded as before', () => {
  const door = JSON.parse(readFileSync(new URL('../../../story-kit/examples/the-door/story.json', import.meta.url), 'utf8'));
  const opened = openStory(door);
  const places = tidyBoard(opened.story);
  for (const id of Object.keys(door.nodes))
    for (const next of successors(opened.story, id)) assert.ok(places[next].x > places[id].x, `${id} → ${next}`);
  const long = written();
  const laid = tidyBoard(long);
  assert.ok(Object.keys(long.nodes).some((id) => successors(long, id).some((next) => laid[next].x < laid[id].x)));
});
