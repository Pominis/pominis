/** Our colours in OpenFilm's light theme are made from the dark ones.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { light, lighter } from '../light.mjs';
const need = createRequire(createRequire(new URL('../../../packages/openfilm/package.json', import.meta.url)).resolve('vite'));
const channel = (one) => {
  const c = one / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const bright = (hex) =>
  [1, 3, 5].reduce((sum, at, n) => sum + [0.2126, 0.7152, 0.0722][n] * channel(parseInt(hex.slice(at, at + 2), 16)), 0);
const contrast = (a, b) => (Math.max(bright(a), bright(b)) + 0.05) / (Math.min(bright(a), bright(b)) + 0.05);

test('what can be read on dark can be read on light: grounds, words, signs and tints', () => {
  const grounds = ['#0e0e10', '#141416', '#1b1b1e', '#232327'];
  for (const word of [
    '#f1f1f3',
    '#d6d6da',
    '#b9b9c0',
    '#a6a6ad',
    '#a3a3aa',
    '#8a8a92',
    '#85858c',
    '#ff8296',
    '#ffd58a',
    '#7fd39b',
    '#c9b8ff',
  ])
    for (const ground of grounds)
      assert.ok(
        contrast(lighter(word), lighter(ground)) >= 4.3,
        `${word} on ${ground}: ${contrast(lighter(word), lighter(ground)).toFixed(1)}`,
      );
  for (const [word, ground] of [
    ['#ff8fa3', '#25151b'],
    ['#8ed3a8', '#15251b'],
  ])
    assert.ok(contrast(lighter(word), lighter(ground)) >= 4.3, `${word} on ${ground}`);
});
test('white stays white on a colour, what lies on a picture and the player stay as they are, and nothing else comes in', () => {
  const made = light(
    need('postcss'),
    '.a{color:#fff;background:#ff3b5c;padding:3px}.b{color:#fff;background:#000b}.c{color:#a6a6ad;margin:0}.psp-d{color:#fff}.e{display:flex}@media (width<9px){.c{color:#f1f1f3}}@keyframes x{to{color:#fff}}',
  ).replace(/\s+/g, ' ');
  assert.equal(
    made.trim(),
    ":where([data-theme='light']) .a{background:#d91f45}:where([data-theme='light']) .c{color:#525252}@media (width<9px){:where([data-theme='light']) .c{color:#1b1b1b}}"
      .replace('#525252', lighter('#a6a6ad'))
      .replace('#1b1b1b', lighter('#f1f1f3')),
  );
});
