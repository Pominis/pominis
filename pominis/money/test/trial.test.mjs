/** What the first trial with real pictures has found about their making, each as it happened there.   pominis/dev/sandbox.sh run node --test pominis/money/test/trial.test.mjs */
import assert from 'node:assert/strict';
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { check } from '../../../plugins/story/plan.mjs';
import { fileHash, harness, until } from './harness.mjs';

let h;
const bills = () => h.service.bills;
before(async () => {
  h = await harness({ model: null });
});
after(async () => {
  await h.close();
});
beforeEach(() => {
  bills().length = 0;
  h.service.control({ next: [], price: 0.03, rates: {}, time: null, limit: 0, never: '' });
});
const FOLLOWS = /参考图 1 是前一张画面/;
const shown = (p) =>
  Object.entries(p.read('story/story.json').studio.clips)
    .filter(([id]) => /^s\d/.test(id))
    .flatMap(([, clip]) => (clip.pictures ?? []).map((one) => one.item));
const liked = (at, p) =>
  at.list.flatMap((one) => {
    const [scene, id] = one.key.split('.');
    const like = p.read(`story/pictures/${scene}.json`).pictures.find((other) => String(other.id) === id)?.like;
    return like ? [{ ...one, like: `${scene}.${like}` }] : [];
  });

