/** pominis/dev/sandbox.sh run node --test plugins/story/test/*.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { OUTLINE, STORY, agree, check, next, order, parse, progress } from '../plan.mjs';
import { CAST, LOOKS, mentions, pictureOf, placed, planFile, readLooks, readPlan, standing, wordsOf } from '../pictures.mjs';
import { openStory } from '../core.mjs';
import { meet } from '../actions.mjs';
import { SOUND } from '../voices.mjs';
import { looksFor, outlineFor, planFor, soundFor, textOf, wanted } from '../../../pominis/dev/stand-in/stories.mjs';

const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const put = async (root, file, value) => {
  await mkdir(join(root, file, '..'), { recursive: true });
  await writeFile(join(root, file), JSON.stringify(value));
};
const states = (at) => at.steps.map((one) => one.state).join(' ');
/** A story written to its end; from what `check` prints the scenes are planned, as an assistant does it. */
export async function written(zh = true) {
  const root = await mkdtemp(join(tmpdir(), 'pictures-'));
  await put(root, OUTLINE, outlineFor(zh));
  await agree(root);
  const story = await read(root, STORY);
  for (const id of Object.keys(story.nodes)) if (story.nodes[id].kind === 'scene') story.nodes[id].text = textOf(zh, id);
  await put(root, STORY, story);
  return root;
}
export async function plan(root, zh = true) {
  const { lines } = await check(root);
  if (/story\/sound\.json/.test(lines.join('\n'))) await put(root, SOUND, soundFor(zh, order((await progress(root)).held)));
  const found = wanted(lines.join('\n'));
  for (const one of found) await put(root, planFile(one.scene), planFor(zh, one));
  return found.map(({ scene }) => scene);
}
/** Everybody has a face, as if drawn and agreed to. */
async function faces(root, agreed = true, only = () => true) {
  const looks = await read(root, LOOKS);
  const people = {};
  await mkdir(join(root, 'assets/image'), { recursive: true });
  for (const [n, one] of looks.looks.entries())
    if (one.kind !== 'voice' && only(one)) {
      const picture = `assets/image/look-${n}.png`;
      await writeFile(join(root, picture), 'x');
      people[one.name] = { picture, agreed, words: wordsOf(one, looks.style) };
    }
  await put(root, CAST, { people });
}

