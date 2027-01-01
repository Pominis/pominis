/** pominis/dev/sandbox.sh run node --test plugins/story/test/kinds.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { OUTLINE, STORY, agree, check, findings, parse, progress, storyOf } from '../plan.mjs';
import { LOOKS, planFile, standing, viewsOf } from '../pictures.mjs';
import { applyOps, createPlayback, openStory, stepPlayback, validateStory } from '../core.mjs';
import { asksOf, faceOps, kindFindings, readTaps, spotIn, tapOps, thingOf } from '../kinds.mjs';
import { looksFor, outlineFor, planFor, textOf, wanted } from '../../../pominis/dev/stand-in/stories.mjs';

const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const put = async (root, file, value) => {
  await mkdir(dirname(join(root, file)), { recursive: true });
  await writeFile(join(root, file), JSON.stringify(value));
};
const codes = (outline) => findings(storyOf(outline), { outline, length: outline.length }).map((one) => one.code);

test('the example of the skill says shorter what the format has: something that is tapped, a silence, who writes afterwards', () => {
  const outline = outlineFor(false);
  assert.deepEqual(codes(outline), []);
  const story = storyOf(outline);
  const opened = openStory(story);
  assert.ok(opened.ok);
  assert.deepEqual(
    validateStory(opened.story).filter((one) => one.level === 'error'),
    [],
  );
  assert.equal(thingOf(story.nodes.c4.options[0]), 'the envelope');
  assert.equal(story.nodes.c4.options[0].on, undefined);
  assert.deepEqual(story.nodes.c4.timeout, { to: 's11' });
  assert.equal(story.nodes.e3.after, 'e3_m');
  const { kind, config, outcomes, fallback } = story.nodes.e3_m;
  assert.deepEqual(
    [kind, config.character, config.replies.map((one) => one.id), Object.keys(outcomes), fallback],
    [
      'std.message',
      'The Girl',
      ['a', 'b'],
      ['a', 'b'],
      { outcome: 'a', text: 'The Girl: There is a piano at the new school. One note is dead.' },
    ],
  );
  assert.equal(story.nodes.e3.message, undefined);
});
test('a story that has none of the kinds is told nothing about them', () => {
  const outline = outlineFor(true);
  outline.nodes.c3.options.forEach((one) => {
    delete one.on;
  });
  delete outline.nodes.e3.remarks;
  delete outline.nodes.e3.message;
  assert.deepEqual(codes(outline), []);
  assert.deepEqual(kindFindings(storyOf(outline)), []);
  assert.deepEqual(asksOf(storyOf(outline), 's7')[0].on, []);
});
test('what does not work is named: too much to read in three seconds, no way for who was late, a silence that is none, a lock without its reason, somebody who is nobody', () => {
  const broken = (change) => {
    const one = outlineFor(false);
    change(one.nodes);
    return codes(one).filter((code) => !['craft_big', 'craft_small'].includes(code));
  };
  const quick = (nodes) => {
    nodes.c4.timer = 3;
    delete nodes.c4.prompt;
    nodes.c4.options[0].label = 'Hold it';
  };
  assert.deepEqual(broken(quick), []);
  assert.deepEqual(
    broken((nodes) => {
      quick(nodes);
      nodes.c4.prompt = 'He has bent down over the strings, and now he asks you whose money it is.';
    }),
    ['craft_quick'],
  );
  assert.deepEqual(
    broken((nodes) => {
      quick(nodes);
      delete nodes.c4.timeout;
      nodes.c4.default = 'a';
      nodes.c4.options.push({ id: 'b', label: 'Wait', to: 's11' });
    }),
    ['craft_late'],
  );
  assert.deepEqual(
    broken((nodes) => {
      nodes.c4.options.push({ id: 'b', label: 'Look at the girl', to: 's11' });
    }),
    ['craft_silent'],
  );
  assert.deepEqual(
    broken((nodes) => {
      nodes.c3.options.push({ id: 'c', label: 'Give it to the girl', to: 's8', if: { picked: 'c1.b' }, otherwise: 'locked' });
    }).filter((one) => one !== 'craft_same'),
    ['craft_locked'],
  );
  assert.deepEqual(
    broken((nodes) => {
      nodes.e1.remarks[0].by = 'The Neighbour';
    }),
    ['craft_who'],
  );
  assert.deepEqual(
    broken((nodes) => {
      nodes.e3.message.replies = [];
    }),
    ['craft_message'],
  );
  assert.deepEqual(
    broken((nodes) => {
      nodes.c4.timeout.to = 'e4';
    }).filter((one) => one !== 'never_shown'),
    ['craft_played'],
  );
});

const lines = [{ line: 1, seconds: 3, who: '', whole: '(The door shuts.)' }];
test('something that is tapped is in the picture, in the words of the story, large enough and not under the words', () => {
  const ask = (timer = null) => [
    {
      id: 'c2',
      prompt: 'She has gone.',
      timer,
      late: timer !== null,
      options: 0,
      on: [
        { key: 'c2.a', id: 'a', label: 'Feel', thing: 'the coat' },
        { key: 'c2.b', id: 'b', label: 'Open', thing: '那个抽屉' },
      ],
    },
  ];
  const how = { last: '@The hall. At the left a Coat on its hook, at the right 一只抽屉', top: 0.7 };
  const said = (taps, asks = ask(), more = {}) => readTaps(taps, asks, { ...how, ...more });
  const good = { a: [0.28, 0.4, 0.34], b: [0.72, 0.5, 0.3] };
  assert.deepEqual(said(good).wrong, []);
  assert.deepEqual(Object.keys(said(good).taps), ['c2.a', 'c2.b']);
  assert.deepEqual(said({ 'c2.a': good.a, b: good.b }).wrong, []);
  const wrong = (taps, asks, more) => said({ ...good, ...taps }, asks, more).wrong.join('\n');
  assert.match(wrong({}, ask(), { last: '@The hall, a coat' }), /tap 那个抽屉, and the last picture does not have it/);
  assert.match(wrong({ a: [0.3, 0.4, 0.06] }), /as small as a coin/);
  assert.equal(wrong({ a: [0.3, 0.4, 0.2] }), '');
  assert.match(wrong({ a: [0.3, 0.4, 0.2] }, ask(3)), /3 seconds to find and tap it/);
  assert.match(wrong({ a: [0.3, 0.8, 0.3] }), /the question covers the picture/);
  assert.match(wrong({ a: [0.3, 0.05, 0.3] }), /upper edge/);
  assert.match(wrong({ a: [0.05, 0.4, 0.3] }), /cuts the sides off/);
  assert.match(wrong({ a: [0.65, 0.48, 0.3] }), /so near each other/);
  assert.match(wrong({ z: [0.5, 0.4, 0.3] }), /"z" is no option/);
  assert.match(wrong({ a: [30, 40, 20] }), /three numbers/);
  assert.deepEqual(
    said({ a: good.a }).open.map((one) => one.key),
    ['c2.b'],
  );
});
test('a button stands on its thing, never on a face, and under the chin of a person', () => {
  const face = { x: 0.4, y: 0.2, w: 0.24, h: 0.2, eyes: [0.5, 0.28], mouth: [0.5, 0.36], sure: 0.95 };
  assert.deepEqual(spotIn({ at: [0.3, 0.45] }), [0.3, 0.45]);
  assert.deepEqual(spotIn({ at: [0.3, 0.9], top: 0.6 }), [0.3, 0.55]);
  const [, under] = spotIn({ at: [0.5, 0.3], faces: [face], person: true, top: 0.75 });
  assert.ok(under > 0.4 && under < 0.55, String(under));
  const beside = spotIn({ at: [0.52, 0.3], faces: [face], top: 0.75 });
  assert.ok(beside[1] - 0.05 > 0.39 || beside[1] + 0.05 < 0.21, beside.join());
  assert.deepEqual(spotIn({ at: [0.5, 0.5], area: [0.25, 0.25, 0.5] }), [0.5, 0.5]);
  assert.equal(spotIn({ at: [0.1, 0.5], area: [0.25, 0.25, 0.5] }), null);
});

/** The stand-in's story planned, the taps in its plan of the scene before them. */
async function planned(zh) {
  const root = await mkdtemp(join(tmpdir(), 'kinds-'));
  await put(root, OUTLINE, outlineFor(zh));
  await agree(root);
  const story = await read(root, STORY);
  for (const id of Object.keys(story.nodes)) if (story.nodes[id].kind === 'scene') story.nodes[id].text = textOf(zh, id);
  await put(root, STORY, story);
  await put(root, LOOKS, looksFor(zh));
  for (let n = 0; n < 2; n += 1) {
    const { lines: printed } = await check(root);
    for (const one of wanted(printed.join('\n'))) await put(root, planFile(one.scene), planFor(zh, one));
    if (n === 0) {
      const at = await progress(root);
      await put(root, 'story/cast.json', {
        people: Object.fromEntries(at.about.looks.map((one) => [one.name, { picture: 'face.png', agreed: true, words: '' }])),
      });
      await writeFile(join(root, 'face.png'), 'x');
      await put(root, 'story/sound.json', {
        music: {},
        sounds: {},
        scenes: Object.fromEntries(at.story.scenes.map((id) => [id, { music: 'silence' }])),
      });
    }
  }
  return root;
}
test('who plans a scene is told what one taps after it, and a plan that does not say where is not drawn', async () => {
  const root = await planned(true);
  let at = await progress(root);
  assert.deepEqual(at.about.plans.s7.wrong, []);
  assert.deepEqual(
    Object.values(at.about.plans.s7.taps).map((one) => one.thing),
    ['托盘', '那封信'],
  );
  assert.equal(Object.keys(at.about.plans.s1.taps).length, 0);
  const plan = await read(root, planFile('s7'));
  await put(root, planFile('s7'), { ...plan, taps: { a: plan.taps.a } });
  assert.match((await check(root)).lines.join('\n'), /story\/pictures\/s7\.json: After it one taps 那封信 \(option b, "站起来念"\)/);
  const bare = structuredClone(plan);
  bare.pictures.at(-1).prompt = '近景：@宴会厅，没有人，一张桌子';
  await put(root, planFile('s7'), bare);
  assert.match((await check(root)).lines.join('\n'), /tap 托盘, and the last picture does not have it/);
  await put(root, planFile('s7'), plan);
  at = await progress(root);
  assert.deepEqual(at.about.plans.s7.wrong, []);
});
test('the buttons go onto their things once the picture is there; one that somebody has dragged, or put back into the list, stays', async () => {
  const root = await planned(true);
  let at = await progress(root);
  const last = at.about.plans.s7.views.at(-1).show;
  const item = at.about.pictures.get(`s7.${last}`).item;
  const story = structuredClone(at.held);
  story.studio.clips.s7 = { pictures: [{ item }] };
  await put(root, 'story/cast.json', { ...(await read(root, 'story/cast.json')), placed: { s7: standing([{ item }]) } });
  const ops = (about, held) => tapOps(about, held, (scene) => viewsOf(about, held, scene));
  const seen = async (change = () => {}) => {
    change(story);
    await put(root, STORY, story);
    at = await progress(root);
    return ops(at.about, at.held);
  };
  assert.deepEqual((await seen()).operations, [], 'nothing before it is drawn');
  await put(root, item, 'x');
  let { operations, marks } = await seen();
  assert.deepEqual(
    operations.map((one) => [one.node, one.option, one.value]),
    [
      ['c3', 'a', [0.28, 0.32]],
      ['c3', 'b', [0.72, 0.32]],
    ],
  );
  const next = applyOps(story, operations);
  assert.ok(next.ok, JSON.stringify(next));
  assert.deepEqual(next.story.nodes.c3.options[0].place, [0.28, 0.32]);
  Object.assign(story, structuredClone(next.story));
  const cast = await read(root, 'story/cast.json');
  await put(root, 'story/cast.json', { ...cast, taps: marks });
  assert.deepEqual((await seen()).operations, []);
  assert.deepEqual(
    (
      await seen((one) => {
        one.nodes.c3.options[0].place = [0.5, 0.6];
        delete one.nodes.c3.options[1].place;
      })
    ).operations,
    [],
    "both are somebody's",
  );
  assert.deepEqual(
    (
      await seen((one) => {
        one.nodes.c3.options[0].place = [0.28, 0.32];
        one.nodes.c3.options[1].place = [0.72, 0.32];
        delete one.nodes.c3.options[1].x;
      })
    ).operations,
    [{ op: 'setField', node: 'c3', option: 'b', field: 'place', value: null }],
    'it is on nothing any more',
  );
  const plan = await read(root, planFile('s7'));
  plan.taps.a = [0.4, 0.45, 0.3];
  await put(root, planFile('s7'), plan);
  assert.deepEqual(
    (
      await seen((one) => {
        one.nodes.c3.options[1].x = { on: '那封信' };
      })
    ).operations.map((one) => [one.option, one.value]),
    [['a', [0.4, 0.45]]],
    'other numbers in the plan',
  );
});
test('two scenes that lead to one choice end on one picture, or have the thing at the same place', async () => {
  const root = await planned(true);
  const story = await read(root, STORY);
  story.nodes.s4.next = 'c3';
  story.nodes.s3.next = 's7';
  await put(root, STORY, story);
  const p4 = await read(root, planFile('s4'));
  const p7 = await read(root, planFile('s7'));
  const last = p7.views.at(-1).show;
  const wrong = async (plan) => {
    await put(root, planFile('s4'), plan);
    return (await progress(root)).about.plans.s4.wrong.join('\n');
  };
  const end = Math.max(...p4.views.map((one) => one.line));
  assert.match(await wrong(p4), /After it one taps 托盘/);
  const same = { ...p4, views: [...p4.views.filter((one) => one.line < end), { line: end, show: `s7.${last}` }] };
  const used = new Set(same.views.map((one) => one.show));
  same.pictures = same.pictures.filter(
    (one) => used.has(one.id) || same.pictures.some((other) => other.like === one.id && used.has(other.id)),
  );
  assert.equal(await wrong(same), '');
  assert.match(await wrong({ ...same, taps: { a: [0.5, 0.5, 0.3], b: [0.72, 0.32, 0.34] } }), /the button has one place/);
});
test('who writes afterwards has their face, from a picture that shows nobody else', () => {
  const seen = { 'a.png': { faces: [{ x: 0.3, y: 0.2, w: 0.3, h: 0.24, eyes: [0.45, 0.3], mouth: [0.45, 0.4], sure: 0.95 }] } };
  const picture = (now, shows) => ({ now, shows });
  const about = {
    looks: [
      { name: '何姐', kind: 'person' },
      { name: '林夏', kind: 'person' },
      { name: '大厅', kind: 'place' },
    ],
    seen: { ...seen, 'b.png': seen['a.png'] },
    pictures: new Map([
      ['1', picture('b.png', ['何姐', '林夏'])],
      ['2', picture('a.png', ['何姐', '大厅'])],
    ]),
  };
  const story = storyOf(outlineFor(true));
  const [op] = faceOps(about, story);
  assert.deepEqual([op.node, op.pictures[0].item, op.pictures[0].area.length], ['e3_m', 'a.png', 3]);
  const next = applyOps(openStory(story).story, [op]);
  assert.ok(next.ok, JSON.stringify(next));
  assert.deepEqual(faceOps(about, next.story), [], 'one that is there stays');
});
test('played: in time, too late, silent, locked, broken off; what comes back depends on it', () => {
  const scene = (title, next) => ({ kind: 'scene', title, text: '（天黑了。）', next });
  const story = {
    format: 'pominis.story',
    formatVersion: 3,
    episode: { title: 't', aspect: '9:16' },
    languages: { default: 'zh-CN' },
    start: 's1',
    studio: { clips: {}, layout: {}, playtest: { routes: {} } },
    nodes: {
      s1: scene('灯', 'c1'),
      c1: { kind: 'choice', timer: 3, timeout: { to: 's3' }, options: [{ id: 'a', label: '接住', to: 's2', x: { on: '灯' } }] },
      s2: scene('接住了', 'c2'),
      s3: scene('碎了', 'c2'),
      c2: {
        kind: 'choice',
        prompt: '谁？',
        timer: 6,
        timeout: { to: 's5' },
        options: [
          { id: 'a', label: '我。', to: 's4' },
          { id: 'b', label: '把灯给他看', to: 's6', if: { picked: 'c1.a' }, otherwise: 'locked', lockedText: '灯碎了' },
        ],
      },
      s4: scene('a', 'e1'),
      s5: scene('b', 'e2'),
      s6: scene('c', 'e2'),
      e1: { kind: 'ending', title: '暗', setback: true },
      e2: {
        kind: 'ending',
        title: '亮',
        remarks: [
          { by: '他', text: '你接住了。', if: { picked: 'c1.a' } },
          { by: '他', text: '我听见它碎了。', if: { picked: 'c1.timeout' } },
        ],
      },
    },
  };
  const opened = openStory(story);
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  assert.deepEqual(
    validateStory(opened.story).filter((one) => one.level === 'error'),
    [],
  );
  const run = (...steps) => {
    let now = stepPlayback(createPlayback(story, {}, {}), { type: 'restart' }).state;
    for (const one of steps) {
      now = stepPlayback(now, { type: 'next' }).state;
      if (typeof one === 'number') now = stepPlayback(now, { type: 'tick', dt: one }).state;
      else {
        now = stepPlayback(now, { type: 'tick', dt: 0.5 }).state;
        now = stepPlayback(now, { type: 'pick', optionId: one }).state;
      }
    }
    return now;
  };
  const locked = (now) => stepPlayback(now, { type: 'next' }).state.choice.options.map((one) => one.locked);
  assert.deepEqual(locked(run('a')), [false, false]);
  assert.deepEqual(locked(run(3.1)), [false, true]);
  const said = (now) => {
    const end = stepPlayback(now, { type: 'next' }).state.ending;
    return [end.title, end.remarks.map((one) => one.text)];
  };
  assert.deepEqual(said(run('a', 'b')), ['亮', ['你接住了。']]);
  assert.deepEqual(said(run(3.1, 6.1)), ['亮', ['我听见它碎了。']]);
  assert.equal(said(run('a', 'a'))[0], '暗');
  void lines;
});

