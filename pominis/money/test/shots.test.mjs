/** A clip made with OpenFilm's own node, or by an assistant's `pominis media get video`, goes to its line (shots.mjs): a real Studio, the stand-in speaks.   pominis/dev/test.sh shots */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { applyOps, clipSound, enumerateRoutes, forFile, fromFile, storyRoom } from '../../../plugins/story/core.mjs';
import { says, speechEnd } from '../shots.mjs';
import { harness, pause, until } from './harness.mjs';

process.env.POMINIS_SAMPLE = new URL('../../../story-kit/examples/last-train', import.meta.url).pathname; // the example of pictures and voices; the one in the sources is a film already
const LONG = { timeout: 120_000 };
const OMNI = 'google/gemini-omni-1.2-flash';
const HEYGEN = 'heygen/heygen-video-1';
const LAMPS = '到您家，还有两盏灯。今晚要关一盏。';
const TEXT = [
  ['广播：末班车。', 'ANNOUNCEMENT: Last train.'],
  [`老人（低哑）：${LAMPS}`, 'OLD MAN: Two lights left before yours.'],
  ['女人：妈妈下一站就到。', "WOMAN: Mommy's one stop away."],
  ['老人：白鹭洲，还是南湖？', 'OLD MAN: Heron Bay, or South Lake?'],
];
const lines = (language) => TEXT.map((one) => one[language]).join('\n');
const scene = (text, next) => ({ kind: 'scene', title: '一场', text, ...(next ? { next } : {}) });
const image = (name) => `assets/image/${name}.png`;
const sound = (name) => `assets/audio/vo/${name}.m4a`;
const STORY = {
  format: 'interactive-story',
  episode: { id: 'one', title: '关一盏灯', aspect: '9:16' },
  languages: { default: 'zh', text: ['zh', 'en'] },
  start: 's1',
  nodes: {
    s1: scene({ zh: lines(0), en: lines(1) }, 's2'),
    s2: scene('女人：打错了。\n（她放下电话。）', 's3'),
    s3: scene('老人：您看，不难。', 's4'),
    s4: scene('（车开走了。）', 'e1'),
    e1: { kind: 'ending', title: '到家' },
  },
  clips: {
    s1: {
      pictures: [
        { item: image('car') },
        { item: image('key'), from: 2 },
        { item: image('man'), from: 2, at: 0.46 },
        { item: image('woman'), from: 3 },
        { item: image('box'), from: 3, at: 0.6 },
        { item: image('ask'), from: 4 },
      ],
      voices: {
        zh: { [TEXT[1][0]]: sound('two'), [TEXT[2][0]]: sound('three'), [TEXT[3][0]]: sound('four') },
        en: { [TEXT[1][1]]: sound('en') },
      },
    },
    s2: { pictures: [{ item: image('shared') }, { item: image('shared'), from: 2, area: [0.1, 0.1, 0.6] }] },
    s3: { pictures: [{ item: image('shared') }] },
    s4: { pictures: [{ item: image('car') }, { item: image('shared'), at: 0.5 }] },
  },
};
let h;
let project;
let folder;
before(async () => {
  h = await harness();
});
after(() => h.close());
const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(args[0], args.slice(1), { encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return stdout.trim();
};
const long = (path) => Number(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(folder, path)));
/** A project with that story, its pictures, and voices of two seconds. */
async function fresh() {
  folder = join(h.root, 'projects', `p${Math.random().toString(36).slice(2, 8)}`);
  for (const dir of ['story', 'assets/image', 'assets/audio/vo']) mkdirSync(join(folder, dir), { recursive: true });
  const { clips, ...story } = structuredClone(STORY);
  write(fromFile({ ...story, formatVersion: 1, x: { studio: { clips } } }));
  const items = Object.values(clips).flatMap((clip) => clip.pictures.map(({ item }) => item));
  [...new Set(items)].forEach((item, n) => {
    run('ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', `testsrc2=s=180x320,hue=h=${n * 40}`, '-frames:v', '1', join(folder, item));
  });
  for (const name of ['two', 'three', 'four', 'en'])
    run('ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=f=200:d=2', join(folder, sound(name)));
  ({ project } = await h.call('open', { path: folder, fallback: 0 }));
  await making('/pictures'); // as a page does that is open
}
const read = () => fromFile(JSON.parse(readFileSync(join(folder, 'story/story.json'), 'utf8')));
const write = (story) => writeFileSync(join(folder, 'story/story.json'), JSON.stringify(forFile(story)));
const clip = (id) => read().studio.clips[id];
const making = (what = '', body) => h.call(`pominis/making/${project.id}${what}`, body);
const record = () => Object.values(JSON.parse(readFileSync(join(folder, '.openfilm/media-made.json'), 'utf8')).made);
const voiceIn = (film) => clipSound(film).voice;
let count = 0;
/** What OpenFilm's canvas asks for a node; with the assistants' key it is their command. The file it becomes. */
async function made(picture, prompt, { key, seconds = 4 } = {}) {
  const out = `take-${(count += 1)}`;
  const args = { out, prompt, 'first-frame': image(picture), duration: String(seconds), 'aspect-ratio': '9:16' };
  const said = await h.call('get', { folder, verb: 'video', args, via: 'openrouter', model: OMNI, yes: true }, key);
  assert.equal(said.ok, true, JSON.stringify(said));
  return `assets/video/${out}.mp4`;
}
const lands = (file) => until(async () => (await making()).landed.find((one) => one.file === file), 20_000);