test('after the story: who and where, the first scene, a yes on the page, the other scenes; each step comes from the files', async () => {
  for (const zh of [true, false]) {
    const root = await written(zh);
    let at = await progress(root);
    assert.equal(states(at), 'done done now next next');
    assert.match(next(at)[0], /NOW: paths meet again/);
    assert.match((await meet({}, { project: root })).lines.join('\n'), /WHERE PATHS MEET/);
    at = await progress(root);
    assert.match(next(at)[0], /NOW: who and where/);
    assert.equal(at.steps[2].made, undefined);
    await put(root, LOOKS, looksFor(zh));
    assert.match(next(await progress(root))[0], /tell the first scene in pictures/);
    assert.deepEqual(await plan(root, zh), ['s1']);
    at = await progress(root);
    assert.deepEqual(at.about.plans.s1.wrong, []);
    assert.match(next(at)[0], /leave the word to the person/);
    assert.equal(at.steps[2].of, zh ? 9 : 4);
    await faces(root, true, (one) => one.kind === 'person');
    assert.match(next(await progress(root))[0], /leave the word/, 'the places are missing');
    await faces(root);
    at = await progress(root);
    assert.equal(at.steps[2].state, 'done');
    assert.deepEqual((await plan(root, zh)).length, zh ? 8 : 10);
    at = await progress(root);
    for (const one of Object.values(at.about.plans)) assert.deepEqual(one.wrong, [], one.scene);
    assert.match(next(at)[0], /nothing is open/);
    assert.match((await check(root)).lines[0], /It holds/);
    const count = at.about.pictures.size;
    const { pictures } = await read(root, OUTLINE);
    assert.ok(count + at.about.looks.length <= pictures, `${count} and the faces are no more than the ${pictures} of the outline`);
    assert.ok(count > pictures * 0.6, String(count));
    const views = Object.values(at.about.plans).reduce((sum, one) => sum + one.views.length, 0);
    const seconds = Object.values(at.about.plans).reduce((sum, one) => sum + one.seconds, 0);
    assert.ok(seconds / views > 1.8 && seconds / views < 3.2, `another view every ${seconds / views} s`);
  }
});
test('somebody as they are later is the same person with another look: a scene says so once, and nobody who speaks is missed for it', () => {
  const place = { name: 'The hall', kind: 'place', look: 'A long hall with one lamp.' };
  const rosa = { name: 'Rosa', kind: 'person', look: 'Forty, chestnut bob, mustard coat.' };
  const black = { name: 'Rosa in black', of: 'Rosa', kind: 'person', look: 'The same Rosa three years on, grey, a black coat.' };
  const wrongOf = (...looks) => readLooks({ style: 'Soft light.', looks: [rosa, place, ...looks] }).wrong;
  assert.deepEqual(wrongOf(black), []);
  for (const of of ['Nobody', 'The hall', 'Rosa in black']) assert.match(wrongOf({ ...black, of }).join(), /`of` is the name/);
  assert.match(
    wrongOf(black, { ...black, name: 'Rosa old', of: 'Rosa in black' }).join(),
    /"Rosa old"/,
    'both are drawn from the first one',
  );
  assert.notEqual(wordsOf(black, 's', 'a.png'), wordsOf(black, 's', 'b.png'), 'another first face, and the later one is no longer right');
  assert.equal(wordsOf(rosa, 's', 'a.png'), wordsOf(rosa, 's'));
  const lines = [1, 2, 3].map((line) => ({ line, who: 'Rosa', whole: `Rosa: ${line}`, seconds: 2.5 }));
  const about = {
    scene: 's2',
    lines,
    names: ['Rosa', 'Rosa in black', 'The hall'],
    places: ['The hall'],
    later: { 'Rosa in black': 'Rosa' },
    most: 9,
  };
  const raw = {
    light: 'Night, the windows black, one lamp on the rail',
    pictures: [
      { id: '1', prompt: '@Rosa in @The hall, chest up' },
      { id: '2', prompt: 'Her hand, @Rosa in @The hall, on the rail' },
    ],
    views: [1, 2, 3].map((line) => ({ line, show: line === 2 ? '2' : '1' })),
  };
  const then = readPlan({ ...raw, as: { Rosa: 'Rosa in black' } }, about);
  assert.deepEqual([then.wrong, then.notes], [[], []]);
  assert.deepEqual(then.pictures[0].shows, ['Rosa in black', 'The hall']);
  assert.deepEqual(readPlan(raw, about).pictures[0].shows, ['Rosa', 'The hall']);
  assert.match(readPlan({ ...raw, as: { Rosa: 'The hall' } }, about).wrong.join(), /no later look of "Rosa". There is: Rosa in black/);
});
test("a scene's plan stands in the story as the format has it, and what is drawn from is known by its name", async () => {
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  await plan(root);
  await faces(root);
  await plan(root);
  const at = await progress(root);
  const story = structuredClone(at.held);
  for (const id of order(story)) story.studio.clips[id] = { pictures: placed(at.about, id) };
  const opened = openStory(story);
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  const first = story.studio.clips.s1.pictures;
  assert.equal(first[0].from, undefined);
  assert.ok(first.some((one) => one.area));
  assert.match(first[0].item, /^assets\/image\/s1-p1-[0-9a-f]{8}\.png$/);
  assert.deepEqual(
    [
      pictureOf(first[0].item).key,
      pictureOf(first[0].item.replace('.png', '-redrawn-abc123.png')).key,
      pictureOf('assets/image/s1-1-redrawn-abc123.png'),
    ],
    ['s1.1', 's1.1', null],
  );
  assert.ok(
    story.studio.clips.s8.pictures.some((one) => pictureOf(one.item).key === 's6.1'),
    'a picture of another scene is shown again',
  );
  await put(root, STORY, story);
  const missing = await progress(root);
  assert.equal(states(missing), 'done done done now next');
  assert.ok(missing.steps[3].of > 3);
  assert.equal(missing.steps[3].made, 0);
  for (const { item } of first) await writeFile(join(root, item), 'x');
  assert.equal(states(await progress(root)), 'done done done done now');
  for (const { item } of at.about.pictures.values()) await writeFile(join(root, item), 'x');
  assert.equal(states(await progress(root)), 'done done done done done');
  // another face: every picture that shows them is no longer what the plan says, and no other
  const cast = await read(root, CAST);
  cast.people['何姐'].picture = 'assets/image/look-other.png';
  await writeFile(join(root, 'assets/image/look-other.png'), 'x');
  await put(root, CAST, cast);
  const now = await progress(root);
  const old = [...now.about.pictures.values()].filter((one) => one.state === 'old');
  assert.ok(old.length > 3);
  assert.ok(old.every((one) => one.shows.includes('何姐') || now.about.pictures.get(one.like)?.shows.includes('何姐')));
  assert.equal([...now.about.pictures.values()].filter((one) => one.shows.includes('何姐') && one.state !== 'old').length, 0);
  assert.equal(states(now), 'done done done done done', 'the old ones still stand');
});
test('a plan that cannot be drawn is refused with what is wrong, before anything costs money', () => {
  const lines = [
    { line: 1, seconds: 5, who: '', whole: 'a' },
    { line: 2, seconds: 4, who: '林夏', whole: 'b' },
  ];
  const how = { scene: 's1', lines, names: ['林夏', '林夏的妈妈', '广播', '门口'], places: ['门口'], unseen: ['广播'], most: 2, refs: 2 };
  const good = {
    light: '深夜，窗外全黑，只有门口一盏黄灯',
    pictures: [
      { id: '1', prompt: '远景：@林夏的妈妈站在@门口' },
      { id: 2, prompt: '半身：@林夏，在@门口，低头' },
    ],
    views: [
      { line: 1, show: 1 },
      { line: 1, at: 2.5, show: '1', close: 'top left' },
      { line: 2, show: '2' },
    ],
  };
  const fine = readPlan(good, how);
  assert.deepEqual([fine.wrong, fine.notes, fine.pictures[0].shows], [[], [], ['林夏的妈妈', '门口']]);
  // the hour and the light of the scene go to whoever draws, with each picture; a plan without them is told so, and is drawn all the same
  assert.ok(
    fine.pictures.every(
      (one) => /\n(?:光线和时间：|Light and hour: )/.test(one.prompt) && one.prompt.split('\n').at(-2).endsWith(good.light),
    ),
  );
  const dark = readPlan({ ...good, light: undefined }, how);
  assert.deepEqual([dark.wrong, dark.notes.length], [[], 1]);
  assert.match(dark.notes[0], /`light` is missing/);
  const wrong = (change) => {
    const one = structuredClone(good);
    change(one);
    return readPlan(one, how).wrong.join(' ');
  };
  assert.match(
    wrong((one) => {
      one.pictures[0].prompt = '@老王在门口站着';
    }),
    /@老王在门口站着, who is not in/,
  );
  assert.match(
    wrong((one) => {
      one.pictures[0].prompt = '@广播在说话呢，没有人';
    }),
    /only heard/,
  );
  assert.match(
    wrong((one) => {
      one.pictures.push({ id: '3', prompt: '@门口的一只手' });
      one.views.push({ line: 2, at: 2, show: '3' });
    }),
    /at most 2/,
  );
  assert.match(
    wrong((one) => {
      one.pictures[1].prompt = '一只手，放在木头上';
    }),
    /picture 2 names no place.*@门口/,
  );
  assert.match(
    wrong((one) => {
      one.views[1].at = 4.9;
    }),
    /over after 5 s/,
  );
  assert.match(
    wrong((one) => {
      one.views[0].line = 2;
    }),
    /beginning of line 1/,
  );
  assert.match(
    wrong((one) => {
      one.views.pop();
    }),
    /Nothing shows picture 2/,
  );
  assert.match(
    wrong((one) => {
      one.views[1].close = 'huge';
    }),
    /`close` is/,
  );
  assert.match(
    wrong((one) => {
      delete one.views[1].close;
    }),
    /stands there already/,
  );
  assert.match(
    wrong((one) => {
      one.pictures[1].like = '9';
    }),
    /stands before it/,
  );
  assert.match(readPlan([], how).wrong[0], /one JSON object/);
  assert.deepEqual(mentions('@林夏 and @林夏的妈妈', ['林夏', '林夏的妈妈']).shows, ['林夏', '林夏的妈妈']);
});
test('who is missing among the looks is named, and repairing ends', async () => {
  const root = await written();
  const looks = looksFor(true);
  looks.looks = looks.looks.filter((one) => one.name !== '何姐' && one.kind !== 'place');
  looks.looks[0].look = '新娘';
  looks.style = '柔光，林夏的婚礼当天';
  await put(root, LOOKS, looks);
  const said = (await check(root)).lines.join('\n');
  assert.match(said, /"何姐" is in the outline/);
  assert.match(said, /No place/);
  assert.match(said, /`style` holds 林夏/);
  assert.match(said, /"林夏": `look` is missing/);
  for (let n = 0; n < 3; n += 1) await check(root);
  assert.match((await check(root)).lines[0], /enough repairing/);
});
test('a picture somebody has moved by hand keeps its place; the plan no longer asks for it back', async () => {
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  await plan(root);
  await faces(root);
  let at = await progress(root);
  const list = placed(at.about, 's1');
  const story = await read(root, STORY);
  story.studio.clips.s1 = { pictures: list };
  await put(root, STORY, story);
  const cast = await read(root, CAST);
  await put(root, CAST, { ...cast, placed: { s1: standing(list) } });
  assert.equal((await progress(root)).about.plans.s1.settled, false);
  story.studio.clips.s1.pictures = list.slice(0, 5);
  await put(root, STORY, story);
  at = await progress(root);
  assert.equal(at.about.plans.s1.settled, true);
  assert.deepEqual(at.about.plans.s1.wrong, []);
});
test('a scene that came later brings its own pictures and takes none from the others; a line that is only seen and has no view is named', async () => {
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  const outline = await read(root, OUTLINE);
  await put(root, OUTLINE, { ...outline, agreed: 'x', pictures: 40 });
  const most = async () => Object.fromEntries(Object.values((await progress(root)).about.plans).map((one) => [one.scene, one.most]));
  const before = await most();
  const size = (await progress(root)).size.pictures;
  const story = await read(root, STORY);
  const last = story.nodes.s7;
  story.nodes.s99 = { kind: 'scene', title: '后来', text: story.nodes.s4.text, next: last.next };
  last.next = 's99';
  await put(root, STORY, story);
  const after = await most();
  assert.ok(after.s99 > 2);
  for (const id of Object.keys(before)) assert.ok(after[id] >= before[id], `${id}: ${before[id]}, then ${after[id]}`);
  assert.ok((await progress(root)).size.pictures >= size);
  const how = {
    scene: 's1',
    lines: [
      { line: 1, seconds: 3, who: '林夏', whole: '林夏：你好。' },
      { line: 2, seconds: 2, who: '', whole: '（他把信折了三折。）' },
    ],
    names: ['林夏', '门口'],
    places: ['门口'],
    most: 3,
  };
  const plan = {
    light: '傍晚，光从左边的窗进来',
    pictures: [
      { id: '1', prompt: '半身：@林夏，在@门口' },
      { id: '2', prompt: '手，信，@门口' },
    ],
    views: [
      { line: 1, show: '1' },
      { line: 1, at: 2, show: '2' },
    ],
  };
  assert.match(readPlan(plan, how).notes.join(), /Line 2 stands in brackets.*no view begins with it/);
  plan.views[1] = { line: 2, show: '2' };
  assert.deepEqual(readPlan(plan, how).notes, []);
});

