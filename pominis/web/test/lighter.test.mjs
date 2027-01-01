import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lighter } from '../lighter.mjs';

const said = (text) => ({ role: 'user', content: [{ type: 'text', text }] });
const does = (id, command) => ({ role: 'assistant', content: [{ type: 'toolCall', id, name: 'bash', arguments: { command } }] });
const answer = (toolCallId, long, more = []) => ({
  role: 'toolResult',
  toolCallId,
  content: [{ type: 'text', text: 'x'.repeat(long) }, ...more],
});

test('long answers of earlier turns are left out; what this turn has asked for, a skill, a short one and a picture stay', () => {
  const picture = { type: 'image', data: '…' };
  const all = [
    said('write it'),
    does('1', 'pominis skill story'),
    answer('1', 18_000),
    does('2', 'cat plugins/story/skills/story/references/pictures.md'),
    answer('2', 15_000),
    does('3', 'pominis story show'),
    answer('3', 40_000, [picture]),
    does('4', 'pominis story check'),
    answer('4', 300),
    said('another line'),
    does('5', 'pominis story show'),
    answer('5', 40_000),
  ];
  const sent = lighter(all);
  const long = (n) => sent[n].content[0].text.length;
  assert.deepEqual([long(2), long(4), long(8), long(11)], [18_000, 15_000, 300, 40_000]);
  assert.match(sent[6].content[0].text, /^\[40000 signs of an earlier answer are left out/);
  assert.equal(sent[6].content[1], picture);
  assert.equal(all[6].content[0].text.length, 40_000); // what is kept stays as it was
});
test('nothing long: the very same conversation is sent, or the memory of the model’s maker would not know it again', () => {
  const all = [said('a'), does('1', 'ls'), answer('1', 200), said('b')];
  assert.equal(lighter(all), all);
});