test('the words of a line stand in the prompt, in quotation marks or as a whole sentence; one short word that is told is nobody speaking', () => {
  assert.ok(says(`老人（低哑，慢）：“${LAMPS}”`, LAMPS));
  assert.ok(says('He says: "Two lights left, before yours"', 'Two lights left before yours.'));
  assert.ok(says('他慢慢地说：到您家还有两盏灯，今晚要关一盏', LAMPS));
  assert.ok(says('“到您家，”他停了一下，“还有两盏灯。今晚要关一盏。”', LAMPS));
  assert.ok(!says('灯光很好，他没有说话', '好。'));
  assert.ok(says('老人：“好。”', '好。'));
  assert.ok(!says('他抬头，嘴闭着', LAMPS) && !says('', ''));
  assert.ok(!says('他看了你很久，没有动', '他看了你很久。', false), 'what is told may be what happens');
});
test('where somebody has finished speaking is found over the noise of a train, and over a loud end that comes too late to be theirs', async () => {
  const at = join(h.root, 'train.wav');
  const mixed = async (more, most) => {
    const parts = `sine=f=400:d=6,volume='if(between(t,1,3.2),2.4,0)':eval=frame[a];anoisesrc=a=0.06:d=6:c=pink:seed=4[b]${more};[a][b]`;
    run('ffmpeg', '-y', '-v', 'error', '-filter_complex', `${parts}${more ? '[c]amix=3' : 'amix=2'}:normalize=0`, at);
    return speechEnd(at, most);
  };
  for (const [more, most] of [
    ['', 4],
    [`;sine=f=700:d=6,volume='if(gt(t,4.5),2,0)':eval=frame[c]`, 2.9],
  ]) {
    const end = await mixed(more, most);
    assert.ok(end > 3.1 && end < 3.5, `${end}`);
  }
});
test(
  'three made at once are all on record and at their lines, each with its voice in the language that is spoken; the other pictures stay, and one step takes each back',
  LONG,
  async () => {
    await fresh();
    const was = read();
    const files = await Promise.all([
      made('man', `老人（低哑，慢）：“${LAMPS}”`),
      made('woman', '女人对着电话笑：“妈妈下一站就到。”'),
      made('ask', '老人：“白鹭洲，还是南湖？”'),
    ]);
    const ways = await Promise.all(files.map(lands));
    assert.deepEqual(
      record()
        .map((one) => one.path)
        .sort(),
      [...files].sort(),
    );
    const { pictures, voices } = clip('s1');
    assert.deepEqual(
      pictures.map(({ video: _v, ...one }) => one),
      was.studio.clips.s1.pictures,
      'every picture is where it was',
    );
    const said = TEXT.slice(1).map(([line]) => voices.zh[line]);
    assert.deepEqual(said, files.map(voiceIn));
    assert.deepEqual(voices.en, was.studio.clips.s1.voices.en);
    const [two, three] = said.map(long);
    assert.ok(two > 2.5 && two < 4 && three < two, `as long as somebody speaks: ${two}, ${three}`);
    // the second picture of its line moves on from the moment it comes, so that lips and voice agree
    const part = pictures[2].video;
    const { seconds } = JSON.parse(readFileSync(join(folder, '.openfilm/sounds.json'), 'utf8'))[said[0]];
    assert.equal(part, files[0].replace('.mp4', `-from-${Math.round(460 * seconds)}.mp4`));
    assert.ok(Math.abs(long(part) - (long(files[0]) - 0.46 * two)) < 0.1, `${long(part)} of ${long(files[0])}`);
    assert.deepEqual([pictures[3].video, pictures[4].video, pictures[5].video], [files[1], undefined, files[2]]);
    assert.ok((await making()).spent.count.video === 3, 'and what they cost is in the sum');
    // back, in the order somebody would press
    const back = (await making()).landed.toReversed().reduce((story, one) => applyOps(story, one.inverse).story, read());
    assert.deepEqual(back.studio.clips.s1, was.studio.clips.s1);
    assert.equal(ways.length, 3);
    for (const item of [sound('two'), ...files]) assert.ok(existsSync(join(folder, item)), 'nothing is thrown away');
    // in Cut it plays at its own speed, silent beside its voice, and then its last picture stands
    await h.call(`plugins/story/projects/${project.id}/scenes/s1/cut`, {});
    const film = readFileSync(join(folder, 'timelines/s1/film.html'), 'utf8');
    const tag = /<video id="pic-4"[^>]*>/.exec(film)[0];
    assert.ok(tag.includes(files[1]) && !tag.includes('speed=') && tag.includes('volume="0"'), tag);
    assert.match(film, /<img id="pic-3-end"/);
    const way = await h.call(`plugins/story/projects/${project.id}/story/way`, { route: '_' });
    const whole = readFileSync(join(folder, way.folder, 'film.html'), 'utf8');
    assert.match(whole, /<video id="s1-pic-4"[^>]*take/);
    assert.ok(!/<video id="s1-pic-[346]"[^>]*speed=/.test(whole), 'and so it does in the film of one way');
  },
);
test('a clip whose pictures begin after its sound, as HeyGen writes them, has a picture from its first moment on', LONG, async () => {
  await fresh();
  const film = join(h.root, 'late.mp4');
  const speaks = ['-f', 'lavfi', '-i', 'sine=f=400:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac'];
  run('ffmpeg', '-y', '-v', 'error', '-itsoffset', '0.083', '-f', 'lavfi', '-i', 'testsrc2=s=180x320:r=24:d=3', ...speaks, film);
  const begins = (path) =>
    Number(run('ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=start_time', '-of', 'csv=p=0', path));
  assert.ok(begins(film) > 0.08);
  h.service.control({ film });
  try {
    const said = await made('woman', '女人：“妈妈下一站就到。”');
    await lands(said);
    const [, , , { video }] = clip('s1').pictures;
    assert.equal(video, said.replace('.mp4', '-from-0.mp4'));
    assert.equal(begins(join(folder, video)), 0);
    assert.equal(clip('s1').voices.zh[TEXT[2][0]], voiceIn(said));
  } finally {
    h.service.control({ film: null });
  }
});
test('a line lasts as long as its recording did, also when that ends on silence: the scene keeps its pace', LONG, async () => {
  await fresh();
  const quiet = ['-af', 'apad=whole_dur=5', '-t', '5'];
  run('ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=f=400:d=1.2', ...quiet, join(folder, sound('three')));
  const film = await made('woman', '女人：“妈妈下一站就到。”', { seconds: 6 });
  await lands(film);
  const now = long(clip('s1').voices.zh[TEXT[2][0]]);
  assert.ok(now > 4.2 && now <= 5, `${now}`);
});
test(
  'who says a line is seen from its first word on, unless another picture of the line comes first; back is as it was',
  LONG,
  async () => {
    await fresh();
    const story = read();
    story.studio.clips.s1.pictures = story.studio.clips.s1.pictures.filter(({ item }) => item !== image('key'));
    write(story);
    const [was] = [clip('s1').pictures];
    assert.deepEqual(was[1], { item: image('man'), from: 2, at: 0.46 });
    const film = await made('man', `老人：“${LAMPS}”`);
    const { inverse } = await lands(film);
    assert.deepEqual(clip('s1').pictures[1], { item: image('man'), from: 2, video: film });
    assert.deepEqual(applyOps(read(), inverse).story.studio.clips.s1.pictures, was);
  },
);
test(
  'nobody speaks: the picture moves in each scene that shows it, once, and no voice is touched; somebody does: only at that line',
  LONG,
  async () => {
    await fresh();
    const [quiet, spoken] = await Promise.all([made('shared', '她的手停住，嘴闭着'), made('car', '车灯一格一格地亮')]);
    await Promise.all([quiet, spoken].map(lands));
    const at = () => ['s2', 's3', 's4'].map((id) => clip(id).pictures.map((one) => one.video ?? null));
    /* in the first of them it goes to the silent line, which is the last there: the next scene begins with that very picture, and goes on from where it has stopped */
    assert.deepEqual(at(), [[null, quiet], [null], [spoken, quiet]]);
    assert.equal(at()[0].filter(Boolean).length, 1, 'not twice in a row');
    assert.equal(clip('s1').pictures[0].video, spoken);
    assert.equal(clip('s2').voices, undefined);
    const said = await made('shared', '老人看着你：“您看，不难。”');
    await lands(said);
    assert.equal(clip('s3').pictures[0].video, said);
    assert.equal(clip('s3').voices.zh['老人：您看，不难。'], voiceIn(said));
    assert.ok(!JSON.stringify([clip('s2'), clip('s4')]).includes(said));
    // one picture under a spoken and under a silent line: what comes later without a word does not close the mouth of who speaks
    const speaks = await made('shared', '女人：“打错了。”');
    await lands(speaks);
    const later = await made('shared', '她把电话放下，嘴闭着');
    await lands(later);
    assert.deepEqual(
      clip('s2').pictures.map(({ video }) => video),
      [speaks, later],
    );
  },
);
test(
  'words that were changed while it was made: it goes nowhere by itself and is offered at its picture; an older version chosen on the node is the one that plays',
  LONG,
  async () => {
    await fresh();
    const [first, second] = [await made('ask', '老人：“白鹭洲，还是南湖？”'), await made('ask', '老人很急：“白鹭洲，还是南湖？”')];
    await lands(second);
    const now = () => [clip('s1').pictures[5].video, clip('s1').voices.zh[TEXT[3][0]]];
    assert.deepEqual(now(), [second, voiceIn(second)]);
    assert.equal((await making('/land', { path: first })).landed, true);
    assert.deepEqual(now(), [first, voiceIn(first)]);
    assert.equal((await making('/land', { path: first })).landed, false, 'it is there already');
    const late = made('woman', '女人：“妈妈下一站就到。”');
    await pause(1500);
    const story = read();
    story.nodes.s1.text.zh = story.nodes.s1.text.zh.replace('妈妈下一站就到', '喂，听得见吗');
    write(story);
    const file = await late;
    await pause(2500);
    assert.ok(!readFileSync(join(folder, 'story/story.json'), 'utf8').includes(file));
    assert.deepEqual((await making('/pictures')).films[image('woman')], [file]);
  },
);
test(
  'a picture that was drawn out of its line onto the board: the clip made of it stands at that line again, among the others',
  LONG,
  async () => {
    await fresh();
    const was = read();
    const all = was.studio.clips.s1.pictures;
    const { revision } = await h.call(`plugins/story/projects/${project.id}/story`);
    const operations = [{ op: 'setPictures', node: 's1', pictures: all.filter((_, n) => n !== 2) }];
    await h.call(`plugins/story/projects/${project.id}/story/apply`, { expectedRevision: revision, operations });
    const file = await made('man', `老人：“${LAMPS}”`);
    await lands(file);
    const { pictures } = clip('s1');
    assert.deepEqual(
      pictures.map(({ video: _v, ...one }) => one),
      all,
    );
    assert.match(pictures[2].video, /-from-\d+\.mp4$/);
    // the only picture of a scene
    const { revision: next } = await h.call(`plugins/story/projects/${project.id}/story`);
    const none = [{ op: 'setPictures', node: 's3', pictures: null }];
    await h.call(`plugins/story/projects/${project.id}/story/apply`, { expectedRevision: next, operations: none });
    const said = await made('shared', '老人：“您看，不难。”');
    await pause(2500);
    assert.ok(!JSON.stringify(read()).includes(said), 'it stands in other scenes, and nobody says that there');
  },
);
test(
  'one picture that is to move, also one that moves already: its price, its own row on the board, and an assistant says what happens in it; a scene laid afterwards joins it',
  LONG,
  async () => {
    ({ project } = await h.call('plugins/story/sample', { language: 'zh' }));
    ({ project } = await h.call(`projects/${project.id}/duplicate`, { name: 'one picture' }));
    folder = project.path ?? (await h.call('projects')).projects.find((one) => one.id === project.id).path;
    await making('/pictures');
    const film = (picture, more = {}) => making('/film', { scene: 's1', ...(picture ? { picture } : {}), ...more });
    const { pictures } = clip('s1');
    const door = pictures.findIndex((one) => one.video) + 1; // moves already
    const face = pictures.findIndex((one) => one.item.endsWith('8815440a9408.jpg')) + 1;
    const [quiet, says_] = [await film(door), await film(face)];
    assert.deepEqual([quiet.count, says_.count, says_.seconds, says_.amount], [1, 1, 5, 0.25]);
    assert.equal((await film(99)).count, 0);
    const laid = await film(face, { lay: true });
    const board = () => JSON.parse(readFileSync(join(folder, '.openfilm/canvas.json'), 'utf8')).nodes;
    assert.equal(laid.ids.length, 1);
    assert.equal(board().find((one) => one.id === laid.ids[0]).model, HEYGEN);
    assert.ok(laid.box.width > 600 && laid.box.height < 500, JSON.stringify(laid.box));
    assert.equal(board().find((one) => 'group' in one).group, '末班车 · 1 个镜头');
    const bin = join(import.meta.dirname, '../../../packages/openfilm/bin/openfilm.mjs');
    const env = { ...process.env, OPENFILM_HOME: join(h.root, 'home'), OPENFILM_LIBRARY: join(h.root, 'projects'), CLAUDECODE: '1' };
    const command = (...args) => spawnSync(process.execPath, [bin, 'story', ...args], { cwd: folder, env, encoding: 'utf8' });
    for (const how of ['门把手按下去，停在那里', '门开了一条缝']) {
      const said = command('film', 's1', '--picture', String(door), '--how', how);
      assert.match(said.stdout, new RegExp(`Picture ${door} of s1 lies on the canvas[\\s\\S]*nobody speaks: ${how}`), said.stderr);
    }
    const notes = board().filter((one) => one.text);
    assert.deepEqual([notes.length, notes.some((one) => one.text === '门开了一条缝')], [2, true], 'said anew, it is the same shot');
    const video = board().find((one) => one.make === 'video' && one.id !== laid.ids[0]);
    // the first of the list is a Seedance, which refuses people who look real: the card says who films it
    assert.deepEqual([video.opts.mode, video.model], ['first', OMNI]);
    assert.match(video.prompt, /做完就停在那里，不退回开头的样子/);
    const all = await film(null, { lay: true });
    assert.deepEqual([all.count, all.ids], [3, ['film-s1']]);
    assert.equal(board().find((one) => 'group' in one).group, '末班车 · 4 个镜头');
    assert.equal(board().filter((one) => one.make === 'video').length, 4);
    // it stands still again, for nothing
    assert.match(command('still', 's1', String(door)).stdout, /stands still again/);
    assert.equal(clip('s1').pictures[door - 1].video, undefined);
  },
);
test(
  'what there is to film: this scene, one whole way, everything, the dearest last; the way one has played last goes first; its scenes are laid at once, and "Make all" says what it comes to',
  LONG,
  async () => {
    ({ project } = await h.call('plugins/story/sample', { language: 'zh' }));
    ({ project } = await h.call(`projects/${project.id}/duplicate`, { name: 'a whole way' }));
    folder = project.path ?? (await h.call('projects')).projects.find((one) => one.id === project.id).path;
    await making('/pictures');
    const ways = () => making('/film', { ways: true, scene: 's1' });
    const first = await ways();
    assert.deepEqual([first.scene.id, first.scene.count, first.scene.amount, first.way.played], ['s1', 3, 0.75, false]);
    assert.ok(first.scene.count < first.way.count && first.way.count < first.all.count, JSON.stringify(first));
    assert.ok(first.scene.amount < first.way.amount && first.way.amount < first.all.amount);
    assert.equal(first.whole, false, 'nothing of it is video');
    // for whom the whole scene costs too much: one shot of it, laid alone, with the panel that makes it
    const { picture, count, amount } = first.scene.one;
    assert.deepEqual([count, amount], [1, 0.25]);
    const single = await making('/film', { scene: 's1', picture, lay: true });
    assert.match(single.ids.join(), /^film-s1-[0-9a-f]{8}-video$/);
    assert.ok(
      !existsSync(join(folder, `assets/video/${single.ids[0]}.mp4`)) && !(await making()).landed.length,
      'laid, and nothing is made',
    );
    const story = read();
    const { routes } = enumerateRoutes(story);
    const other = routes.find(({ endingId, nodes }) => endingId !== first.way.ending && nodes.length > first.way.scenes.length);
    const { revision } = await h.call(`plugins/story/projects/${project.id}/story`);
    const operations = [{ op: 'markRouteTested', route: other.key, at: new Date().toISOString() }];
    await h.call(`plugins/story/projects/${project.id}/story/apply`, { expectedRevision: revision, operations });
    const { way } = await ways();
    assert.deepEqual([way.played, way.ending], [true, other.endingId]);
    assert.ok(way.scenes.every((id) => other.nodes.includes(id)));
    const laid = await making('/film', { scenes: way.scenes });
    assert.deepEqual(
      laid.ids,
      way.scenes.map((id) => `film-${id}`),
    );
    const { nodes } = JSON.parse(readFileSync(join(folder, '.openfilm/canvas.json'), 'utf8'));
    const groups = nodes.filter((one) => 'group' in one);
    assert.ok(groups.every((one) => one.x >= laid.box.x && one.x + one.w <= laid.box.x + laid.box.width + 1));
    const videos = nodes.filter((one) => one.make === 'video');
    assert.equal(videos.length, way.count);
    /* as a card would send them (pominis/page/cards.tsx) */
    const runs = videos.map(({ make, via, model, opts }) => ({
      verb: make,
      via,
      model,
      args: { duration: String(opts.sec), ...(opts.mode === 'omni' ? { voice: 'a.wav' } : {}) },
    }));
    assert.equal((await making('/cost', { runs })).amount, way.amount, 'the button on the board says what the menu has said');
    assert.equal((await making('/cost', { runs: [{ verb: 'cutout', args: {} }] })).amount, null);
    assert.equal((await ways()).way.count, way.count, 'what lies there and is not made is still to be made');
    const bin = join(import.meta.dirname, '../../../packages/openfilm/bin/openfilm.mjs');
    const env = { ...process.env, OPENFILM_HOME: join(h.root, 'home'), OPENFILM_LIBRARY: join(h.root, 'projects'), CLAUDECODE: '1' };
    const said = spawnSync(process.execPath, [bin, 'story', 'film', 'way'], { cwd: folder, env, encoding: 'utf8' });
    assert.match(
      said.stdout,
      new RegExp(`${way.count} shots in ${way.scenes.length} scenes[\\s\\S]*about \\$${way.amount.toFixed(2)}`),
      said.stderr,
    );
  },
);
test(
  'a storyboard is done once one way through it is video from beginning to end, whatever of the other ways still stands',
  LONG,
  async () => {
    ({ project } = await h.call('plugins/story/sample', { language: 'zh' }));
    ({ project } = await h.call(`projects/${project.id}/duplicate`, { name: 'one way as video' }));
    folder = project.path ?? (await h.call('projects')).projects.find((one) => one.id === project.id).path;
    await making('/pictures');
    const ways = () => making('/film', { ways: true, scene: 's1' });
    const { way, whole } = await ways();
    assert.equal(whole, false);
    await making('/film', { scenes: way.scenes });
    const { nodes, edges } = JSON.parse(readFileSync(join(folder, '.openfilm/canvas.json'), 'utf8'));
    /* as "Make all" asks for them, all at once */
    const asked = nodes
      .filter((one) => one.make === 'video')
      .map(async ({ id, prompt, opts }) => {
        const given = edges.filter(({ to }) => to === id).map(({ from }) => nodes.find((one) => one.id === from));
        const [words, picture, voice] = [given[0].text, given[1].path, given[2]?.path];
        const args = {
          ...{ out: id, prompt: `${words}\n\n${prompt}`, duration: String(opts.sec) },
          ...(voice ? { 'input-reference': [picture], voice } : { 'first-frame': picture }),
        };
        const got = await h.call('get', { folder, verb: 'video', args, via: 'openrouter', model: voice ? HEYGEN : OMNI, yes: true });
        assert.equal(got.ok, true, JSON.stringify(got));
      });
    await Promise.all(asked);
    const now = await until(async () => ((one) => one.whole && one)(await ways()), 80_000);
    assert.ok(now, JSON.stringify(await ways()));
    assert.ok(now.all.count > 0, 'the other ways are pictures still');
  },
);
test('a picture that comes back in the next silent line, nearer, is one shot: counted, priced and laid once', LONG, async () => {
  ({ project } = await h.call('plugins/story/sample', { language: 'zh' }));
  ({ project } = await h.call(`projects/${project.id}/duplicate`, { name: 'comes back' }));
  folder = project.path ?? (await h.call('projects')).projects.find((one) => one.id === project.id).path;
  await making('/pictures');
  const { count: before } = await making('/film', { scene: 's1' });
  const story = read();
  const { text } = story.nodes.s1;
  const from = text.zh.split('\n').length + 1;
  text.zh += '\n（他不说话。）\n（他还是不说话。）';
  const { pictures } = story.studio.clips.s1;
  const { item } = pictures.find((one) => one.item.endsWith('8815440a9408.jpg'));
  pictures.push({ item, from }, { item, from: from + 1, area: [0.1, 0.1, 0.6] });
  write(story);
  const laid = await making('/film', { scene: 's1', lay: true });
  assert.deepEqual([laid.count, laid.ids], [before + 1, ['film-s1']], JSON.stringify(laid));
  // made, it is seen at one of the two; the other stays as it is, and is no shot that lacks
  const now = async () => (await making('/film', { ways: true, scene: 's1' })).scene.count;
  assert.equal(await now(), before + 1);
  const made = read();
  made.studio.clips.s1.pictures.at(-2).video = 'assets/video/quiet.mp4';
  write(made);
  assert.equal(await now(), before);
});
test('under a question, with a clock or without, the last shot is not over when it ends', LONG, async () => {
  ({ project } = await h.call('plugins/story/sample', { language: 'zh' }));
  ({ project } = await h.call(`projects/${project.id}/duplicate`, { name: 'in time' }));
  folder = project.path ?? (await h.call('projects')).projects.find((one) => one.id === project.id).path;
  await making('/pictures');
  const story = read();
  story.nodes.s1.text.zh += '\n（他不说话。）';
  const { pictures } = story.studio.clips.s1;
  const { item } = pictures.find((one) => one.item.endsWith('8815440a9408.jpg'));
  pictures.push({ item, from: story.nodes.s1.text.zh.split('\n').length });
  const ask = story.nodes[story.nodes.s1.next];
  assert.equal(ask.kind, 'choice');
  const prompts = async () => {
    write(story);
    const { nodes } =
      (await making('/film', { scene: 's1', lay: true })) && JSON.parse(readFileSync(join(folder, '.openfilm/canvas.json'), 'utf8'));
    return nodes.filter((one) => one.make === 'video').map((one) => /还来得及拦住/.test(one.prompt));
  };
  assert.equal((await prompts()).filter(Boolean).length, 1, 'only the one that waits under the question');
});
test(
  'a scene of the example as film: three shots with their price, laid once on the canvas as OpenFilm lays them, by a person or an assistant, each with the recording of its line; what comes of them is theirs, and changed words are another shot',
  LONG,
  async () => {
    await pause(200); // a command has stood in the way of everything: a connection that was closed meanwhile is noticed first
    await h.call('plugins/story/sample', { language: 'en' }); // it lies there in English until somebody chooses another language
    ({ project } = await h.call('plugins/story/sample', { language: 'zh' }));
    folder = (await h.call('projects')).projects.find((one) => one.id === project.id).path;
    const film = (id, more = {}) => making('/film', { scene: id, ...more });
    const offer = await film('s1');
    assert.deepEqual([offer.count, offer.seconds, offer.amount, offer.model], [3, 15, 0.75, 'HeyGen Video']);
    const board = () => JSON.parse(readFileSync(join(folder, '.openfilm/canvas.json'), 'utf8'));
    assert.ok(!existsSync(join(folder, '.openfilm/canvas.json')), 'to ask changes nothing');
    const laid = await film('s1', { lay: true });
    assert.deepEqual(laid.ids, ['film-s1']);
    const [group, ...nodes] = board().nodes.toSorted((a, b) => Number('group' in b) - Number('group' in a));
    assert.deepEqual([group.group, nodes.length, nodes.every((one) => one.parent === 'film-s1')], ['末班车 · 3 个镜头', 12, true]);
    const videos = nodes.filter((one) => one.make === 'video');
    assert.deepEqual(
      videos.map(({ opts, via, model }) => ({ ...opts, via, model })),
      videos.map(() => ({ ratio: '9:16', sec: 5, mode: 'omni', via: 'openrouter', model: HEYGEN })),
    );
    const own = clip('s1').voices.zh; // each has the very recording of its line, wired into it after the words and the picture
    const recordings = videos.map(({ id }) => nodes.find((one) => one.id === id.replace('video', 'voice')).path);
    assert.deepEqual(
      recordings,
      Object.values(own).filter((one) => recordings.includes(one)),
    );
    for (const { id } of videos)
      assert.deepEqual(
        board()
          .edges.filter((one) => one.to === id)
          .map((one) => one.from),
        ['words', 'picture', 'voice'].map((what) => id.replace('video', what)),
      );
    const [words] = nodes.filter((one) => one.text);
    assert.match(words.text, /^老人（.+）：“到您家，还有两盏灯。今晚要关一盏。”$/);
    assert.equal(board().edges.length, 9);
    const shown = nodes.find((one) => one.id === videos[0].id.replace('video', 'picture')).path;
    assert.ok(shown.endsWith('8815440a9408.jpg'), 'the face, and not the hand with the key');
    assert.equal((await film('s1')).count, 0, 'what lies there is not offered again');
    await film('s1', { lay: true });
    assert.equal(board().nodes.length, 13, 'pressed twice, it lies there once');
    // of two pictures of the one who speaks it is the one that is seen longer
    const third_ = (await film('s3', { lay: true })) && board().nodes.find((one) => one.text?.includes('她不知道有过'));
    assert.equal(board().nodes.find((one) => one.id === third_.id.replace('words', 'picture')).path, clip('s3').pictures[1].item);
    // an assistant's command lays another scene beside it
    const bin = join(import.meta.dirname, '../../../packages/openfilm/bin/openfilm.mjs');
    const env = { ...process.env, OPENFILM_HOME: join(h.root, 'home'), OPENFILM_LIBRARY: join(h.root, 'projects'), CLAUDECODE: '1' };
    const said = spawnSync(process.execPath, [bin, 'story', 'film', 's5'], { cwd: folder, env, encoding: 'utf8' });
    assert.match(
      said.stdout,
      /5 shots of s5 lie on the canvas[\s\S]*line 3, \d s, in their own voice: 妈[\s\S]*Together about \$\d\.\d\d with .*HeyGen Video/,
      said.stderr,
    );
    const groups = () => board().nodes.filter((one) => 'group' in one);
    assert.equal(groups().length, 3);
    const clear = () => {
      const [room, laid] = [storyRoom(read()), groups().map((one) => ({ ...one, width: one.w, height: one.h }))];
      const meets = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      return laid.every((a, n) => [...room, ...laid.slice(n + 1)].every((b) => !meets(a, b)));
    };
    assert.ok(clear(), 'they lie beside the story and its people, none on another');
    // as the canvas asks for a node: its words, then what stands on the node
    const take = async (n) => {
      const text = nodes.find((one) => one.id === videos[n].id.replace('video', 'words')).text;
      const picture = nodes.find((one) => one.id === videos[n].id.replace('video', 'picture')).path;
      const args = {
        out: `shot-${n}`,
        prompt: `${text}\n\n${videos[n].prompt}`,
        'input-reference': [picture],
        voice: recordings[n],
        duration: '5',
      };
      const got = await h.call('get', { folder, verb: 'video', args, via: 'openrouter', model: HEYGEN, yes: true });
      assert.equal(got.ok, true, JSON.stringify(got));
      await lands(`assets/video/shot-${n}.mp4`);
    };
    // somebody speaks while the picture of the line before still stands: a clip that begins at that line
    const [asks] = board().nodes.filter((one) => one.text?.includes('米米是谁'));
    const item = board().nodes.find((one) => one.id === asks.id.replace('words', 'picture')).path;
    const args = { out: 'who', prompt: asks.text, 'first-frame': item, duration: '5' };
    const who = h.call('get', { folder, verb: 'video', args, via: 'openrouter', model: OMNI, yes: true });
    assert.match(item, /-end-[0-9a-f]{6}\.png$/, 'it goes on from the last frame of what has moved in the line before');
    const before = clip('s5').pictures.length;
    await Promise.all([...[0, 1, 2].map(take), who.then(() => lands('assets/video/who.mp4'))]);
    const third = clip('s5').pictures.filter((one) => one.from === 3);
    assert.deepEqual(
      [clip('s5').pictures.length, third.length, third[0].item, third[0].video],
      [before + 1, 1, item, 'assets/video/who.mp4'],
    );
    run(process.execPath, join(import.meta.dirname, '../../../plugins/story/pack/cli.mjs'), folder, join(h.root, 'one.zip')); // and leaves the Studio whole
    const story = read();
    const line = story.nodes.s1.text.zh.split('\n')[3];
    story.nodes.s1.text.zh = story.nodes.s1.text.zh.replace(line, '女人：妈妈马上就到家了。');
    write(story);
    const again = await film('s1', { lay: true });
    assert.equal(again.count, 1);
    const now = board().nodes.filter((one) => one.parent === 'film-s1');
    assert.equal(now.length, 15, 'the new words have no recording yet, so none lies there');
    assert.ok(
      now.some((one) => one.text?.includes('妈妈马上就到家了')) && now.some((one) => one.text?.includes('没过十二点')),
      'the old one stays',
    );
    // a row that is taken away leaves no hole: what is laid next closes it up, and the group is as high as its rows
    const shot = now.find((one) => one.text?.includes('今晚要关一盏')).id.replace('-words', '');
    const agent = (body) => h.call(`plugins/canvas/agent?project=${project.id}`, { folder, board: 'main', ...body }, h.studio.agentKey);
    const ops = ['words', 'voice', 'picture', 'video'].map((what) => ({ op: 'remove', id: `${shot}-${what}` }));
    assert.equal((await agent({ ops, base: (await agent({})).rev })).ok, true);
    const { nodes: s1 } = read();
    write({
      ...read(),
      nodes: { ...s1, s1: { ...s1.s1, text: { ...s1.s1.text, zh: s1.s1.text.zh.replace('妈妈马上就到家了', '妈妈快到了') } } },
    });
    assert.equal((await film('s1', { lay: true })).count, 1);
    const row = groups().find((one) => one.id === 'film-s1');
    const tops = board()
      .nodes.filter((one) => one.parent === 'film-s1' && one.make === 'video')
      .map((one) => one.y)
      .sort((a, b) => a - b);
    assert.deepEqual([tops, row.h], [[52, 472, 892, 1312], 1694]);
    assert.ok(clear());
    // whoever has chosen a model gets that one, and one that takes no recording is given none
    const [ours] = [await film('s4')];
    await h.use('video', { key: `openrouter/${OMNI}`, via: 'openrouter' });
    const theirs = await film('s4');
    assert.deepEqual([theirs.count, theirs.model, theirs.maker], [ours.count, 'Gemini Omni 1.2 Flash', null]);
    assert.match(ours.model, /HeyGen Video/);
    await film('s4', { lay: true });
    const [last] = board().nodes.filter((one) => one.make === 'video' && one.parent === 'film-s4');
    assert.deepEqual([last.opts.mode, last.model, last.via], ['first', undefined, undefined]);
  },
);
test(
  'a scene of a series that is filmed has no still left once its shots are made: as many as were said, for the sum that was said; what is being made is not offered meanwhile, nor what is done',
  LONG,
  async () => {
    const p = await h.project({ zh: false, film: true, heard: false });
    ({ folder, id: project } = { folder: p.folder, id: { id: p.id } });
    await p.press('looks');
    await p.done('looks');
    await p.press('sample', { agree: true });
    await p.done('sample');
    /* somebody has come back to the first picture, nearer, as an older plan has it: the same clip goes on there */
    const before = read();
    const { pictures } = before.studio.clips.s1;
    const [first] = pictures;
    pictures.push({ item: first.item, area: [0.2, 0.1, 0.6], from: pictures.at(-1).from, at: 0.5 });
    write(before);
    await pause(400);
    const ways = async () => making('/film', { ways: true, scene: 's1' });
    const { scene } = await ways();
    const board = () => JSON.parse(readFileSync(join(folder, '.openfilm/canvas.json'), 'utf8'));
    await making('/film', { scenes: ['s1'] });
    const { nodes, edges } = board();
    const videos = nodes.filter((one) => one.make === 'video');
    assert.deepEqual([videos.length, new Set(videos.map(({ id }) => id)).size], [scene.count, scene.count]);
    const items = new Set(pictures.map(({ item }) => item));
    assert.equal(videos.length, items.size, 'a shot for every picture, whoever is in it');
    const runs = videos.map(({ make, via, model, opts }) => ({ verb: make, via, model, args: { duration: String(opts.sec), ...(opts.mode === 'omni' ? { voice: 'a.wav' } : {}) } })); // prettier-ignore
    assert.equal((await making('/cost', { runs })).amount, scene.amount, '"Make all" says what the button has said');
    const waits = await making('/film', { ways: true, scene: 's1', waits: ['s1'] });
    assert.deepEqual([waits.scene.count, waits.making, waits.whole], [0, scene.count, false], 'nor what stands in line in the page');
    h.service.control({ time: 3000 });
    const asked = videos.map(async ({ id, prompt, opts }) => {
      const given = edges.filter(({ to }) => to === id).map(({ from }) => nodes.find((one) => one.id === from));
      const [words, picture] = [given[0].text, given[1].path];
      const args = { out: id, prompt: `${words}\n\n${prompt}`, duration: String(opts.sec), 'first-frame': picture };
      const got = await h.call('get', { folder, verb: 'video', args, via: 'openrouter', model: OMNI, yes: true });
      assert.equal(got.ok, true, JSON.stringify(got));
    });
    const during = await until(async () => ((one) => one.making === scene.count && one)(await ways()), 20_000);
    assert.deepEqual([during.scene.count, during.whole], [0, false], 'what is on its way is not offered, and is not done');
    assert.equal((await making('/pictures')).filming, scene.count);
    /* from now on whatever is asked says that nothing is left of this scene */ const said = [];
    await Promise.all([...asked, until(async () => (said.push((await ways()).scene.count), !(await ways()).making), 60_000)]);
    h.service.control({ time: null });
    assert.deepEqual([...new Set(said)], [0]);
    const now = clip('s1').pictures;
    assert.deepEqual(now.filter(({ video }) => !video), [], 'no still is left'); // prettier-ignore
    const same = now.filter(({ item }) => item === first.item).map(({ video }) => video);
    assert.equal(same.length, 2);
    assert.match(same[1], /-from-\d+\.mp4$/, 'and not from its beginning again');
    assert.equal(same[1].replace(/-from-\d+/, ''), same[0]);
  },
);
