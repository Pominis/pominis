/** Clips of the person's own as scenes: into one, several made one, one made several, onto a way.   pominis/dev/sandbox.sh run node --test plugins/story/test/takes.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyOps, clipsIn, cutMark, openStory, validateStory } from '../core.mjs';
import {
  boardPlaces,
  cardSize,
  clipTitle,
  clipTitles,
  clipsSceneOps,
  emptyStoryOp,
  formOf,
  formOps,
  inverseOf,
  joinable,
  kept,
  ofClips,
  onWayOps,
  oneSceneOps,
  onlyClipsOps,
  putClipsOps,
  singleOps,
  takesClips,
  usesOfFiles,
  wayFor,
  wayInto,
} from './parts.mjs';

const text = { scene: 'Scene 1', choice: '', ending: 'Ending 2', optionA: '', optionB: '' };
const at = (n) => `assets/videos/take ${n}.mp4`;
const film = (...items) => ({ source: { type: 'video', item: items[0], ...(items.length > 1 ? { more: items.slice(1) } : {}) } });
const story = (nodes, clips, layout = {}) =>
  openStory({
    format: 'pominis.story',
    formatVersion: 3,
    storyId: 'abcdefghij',
    episode: { title: 'Drone', aspect: '16:9' },
    languages: { default: 'en' },
    start: 's1',
    nodes,
    studio: { clips, layout, playtest: { routes: {} } },
  }).story;
const scene = (title, next) => ({ kind: 'scene', title, ...(next ? { next } : {}) });
const done = (from, ops) => {
  const said = applyOps(from, ops);
  assert.ok(said.ok, JSON.stringify(said.error));
  return said.story;
};
const placesOf = (one) => Object.fromEntries(Object.entries(boardPlaces(one)).map(([id, p]) => [id, kept(p)]));
const chain = (one) => {
  const out = [];
  for (let id = one.start; id; id = one.nodes[id].next) out.push([id, one.nodes[id].title, clipsIn(one.studio.clips[id]?.source).map(clipTitle)]); // prettier-ignore
  return out;
};
const three = story(
  { s1: scene('take 1', 's2'), s2: scene('take 2', 's3'), s3: scene('take 3', 'e1'), e1: { kind: 'ending', title: 'The end' } },
  { s1: film(at(1)), s2: film(at(2)), s3: film(at(3)) },
);

test('a clip let go on a scene of clips, or on an empty one, is in it, behind what is there; a scene told line by line keeps its lines', () => {
  const now = story({ s1: scene('A', 's2'), s2: scene('B', 's3'), s3: { ...scene('C'), text: 'Ann: Hello.' } }, { s1: film(at(1)) });
  assert.deepEqual(['s1', 's2', 's3'].map((id) => takesClips(now, id)), [true, true, false]); // prettier-ignore
  const one = done(now, putClipsOps(now, 's1', [at(2), at(3)]));
  assert.deepEqual(clipsIn(one.studio.clips.s1.source), [at(1), at(2), at(3)]);
  assert.deepEqual(clipsIn(done(now, putClipsOps(now, 's2', [at(2)])).studio.clips.s2.source), [at(2)]);
  assert.deepEqual(putClipsOps(now, 's3', [at(2)]), []);
  assert.deepEqual([...usesOfFiles(one).keys()], [at(1), at(2), at(3)], 'none of them is called unused');
  assert.notEqual(cutMark(one, 's1'), cutMark(now, 's1'), 'what was drawn of it before is out of date');
  assert.ok(ofClips(now));
});

test('scenes that are chosen together are one, in the order one reads them, and it leads on where the last one led; one step back brings them again', () => {
  assert.deepEqual(joinable(three, ['e1', 's1', 's2']), ['s1', 's2']);
  assert.deepEqual(joinable(three, ['s1', 'e1']), []);
  const ops = oneSceneOps(three, ['s1', 's2', 's3'], 'Scene 1');
  const one = done(three, ops);
  assert.deepEqual(chain(one), [
    ['s1', 'Scene 1', ['take 1', 'take 2', 'take 3']],
    ['e1', 'The end', []],
  ]);
  assert.deepEqual(chain(done(one, inverseOf(three, ops).inverse)), chain(three));
  // the last two, with a way that led into the second of them
  const two = done(three, oneSceneOps(three, ['s2', 's3'], 'Scene 1'));
  assert.deepEqual(chain(two).map(([id]) => id), ['s1', 's2', 'e1']); // prettier-ignore
  // one that stood by itself, with an ending of its own
  const loose = done(three, [
    { op: 'addScene', id: 's4', title: 'take 4', source: { type: 'video', item: at(4) } },
    { op: 'addEnding', id: 'e2', title: 'Ending 2' },
    { op: 'connect', from: 's4', to: 'e2' },
  ]);
  const four = done(loose, oneSceneOps(loose, ['s1', 's2', 's3', 's4'], 'Scene 1'));
  assert.deepEqual([Object.keys(four.nodes), four.nodes.s1.next], [['s1', 'e1'], 'e1']);
  const named = done(three, [{ op: 'setField', node: 's1', field: 'title', value: 'The bridge' }]);
  assert.equal(done(named, oneSceneOps(named, ['s1', 's2'], 'Scene 1')).nodes.s1.title, 'The bridge', 'a name somebody gave stays');
});

test('a scene of several clips is a scene for each, called after its clip, and back', () => {
  const one = done(three, oneSceneOps(three, ['s1', 's2', 's3'], 'Scene 1'));
  const { ids, ops } = singleOps(one, placesOf(one), 's1');
  const many = done(one, ops);
  assert.deepEqual(chain(many), chain(three));
  assert.deepEqual(ids, ['s1', 's2', 's3']);
  assert.deepEqual(singleOps(three, placesOf(three), 's1').ops, []);
  // where somebody has laid the cards they stand in a row, and what stood behind makes room
  const laid = done(one, [{ op: 'moveNodes', positions: { s1: { x: 100, y: 50 }, e1: { x: 330, y: 50 } } }]);
  const row = done(laid, singleOps(laid, placesOf(laid), 's1').ops).studio.layout;
  assert.ok(row.s1.x < row.s2.x && row.s2.x < row.s3.x && row.s3.x < row.e1.x, JSON.stringify(row));
});

test('a clip let go on an option is what comes after it: the second one keeps the ending both shared, the first gets its own, and no card lies on another', () => {
  const choice = { kind: 'choice', title: '', prompt: 'Run?', options: [{ id: 'a', label: 'Run', to: 'e1' }, { id: 'b', label: 'Stay', to: 'e1' }] }; // prettier-ignore
  let now = story({ s1: scene('Scene 1', 'c1'), c1: choice, e1: { kind: 'ending', title: 'The end' } }, { s1: film(at(1), at(2)) });
  assert.equal(wayFor(now, 'c1'), 'opt-a');
  for (const [way, clip] of [['opt-a', 'assets/videos/ending run.mp4'], ['opt-b', 'assets/videos/ending stay.mp4']]) now = done(now, onWayOps(now, placesOf(now), 'c1', way, [clip], text).ops); // prettier-ignore
  const [a, b] = now.nodes.c1.options.map(({ to }) => to);
  assert.deepEqual([now.nodes[a].title, now.nodes[b].title], ['ending run', 'ending stay']);
  assert.deepEqual([now.nodes[now.nodes[a].next].title, now.nodes[now.nodes[b].next].title], ['Ending 2', 'The end']);
  assert.deepEqual(validateStory(now, { mode: 'edit' }).filter((one) => one.level === 'error'), []); // prettier-ignore
  const boxes = Object.entries(boardPlaces(now)).map(([id, p]) => ({ id, ...p, ...cardSize(now, id) }));
  for (const x of boxes) for (const y of boxes) if (x.id < y.id) assert.ok(x.x >= y.x + y.width || y.x >= x.x + x.width || x.y >= y.y + y.height || y.y >= x.y + x.height, `${x.id} on ${y.id}`); // prettier-ignore
  // on an ending one way leads to: before it; where several come together it is no way
  assert.deepEqual([wayInto(three, 'e1'), wayInto(three, 's2')], [{ from: 's3', handle: 'next' }, null]);
  const both = story({ s1: scene('Scene 1', 'c1'), c1: choice, e1: { kind: 'ending', title: 'The end' } }, {});
  assert.equal(wayInto(both, 'e1'), null);
  // and on an open way, and on the board
  const open = story({ s1: scene('Scene 1') }, {});
  assert.deepEqual(chain(done(open, onWayOps(open, placesOf(open), 's1', 'next', [at(4)], text).ops)).map(([, title]) => title), ['Scene 1', 'take 4', 'Ending 2']); // prettier-ignore
  const put = clipsSceneOps(open, { x: 0, y: 200 }, [at(5), at(6)], { ...text, scene: 'Scene 2' });
  assert.deepEqual([done(open, put.ops).nodes[put.id].title, clipsIn(done(open, put.ops).studio.clips[put.id].source)], ['Scene 2', [at(5), at(6)]]); // prettier-ignore
  assert.equal(done(open, put.ops).start, 's1', 'a story that has begun begins where it did');
});
test('the first clip on an empty canvas begins the story', () => {
  const none = done(null, [emptyStoryOp('Rear-view mirror', 'en')]);
  const { id, ops } = clipsSceneOps(none, { x: 0, y: 0 }, [at(1)], text);
  const begun = done(none, ops);
  assert.deepEqual([begun.start, begun.nodes[id].title, clipsIn(begun.studio.clips[id].source)], [id, 'take 1', [at(1)]]);
});

test('a scene shows its video or is told in pictures: the other one waits in the story, and one step back brings all of it back', () => {
  const pictures = [{ item: 'assets/images/a.jpg' }];
  const now = story({ s1: { ...scene('A', 's2'), text: 'Ann: Hello.' }, s2: scene('B') }, { s1: { ...film(at(1), at(2)), pictures } });
  assert.deepEqual([formOf(now, 's1'), formOf(now, 's2')], ['film', null]);
  const ops = formOps(now, 's1', 'pictures');
  const told = done(now, ops);
  assert.equal(formOf(told, 's1'), 'pictures');
  assert.deepEqual(
    [told.studio.clips.s1.source, clipsIn(told.studio.clips.s1.aside), told.studio.clips.s1.pictures],
    [undefined, [at(1), at(2)], pictures],
  );
  assert.deepEqual(done(told, inverseOf(now, ops).inverse), now);
  const back = done(told, formOps(told, 's1', 'film'));
  assert.deepEqual(back, now, 'and nothing is left aside');
  assert.equal(
    formOps(done(now, [{ op: 'bindScene', node: 's1', source: null }]), 's1', 'film'),
    null,
    'it has no video: which one is asked',
  );
  assert.deepEqual(clipsIn(done(told, onlyClipsOps(told, 's1', [at(3)])).studio.clips.s1.source), [at(3)], 'another one over its pictures');
});
test('clips that would be called the same are told apart', () => {
  assert.deepEqual(clipTitles(['a/1 夜路.mp4', 'a/2 夜路.mp4', 'a/3 家.mp4']), ['夜路 1', '夜路 2', '家']);
});
