/** One way, and who decides on it.   pominis/dev/sandbox.sh run node --test plugins/story/test/mode.test.mjs */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { OUTLINE, STORY, agree, next, howFar, openStep, progress } from '../plan.mjs';
import { goesOn, handedOver, lookedAt, readMode, setMode } from '../mode.mjs';
import { outlineFor } from '../../../pominis/dev/stand-in/stories.mjs';

const project = async (outline = outlineFor(true)) => {
  const root = await mkdtemp(join(tmpdir(), 'mode-'));
  await mkdir(join(root, 'story'));
  if (outline) await writeFile(join(root, OUTLINE), JSON.stringify(outline));
  return root;
};
const said = async (root) => next(await progress(root)).join('\n');

test('step by step is what nobody has chosen; everything handed over is kept with the project, before there is a story, and can be changed at any time', async () => {
  const root = await project(null);
  assert.equal((await readMode(root)).mode, 'steps');
  assert.equal((await progress(root)).mode, 'steps');
  assert.equal(await setMode(root, 'whatever'), false);
  assert.equal(await setMode(root, 'auto', { pictures: 40 }), true);
  assert.equal((await progress(root)).mode, 'auto');
  await writeFile(join(root, OUTLINE), JSON.stringify(outlineFor(true)));
  assert.equal((await progress(root)).size.pictures, 40, 'the outline says the number of the button');
  assert.match(await said(root), /left everything to you.*pominis story agree/);
  assert.doesNotMatch(await said(root), /stop and leave/);
  await setMode(root, 'steps');
  assert.match(await said(root), /stop and leave the word to the person/);
  await setMode(root, 'auto', { pictures: 40 });
  await agree(root);
  assert.equal(JSON.parse(await readFile(join(root, OUTLINE), 'utf8')).pictures, 40, 'no more are drawn than stood on the button');
  assert.equal((await readMode(root)).mode, 'auto', 'a story of its own, its versions and turns taken back do not change it');
  assert.doesNotMatch(await readFile(join(root, STORY), 'utf8'), /"auto"/);
  assert.match(await said(root), /write the scenes/);
});
test('an outline that does not hold is repaired first, whoever decides', async () => {
  const bad = outlineFor(true);
  bad.nodes.s2.next = 's99';
  const root = await project(bad);
  await setMode(root, 'auto');
  assert.match(await said(root), /repair the outline/);
});
test('the assistant looks once at the people and once at the first scene, then no more', async () => {
  const root = await project();
  await setMode(root, 'auto');
  await lookedAt(root, 'looks');
  const one = await readMode(root);
  assert.ok(one.looked.looks && !one.looked.sample);
  await lookedAt(root, 'sample');
  assert.ok((await readMode(root)).looked.looks);
  await setMode(root, 'steps');
  await setMode(root, 'auto');
  assert.ok((await readMode(root)).looked.sample, 'also when it was handed back and forth');
});

test('the Studio says "go on" once for each step and can never go in circles', async () => {
  const root = await project(null);
  const step = async (over = false) => openStep(await progress(root), { over });
  await setMode(root, 'auto');
  assert.equal(await step(), null, 'nothing is written: it may have asked for the idea');
  await writeFile(join(root, OUTLINE), JSON.stringify(outlineFor(true)));
  assert.equal(await step(), 'outline');
  assert.deepEqual([await goesOn(root, 'outline'), await goesOn(root, 'outline')], [true, false]);
  assert.equal(await step(), null, 'said once, it is not said again, also by a page that was loaded anew');
  await agree(root);
  assert.equal(await step(), 'story');
  await goesOn(root, 'story');
  assert.equal(await step(), null);
  await writeFile(join(root, OUTLINE), JSON.stringify({ ...outlineFor(true), title: 'Another one' }));
  await agree(root);
  assert.equal(await step(), null, 'nor for another story the assistant has put in its place');
  await setMode(root, 'steps');
  assert.equal(await step(), null, 'step by step nothing is said');
  await setMode(root, 'auto');
  assert.equal(await step(), null, 'the assistant itself cannot begin it anew');
  await handedOver(root);
  assert.equal(await step(), 'story', 'the person can, by handing it over once more');
});
test('while something is drawn it is said again as long as more has come since, and not for ever', () => {
  const at = (planned, went = {}, now = 'sample') => ({
    ...{ mode: 'auto', story: {}, now, went, pictures: { planned }, sound: { there: true, plan: { bare: [] } } },
    steps: [{ id: 'sample', made: 0 }],
  });
  const went = (planned, times = 1) => ({ sample: { at: 'x', far: howFar(at(planned)), times } });
  assert.equal(openStep(at(0)), 'sample');
  assert.equal(openStep(at(0, went(0))), null, 'nothing has come: it is not said again');
  assert.equal(openStep(at(1, went(0))), 'sample', 'a scene has its plan since');
  assert.equal(openStep(at(1, went(0, 8))), null, 'often enough');
  assert.equal(openStep(at(1, { sample: '2026-12-27T10:00:00Z' })), null, 'said by an earlier Studio');
  assert.equal(openStep(at(1, { story: { ...went(0).sample } }, 'story')), null, 'a story is not written twice');
});
test('whoever asks for the same state twice hears it once', async () => {
  const root = await project(null);
  assert.deepEqual([await goesOn(root, 'all', 'a'), await goesOn(root, 'all', 'a'), await goesOn(root, 'all', 'b')], [true, false, true]);
});
