/**
 * What a person has paid for stays theirs, whatever they or the assistant change afterwards: films, pictures, voices said again, parts chosen by
 * hand, sounds. One small story that has all of it; every test changes it in another way and puts it back.   pominis/dev/test.sh kept
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { harness, pause, until } from './harness.mjs';
import { check } from '../../../plugins/story/plan.mjs';
import { changePictureOps, inverseOf, lineOps, newLinesOps, removeLineOps } from '../../../plugins/story/test/parts.mjs';

const Z = 'zh-CN';
const LONG = '何姐：三年前那个雨夜，我丈夫站在路边等一辆车，等了很久很久。';
let h;
let p;
let key;
let base;
let take;
let whole;
const bills = () => h.service.bills.length;
const story = () => p.read('story/story.json');
const clip = (id) => story().studio.clips[id];
const plan = (change, id = 's1') => {
  const one = p.read(`story/pictures/${id}.json`);
  change(one);
  p.put(`story/pictures/${id}.json`, one);
};
const api = (path, body) => h.call(`plugins/story/projects/${p.id}/${path}`, body);
const kept = () => p.read('.openfilm/story-kept.json');
/** What the page does. */
const apply = async (ops) => {
  const { revision } = await api('story');
  const said = await api('story/apply', { expectedRevision: revision, operations: ops });
  assert.ok(!said.refused && !said.error, JSON.stringify(said));
};
/** What an assistant does: it writes the file and checks. */
const write = async (change) => {
  const one = story();
  change(one);
  p.put('story/story.json', one);
  return checked();
};
const checked = async () => {
  const { lines } = await check(p.folder);
  await p.at('arrange', {}, key);
  return lines;
};
const lines =
  (change, id = 's1') =>
  (one) => {
    one.nodes[id].text = change(one.nodes[id].text.split('\n')).join('\n');
  };
const settle = async () => {
  for (let n = 0; n < 2; n += 1) {
    await p.now();
    await pause(60);
  }
  return p.now();
};
const name = (path) =>
  path
    .split('/')
    .pop()
    .replace(/-moves.*/, '')
    .split('-')
    .slice(0, 2)
    .join('-');
/** Where every film is: "s1.4 of s1-p4: s1-4" is the film ordered at the fourth picture of s1, there again. */
const films = () =>
  Object.entries(story().studio.clips)
    .flatMap(([id, one]) =>
      (one.pictures ?? []).flatMap((view, n) => (view.video ? [`${id}.${n + 1} ${name(view.item)}: ${name(view.video)}`] : [])),
    )
    .sort();
const ALL = ['s1.1 s1-p1: s1-1', 's1.4 s1-p4: s1-4', 's1.8 s1-p1: s1-8', 's4.7 s4-p6: s4-7'];
const takes = () =>
  Object.values(story().studio.clips).some((one) => Object.values(one.voices ?? {}).some((said) => Object.values(said).includes(take)));

before(async () => {
  h = await harness({ sound: 'elevenlabs' });
  h.service.control({ plain: true });
  p = await h.project();
  key = h.studio.agentKey;
  await p.begun();
  await p.press('all');
  await p.done('all');
  await apply(changePictureOps(story(), 's4', 1, { area: [0.1, 0.1, 0.7] })); // a part chosen by hand
  const wanted = [
    ['s1', 1, '她抬头'],
    ['s1', 8, '她转身'],
    ['s1', 4, '门开了'],
    ['s4', 7, '车过来'],
  ];
  const made = await Promise.all(
    wanted.map(([scene, picture, how]) =>
      p.film(story().studio.clips[scene].pictures[picture - 1].item, how, { out: `${scene}-${picture}-moves`, alone: true }),
    ),
  );
  for (const [n, [scene, picture]] of wanted.entries()) await apply(changePictureOps(story(), scene, picture - 1, { video: made[n] }));
  const { voices } = await p.at('');
  await p.at('speak', { scene: 's1', line: 5, voice: voices[0].id });
  take = await until(async () => Object.entries((await p.at('')).lines).find(([, one]) => one.state === 'made')?.[0]);
  await apply([{ op: 'setVoice', node: 's1', language: Z, words: '何姐：看完再出去。', item: take }]);
  await p.at('redrawn', { node: take });
  await settle();
  base = join(p.folder, '../base');
  cpSync(join(p.folder, 'story'), join(base, 'story'), { recursive: true });
  cpSync(join(p.folder, '.openfilm/story-kept.json'), join(base, 'kept.json'));
  whole = JSON.stringify(story().studio.clips);
});
after(async () => {
  await h.close();
});
beforeEach(async () => {
  rmSync(join(p.folder, 'story'), { recursive: true, force: true });
  cpSync(join(base, 'story'), join(p.folder, 'story'), { recursive: true });
  cpSync(join(base, 'kept.json'), join(p.folder, '.openfilm/story-kept.json'));
  await settle();
  assert.deepEqual(films(), ALL);
  assert.ok(takes());
  h.service.bills.length = 0;
});

