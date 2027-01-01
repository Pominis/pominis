/** Sounds, places and music from the free library, before any service is asked.   pominis/dev/test.sh library */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { harness, until } from './harness.mjs';
import { serveLibrary } from '../../dev/stand-in/library.mjs';

let h;
let library;
const bills = (kind) => h.service.bills.filter((one) => !kind || one.kind === kind);
before(async () => {
  library = await serveLibrary();
  h = await harness({ sound: 'elevenlabs', library: library.url });
});
after(async () => {
  await h.close();
  await library.close();
});
beforeEach(() => {
  library.state.down = false;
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
const settled = async (p, one = h) => {
  await p.at('sounds', {}, one.studio.agentKey);
  return p.now();
};
const piece = (at, id) => at.sound.pieces.find((one) => one.id === id);
const notes = (p) => p.read('.openfilm/sounds.json');

test(
  'what the plan names lies in the story by itself, for nothing; nothing of it is for sale but what the library has not',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    let at = await p.now();
    if (at.sound.pieces.some((one) => one.state === 'looking')) {
      assert.equal(at.offers.looks.music, 0);
      assert.equal(at.sound.lacks.sounds, 0);
    }
    assert.equal((await p.at('estimate?pictures=60&voices=90')).music.sum, 0, 'the outline asks nothing for it either');
    at = await settled(p);
    assert.equal(bills().length, 0);
    const story = p.read('story/story.json');
    assert.deepEqual(
      at.sound.pieces.map((one) => [one.kind, one.id, one.state, one.offered ?? null]),
      [
        ['music', 'letter', 'made', 2],
        ['music', 'hall', 'made', 2],
        ['sfx', 'knock', 'made', 3],
        ['sfx', 'cart', 'missing', 0],
        ['bed', 'room', 'made', 2],
        ['bed', 'below', 'made', 1],
      ],
    );
    assert.deepEqual(piece(at, 'knock').from, { name: '敲门', by: 'openfilm', license: 'CC0-1.0' });
    assert.equal(piece(at, 'room').from.name, '安静的房间', 'the room in which somebody walks comes last');
    assert.equal(story.nodes.s1.music, 'letter');
    assert.equal(story.nodes.s6.music, 'silence');
    assert.deepEqual(
      story.studio.clips.s1.sounds.map(({ item, ...one }) => [/\/(\w+)-/.exec(item)[1], one]),
      [
        ['bed', { loop: true }],
        ['sfx', { at: 0.5 }],
      ],
    );
    assert.ok(story.studio.clips.s1.sounds.every(({ item }) => existsSync(join(p.folder, item)) && story.studio.quiet.includes(item)));
    const said = notes(p);
    const [bed, knock] = story.studio.clips.s1.sounds.map(({ item }) => said[item]);
    assert.ok(Math.abs(bed.lufs + 42) < 1.2 && bed.seconds > 9 && Math.abs((bed.seconds * 48000) % 1024) < 60, JSON.stringify(bed));
    assert.ok(statSync(join(p.folder, story.studio.clips.s1.sounds[0].item)).size > 50_000);
    assert.ok(knock.lufs < -20);
    assert.ok(Math.abs(said[story.studio.music.letter.item].lufs + 20) < 1);
    assert.equal(at.offers.looks.music, 0);
    const { all, sample } = { all: null, sample: null, ...at.offers };
    assert.deepEqual([(all ?? sample)?.music ?? 0], [0]); // only the cart, which nobody there has
    const made = await p.at('sounds', {}, h.studio.agentKey);
    assert.equal(made.pieces.find((one) => one.id === 'cart').offered.length, 0);
    assert.ok(
      made.pieces.every((one) => (one.offered ?? []).every((other) => !/somebody|again|sting|Broken/i.test(JSON.stringify(other)))),
      'nothing that others have sent in, nothing too short, nothing that is no sound',
    );
  },
);
test(
  'another is a press; it is heard in the story at once; the names stand in CREDITS.md as long as they are used',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    let at = await settled(p);
    const was = p.read('story/story.json').studio.clips.s1.sounds[1].item;
    const credits = () => readFileSync(join(p.folder, 'CREDITS.md'), 'utf8');
    assert.match(credits(), /^# Credits\n\n- /);
    assert.match(
      credits(),
      /敲门 \/ Door knock \(sound\/door-knock\): Free library — CC0-1\.0, https:\/\/openfilm\.dev\/packs\/openfilm\/sounds-foley/,
    );
    at = await p.at('sounds', { id: 'knock', take: 'next' });
    assert.deepEqual([piece(at, 'knock').at, piece(at, 'knock').state], [1, 'made']);
    const story = p.read('story/story.json');
    assert.notEqual(story.studio.clips.s1.sounds[1].item, was);
    assert.equal(
      story.studio.clips.s4.sounds.filter((one) => one.item === story.studio.clips.s1.sounds[1].item).length,
      1,
      'in every scene that has it',
    );
    assert.ok(!credits().includes('(sound/door-knock)'));
    assert.equal(bills().length, 0);
    const heavy = (await p.at('sounds', {}, h.studio.agentKey)).pieces
      .find((one) => one.id === 'knock')
      .offered.findIndex((one) => one.cid === 'sound/heavy-door-knock');
    await p.at('sounds', { id: 'knock', take: String(heavy + 1) }, h.studio.agentKey);
    const now = notes(p)[p.read('story/story.json').studio.clips.s1.sounds[1].item];
    assert.ok(now.seconds < 1.9, `the silence before it is gone: ${now.seconds}`);
    at = await p.at('sounds', { id: 'knock', take: 'none' });
    assert.equal(piece(at, 'knock').state, 'old', 'the one from the library goes on until a service has made another');
    assert.ok(at.offers.old.sounds === 1 && at.offers.old.unknown.includes('ElevenLabs'));
    assert.equal(bills().length, 0);
  },
);
test(
  'words that are changed are looked for again, what the plan drops goes, what somebody has moved stays',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    await settled(p);
    const plan = p.read('story/sound.json');
    plan.sounds.knock.find = 'phone buzz';
    p.put('story/sound.json', plan);
    let at = await settled(p);
    assert.equal(piece(at, 'knock').from.name, '手机震动');
    const story = p.read('story/story.json');
    const [bed, knock] = story.studio.clips.s4.sounds;
    story.studio.clips.s4.sounds = [bed, { ...knock, from: 3 }];
    p.put('story/story.json', story);
    delete plan.scenes.s1.sounds;
    plan.scenes.s4.sounds = [{ line: 2, play: 'cart' }];
    plan.scenes.s2.sounds = [{ line: 2, play: 'knock' }];
    plan.scenes.s2.bed = 'below';
    p.put('story/sound.json', plan);
    await until(async () => {
      await p.now();
      return !p.read('story/story.json').studio.clips.s1.sounds?.some((one) => !one.loop);
    });
    const after_ = p.read('story/story.json').studio.clips;
    assert.equal(after_.s4.sounds.filter((one) => one.from === 3).length, 1, 'moved by hand: theirs');
    assert.equal(after_.s2.sounds.length, 2);
    assert.equal(after_.s2.sounds.filter((one) => one.loop).length, 1);
    assert.match(after_.s2.sounds.find((one) => one.loop).item, /bed-below-/);
  },
);
test('what somebody has picked by its name is that very thing, and nothing else is offered', { timeout: 60000 }, async () => {
  const p = await h.project();
  await settled(p);
  const plan = p.read('story/sound.json');
  plan.sounds.knock.find = 'sound/heavy-door-knock';
  p.put('story/sound.json', plan);
  await settled(p);
  const { offered } = (await p.at('sounds', {}, h.studio.agentKey)).pieces.find((one) => one.id === 'knock');
  assert.deepEqual(
    offered.map(({ cid }) => cid),
    ['sound/heavy-door-knock'],
  );
  assert.equal(bills().length, 0);
});
test('a library nobody can reach stops nothing: a service may make them, and it is asked again later', { timeout: 60000 }, async () => {
  const other = await harness({ sound: 'elevenlabs', library: 'http://127.0.0.1:1/v1' });
  try {
    const p = await other.project();
    const at = await settled(p, other);
    assert.deepEqual([piece(at, 'letter').state, piece(at, 'room').state], ['missing', 'missing']);
    await p.begun();
    assert.equal(other.service.bills.filter((one) => one.kind === 'music').length, 1);
    const made = await p.at('sounds', {}, other.studio.agentKey);
    assert.equal(made.away, true);
  } finally {
    await other.close();
  }
});
