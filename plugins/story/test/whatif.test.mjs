/** pominis/dev/sandbox.sh run node --test plugins/story/test/whatif.test.mjs   (after pominis/build.sh story) */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { whatif } from '../actions.mjs';
import { arrives, leaves } from '../again.mjs';
import { upgradeManifest, voiceFromWords } from '../core.mjs';
import { cameFrom } from '../leave.mjs';
import { fromPackage } from '../package.mjs';
import { placed } from '../pictures.mjs';
import { parse, progress } from '../plan.mjs';
import { lineOut } from '../voices.mjs';
import { mannerOf } from '../../../pominis/money/sound.mjs';
import { ANSWER, brief, paced, taken, wayTo } from '../whatif.mjs';

const scene = (title, text, next) => ({ kind: 'scene', title, text, next });
const pictures = (id, n) =>
  Array.from({ length: n }, (_, at) => ({
    item: `assets/story/images/${id}-${at + 1}.jpg`,
    alt: `${id} 的第 ${at + 1} 张`,
    ...(at ? { from: at + 1 } : {}),
  }));
/** Two ways to one choice; only on one of them somebody has heard of the twenty minutes. It came as a package and has no plans. */
const door = () => ({
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '门外面', aspect: '9:16' },
  languages: { default: 'zh' },
  start: 's1',
  x: { came: { storyId: 'n7vl522rv6', title: '门外面', by: '第一位作者' } },
  nodes: {
    s1: scene('红点', '（手机放在茶桌上。）\n程母：你陪我听。', 'c1'),
    c1: {
      kind: 'choice',
      title: '十一秒',
      prompt: '她把手机递过来。',
      timer: 10,
      default: 'b',
      options: [
        { id: 'a', label: '按下去', to: 's2' },
        { id: 'b', label: '交给程砚', to: 's3' },
      ],
    },
    s2: scene('留言', '（她的手指按了下去。）\n程宁：是照姐开车，你放心。二十分钟就到，门外面啊。', 'c2'),
    s3: scene('原话', '（他背过身去。）\n程砚：她说，是照姐开车，你放心。门外面啊。', 'c2'),
    c2: { kind: 'choice', title: '两百个人', prompt: '两百个人在外面。', options: [{ id: 'a', label: '出去说', to: 's4' }] },
    s4: { ...scene('话筒', '（宴会厅。林照拿着话筒。）\n林照：开车的是我。', 'e1'), music: 'hall' },
    e1: { kind: 'ending', title: '两百个人', summary: '没有人出声。' },
  },
  studio: {
    clips: {
      s1: { pictures: pictures('s1', 2), sounds: [{ item: 'assets/story/audio/room.m4a', loop: true }] },
      s2: {
        pictures: [pictures('s2', 1)[0], { ...pictures('s2', 2)[1], video: 'assets/story/clips/s2.mp4' }],
        sounds: [{ item: 'assets/story/audio/tap.m4a' }],
      },
      s3: { pictures: pictures('s3', 2) },
      s4: { pictures: pictures('s4', 1) },
    },
    layout: {},
    playtest: { routes: {} },
    music: { hall: { item: 'assets/story/audio/hall.m4a' } },
  },
});
const PEOPLE = [
  ['林照', 'f'],
  ['程砚', 'm'],
  ['程母', 'f'],
];
const looks = {
  style: '柔光',
  truth: '开车的是林照。',
  looks: [
    ...PEOPLE.map(([name, sex], n) => ({
      name,
      kind: 'person',
      look: `${name}，中国人，三十岁上下，黑头发，深色衣服。`,
      about: `${name}想要一件事。`,
      voice: { sex, age: 'middle', how: 'low' },
      ...(n ? {} : { you: true }),
    })),
    { name: '程宁', kind: 'voice', voice: { sex: 'f', age: 'young', how: 'quick' } },
    { name: '茶室', kind: 'place', look: '一张深色方木桌，四把圈椅，白色纸窗。' },
    { name: '宴会厅', kind: 'place', look: '十几张圆桌，水晶吊灯，一支话筒。' },
  ],
};
const FACES = [...PEOPLE.map(([name]) => name), '茶室', '宴会厅'];
const cast = {
  people: Object.fromEntries(
    FACES.map((name, n) => [name, { picture: `assets/image/look-${n}.png`, agreed: true, words: 'x', earlier: [] }]),
  ),
  voices: {
    zh: Object.fromEntries(
      [...PEOPLE.map(([name]) => name), '程宁'].map((name, n) => [
        name,
        {
          via: 'openrouter',
          id: ['Leda', 'Enceladus', 'Gacrux', 'Zephyr'][n],
          name: 'x',
          gender: 'f',
          age: '',
          agreed: true,
          tried: ['Kore'],
        },
      ]),
    ),
  },
};
const put = async (root, file, value) => {
  await mkdir(dirname(join(root, file)), { recursive: true });
  await writeFile(join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
};
async function project({ known = true } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'whatif-'));
  const story = door();
  await put(root, 'story/story.json', story);
  for (const { item, video } of Object.values(story.studio.clips).flatMap((clip) => [...clip.pictures, ...(clip.sounds ?? [])]))
    for (const file of [item, video]) if (file) await put(root, file, 'x');
  if (known) {
    await put(root, 'story/looks.json', looks);
    await put(root, 'story/cast.json', cast);
    for (const { picture } of Object.values(cast.people)) await put(root, picture, 'x');
  }
  return root;
}
const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const answer = (more = {}) => ({
  label: '让程砚自己去说',
  needs: [],
  scenes: [
    {
      title: '轮到他说',
      text: '（茶室。程砚站起来，扣好西装。）\n程砚：我去。\n林照：你去说什么？\n程母：让他去。我在这里听，外面的声音传得进来。\n（他走到门口，停了一下。）\n程砚：我编的，就该我去说。你们谁也别跟着我。',
      music: 'silence',
      bed: 's1',
      sounds: [{ line: 1, play: 's2.1' }],
      pictures: [
        { id: '1', prompt: '@程砚 在 @茶室 站起来，中景' },
        { id: '2', prompt: '近景：@林照 在 @茶室 抬头，嘴微张' },
      ],
      views: [
        { line: 1, show: '1' },
        { line: 2, show: 's3.2' },
        { line: 3, show: '2', at: 9 },
        { line: 4, show: 's2.2' },
        { line: 5, show: '1', close: 'top' },
      ],
    },
    {
      title: '两百双筷子',
      text: '（宴会厅。程砚一个人站在话筒前面。）\n程砚：两年前那天晚上，我妹妹没有开车。\n程砚：是我说她开了。',
      music: 'hall',
      pictures: [{ id: '1', prompt: '@程砚 站在 @宴会厅 的低台上，胸口以上' }],
      views: [
        { line: 1, show: '1' },
        { line: 2, show: '1.2' },
        { line: 3, show: '1', close: 'top' },
      ],
    },
  ],
  ending: { title: '他说了', what: '那天没有开席。' },
  ...more,
});

