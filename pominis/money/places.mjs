/**
 * With the account our server makes only so many things at once, by the plan (`atOnce`), and refuses what is beyond that. The story's own lots keep to it (story.mjs `room`); the canvas orders
 * every shot of "Make all" in one moment. So what is made there waits here for its place, what was asked for first goes first; and what is refused all the same, because a lot or another
 * window has the places, asks again in a while. Nothing is paid while it waits, and a stop ends it.
 */
import { atOnce } from './account.mjs';

const AGAIN = 5000;
const PATIENCE = 15 * 60_000;
const line = [];
let taken = 0;
const sleep = (ms, signal) =>
  new Promise((done, fail) => {
    const stop = () => (clearTimeout(timer), fail(signal.reason));
    const timer = setTimeout(() => (signal?.removeEventListener('abort', stop), done()), ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
async function place(signal) {
  signal?.throwIfAborted();
  if (taken < atOnce()) {
    taken += 1;
    return;
  }
  await new Promise((done, fail) => {
    const mine = () => (signal?.removeEventListener('abort', stop), done());
    const stop = () => (line.splice(line.indexOf(mine), 1), fail(signal.reason));
    line.push(mine);
    signal?.addEventListener('abort', stop, { once: true });
  });
}
/** Does `work` as soon as there is a place for it: one call of our server that makes something. */
export async function inPlace(work, signal) {
  await place(signal);
  try {
    for (const end = Date.now() + PATIENCE; ; await sleep(AGAIN, signal))
      try {
        return await work();
      } catch (error) {
        if (error?.status !== 429 || Date.now() > end) throw error;
      }
  } finally {
    const next = line.shift(); // the place goes on to who waits longest
    if (next) next();
    else taken -= 1;
  }
}
