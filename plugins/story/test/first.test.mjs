// The first scene comes alone: its words, whom it shows and where, a few pictures; the rest when somebody has seen it.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { OUTLINE, STORY, agree, check, next, order, parse, progress } from '../plan.mjs';
import { CAST, LOOKS, OPENING, SHOWN, placed, planFile, wordsOf } from '../pictures.mjs';
import { WRITING } from '../writing/kept.mjs';
import { askForScenes } from '../writing/ask.mjs';
import { setMode } from '../mode.mjs';
import { looksFor, outlineFor, planFor, textOf, wanted } from '../../../pominis/dev/stand-in/stories.mjs';

const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const put = async (root, file, value) => {
  await mkdir(join(root, file, '..'), { recursive: true });
  await writeFile(join(root, file), JSON.stringify(value));
};
const states = (at) => at.steps.map((one) => one.state).join(' ');
async function write(root, ids, zh) {
  const story = await read(root, STORY);
  for (const id of ids) story.nodes[id].text = textOf(zh, id);
  await put(root, STORY, story);
}
/** Somebody has said yes to the outline, and the Studio has written the first scene and waits. */
async function begun(zh) {
  const root = await mkdtemp(join(tmpdir(), 'first-'));
  await put(root, OUTLINE, outlineFor(zh));
  await agree(root);
  const { story } = await progress(root);
  await write(root, story.scenes.slice(0, 1), zh);
  await put(root, WRITING, { state: 'stopped', why: 'first', by: 'quick', written: story.scenes.slice(0, 1) });
  return root;
}
async function draw(root, only) {
  const looks = await read(root, LOOKS);
  const people = (await read(root, CAST).catch(() => ({ people: {} }))).people;
  await mkdir(join(root, 'assets/image'), { recursive: true });
  for (const [n, one] of looks.looks.entries()) {
    if (one.kind === 'voice' || !only.has(one.name)) continue;
    const picture = `assets/image/look-${n}.png`;
    await writeFile(join(root, picture), 'x');
    people[one.name] = { picture, agreed: true, words: wordsOf(one, looks.style) };
  }
  await put(root, CAST, { people });
}

test('its people and its place alone, five pictures at most, then a word about the rest; and the rest is asked for as ever', async () => {
  for (const zh of [true, false]) {
    const root = await begun(zh);
    let at = await progress(root);
    const [first] = at.story.scenes;
    assert.equal(at.part, 'first');
    assert.equal(states(at), 'done done now next next');
    assert.match(next(at)[0], /NOW: who and where/);
    await put(root, LOOKS, looksFor(zh));
    // a scene that is still open is nobody's line: no narrator is missed for it
    const told = (await check(root)).lines.join('\n');
    assert.match(told, /tell the first scene in pictures/);
    assert.doesNotMatch(told, /narrator|sound\.json/);
    const plans = wanted(told);
    assert.deepEqual(
      plans.map(({ scene }) => scene),
      [first],
    );
    assert.ok(Number(/at most (\d+) pictures/.exec(told)[1]) <= OPENING);
    assert.match(told, /at most 3 people and one place/);
    // more people than the sum that was said before has in it: the plan is not taken
    const crowd = planFor(zh, plans[0]);
    const all = looksFor(zh).looks.filter((one) => one.kind !== 'voice');
    if (all.length > SHOWN) {
      const some = all.map((one) => `@${one.name}`).join(zh ? '，' : ', ');
      await put(root, planFile(first), { ...crowd, pictures: [{ ...crowd.pictures[0], prompt: some }, ...crowd.pictures.slice(1)] });
      assert.match((await check(root)).lines.join('\n'), /at most 4 in this scene/);
    }
    await put(root, planFile(first), crowd);
    at = await progress(root);
    const shown = new Set([...at.about.pictures.values()].flatMap((one) => one.shows));
    assert.deepEqual([...at.about.due].sort(), [...shown].sort());
    assert.ok(at.about.due.size < at.about.looks.length, 'not everybody of the story');
    assert.match((await check(root)).lines.join('\n'), /stop and leave the word to the person/);
    await draw(root, at.about.due);
    at = await progress(root);
    assert.deepEqual([at.about.agreed, at.about.begun, states(at)], [true, true, 'done done done now next']);
    // the scene is drawn: the others wait to be asked for, and whoever comes in them is not agreed to yet
    const story = await read(root, STORY);
    for (const one of at.about.pictures.values()) await writeFile(join(root, one.item), 'x');
    story.studio.clips[first] = { pictures: placed(at.about, first) };
    await put(root, STORY, story);
    at = await progress(root);
    assert.equal(at.part, 'rest');
    assert.equal(states(at), 'done now next done next');
    assert.deepEqual([at.about.agreed, at.about.begun], [false, true]);
    assert.match(next(at)[0], /NOW: stop\. The first scene is there.*`pominis story write`/);
    // all is written: the others are drawn, the first scene stays what it is
    await write(root, order(at.held), zh);
    await put(root, WRITING, { state: 'done' });
    at = await progress(root);
    assert.deepEqual([at.part, at.about.due.size], [null, at.about.looks.length]);
    assert.equal(states(at), 'done done now done next');
  }
});
test('where all was handed over nothing stands apart, and the writer who goes on is told what was seen already', async () => {
  const root = await begun(false);
  await setMode(root, 'auto');
  const at = await progress(root);
  assert.equal(at.part, null);
  assert.match(next(at)[0], /`pominis story write` lets it go on/);
  const outline = outlineFor(false);
  const [one, two] = at.story.scenes;
  const alone = askForScenes(outline, at.held, [one], {}, { alone: true })[1].content;
  assert.match(alone, /this scene alone/);
  assert.doesNotMatch(alone, new RegExp(`^- ${two} |Then the endings`, 'm'));
  const rest = askForScenes(outline, at.held, [two], { [one]: 'It stands.' })[1].content;
  assert.match(rest, /has been seen: go on from it.*\n\n\{"id":"s1","text":"It stands\."\}/);
  assert.match(rest, /Then the endings: /);
});
