/** The thread that looks at pictures, one after the other (known.mjs). */
import { parentPort } from 'node:worker_threads';
import { lookAt } from './find.mjs';
let turn = Promise.resolve();
parentPort.on('message', ({ id, file, wide }) => {
  turn = turn.then(async () => {
    try {
      parentPort.postMessage({ id, said: await lookAt(file, wide) });
    } catch (error) {
      parentPort.postMessage({ id, error: error.message });
    }
  });
});