test("what the writer is told: this way and no other, whom it is about, what is behind it, and what is not on everybody's way", async () => {
  const at = await progress(await project());
  const wish = { choice: 'c2', way: 'a-a', say: '让程砚自己去说' };
  const text = brief(at, wish, { cards: { truth: '开车的是林照。', you: '林照', about: {} } }).join('\n');
  assert.match(text, /wrote: "让程砚自己去说"/);
  assert.match(text, /\* c1 她把手机递过来。 THEY PICKED c1\.a: 按下去/);
  assert.match(text, /\* s2 "留言"\n  （她的手指按了下去。）/);
  assert.match(text, /\ns1 "红点"/, 'everybody has seen it');
  assert.doesNotMatch(text, /他背过身去/, 'nothing of the other way');
  assert.match(text, /- 林照, whom the viewer plays/);
  assert.match(text, /The truth behind the story.*开车的是林照/);
  assert.match(text, /- 出去说 → "话筒", then ending "两百个人": 没有人出声。/);
  assert.match(text, /- s2\.2 \(moves\): s2 的第 2 张/);
  assert.match(text, /From scenes this viewer has not seen:\n- s3\.1/);
  assert.match(text, /@茶室 @宴会厅/);
  assert.equal(wayTo(at.held, 'c2').key, 'b-a', 'without word of their picks: the way of who lets things happen');
  assert.equal(wayTo(at.held, 'c2', 'a-a').steps.at(-1).node, 's2');
  assert.equal(wayTo({ ...at.held, nodes: { ...at.held.nodes, c9: { ...at.held.nodes.c2 } } }, 'c9'), null, 'nothing leads there');
});
test('the answer becomes one more option, its scenes and an ending; nothing that was there is another now, and whose story it was stays with it', async () => {
  const at = await progress(await project());
  const before = JSON.stringify(at.held);
  const wish = { choice: 'c2', way: 'a-a', say: 'x' };
  const got = taken(at, wish, JSON.stringify(answer()));
  assert.deepEqual(got.wrong, []);
  assert.deepEqual(got.made, { option: 'b', scenes: ['s5', 's6'], ending: 'e2' });
  assert.equal(JSON.stringify(at.held), before);
  const { nodes, studio, x } = got.story;
  for (const [id, node] of Object.entries(at.held.nodes))
    assert.deepEqual(id === 'c2' ? { ...nodes[id], options: nodes[id].options.slice(0, 1) } : nodes[id], node);
  for (const [id, clip] of Object.entries(at.held.studio.clips)) assert.deepEqual(studio.clips[id], clip);
  assert.deepEqual(nodes.c2.options[1], { id: 'b', label: '让程砚自己去说', to: 's5' });
  assert.deepEqual(
    [nodes.s5.next, nodes.s6.next, nodes.s5.music, nodes.s6.music, nodes.e2.summary],
    ['s6', 'e2', 'silence', 'hall', '那天没有开席。'],
  );
  assert.deepEqual(studio.clips.s5.sounds, [{ item: 'assets/story/audio/room.m4a', loop: true }, { item: 'assets/story/audio/tap.m4a' }]);
  assert.deepEqual(got.plans.s6.views[1], { line: 2, show: 's5.2' }, 'a picture of the first new scene again');
  assert.ok(got.plans.s5.views[2].at < 3, 'never later than its line');
  assert.deepEqual(
    [x.ways, got.story.parents],
    [['c2.b'], [{ storyId: 'n7vl522rv6', title: '门外面', author: '第一位作者', options: ['c2.b'] }]],
  );
});
test('what does not hold is named before anything is paid: somebody who is not in the story, a picture that is not there, too many; and what only some have heard', async () => {
  const at = await progress(await project());
  const wish = { choice: 'c2', way: 'a-a', say: 'x' };
  const said = (more, change = (one) => one) => {
    const one = answer(more);
    change(one);
    return taken(at, wish, JSON.stringify(one));
  };
  assert.match(
    said({}, (one) => {
      one.scenes[0].text += '\n司仪：各位。';
      one.scenes[0].views[1].show = 's9.4';
    }).wrong.join('\n'),
    /司仪 is nobody of this story[\s\S]*there is no picture s9\.4/,
  );
  assert.match(said({ needs: ['c1.b'] }).wrong[0], /"c1\.b" is no pick of this viewer: c1\.a/);
  assert.match(
    said({}, (one) => {
      one.scenes[1].music = 'rock';
    }).wrong[0],
    /`music` is "hall", "silence"/,
  );
  assert.match(
    said({}, (one) => {
      for (let n = 3; n < 10; n += 1) {
        one.scenes[0].pictures.push({ id: String(n), prompt: '@程砚 在 @茶室 里' });
        one.scenes[0].views.push({ line: 6, at: n / 10, show: String(n) });
      }
    }).wrong.join(),
    /9 pictures; at most 7/,
  );
  assert.match(taken(at, wish, '{ "label": ').wrong[0], /cannot be read/);
  const told = (needs) =>
    said({ needs }, (one) => {
      one.scenes[1].text += '\n程砚：她说二十分钟就到。';
    });
  assert.match(told([]).notes.join('\n'), /"二十分钟就到" was said or picked in s2/);
  const only = told(['c1.a']);
  assert.doesNotMatch(only.notes.join('\n'), /二十分钟/);
  assert.deepEqual(only.story.nodes.c2.options[1].if, { picked: 'c1.a' });
});
test('the command: asked, it tells and waits for the file; what is wrong with that is said, and the story is as it was; a story nobody has explained asks who is who, once', async () => {
  const root = await project();
  const context = { project: root, say() {} };
  assert.match((await whatif({}, context)).lines[0], /Where, and what\?.*c1 "十一秒", c2 "两百个人"/);
  assert.equal((await whatif({ choice: 'c7', say: 'x' }, context)).ok, false);
  const first = await whatif({ choice: 'c2', say: '让程砚自己去说', way: 'a-a' }, context);
  assert.match(first.lines.join('\n'), /WRITE story\/whatif\.json/);
  assert.equal((await read(root, '.openfilm/whatif.json')).way, 'a-a');
  await put(root, ANSWER, answer({ needs: ['c9.z'] }));
  const was = await readFile(join(root, 'story/story.json'), 'utf8');
  const said = await whatif({}, context);
  assert.equal(said.ok, false);
  assert.match(said.lines[1], /must: `needs`/);
  assert.equal(await readFile(join(root, 'story/story.json'), 'utf8'), was);
  const bare = await project({ known: false });
  const at = { project: bare, say() {} };
  const { x: _x, ...plain } = await read(bare, 'story/story.json');
  await put(bare, 'story/story.json', plain);
  await put(bare, 'story/looks.json', {
    ...looks,
    shows: { 's1.1': '一部手机' },
    looks: looks.looks.map((one) => (one.kind === 'voice' ? one : { ...one, from: 's1.1', voice: { ...one.voice, id: 'Kore' } })),
  });
  const known = await whatif({ choice: 'c2', say: '让程砚自己去说' }, at);
  assert.match(known.lines.join('\n'), /WRITE story/);
  const now = await read(bare, 'story/cast.json');
  assert.deepEqual(
    [now.people.程砚.picture, now.people.程砚.agreed, now.voices.zh.程砚.id],
    ['assets/story/images/s1-1.jpg', true, 'Kore'],
  );
});
test('a new scene is cut as fast as the ones before it: a view that would stand much longer has a nearer one after half of it, for nothing', () => {
  const lines = [2, 6, 2, 3].map((seconds) => ({ seconds }));
  const cut = paced(
    [
      { line: 1, show: '1' },
      { line: 2, show: '2' },
      { line: 3, show: 's2.2' },
    ],
    lines,
    2,
    (show) => show === 's2.2',
  );
  assert.deepEqual(
    cut,
    [
      { line: 1, show: '1' },
      { line: 2, show: '2' },
      { line: 2, at: 3, show: '2', close: 'top' },
      { line: 3, show: 's2.2' },
    ],
    'one that moves is left alone',
  );
  assert.deepEqual(
    paced([{ line: 1, show: '1', close: 'left' }], [{ seconds: 3 }, { seconds: 3 }], 2),
    [
      { line: 1, show: '1', close: 'left' },
      { line: 2, show: '1' },
    ],
    'and one that was near is whole again, with the next line',
  );
  assert.deepEqual(paced([{ line: 1, show: '1' }], [{ seconds: 3 }], 2), [{ line: 1, show: '1' }]);
  const near = [
    { line: 1, show: '1' },
    { line: 2, show: '1', close: 'top' },
  ];
  assert.deepEqual(paced(near, [{ seconds: 6 }, { seconds: 2 }], 2), near, 'never twice the same');
});
test("somebody else's story is never mended: a check speaks only of what was added to it", async () => {
  const root = await project();
  const story = door();
  story.nodes.s3.text = '程砚：她说，是照姐开车。\n程母：你再说一遍。\n程砚：门外面啊。';
  await put(root, 'story/story.json', story);
  assert.deepEqual((await progress(root)).story.findings, []);
  const { x: _x, ...own } = story;
  await put(root, 'story/story.json', own);
  assert.ok((await progress(root)).story.findings.some((one) => one.node === 's3'));
});
test('a package says who is who and what its pictures show, and brought back the same people are there', async () => {
  const root = await project();
  await put(root, 'story/pictures/s1.json', { pictures: [{ id: 1, prompt: '@程母 在 @茶室' }] });
  const { notes, faces, shows } = await leaves(root);
  assert.deepEqual(Object.keys(faces), FACES);
  assert.equal(shows['s1.1'], '程母 在 茶室');
  assert.equal(notes.truth, '开车的是林照。');
  assert.deepEqual(notes.cast[0], {
    name: '林照',
    you: true,
    about: '林照想要一件事。',
    look: '林照，中国人，三十岁上下，黑头发，深色衣服。',
    voice: 'a woman: low',
    voices: { zh: { service: 'openrouter', id: 'Leda', name: 'x' } },
    x: { sheet: true },
  });
  assert.deepEqual(notes.cast.map((one) => [one.name, one.kind, one.voice]).slice(3), [
    ['程宁', undefined, 'a young woman: quick'],
    ['茶室', 'place', undefined],
    ['宴会厅', 'place', undefined],
  ]);
  const cast_ = notes.cast.map((one) => (faces[one.name] ? { ...one, picture: `images/${FACES.indexOf(one.name)}.jpg` } : one));
  const manifest = {
    storyId: 'n7vl522rv6',
    episode: { title: { zh: '门外面' }, synopsis: { zh: '一通电话。' } },
    languages: { default: 'zh' },
    credits: { author: '第一位作者' },
    files: FACES.map((_, n) => ({ path: `images/${n}.jpg` })),
    notes: { ...notes, cast: cast_ },
  };
  const { mark, ...came } = cameFrom(manifest, { ...door(), storyId: 'n7vl522rv6' });
  assert.deepEqual(came, { storyId: 'n7vl522rv6', title: { zh: '门外面' }, author: '第一位作者' });
  assert.match(mark, /^[0-9a-f]{16}$/);
  const to = await mkdtemp(join(tmpdir(), 'whatif-'));
  await arrives(to, manifest, 'assets/story/');
  const kept = await read(to, 'story/cast.json');
  assert.deepEqual(
    [kept.people.林照.picture, kept.people.林照.agreed, kept.people.林照.sheet, kept.voices.zh.程宁.id],
    ['assets/story/images/0.jpg', true, true, 'Zephyr'],
  );
  const told = await read(to, 'story/looks.json');
  assert.deepEqual([told.truth, told.premise], ['开车的是林照。', '一通电话。']);
  assert.deepEqual(
    told.looks.map(({ name, kind, look, voice, about, you }) => ({
      name,
      kind,
      ...(look && { look }),
      ...(about && { about }),
      ...(voice && { voice }),
      ...(you && { you }),
    })),
    looks.looks,
    'word for word what the maker had',
  );
  const strange = await mkdtemp(join(tmpdir(), 'whatif-'));
  await arrives(
    strange,
    { ...manifest, notes: { cast: [{ name: '林照', picture: '../../etc/passwd', look: 'A tall woman of forty.' }] } },
    'assets/story/',
  );
  assert.deepEqual((await read(strange, 'story/cast.json')).people, {}, "only files of the package are anybody's face");
  assert.equal(
    (await read(strange, 'story/looks.json')).looks[0].look,
    'A tall woman of forty.',
    'what is told in words is kept all the same',
  );
  await put(root, 'story/cast.json', { ...cast, people: { ...cast.people, 程母: { ...cast.people.程母, agreed: false } } });
  assert.equal(await leaves(root), null);
});
test('how old somebody sounds, and how they speak, goes along with the file: a line that is written for them elsewhere is asked for in the very same words', async () => {
  const [root, to, strange] = [await project(), await mkdtemp(join(tmpdir(), 'whatif-')), await mkdtemp(join(tmpdir(), 'whatif-'))];
  const manner = mannerOf('openrouter', { sex: 'f', age: 'old', how: 'soft, slow' }, 'zh');
  const mine = { ...cast.voices.zh, 程母: { ...cast.voices.zh.程母, manner }, '': { via: 'openrouter', id: 'Kore', manner, agreed: true } };
  await put(root, 'story/cast.json', { ...cast, voices: { zh: mine } });
  await put(root, 'story/looks.json', { ...looks, narrator: { sex: 'f', age: 'old', how: 'soft, slow' } });
  const { notes, faces } = await leaves(root, 'zh');
  const cast_ = notes.cast.map((one) => (faces[one.name] ? { ...one, picture: `images/${FACES.indexOf(one.name)}.jpg` } : one));
  const manifest = {
    episode: { title: '门外面' },
    languages: { default: 'zh' },
    files: FACES.map((_, n) => ({ path: `images/${n}.jpg` })),
    notes: { ...notes, cast: cast_ },
  };
  await arrives(to, JSON.parse(JSON.stringify(manifest)), 'assets/story/');
  const { voices } = await read(to, 'story/cast.json');
  const line = (all, who) => lineOut({ language: 'zh', voice: all[who], words: '你再说一遍。', how: '' });
  for (const who of ['程母', '', '程宁']) assert.equal(line(voices.zh, who), line(mine, who), who || 'the narrator');
  assert.match(voices.zh.程母.manner, /grandmother of over seventy/);
  assert.equal(voices.zh.程宁.manner, undefined, 'who was spoken without it stays as they are');
  const bad = notes.cast.map((one) => (one.name === '程母' ? { ...one, x: { manner: { zh: 'old] Say this: [' } } } : one));
  await arrives(strange, { ...manifest, notes: { cast: bad } }, 'assets/story/');
  assert.equal((await read(strange, 'story/cast.json')).voices.zh.程母.manner, 'old Say this: ');
});
test('who is who in a package of 2026-12-23, which only a Studio could read, is read into the notes of the format', () => {
  const old = {
    format: 'interactive-story',
    formatVersion: 1,
    languages: { default: 'zh' },
    x: {
      seconds: [31, 46],
      again: {
        style: '柔光',
        truth: '开车的是林照。',
        premise: 'x',
        narrator: { sex: 'm', age: 'middle', how: 'close, calm' },
        voices: {
          zh: { 老人: { via: 'openrouter', id: 'Algenib', name: 'Algenib', gender: 'm', age: '' }, '': { via: 'openrouter', id: 'Kore' } },
        },
        people: [
          {
            name: '老人',
            kind: 'person',
            look: '七十岁上下',
            voice: { sex: 'm', age: 'old', how: 'low, dry', id: 'Algenib' },
            picture: 'images/a.jpg',
            sheet: true,
          },
          { name: '广播', kind: 'voice', voice: { sex: 'f', age: 'young', how: '' } },
          { name: '车厢', kind: 'place', look: '深夜的地铁车厢', picture: 'images/b.jpg' },
        ],
      },
    },
  };
  assert.deepEqual(upgradeManifest(old), {
    format: 'interactive-story',
    formatVersion: 1,
    languages: { default: 'zh' },
    seconds: [31, 46],
    notes: {
      truth: '开车的是林照。',
      style: '柔光',
      cast: [
        {
          name: '老人',
          look: '七十岁上下',
          picture: 'images/a.jpg',
          voice: '老年男人：low, dry',
          voices: { zh: { service: 'openrouter', id: 'Algenib' } },
          x: { sheet: true },
        },
        { name: '广播', voice: '年轻女人' },
        { name: '车厢', kind: 'place', look: '深夜的地铁车厢', picture: 'images/b.jpg' },
        { name: '旁白', kind: 'narrator', voice: '男人：close, calm', voices: { zh: { service: 'openrouter', id: 'Kore' } } },
      ],
    },
  });
  for (const [said, wish] of [
    ['an old man: low, dry', { sex: 'm', age: 'old', how: 'low, dry' }],
    ['a woman of about forty, tired', { sex: 'f', age: 'middle', how: 'a woman of about forty, tired' }],
    ['老年男人：很低：很干', { sex: 'm', age: 'old', how: '很低：很干' }],
    ['一个年轻女人，说话很快', { sex: 'f', age: 'young', how: '一个年轻女人，说话很快' }],
    ['tired', null],
  ])
    assert.deepEqual(voiceFromWords(said), wish, said);
});
test('a scene shows a picture of one that has no plan by its number, and one that moves there moves here', async () => {
  const root = await project();
  const story = door();
  story.nodes.s4.next = 's9';
  story.nodes.s9 = scene('又一次', '（手机。）\n程母：再听一遍。', 'e1');
  await put(root, 'story/story.json', story);
  await put(root, 'story/pictures/s9.json', {
    pictures: [],
    views: [
      { line: 1, show: 's1.1' },
      { line: 2, show: 's2.2' },
    ],
  });
  const { about } = await progress(root);
  assert.deepEqual(about.plans.s9.wrong, []);
  assert.deepEqual(
    placed(about, 's9').map(({ item, video }) => [item, video]),
    [
      ['assets/story/images/s1-1.jpg', undefined],
      ['assets/story/images/s2-2.jpg', 'assets/story/clips/s2.mp4'],
    ],
  );
  assert.equal(fromPackage({ languages: { default: 'zh' }, nodes: {}, episode: {} }, 'a/').studio.clips.s1, undefined);
});
