/** Whose a story is when it leaves: its maker, whether others may write an ending of their own, its address, the stories it comes from. Needs ffmpeg. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { checkShape, clipSound, openStory } from '../core.mjs';
import { whatif } from '../actions.mjs';
import { TOOL, aiIn, asksFirst, childOf, keepMaker, leaving, maker, signed } from '../leave.mjs';
import { offline, writeZip } from '../pack/offline.mjs';
import { pack } from '../pack/pack.mjs';
import { bringBack, lacks, takeIn, versionIn } from '../share.mjs';

let root;
let out;
const SECRET = '她才是写信的人';
const home = process.env.OPENFILM_HOME;
const raw = () => ({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'firstmaker',
  episode: { title: '门外面', aspect: '9:16' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: { kind: 'scene', title: '红点', text: '（茶桌上的手机。）\n程母：你陪我听。', next: 'c1' },
    c1: { kind: 'choice', prompt: '她把手机递过来。', options: [{ id: 'a', label: '按下去', to: 's2' }] },
    s2: { kind: 'scene', title: '留言', text: '（她的手指。）', next: 'e1' },
    e1: { kind: 'ending', title: '两百个人' },
  },
  studio: {
    clips: {
      s1: { pictures: [{ item: 'assets/image/s1-p1-0123abcd.png' }] },
      s2: { pictures: [{ item: 'assets/image/s2.png', alt: SECRET }] },
    },
    layout: {},
    playtest: { routes: {} },
  },
});
const story = (more = {}) => {
  const opened = openStory({ ...raw(), ...more });
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  return opened.story;
};
const packed = (given, me, folder = root) => pack({ root: folder, story: given, me, keep: join(out, 'keep') });
let count = 0;
/** Leaves as a ZIP, and is opened by somebody else: { root, story }. */
async function sent(made) {
  const path = join(out, `${(count += 1)}.zip`);
  await writeZip(path, await offline(made));
  const to = join(out, `home-${count}`);
  await bringBack(path, async () => {
    await mkdir(to);
    return { id: 'p', path: to };
  });
  return { root: to, story: openStory(JSON.parse(await readFile(join(to, 'story/story.json'), 'utf8'))).story };
}
/** One more way at the choice, as "What if…?" adds it. */
const more = (given, id, letter, words) =>
  childOf(
    {
      ...given,
      nodes: {
        ...given.nodes,
        c1: { ...given.nodes.c1, options: [...given.nodes.c1.options, { id: letter, label: words, to: `s${id}` }] },
        [`s${id}`]: { kind: 'scene', title: words, text: words, next: `e${id}` },
        [`e${id}`]: { kind: 'ending', title: words },
      },
    },
    `c1.${letter}`,
  );
const readme = async (made) => (await offline(made)).entries.find((one) => one.name === 'README.txt').data.toString();

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'leave-'));
  out = await mkdtemp(join(tmpdir(), 'out-'));
  process.env.OPENFILM_HOME = join(out, 'settings');
  for (const folder of ['assets/image', 'story/pictures']) await mkdir(join(root, folder), { recursive: true });
  for (const [n, name] of ['s1-p1-0123abcd', 's2', 'her', 'room'].entries())
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `testsrc2=s=360x640:d=0.1,drawbox=c=${['red', 'blue', 'green', 'white'][n]}:t=fill:h=200`,
      '-frames:v',
      '1',
      join(root, `assets/image/${name}.png`),
    ]);
  await writeFile(
    join(root, 'story/looks.json'),
    JSON.stringify({
      style: '柔光',
      truth: SECRET,
      looks: [
        { name: '程母', kind: 'person', look: '六十岁' },
        { name: '茶室', kind: 'place', look: '一张方桌' },
      ],
    }),
  );
  await writeFile(join(root, 'story/pictures/s1.json'), JSON.stringify({ pictures: [{ id: '1', prompt: `@程母 在 @茶室，${SECRET}` }] }));
  await writeFile(
    join(root, 'story/cast.json'),
    JSON.stringify({
      people: { 程母: { picture: 'assets/image/her.png', agreed: true }, 茶室: { picture: 'assets/image/room.png', agreed: true } },
      voices: {},
    }),
  );
});
after(async () => {
  if (home === undefined) delete process.env.OPENFILM_HOME;
  else process.env.OPENFILM_HOME = home;
  await rm(root, { recursive: true, force: true });
  await rm(out, { recursive: true, force: true });
});

