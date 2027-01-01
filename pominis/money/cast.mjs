/** Who is agreed to, with which face and which voice (`story/cast.json`): changed one at a time, only by a person's press or by something that was made. */
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeAtomic } from '../../packages/openfilm/studio/server/atomic.mjs';
import { ownHand, personal } from '../../plugins/story/hands.mjs';
import { CAST, readCast } from '../../plugins/story/pictures.mjs';

const queue = new Map();
/** `work` gets the cast and may change it; what it returns, else the cast. */
export function castOf(root, work) {
  const turn = (queue.get(root) ?? Promise.resolve()).then(async () => {
    let raw = null;
    try {
      raw = JSON.parse(await readFile(join(root, CAST), 'utf8'));
    } catch {
      /* the first */
    }
    const cast = { people: {}, placed: {}, unlike: {}, voices: {}, heard: {}, ...raw, ...readCast(raw) };
    const before = JSON.stringify(cast);
    const said = work?.(cast);
    if (work && JSON.stringify(cast) !== before) {
      const file = join(root, CAST);
      await mkdir(dirname(file), { recursive: true });
      await (personal() ? writeAtomic : ownHand)(file, `${JSON.stringify(cast, null, 1)}\n`);
    }
    return said ?? cast;
  });
  queue.set(
    root,
    turn.catch(() => {}),
  );
  return turn;
}
