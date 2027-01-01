/**
 * One key for everything (OpenRouter speaks and plays, too, for prices that are published); another voice for somebody; music and sounds that a
 * person has chosen, moved or taken away.   pominis/dev/test.sh sound
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { harness } from './harness.mjs';
import { mergeStory } from '../../../plugins/story/merge.mjs';

let h;
const bills = (kind) => h.service.bills.filter((one) => !kind || one.kind === kind);
before(async () => {
  h = await harness({ sound: 'openrouter' });
});
after(async () => {
  await h.close();
});
beforeEach(() => {
  h.service.bills.length = 0;
  h.service.control({
    plain: true,
    next: [],
    price: 0.03,
    rates: {},
    time: null,
    limit: 0,
    never: '',
    voices: { next: [], time: null, limit: 0, rates: {} },
  });
});

test(
  'one key draws, speaks and plays; the price is the sum of all, and what was spent is what was billed',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    let at = await p.now();
    assert.deepEqual([at.offers.looks.count, at.offers.looks.voices, at.offers.looks.unknown], [9, 7, []]);
    assert.equal(at.offers.looks.amount, 0.27);
    await p.begun();
    at = await p.now();
    assert.equal(at.offers.all.music, 1);
    assert.ok(at.offers.all.amount > at.offers.all.count * 0.03 + 0.04);
    await p.press('all');
    at = await p.done('all');
    assert.deepEqual([bills('music').length, bills('sound').length], [2, 0]);
    assert.equal(at.sound.lacks.sounds, 2, 'nobody connected makes sounds, and it is said');
    assert.equal(at.sound.lines.length, 0);
    const spent = bills().reduce((sum, one) => sum + one.cost, 0);
    assert.ok(Math.abs(at.paid.sum - spent) < 0.004, `${at.paid.sum} said, ${spent} billed`);
    assert.equal(at.paid.unknown, 0);
    assert.ok(bills('voice').every((one) => !/^\[/.test(one.prompt)));
    for (const one of bills('voice'))
      assert.match(
        one.how_,
        /^Speak in native Chinese, .+\. Speaker: an? .+\./,
        'the language and who speaks go along: these voices have no age of their own, and an accent',
      );
    assert.ok(new Set(bills('voice').map((one) => one.how_)).size > 2, 'and it is another one for another person');
    const story = p.read('story/story.json');
    assert.equal(story.nodes.s1.music, 'letter');
    assert.equal(story.nodes.s6.music, 'silence');
    assert.ok(!story.studio.clips.s1.sounds, 'a sound that is not there is not named');
  },
);
test(
  'a story that came with its voices and lets what nobody says be read is given no narrator by a press for faces',
  { timeout: 60000 },
  async () => {
    const s1 = '雨下了一整夜。\n林夏：何姐，这封信是谁送来的？\n没有人回答。\n何姐：放下。先把灯关了。';
    const p = await h.project({ texts: { s1 } });
    const theirs = 'assets/audio/theirs.wav';
    mkdirSync(join(p.folder, 'assets/audio'), { recursive: true });
    assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=2', join(p.folder, theirs)]).status, 0);
    const story = p.read('story/story.json');
    const said = s1.split('\n').filter((line) => line.includes('：'));
    story.studio.clips.s1 = { ...story.studio.clips.s1, voices: { 'zh-CN': Object.fromEntries(said.map((line) => [line, theirs])) } };
    p.put('story/story.json', story);
    const narrator = (at) => at.sound.speakers.find((one) => one.name === '');
    assert.ok(narrator(await p.now()), 'one can still be chosen');
    await p.press('looks');
    const at = await p.done('looks');
    assert.ok(!narrator(at).voices[0]?.id);
    assert.ok(bills('voice').length > 0, 'the people are heard');
    assert.deepEqual(Object.keys(p.read('story/story.json').studio.clips.s1.voices['zh-CN']).sort(), said.toSorted());
  },
);
test(
  'who first speaks after the first scene is heard with all the rest: nobody has agreed to their voice, and their lines are in the price and are made',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const lines = (await p.now()).sound.lines.length;
    const cast = p.read('story/cast.json');
    for (const mine of Object.values(cast.voices)) for (const one of Object.values(mine)) one.agreed = false;
    p.put('story/cast.json', cast);
    const { offers } = await p.now();
    assert.ok(lines > 0 && offers.all.voices > 0, 'the lines that lack are counted');
    await p.press('all');
    const at = await p.done('all');
    assert.equal(at.sound.lines.length, 0, 'every line has its voice');
    assert.equal(at.agreedAll, true);
    assert.equal(at.offers.hear, null, 'and nobody is asked about a voice any more');
  },
);
test('one scene alone comes with its voices and its music, and nothing of another', { timeout: 60000 }, async () => {
  const p = await h.project();
  await p.begun();
  let at = await p.now();
  const one = at.byScene.s4;
  assert.ok(one.count > 0 && one.voices > 0);
  const from = bills('voice').length;
  await p.press('scene', { scene: 's4' });
  at = await p.done('scene');
  const made = bills('voice').slice(from);
  assert.equal(made.length, one.voices);
  assert.equal(at.sound.lines.filter((line) => line.scene === 's4').length, 0);
  assert.ok(at.sound.lines.some((line) => line.scene === 's7'));
  assert.equal(p.read('story/story.json').nodes.s4.music, 'hall');
});
test(
  'another voice for somebody: heard first, the old one goes on until one agrees, then only their lines are made again',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    await p.begun();
    let at = await p.now();
    const had = at.sound.speakers.find((one) => one.name === '何姐').voices[0];
    const { voices } = await p.at('voices?name=何姐');
    assert.ok(voices.length > 5);
    assert.equal(voices.filter((one) => one.now).length, 1);
    assert.ok(voices.slice(0, 5).every((one) => one.gender === 'f'));
    const from = bills('voice').length;
    assert.equal((await p.at('voice', { name: '何姐' })).status, 200);
    at = await p.done('voice');
    assert.equal(bills('voice').length, from + 1);
    const now = at.sound.speakers.find((one) => one.name === '何姐').voices[0];
    assert.notEqual(now.id, had.id);
    assert.equal(now.agreed, false);
    assert.equal(at.agreedAll, false);
    const hers = () =>
      Object.entries(p.read('story/story.json').studio.clips.s1.voices['zh-CN']).filter(([line]) => line.startsWith('何姐'));
    const before = JSON.stringify(hers());
    assert.equal(at.sound.lines.filter((one) => one.who === '何姐' && one.state === 'old').length, hers().length);
    assert.equal(at.offers.old, null, 'nothing is offered before one has agreed');
    assert.ok(before.includes('line-'));
    await p.at('faces', { names: ['何姐'] });
    at = await p.now();
    const n = at.offers.old.voices;
    assert.equal(n, hers().length - 1);
    await p.press('old');
    at = await p.done('old');
    assert.equal(bills('voice').length, from + 1 + n);
    assert.equal(at.offers.old, null);
    assert.ok(
      bills('voice')
        .slice(from)
        .every((one) => one.voice === now.id),
    );
    await p.at('voice', { name: '何姐', id: had.id });
    await p.at('faces', { names: ['何姐'] });
    at = await p.now();
    assert.equal(at.sound.lines.filter((one) => one.who === '何姐' && one.scene === 's1').length, 0, 'the voice from before costs nothing');
    assert.equal(bills('voice').length, from + 1 + n);
    assert.equal(JSON.stringify(hers()), before);
  },
);
test(
  "music and sounds: one's own file takes the place, what one has moved, chosen or taken away stays so, also after the plan has changed",
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const mine = join(p.folder, 'assets/audio/mine.wav');
    assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=3', mine]).status, 0);
    let at = await p.now();
    assert.equal((await p.at('piece', { id: 'knock', path: 'assets/audio/mine.wav' }, h.studio.agentKey)).status, 403);
    await p.at('piece', { id: 'knock', path: 'assets/audio/mine.wav' });
    at = await p.now();
    const knock = at.sound.pieces.find((one) => one.id === 'knock');
    assert.deepEqual([knock.state, knock.path], ['made', 'assets/audio/mine.wav']);
    let story = p.read('story/story.json');
    assert.deepEqual(story.studio.clips.s1.sounds, [{ item: 'assets/audio/mine.wav', at: 0.5 }]);
    story.studio.clips.s1.sounds = null;
    delete story.studio.clips.s1.sounds;
    story.nodes.s2.music = 'silence';
    p.put('story/story.json', story);
    await p.press('all');
    await p.done('all');
    story = p.read('story/story.json');
    assert.equal(story.studio.clips.s1.sounds, undefined, 'taken away is away');
    assert.equal(story.nodes.s2.music, 'silence', 'chosen is chosen');
    const plan = p.read('story/sound.json');
    plan.scenes.s3.music = 'hall';
    plan.music.letter.prompt += ', with a cello';
    p.put('story/sound.json', plan);
    at = await p.now();
    assert.deepEqual([at.offers.old.music, at.offers.old.count], [1, 0]);
    await p.press('old');
    await p.done('old');
    const now = p.read('story/story.json');
    assert.equal(now.nodes.s3.music, 'hall');
    assert.equal(now.nodes.s2.music, 'silence');
    assert.notEqual(now.studio.music.letter.item, story.studio.music.letter.item);
    assert.ok(mergeStory(JSON.stringify(now), JSON.stringify(now), JSON.stringify(now)));
  },
);
