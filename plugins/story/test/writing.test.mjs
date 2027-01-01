// The Studio has a story written: what is asked, and what is read of an answer that comes in pieces.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WRITERS, askForReading, askForScenes, mended, mendsIn, pieces, priceOf } from '../writing/ask.mjs';
import { isOpen, order, storyOf } from '../plan.mjs';
import { outlineFor, textOf } from '../../../pominis/dev/stand-in/stories.mjs';

const outline = outlineFor(false);
const story = storyOf(outline);
const scenes = order(story);
const written = () => ({
  ...story,
  nodes: Object.fromEntries(
    Object.entries(story.nodes).map(([id, node]) => [id, node.kind === 'scene' ? { ...node, text: textOf(false, id) } : node]),
  ),
});

test('the writer is given the whole outline, how a scene is written and how long each is to be, and no command of ours', () => {
  const [system, user] = askForScenes(outline, story, scenes).map((one) => one.content);
  assert.match(system, /Somebody wants something now/);
  assert.match(system, /Seen\*\* stands in brackets/);
  assert.doesNotMatch(system, /pominis |story\.json|`check`/);
  for (const id of scenes) assert.match(user, new RegExp(`^- ${id} "`, 'm'));
  assert.ok(user.includes(outline.truth));
  const [, again] = askForScenes(outline, story, scenes.slice(1), { [scenes[0]]: 'It stands.' });
  assert.match(again.content, /leave it out:\n\n\{"id":"s1","text":"It stands\."\}/);
});
test('a scene is there as soon as its last sign has come, whatever stands between, and also with new lines written twice over', () => {
  const read = pieces();
  assert.deepEqual(read.take('Here it is:\n{"id": "s1", "text": "(A do'), []);
  assert.deepEqual(read.take('or.)\\\\nRosa: \\"Yes\\" {she'), []);
  assert.deepEqual(read.take('} says."}\n\n{"id":"S2",'), [{ id: 's1', text: '(A door.)\nRosa: "Yes" {she} says.' }]);
  assert.deepEqual(read.take('"text":"Two."} {"id":"s3"}'), [{ id: 's2', text: 'Two.' }]);
});
test('what the editor wants different is put in where its words stand once, and nothing that takes a scene its lines', () => {
  const now = written();
  const [first] = scenes;
  const lines = textOf(false, first).split('\n');
  const end = Object.keys(now.nodes).find((id) => now.nodes[id].kind === 'ending');
  const answer = `1. All hold [mostly].\n===\n${JSON.stringify([
    { id: first, was: lines[1], now: '(She waits.)' },
    { id: first, was: lines[0], now: '' },
    { id: first, was: 'words that stand nowhere', now: 'x' },
    { id: end, was: now.nodes[end].summary, now: '' },
    { id: 'zz', was: 'a', now: 'b' },
  ])}`;
  const mends = mendsIn(answer);
  assert.equal(mends.length, 5);
  const { done, operations } = mended(now, mends);
  assert.deepEqual(
    done.map(({ now: next }) => next),
    ['(She waits.)', ''],
  );
  assert.equal(operations.length, 1);
  assert.equal(operations[0].value.split('\n').length, lines.length - 1);
  const kept = mended(now, mends, [first]);
  assert.deepEqual(
    kept.done.map(({ now: next }) => next),
    ['(She waits.)'],
    'a scene whose pictures are planned keeps its lines',
  );
  assert.deepEqual(mendsIn('nothing to mend'), []);
});
test('the words of a choice are changed at the one option that has them', () => {
  const now = written();
  const [id, node] = Object.entries(now.nodes).find(([, one]) => one.kind === 'choice');
  const label = node.options[1].label;
  const { operations } = mended(now, [{ id, was: label, now: 'Say nothing' }]);
  assert.deepEqual(operations, [{ op: 'setField', node: id, option: node.options[1].id, field: 'label', value: 'Say nothing' }]);
});
test('the editor reads the story with its ways, and a writer costs what the service says', () => {
  const [, user] = askForReading(written());
  const said = JSON.parse(user.content);
  assert.deepEqual(Object.keys(said.nodes), Object.keys(story.nodes));
  assert.ok(scenes.every((id) => !isOpen(written(), id)));
  const words = { [WRITERS[0].model]: { input: { credits: 1000 }, output: { credits: 5000 } } };
  assert.equal(priceOf(WRITERS[0], words), 170); // the most it takes: 136 and a quarter more
  assert.equal(priceOf(WRITERS[1], words), null);
});
