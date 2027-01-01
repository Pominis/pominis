/** Where the canvas has to stand so that a card is whole (cards.tsx). No React and no page: ../web/test/view.test.mjs. */
type Box = { left: number; top: number; right: number; bottom: number };
type View = { x: number; y: number; zoom: number };
const ROOM = { side: 24, top: 62, foot: 76, gap: 14 }; // the bar over a card, the row of tools under the board, between a card and its box
/** Where the board has to stand so that a card (`node`, as it is on the screen) is whole with its box of this size under it: a little smaller where both have no room. Null: they are. */
export function wholeView(board: Box, node: Box, panel: { w: number; h: number }, view: View): View | null {
  const high = board.bottom - ROOM.foot - (board.top + ROOM.top);
  const [w, h] = [node.right - node.left, node.bottom - node.top];
  const scale = Math.max(0.1, Math.min(1, (high - panel.h - ROOM.gap) / h));
  const wide = Math.max(w * scale, panel.w);
  const middle = (node.left + node.right) / 2;
  const least = board.left + ROOM.side + wide / 2;
  const most = board.right - ROOM.side - wide / 2;
  const x = least > most ? (board.left + board.right) / 2 : Math.min(most, Math.max(least, middle));
  const top = Math.min(board.bottom - ROOM.foot - panel.h - ROOM.gap - h * scale, Math.max(board.top + ROOM.top, node.top));
  const left = x - (w * scale) / 2;
  if (scale === 1 && Math.abs(left - node.left) < 1 && Math.abs(top - node.top) < 1) return null;
  const at = { x: (node.left - board.left - view.x) / view.zoom, y: (node.top - board.top - view.y) / view.zoom }; // of the card on the board
  const zoom = view.zoom * scale;
  return { zoom, x: left - board.left - at.x * zoom, y: top - board.top - at.y * zoom };
}
