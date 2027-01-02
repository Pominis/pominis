/** What a story sounds like, read from its files, and what is measured of a sound.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { linesOf } from '../core.mjs';
import { lineOut, placing, readSound, readVoice, soundOf, speechSeconds, spoken } from '../voices.mjs';
import { level, measure } from '../../../pominis/money/level.mjs';
import { ranked } from '../../../pominis/money/sound.mjs';
import { direction, withSound } from '../../../pominis/money/openrouter-sound.mjs';
import { highOf, mp3, speech } from '../../../pominis/dev/stand-in/sounds.mjs';

const said = (text) => spoken(linesOf(text)[0]);
test('what is spoken of a line: never the name, never what stands in brackets, which says how', () => {
  assert.deepEqual(said('何姐（低声）：别出去。'), { name: '何姐', words: '别出去。', how: '低声' });
  assert.deepEqual(said('Rosa: (quietly) Forty.'), { name: 'Rosa', words: 'Forty.', how: 'quietly' });
  assert.deepEqual(said('那场雨下了一整夜。'), { name: '', words: '那场雨下了一整夜。', how: '' });
  assert.deepEqual(direction('[低声] 别出去。'), { how: '低声', words: '别出去。' });
  assert.ok(speechSeconds('三年前那个雨夜，我丈夫在路边等车。') > 3 && speechSeconds('That is what you said on the telephone.') < 4);
  const voice = { via: 'elevenlabs', id: 'a' };
  const out = (more) => lineOut({ language: 'zh-CN', voice, words: '谁？', how: '', ...more });
  assert.equal(out(), out());
  for (const more of [
    { words: '谁。' },
    { how: '低声' },
    { voice: { ...voice, id: 'b' } },
    { language: 'en' },
    { voice: { ...voice, manner: 'Speaker: an old man.' } }, // asked for otherwise, so it is another recording
  ])
    assert.notEqual(out(), out(more));
  assert.equal(
    out({ voice: { via: 'cartesia', id: 'a' } }),
    out({ voice: { via: 'cartesia', id: 'a' }, how: '低声' }),
    'a service that takes no direction is told none',
  );
});
test('the plan of music and sounds: few pieces, every scene names one or silence, a sound has its line', () => {
  const lines = { s1: [{ seconds: 2 }, { seconds: 3 }], s2: [{ seconds: 2 }] };
  const how = { scenes: ['s1', 's2'], lines };
  const good = {
    music: { lid: { name: '琴', prompt: 'Solo piano, few low notes' } },
    sounds: { door: { name: '门', prompt: 'A door shuts, close', seconds: 40 } },
    scenes: { s1: { music: 'lid', sounds: [{ line: 2, at: 1.5, play: 'door' }] }, s2: { music: 'silence' } },
  };
  const fine = readSound(good, how);
  assert.deepEqual(fine.wrong, []);
  assert.deepEqual(
    [fine.sounds.door.seconds, fine.music.lid.seconds, fine.scenes.s1.sounds],
    [20, 60, [{ play: 'door', line: 2, share: 0.5 }]],
  );
  const wrong = (change) => {
    const one = structuredClone(good);
    change(one);
    return readSound(one, how).wrong.join(' ');
  };
  assert.match(
    wrong((one) => {
      delete one.scenes.s2;
    }),
    /scenes\.s2: `music` is one of "lid", "silence"/,
  );
  assert.match(
    wrong((one) => {
      one.scenes.s1.sounds[0].line = 3;
    }),
    /`line` is 1 to 2/,
  );
  assert.match(
    wrong((one) => {
      one.scenes.s1.sounds[0].at = 9;
    }),
    /at most 3/,
  );
  assert.match(
    wrong((one) => {
      one.scenes.s1.music = 'silence';
    }),
    /No scene plays music\.lid/,
  );
  assert.match(
    wrong((one) => {
      for (let n = 0; n < 5; n += 1) one.music[`m${n}`] = one.music.lid;
    }),
    /at most 5/,
  );
  assert.match(
    wrong((one) => {
      one.scenes.s1.sounds = Array(6).fill(one.scenes.s1.sounds[0]);
    }),
    /at most 5 sounds/,
  );
  assert.match(readSound([], how).wrong[0], /one JSON object/);
});
test("a voice is proposed for who somebody is, in the story's language, and unlike those who are there", () => {
  const voices = [
    { id: 'a', name: 'A', gender: 'f', age: 'young', languages: ['zh-cn'], about: 'soft, warm', uses: 10 },
    { id: 'b', name: 'B', gender: 'm', age: 'middle', languages: ['zh-cn'], about: 'deep, slow narrator', uses: 10 },
    { id: 'c', name: 'C', gender: 'f', age: 'old', languages: ['en'], about: 'low, dry', uses: 1e6 },
    { id: 'd', name: 'D', gender: 'f', age: 'middle', languages: [], about: 'mature', uses: 0 },
  ];
  assert.equal(ranked(voices, { sex: 'f', age: 'young', how: 'soft' }, 'zh-CN')[0].id, 'a');
  assert.equal(
    ranked(voices, { sex: 'f', age: 'old', how: 'low, dry' }, 'zh-CN', ['a'])[0].id,
    'd',
    'one that speaks every language before one that speaks another',
  );
  assert.equal(ranked(voices, { sex: 'f', age: 'old', how: 'low, dry' }, 'en')[0].id, 'c');
  assert.equal(ranked(voices, { sex: 'm', age: 'young' }, 'zh-CN')[0].id, 'b');
  assert.equal(readVoice({ sex: 'female', age: 'ancient' }).age, 'middle');
  assert.equal(readVoice({ age: 'old' }), null);
});
test('a story in two languages: each line waits for a voice of its own language', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sound-'));
  const story = {
    languages: { default: 'zh-CN' },
    nodes: {
      s1: { kind: 'scene', title: 'x', text: { 'zh-CN': '（门开了。）\n林夏：谁？', en: '(The door opens.)\nLin Xia: Who is it?' } },
    },
    studio: { clips: {} },
  };
  const at = await soundOf(root, story, ['s1'], {
    looks: [{ name: '林夏', kind: 'person', voice: { sex: 'f', age: 'young', how: '' } }],
    voices: { 'zh-CN': { 林夏: { via: 'x', id: '1', agreed: true } } },
  });
  assert.deepEqual(
    at.lines.map((line) => [line.language, line.who, line.state]),
    [
      ['zh-CN', '林夏', 'missing'],
      ['en', '林夏', 'open'],
    ],
    'called otherwise there, she is the same person: her line says so',
  );
  assert.equal(
    (await soundOf(root, story, ['s1'], { looks: [], voices: { en: { 'Lin Xia': { via: 'x', id: '2', agreed: true } } } })).lines[1].state,
    'missing',
    'a voice kept under that name from before is still hers',
  );
  await mkdir(join(root, 'assets/audio/vo'), { recursive: true });
  await writeFile(join(root, `assets/audio/vo/${at.lines[0].out}.m4a`), 'x');
  const now = await soundOf(root, story, ['s1'], {
    looks: [{ name: '林夏', kind: 'person' }],
    voices: { 'zh-CN': { 林夏: { via: 'x', id: '1', agreed: true } } },
  });
  assert.deepEqual(placing(root, story, now).operations, [
    { op: 'setVoice', node: 's1', language: 'zh-CN', words: '林夏：谁？', item: `assets/audio/vo/${at.lines[0].out}.m4a` },
  ]);
});
test('a sound is measured once: how loud, how high, how much silence; two voices of different loudness end alike', async () => {
  const root = await mkdtemp(join(tmpdir(), 'level-'));
  await mkdir(join(root, 'assets'), { recursive: true });
  const found = [];
  for (const voice of ['Kore', 'Charon']) {
    const file = `assets/${voice}.mp3`;
    await writeFile(join(root, file), await mp3(speech('三年前那个雨夜，我丈夫在路边等车。', voice, voice === 'Kore' ? 'late' : '')));
    const made = await level(root, file, 'tts');
    assert.equal(made.path, `assets/${voice}.m4a`);
    assert.ok(Math.abs(12 * Math.log2(made.pitch / highOf(voice))) < 1, `${made.pitch} for ${highOf(voice)}`);
    found.push(await measure(join(root, made.path)));
  }
  assert.ok(Math.abs(found[0].lufs - found[1].lufs) < 0.8 && Math.abs(found[0].lufs + 14) < 1, JSON.stringify(found));
  assert.ok(found[0].head < 0.15, 'a second and a half before the words is cut');
});
test('a direction added to a line that has its voice: the old one goes on being heard and is out of date; its signs alone change nothing, nor does a direction for a service that takes none', async () => {
  const root = await mkdtemp(join(tmpdir(), 'how-'));
  await mkdir(join(root, 'assets/audio/vo'), { recursive: true });
  const words = '林夏：谁？';
  const of = (whole, via = 'elevenlabs') => {
    const voice = { via, id: '1', agreed: true };
    return {
      story: {
        languages: { default: 'zh-CN' },
        nodes: { s1: { kind: 'scene', title: 'x', text: `（门开了。）\n${whole}` } },
        studio: { clips: { s1: { voices: { 'zh-CN': { [words]: 'assets/audio/vo/first.m4a' } } } } },
      },
      more: { looks: [{ name: '林夏', kind: 'person' }], voices: { 'zh-CN': { 林夏: voice } } },
    };
  };
  await writeFile(join(root, 'assets/audio/vo/first.m4a'), 'x');
  const line = async (...args) => {
    const { story, more } = of(...args);
    return (await soundOf(root, story, ['s1'], more)).lines[0];
  };
  for (const whole of ['林夏（很轻）：谁？', '林夏：（很轻）谁？']) {
    const one = await line(whole);
    assert.deepEqual([one.now, one.state, one.how], ['assets/audio/vo/first.m4a', 'old', '很轻'], whole);
    assert.equal((await line(whole, 'cartesia')).state, 'made');
  }
  assert.equal((await line('林夏：谁……？')).state, 'made');
  const { out } = await line('林夏（很轻）：谁？');
  await writeFile(join(root, `assets/audio/vo/${out}.m4a`), 'x');
  const { story, more } = of('林夏（很轻）：谁？');
  const sound = await soundOf(root, story, ['s1'], more);
  assert.equal(sound.lines[0].state, 'ready');
  assert.deepEqual(
    placing(root, story, sound).operations.map((one) => [one.words, one.item]),
    [['林夏（很轻）：谁？', `assets/audio/vo/${out}.m4a`]],
  );
});

test('a model we do not have is refused before anything is sent: no other one in its place, and no bill', async () => {
  const sound = { id: 'openrouter', run: async () => assert.fail('sent on'), models: {}, verbs: [] };
  withSound(sound);
  const ctx = { model: 'somebody/new-voice', fetch: () => assert.fail('sent') };
  for (const [verb, args] of [
    ['tts', { text: 'Hello', voice: 'Kore' }],
    ['music', { prompt: 'calm' }],
    ['sfx', { prompt: 'a door' }],
    ['asr', { src: 'a.mp4' }],
  ])
    await assert.rejects(async () => sound.run(verb, args, ctx), /no model somebody\/new-voice here\. Nothing was sent/);
});
