/** The Mac stays awake while something is made, for whatever reason, and may sleep again when the last one has ended. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { stayAwake } from '../awake.mjs';

const holds = () => {
  try {
    return execFileSync('/usr/bin/pgrep', ['-P', String(process.pid), 'caffeinate'], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean).length;
  } catch {
    return 0;
  }
};
test('awake while an assistant works, a film is drawn or pictures are made', { skip: process.platform !== 'darwin' }, async () => {
  let making = false;
  const said = [];
  const awake = stayAwake({ making: () => making, log: (line) => said.push(line), every: 20 });
  const soon = () => new Promise((done) => setTimeout(done, 150));
  await soon();
  assert.equal(holds(), 0);
  making = true;
  await soon();
  assert.equal(holds(), 1);
  awake.working(['/x']);
  making = false;
  await soon();
  assert.equal(holds(), 1, 'the assistant still works');
  awake.working([]);
  await soon();
  assert.equal(holds(), 0);
  const job = (status) => awake.event({ type: 'plugin', plugin: 'film', data: { type: 'export', job: { id: 'a', status, project: 'p' } } });
  job('waiting');
  await soon();
  assert.equal(holds(), 1);
  job('done');
  await soon();
  assert.equal(holds(), 0);
  making = true;
  await soon();
  awake.close();
  await soon();
  assert.equal(holds(), 0);
  assert.equal(said.length, 5);
});
test('a Mac that does not let it is no reason to stop', async () => {
  const awake = stayAwake({ making: () => true, program: '/nowhere/caffeinate', every: 20 });
  await new Promise((done) => setTimeout(done, 100));
  awake.close();
});
