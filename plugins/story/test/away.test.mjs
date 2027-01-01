/** The net goes and comes back: what was typed meanwhile saves itself, without a press (../studio/features/story/model/sync.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StorySync } from '../studio/features/story/model/sync.ts';

const story = (text) => ({
  format: 'pominis.story/0.5',
  languages: { default: 'en', text: ['en'] },
  episode: { title: 'T', aspect: '9:16' },
  start: 's1',
  variables: {},
  nodes: { s1: { kind: 'scene', title: 'A', text, next: 'e1' }, e1: { kind: 'ending', title: 'E', summary: '' } },
  studio: { layout: {}, clips: {}, playtest: { routes: {} } },
});
const queue = ({ uncertain }) => {
  const timers = [];
  const net = { on: false, saved: 0 };
  const transport = {
    read: async () => ({ revision: 'r1', story: story('one') }),
    apply: async (_revision, ops) => {
      if (!net.on) throw new TypeError('Failed to fetch');
      net.saved += 1;
      return { revision: 'r2', story: story(ops[0].value) };
    },
  };
  const sync = new StorySync(
    transport,
    { revision: 'r1', story: story('one') },
    {
      uncertain: () => uncertain,
      setTimer: (run) => timers.push(run) && run,
      clearTimer: (run) => timers.splice(timers.indexOf(run), 1),
    },
  );
  return { sync, net, timers };
};
const settle = async () => {
  for (let n = 0; n < 20; n += 1) await null;
};
test('nobody answers: it is tried again by itself, and saved once the net is back', async () => {
  const { sync, net, timers } = queue({ uncertain: true });
  sync.edit([{ op: 'setField', node: 's1', field: 'text', value: 'two' }]);
  await sync.flush();
  assert.equal(sync.state, 'failed');
  assert.equal(timers.length, 1);
  timers.shift()();
  await settle();
  assert.equal(sync.state, 'failed');
  net.on = true;
  timers.shift()();
  await settle();
  assert.equal(sync.state, 'saved');
  assert.equal(net.saved, 1);
  assert.equal(timers.length, 0);
});
test('what the server has refused is not sent again by itself', async () => {
  const { sync, timers } = queue({ uncertain: false });
  sync.edit([{ op: 'setField', node: 's1', field: 'text', value: 'two' }]);
  await sync.flush();
  assert.equal(sync.state, 'failed');
  assert.equal(timers.length, 0);
});
