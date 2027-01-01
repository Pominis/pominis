/** Faces that change while a story is drawn, and single pictures among many: nobody is drawn from a face that is no longer agreed to.   pominis/dev/test.sh pictures */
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
  'another face: what it touches is known with its price, the old pictures stand until the new ones are there, and what waits is not drawn with the old one',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    await p.begun();
    await p.press('all');
    let at = await p.done('all');
    const she = at.looks.find((one) => one.name === '何姐');
    assert.ok(she.pictures.length > 4);
    assert.equal(she.one.again, Math.round(she.pictures.length * 3) / 100);
    let from = bills().length;
    await p.at('draw', { what: 'face', names: ['何姐'], how: '再老一点' });
    at = await p.done('face');
    assert.equal(bills().length, from + 1);
    assert.equal(bills().at(-1).references, 1, 'a wish begins from the face that is there');
    const now = at.looks.find((one) => one.name === '何姐');
    assert.notEqual(now.picture, she.picture);
    assert.deepEqual([now.agreed, now.earlier.includes(she.picture)], [false, true]);
    assert.equal(at.offers.old.blocked, 'looks');
    assert.equal(at.made, at.of, 'the old ones stand');
    assert.equal((await p.press('old')).code, 'looks_open');
    await p.at('faces', { names: ['何姐'] });
    at = await p.now();
    const touched = at.offers.old.count;
    assert.ok(touched >= she.pictures.length);
    from = bills().length;
    await p.press('old');
    at = await p.done('old');
    assert.equal(bills().length, from + touched);
    assert.equal(at.offers.old, null);
    const face = fileHash(join(p.folder, now.picture));
    assert.ok(
      bills()
        .slice(from)
        .every((one) => one.drawnFrom.includes(face) || /前一张画面/.test(one.prompt)),
    );
    const files = Object.values(p.read('story/story.json').studio.clips).flatMap((clip) => clip.pictures.map((one) => one.item));
    assert.ok(files.every((item) => existsSync(join(p.folder, item))));
    assert.ok(at.looks.find((one) => one.name === '何姐').pictures.every((one) => files.includes(one.item)));
    await p.at('face', { name: '何姐', path: she.picture });
    at = await p.now();
    assert.equal(at.looks.find((one) => one.name === '何姐').picture, she.picture, 'an earlier face costs nothing');
    assert.equal(bills().length, from + touched);
  },
);
test(
  'a face that changes while the rest is drawn: nobody is drawn from a face that is no longer agreed to',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    await p.begun();
    h.service.control({ time: [200, 500] });
    await p.press('all');
    const from = bills().length;
    copyFileSync(join(import.meta.dirname, '../../dev/stand-in/art/person-man2.png'), join(p.folder, 'assets/mine.png'));
    await p.at('face', { name: '林夏', path: 'assets/mine.png' });
    await pause(150);
    const moment = bills().length;
    const at = await p.done('all');
    assert.ok(moment - from <= 12, String(moment - from));
    const old = fileHash(join(p.folder, at.looks.find((one) => one.name === '林夏').earlier[0]));
    assert.equal(
      bills()
        .slice(moment)
        .filter((one) => one.drawnFrom.includes(old)).length,
      0,
    );
    assert.ok(at.offers.all.count > 5);
    assert.equal(at.offers.all.blocked, 'looks');
    await p.at('faces', {});
    assert.equal((await p.press('all')).status, 200);
    const end = await p.done('all');
    assert.equal(end.made, end.of);
  },
);
test(
  'somebody as they are the next day is drawn from their first face, after it, and a scene that says so shows them so; another first face, and the later one is asked for anew',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    const looks = p.read('story/looks.json');
    const [first, later] = ['林夏', '林夏 · 第二天'];
    const look = '还是林夏，第二天：黑发散下来，灰色旧毛衣，左手缠着白纱布。';
    p.put('story/looks.json', { ...looks, looks: [{ name: later, of: first, kind: 'person', look }, ...looks.looks] });
    h.service.control({ time: [200, 400] });
    await p.press('looks');
    let at = await p.done('looks');
    const face = (name) => at.looks.find((one) => one.name === name);
    const hash = (name) => fileHash(join(p.folder, face(name).picture));
    const order = bills().findIndex((one) => one.prompt.includes(look));
    assert.deepEqual(bills()[order].drawnFrom, [hash(first)], 'drawn from the first face, though it stands above it in the list');
    assert.match(bills()[order].prompt, /同一个人，在后来/);
    assert.equal(face(later).of, first);
    await p.press('sample', { agree: true });
    await p.done('sample');
    await p.plan();
    const [, second] = Object.keys(p.read('story/story.json').nodes).filter((id) => {
      try {
        return JSON.stringify(p.read(`story/pictures/${id}.json`)).includes(`@${first}`);
      } catch {
        return false;
      }
    });
    p.put(`story/pictures/${second}.json`, { ...p.read(`story/pictures/${second}.json`), as: { [first]: later } });
    const from = bills().length;
    await p.press('all');
    at = await p.done('all');
    const drawn = at.list.filter((one) => one.scene === second && one.shows.includes(later));
    assert.ok(drawn.length > 0 && !at.list.some((one) => one.scene === second && one.shows.includes(first)));
    const orders = bills().slice(from);
    const with_ = orders.filter((one) => one.drawnFrom?.includes(hash(later)));
    assert.equal(with_.length, drawn.length);
    assert.ok(with_.every((one) => one.prompt.includes(later) && !one.prompt.includes('@') && !one.drawnFrom.includes(hash(first))));
    await p.at('draw', { what: 'face', names: [first], how: '' });
    at = await p.done('face');
    assert.deepEqual([face(first).changed, face(later).changed], [false, true]);
  },
);
test("a large picture of the person's own goes along as a small copy, and stays as it is", { timeout: 120000 }, async () => {
  const p = await h.project();
  await p.press('looks');
  await p.done('looks');
  const mine = join(p.folder, 'assets/mine.png');
  assert.equal(
    spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1800x2400,noise=alls=90', '-frames:v', '1', mine]).status,
    0,
  );
  const { size } = statSync(mine);
  assert.ok(size > 3e6, String(size));
  await p.at('face', { name: '何姐', path: 'assets/mine.png' });
  await p.press('sample', { agree: true });
  const at = await p.done('sample');
  assert.equal(at.offers.sample, null);
  const hers = bills()
    .slice(9)
    .filter((one) => /参考图 \d+ 是何姐/.test(one.prompt));
  assert.ok(hers.length > 0);
  assert.ok(
    hers.every((one) => one.bytes < size / 2),
    `${Math.max(...hers.map((one) => one.bytes))} of ${size}`,
  );
  assert.equal(statSync(mine).size, size);
});
test(
  'one picture of a planned scene drawn again is still that picture: it is not missing, and another face touches it, too',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    let at = await p.now();
    const [one] = at.looks.find((look) => look.name === '何姐').pictures;
    const story = p.read('story/story.json');
    const number = story.studio.clips.s1.pictures.findIndex((picture) => picture.item === one.item) + 1;
    assert.ok(number > 0);
    const { node } = await p.at('redraw', { scene: 's1', picture: number, how: '再暗一点' });
    const file = await until(async () => {
      const { redraws } = await h.call(`pominis/making/${p.id}`);
      const made = Object.entries(redraws).find(([, row]) => row.state === 'made' && row.of === one.item);
      return made?.[0];
    });
    assert.ok(node);
    assert.match(file, /^assets\/image\/s1-p\w+-[0-9a-f]{8}-redrawn-[0-9a-f]{6}\.png$/);
    for (const picture of story.studio.clips.s1.pictures) if (picture.item === one.item) picture.item = file;
    p.put('story/story.json', story);
    at = await p.now();
    assert.equal(at.offers.sample, null);
    assert.equal(at.looks.find((look) => look.name === '何姐').pictures.find((picture) => picture.key === one.key).item, file);
    await p.at('draw', { what: 'face', names: ['何姐'] });
    await p.done('face');
    await p.at('faces', {});
    at = await p.now();
    assert.ok(at.offers.old.keys.includes(one.key));
  },
);
test('what a person asks for while the rest is drawn comes next, not last', { timeout: 120000 }, async () => {
  const p = await h.project();
  await p.begun();
  h.service.control({ time: [300, 500] });
  await p.press('all');
  const from = bills().length;
  await until(() => bills().length >= from + 3);
  await p.at('draw', { what: 'face', names: ['周母'], how: '再年轻一点' });
  const asked = bills().length;
  await until(() => bills().some((one) => /再年轻一点/.test(one.prompt)));
  assert.ok(bills().findIndex((one) => /再年轻一点/.test(one.prompt)) - asked <= 3, 'the next free place is theirs');
  await p.at('stop', {});
  await pause(700);
});
test('"this is not her": marked for nothing, shown with a price, drawn again in place after a press', { timeout: 120000 }, async () => {
  const p = await h.project();
  await p.begun();
  let at = await p.now();
  const she = at.looks.find((one) => one.name === '何姐');
  const [one, two] = she.pictures;
  assert.deepEqual((await p.at('unlike', { name: '何姐', pictures: [one.key, 's9.9'] }, h.studio.agentKey)).pictures, [one.key]);
  at = await p.now();
  assert.deepEqual([at.offers.again.count, at.offers.again.amount], [1, 0.03]);
  const from = bills().length;
  await pause(300);
  assert.equal(bills().length, from);
  await p.press('again', { keys: [one.key] });
  at = await p.done('again');
  assert.equal(bills().length, from + 1);
  const now = at.looks.find((other) => other.name === '何姐').pictures;
  assert.notEqual(now[0].item, one.item);
  assert.equal(now[1].item, two.item);
  assert.equal(at.offers.again, null);
  assert.ok(JSON.stringify(p.read('story/story.json')).includes(now[0].item));
  assert.ok(!JSON.stringify(p.read('story/story.json')).includes(one.item));
  assert.ok(existsSync(join(p.folder, one.item)), 'the old one is still there');
});
