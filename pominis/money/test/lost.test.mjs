/**
 * What goes wrong with voices: an answer that is lost, a service that cannot be reached, one that refuses, the program killed in the middle.
 * No line is ever paid twice, and no line is missing without a word.   pominis/dev/test.sh sound
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { harness, pause, until } from './harness.mjs';

let h;
const said = () => h.service.bills.filter((one) => one.kind === 'voice');
const texts = () => said().map((one) => `${one.voice} ${one.prompt}`);
before(async () => {
  h = await harness({ sound: 'elevenlabs' });
});
after(async () => {
  await h.close();
});
beforeEach(() => {
  h.service.bills.length = 0;
  h.service.said.length = 0; // else a line of the test before, the same words in the same voice a few seconds ago, is taken for the one that was lost
  h.service.control({
    plain: true,
    next: [],
    price: 0.03,
    rates: {},
    time: null,
    limit: 0,
    never: '',
    history: true,
    voices: { next: [], time: null, limit: 0, rates: {} },
  });
});
const once = () => assert.equal(new Set(texts()).size, texts().length, 'no line was billed twice');

test(
  'an answer that was lost: what was made is fetched and not made again, what was never made is sent once more by itself',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    h.service.control({ voices: { next: ['ok', 'cut', 'lost', '500'] } });
    await p.press('hear');
    const at = await p.done('hear');
    once();
    assert.equal(said().length, 7);
    assert.deepEqual([at.run.made, at.run.failed], [7, 0]);
    assert.ok(at.sound.speakers.every((one) => one.voices[0].path && existsSync(join(p.folder, one.voices[0].path))));
  },
);
test(
  'where the service does not say what it has made, a lost voice is marked at its line and waits for a press',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.press('looks');
    await p.done('looks');
    h.service.control({ history: false, voices: { next: ['cut'] } });
    await p.press('sample', { agree: true });
    let at = await p.done('sample');
    once();
    const n = said().length;
    const [line] = at.sound.lines.filter((one) => one.state === 'failed');
    assert.equal(line.scene, 's1');
    assert.equal(line.paid, true);
    assert.match(line.said, /扣费状态未知/);
    assert.match(
      at.sound.lines
        .filter((one) => one.scene === 's1')
        .map((one) => one.state)
        .join(),
      /^failed$/,
    );
    const { steps } = await h.call(`plugins/story/projects/${p.id}/story/progress`);
    assert.notEqual(steps[3].state, 'done', 'a scene that lacks a voice is not called finished');
    await pause(700);
    assert.equal(said().length, n, 'nothing by itself');
    await p.press('all', { keys: [line.key] });
    at = await p.done('all');
    assert.equal(said().length, n + 1);
    assert.equal(at.sound.lines.filter((one) => one.scene === 's1').length, 0);
    assert.ok(at.paid.unknown > 0);
  },
);
test(
  'a service that cannot be reached: nothing was sent, that is certain, so it goes on by itself; and stops when it stays away',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    h.offline();
    await p.press('hear');
    await pause(900);
    await h.online();
    let at = await p.done('hear');
    assert.equal(at.run.made, 7);
    once();
    assert.equal(said().length, 7);
    h.offline();
    await pause(400);
    await p.press('looks');
    at = await until(async () => {
      const one = await p.now();
      return one.run.what === 'looks' && one.run.state === 'stopped' ? one : null;
    });
    assert.match(at.run.said, /无法连接服务.*未产生费用/);
    assert.ok(at.run.left > 0);
    await h.online();
    await p.at('go', { run: at.run.id });
    at = await p.done('looks');
    assert.deepEqual([at.run.state, at.run.made], ['done', 9]);
  },
);
test('killed in the middle, twice: every line once, and none is missing', { timeout: 240000 }, async () => {
  const p = await h.project();
  await p.begun();
  const { offers } = await p.now();
  const from = said().length;
  h.service.control({ time: [100, 200], voices: { time: [250, 600] } });
  await p.press('all');
  for (const more of [4, 11]) {
    await until(() => said().length >= from + more);
    await h.studio.kill();
    await pause(400);
    await h.start();
    await p.now();
  }
  const at = await p.done('all');
  once();
  assert.ok(said().length - from <= offers.all.voices);
  assert.equal(at.sound.lines.length, 0, JSON.stringify(at.sound.lines));
  assert.equal(at.run.kinds.voices.made, offers.all.voices);
});
test(
  'killed again and again, each time a little later after it has begun: what has left is written down before, so it is asked after and never ordered anew',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const from = said().length;
    h.service.control({ voices: { time: [250, 600] } });
    await p.press('all');
    for (const ms of [20, 120, 240, 360, 520, 800]) {
      await h.studio.kill();
      await h.start();
      void p.now().catch(() => {}); // the page is open, and asks as soon as somebody answers
      await pause(ms);
    }
    const at = await p.done('all');
    once();
    assert.equal(at.sound.lines.length, 0, JSON.stringify(at.sound.lines));
    assert.equal(said().length - from, at.run.kinds.voices.of);
    assert.equal(at.run.kinds.voices.made, at.run.kinds.voices.of);
  },
);
test(
  'killed while it was being written down that a line leaves: the mark is there and empty, the list still says agreed, and it is asked after all the same',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    h.service.control({ voices: { time: [900, 900] } });
    await p.press('hear');
    await until(() => said().length >= 3);
    await h.studio.kill();
    const home = join(h.root, 'home/pominis/orders');
    const file = join(home, `${p.id}.json`);
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    const left = kept.orders.filter((one) => one.kind === 'tts' && one.state === 'sent');
    assert.ok(left.length >= 3);
    for (const one of left) {
      one.state = 'agreed';
      delete one.sentAt;
      writeFileSync(join(home, `${p.id}.sent`, `${one.id}-${one.attempt}`), '');
    }
    writeFileSync(file, JSON.stringify(kept));
    await h.start();
    await p.now();
    const at = await p.done('hear');
    once();
    assert.deepEqual([at.run.made, at.run.failed, said().length], [7, 0, 7]);
  },
);
test(
  'killed while a lost voice is asked back, at the worst moment: it is asked back again, and no line waits for the person without need',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    h.service.control({ voices: { time: [250, 600] } });
    await p.press('hear');
    await until(() => said().length >= 3);
    await h.studio.kill();
    await h.start();
    await p.now();
    /* the moment a voice is written down as lost and nobody is asking for it any more; there is none now, and then it goes on to the end */
    const file = join(h.root, 'home/pominis/orders', `${p.id}.json`);
    const left = () => {
      try {
        return JSON.parse(readFileSync(file, 'utf8')).orders.some((one) => one.kind === 'tts' && one.state === 'unsure' && !one.asking);
      } catch {
        return false;
      }
    };
    for (const end = Date.now() + 12_000; Date.now() < end && !left(); ) if (!(await p.now()).run.coming) break;
    if (left()) {
      await h.studio.kill();
      await h.start();
      await p.now();
    }
    const at = await p.done('hear');
    once();
    assert.deepEqual([at.run.made, at.run.failed, said().length], [7, 0, 7]);
  },
);
test('a voice whose answer was lost with the line: it is asked back once the line is there again', { timeout: 120000 }, async () => {
  const p = await h.project();
  h.service.control({ voices: { next: ['cut'], time: [300, 300] } });
  await p.press('hear');
  await until(() => said().length >= 1);
  h.offline();
  await pause(5000);
  await h.online();
  const at = await p.done('hear');
  once();
  assert.deepEqual([at.run.made, at.run.failed], [7, 0]);
});
test(
  'a voice service without credit, or one that gives this voice to payers only, keeps no picture waiting; an empty sound is no voice',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    h.service.control({ voices: { next: ['402'] } });
    await p.press('looks');
    let at = await p.done('looks');
    assert.deepEqual([at.run.state, at.run.kinds.pictures.made], ['done', 9]);
    const mute = at.sound.speakers.filter((one) => !one.voices[0].path);
    assert.ok(mute.length > 0);
    assert.match(mute[0].voices[0].said, /余额不足.*未产生费用/);
    assert.ok(at.offers.hear.voices > 0);
    h.service.control({ voices: { next: ['plan'] } });
    await p.press('hear');
    at = await p.done('hear');
    assert.match(at.sound.speakers.find((one) => !one.voices[0].path).voices[0].said, /付费套餐/);
    h.service.control({ voices: { next: ['silent'] } });
    await p.press('hear');
    at = await p.done('hear');
    assert.match(at.sound.speakers.find((one) => !one.voices[0].path).voices[0].said, /生成结果没有声音/);
    h.service.control({ voices: { next: ['429', '429', 'late'] } });
    await p.press('hear');
    at = await p.done('hear');
    assert.ok(at.sound.speakers.every((one) => one.voices[0].path));
    const notes = Object.values(p.read('.openfilm/sounds.json'));
    assert.ok(
      notes.some((one) => one.given.head > 1.2 && one.head <= 0.1),
      'a second of silence before the words is cut',
    );
  },
);
