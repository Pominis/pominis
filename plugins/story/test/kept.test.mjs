/** What is there stays with what it belongs to (kept.mjs), without a Studio.   pominis/dev/test.sh rules; with one: pominis/money/test/kept.test.mjs */
import assert from 'node:assert/strict';
import test from 'node:test';
import { alike, noted, pairs, restored, stands, unfit, withFilms } from '../kept.mjs';

const NONE = { scenes: {}, emptied: [], films: [], takes: {} };
const story = (text, pictures, more = {}) => ({
  languages: { default: 'zh' },
  nodes: { s1: { kind: 'scene', text } },
  studio: { clips: { s1: { ...(pictures ? { pictures } : {}), ...more } } },
});
const TEXT = '（她推开门。）\n（门把手往下转。）\n林夏：谁在那里？\n（灯灭了。）';
const views = () => [
  { item: 'a.png', video: 'a.mp4' },
  { item: 'b.png', from: 2, video: 'b.mp4' },
  { item: 'a.png', from: 3 },
  { item: 'c.png', from: 4 },
];
const lines = (change) => {
  const all = TEXT.split('\n');
  change(all);
  return all.join('\n');
};

test('a view goes on as the one at the same words, else as the nearest of its picture', () => {
  const had = [
    { item: 'a.png', words: 'eins', said: 'eins' },
    { item: 'a.png', from: 5, words: 'fünf', said: 'fünf' },
  ];
  const { of, left } = pairs([{ item: 'a.png', from: 2, words: 'fünf' }], had);
  assert.equal(of.get(0), had[1]);
  assert.deepEqual(left, [had[0]]);
  assert.equal(pairs([{ item: 'a.png', from: 4, words: 'neu' }], had).of.get(0), had[1]);
  assert.equal(pairs([{ item: 'b.png' }], had).of.size, 0);
  const list = [
    { item: 'a.png', words: 'neu' },
    { item: 'a.png', from: 5, words: 'fünf' },
  ];
  const film = (scene, words) => ({ file: 'f.mp4', item: 'a.png', scene, words, said: words });
  assert.deepEqual(
    withFilms(list, 's1', { films: [film('s9', 'fünf')] }).map((one) => one.video),
    [undefined, 'f.mp4'],
    'from another scene only to its very words',
  );
  assert.deepEqual(
    withFilms(list, 's1', { films: [film('s9', 'zehn')] }).map((one) => one.video),
    [undefined, undefined],
  );
  assert.deepEqual(
    withFilms(list, 's1', { films: [film('s1', 'zehn')], there: () => false }).map((one) => one.video),
    [undefined, undefined],
    'a file that is gone is not shown',
  );
});
test('a line that says something else marks its film, and its picture where the line is only seen; what somebody moves to another line is meant for it', () => {
  const was = noted(NONE, story(TEXT, views()));
  assert.deepEqual(unfit(was, story(TEXT, views())), []);
  const odd = (text, pictures = views(), kept = was) =>
    unfit(noted(kept, story(text, pictures)), story(text, pictures)).map((one) => [one.number, Boolean(one.film), one.said]);
  assert.deepEqual(
    odd(
      lines((all) => {
        all[1] = '（外面下着大雨。）';
        all[2] = '林夏：今天真冷。';
        all[3] = '（他坐下来吃饭。）';
      }),
    ),
    [
      [2, true, '（门把手往下转。）'],
      [4, false, '（灯灭了。）'],
    ],
    'a picture behind somebody who speaks shows who speaks',
  );
  assert.deepEqual(
    odd(
      lines((all) => {
        all[1] = '（门把手慢慢往下转。）';
      }),
    ),
    [],
  );
  const moved = views();
  moved[3] = { item: 'c.png', from: 3, at: 0.5 };
  assert.deepEqual(odd(TEXT, moved), [], 'the words are as they were');
  assert.deepEqual(
    odd(
      lines((all) => {
        all.unshift('（夜里。）');
      }),
      views().map((one, n) => (n ? { ...one, from: one.from + 1 } : one)),
    ).map(([n]) => n),
    [1],
    'only the first stayed where another line stands now',
  );
  assert.ok(alike('（门把手往下转。）', '（门把手慢慢往下转。）') > 0.8 && alike('谁？', '好的') === 0);
});
test('a movement that is taken away is not kept waiting, one whose picture goes is; a scene arranged by hand comes back at its words', () => {
  const was = noted(NONE, story(TEXT, views()));
  const still = views();
  delete still[1].video;
  assert.deepEqual(noted(was, story(TEXT, still)).films, []);
  const gone = noted(
    was,
    story(
      TEXT,
      views().filter((one) => one.item !== 'b.png'),
    ),
  );
  assert.deepEqual(
    gone.films.map((one) => [one.file, one.item, one.words]),
    [['b.mp4', 'b.png', '（门把手往下转。）']],
  );
  assert.deepEqual(noted(gone, story(TEXT, views())).films, [], 'it stands again');
  assert.equal(was.scenes.s1.own, true);
  const empty = story(
    lines((all) => {
      all.unshift('（夜里。）');
    }),
    null,
  );
  assert.deepEqual(restored(was, empty, 's1'), [
    { item: 'a.png', video: 'a.mp4' },
    { item: 'b.png', video: 'b.mp4', from: 3 },
    { item: 'a.png', from: 4 },
    { item: 'c.png', from: 5 },
  ]);
  assert.equal(restored(was, story(TEXT, views()), 's1'), null);
  assert.equal(stands(was, empty, 's1').length, 4);
});
