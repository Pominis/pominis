/** What the first whole story with real services has found about its making, each as it happened there.   pominis/dev/sandbox.sh run node --test pominis/money/test/whole.test.mjs */
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { harness, until } from './harness.mjs';
import { spentOf } from '../prices.mjs';
import { soundState } from '../sound.mjs';
import { known } from '../../../plugins/story/eyes/known.mjs';

let h;
const bills = () => h.service.bills;
before(async () => {
  h = await harness();
});
after(async () => {
  await h.close();
});
beforeEach(() => {
  bills().length = 0;
  h.service.control({ next: [], price: 0.03, rates: {}, time: null, limit: 0, never: '', no: '400', jpeg: false });
});

test(
  'where a face is comes from the picture: the views of a drawn scene follow it by themselves, and cost nothing',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const from = bills().length;
    const plan = p.read('story/pictures/s1.json');
    const view = plan.views.findIndex((one) => one.close);
    assert.ok(view > 0);
    const n = view;
    plan.views[n].close = 'top';
    p.put('story/pictures/s1.json', plan);
    await p.at('arrange', {}, h.studio.agentKey);
    const area = () => p.read('story/story.json').studio.clips.s1.pictures[n].area;
    const guess = area();
    const { item } = p.read('story/story.json').studio.clips.s1.pictures[n];
    const face = join(import.meta.dirname, '../../../plugins/story/test/pictures/face.jpg');
    copyFileSync(face, join(p.folder, item));
    rmSync(join(p.folder, '.openfilm/seen.json'));
    await p.now();
    const { size } = statSync(face);
    await until(() => known(p.folder)[item]?.size === size && JSON.stringify(area()) !== JSON.stringify(guess), 15000);
    const [x, y, s] = area();
    assert.ok(
      (0.55 - y) / s < 0.68 && Math.abs((0.51 - x) / s - 0.5) < 0.05,
      `the chin stands above the words, the face in the middle: ${[x, y, s]}`,
    );
    assert.equal(bills().length, from);
    assert.equal((await p.now()).offers.old, null);
  },
);

