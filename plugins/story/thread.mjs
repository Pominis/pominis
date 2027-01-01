/** Work that would hold the Studio up, in a thread of its own, which ends when nothing comes for a while and gives its memory back. */
import { Worker } from 'node:worker_threads';

/** `url`: a file that answers `{ id, … }` with `{ id, said }` or `{ id, error }`. Gives a function that asks it. */
export function threadOf(url, rest = 15_000) {
  let worker = null;
  let ending = null;
  let count = 0;
  const waiting = new Map();
  return (question) => {
    clearTimeout(ending);
    if (!worker) {
      const mine = new Worker(
        url,
        process.env.POMINIS_DESK ? { execArgv: ['--import', new URL('../../pominis/web/tab/hands.mjs', import.meta.url).href] } : {},
      );
      worker = mine;
      mine.unref();
      const gone = (error) => {
        if (worker === mine) worker = null;
        for (const [id, one] of waiting)
          if (one.by === mine) {
            waiting.delete(id);
            one.fail(error);
          }
      };
      mine.on('message', ({ id, said, error }) => {
        const one = waiting.get(id);
        waiting.delete(id);
        if (error) one?.fail(new Error(error));
        else one?.done(said);
        if (!waiting.size) {
          ending = setTimeout(() => {
            worker = null;
            void mine.terminate();
          }, rest);
          ending.unref();
        }
      });
      mine.on('error', gone);
      mine.on('exit', () => gone(new Error('it ended')));
    }
    const by = worker;
    return new Promise((done, fail) => {
      count += 1;
      waiting.set(count, { done, fail, by });
      by.ref();
      by.postMessage({ id: count, ...question });
    }).finally(() => {
      if (![...waiting.values()].some((one) => one.by === by)) by.unref();
    });
  };
}
