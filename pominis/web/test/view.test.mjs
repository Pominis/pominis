/** A card with its box is whole in a laptop's window, 1440 by 675: over the row of tools, beside the chat (../../page/view.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wholeView } from '../../page/view.ts';

const board = { left: 72, top: 40, right: 1022, bottom: 645 }; // the canvas there, with the chat at its right
const panel = { w: 680, h: 200 };
const at = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
/** Where the card is after the board has moved. */
const after = (node, view, next) => {
  const [x, y] = [(node.left - board.left - view.x) / view.zoom, (node.top - board.top - view.y) / view.zoom];
  const k = next.zoom / view.zoom;
  const left = x * next.zoom + next.x + board.left;
  const top = y * next.zoom + next.y + board.top;
  return at(left, top, (node.right - node.left) * k, (node.bottom - node.top) * k);
};
const whole = (node) => {
  const middle = (node.left + node.right) / 2;
  assert.ok(node.top >= board.top + 40, `top ${node.top}`);
  assert.ok(node.bottom + 14 + panel.h <= board.bottom - 70, `foot ${node.bottom + 14 + panel.h}`);
  assert.ok(middle - panel.w / 2 >= board.left && middle + panel.w / 2 <= board.right, `sides ${middle}`);
};
for (const [name, node, view] of [
  ['Voice, laid in the middle at full size', at(440, 190, 320, 350), { x: 368, y: 150, zoom: 1 }],
  ['a picture beside the chat', at(770, 130, 220, 220), { x: 300, y: -40, zoom: 0.63 }],
  ['a card half over the left edge', at(20, 140, 200, 220), { x: -90, y: 12, zoom: 0.63 }],
  ['a tall film low on the board', at(500, 400, 330, 590), { x: 12, y: 300, zoom: 1.4 }],
])
  test(`${name} is whole afterwards, and stays`, () => {
    const next = wholeView(board, node, panel, view);
    const now = after(node, view, next);
    whole(now);
    assert.equal(wholeView(board, now, panel, next), null);
  });
test('a card that is whole does not move', () => {
  assert.equal(wholeView(board, at(400, 110, 200, 200), panel, { x: 0, y: 0, zoom: 0.5 }), null);
});
test('a narrow board, narrower than the box: the box stands in its middle', () => {
  const small = { left: 0, top: 0, right: 600, bottom: 600 };
  const next = wholeView(small, at(0, 100, 100, 100), panel, { x: 0, y: 0, zoom: 1 });
  assert.equal(next.x + 50, 300);
});
