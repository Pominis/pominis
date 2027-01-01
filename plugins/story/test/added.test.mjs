/** The page of an ending somebody has written to another story (player/added.ts).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayback, stepPlayback } from '../core.mjs';
import { NOTHING_SEEN, addedIn, answeredThere, explored, unhurried, wayThere } from './parts.mjs';

/** Two questions; Ann's answer at the second stands there only for whoever has gone out at the first. */
const story = {
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '灯', aspect: '9:16' },
  languages: { default: 'zh' },
  parents: [
    { title: 'older', options: ['c1.a'] },
    { title: '灯', options: ['c2.x'] },
  ],
  start: 's1',
  nodes: {
    s1: { kind: 'scene', text: '一。', next: 'c1' },
    c1: {
      kind: 'choice',
      prompt: '走吗？',
      timer: 5,
      default: 'b',
      options: [
        { id: 'a', label: '走', to: 's2' },
        { id: 'b', label: '留', to: 's2' },
      ],
    },
    s2: { kind: 'scene', text: '二。', next: 'c2' },
    c2: {
      kind: 'choice',
      prompt: '关哪一盏？',
      timer: 6,
      default: 'q',
      options: [
        { id: 'l', label: '南湖', to: 'e1' },
        { id: 'q', label: '不说话', to: 'e2' },
        { id: 'x', label: '“把月亮关了。”', to: 's3', if: { picked: 'c1.a' } },
      ],
    },
    s3: { kind: 'scene', text: '三。', next: 'e3' },
    e1: { kind: 'ending', title: '甲' },
    e2: { kind: 'ending', title: '乙' },
    e3: { kind: 'ending', title: '接班' },
  },
};
const added = { options: ['c2.x'], endings: ['e3'] };

/** Plays this way; a pick of `null` waits until the time is over. */
function played(picks, one = story, known = NOTHING_SEEN) {
  let now = createPlayback(one, null, {});
  const send = (event) => {
    now = stepPlayback(now, event).state;
    known = explored(known, now);
  };
  send({ type: 'restart' });
  for (let step = 0; step < 60 && now.phase !== 'ended'; step += 1) {
    if (now.phase !== 'choice') send({ type: 'next' });
    else if (!picks.length) break;
    else {
      send({ type: 'tick', dt: 0.5 });
      const pick = picks.shift();
      if (pick === null) for (let s = 0; s < 40 && now.phase === 'choice'; s += 1) send({ type: 'tick', dt: 1 });
      else send({ type: 'pick', optionId: pick });
    }
  }
  return { now, known, log: now.log };
}

test('what is theirs: the answer the file names last, and the ending no other road leads to', () => {
  assert.deepEqual(addedIn(story), added);
  assert.equal(addedIn({ ...story, parents: undefined }), null);
  assert.equal(addedIn({ ...story, parents: [{ title: '灯', options: ['c9.x', 'c2.gone', 'toString.x'] }] }), null);
  assert.equal(addedIn({ ...story, parents: [{ title: '灯', options: ['c1.b'] }] }), null); // it leads where others lead
});

test('the clock stands still at their question and nowhere else, and the file stays as it is', () => {
  const calm = unhurried(story, added);
  assert.equal(played(['a', null]).now.ending.id, 'e2');
  assert.deepEqual([played(['a', null], calm).now.phase, played(['a', null], calm).now.choice.timed], ['choice', false]);
  assert.equal(played([null], calm).now.phase, 'choice'); // the first one still runs out, and leads to the second
  assert.equal(played([null], calm).now.choice.id, 'c2');
  assert.equal(story.nodes.c2.timer, 6);
  assert.deepEqual(
    [answeredThere(added, ['c1.a']), answeredThere(added, ['c2.l']), answeredThere(added, [], played(['a', 'l']).log)],
    [false, true, true],
  );
});

test('at another ending the way there comes first, right behind their answer; once it was reached, never again', () => {
  const { known, log } = played(['a', 'l']);
  const door = wayThere(story, added, known, log);
  assert.deepEqual([door.answer, door.behind], ['“把月亮关了。”', { node: 's3', picks: ['a', 'x'] }]);
  // whoever stayed at the first question cannot see their answer at all: the way there is another one
  const stayed = played(['b', 'q']);
  assert.deepEqual(wayThere(story, added, stayed.known, stayed.log).behind, { node: 's3', picks: ['a', 'x'] });
  const there = played(['a', 'x']);
  assert.equal(there.now.ending.id, 'e3');
  assert.equal(wayThere(story, added, there.known, there.log), null);
  const later = played(['a', 'q'], story, there.known);
  assert.equal(wayThere(story, added, later.known, later.log), null);
});
