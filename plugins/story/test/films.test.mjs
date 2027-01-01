/** Finished clips let go on the Studio: a story one can play at once, by their names or by the table that lies beside them. Needs ffmpeg. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { clipsIn, openStory, walkStory } from '../core.mjs';
import { openCut } from '../cuts.mjs';
import { layAside, storyOf } from '../scenes.mjs';
import { pack } from '../pack/pack.mjs';
import { readFilmFile } from '../../film/lib/film-core.mjs';

let box;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
/** A clip as an editor writes it: ready for every player; `codec` another one, `size` of another shape. */
const clip = (name, { codec = 'libx264', size = '320x180', seconds = 1 } = {}) =>
  ff('-f', 'lavfi', '-i', `testsrc2=s=${size}:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `sine=f=300:r=48000:d=${seconds}`, '-c:v', codec, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', '-shortest', join(box, name)); // prettier-ignore
before(async () => {
  box = await mkdtemp(join(tmpdir(), 'films-'));
  clip('1 门外.mp4');
  clip('2 电话.mov', { codec: 'mpeg4' });
  clip('10 天亮.mp4', { seconds: 2 });
  await writeFile(join(box, '3 坏的.mp4'), 'no film');
});
after(() => rm(box, { recursive: true, force: true }));
let n = 0;
/** Lays these files aside as the page does: { of }, and a place for the project that is made. */
async function dropped(files) {
  const of = `test0000${(n += 1)}${process.pid}`;
  for (const [path, file] of files) await layAside(of, path, createReadStream(join(box, file)));
  const root = await mkdtemp(join(box, 'project-'));
  return { of, root, begin: async () => ({ id: 'p', path: root }) };
}
const kept = async (root) => openStory(JSON.parse(await readFile(join(root, 'story/story.json'), 'utf8'))).story;
const nothingAside = async (of) => assert.ok(!(await readdir(tmpdir())).some((name) => name.includes(of)));

test('clips are one scene, one after the other in the order in which they were chosen, and its time line is what opens', async () => {
  const { of, root, begin } = await dropped(['10 天亮.mp4', '2 电话.mov', '3 坏的.mp4', '1 门外.mp4'].map((one) => [one, one]));
  const said = await storyOf(of, { lang: 'zh' }, begin);
  assert.deepEqual(said, { project: { id: 'p' }, scenes: 1, cut: 's1', left: ['3 坏的.mp4'] });
  const story = await kept(root);
  assert.deepEqual(Object.entries(story.nodes).map(([id, one]) => [id, one.title, one.next]), [['s1', '第 1 场', 'e1'], ['e1', '完', undefined]]); // prettier-ignore
  assert.equal(story.episode.aspect, '16:9');
  const items = clipsIn(story.studio.clips.s1.source);
  assert.ok(existsSync(join(root, story.studio.cover.item)), 'its card on the shelf has a picture');
  assert.deepEqual(items, ['assets/videos/10 天亮.mp4', 'assets/videos/2 电话.mp4', 'assets/videos/1 门外.mp4']);
  assert.deepEqual(
    await readFile(join(root, items[2])),
    await readFile(join(box, '1 门外.mp4')),
    'what every browser plays stays as it was cut',
  );
  const codec = execFileSync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=codec_name',
    '-of',
    'csv=p=0',
    join(root, items[1]),
  ]);
  assert.equal(String(codec).trim(), 'h264', 'and what some do not is written anew');
  assert.deepEqual(
    walkStory(story).findings.filter((one) => one.level === 'error'),
    [],
  );
  await openCut(root, story, 's1');
  const { tracks } = readFilmFile(await readFile(join(root, 'timelines/s1/film.html'), 'utf8')).value;
  const laid = tracks.flatMap((track) => track.clips);
  assert.deepEqual(laid.map(({ src }) => src.replace('../../', '')), items); // prettier-ignore
  assert.deepEqual(laid.map(({ at = 0 }) => Math.round(at)), [0, 2, 3]); // prettier-ignore
  const { left } = await pack({ root, story, keep: join(root, 'keep') });
  assert.deepEqual(
    left,
    [{ scene: 's1', what: 'clip', count: 2 }],
    'before they are cut together nobody takes the first of them for the scene',
  );
  await nothingAside(of);
});

test('from the first page each clip is a scene of its own, in that order, and the board is what opens', async () => {
  const { of, root, begin } = await dropped(['2 电话.mov', '3 坏的.mp4', '1 门外.mp4'].map((one) => [one, one]));
  const said = await storyOf(of, { lang: 'zh', each: true }, begin);
  assert.deepEqual(said, { project: { id: 'p' }, scenes: 2, left: ['3 坏的.mp4'] });
  const story = await kept(root);
  assert.deepEqual(Object.entries(story.nodes).map(([id, one]) => [id, one.title, one.next]), [['s1', '电话', 's2'], ['s2', '门外', 'e1'], ['e1', '完', undefined]]); // prettier-ignore
  assert.deepEqual(
    ['s1', 's2'].map((id) => clipsIn(story.studio.clips[id].source)),
    [['assets/videos/2 电话.mp4'], ['assets/videos/1 门外.mp4']],
  );
  await nothingAside(of);
});

test('a folder that comes with loose clips stands where it was let go, and what is in it by the names', async () => {
  const { of, root, begin } = await dropped([['9.mp4', '1 门外.mp4'], ['夜/10.mp4', '1 门外.mp4'], ['夜/2.mp4', '1 门外.mp4'], ['1.mp4', '1 门外.mp4']]); // prettier-ignore
  await storyOf(of, { lang: 'zh' }, begin);
  assert.deepEqual(clipsIn((await kept(root)).studio.clips.s1.source).map((path) => path.slice(14, -4)), ['9', '2', '10', '1']); // prettier-ignore
});

test('upright clips make an upright story, two of one name are two, and the folder they lie in is its title', async () => {
  clip('up.mp4', { size: '180x320', seconds: 2 });
  const { of, root, begin } = await dropped([['雨夜/a/01.mp4', 'up.mp4'], ['雨夜/b/01.mp4', '1 门外.mp4'], ['雨夜/.DS_Store', '3 坏的.mp4']]); // prettier-ignore
  await storyOf(of, { lang: 'zh' }, begin);
  const story = await kept(root);
  assert.deepEqual([story.episode.title, story.episode.aspect], ['雨夜', '9:16']);
  assert.deepEqual(clipsIn(story.studio.clips.s1.source), ['assets/videos/01.mp4', 'assets/videos/01 2.mp4']);
});

test('on an empty board they become the story of that project; over a clip that lies there already nothing is written', async () => {
  const { of, root } = await dropped([['1 门外.mp4', '1 门外.mp4']]);
  await mkdir(join(root, 'assets/videos'), { recursive: true });
  await writeFile(join(root, 'assets/videos/1 门外.mp4'), 'mine');
  assert.deepEqual(await storyOf(of, { root, lang: 'en' }), { scenes: 1, cut: 's1', left: [] });
  assert.deepEqual((await kept(root)).studio.clips.s1.source, { type: 'video', item: 'assets/videos/1 门外 2.mp4' });
  assert.equal((await kept(root)).nodes.s1.title, '门外', 'one alone gives the scene its name');
  assert.equal(await readFile(join(root, 'assets/videos/1 门外.mp4'), 'utf8'), 'mine');
});

test('nothing in it that is a film: it is said, and nothing is left behind', async () => {
  const one = await dropped([['3 坏的.mp4', '3 坏的.mp4']]);
  assert.deepEqual((await storyOf(one.of, {}, one.begin)).refused, {
    status: 422,
    code: 'unreadable',
    message: 'unreadable',
    files: ['3 坏的.mp4'],
  });
  const two = await dropped([['words.txt', '3 坏的.mp4']]);
  assert.equal((await storyOf(two.of, {}, two.begin)).refused.code, 'no_clips');
  assert.ok(!existsSync(join(two.root, 'story')));
  await nothingAside(one.of);
  await nothingAside(two.of);
});

test("a folder with a table is taken whole: its questions, its endings; a slip in it is said in the maker's own words, by the row", async () => {
  const table = (to) =>
    [
      '片段,问题,选项 1,去哪 1,选项 2,去哪 2,结局',
      '1 门外,开门吗？,开,2 电话,不开,10 天亮,',
      '2 电话,,,,,,他接了',
      `10 天亮,,,,,,${to}`,
    ].join('\n');
  await writeFile(join(box, 'good.csv'), table('没有人'));
  await writeFile(join(box, 'bad.csv'), table('没有人').replace('2 电话,不开', '5 不在,不开'));
  const files = ['1 门外.mp4', '2 电话.mov', '10 天亮.mp4'].map((one) => [`夜/${one}`, one]);
  const { of, root, begin } = await dropped([...files, ['夜/故事表.csv', 'good.csv']]);
  const said = await storyOf(of, { lang: 'en' }, begin);
  assert.equal(said.scenes, 3, JSON.stringify(said));
  assert.match(said.say, /3 个片段，1 处选择，2 个结局/);
  const story = await kept(root);
  assert.deepEqual(Object.values(story.nodes).filter(({ kind }) => kind === 'ending').map(({ title }) => title).sort(), ['他接了', '没有人'].sort()); // prettier-ignore
  assert.equal(story.languages.default, 'zh', 'in the language of the table, whatever the Studio speaks');
  assert.ok(Object.values(story.studio.clips).every(({ source }) => existsSync(join(root, source.item))));
  const wrong = await dropped([...files, ['夜/故事表.csv', 'bad.csv']]);
  const { refused } = await storyOf(wrong.of, { lang: 'en' }, wrong.begin);
  assert.equal(refused.code, 'table');
  assert.equal(refused.lines.length, 1, 'what has to be changed, and not what is only worth a look');
  assert.match(refused.lines[0], /^第 2 行.*5 不在/);
  const loose = await dropped([...files, ['故事表.csv', 'good.csv']].map(([path, file]) => [path.split('/').at(-1), file]));
  await storyOf(loose.of, { lang: 'zh' }, loose.begin);
  assert.equal((await kept(loose.root)).episode.title, '未命名的故事');
  await nothingAside(wrong.of);
});
