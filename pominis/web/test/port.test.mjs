/** Who starts the Studio twice reads why the second one does not begin, and what to do.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const start = fileURLToPath(new URL('../../dev.sh', import.meta.url));
test(
  'dev.sh on a port that is taken says so in words, for each of the ports it needs',
  { skip: process.platform !== 'darwin' },
  async (t) => {
    const listen = (at) =>
      new Promise((done) => {
        const server = createServer();
        server.once('error', () => done(null)).listen(at, '127.0.0.1', () => done(server));
      });
    // one whose neighbours nobody else on this machine has: they are asked for first
    let taken = null;
    while (!taken) {
      const one = await listen(0);
      const beside = await Promise.all([6, 14, 20].map((less) => listen(one.address().port - less)));
      for (const server of beside) if (server) await new Promise((done) => server.close(done));
      if (beside.every(Boolean)) taken = one;
      else one.close();
    }
    t.after(() => taken.close()); // also when it fails: an open port would keep the whole run waiting
    const { port } = taken.address();
    const run = (at, how) =>
      spawnSync('/bin/bash', [start, ...how], { env: { ...process.env, POMINIS_PORT: String(at) }, encoding: 'utf8', timeout: 20000 });
    for (const [at, how] of [
      [port, []],
      [port - 6, []],
      [port - 20, ['demo']],
    ]) {
      const { status, stdout, stderr } = run(at, how);
      assert.equal(status, 1);
      assert.match(stdout, new RegExp(`^Port ${port} is in use`));
      assert.match(stdout, /POMINIS_PORT=\d+ pominis( demo)?/);
      assert.equal(stderr, '');
    }
  },
);