/** Everybody drawn and the first scene, whose last picture begins from its second one. */
async function begun() {
  const p = await h.project();
  const plan = p.read('story/pictures/s1.json');
  const last = plan.pictures.at(-1);
  assert.ok(plan.pictures.length > 2);
  last.prompt = '同一个画面，眼睛低下去';
  last.like = plan.pictures[1].id;
  p.put('story/pictures/s1.json', plan);
  await p.begun();
  return p;
}
test(
  'a picture that begins from an outdated one waits for the new one and is drawn from that, in every kind of lot',
  { timeout: 120000 },
  async () => {
    const p = await begun();
    let at = await p.now();
    const first = liked(at, p).find((one) => one.now);
    assert.ok(first, 'one of the first scene begins from another');
    const was = at.list.find((one) => one.key === first.like).now;
    const name = first.shows.find((one) => at.looks.find((look) => look.name === one).kind === 'person');
    await p.at('draw', { what: 'face', names: [name], how: '再老一点' });
    await p.done('face');
    await p.at('faces', { names: [name] });
    at = await p.now();
    assert.ok(at.offers.old.keys.includes(first.key) && at.offers.old.keys.includes(first.like));
    h.service.control({ time: [120, 400] });
    let from = bills().length;
    await p.press('old');
    at = await p.done('old');
    const old = fileHash(join(p.folder, was));
    const mine = bills()
      .slice(from)
      .filter((one) => FOLLOWS.test(one.prompt));
    assert.ok(mine.length > 0);
    assert.equal(mine.filter((one) => one.drawnFrom[0] === old).length, 0, 'not from the picture with the old face');
    const now = at.list.find((one) => one.key === first.like).now;
    assert.notEqual(now, was);
    assert.ok(mine.some((one) => one.drawnFrom[0] === fileHash(join(p.folder, now))));
    // "this is not her", of both: the second one is drawn from the first one's new picture
    from = bills().length;
    await p.press('again', { keys: [first.key, first.like] });
    at = await p.done('again');
    const after = at.list.find((one) => one.key === first.like).now;
    assert.notEqual(after, now);
    const again = bills()
      .slice(from)
      .filter((one) => FOLLOWS.test(one.prompt));
    assert.deepEqual(
      again.map((one) => one.drawnFrom[0]),
      [fileHash(join(p.folder, after))],
    );
  },
);
test(
  'asked for alone, a picture brings the outdated one it begins from along; when that one is refused, nothing is paid for a picture with the old face',
  { timeout: 120000 },
  async () => {
    const p = await begun();
    let at = await p.now();
    const first = liked(at, p).find((one) => one.now);
    const name = first.shows.find((one) => at.looks.find((look) => look.name === one).kind === 'person');
    await p.at('draw', { what: 'face', names: [name], how: '再老一点' });
    await p.done('face');
    await p.at('faces', { names: [name] });
    let from = bills().length;
    h.service.control({ next: ['400', '400'] });
    await p.press('old', { keys: [first.key] });
    at = await p.done('old');
    assert.equal(at.run.of, 2);
    assert.equal(bills().length, from, 'refused, and the other one is not sent');
    assert.equal(at.run.failed, 2);
    from = bills().length;
    await p.press('old', { keys: [first.key] });
    at = await p.done('old');
    assert.equal(bills().length, from + 2);
    assert.equal(at.list.find((one) => one.key === first.key).state, 'made');
  },
);
test(
  'one picture made different enters the story while no page is open, in one scene or everywhere, and a film of one does',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const key = h.studio.agentKey;
    const story = p.read('story/story.json');
    const { pictures } = story.studio.clips.s1;
    const was = pictures[0].item;
    const said = await p.at('redraw', { scene: 's1', picture: 1, how: '再暗一点' }, key);
    assert.equal(said.made, true);
    const now = p.read('story/story.json').studio.clips.s1.pictures;
    assert.notEqual(now[0].item, was);
    assert.ok(now.every((one, n) => (pictures[n].item === was ? one.item === now[0].item : one.item === pictures[n].item)));
    assert.ok(existsSync(join(p.folder, now[0].item)) && existsSync(join(p.folder, was)));
    assert.equal(said.shown, true, 'the command may say that it has taken its place');
    const { redraws } = await h.call(`pominis/making/${p.id}`);
    assert.equal(redraws[now[0].item].taken, true, 'and no page puts it in once more');
    const film = await p.film(now[0].item, '她抬头');
    const moves = p.read('story/story.json').studio.clips.s1.pictures.filter((one) => one.video);
    assert.deepEqual(
      moves.map(({ item, video }) => [item, video]),
      [[now[0].item, film]],
      'once in its scene',
    );
  },
);
test(
  'other views in the plan of a drawn scene are seen without drawing anything, when the assistant checks and when a page looks; a scene somebody has cut keeps its own',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const from = bills().length;
    const before = shown(p);
    const plan = p.read('story/pictures/s1.json');
    const area = () => p.read('story/story.json').studio.clips.s1.pictures[1].area ?? null;
    plan.views[1].close = 'top left';
    p.put('story/pictures/s1.json', plan);
    const was = area();
    await until(async () => {
      await p.now();
      return JSON.stringify(area()) !== JSON.stringify(was);
    }, 15000);
    /* a page has looked; pictures that have just come are looked at first */ plan.views[1].close = 'bottom right';
    p.put('story/pictures/s1.json', plan);
    const then = area();
    assert.ok((await check(p.folder)).ok);
    assert.equal((await p.at('arrange', {}, h.studio.agentKey)).status, 200);
    assert.notDeepEqual(area(), then, 'the assistant has checked');
    assert.equal(bills().length, from);
    assert.deepEqual(new Set(shown(p)), new Set(before));
    const story = p.read('story/story.json');
    story.studio.clips.s1.pictures.pop();
    p.put('story/story.json', story);
    const mine = JSON.stringify(story.studio.clips.s1.pictures);
    plan.views[1].close = 'top';
    p.put('story/pictures/s1.json', plan);
    await p.now();
    assert.equal(JSON.stringify(p.read('story/story.json').studio.clips.s1.pictures), mine);
  },
);
test('only this scene: its pictures, with their price, and no other; one that has no plan yet says so', { timeout: 120000 }, async () => {
  const p = await h.project();
  await p.begun();
  let at = await p.now();
  const scene = 's4';
  const lacks = at.list.filter((one) => one.scene === scene && one.state === 'missing').length;
  assert.ok(lacks > 1);
  assert.deepEqual([at.byScene.s4.count, at.byScene.s4.amount], [lacks, Math.round(lacks * 3) / 100]);
  const from = bills().length;
  assert.equal((await p.press('scene', { scene })).status, 200);
  at = await p.done('scene');
  assert.equal(bills().length, from + lacks);
  assert.ok(at.list.every((one) => (one.scene === 's1' || one.scene === scene ? one.now : !one.now)));
  assert.equal(at.byScene.s4, undefined);
  assert.equal(at.offers.all.blocked, null, 'the rest is offered as before');
  const q = await h.project({ plans: false });
  await q.press('looks');
  await q.done('looks');
  await q.at('faces', {});
  assert.equal((await q.press('scene', { scene })).code, 'plans_open');
  const said = await p.at('draw', { scene: 's2' }, h.studio.agentKey);
  assert.deepEqual([said.what, said.state], ['scene', 'done']);
  assert.ok((await p.now()).list.filter((one) => one.scene === 's2').every((one) => one.now));
});
test(
  'where nobody has chosen a model faces and places are Flare at medium, the first of OpenFilm, at what its twin cost in the first trial, until it has cost something here, and the scenes Muse Image 2 at 2K; a choice stays, for both, and what nobody knows is not said',
  { timeout: 120000 },
  async () => {
    {
      const p = await h.project();
      let at = await p.now();
      assert.deepEqual([at.offers.looks.amount, at.offers.looks.measured], [0.33, true]);
      h.service.control({ price: 0.05 });
      await p.press('looks');
      at = await p.done('looks');
      assert.ok(bills().every((one) => one.model === 'openai/gpt-image-2.6-flare'));
      assert.equal(at.looks[0].one.amount, 0.05);
      await p.at('faces', {});
      bills().length = 0;
      at = await p.now();
      assert.equal(at.offers.sample.amount, at.offers.sample.count / 100, 'a cent for a picture, as it has cost');
      await p.press('sample');
      at = await p.done('sample');
      const drawn = bills().filter(({ kind }) => kind === 'image');
      assert.ok(drawn.length > 1 && drawn.every(({ model }) => model === 'meta/muse-image-2'), JSON.stringify(drawn));
    }
    bills().length = 0;
    await h.choose('openai/gpt-image-2.5-flare');
    const p = await h.project();
    let at = await p.now();
    assert.equal(at.offers.looks.amount, null);
    h.service.control({ price: 0.04 });
    await p.press('looks');
    at = await p.done('looks');
    assert.equal(at.paid.sum, 0.36);
    assert.deepEqual([at.offers.sample.amount, at.offers.sample.measured], [Math.round(at.offers.sample.count * 4) / 100, true]);
    await p.at('faces', {});
    await p.press('sample');
    at = await p.done('sample');
    assert.equal(at.looks[0].one.amount, 0.04);
  },
);
test('back to an earlier face: the pictures drawn with it are there again, unpaid', { timeout: 120000 }, async () => {
  const p = await h.project();
  await p.begun();
  let at = await p.now();
  const before = shown(p);
  const name = '何姐';
  const was = at.looks.find((one) => one.name === name).picture;
  await p.at('draw', { what: 'face', names: [name], how: '再老一点' });
  await p.done('face');
  await p.at('faces', { names: [name] });
  await p.press('old');
  await p.done('old');
  assert.notDeepEqual(shown(p), before);
  const from = bills().length;
  await p.at('face', { name, path: was });
  await p.at('faces', { names: [name] });
  at = await p.now();
  assert.deepEqual(shown(p), before);
  assert.equal(at.offers.old, null);
  assert.equal(bills().length, from);
});
test(
  'a new way through the story: its scenes are drawn at once and nothing else is, and what moves in the others goes on moving',
  { timeout: 120000 },
  async () => {
    await h.choose('openai/gpt-image-2.6-sunburst');
    const p = await h.project();
    assert.equal((await p.at('estimate?pictures=7&voices=0&looks=0')).pictures.sum, 0.38, 'seven pictures of scenes, no faces');
    await p.begun();
    const key = h.studio.agentKey;
    await p.film(p.read('story/story.json').studio.clips.s1.pictures[0].item, '她抬头');
    const story = p.read('story/story.json');
    const film = story.studio.clips.s1.pictures.find((one) => one.video);
    assert.equal(film.item, story.studio.clips.s1.pictures[0].item);
    const was = JSON.stringify(story.studio.clips.s1);
    const name = Object.keys(p.read('story/cast.json').people)[0];
    const place = p.read('story/looks.json').looks.find((one) => one.kind === 'place').name;
    const plan = (views) => ({
      way: 'c1.c',
      pictures: [1, 2, 3].map((id) => ({ id: String(id), prompt: `@${name} 在 @${place}，第 ${id} 张` })),
      views: [{ line: 1, show: '1' }, { line: 2, show: '2' }, { line: 3, show: '3' }, ...views],
    });
    Object.assign(story.nodes, {
      s91: { kind: 'scene', title: '新的一场', text: '（她站起来。）\n（她走过去。）\n（她停下。）\n（门开着。）', next: 's92' },
      s92: {
        kind: 'scene',
        title: '再一场',
        text: '（外面。）\n（没有人。）\n（天亮了。）',
        next: Object.keys(story.nodes).find((id) => story.nodes[id].kind === 'ending'),
      },
    });
    const ask = Object.values(story.nodes).find((node) => node.kind === 'choice');
    ask.options.push({ id: 'z', label: '如果她自己走出去', to: 's91' });
    p.put('story/story.json', story);
    p.put('story/pictures/s91.json', plan([{ line: 4, show: 's1.1' }]));
    p.put('story/pictures/s92.json', plan([]));
    const sound = p.read('story/sound.json');
    for (const id of ['s91', 's92']) sound.scenes[id] = { music: 'silence' };
    p.put('story/sound.json', sound);
    const from = bills().length;
    const said = await p.at('draw', { scenes: ['s91', 's92'] }, key);
    assert.deepEqual([said.state, said.kinds.pictures, said.lacks], ['done', { made: 6, of: 6 }, []], JSON.stringify(said));
    assert.equal(bills().length, from + 6);
    const now = p.read('story/story.json');
    assert.equal(JSON.stringify(now.studio.clips.s1), was, 'the first scene as it was, its movement too');
    assert.ok(now.studio.clips.s91.pictures.every((one) => existsSync(join(p.folder, one.item))));
    assert.equal(now.studio.clips.s91.pictures[3].video, film.video, 'one that moves there moves here');
    assert.equal(now.studio.clips.s2?.pictures, story.studio.clips.s2?.pictures);
    assert.equal((await p.at('draw', { scenes: ['s91', 's92'] }, key)).state, 'done');
    assert.equal(bills().length, from + 6, 'asked again: nothing is paid twice');
    const other = now.studio.clips.s1.pictures.map((one) => one.item).find((item) => item !== now.studio.clips.s1.pictures[0].item);
    const again = (await p.now()).list.find((one) => one.now === other).key;
    assert.equal((await p.press('again', { keys: [again] })).status, 200);
    await p.done('again');
    const after = p.read('story/story.json').studio.clips.s1.pictures;
    assert.ok(!after.some((one) => one.item === other));
    assert.equal(
      after[0].video,
      story.studio.clips.s1.pictures[0].video,
      'another picture of the scene drawn again takes no movement away',
    );
  },
);
test(
  'another picture is drawn from the words of its scene and its people, not from the one that is there; with a wish that one goes along, unless it is wrong as a whole',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const item = () => p.read('story/story.json').studio.clips.s1.pictures[0].item;
    const again = async (more) => {
      bills().length = 0;
      const was = item();
      assert.equal((await p.at('redraw', { scene: 's1', picture: 1, ...more })).status, 200);
      await until(() => item() !== was); // it takes its place
      const [one] = bills().filter(({ kind }) => kind === 'image');
      return { ...one, from: /第一张参考图重画/.test(one.prompt) };
    };
    const plan = p.read('story/pictures/s1.json').pictures[0];
    const own = plan.prompt.replace(/@/g, '').slice(0, 12);
    let one = await again({});
    assert.ok(!one.from && one.prompt.startsWith(own), one.prompt);
    const people = one.references;
    assert.ok(people > 0, 'its people and its place');
    one = await again({ how: '她没戴帽子' });
    assert.deepEqual([one.from, one.references], [true, 1]);
    one = await again({ how: '她没戴帽子', anew: true });
    assert.deepEqual([one.from, one.references], [false, people]);
    assert.match(one.prompt, /她没戴帽子$/);
  },
);
test(
  'a picture that came with somebody’s story is asked for as they have asked for it, by what of theirs is there',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    const story = p.read('story/story.json');
    const [first] = story.studio.clips.s1.pictures;
    for (const name of ['came.png', 'mara.png']) copyFileSync(join(p.folder, first.item), join(p.folder, 'assets', name));
    first.item = 'assets/came.png';
    p.put('story/story.json', story);
    const made = p.read('.openfilm/media-made.json');
    made.made['f1-00000000000000000000000000000000'] = {
      path: 'assets/came.png',
      verb: 'image',
      at: Date.now(),
      via: 'openfilm',
      by: '',
      model: 'm',
      ask: 'x',
      args: { prompt: 'Mara at the door, lamplight', ratio: '9:16' },
      refs: [
        { as: 'ref', path: 'assets/mara.png' },
        { as: 'ref', path: 'assets/gone.png' },
      ],
    };
    p.put('.openfilm/media-made.json', made);
    bills().length = 0;
    assert.equal((await p.at('redraw', { scene: 's1', picture: 1, how: 'darker', anew: true })).status, 200);
    const one = await until(() => bills().find(({ kind }) => kind === 'image'));
    assert.equal(one.prompt, 'Mara at the door, lamplight\ndarker');
    assert.equal(one.references, 1);
  },
);
test("a picture drawn again is as fine as the first; Google's newest model can be chosen", { timeout: 120000 }, async () => {
  await h.choose('openai/gpt-image-2.6-sunburst');
  const p = await h.project();
  await p.begun();
  assert.ok(bills().every((one) => one.kind !== 'image' || one.quality === 'medium'));
  bills().length = 0;
  assert.equal((await p.at('redraw', { scene: 's1', picture: 1, how: '再暗一点' })).status, 200);
  const one = await until(() => bills().find(({ kind }) => kind === 'image'));
  assert.deepEqual([one.quality, one.references], ['medium', 1]);
  bills().length = 0;
  await h.choose('google/gemini-nano-banana-3');
  const q = await h.project();
  await q.press('looks');
  await q.done('looks');
  const drawn = bills().filter(({ kind }) => kind === 'image');
  assert.ok(
    drawn.length > 0 && drawn.every(({ model }) => model === 'google/gemini-nano-banana-3'),
    'not the first of the list in its place',
  );
});
test(
  'with a key of the maker behind OpenRouter, which then asks 0, what the maker bills is what was spent; what it has cost counts from then on',
  { timeout: 120000 },
  async () => {
    await h.choose('google/gemini-nano-banana-3');
    h.service.control({ price: 0.07, own: true });
    try {
      const p = await h.project();
      let at = await p.now();
      assert.equal(at.offers.looks.amount, Math.round(at.offers.looks.count * 4.3) / 100, 'as measured, not as its list says');
      await p.press('looks');
      at = await p.done('looks');
      assert.equal(at.paid.sum, Math.round(bills().filter(({ kind }) => kind === 'image').length * 7) / 100);
      assert.equal(at.looks[0].one.amount, 0.07);
    } finally {
      h.service.control({ own: false });
    }
  },
);
test(
  'a thing that only the plan of the first scene has named is made with its pictures, by the one press that says yes to everybody; while nobody is drawn all of them stand together',
  { timeout: 120000 },
  async () => {
    const p = await h.project({ zh: false, film: true, plans: false, heard: false });
    const kinds = (at) => ({ looks: at.offers.looks?.count ?? 0, late: at.offers.sample?.late ?? 0 });
    await p.press('looks');
    await p.done('looks');
    await p.plan();
    const at = await p.now();
    assert.deepEqual([at.part, at.agreed, kinds(at)], ['first', false, { looks: 0, late: 1 }]);
    const { sample } = at.offers;
    assert.equal(sample.blocked, null);
    assert.ok(sample.keys.includes('look:The envelope'));
    const each = at.looks[0].one.amount;
    assert.equal(sample.amount, Math.round((each + at.byScene.s1.amount) * 100) / 100, 'the sum of both');
    bills().length = 0;
    await p.press('sample', { agree: true });
    const now = await p.done('sample');
    const drawn = bills().filter(({ kind }) => kind === 'image');
    assert.equal(drawn.length, sample.count);
    assert.match(drawn[0].prompt, /One thing, alone/, 'first the thing, then what shows it');
    const [shows] = drawn.filter(({ prompt }) => /is The envelope/.test(prompt));
    assert.equal(shows.references, 2);
    assert.deepEqual([now.part, now.offers.sample, now.offers.looks.keys], ['rest', null, ['look:The Father']], 'who comes later waits');
    assert.equal(now.looks.find(({ name }) => name === 'The envelope').agreed, true);
    assert.deepEqual([now.offers.old, now.list.filter(({ state }) => state !== 'made')], [null, []], 'nothing of it is out of date');
    // nobody drawn yet: everybody and the thing, as ever
    const other = await h.project({ zh: false, film: true, heard: false });
    const before = await other.now();
    assert.equal(kinds(before).late, 0);
    assert.ok(before.offers.looks.keys.includes('look:The envelope') && before.offers.sample.blocked === 'looks');
  },
);