test('other words in a line, by the person or the assistant: every film stays, what stands at the changed line is marked, and one press says that it fits', async () => {
  await apply(lineOps(story(), 's1', 7, LONG));
  let at = await settle();
  assert.deepEqual(films(), ALL);
  assert.deepEqual(at.unfit, [], 'half of the words are the same: nothing is said');
  await apply(lineOps(story(), 's1', 7, '何姐：您先坐下，我慢慢说给您听。'));
  at = await settle();
  assert.deepEqual(films(), ALL);
  assert.deepEqual(
    at.unfit.map((one) => [one.scene, one.number, Boolean(one.film), one.said]),
    [['s1', 8, true, '何姐：三年前那个雨夜，我丈夫在路边等车。']],
  );
  at = await p.at('fits', { scene: 's1', picture: 8 });
  assert.deepEqual(at.unfit, []);
  assert.deepEqual((await settle()).unfit, []);
  assert.equal((await p.at('fits', { scene: 's1', picture: 8 }, key)).status, 403);
  const said = await write(lines((all) => all.map((one, n) => (n === 3 ? '（窗外的雨忽然停了，街上一辆车也没有。）' : one))));
  assert.deepEqual(films(), ALL);
  assert.equal(said.length > 0, true);
  assert.deepEqual(
    (await settle()).unfit.map((one) => [one.number, Boolean(one.film)]),
    [[4, true]],
  );
  assert.equal(bills(), 0);
});
test('lines that change places, come or go: a film stays with its picture, a voice goes with its words; one taken out by hand is still to be had, and undo brings all of it back', async () => {
  await write(
    lines((all) => {
      [all[4], all[6]] = [all[6], all[4]];
      return all;
    }),
  );
  assert.deepEqual(films(), ALL);
  assert.deepEqual(
    (await settle()).sound.lines.filter((one) => one.scene === 's1'),
    [],
  );
  await write((one) => {
    lines((all) => all.slice(0, -2))(one);
  });
  plan((one) => {
    one.views = one.views.filter((view) => view.line <= 9);
  });
  await checked();
  assert.deepEqual(films(), ALL);
  await apply(newLinesOps(story(), 's1', 2, ['林夏：谁？']));
  await settle();
  assert.equal(films().filter((one) => one.startsWith('s1')).length, 3);
  const was = story();
  const [first] = ['s1.5'];
  const ops = removeLineOps(was, 's1', 5);
  await apply(ops);
  const at = await settle();
  assert.ok(!films().some((one) => one.startsWith(first)), 'its picture went with it');
  const item = 'assets/image/';
  const film = Object.entries(at.films).find(([picture]) => picture.startsWith(`${item}s1-p4-`));
  assert.equal(film[1].length, 1, 'and it is offered at that picture, for nothing');
  await apply(inverseOf(was, ops).inverse);
  await settle();
  assert.deepEqual(story().studio.clips.s1.pictures, was.studio.clips.s1.pictures);
  assert.equal(bills(), 0);
});
test('a scene made two, and one that is written anew without what stood in it: films, parts chosen by hand, a line said again and sounds are in their places', async () => {
  await write((one) => {
    const all = one.nodes.s1.text.split('\n');
    one.nodes.s1b = { kind: 'scene', title: '后半', text: all.slice(5).join('\n'), next: one.nodes.s1.next };
    one.nodes.s1.text = all.slice(0, 5).join('\n');
    one.nodes.s1.next = 's1b';
    one.studio.clips.s1.pictures = one.studio.clips.s1.pictures.filter((view) => (view.from ?? 1) <= 5);
    const views = p.read('story/pictures/s1.json').views;
    plan((two) => {
      two.views = two.views.filter((view) => view.line <= 5);
    });
    p.put('story/pictures/s1b.json', {
      pictures: [],
      views: views.filter((view) => view.line > 5).map((view) => ({ ...view, line: view.line - 5, show: `s1.${view.show}` })),
    });
    const sound = p.read('story/sound.json');
    sound.scenes.s1b = { ...sound.scenes.s1, sounds: [] };
    p.put('story/sound.json', sound);
  });
  await settle();
  assert.deepEqual(films(), ['s1.1 s1-p1: s1-1', 's1.4 s1-p4: s1-4', 's1b.3 s1-p1: s1-8', 's4.7 s4-p6: s4-7']);
  assert.equal(Object.keys(clip('s1b').voices[Z]).length, 4, 'and the voices of its lines');
  rmSync(join(p.folder, 'story'), { recursive: true, force: true });
  cpSync(join(base, 'story'), join(p.folder, 'story'), { recursive: true });
  cpSync(join(base, 'kept.json'), join(p.folder, '.openfilm/story-kept.json'));
  await settle();
  await write((one) => {
    one.studio = { clips: {}, layout: {}, playtest: { routes: {} } };
  });
  await settle();
  await settle();
  assert.deepEqual(films(), ALL);
  assert.ok(takes());
  const now = story().studio.clips;
  for (const [id, one] of Object.entries(JSON.parse(whole))) {
    assert.deepEqual(now[id].pictures, one.pictures, id);
    assert.deepEqual(now[id].sounds, one.sounds, id);
    assert.deepEqual(
      Object.entries(now[id].voices ?? {}).map(([tag, all]) => [tag, Object.entries(all).sort()]),
      Object.entries(one.voices ?? {}).map(([tag, all]) => [tag, Object.entries(all).sort()]),
      id,
    );
  }
  assert.equal(bills(), 0);
});
test('what a person takes away stays away: the pictures of a scene, a movement, a voice', async () => {
  await apply([{ op: 'setPictures', node: 's4', pictures: null }]);
  await settle();
  assert.equal(clip('s4').pictures, undefined);
  await apply(changePictureOps(story(), 's1', 0, { video: undefined }));
  await apply([{ op: 'setVoice', node: 's1', language: Z, words: '何姐：看完再出去。', item: null }]);
  await settle();
  await apply(lineOps(story(), 's1', 7, LONG));
  await settle();
  assert.deepEqual(films(), ['s1.4 s1-p4: s1-4', 's1.8 s1-p1: s1-8']);
  assert.equal(takes(), false);
  assert.deepEqual(kept().emptied, ['s4']);
  const { films: there } = await p.now();
  assert.equal(there[clip('s1').pictures[0].item].length, 2, 'both of that picture are offered at it');
});
test('the assistant looks at what moves: three pictures of it beside its line, and one that is wrong stands still again for nothing and is not lost', async () => {
  const { sheet } = await import('../../../plugins/story/actions.mjs');
  process.env.OPENFILM_HOME = join(h.root, 'home');
  const said = (await sheet({ scene: 's1' }, { project: p.folder, say: () => {} })).lines.join('\n');
  assert.match(said, /- 4(?:, closer)?, moves: three pictures, how it begins, its middle, how it ends: line 4/);
  assert.doesNotMatch(said, /- 2[^\n]*moves:/);
  assert.match(said, /A view that moves stands there three times[\s\S]*pominis story still s1 NUMBER/);
  assert.equal(
    (await sheet({ scene: 's5' }, { project: p.folder, say: () => {} })).lines.join('\n').includes('three times'),
    false,
    'nothing about movement where nothing moves',
  );
  const file = join(p.folder, '.openfilm/faces/s1-seen.jpg');
  const [w, height] = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file])
    .stdout.toString()
    .trim()
    .split(',')
    .map(Number);
  assert.ok(w <= 1700 && height > 1200, `${w}x${height}`);
  const views = clip('s1').pictures.length + 3 * 2;
  assert.ok(views > 18 && height < 1700, 'three films, two pictures more for each: four rows');
  assert.equal((await p.at('still', { scene: 's1', picture: 8 }, key)).status, 200);
  assert.deepEqual(
    films(),
    ALL.filter((one) => !one.startsWith('s1.8')),
  );
  await write(lines((all) => all.map((one, n) => (n === 6 ? LONG : one))));
  await settle();
  assert.deepEqual(
    films(),
    ALL.filter((one) => !one.startsWith('s1.8')),
    'and it stays so',
  );
  const at = await p.now();
  assert.equal(at.films[clip('s1').pictures[0].item].length, 2);
  assert.equal(bills(), 0);
});
test('another plan: views that move, a picture that goes and comes back, one that is drawn anew and then is as before; nothing is drawn or filmed twice', async () => {
  plan((one) => {
    one.views[3].at = 0.4;
    one.views[7].close = 'top';
  });
  await checked();
  assert.deepEqual(films(), ALL);
  const was = p.read('story/pictures/s1.json');
  plan((one) => {
    one.views = one.views.filter((view) => view.show !== '4');
    one.pictures = one.pictures.filter((view) => view.id !== '4');
  });
  await checked();
  assert.deepEqual(films(), ['s1.1 s1-p1: s1-1', 's1.6 s1-p1: s1-8', 's4.7 s4-p6: s4-7']);
  p.put('story/pictures/s1.json', was);
  await checked();
  assert.deepEqual(films(), ALL);
  assert.equal(bills(), 0);
  plan((one) => {
    one.pictures[3].prompt += '，她没有笑';
  });
  await checked();
  assert.deepEqual(films(), ALL, 'the old picture stands until there is a new one');
  assert.equal((await p.now()).offers.old.moving, 1, 'the button says that it will stand still');
  await p.press('old');
  await p.done('old');
  assert.deepEqual(
    films(),
    ALL.filter((one) => !one.startsWith('s1.4')),
    'what moved was the old picture: the new one is seen',
  );
  assert.equal(bills(), 1);
  p.put('story/pictures/s1.json', was);
  await checked();
  await settle();
  assert.deepEqual(films(), ALL, 'and as before it moves as before');
  assert.equal(bills(), 1);
});
test('a scene added to a finished story that shows its pictures again: what moves there moves here, once; taken away here it stays away here, and the other scenes are as they were', async () => {
  const was = JSON.stringify(clip('s1'));
  const views = [
    { line: 1, show: 's1.1' },
    { line: 2, show: 's4.6' },
    { line: 3, show: 's1.1', close: 'top' },
    { line: 4, show: 's1.2' },
  ];
  const sound = p.read('story/sound.json');
  sound.scenes.s91 = { music: 'silence' };
  p.put('story/sound.json', sound);
  p.put('story/pictures/s91.json', { way: 'c1.z', pictures: [], views });
  await write((one) => {
    one.nodes.s91 = {
      kind: 'scene',
      title: '新的一场',
      text: '（她站起来。）\n（轮子声停了。）\n（她没有回头。）\n（灯灭了。）',
      next: 'e1',
    };
    one.nodes.c1.options.push({ id: 'z', label: '如果她自己走出去', to: 's91' });
  });
  await settle();
  const here = () => films().filter((one) => one.startsWith('s91'));
  assert.equal(clip('s91').pictures.length, 4);
  assert.deepEqual(here(), ['s91.1 s1-p1: s1-1', 's91.2 s4-p6: s4-7']);
  await write(lines((all) => ['（她一个人慢慢地站起来，扶着椅子。）', ...all.slice(1)], 's91'));
  assert.equal(here().length, 2);
  await apply(changePictureOps(story(), 's91', 0, { video: undefined }));
  await settle();
  plan((one) => {
    one.views[3].close = 'top';
  }, 's91');
  await checked();
  await settle();
  assert.deepEqual(here(), ['s91.2 s4-p6: s4-7']);
  assert.equal(JSON.stringify(clip('s1')), was);
  assert.equal(bills(), 0);
});
test('a scene somebody has cut in 剪辑 and lays out anew: what they had is kept whole in the history of the project, as is the old story', async () => {
  const film = join(p.folder, 'timelines/s1/film.html');
  assert.equal((await api('scenes/s1/cut', { title: 'x' })).made, true);
  const cut = readFileSync(film, 'utf8').replace('</body>', '<!-- mine --></body>');
  writeFileSync(film, cut);
  await api('scenes/s1/cut', { title: 'x', anew: true });
  assert.doesNotMatch(readFileSync(film, 'utf8'), /mine/);
  const git = (...args) => spawnSync('git', ['--git-dir', join(p.folder, '.openfilm/history'), ...args]).stdout.toString();
  const ref = git('for-each-ref', '--format=%(refname)', 'refs/openfilm/merges').trim().split('\n').at(-1);
  assert.equal(git('show', `${ref}:s1 film.html`), cut);
  const outline = p.read('story/outline.json');
  delete outline.agreed;
  p.put('story/outline.json', outline);
  const was = readFileSync(join(p.folder, 'story/story.json'), 'utf8');
  await api('story/agree', {});
  const last = git('for-each-ref', '--format=%(refname)', 'refs/openfilm/merges').trim().split('\n').at(-1);
  assert.equal(git('show', `${last}:story.json`), was);
  assert.match(git('show', `${last}:pictures s1.json`), /views/);
});
test('another outline: the old story is kept whole as a version, its pictures are not taken for the new scenes, people, voices and music stay; somebody with another name has their face, their voice and their pictures', async () => {
  const names = (one) => JSON.parse(JSON.stringify(one).replaceAll('何姐', '何阿姨'));
  await write((one) => {
    for (const node of Object.values(one.nodes)) if (node.text) node.text = names(node.text);
    one.studio.clips = JSON.parse(whole);
  });
  for (const file of [
    'story/looks.json',
    'story/outline.json',
    ...['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'].map((id) => `story/pictures/${id}.json`),
  ])
    p.put(file, names(p.read(file)));
  let at = await settle();
  at = await settle();
  const her = at.looks.find((one) => one.name === '何阿姨');
  assert.ok(her.picture && her.agreed);
  assert.equal(at.offers.old, null);
  assert.equal(at.offers.looks, null);
  assert.ok(at.list.every((one) => one.state === 'made'));
  assert.equal(at.sound.speakers.find((one) => one.name === '何阿姨').voices[0].agreed, true);
  assert.deepEqual(films(), ALL);
  const outline = p.read('story/outline.json');
  delete outline.agreed;
  outline.title = '另一个';
  p.put('story/outline.json', outline);
  assert.equal((await api('story/agree', {})).status, 200);
  await write((one) => {
    for (const node of Object.values(one.nodes))
      if (node.kind === 'scene') node.text = '（海边。）\n林夏：今天没有风。\n周叙：会来的。\n（浪打上来。）';
  });
  await settle();
  assert.deepEqual(films(), []);
  assert.ok(Object.values(story().studio.clips).every((one) => !one.pictures));
  assert.equal(existsSync(join(p.folder, 'story/pictures/s1.json')), false);
  at = await p.now();
  assert.equal(at.agreed, true);
  assert.ok(at.sound.wrong, 'which scene plays what is to be said anew');
  assert.ok(Object.keys(p.read('story/sound.json').music).length);
  assert.equal(bills(), 0);
});

