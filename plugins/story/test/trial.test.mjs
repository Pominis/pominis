/** What the first trial with real pictures has found, each as it happened there.   pominis/dev/sandbox.sh run node --test plugins/story/test/trial.test.mjs */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { STORY, check, parse, progress } from '../plan.mjs';
import { LOOKS, planFile, shares } from '../pictures.mjs';
import { linesOf, speakerOf, unquoted, wordsUnder } from '../core.mjs';
import { looksFor } from '../../../pominis/dev/stand-in/stories.mjs';
import { note } from '../told.mjs';
import { plan, written } from './pictures.test.mjs';

const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const put = (root, file, value) => writeFile(join(root, file), JSON.stringify(value));

test('words in quotation marks after the name of somebody of the story are theirs, without the marks; a sentence before a quotation stays a sentence', async () => {
  const names = new Set(['林夏', 'The Father']);
  const said = (text) => linesOf(unquoted(text, names)).map((one) => [one.name, one.words]);
  assert.deepEqual(said('林夏：“先问他……”'), [['林夏', '先问他……']]);
  assert.deepEqual(said('林夏（低声）：「走」。'), [['林夏（低声）', '走。']]);
  assert.deepEqual(said('The Father: "Forty."'), [['The Father', 'Forty.']]);
  assert.deepEqual(said('纸条上写着：“别嫁给他。”'), [['', '纸条上写着：“别嫁给他。”']]);
  assert.equal(
    unquoted('林夏：“走。”她没有动。“走啊。”', names),
    '林夏：“走。”她没有动。“走啊。”',
    'speech and telling in one line is not guessed at',
  );
  const root = await written();
  const story = await read(root, STORY);
  const was = story.nodes.s2.text;
  story.nodes.s2.text = was.replace(/^周叙：(.+)$/m, '周叙：“$1”');
  assert.notEqual(story.nodes.s2.text, was);
  await put(root, STORY, story);
  assert.equal((await progress(root)).held.nodes.s2.text, was, 'read as what it means');
  await check(root);
  assert.equal((await read(root, STORY)).nodes.s2.text, was, 'and written so, for everybody who reads the file');
});
test('how somebody says a line makes no second person of them', () => {
  assert.deepEqual(
    linesOf('Leo: Come in.\nLeo (reading): Dear Leo.\n林夏（低声）：走。').map((one) => speakerOf(one.name)),
    ['Leo', 'Leo', '林夏'],
  );
});
test('nothing darkens a picture that has no words over it', () => {
  assert.equal(wordsUnder('（第二页：别嫁给他。）'), '');
  assert.equal(wordsUnder('(She turns the page.)'), '');
  assert.equal(wordsUnder('先问他。'), '先问他。');
});
test('a scene may have a picture for every one of its lines in brackets', () => {
  const text = '（信封。）\n（信纸。）\n（第二页。）\n（他的手。）\n（她的脸。）\n（门。）\n林夏：谁写的？';
  const story = { languages: { default: 'zh-CN' }, nodes: { s1: { kind: 'scene', text }, s2: { kind: 'scene', text: '林夏：走。' } } };
  assert.ok(shares(story, ['s1', 's2'], 12).s1.most >= 6, JSON.stringify(shares(story, ['s1', 's2'], 12).s1));
});
test('a plan that is there and wrong is asked for again with its number of views', async () => {
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  await plan(root);
  const one = await read(root, planFile('s1'));
  one.views = [{ line: 99, show: '1' }];
  await put(root, planFile('s1'), one);
  const at = await progress(root);
  assert.ok(at.about.plans.s1.wrong.length);
  const { next } = await import('../plan.mjs');
  assert.match(next(at).join('\n'), /at most \d+ pictures, about \d+ views/);
  assert.doesNotMatch(next(at).join('\n'), /object Object/);
});
test('the assistant is told, once, what the person has written while it worked, so that their words stand', async () => {
  const root = await written();
  const before = await read(root, STORY);
  const after = structuredClone(before);
  after.nodes.s4.text = after.nodes.s4.text.replace('林夏：你收了多少？', '林夏：你为什么不说？');
  assert.notEqual(after.nodes.s4.text, before.nodes.s4.text);
  after.nodes.c2.options[0].label = '把话筒给他';
  await note(root, before, after);
  const { check: said } = await import('../actions.mjs');
  await put(root, STORY, after);
  const { lines } = await said({}, { project: root, say() {} });
  assert.match(lines[0], /^MEANWHILE the person has written.*Their words stand/);
  assert.deepEqual(lines.slice(1, 3).sort(), ['- c2 is changed', '- s4: 林夏：你为什么不说？']);
  assert.doesNotMatch((await said({}, { project: root, say() {} })).lines.join('\n'), /MEANWHILE/);
});
