/** What was picked in the library for a new story (given.mjs): said at the step where it counts, and usable there by name.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { lookedAt } from '../mode.mjs';
import { OUTLINE, STORY, agree, check, next, order, parse, progress, toRead } from '../plan.mjs';
import { LOOKS, placed, planFile, readPlan } from '../pictures.mjs';
import { clipSound, openStory } from '../core.mjs';
import { GIVEN, heardGiven, readGiven, seenGiven } from '../given.mjs';
import { WRITING } from '../writing/kept.mjs';
import { SOUND, readSound, soundOf } from '../voices.mjs';
import { looksFor, outlineFor, planFor, soundFor, textOf, wanted } from '../../../pominis/dev/stand-in/stories.mjs';

const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const put = async (root, file, value) => {
  await mkdir(join(root, file, '..'), { recursive: true });
  await writeFile(join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
};
const style = { id: 'watercolor', name: '水彩', words: 'watercolor painting, soft washes, visible paper texture' };
const given = {
  style,
  music: [{ name: '慢雨', path: 'assets/slow-rain.m4a', find: 'music/slow-rain' }],
  sounds: [{ name: '我的门铃', path: 'assets/bell.m4a' }],
  clips: [{ name: '街道', path: 'assets/street.mp4' }],
  pictures: [{ name: '海报', path: 'assets/poster.png' }],
};
/** A story written to its end, nobody described yet. */
async function written() {
  const root = await mkdtemp(join(tmpdir(), 'given-'));
  await put(root, OUTLINE, outlineFor(true));
  await agree(root);
  const story = await read(root, STORY);
  for (const id of Object.keys(story.nodes)) if (story.nodes[id].kind === 'scene') story.nodes[id].text = textOf(true, id);
  await put(root, STORY, story);
  await lookedAt(root, 'meet', toRead(await progress(root)).marks);
  for (const { path } of [...given.music, ...given.sounds, ...given.clips, ...given.pictures]) await put(root, path, 'x');
  await put(root, clipSound('assets/street.mp4').first, 'x');
  return root;
}
const told = async (root) => next(await progress(root)).join('\n');

