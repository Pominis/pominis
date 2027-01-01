/** Who speaks is said in the story (`people`): the outline and the looks put it there, and whoever is named or typed at a line.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { applyOps, linesOf, maybeSaidBy, namesIn, openStory, validateStory, whoSpeaks } from '../core.mjs';
import { agree, freed, storyOf } from '../plan.mjs';
import { timed } from '../pictures.mjs';
import { translate, without } from '../tongue.mjs';
import { outlineFor } from '../../../pominis/dev/stand-in/stories.mjs';
import { inverseOf, lineOps, namedOps, newLinesOps, speaksOps } from './parts.mjs';

const byHand = (text, more = {}) => {
  const said = openStory({
    ...storyOf({ title: 'x', language: 'en', start: 's1', nodes: {} }),
    nodes: { s1: { kind: 'scene', title: 'One', text } },
    ...more,
  });
  assert.ok(said.ok, JSON.stringify(said.findings));
  return said.story;
};
const doing = (story, ops) => {
  const said = applyOps(story, ops);
  assert.ok(said.ok, JSON.stringify(said.error));
  return said.story;
};
const speakers = (story, id = 's1') => linesOf(story.nodes[id].text, namesIn(story)).map((line) => line.name);

test('"The old man: Sit down." is asked about at its line, and one press makes it his, in every line that begins so', () => {
  const story = byHand('(Rain.)\nThe old man: Sit down.\nMara: This is my kitchen.\nThe old man: It was mine first.');
  assert.deepEqual(speakers(story), ['', '', 'Mara', '']);
  assert.equal(maybeSaidBy(story, 'The old man: Sit down.'), 'The old man');
  assert.equal(maybeSaidBy(story, 'Mara: This is my kitchen.'), '');
  assert.equal(maybeSaidBy(story, '(Rain.)'), '');
  const ops = speaksOps(story, ['The old man']);
  const next = doing(story, ops);
  assert.deepEqual(speakers(next), ['', 'The old man', 'Mara', 'The old man']);
  assert.deepEqual(next.people, [{ name: 'Mara' }, { name: 'The old man' }], 'whoever spoke before still does');
  assert.equal(maybeSaidBy(next, 'The old man: Sit down.'), '');
  const back = doing(next, inverseOf(story, ops).inverse);
  assert.equal(back.people, undefined, 'and ⌘Z takes it back');
});
test('a story that says who speaks: somebody new who is typed or named at a line goes into the list and is no narration', () => {
  const story = byHand('Mara: Come in.', { people: [{ name: 'Mara' }] });
  const typed = doing(story, newLinesOps(story, 's1', 1, ['Tom: Hello.', 'It is late: the lamps are out.']));
  assert.deepEqual(speakers(typed), ['Mara', 'Tom', '']);
  const changed = doing(typed, lineOps(typed, 's1', 3, 'Dr. Lee: Sit.'));
  assert.deepEqual(speakers(changed), ['Mara', 'Tom', ''], 'its form does not show that it is a name');
  assert.equal(maybeSaidBy(changed, 'Dr. Lee: Sit.'), 'Dr. Lee', 'so it is asked');
  const named = doing(changed, namedOps(changed, 'La abuela'));
  assert.ok(namesIn(named).has('La abuela'));
  assert.deepEqual(namedOps(byHand('Mara: Come in.'), 'Tom'), [], 'a story without a list that reads the name anyway needs none');
  assert.equal(doing(byHand('Mara: Hm.'), namedOps(byHand('Mara: Hm.'), 'The old man')).people.length, 2);
});
test('the check asks about it, too, and only where the story says who speaks', () => {
  const codes = (story) => validateStory(story, {}).filter((one) => one.code === 'speaker_unknown').length;
  assert.equal(codes(byHand('The note says: come.')), 0);
  assert.equal(codes(byHand('The note says: come.', { people: [{ name: 'Mara' }] })), 1);
});
test('an outline names its people and what kind of work it is; who gets a face or a voice later is known, too', async () => {
  const root = mkdtempSync(join(tmpdir(), 'people-'));
  mkdirSync(join(root, 'story'));
  const outline = { ...outlineFor(false), genre: 'A chamber piece' };
  writeFileSync(join(root, 'story/outline.json'), JSON.stringify(outline));
  assert.ok((await agree(root)).ok);
  const story = JSON.parse(readFileSync(join(root, 'story/story.json'), 'utf8'));
  assert.deepEqual(
    story.people.map((one) => one.name),
    outline.people.map((one) => one.name),
  );
  assert.equal(story.episode.genre, 'A chamber piece');
  writeFileSync(
    join(root, 'story/looks.json'),
    JSON.stringify({
      style: 'x',
      looks: [
        { name: 'the woman in grey', kind: 'voice' },
        { name: 'The hall', kind: 'place' },
      ],
    }),
  );
  const now = await freed(root, story);
  assert.ok(namesIn(now).has('the woman in grey') && !namesIn(now).has('The hall'));
  now.nodes.s1.text = '(The hall.)\nthe woman in grey: He is not at home.';
  assert.deepEqual(
    timed(now, 's1').map((one) => one.who),
    ['', 'the woman in grey'],
  );
  const { people: _none, ...old } = story;
  assert.equal((await freed(root, old)).people, undefined, 'a story from before is read by its form, for ever');
  assert.equal(storyOf({ title: 'x', nodes: {} }).people, undefined);
});
test('in another language they speak under the name they have there', async () => {
  const root = mkdtempSync(join(tmpdir(), 'people-'));
  const story = byHand('The old man: Sit down.\nHe waits.', { people: [{ name: 'The old man' }] });
  const ops = await translate(root, async () => story, 'zh-CN', {
    ask: async (lines) => lines.map((line) => ({ 'The old man': '老人', 'Sit down.': '坐。' }[line] ?? '他等着。')),
  });
  const next = doing(story, ops);
  assert.deepEqual(next.people, [{ name: { en: 'The old man', 'zh-CN': '老人' } }]);
  assert.deepEqual(
    linesOf(next.nodes.s1.text['zh-CN'], namesIn(next)).map((line) => line.name),
    ['老人', ''],
  );
  assert.equal(whoSpeaks(next).size, 2);
  assert.deepEqual(doing(next, without(next, 'zh-CN')).people, [{ name: 'The old man' }]);
});