test(
  'one refused picture stops nothing: a 403 of the moderation is tried once in softer words, and then it is the only one that is missing',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.press('looks');
    await p.done('looks');
    h.service.control({ next: ['403'] });
    await p.press('sample', { agree: true });
    let at = await p.done('sample');
    assert.deepEqual([at.run.state, at.run.failed], ['done', 0], 'refused once');
    assert.equal(bills().filter((one) => /含蓄、克制/.test(one.prompt)).length, 1);
    await p.plan();
    const words = p.read('story/pictures/s2.json').pictures[0].prompt.replace(/@/g, '').slice(0, 14);
    h.service.control({ never: words, no: '403' });
    await p.press('all');
    at = await p.done('all');
    assert.equal(at.run.state, 'done', at.run.said);
    assert.equal(at.run.failed, 1, JSON.stringify(at.failed));
    assert.equal(at.run.made, at.run.of - 1);
    assert.match(at.failed[0].said, /调整描述后仍未通过.*未产生费用/);
    assert.doesNotMatch(at.failed[0].said, /key/);
    assert.equal(at.paid.unknown, 0);
  },
);
test(
  'a key that is really wrong stops at once, however the service says it; one without the right to a model after three',
  { timeout: 120000 },
  async () => {
    for (const how of ['401', '403-key']) {
      const p = await h.project();
      h.service.control({ rates: { [how]: 1 } });
      const from = h.service.asked();
      await p.press('looks');
      const at = await p.done('looks');
      assert.deepEqual([at.run.state, at.run.why, at.run.made], ['stopped', 'key', 0], how);
      assert.match(at.run.said, /未接受此密钥/);
      assert.ok(h.service.asked() - from <= 8, 'only what was on its way, eight at most');
      h.service.control({ rates: {} });
    }
    const p = await h.project();
    h.service.control({ rates: { '403-no': 1 } });
    await p.press('looks');
    let at = await p.done('looks');
    assert.deepEqual([at.run.state, at.run.why, at.run.made], ['stopped', 'shut', 0]);
    assert.match(at.run.said, /拒绝了所有图片/);
    assert.equal(at.paid.sum, 0);
    assert.equal(at.run.left + at.run.failed, at.run.of);
    h.service.control({ rates: {} });
    await p.at('go', { run: at.run.id });
    at = await p.done();
    if (at.offers.looks) {
      await p.press('looks');
      at = await p.done('looks');
    }
    assert.equal(at.looks.filter((one) => !one.picture).length, 0, 'on it goes');
  },
);
test('one picture drawn again tells a refusal from a wrong key, too', { timeout: 60000 }, async () => {
  const p = await h.project();
  await p.begun();
  const say = async (how) => {
    h.service.control({ next: [how] });
    return (await p.at('redraw', { scene: 's1', picture: 1, how: '暗一点' }, h.studio.agentKey)).said;
  };
  assert.match(await say('403'), /未接受此要求|did not accept this request/);
  assert.match(await say('403-key'), /未接受此密钥|does not accept the key/);
});
test(
  '"一共花了" is all of it: one picture drawn again, a voice that was only tried, music that says it was free, and what each line was billed',
  { timeout: 120000 },
  async () => {
    const s = await harness({ sound: 'openrouter' });
    try {
      s.service.control({ price: 0.03, voices: { next: [], rates: {}, zero: true } });
      const p = await s.project();
      await p.begun();
      await p.at('redraw', { scene: 's1', picture: 1, how: '暗一点' }, s.studio.agentKey);
      await p.at('redraw', { scene: 's1', picture: 2, how: '暗一点' }, s.studio.agentKey);
      const { speakers } = (await p.now()).sound;
      const who = speakers[0].name;
      const { voices } = await p.at(`voices?name=${encodeURIComponent(who)}`);
      await p.at('voice', { name: who, id: voices.find((one) => !one.now && !one.taken).id }, s.studio.agentKey);
      const { bills: all } = s.service;
      const count = (kind) => all.filter((one) => one.kind === kind);
      assert.ok(count('music').length > 0 && count('voice').length > 8);
      const listed = count('music').length * 0.04;
      const wanted = [...count('image'), ...count('voice'), ...count('sound')].reduce((sum, one) => sum + one.cost, 0) + listed;
      let at = await p.now();
      assert.ok(Math.abs(at.paid.sum - wanted) < 0.01, `${at.paid.sum}, billed ${wanted}`);
      assert.equal(at.paid.about, true, 'music by the price of its list, because 0 is no price');
      assert.equal(at.paid.unknown, 0);
      at = await until(async () => {
        const one = await p.now();
        return Math.abs(one.paid.sum - wanted) < 0.0002 ? one : null;
      }, 30000); // each voice as it was billed, asked for by its number
      assert.deepEqual((await p.at('sum', {}, s.studio.agentKey)).paid, at.paid, 'the assistant hears the same');
      const { spent } = await s.call(`pominis/making/${p.id}`);
      assert.equal(spent.money.USD, at.paid.sum);
    } finally {
      await s.close();
    }
  },
);
test('where nobody has published a price it is said, with whose it is, and is not counted as nothing', () => {
  const orders = [
    { id: 'b', kind: 'batch', each: 0.05, currency: 'USD' },
    { kind: 'image', batch: 'b', state: 'made', real: 0.048 },
    { kind: 'image', batch: 'b', state: 'made' },
    { kind: 'tts', state: 'made', maker: 'ElevenLabs', each: null },
    { kind: 'tts', state: 'made', maker: 'ElevenLabs', real: 0 },
    { kind: 'music', state: 'made', maker: 'OpenRouter', real: 0, each: 0.1 },
    { kind: 'image', state: 'failed', why: 'refused', each: 0.05 },
    { kind: 'image', batch: 'b', state: 'unsure', why: 'unsure' },
    { kind: 'other', verb: 'image', state: 'made', real: 0.02 },
    { kind: 'tts', state: 'made', maker: 'Local', each: 0 },
  ];
  assert.deepEqual(spentOf(orders), { sum: 0.218, maybe: 0.05, unknown: 2, by: ['ElevenLabs'], about: true, currency: 'USD' });
});
test(
  'a picture without a person of the story is not told that nobody is in it: its words may ask for two hundred guests',
  { timeout: 60000 },
  async () => {
    const p = await h.project();
    const plan = p.read('story/pictures/s1.json');
    const place = p.read('story/looks.json').looks.find((one) => one.kind === 'place').name;
    plan.pictures[0] = { id: plan.pictures[0].id, prompt: `全景，@${place}，坐满了宾客，都看着镜头` };
    p.put('story/pictures/s1.json', plan);
    await p.begun();
    const { prompt } = bills().find((one) => /坐满了宾客/.test(one.prompt));
    assert.doesNotMatch(prompt, /画面里没有人/);
    assert.match(prompt, /宾客、路人）照着画/);
    const other = bills().find((one) => /画面里认得出的人只有：/.test(one.prompt));
    assert.match(other.prompt, /没有写到，就没有别人/);
  },
);
test('two voices are compared by what the voices of now have said, and one line each is no proof', async () => {
  const root = await mkdtemp(join(tmpdir(), 'twins-'));
  await mkdir(join(root, '.openfilm'));
  const files = {};
  const line = (id, pitch) => {
    files[`assets/audio/vo/${Object.keys(files).length}.m4a`] = { kind: 'tts', pitch, voice: `v:${id}` };
  };
  const person = (name, id) => ({
    name,
    kind: 'person',
    lines: 4,
    voice: null,
    voices: { zh: { via: 'v', id, name: id } },
    samples: { zh: { out: 'x', words: 'x', scene: 's1', line: 1 } },
  });
  const lines = ['A', 'B'].map((who) => ({ who, scene: 's1', language: 'zh', state: 'made', now: null }));
  const twin = async (...said) => {
    for (const key of Object.keys(files)) delete files[key];
    for (const [id, pitch] of said) line(id, pitch);
    await writeFile(join(root, '.openfilm/sounds.json'), JSON.stringify(files));
    return (
      soundState(
        { root },
        { own: 'zh', there: true, plan: { wrong: [] }, pieces: [], lines, people: [person('A', '1'), person('B', '2')] },
        { last: () => null, said: () => null },
      ).speakers[0].twin?.name ?? null
    );
  };
  assert.equal(await twin(['1', 200], ['2', 210]), null, 'one line each, 0.8 semitones apart');
  assert.equal(await twin(['1', 200], ['1', 202], ['1', 198], ['2', 210], ['2', 209], ['2', 212]), 'B', 'three each say it');
  assert.equal(await twin(['1', 120], ['2', 210], ['9', 208], ['9', 210], ['9', 209]), null, 'the voice she had before counts no more');
  assert.equal(await twin(['1', 200], ['2', 201]), 'B', 'nearly the same');
});
test(
  'a picture of another scene drawn again for this one alone stays when the plan of this scene changes',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    await p.press('all');
    await p.done('all');
    const plan = p.read('story/pictures/s8.json');
    const n = plan.views.findIndex((one) => one.show === 's6.1');
    assert.ok(n >= 0);
    const item = (scene, at) => p.read('story/story.json').studio.clips[scene].pictures[at].item;
    const lent = item('s8', n);
    assert.equal((await p.at('redraw', { scene: 's8', picture: n + 1, how: '暗一点' }, h.studio.agentKey)).made, true);
    const mine = item('s8', n);
    assert.match(mine, /-redrawn-/);
    assert.ok(!JSON.stringify(p.read('story/story.json').studio.clips.s6).includes(mine));
    const from = bills().length;
    const other = plan.views.findIndex((one, at) => at && at !== n && !one.show.startsWith?.('s'));
    plan.views[other].close = plan.views[other].close === 'right' ? 'left' : 'right';
    p.put('story/pictures/s8.json', plan);
    assert.equal((await p.at('arrange', {}, h.studio.agentKey)).status, 200);
    await p.now();
    assert.equal(item('s8', n), mine, 'what was paid for is still seen');
    assert.ok(JSON.stringify(p.read('story/story.json').studio.clips.s6).includes(lent));
    assert.equal(bills().length, from);
  },
);
test('what one taps in a picture has its button there as soon as the picture is drawn, the sheet shows it framed, and who writes afterwards has a face; other numbers cost nothing', async () => {
  const p = await h.project();
  await p.begun();
  const place = (n = 0) => p.read('story/story.json').nodes.c3.options[n].place;
  assert.equal(place(), undefined);
  await p.press('all');
  await p.done('all');
  const { stop } = await until(async () => (place() ? { stop: true } : null));
  assert.ok(stop);
  assert.deepEqual(
    [place(0), place(1)],
    [
      [0.28, 0.32],
      [0.72, 0.32],
    ],
  );
  assert.equal(p.read('story/story.json').nodes.c3.options[0].x.on, '托盘');
  const from = bills().length;
  const plan = p.read('story/pictures/s7.json');
  plan.taps.a = [0.35, 0.45, 0.34];
  p.put('story/pictures/s7.json', plan);
  await p.at('arrange', {}, h.studio.agentKey);
  assert.deepEqual(place(0), [0.35, 0.45]);
  const story = p.read('story/story.json');
  story.nodes.c3.options[1].place = [0.5, 0.6];
  p.put('story/story.json', story);
  await p.at('arrange', {}, h.studio.agentKey);
  assert.deepEqual(place(1), [0.5, 0.6], 'somebody has dragged it');
  assert.equal(bills().length, from);
});
test('a scene that begins with the last picture of the one before goes on from its last frame once that one moves, and nothing is paid for it', async () => {
  const p = await h.project();
  await p.begun();
  const plan = p.read('story/pictures/s1.json');
  const last = plan.views.at(-1).show;
  const s2 = p.read('story/pictures/s2.json');
  s2.views[0] = { line: 1, show: `s1.${last}` };
  const used = new Set(s2.views.map((one) => one.show));
  s2.pictures = s2.pictures.filter((one) => used.has(one.id) || s2.pictures.some((other) => other.like === one.id && used.has(other.id)));
  p.put('story/pictures/s2.json', s2);
  await p.press('all');
  await p.done('all');
  const clips = () => p.read('story/story.json').studio.clips;
  const before = clips();
  assert.equal(before.s2.pictures[0].item, before.s1.pictures.at(-1).item);
  await p.film(before.s1.pictures.at(-1).item, '他抬头');
  const from = bills().length;
  const [one] = clips().s2.pictures;
  assert.match(one.item, /^assets\/image\/s1-p\w+-[0-9a-f]{8}-end-[0-9a-f]{6}\.png$/);
  assert.ok(statSync(join(p.folder, one.item)).size > 0);
  assert.equal(one.video, undefined);
  assert.equal(clips().s1.pictures.at(-1).item, before.s1.pictures.at(-1).item);
  await p.at('arrange', {}, h.studio.agentKey);
  assert.equal(clips().s2.pictures[0].item, one.item, 'the plan leaves it there');
  assert.equal(bills().length, from);
});

test(
  'a picture its maker sends as a JPEG stands under its name in the story only once it is whole: a page that read a part of it showed that part for as long as it was open',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.press('looks');
    await p.done('looks');
    h.service.control({ jpeg: true });
    const folder = join(p.folder, 'assets/image');
    const met = new Map(); // each picture as it was when it was seen first
    let on = true;
    const watching = (async () => {
      while (on) {
        for (const name of readdirSync(folder))
          if (/^s1-.*\.png$/.test(name) && !met.has(name))
            met.set(name, readFileSync(join(folder, name)).subarray(-8, -4).toString('latin1'));
        await new Promise((next) => setImmediate(next));
      }
    })();
    await p.press('sample', { agree: true });
    await p.done('sample');
    on = false;
    await watching;
    assert.ok(met.size > 2, `${met.size} pictures`);
    assert.deepEqual(new Set(met.values()), new Set(['IEND']));
    assert.deepEqual(
      readdirSync(folder).filter((name) => /^\.|^s1-.*\.jpg$/.test(name)),
      [],
      'and nothing is left beside them',
    );
  },
);
