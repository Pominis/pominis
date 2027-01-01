/** What stands above the words (a fault of the second trial), with four of its real pictures, small.   pominis/dev/sandbox.sh run node --test plugins/story/test/eyes.test.mjs */
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { lookAt } from '../eyes/find.mjs';
import { choiceTop, frameOf, hidden, people, rowsOf, wordsTop } from '../eyes/frame.mjs';
import { known, see } from '../eyes/known.mjs';
import { placed, readPlan } from '../pictures.mjs';

const file = (name) => join(import.meta.dirname, 'pictures', `${name}.jpg`);
const line = { name: '程砚', words: '你那时候天天吃药，写过很多东西。' };
const near = (a, b, by = 0.05) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
/** The least of the mouth's and the chin's distance to the words; below 0 they are covered. */
const free = (seen, area, top) => Math.min(...hidden(seen, area, top).map((one) => top - one.chin));

test('faces are found, near and far, also turned away, and nothing else is one', async () => {
  const [face] = people((await lookAt(file('face'))).faces);
  near(face.x + face.w / 2, 0.51);
  near(face.y, 0.22);
  near(face.y + face.h, 0.55);
  near(face.mouth[1], 0.46);
  assert.equal(people((await lookAt(file('three'))).faces).length, 3);
  assert.deepEqual(people((await lookAt(file('scar'))).faces), [], 'a neck is no face');
});
test('where the words begin: as high as the player puts them', () => {
  assert.equal(wordsTop({}), 1);
  assert.ok(wordsTop({ name: '程砚', words: '你又走神了，照照。' }) > wordsTop(line) - 1e-9);
  assert.ok(wordsTop({ words: '两年前。' }) > wordsTop({ name: 'x', words: '两年前。' }));
  near(wordsTop(line), 0.61, 0.02);
  near(wordsTop(line, true), 0.63, 0.02); // a stage of 9:16 and of 16:9, measured in the player
  assert.equal(rowsOf('妈！我喝了点酒，是照姐开车，你放心。二十分钟就到，a story of ours啊。', 15.6), 3);
  assert.equal(rowsOf('He has asked it for the third time.', 30.5), 1);
  assert.ok(choiceTop({ prompt: '你说什么？', options: 3 }) < choiceTop({ prompt: '你说什么？', options: 2 }));
});
test('a closer view of a face has it above the words, where three fixed heights had it under them', async () => {
  const seen = await lookAt(file('face'));
  const top = wordsTop(line);
  assert.ok(free(seen, [0.22, 0.02, 0.56], top) < -0.2, 'as it was: the mouth under the words');
  for (const close of ['top', 'middle', null])
    for (const at of [top, wordsTop({ name: '程宁', words: '妈！我喝了点酒，是照姐开车，你放心。二十分钟就到，a story of ours啊。' })])
      assert.ok(free(seen, frameOf({ close, seen, top: at }), at) >= 0, `${close} at ${at}`);
  const [tight, wide] = ['top', 'middle'].map((close) => frameOf({ close, seen, top })[2]);
  assert.ok(tight < wide && wide < 0.9, 'two sizes, and both nearer than the whole');
});
test('of three people the one at the side it names; where nobody stands there, the place itself', async () => {
  const seen = await lookAt(file('three'));
  const row = people(seen.faces).sort((a, b) => a.x - b.x);
  const top = wordsTop(line);
  for (const [close, one] of [
    ['top right', row[2]],
    ['left', row[0]],
  ]) {
    const [x, y, s] = frameOf({ close, seen, top });
    const middle = (one.x + one.w / 2 - x) / s;
    assert.ok(middle > 0.2 && middle < 0.85, `${close}: ${middle}`);
    assert.ok((one.y + one.h - y) / s < top);
  }
  const all = frameOf({ close: 'middle', seen, top });
  assert.ok(
    row.every((one) => one.x >= all[0] - 0.01 && one.x + one.w <= all[0] + all[2] + 0.01),
    'without a side all of them',
  );
  const chair = await lookAt(file('chair'));
  const [x, , s] = frameOf({ close: 'left', seen: chair, top });
  assert.ok(x < 0.12 && x + s < 0.8, 'the empty chair at the left, and not whoever sits next to it');
});
test('a thing without a face stands above the words: the scar on a shoulder; numbers set by looking stand as they are', async () => {
  const seen = await lookAt(file('scar'));
  const top = wordsTop({ words: '两年前那场车祸，她一点也不记得。' });
  const [x, y, s] = frameOf({ close: 'top', seen, top });
  const scar = [(0.58 - x) / s, (0.4 - y) / s];
  assert.ok(scar[1] > 0.1 && scar[1] < top - 0.08, `the scar at ${scar}`);
  assert.ok(scar[0] > 0.1 && scar[0] < 0.9);
  assert.ok((0.4 - 0.02) / 0.56 > top - 0.03, 'as it was: in the dark');
  assert.deepEqual(frameOf({ close: [0.1, 0.2, 0.5], seen, top }), [0.1, 0.2, 0.5]);
  assert.equal(frameOf({ close: null, seen, top }), null);
});
test('a face that is low in a whole picture comes up; one that is free stays where it is', () => {
  const at = (y) => ({ faces: [{ x: 0.3, y, w: 0.3, h: 0.22, eyes: [0.45, y + 0.08], mouth: [0.45, y + 0.17], sure: 0.93 }] });
  const top = wordsTop(line);
  assert.equal(frameOf({ seen: at(0.2), top }), null);
  const area = frameOf({ seen: at(0.5), top });
  assert.ok(area && free(at(0.5), area, top) >= -0.01);
  assert.equal(frameOf({ seen: at(0.5), top: 1 }), null, 'where no words stand nothing covers it');
});
test('whatever is found, the part lies in its picture: the story takes no other', () => {
  let seed = 7;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const sharp = { w: 18, h: 32, at: Array.from({ length: 576 }, () => Math.floor(r() * 10)).join('') };
  for (let n = 0; n < 20000; n += 1) {
    const faces = Array.from({ length: Math.floor(r() * 4) }, () => {
      const [w, h] = [r() * 0.6, r() * 0.7];
      const [x, y] = [r() * (1.1 - w) - 0.05, r() * (1.1 - h) - 0.05];
      return { x, y, w, h, eyes: [x + w / 2, y + h * 0.4], mouth: [x + w / 2, y + h * 0.8], sure: r() * 0.4 + 0.6 };
    });
    const close = [null, 'top', 'middle', 'bottom', 'left', 'top right', 'bottom left'][Math.floor(r() * 7)];
    const area = frameOf({ close, seen: { faces, sharp: n % 40 ? null : sharp }, top: r() });
    assert.ok(
      area === null ||
        (area.length === 3 &&
          area.every((one) => Number.isFinite(one) && one >= 0) &&
          area[2] >= 0.2 &&
          area[0] + area[2] <= 1 + 1e-9 &&
          area[1] + area[2] <= 1 + 1e-9),
      `${close}: ${area}`,
    );
  }
});
test('a plan takes words or three numbers, and its views stand in the story with the part where the face is free', async () => {
  const lines = [
    { line: 1, seconds: 5, who: '', whole: '（他站在门口。）' },
    { line: 2, seconds: 4, who: '程砚', whole: '程砚：你那时候天天吃药，写过很多东西。' },
  ];
  const how = { scene: 's1', lines, names: ['程砚', '门口'], places: ['门口'], most: 2, refs: 2 };
  const plan = (close) =>
    readPlan(
      {
        pictures: [{ id: '1', prompt: '胸口以上：@程砚 站在@门口' }],
        views: [
          { line: 1, show: '1' },
          { line: 2, show: '1', close },
        ],
      },
      how,
    );
  assert.deepEqual(plan([0.2, 0.1, 0.6]).wrong, []);
  for (const bad of [[0.6, 0.1, 0.6], [0.1, 0.2], [0, 0, 0.1], 'up'])
    assert.match(plan(bad).wrong.join(), /shares of the picture/, JSON.stringify(bad));
  const root = await mkdtemp(join(tmpdir(), 'eyes-'));
  await mkdir(join(root, 'assets/image'), { recursive: true });
  const item = 'assets/image/s1-p1-00000000.png';
  await copyFile(file('face'), join(root, item));
  assert.equal(await see(root, [item]), true);
  assert.equal(await see(root, [item]), false, 'once');
  const pictures = new Map([['s1.1', { now: item, item }]]);
  const seen = known(root);
  const put = placed({ plans: { s1: { ...plan('top'), scene: 's1', lines } }, pictures, seen, wide: false }, 's1');
  assert.equal(put[0].area, undefined);
  assert.ok(free(seen[item], put[1].area, wordsTop(line)) >= 0);
  await writeFile(join(root, 'assets/image/broken.png'), 'x');
  assert.equal(await see(root, ['assets/image/broken.png']), true);
  assert.deepEqual(known(root)['assets/image/broken.png'].faces, [], 'what nobody can read is not looked at for ever');
});
