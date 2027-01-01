/**
 * All pictures of a story: every one once, whatever happens on the way, everybody drawn from the face the person has agreed to, and what it
 * cost.   pominis/dev/test.sh pictures
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileHash, harness, pause, until } from './harness.mjs';

let h;
const bills = () => h.service.bills;
const spent = (list = bills()) => list.reduce((sum, one) => sum + one.cost, 0);
before(async () => {
  h = await harness();
});
after(async () => {
  await h.close();
});
beforeEach(() => {
  bills().length = 0;
  h.service.control({ next: [], price: 0.03, rates: {}, time: null, limit: 0, never: '' });
});

test(
  'a whole story: faces, first scene, the rest; three presses, every picture once, everybody from their own face, and what it cost',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    let at = await p.now();
    assert.deepEqual([at.offers.looks.count, at.offers.looks.amount, at.looks.length], [9, 0.27, 9]);
    assert.equal(at.offers.sample.blocked, 'looks');
    assert.equal(at.offers.all.blocked, 'looks');
    assert.equal(bills().length, 0);
    assert.equal((await p.press('sample')).code, 'looks_open');
    assert.equal(bills().length, 0, 'nobody is drawn in a scene before they are agreed to');
    assert.equal((await p.press('looks')).status, 200);
    at = await p.done('looks');
    assert.equal(bills().length, 9);
    assert.ok(at.looks.every((one) => one.picture && !one.agreed && one.state === 'made'));
    assert.ok(bills().every((one) => one.references === 0));
    assert.equal((await p.press('sample')).code, 'looks_open', 'they are there, and nobody has said yes');
    const sample = at.offers.sample;
    assert.equal(sample.blocked, null);
    assert.equal((await p.press('sample', { agree: true })).status, 200);
    const early = p.read('story/story.json').studio.clips.s1.pictures;
    assert.ok(early.length > sample.count, 'the scene stands in the story at once, with more views than pictures');
    at = await p.done('sample');
    assert.equal(bills().length, 9 + sample.count);
    assert.ok(early.every(({ item }) => existsSync(join(p.folder, item))));
    assert.equal(at.offers.sample, null);
    assert.equal(at.offers.all, null, 'nothing else is planned yet');
    assert.equal((await p.press('all')).status, 200);
    assert.equal(bills().length, 9 + sample.count);
    await p.plan();
    at = await p.now();
    const { all } = at.offers;
    assert.equal(all.blocked, null);
    assert.ok(all.seconds > 0, 'how long it takes is known from what was measured');
    assert.equal((await p.press('all')).status, 200);
    at = await p.done('all');
    assert.equal(bills().length, 9 + sample.count + all.count);
    assert.deepEqual([at.run.made, at.run.of, at.run.failed, at.made], [all.count, all.count, 0, at.of]);
    assert.deepEqual(
      [at.offers.all, all.amount, sample.amount],
      [null, Math.round(all.count * 3) / 100, Math.round(sample.count * 3) / 100],
    );
    assert.ok(Math.abs(at.paid.sum - spent()) < 1e-6);
    const story = p.read('story/story.json');
    const files = Object.values(story.studio.clips).flatMap((clip) => clip.pictures.map((one) => one.item));
    assert.equal(
      Object.keys(story.studio.clips).filter((id) => story.nodes[id].kind === 'scene').length,
      Object.values(story.nodes).filter((node) => node.kind === 'scene').length,
    );
    assert.ok(files.every((item) => existsSync(join(p.folder, item))));
    assert.ok(new Set(files).size === sample.count + all.count);
    // who is in a picture came along as their agreed face, and is named; nobody else did
    const faces = Object.fromEntries(at.looks.map((one) => [one.name, fileHash(join(p.folder, one.picture))]));
    const plans = Object.fromEntries(at.list.map((one) => [one.key, one]));
    let checked = 0;
    for (const bill of bills().slice(9)) {
      const known = Object.entries(faces)
        .filter(([, hash]) => bill.drawnFrom.includes(hash))
        .map(([name]) => name);
      for (const [name, hash] of Object.entries(faces))
        if (new RegExp(`参考图 \\d+ 是${name}[（。]`).test(bill.prompt)) {
          assert.ok(bill.drawnFrom.includes(hash), name);
          checked += 1;
        }
      for (const name of known) assert.match(bill.prompt, new RegExp(`参考图 ${bill.drawnFrom.indexOf(faces[name]) + 1} 是${name}`));
      assert.doesNotMatch(bill.prompt, /@/);
    }
    assert.ok(checked > 40, String(checked));
    assert.ok(Object.values(plans).every((one) => one.now));
    const { steps } = await h.call(`plugins/story/projects/${p.id}/story/progress`);
    assert.ok(steps.every((one) => one.state === 'done'));
  },
);
test(
  'an assistant that is asked to draws all of it, stops for the person to say who they are, and hears what it cost',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    const key = h.studio.agentKey;
    const draw = (more = {}) => p.at('draw', more, key);
    const looks = await draw();
    assert.deepEqual([looks.what, looks.state, looks.made, looks.paid.sum], ['looks', 'done', 9, 0.27]);
    const waits = await draw();
    assert.deepEqual([waits.what, waits.blocked], [null, 'looks']);
    assert.equal(bills().length, 9);
    for (const what of ['faces', 'face', 'stop', 'go'])
      assert.equal((await p.at(what, { name: '林夏', path: 'assets/x.png' }, key)).status, 403, what);
    const sample = await draw({ agree: true });
    assert.deepEqual([sample.what, sample.state, sample.meanwhile], ['sample', 'running', true], 'it plans the other scenes meanwhile');
    await p.done('sample');
    assert.equal((await draw()).what, null, 'they have no plan yet');
    await p.plan();
    const all = await draw();
    assert.deepEqual([all.what, all.state, all.failed], ['all', 'done', 0]);
    assert.ok(all.paid.sum > 1);
    const at = await p.now();
    assert.equal(at.made, at.of);
    assert.equal((await draw()).what, null);
    assert.equal(bills().length, 9 + at.of);
  },
);
test('the same press again orders nothing', async () => {
  const p = await h.project();
  h.service.control({ time: [300, 300] });
  const yes = () => p.at('draw', { what: 'looks' });
  const said = await Promise.all([yes(), yes(), yes()]);
  assert.deepEqual(
    said.map((one) => one.status),
    [200, 200, 200],
  );
  await yes();
  await p.done('looks');
  await yes();
  await pause(500);
  assert.equal(bills().length, 9);
});
test('refusals, a busy service, a break-down: softer words once, patience, and nothing twice', { timeout: 240000 }, async () => {
  const p = await h.project();
  await p.begun();
  const from = bills().length;
  const { offers, list } = await p.now();
  const planned = p.read('story/pictures/s4.json');
  planned.pictures[1].prompt += '，一把小刀';
  p.put('story/pictures/s4.json', planned);
  const key = `s4.${planned.pictures[1].id}`;
  h.service.control({ never: '小刀', next: ['400', '429', '500', 'ok', '429', '429', 'cut'], limit: 5, most: 0 });
  await p.press('all');
  const at = await p.done('all');
  const mine = bills().slice(from);
  assert.ok(list.length > 20);
  assert.equal(at.run.failed >= 3, true, JSON.stringify(at.run));
  const knife = at.failed.find((one) => one.key === key);
  assert.match(knife.said, /拒绝生成此图片.*未产生费用/);
  assert.equal(knife.paid, false);
  const lost = at.failed.filter((one) => one.paid);
  assert.equal(lost.length, 2);
  assert.match(lost[0].said, /扣费状态未知/);
  assert.ok(
    mine.some((one) => /含蓄、克制/.test(one.prompt)),
    'the one that was refused once went again in softer words',
  );
  const words = mine.map((one) => one.prompt.replace(/\n含蓄.*/, '') + one.drawnFrom);
  assert.equal(new Set(words).size, words.length, 'no picture was billed twice');
  assert.ok(Math.abs(at.paid.sum + at.paid.maybe - spent()) < 1e-6, 'what is known and what nobody knows');
  assert.ok(h.service.most() <= 5);
  assert.equal(at.offers.all.count, at.run.failed, 'what failed can be drawn again, for its price');
  h.service.control({ never: '', limit: 0 });
  const before = bills().length;
  await pause(500);
  assert.equal(bills().length, before, 'and not by itself');
  await p.press('all');
  const end = await p.done('all');
  assert.equal(end.made, end.of);
  assert.equal(bills().length, before + at.run.failed);
});
test('killed in the middle, and again: it goes on when the project is open and sends nothing twice', { timeout: 240000 }, async () => {
  const p = await h.project();
  await p.begun();
  const from = bills().length;
  const { offers } = await p.now();
  h.service.control({ time: [250, 700] });
  await p.press('all');
  for (const more of [8, 18]) {
    await until(() => bills().length >= from + more);
    await h.studio.kill();
    await pause(900);
    await h.start();
    await p.now();
  }
  const at = await p.done('all');
  const mine = bills().slice(from);
  const words = mine.map((one) => one.prompt + one.drawnFrom);
  assert.equal(new Set(words).size, words.length);
  assert.ok(mine.length <= offers.all.count);
  assert.equal(at.run.made + at.run.failed, offers.all.count);
  assert.ok(
    at.failed.length <= 16 && at.failed.every((one) => one.paid || /参考图片生成失败/.test(one.said)),
    'only what was under way when it was killed is unknown, and it says so',
  );
  assert.equal(at.offers.all?.count ?? 0, at.failed.length);
});
test(
  'stopped: what is under way arrives, nothing else is sent; on it goes with what is left; without credit it stops by itself',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const from = bills().length;
    const { offers } = await p.now();
    h.service.control({ time: [300, 600] });
    await p.press('all');
    await until(() => bills().length >= from + 5);
    {
      const { run } = await p.now();
      assert.equal(run.drawing.length, run.coming);
      assert.ok(run.left > run.drawing.length, 'what waits is not called being drawn');
      assert.deepEqual(run.waiting, [], 'nor in a line: nobody holds it back');
    }
    await p.at('stop', {});
    const at = await p.done('all');
    const then = bills().length;
    assert.equal(at.run.state, 'stopped');
    assert.ok(at.run.left > 0);
    await pause(900);
    assert.equal(bills().length, then);
    h.service.control({ next: ['402'], time: null });
    await p.at('go', { run: at.run.id });
    const poor = await until(async () => {
      const one = await p.now();
      return one.run.state === 'stopped' && !one.run.coming && one.run.said ? one : null;
    });
    assert.match(poor.run.said, /余额不足/);
    assert.ok(poor.run.left > 0);
    await p.at('go', { run: at.run.id });
    const end = await p.done('all');
    assert.equal(end.run.state, 'done');
    assert.equal(end.made, end.of);
    assert.equal(bills().length, from + offers.all.count);
  },
);