test('by hand, with one press each: too late and silence get a scene of their own, an option more, a way that breaks off; pressed again it is as before', async () => {
  const { kindsOf, lateOps, optionOps } = await import('./parts.mjs');
  const text = { scene: '来不及', ending: '走不通', choice: '', optionA: '', optionB: '' };
  const story = openStory(storyOf(outlineFor(true))).story;
  const at = Object.fromEntries(Object.keys(story.nodes).map((id, n) => [id, { x: n * 300, y: 0 }]));
  const on = (now, id) =>
    kindsOf(now, id)
      .filter((one) => one.on)
      .map((one) => one.id);
  const run = (now, ops) => {
    const next = applyOps(now, ops);
    assert.ok(next.ok, JSON.stringify(next));
    assert.deepEqual(
      validateStory(next.story).filter(
        (one) => one.code.startsWith('shape_') && one.code !== 'shape_link_missing' && one.code !== 'shape_text_length',
      ),
      [],
    );
    return next.story;
  };
  assert.deepEqual(on(story, 'c1'), []);
  const late = lateOps(story, at, 'c1', 'inTime', text);
  let now = run(story, late.ops);
  assert.deepEqual(
    [now.nodes.c1.timer, now.nodes.c1.default, now.nodes.c1.timeout.to, now.nodes[late.made].kind],
    [3, undefined, late.made, 'scene'],
  );
  assert.deepEqual(on(now, 'c1'), ['inTime']);
  now = run(now, lateOps(now, at, 'c1', 'silence', text).ops);
  assert.deepEqual([on(now, 'c1'), now.nodes.c1.timer, now.nodes.c1.timeout.to], [['silence'], 8, late.made], 'the same scene, more time');
  now = run(now, lateOps(now, at, 'c1', 'silence', text).ops);
  assert.deepEqual([on(now, 'c1'), now.nodes.c1.timeout, now.nodes.c1.default], [[], undefined, 'b']);
  assert.ok(now.nodes[late.made], 'the scene somebody may have written stays');
  const broken = optionOps(story, at, 'c3', true, text);
  now = run(story, broken.ops);
  assert.equal(now.nodes[broken.made].setback, true);
  assert.equal(now.nodes.c3.options.at(-1).to, broken.made);
  assert.ok(on(now, 'c3').includes('breaksOff'));
  assert.deepEqual(on(story, 'e3'), ['remarks', 'message']);
  assert.deepEqual(
    kindsOf(now, broken.made)
      .filter((one) => one.off)
      .map((one) => one.id),
    ['remarks', 'message', 'hidden'],
  );
  assert.deepEqual(kindsOf(story, 's1'), []);
});
