// A tab that was closed: online its assistant's work is done to the end, and not for ever.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whenGone } from '../stays.mjs';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const gone = (left, more = {}) => {
  const seen = [];
  const off = whenGone({
    works: () => left-- > 0,
    end: () => seen.push('end'),
    away: () => seen.push('away'),
    every: 5,
    most: 1000,
    ...more,
  });
  return { seen, off };
};
test('nothing is being made: it ends as a window does, and nobody is told twice', async () => {
  const { seen } = gone(0);
  await pause(40);
  assert.deepEqual(seen, ['end']);
});
test('an assistant works: it ends only when that is done, and what draws is told once', async () => {
  const { seen } = gone(3);
  await pause(12);
  assert.deepEqual(seen, ['away']);
  await pause(60);
  assert.deepEqual(seen, ['away', 'end']);
});
test('work without an end does not keep it for ever; somebody who comes back calls it off', async () => {
  const long = gone(Number.POSITIVE_INFINITY, { most: 30 });
  await pause(90);
  assert.deepEqual(long.seen, ['away', 'end']);
  const back = gone(Number.POSITIVE_INFINITY);
  await pause(12);
  back.off();
  await pause(30);
  assert.deepEqual(back.seen, ['away']);
});