test('what somebody has said about themselves once is there for their next story; a story that says it itself keeps its own', async () => {
  assert.deepEqual(await maker(), { name: '', remix: true, tool: true });
  await keepMaker({ name: ' 小林 ' });
  await keepMaker({ remix: false });
  assert.deepEqual(await maker(), { name: '小林', remix: false, tool: true });
  const me = await maker();
  assert.deepEqual((await leaving(root, story(), me)).credits, { author: '小林', remix: false, tool: TOOL, ai: 'assisted' });
  await keepMaker({ tool: false }); // one switch, for every story after it
  assert.equal((await leaving(root, story({ credits: { tool: TOOL } }), await maker())).credits.tool, undefined);
  await keepMaker({ tool: true });
  assert.deepEqual((await leaving(root, story({ credits: { author: '阿明', remix: true, ai: 'none' } }), me)).credits, {
    author: '阿明',
    remix: true,
    tool: TOOL,
    ai: 'assisted',
  });
  assert.deepEqual(
    (await leaving(root, story())).credits,
    { remix: true, ai: 'assisted' },
    'nobody has said anything: others may, and no name is made up',
  );
});
test('what lacks is counted as it is drawn: a picture seen at several lines, from near or in another scene, once', () => {
  const at = (item, more) => ({ item: `assets/image/${item}.png`, ...more });
  const scene = (next) => ({ kind: 'scene', title: next, text: 'x', next });
  const given = story({
    nodes: { s1: scene('s2'), s2: scene('s3'), s3: scene('e1'), e1: { kind: 'ending', title: 'e' } },
    studio: {
      clips: {
        s1: { pictures: [at('s1-p1-0123abcd'), at('no-1', { at: 0.3 }), at('no-2', { at: 0.5 }), at('no-1', { at: 0.7 })] },
        s2: { pictures: [at('no-1')] },
        s3: { pictures: [at('no-3')] },
      },
    },
  });
  const left = [
    ['s1', 3],
    ['s2', 1],
    ['s3', 1],
  ].map(([scene, count]) => ({ scene, what: 'picture', count }));
  assert.deepEqual(
    lacks(root, given, left).map(({ scene, what, count }) => `${scene} ${what} ${count}`),
    ['s1 picture 2', 's3 picture 1'],
  );
});
test('clips somebody has finished: nothing is asked and nothing said of AI; what was made here is marked by itself', async () => {
  const mine = join(out, 'mine');
  await mkdir(join(mine, 'story'), { recursive: true });
  const { voice, first } = clipSound('assets/video/3 街-plain.mp4');
  const clips = {
    s1: { source: { type: 'video', item: 'assets/videos/1 门外.mp4' } },
    s2: { pictures: [{ item: first, video: 'assets/video/3 街-plain.mp4' }], voices: { zh: { '她来了。': voice } } },
  };
  const said = async (ai, more = {}) => {
    const given = story({ studio: { ...raw().studio, clips: { ...clips, ...more } }, ...(ai ? { credits: { ai } } : {}) });
    return [aiIn(mine, given), (await leaving(mine, given)).credits.ai];
  };
  const drawn = { s2: { pictures: [{ item: 'assets/image/s2.png' }] } };
  assert.deepEqual(await said(), [null, undefined]);
  assert.deepEqual(await said(undefined, { s1: { source: { type: 'video', item: 'assets/story/clips/1.mp4' } } }), [null, undefined]);
  for (const ai of ['none', 'assisted', 'generated']) assert.equal((await said(ai))[1], ai);
  assert.deepEqual(await said(undefined, { s1: { source: { type: 'video', item: 'assets/video/s1-0123abcd.mp4' } }, s2: {} }), [
    'assisted',
    'assisted',
  ]);
  assert.deepEqual(await said('none', drawn), ['assisted', 'assisted'], 'a picture was drawn since');
  await writeFile(join(mine, 'story/outline.json'), '{}');
  assert.equal((await said('none'))[1], 'generated', 'and here an assistant has written it');
  assert.equal((await said('assisted'))[1], 'assisted', 'what a story says already stays');
});
test('others may write their own ending: who is who and what the pictures show go along; they may not: nothing of it leaves, and the read-me says to ask', async () => {
  const yes = await packed(story({ url: 'https://example.org/door/' }), { name: '小林', remix: true });
  assert.deepEqual(checkShape(yes.manifest, { published: true }), []);
  assert.deepEqual(
    [yes.manifest.credits, yes.manifest.url],
    [{ author: '小林', remix: true, ai: 'assisted' }, 'https://example.org/door/'],
  );
  assert.equal(yes.manifest.notes.truth, SECRET);
  assert.match(yes.manifest.pictures.s1[0].alt, /程母 在 茶室/);
  const said = await readme(yes);
  assert.match(said, /作者 小林 · AI 辅助创作/);
  assert.match(said, /在线观看：https:\/\/example\.org\/door\//);
  assert.match(said, /你可以写自己的结局/);
  const no = await packed(story({ credits: { remix: false } }), { name: '小林', remix: true });
  assert.equal(no.manifest.credits.remix, false);
  assert.equal(no.manifest.notes, undefined);
  assert.ok(!no.text.includes(SECRET), "not in a picture's description either");
  assert.ok(no.files.length < yes.files.length, 'nor the faces');
  assert.match(await readme(no), /请先联系作者/);
});
test('a story of somebody else leaves under their name as long as nobody has changed it; changed, it is a story of its own that names where it comes from', async () => {
  const theirs = await sent(await packed(story({ url: 'https://example.org/door/' }), { name: '小林', remix: true }));
  const me = { name: '阿明', remix: true };
  assert.equal(theirs.story.x.came.author, '小林');
  const same = signed(theirs.story, me);
  assert.deepEqual([same.own, same.author, same.story.parents, same.story.url], [false, '小林', undefined, 'https://example.org/door/']);
  assert.equal(
    signed({ ...theirs.story, credits: { ...theirs.story.credits, author: '阿明' } }, me).author,
    '小林',
    'a name alone makes nobody its maker',
  );
  const changed = structuredClone(theirs.story);
  changed.nodes.s2.text = '（她的手指，停住了。）';
  const mine = (await packed(changed, me, theirs.root)).manifest;
  assert.deepEqual(mine.parents, [{ storyId: 'firstmaker', title: '门外面', author: '小林', url: 'https://example.org/door/' }]);
  assert.deepEqual(
    [mine.credits.author, mine.url, mine.credits.ai],
    ['阿明', undefined, 'assisted'],
    'the address is that of the other one',
  );
  assert.deepEqual(
    [signed(changed, { name: '小林' }).story.parents, signed(changed, { name: '小林' }).author],
    [undefined, '小林'],
    'her own story, brought back and gone on with, is hers',
  );
});
test('a file that names nobody: whoever has a name and changes it makes a story of their own; without a name on either side it stays the one it is', async () => {
  const theirs = await sent(await packed(story(), { name: '', remix: true }));
  assert.equal(theirs.story.x.came.author, undefined);
  const changed = structuredClone(theirs.story);
  changed.nodes.s2.text = '（她的手指，停住了。）';
  const his = (await packed(changed, { name: '阿明', remix: true }, theirs.root)).manifest;
  assert.deepEqual([his.parents, his.credits.author], [[{ storyId: 'firstmaker', title: '门外面' }], '阿明']);
  assert.notEqual(his.storyId, 'firstmaker', 'two different stories never have one number');
  assert.deepEqual(checkShape(his, { published: true }), []);
  const still = signed(changed, { name: '' }).story;
  assert.deepEqual([still.storyId, still.parents], ['firstmaker', undefined]);
});
test('"What if…?" to somebody\'s story and to that one again: the first maker stays the first for ever, and an ending keeps the name of who wrote it', async () => {
  const one = await sent(await packed(story({ url: 'https://example.org/door/' }), { name: '小林', remix: true }));
  const second = await packed(more(one.story, 5, 'b', '让他自己说'), { name: '阿明', remix: true }, one.root);
  assert.deepEqual(second.manifest.parents, [
    { storyId: 'firstmaker', title: '门外面', author: '小林', url: 'https://example.org/door/', options: ['c1.b'] },
  ]);
  assert.match(await readme(second), /作者 阿明[^]*改编自《门外面》，原作 小林/);
  const two = await sent(second);
  const third = (await packed(more(two.story, 6, 'c', '谁也不说'), { name: 'Bo', remix: true }, two.root)).manifest;
  assert.deepEqual(
    third.parents.map((one_) => [one_.author, one_.options]),
    [
      ['小林', ['c1.b']],
      ['阿明', ['c1.c']],
    ],
  );
  assert.deepEqual([third.nodes.e1.author, third.nodes.e5.author, third.nodes.e6.author], [undefined, '阿明', undefined]);
  assert.deepEqual(checkShape(third, { published: true }), []);
  assert.deepEqual(
    more(more(one.story, 5, 'b', '让他自己说'), 6, 'c', '谁也不说').parents.map((one_) => one_.options),
    [['c1.b', 'c1.c']],
    'a second ending of his is named, too',
  );
  const back = more(one.story, 5, 'b', '让他自己说');
  const hers = signed(back, { name: '小林' });
  assert.deepEqual(
    [hers.story.parents, hers.story.url, hers.own],
    [undefined, 'https://example.org/door/', true],
    "her own second ending is no version of anybody's",
  );
});
test('whoever does not want their story changed is asked first: it can be opened and played, and not passed on changed', async () => {
  assert.equal(asksFirst(story(), { name: '阿明' }), null, "one's own");
  const theirs = await sent(await packed(story({ credits: { remix: false } }), { name: '小林', remix: true }));
  assert.ok((await packed(theirs.story, { name: '阿明' }, theirs.root)).manifest);
  const changed = structuredClone(theirs.story);
  changed.nodes.e1.title = '另一个';
  assert.deepEqual([asksFirst(theirs.story, { name: '阿明' }), asksFirst(theirs.story, { name: '小林' })], ['小林', null]);
  await keepMaker({ name: '阿明' });
  const refused = await whatif({ choice: 'c1', say: 'x' }, { project: theirs.root, say() {} });
  assert.match(refused.lines[0], /小林 has made this story and has not agreed/);
  assert.equal(signed(changed, { name: '阿明' }).closed, '小林');
  await assert.rejects(packed(changed, { name: '阿明' }, theirs.root), { code: 'closed' });
  assert.ok((await packed(changed, { name: '小林' }, theirs.root)).manifest);
});
test('his ending comes home: the ZIP he sends back is known by the number of her story; one press takes it in with its files, and the story as it was is kept', async () => {
  const hers = join(out, 'hers');
  await cp(root, hers, { recursive: true });
  await mkdir(join(hers, '.openfilm'), { recursive: true });
  await writeFile(join(hers, '.openfilm/share.json'), JSON.stringify({ storyId: 'firstmaker' }));
  const { storyId, ...before } = story(); // a story from before its file had a number: it stands in the note of its last sharing
  await writeFile(join(hers, 'story/story.json'), JSON.stringify(before));
  const storyOf = async (at) => openStory(JSON.parse(await readFile(join(at, 'story/story.json'), 'utf8'))).story;
  const projects = async () => [
    { id: 'none', path: join(out, 'nothing') },
    { id: 'hers', path: hers },
  ];
  const theirs = await sent(await packed(story(), { name: '小林', remix: true }));
  await writeFile(join(theirs.root, 'assets/new.png'), await readFile(join(root, 'assets/image/her.png')));
  const added = more(theirs.story, 5, 'b', '让他自己说');
  added.studio.clips.s5 = { pictures: [{ item: 'assets/new.png' }] };
  const made = await packed(added, { name: '阿明', remix: true }, theirs.root);
  assert.match(made.manifest.storyId, /^(?!firstmaker)[a-z2-7]{10}$/, 'a story of his own has a number of its own');
  assert.equal(
    (await packed(added, { name: '阿明' }, theirs.root)).manifest.storyId,
    made.manifest.storyId,
    'and the same one the next time',
  );
  const path = join(out, 'back.zip');
  const file = await offline(made);
  assert.deepEqual(
    [file.folder, (await offline(await packed(story(), { name: '小林' }))).folder],
    ['门外面 (阿明)', '门外面'],
    'his file lies beside hers',
  );
  await writeZip(path, file);
  assert.deepEqual(await versionIn(path, storyOf, projects), {
    version: {
      project: { id: 'hers' },
      title: '门外面',
      by: ['阿明'],
      ways: [{ choice: '她把手机递过来。', label: '让他自己说', scenes: 1, endings: ['让他自己说'], there: false }],
      wrong: null,
    },
  });
  const kept = [];
  assert.deepEqual(
    await takeIn(path, hers, storyOf, async (_root, files) => {
      kept.push(files);
    }),
    { choice: 'c1', option: 'b', scene: 's5' },
  );
  const now = await storyOf(hers);
  assert.equal(now.nodes.e5.author, '阿明');
  assert.equal(
    JSON.parse(await readFile(join(hers, 'story/story.json'), 'utf8')).storyId,
    storyId,
    'written the next time, it has it in its file',
  );
  assert.ok(existsSync(join(hers, now.studio.clips.s5.pictures[0].item)));
  assert.equal(
    (await readdir(join(hers, 'assets/story'), { recursive: true, withFileTypes: true })).filter((one) => one.isFile()).length,
    1,
    'only what is new',
  );
  assert.deepEqual(JSON.parse(kept[0]['story.json']), JSON.parse(JSON.stringify(before)));
  assert.equal((await versionIn(path, storyOf, projects)).version.ways[0].there, true);
  assert.deepEqual(await takeIn(path, hers, storyOf, async () => {}), { wrong: { code: 'there' } });
  const own = join(out, 'own.zip');
  await writeZip(own, await offline(await packed(story(), { name: '小林', remix: true })));
  assert.equal(await versionIn(own, storyOf, projects), null, 'her own file is a file like any other');
  assert.equal(await versionIn(path, storyOf, async () => []), null);
  assert.deepEqual(await takeIn(own, hers, storyOf), { wrong: { code: 'no_version' } });
  const ready = await packed(now, { name: '小林', remix: true }, hers);
  assert.deepEqual([ready.manifest.nodes.e5.author, ready.manifest.credits.author, ready.manifest.parents], ['阿明', '小林', undefined]);
});
test('a story of before says whose it was among the notes of tools: it is read into the field, with the option that was added', () => {
  const old = story({ x: { from: [{ storyId: 'n7vl522rv6', title: '门外面', by: 'Pominis', at: '她把手机递过来。' }], ways: ['c1.a'] } });
  assert.deepEqual(old.parents, [{ storyId: 'n7vl522rv6', title: '门外面', author: 'Pominis', options: ['c1.a'] }]);
  assert.deepEqual(old.x, { ways: ['c1.a'] });
  const kept = story({
    credits: { author: 'Pominis' },
    x: {
      came: { storyId: 'n7vl522rv6', title: '门外面', by: 'Pominis' },
      from: [{ storyId: 'n7vl522rv6', title: '门外面', by: 'Pominis', at: '她把手机递过来。' }],
    },
  });
  const now = signed(kept, { name: '阿明' });
  assert.deepEqual(
    [now.author, now.story.parents.length],
    ['阿明', 1],
    'the name of the first maker, which it had kept, is no signature of who wrote on',
  );
  assert.equal(signed(kept).story.parents.length, 1, 'where nobody knows who sits here nothing is dropped');
  assert.equal(signed(kept, { name: 'Pominis' }).story.parents, undefined);
});