test('before there is a story the assistant hears of all of it', async () => {
  const root = await mkdtemp(join(tmpdir(), 'given-'));
  assert.ok(!(await told(root)).includes('picked'));
  await put(root, GIVEN, given);
  const said = await told(root);
  assert.match(said, /there is no story yet/);
  for (const one of [
    '"海报": a picture, assets/poster.png',
    `"街道": a clip, assets/street.mp4; its first picture is ${clipSound('assets/street.mp4').first}`,
    '"慢雨": music',
    '"我的门铃": a sound',
  ])
    assert.ok(said.includes(one), said);
});
test('what was picked is said when it counts: the look before anybody is described, sounds and clips before the first scene is planned, and not again once they stand there', async () => {
  const root = await written();
  assert.ok(!(await told(root)).includes('picked'), 'nothing was picked, nothing is said');
  await put(root, GIVEN, given);
  assert.deepEqual(await readGiven(root), given);
  const who = await told(root);
  assert.match(who, /NOW: who and where/);
  assert.ok(who.includes(JSON.stringify(style.words)) && who.includes('"picked": {"id":"watercolor"'), who);
  await put(root, LOOKS, { ...looksFor(true), style: style.words, picked: style });
  const first = await told(root);
  assert.equal((await progress(root)).about.styled, '水彩');
  assert.match(first, /NOW: tell the first scene in pictures/);
  assert.ok(first.includes('"find": "music/slow-rain"') && first.includes('"file": "assets/bell.m4a"'), first);
  assert.ok(first.includes('"own": "assets/street.mp4"') && first.includes('"own": "assets/poster.png"'));
  assert.ok(!first.includes(style.words));
  /* the plan of the first scene has the clip in it */
  const [one] = wanted((await check(root)).lines.join('\n'));
  const plan = planFor(true, one);
  const own = { ...plan, pictures: [{ id: 'c', own: 'assets/street.mp4' }, ...plan.pictures.slice(1)] };
  own.views = plan.views.map((view) => ({ ...view, show: view.show === plan.pictures[0].id ? 'c' : view.show }));
  own.pictures = own.pictures.map((picture) => (picture.like === plan.pictures[0].id ? { ...picture, like: undefined } : picture));
  await put(root, planFile(one.scene), own);
  await put(root, SOUND, soundFor(true, order((await progress(root)).held)));
  const at = await progress(root);
  assert.deepEqual(at.about.plans[one.scene].wrong, []);
  const mine = at.about.pictures.get(`${one.scene}.c`);
  assert.deepEqual([mine.state, mine.item, mine.video], ['made', clipSound('assets/street.mp4').first, 'assets/street.mp4']);
  const shown = placed(at.about, one.scene);
  assert.equal(shown.find((view) => view.item === mine.item).video, 'assets/street.mp4', 'and it moves');
  assert.equal(shown.filter((view) => view.video).length, 1, 'once');
  const story = structuredClone(at.held);
  story.studio.clips[one.scene] = { pictures: shown };
  assert.ok(openStory(story).ok);
  const after = seenGiven(given, new Set([...at.about.pictures.values()].map(({ page }) => page))).join('\n');
  assert.ok(!after.includes('street.mp4') && after.includes('poster.png'));
});
test('music and sounds they have picked are heard in the first scene already, which comes alone, and the plan goes on with the others', async () => {
  const root = await mkdtemp(join(tmpdir(), 'given-'));
  await put(root, OUTLINE, outlineFor(true));
  await agree(root);
  const write = async (ids) => {
    const story = await read(root, STORY);
    for (const id of ids) story.nodes[id].text = textOf(true, id);
    await put(root, STORY, story);
  };
  const [first] = (await progress(root)).story.scenes;
  await write([first]);
  await put(root, WRITING, { state: 'stopped', why: 'first', written: [first] });
  await put(root, LOOKS, looksFor(true));
  assert.ok(!(await told(root)).includes(SOUND), 'nothing was picked: music comes with the others');
  await put(root, GIVEN, given);
  const said = await told(root);
  assert.match(said, /NOW: tell the first scene in pictures/);
  assert.match(said, /sound\.json .* for this scene alone/);
  assert.ok(said.includes('"find": "music/slow-rain"') && said.includes('"file": "assets/bell.m4a"'), said);
  await put(root, planFile(first), planFor(true, wanted(said)[0]));
  await put(root, SOUND, { music: { rain: { name: '慢雨', find: 'music/slow-rain' } }, scenes: { [first]: { music: 'rain' } } });
  assert.match((await check(root)).lines.join('\n'), /stop and leave the word.*Only the first scene is written/);
  /* a plan that speaks of the others already is as good */
  const all = order((await progress(root)).held);
  const alone = await read(root, SOUND);
  await put(root, SOUND, soundFor(true, all));
  assert.deepEqual((await progress(root)).sound.plan.wrong, []);
  await put(root, SOUND, { ...alone, scenes: { ...alone.scenes, s99: { music: 'rain' } } });
  assert.match((await check(root)).lines.join('\n'), /scenes\.s99: there is no such scene/);
  await put(root, SOUND, alone);
  /* the others are being written, then all of them stand */
  await write(all.slice(1, 3));
  await put(root, WRITING, { state: 'writing', at: Date.now() });
  assert.ok(!(await check(root)).lines.join('\n').includes(SOUND));
  await write(all);
  await put(root, WRITING, { state: 'done' });
  await lookedAt(root, 'meet', toRead(await progress(root)).marks);
  await check(root); // a thought or two about the story, once
  const rest = (await check(root)).lines.join('\n');
  assert.match(rest, /What one hears of the whole story.*What stands there stays/);
  assert.ok(!rest.includes(`${first} "`) && rest.includes(`${all.at(-1)} "`), rest);
  assert.ok(!rest.includes('music/slow-rain') && rest.includes('"file": "assets/bell.m4a"'), 'what is heard already is not said again');
});
test('a picture or a clip of their own in a plan is a file in assets/ that is there', async () => {
  const how = {
    ...{ scene: 's1', lines: [{ line: 1, seconds: 5, who: '', whole: 'a' }], names: ['门口'], places: ['门口'], most: 2 },
  };
  const plan = (own) => ({ light: 'noon', pictures: [{ id: '1', own }], views: [{ line: 1, show: '1' }] });
  assert.deepEqual(readPlan(plan('assets/poster.png'), how).wrong, []);
  for (const own of ['../poster.png', 'assets/../../poster.png', 'story/story.json', 'assets/a.html', 7])
    assert.match(readPlan(plan(own), how).wrong.join(), /`own` is a picture or a clip/);
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  const [one] = wanted((await check(root)).lines.join('\n'));
  const made = planFor(true, one);
  const pictures = made.pictures.map((picture, n) => (n ? { ...picture, like: undefined } : { id: picture.id, own: 'assets/none.png' }));
  await put(root, planFile(one.scene), { ...made, pictures });
  assert.match((await progress(root)).about.plans[one.scene].wrong.join(), /there is no assets\/none\.png/);
});
test('a recording of their own is the piece: it is there at once, no library is asked, and what is no recording is refused', async () => {
  const how = { scenes: ['s1'], lines: { s1: [{ seconds: 3 }] } };
  const plan = (file) => ({
    music: { rain: { name: '雨', file } },
    scenes: { s1: { music: 'rain' } },
  });
  assert.deepEqual(readSound(plan('assets/rain.m4a'), how).wrong, []);
  for (const file of ['rain.m4a', 'assets/../rain.m4a', 'assets/rain.html'])
    assert.match(readSound(plan(file), how).wrong.join(), /`file` is a recording/);
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  const { held, about } = await progress(root);
  const sound = soundFor(true, order(held));
  const [music] = Object.keys(sound.music);
  sound.music[music] = { name: '慢雨', file: 'assets/slow-rain.m4a' };
  await put(root, SOUND, sound);
  const { pieces, plan: read_ } = await soundOf(root, held, order(held), { looks: about.known });
  assert.deepEqual(read_.wrong, []);
  const mine = pieces.find((one) => one.kind === 'music' && one.id === music);
  assert.deepEqual([mine.file, mine.now, mine.open], ['assets/slow-rain.m4a', 'assets/slow-rain.m4a', false]);
  assert.ok(
    pieces.some((one) => one.open),
    'the others are looked for',
  );
});
test('nothing is said where nothing was given', () => {
  assert.deepEqual(heardGiven({ music: [], sounds: [] }), []);
  assert.deepEqual(seenGiven({ clips: [], pictures: [] }, new Set()), []);
});