test('a letter is a page: drawn here and by no service, another file when its words are others, one for each language', async () => {
  const root = await written();
  await put(root, LOOKS, looksFor(true));
  await plan(root);
  await faces(root);
  const plans = await read(root, planFile('s1'));
  const line = plans.views[1].line;
  plans.pictures[1] = { id: plans.pictures[1].id, page: 'story/pages/letter.html', pages: { en: 'story/pages/letter.en.html' } };
  for (const one of plans.pictures) if (one.like === plans.pictures[1].id) delete one.like;
  await put(root, planFile('s1'), plans);
  let at = await progress(root);
  assert.match(at.about.plans.s1.wrong.join(), /there is no story\/pages\/letter\.html/);
  await mkdir(join(root, 'story/pages'), { recursive: true });
  for (const [name, words] of [
    ['letter', '别嫁给他'],
    ['letter.en', 'Do not marry him'],
  ])
    await writeFile(join(root, `story/pages/${name}.html`), words);
  at = await progress(root);
  const one = () => at.about.pictures.get(`s1.${plans.pictures[1].id}`);
  assert.deepEqual(at.about.plans.s1.wrong, []);
  assert.equal(one().todraw.length, 2);
  assert.equal(one().state, 'missing');
  const { wantedKeys } = { wantedKeys: [...at.about.pictures.values()].filter((other) => !other.page).length };
  assert.equal(wantedKeys, at.about.pictures.size - 1);
  for (const [, file] of one().todraw) {
    assert.match(file, /^assets\/image\/s1-p\w+-[0-9a-f]{8}\.jpg$/);
    await writeFile(join(root, file), 'x');
  }
  at = await progress(root);
  assert.equal(one().state, 'made');
  assert.deepEqual(one().todraw, []);
  const shown = placed(at.about, 's1').find((view) => view.item === one().item);
  assert.deepEqual(shown.items, one().items);
  assert.ok(shown.items.en);
  void line;
  const before = one().item;
  await writeFile(join(root, 'story/pages/letter.html'), '别嫁给他。');
  at = await progress(root);
  assert.notEqual(one().item, before);
  assert.equal(one().todraw.length, 1);
  assert.match(
    readPlan(
      { pictures: [{ id: '1', page: '../../secret.html' }], views: [{ line: 1, show: '1' }] },
      { scene: 's1', lines: [{ line: 1, whole: 'x', seconds: 3 }], names: [], most: 3 },
    ).wrong.join(),
    /`page` is a file/,
  );
  assert.notEqual(standing([{ item: 'a.png' }]), standing([{ item: 'a.png', items: { en: 'b.png' } }]));
});