test('a new name that comes into one file after another, in whatever order, with the Studio looking on in between: the face, the voice and the pictures are there at the end, and nothing is to be paid', async () => {
  const names = (one) => JSON.parse(JSON.stringify(one).replaceAll('何姐', '何阿姨'));
  const plans = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'].map((id) => `story/pictures/${id}.json`);
  const steps = {
    text: () =>
      write((one) => {
        for (const node of Object.values(one.nodes)) if (node.text) node.text = names(node.text);
      }),
    looks: () => {
      p.put('story/looks.json', names(p.read('story/looks.json')));
      return checked();
    },
    outline: () => {
      p.put('story/outline.json', names(p.read('story/outline.json')));
      return checked();
    },
    plans: () => {
      for (const file of plans) p.put(file, names(p.read(file)));
      return checked();
    },
  };
  for (const order of [
    ['text', 'looks', 'outline', 'plans'],
    ['looks', 'text', 'plans', 'outline'],
    ['plans', 'outline', 'text', 'looks'],
    ['outline', 'plans', 'looks', 'text'],
  ]) {
    rmSync(join(p.folder, 'story'), { recursive: true, force: true });
    cpSync(join(base, 'story'), join(p.folder, 'story'), { recursive: true });
    cpSync(join(base, 'kept.json'), join(p.folder, '.openfilm/story-kept.json'));
    const { offers } = await settle();
    for (const step of order) {
      await steps[step]();
      await settle();
    }
    const at = await settle();
    const how = order.join(', ');
    const her = at.looks.find((one) => one.name === '何阿姨');
    assert.ok(her?.picture && her.agreed, `${how}: her face`);
    assert.equal(at.sound.speakers.find((one) => one.name === '何阿姨')?.voices[0].agreed, true, `${how}: her voice`);
    assert.ok(
      at.list.every((one) => one.state === 'made'),
      `${how}: ${at.list.filter((one) => one.state !== 'made').map((one) => one.key ?? one.scene)}`,
    );
    assert.deepEqual(at.offers, offers, `${how}: nothing new is offered for money`);
    assert.deepEqual(films(), ALL, how);
  }
  assert.equal(bills(), 0);
});
