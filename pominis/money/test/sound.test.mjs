/**
 * Voices, music and sounds of a story: everybody in the voice one has agreed to, every line once, a lost one never paid twice, and all of it
 * measured when it comes in.   pominis/dev/test.sh sound
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { harness, pause, until } from './harness.mjs';
import { highOf } from '../../dev/stand-in/sounds.mjs';

let h;
const bills = (kind) => h.service.bills.filter((one) => !kind || one.kind === kind);
before(async () => {
  h = await harness({ sound: 'elevenlabs' });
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
    history: true,
    loudest: 0,
    voices: { next: [], time: null, limit: 0, rates: {} },
  });
});
const titleOf = (p, path) =>
  spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format_tags=title', '-of', 'csv=p=0', join(p.folder, path)])
    .stdout.toString()
    .trim()
    .replace(/^"|"$/g, '');
const voicesIn = (story) =>
  Object.entries(story.studio.clips).flatMap(([scene, clip]) =>
    Object.entries(clip.voices?.['zh-CN'] ?? {}).map(([words, path]) => ({ scene, words, path })),
  );
const spokenIn = (story) =>
  Object.entries(story.nodes).flatMap(([scene, node]) =>
    node.kind === 'scene'
      ? node.text
          .split('\n')
          .filter((line) => !/^（.*）$/.test(line) && /[\p{L}\p{N}]/u.test(line.replace(/^[^：]*：/, '')))
          .map((line) => ({ scene, line }))
      : [],
  );

test(
  'a whole story is heard: a line of everybody with the faces, the first scene complete, then all of it; every line in its own voice, once',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    let at = await p.now();
    assert.deepEqual(
      [at.offers.looks.count, at.offers.looks.voices, at.offers.looks.amount, at.offers.looks.unknown],
      [9, 7, 0.27, ['ElevenLabs']],
      'six people and who tells; what is not known is said and is not nothing',
    );
    await p.press('looks');
    at = await p.done('looks');
    assert.equal(bills('voice').length, 7);
    const { speakers } = at.sound;
    assert.deepEqual(speakers.map((one) => one.name).sort(), ['', '何姐', '司仪', '周叙', '周母', '林夏', '林舟']);
    assert.ok(speakers.every((one) => one.voices[0].path && !one.voices[0].agreed));
    const voice = (name) => speakers.find((one) => one.name === name).voices[0];
    assert.deepEqual(
      ['林夏', '周叙', '何姐', '司仪'].map((name) => voice(name).gender),
      ['f', 'm', 'f', 'm'],
    );
    assert.equal(new Set(speakers.map((one) => one.voices[0].id)).size, 7, 'nobody shares a voice');
    assert.equal((await p.press('sample')).code, 'looks_open');
    assert.ok(at.offers.sample.voices > 0, 'the press agrees to the voices as well, so its price has their lines');
    await p.press('sample', { agree: true });
    at = await p.done('sample');
    const first = spokenIn(p.read('story/story.json')).filter((one) => one.scene === 's1');
    let story = p.read('story/story.json');
    assert.equal(voicesIn(story).filter((one) => one.scene === 's1').length, first.length);
    assert.deepEqual(
      [bills('music').length, bills('sound').length, story.nodes.s1.music, story.studio.clips.s1.sounds.length],
      [1, 1, 'letter', 1],
    );
    await p.plan();
    at = await p.now();
    const { all } = at.offers;
    assert.ok(all.voices > 15, String(all.voices));
    assert.equal(all.unknown[0], 'ElevenLabs');
    assert.ok(all.amount > 1);
    await p.press('all');
    at = await p.done('all');
    story = p.read('story/story.json');
    const lines = spokenIn(story);
    assert.equal(voicesIn(story).length, lines.length);
    assert.equal(bills('voice').length, new Set(voicesIn(story).map((one) => one.path)).size, 'every line once');
    assert.equal(at.offers.all, null);
    assert.deepEqual(at.sound.lines, []);
    assert.equal(at.run.kinds.voices.made, all.voices);
    for (const { words, path } of voicesIn(story)) {
      const who = /^([^：]{1,8})：/.exec(words)?.[1] ?? '';
      const [id, said] = titleOf(p, path).split('|');
      assert.equal(id, at.sound.speakers.find((one) => one.name === who).voices[0].id, words);
      assert.ok(words.endsWith(said.replace(/^\[.*?\] /, '')), `${words} | ${said}`);
    }
    assert.deepEqual([bills('music').length, bills('sound').length, Object.keys(story.studio.music).length], [2, 2, 2]);
    assert.equal(story.nodes.s6.music, 'silence');
    assert.equal(story.studio.clips.s4.sounds.length, 2);
    const { steps } = await h.call(`plugins/story/projects/${p.id}/story/progress`);
    assert.ok(steps.every((one) => one.state === 'done'));
    // measured once, when it came in: as loud as each other, and how high each speaks is known
    const notes = p.read('.openfilm/sounds.json');
    const said = voicesIn(story).map((one) => notes[one.path]);
    assert.ok(
      said.every((one) => Math.abs(one.lufs + 14) < 1.6 || one.lufs < -14),
      JSON.stringify(said.map((one) => one.lufs)),
    );
    assert.ok(said.every((one) => one.head <= 0.36 && one.tail <= 0.36 && !one.odd));
    assert.ok(notes[story.studio.music.letter.item].lufs < -18);
    for (const one of at.sound.speakers)
      if (one.pitch)
        assert.ok(
          Math.abs(12 * Math.log2(one.pitch / highOf(one.voices[0].id))) < 1.2,
          `${one.name}: ${one.pitch} for ${highOf(one.voices[0].id)}`,
        );
  },
);
test('the same press again orders nothing; two equal lines are one sound; what stands in brackets has none', async () => {
  const p = await h.project({ texts: { s1: '（化妆间。）\n林夏：谁？\n何姐：我。\n（门开了。）\n林夏：谁？\n何姐（低声）：别出去。' } });
  h.service.control({ voices: { time: [200, 400] } });
  const yes = () => p.press('hear');
  await Promise.all([yes(), yes(), yes()]);
  await p.done('hear');
  await yes();
  await pause(300);
  assert.equal(bills('voice').length, 7);
  assert.equal(bills('image').length, 0);
  await p.press('looks');
  await p.done('looks');
  await p.press('sample', { agree: true });
  await p.done('sample');
  const story = p.read('story/story.json');
  const mine = story.studio.clips.s1.voices['zh-CN'];
  assert.deepEqual(Object.keys(mine).sort(), ['何姐（低声）：别出去。', '何姐：我。', '林夏：谁？'].sort());
  assert.equal(bills('voice').filter((one) => one.prompt === '谁？').length, 1);
  assert.ok(
    bills('voice').some((one) => one.prompt === '[低声] 别出去。'),
    'how it is said goes along',
  );
});
test('a changed line waits for its own voice and nothing else does; its signs alone change nothing', async () => {
  const p = await h.project();
  await p.begun();
  const story = p.read('story/story.json');
  const from = bills('voice').length;
  const text = story.nodes.s1.text;
  story.nodes.s1.text = text.replace('何姐：看完再出去。', '何姐：看完，再出去。');
  assert.notEqual(story.nodes.s1.text, text);
  p.put('story/story.json', story);
  let at = await p.now();
  assert.deepEqual(
    at.sound.lines.filter((one) => one.scene === 's1'),
    [],
  );
  story.nodes.s1.text = text.replace('何姐：看完再出去。', '何姐：现在就看。');
  p.put('story/story.json', story);
  at = await p.now();
  assert.deepEqual(
    at.sound.lines.filter((one) => one.scene === 's1').map((one) => [one.whole, one.state]),
    [['何姐：现在就看。', 'missing']],
  );
  const [line] = at.sound.lines.filter((one) => one.scene === 's1');
  await p.press('all', { keys: [line.key] });
  await p.done('all');
  assert.equal(bills('voice').length, from + 1);
  assert.equal((await p.now()).sound.lines.filter((one) => one.scene === 's1').length, 0);
  story.nodes.s1.text = text;
  p.put('story/story.json', { ...p.read('story/story.json'), nodes: story.nodes });
  at = await p.now();
  assert.equal(at.sound.lines.filter((one) => one.scene === 's1').length, 0, 'the old words have their old voice back, for nothing');
  assert.equal(bills('voice').length, from + 1);
});

test(
  'a finished story stays finished: a changed line of its first scene is ordered with the rest, and the first scene is offered no more',
  {
    timeout: 100000,
  },
  async () => {
    const p = await h.project();
    await p.begun();
    const now = async () => (await h.call(`plugins/story/projects/${p.id}/story/progress`)).now;
    await p.press('all');
    await p.done('all');
    const change = async (from, to) => {
      const story = p.read('story/story.json');
      assert.ok(story.nodes.s1.text.includes(from));
      story.nodes.s1.text = story.nodes.s1.text.replace(from, to);
      p.put('story/story.json', story);
      return p.now();
    };
    const { offers } = await change('何姐：看完再出去。', '何姐：现在就看。');
    assert.equal(await now(), 'all');
    assert.equal(offers.sample ?? null, null);
    assert.equal(offers.all.voices, 1);
    await p.press('all');
    await p.done('all');
    assert.equal((await p.now()).offers.all ?? null, null);
  },
);
