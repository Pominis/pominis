/** A story leaves the Studio and comes back: what is in the file, what must never be, a stop, a second time, a telephone, a file from somebody else. Needs ffmpeg. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test, { after, before } from 'node:test';
import { zipFiles } from 'openfilm/kernel/server/zip';
import { applyOps, openStory } from '../core.mjs';
import { offline, writeZip } from '../pack/offline.mjs';
import { openPackage } from '../pack/open.mjs';
import { estimate, hashOf, pack } from '../pack/pack.mjs';
import { homeAddress, serve } from '../pack/phone.mjs';
import { squares } from '../pack/qr.mjs';
import { childOf, keepMaker, leaving, maker, markOf, signed } from '../leave.mjs';
import { bringBack } from '../share.mjs';

const SECRETS = [
  'SECRET-PROMPT',
  'secret-user',
  'SECRET-KEY',
  'SECRET-CHAT',
  'SECRET-PRICE',
  'SECRET-DRAFT',
  'SECRET-NOTE',
  'SECRET-MODEL',
];
let root;
let out;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const pic = (colour, name, more = []) =>
  ff('-f', 'lavfi', '-i', `testsrc2=s=360x640:d=0.1,drawbox=c=${colour}:t=fill:h=200`, '-frames:v', '1', ...more, join(root, name));
const tone = (hz, name, seconds = 1) =>
  ff(
    '-f',
    'lavfi',
    '-i',
    `sine=f=${hz}:d=${seconds}`,
    '-metadata',
    'comment=SECRET-PROMPT',
    '-metadata',
    'artist=secret-user',
    join(root, name),
  );
const raw = () => ({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: { zh: '灯/塔', en: 'The light' }, aspect: '9:16', synopsis: { zh: '一盏灯。', en: 'One light.' } },
  languages: { default: 'zh', text: ['zh', 'en'] },
  start: 's1',
  x: { note: 'SECRET-NOTE' },
  variables: { lamp: { type: 'bool', initial: false, x: { name: '灯亮着', secret: 'SECRET-NOTE' } } },
  nodes: {
    s1: {
      kind: 'scene',
      title: { zh: '码头', en: 'Pier' },
      text: { zh: '风很大。\n（她回头。）\n阿海：“上来。”', en: 'Wind.\n(She turns.)\nHAI: Come up.' },
      music: 'sea',
      next: 'c1',
      x: { prompt: 'SECRET-PROMPT' },
    },
    c1: {
      kind: 'choice',
      prompt: { zh: '上去吗？', en: 'Go up?' },
      options: [
        { id: 'a', label: { zh: '上去', en: 'Up' }, to: 's2', do: [{ set: 'lamp', to: true, x: 'SECRET-NOTE' }] },
        { id: 'b', label: { zh: '回家', en: 'Home' }, to: 's3' },
      ],
    },
    s2: { kind: 'scene', title: { zh: '塔上', en: 'Up there' }, text: { zh: '阿海：“看。”', en: 'HAI: Look.' }, next: 'e1' },
    s3: { kind: 'scene', title: { zh: '回家', en: 'Home' }, text: { zh: '〔s3〕', en: '〔s3〕' }, next: 'e1' },
    e1: { kind: 'ending', title: { zh: '灯', en: 'Light' } },
    draft: { kind: 'scene', title: 'SECRET-DRAFT', text: 'SECRET-DRAFT', next: 'e1' },
  },
  studio: {
    clips: {
      s1: {
        pictures: [
          { item: 'assets/image/s1-a.png' },
          { item: 'assets/image/s1-b.jpg', from: 2, dissolve: true },
          { item: 'assets/image/s1-a.png', from: 3, area: [0.1, 0.2, 0.5], video: 'assets/video/s1.mp4' },
        ],
        sounds: [{ item: 'assets/audio/bell.wav', from: 2, at: 0.5 }],
        voices: { zh: { '阿海：“上来。”': 'assets/audio/hai.wav', '风很大。': 'assets/audio/gone.wav' } },
      },
      s2: {
        pictures: [
          { item: 'assets/image/not-there.png' },
          { item: 'assets/image/s1-b.jpg', from: 1, at: 0.5 },
          { item: '../../outside.png', from: 1, at: 0.7 },
        ],
      },
      draft: { pictures: [{ item: 'assets/image/unused.png' }] },
    },
    layout: { s1: { x: 1, y: 2 } },
    playtest: { routes: {} },
    music: { sea: { item: 'assets/audio/sea.wav' } },
    cover: { item: 'assets/image/s1-b.jpg' },
  },
});
const story = () => {
  const opened = openStory(raw());
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  return opened.story;
};
const zipped = async (made, name = 'a.zip') => {
  const path = join(out, name);
  await writeZip(path, await offline(made));
  return path;
};
const packed = async (more = {}) => pack({ root, story: story(), keep: join(root, '.openfilm/cache/pominis-share'), ...more });

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'secret-user-'));
  out = await mkdtemp(join(tmpdir(), 'out-'));
  for (const folder of ['assets/image', 'assets/audio', 'assets/video', 'story', '.openfilm/chat'])
    await mkdir(join(root, folder), { recursive: true });
  pic('red', 'assets/image/s1-a.png', ['-metadata', 'prompt=SECRET-PROMPT', '-metadata', 'Author=secret-user']);
  pic('blue', 'assets/image/s1-b.jpg', ['-metadata', 'comment=SECRET-PROMPT']);
  pic('green', 'assets/image/unused.png');
  tone(300, 'assets/audio/hai.wav');
  tone(900, 'assets/audio/bell.wav');
  tone(120, 'assets/audio/sea.wav', 3);
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=360x640:d=1',
    '-metadata',
    'comment=SECRET-PROMPT',
    '-metadata',
    'AIGC={"Label":"1"}',
    '-movflags',
    'use_metadata_tags',
    '-pix_fmt',
    'yuv420p',
    join(root, 'assets/video/s1.mp4'),
  );
  const jpg = join(root, 'assets/image/s1-b.jpg');
  const data = await readFile(jpg);
  const said = Buffer.from('Exif\0\0SECRET-MODEL secret-user');
  const head = Buffer.from([0xff, 0xe1, 0, said.length + 2]);
  await writeFile(jpg, Buffer.concat([data.subarray(0, 2), head, said, data.subarray(2)]));
  await writeFile(join(root, 'story/outline.json'), '{"title":"SECRET-DRAFT"}');
  await writeFile(join(root, '.openfilm/chat/a.json'), 'SECRET-CHAT');
  await writeFile(join(root, '.openfilm/media-made.json'), '{"model":"SECRET-MODEL","cost":"SECRET-PRICE","key":"SECRET-KEY"}');
  await writeFile(join(root, 'story/story.json'), JSON.stringify(raw()));
});
after(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(out, { recursive: true, force: true });
});

test('a story with things missing is packed, plays by the format, and says what is missing', async () => {
  const made = await packed();
  const m = made.manifest;
  assert.deepEqual(made.left.map(({ scene, what, count }) => `${scene} ${what} ${count}`).sort(), [
    's1 voice 1',
    's2 picture 2',
    's3 pictures 0',
  ]);
  assert.deepEqual(Object.keys(m.nodes), ['s1', 'c1', 's2', 's3', 'e1']);
  assert.equal(m.credits.ai, 'generated');
  assert.equal(m.nodes.s3.text, undefined);
  assert.equal(m.pictures.s1.length, 3);
  assert.ok(m.pictures.s1[2].video.startsWith('clips/'));
  assert.equal(m.pictures.s1[1].dissolve, true);
  assert.deepEqual(Object.keys(m.pictures.s2[0]), ['file']); // the one that is left stands from the first line on
  assert.deepEqual(m.voices.s1.zh.map(Boolean), [false, false, true]);
  assert.ok(m.music.sea.seconds > 2.9 && m.music.sea.seconds < 3.1);
  assert.deepEqual(m.variables.lamp.x, { name: '灯亮着' });
  assert.equal(m.x, undefined, 'nothing among the notes of tools');
  assert.ok(m.seconds[0] > 0 && m.seconds[0] <= m.seconds[1]);
  for (const { path, seconds } of m.files) assert.equal(seconds > 0, /\.(m4a|mp4)$/.test(path), path);
  assert.equal(m.nodes.s1.x, undefined);
});

test('nothing of the person is in the file: every byte of it is looked through', async () => {
  const path = await zipped(await packed());
  const folder = await mkdtemp(join(out, 'open-'));
  execFileSync('/usr/bin/unzip', ['-q', path, '-d', folder]);
  const names = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name));
  assert.ok(names.length > 10);
  const words = [
    ...SECRETS,
    root,
    tmpdir(),
    'pominis-share',
    '.openfilm',
    'outline.json',
    'assets/image',
    'studio',
    'Lavf',
    'Exif',
    process.env.USER || 'secret-user',
  ].map((word) => Buffer.from(word));
  for (const file of names) {
    assert.doesNotMatch(file.slice(folder.length), /\/\.|openfilm|unused|draft/i);
    const data = await readFile(file);
    if (/player\/assets|LICENSES|README/.test(file)) {
      for (const secret of SECRETS) assert.ok(!data.includes(secret), file);
      continue;
    }
    for (const word of words) assert.ok(!data.includes(word), `${word} in ${file.slice(folder.length)}`);
  }
  const text = execFileSync('/usr/bin/unzip', ['-l', path], { encoding: 'utf8' });
  for (const secret of SECRETS) assert.ok(!text.includes(secret));
  const video = names.find((name) => name.endsWith('.mp4'));
  assert.match(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format_tags', video], { encoding: 'utf8' }), /AIGC/); // that AI made it stays said
});

test('the second time only what is new is made; stopped, it leaves no file and goes on where it was', async () => {
  assert.equal((await packed()).made, 0);
  const keep = join(out, 'keep');
  const stop = new AbortController();
  await assert.rejects(
    packed({
      keep,
      jobs: 1,
      signal: stop.signal,
      progress: ({ done }) => {
        if (done > 0) stop.abort();
      },
    }),
    { name: 'AbortError' },
  );
  assert.ok(!(await readdir(keep)).some((name) => name.startsWith('.part')));
  const whole = (await packed({ keep: join(out, 'keep2') })).made;
  const rest = (await packed({ keep })).made;
  assert.ok(rest > 0 && rest < whole, `${rest} of ${whole}`);
  const plan = await estimate({ root, story: story(), keep });
  assert.ok(plan.bytes > 100_000 && plan.seconds >= 1);
});

test('the file comes back as the same story, and goes out again byte for byte', async () => {
  const first = await packed();
  const path = await zipped(first, 'back.zip');
  const home = join(out, 'back');
  const { title } = await bringBack(path, async () => {
    await mkdir(home);
    return { id: 'p', path: home };
  });
  assert.equal(title, '灯/塔');
  const opened = openStory(JSON.parse(await readFile(join(home, 'story/story.json'), 'utf8')));
  assert.ok(opened.ok);
  assert.deepEqual(opened.story.nodes.c1, first.manifest.nodes.c1);
  assert.equal(opened.story.studio.clips.s1.pictures.length, 3);
  const again = await pack({ root: home, story: opened.story, keep: join(home, 'keep') });
  assert.deepEqual(again.manifest, first.manifest);
});

test("a field of a newer story and the notes of somebody else's tool come in and go out again, on every level; what is noted here stays here", async () => {
  const first = await packed();
  const manifest = structuredClone(first.manifest);
  Object.assign(manifest, { chapters: [1, { a: null }], x: { ...manifest.x, tool: 'theirs' } });
  Object.assign(manifest.episode, { mood: 'wet', x: { a: 1 } });
  Object.assign(manifest.nodes.s1, { weather: { wind: 9 }, x: { colour: 'red' } });
  Object.assign(manifest.nodes.c1.options[0], { haptic: true, x: [1, 2] });
  Object.assign(manifest.nodes.c1.options[0].do[0], { x: 'why' });
  Object.assign(manifest.pictures.s1[0], { focus: [0.5, 0.2], x: { lens: 35 } });
  Object.assign(Object.values(manifest.music)[0], { tempo: 90 });
  Object.assign(manifest.files[0], { mime: 'image/jpeg' });
  const text = JSON.stringify(manifest);
  const home = join(out, 'newer');
  const path = await zipped({ ...first, manifest, text }, 'newer.zip');
  await bringBack(path, async () => (await mkdir(home), { id: 'n', path: home }));
  const { story } = openStory(JSON.parse(await readFile(join(home, 'story/story.json'), 'utf8')));
  const again = await pack({ root: home, story, keep: join(home, 'keep') });
  assert.equal(again.text, text, 'nobody has touched it: it is the very file');
  story.nodes.s1.x = { ...story.nodes.s1.x, prompt: 'SECRET-PROMPT' };
  story.nodes.s3.x = { prompt: 'SECRET-PROMPT' };
  story.nodes.s1.text = { zh: '风停了。', en: 'The wind has gone.' };
  story.nodes.c1.options.reverse();
  const changed = (await pack({ root: home, story, keep: join(home, 'keep') })).manifest;
  assert.deepEqual([changed.chapters, changed.episode.mood, changed.nodes.s1.weather], [manifest.chapters, 'wet', { wind: 9 }]);
  assert.deepEqual([changed.nodes.s1.x, changed.nodes.s3.x], [{ colour: 'red' }, undefined]);
  assert.equal(changed.nodes.c1.options[1].haptic, true);
  assert.equal(changed.nodes.c1.options[0].x, undefined, 'another option stands there now');
  assert.deepEqual(changed.pictures.s1[0].focus, [0.5, 0.2]);
});

test('somebody who speaks in the picture speaks in every language again when the file has been in a Studio', async () => {
  for (const [tag, colour] of [
    ['zh', 'red'],
    ['en', 'blue'],
  ])
    ff('-f', 'lavfi', '-i', `color=${colour}:s=360x640:d=1`, '-pix_fmt', 'yuv420p', join(root, `assets/video/says-${tag}.mp4`));
  const spoken = raw();
  const [one, ...rest] = spoken.studio.clips.s1.pictures;
  spoken.studio.clips.s1.pictures = [{ ...one, video: 'assets/video/says-zh.mp4', items: { en: 'assets/video/says-en.mp4' } }, ...rest];
  const first = await pack({ root, story: openStory(spoken).story, keep: join(out, 'says') });
  const { file, video } = first.manifest.pictures.s1[0];
  assert.deepEqual(
    [Object.keys(file), Object.keys(video)],
    [
      ['zh', 'en'],
      ['zh', 'en'],
    ],
  );
  const home = join(out, 'says-back');
  await bringBack(await zipped(first, 'says.zip'), async () => (await mkdir(home), { id: 'w', path: home }));
  const { story } = openStory(JSON.parse(await readFile(join(home, 'story/story.json'), 'utf8')));
  assert.deepEqual(story.studio.clips.s1.pictures[0].items, { en: `assets/story/${video.en}` });
  assert.deepEqual((await pack({ root: home, story, keep: join(home, 'keep') })).manifest, first.manifest);
});

test('two scenes with one file of captions, and a cover with its words in two languages, come back and go out again', async () => {
  const first = await packed();
  const subs = Buffer.from('WEBVTT\n\n00:00.100 --> 00:00.900\nHello\n');
  const film = join(root, 'assets/video/short.mp4');
  ff('-f', 'lavfi', '-i', 'testsrc2=s=360x640:d=1', '-f', 'lavfi', '-i', 'sine=d=1', '-pix_fmt', 'yuv420p', '-c:a', 'aac', film);
  const hash = async (data) => ({ bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
  const manifest = structuredClone(first.manifest);
  const one = { file: 'clips/short.mp4', seconds: 1, captions: { zh: 'subs/both.vtt' } };
  Object.assign(manifest, { clips: { s1: one, s2: one }, cover: { zh: manifest.cover, en: 'images/cover-en.jpg' } });
  for (const what of ['pictures', 'sounds', 'voices']) for (const id of ['s1', 's2']) delete manifest[what]?.[id];
  const more = { 'clips/short.mp4': await readFile(film), 'subs/both.vtt': subs };
  more['images/cover-en.jpg'] = await readFile(first.files.find((file) => file.name === first.manifest.cover).file);
  more['images/cover-en.jpg'] = Buffer.concat([more['images/cover-en.jpg'], Buffer.from('en')]);
  for (const [path, data] of Object.entries(more)) manifest.files.push({ path, ...(await hash(data)) });
  const path = join(out, 'shared.zip');
  await zipFiles(path, [
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest)) },
    ...first.files.map(({ name, file, data }) => (file ? { name, file } : { name, data })),
    ...Object.entries(more).map(([name, data]) => ({ name, data })),
  ]);
  const home = join(out, 'shared');
  await bringBack(path, async () => (await mkdir(home), { id: 's', path: home }));
  const { story } = openStory(JSON.parse(await readFile(join(home, 'story/story.json'), 'utf8')));
  const again = await pack({ root: home, story, keep: join(home, 'keep') });
  assert.deepEqual(again.manifest.cover, manifest.cover);
  assert.deepEqual(again.manifest.clips.s1.captions, again.manifest.clips.s2.captions);
  assert.equal(again.files.filter(({ name }) => name === 'subs/both.vtt').length, 1);
});

test('what a picture shows stays told in a story nobody else may change, where its file said it; a note of its maker does not come in with that', async () => {
  const closed = raw();
  closed.credits = { ...closed.credits, author: 'Ada', remix: true };
  closed.studio.clips.s1.pictures[0].alt = 'A lamp in the rain';
  const first = await pack({ root, story: openStory(closed).story, keep: join(out, 'told') });
  assert.equal(first.manifest.pictures.s1[0].alt, 'A lamp in the rain');
  const home = join(out, 'told-back');
  await bringBack(await zipped(first, 'told.zip'), async () => (await mkdir(home), { id: 't', path: home }));
  const { story } = openStory(JSON.parse(await readFile(join(home, 'story/story.json'), 'utf8')));
  story.credits.remix = false;
  story.studio.clips.s1.pictures[1].alt = 'SECRET-NOTE';
  const { manifest } = await pack({ root: home, story, me: { name: 'Ada' }, keep: join(home, 'keep') });
  assert.equal(manifest.pictures.s1[0].alt, 'A lamp in the rain');
  assert.equal(manifest.pictures.s1[1].alt, undefined);
});

test('who is owed a name goes along with the story and comes back with it; nothing is there when nobody is', async () => {
  const made = await packed();
  assert.ok(!(await offline(made)).entries.some(({ name }) => name === 'CREDITS.md'));
  const credits = '# Credits\n\n- Heart (sticker/heart): somebody — MIT\n';
  const path = join(out, 'credits.zip');
  await writeZip(path, await offline({ ...made, credits }));
  const found = await openPackage(path);
  try {
    assert.equal(String(found.credits), credits);
  } finally {
    await found.close();
  }
  const root = join(out, 'credits');
  await mkdir(root, { recursive: true });
  await bringBack(path, async () => ({ id: 'x', path: root }));
  assert.equal(await readFile(join(root, 'CREDITS.md'), 'utf8'), credits);
});
test('a file that lies elsewhere is opened by what can be read of it, piece by piece, and never fetched as a whole', async () => {
  const path = await zipped(await packed(), 'far.zip');
  const all = await readFile(path);
  const asked = [];
  const far = {
    size: all.length,
    read: async (from, length) => (asked.push(length), Buffer.from(all.subarray(from, from + length))),
    stream: (from, to) => (asked.push(to + 1 - from), Readable.from([all.subarray(from, to + 1)])),
    close: async () => void asked.push(0),
  };
  const [here, there] = [await openPackage(path), await openPackage(far)];
  assert.deepEqual(there.manifest, here.manifest);
  assert.ok(asked.reduce((sum, one) => sum + one, 0) < 150_000, 'only its lists, before anything of it is wanted');
  await there.extract(join(out, 'far'));
  for (const { path: name } of there.manifest.files)
    assert.equal((await hashOf(join(out, 'far', name))).sha256, there.manifest.files.find((one) => one.path === name).sha256);
  assert.ok(Math.max(...asked) < all.length / 2);
  await here.close();
  await there.close();
  assert.equal(asked.at(-1), 0);
  await assert.rejects(openPackage({ ...far, size: 5, read: async (_from, length) => Buffer.alloc(length) }), { code: 'no_zip' });
});
test('a scene that is one film goes along with its sound and the words it says, and comes back as one', async () => {
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=360x640:d=2',
    '-f',
    'lavfi',
    '-i',
    'sine=f=300:d=2',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    join(root, 'assets/video/film.mp4'),
  );
  ff('-f', 'lavfi', '-i', 'testsrc2=s=360x640:d=1', '-pix_fmt', 'yuv420p', join(root, 'assets/video/silent.mp4'));
  const filmed = raw();
  filmed.nodes.s1.text.zh = '风很大。\n阿海：上来。';
  filmed.studio.clips.s1 = { source: { type: 'video', item: 'assets/video/film.mp4' } };
  filmed.studio.clips.s2 = { source: { type: 'video', item: 'assets/video/silent.mp4' } };
  delete filmed.studio.cover;
  const opened = openStory(filmed);
  assert.ok(opened.ok);
  const made = await pack({ root, story: opened.story, keep: join(out, 'film') });
  const { clips, cover } = made.manifest;
  assert.equal(cover, 'images/cover.jpg');
  assert.ok(Math.abs(clips.s1.seconds - 2) < 0.1);
  assert.deepEqual(Object.keys(clips.s1.captions), ['zh', 'en']);
  const words = made.files.find((one) => one.name === clips.s1.captions.zh).data.toString();
  assert.match(words, /^WEBVTT\n\n1\n00:00:0/);
  assert.match(words, /上来/);
  for (const id of ['s1', 's2']) {
    const at = made.files.find((one) => one.name === clips[id].file).file;
    assert.match(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name', at], { encoding: 'utf8' }), /h264[^]*aac/);
  }
  const home = join(out, 'film-back');
  await bringBack(await zipped(made, 'film.zip'), async () => {
    await mkdir(home);
    return { id: 'f', path: home };
  });
  const back = openStory(JSON.parse(await readFile(join(home, 'story/story.json'), 'utf8'))).story;
  assert.equal(back.studio.clips.s1.source.type, 'video');
  assert.ok(existsSync(join(home, back.studio.clips.s1.source.item)));
});

test('an old story that names subtitle files opens, keeps them while one works on it, and a viewer reads the words of the scene', async () => {
  const old = raw();
  old.nodes.s2.text.zh = '阿海：看，灯亮了。';
  const files = { zh: { file: 'a'.repeat(32), name: 's2.zh.srt' }, en: { file: 'b'.repeat(32), name: 's2.en.vtt' } };
  old.studio.clips.s2 = { source: { type: 'video', item: 'assets/video/s1.mp4' }, subtitles: files };
  const opened = openStory(old);
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  const next = applyOps(opened.story, [{ op: 'setField', node: 's2', field: 'title', value: { zh: '塔顶', en: 'The top' } }]);
  assert.ok(next.ok);
  assert.deepEqual(next.story.studio.clips.s2.subtitles, files);
  assert.ok(openStory(JSON.parse(JSON.stringify(next.story))).ok);
  const made = await pack({ root, story: next.story, keep: join(root, '.openfilm/cache/pominis-share') });
  assert.deepEqual(made.manifest.clips.s2.captions, { zh: 'subs/s2-zh.vtt', en: 'subs/s2-en.vtt' });
  const said = made.files.find((one) => (one.name ?? one.path) === 'subs/s2-zh.vtt');
  assert.match(String(said.data), /灯亮了/);
});

test('a file from somebody else: what is broken or leads out is refused, and nothing is left behind', async () => {
  const made = await packed();
  const { entries } = await offline(made);
  const tries = {
    no_zip: async (path) => writeFile(path, 'hello'),
    no_story: async (path) => zipFiles(path, [{ name: 'a.txt', data: Buffer.from('a') }]),
    damaged: async (path) =>
      zipFiles(
        path,
        entries.map((one) => (one.name.endsWith('.jpg') ? { name: one.name, data: Buffer.from('other') } : one)),
      ),
    newer: async (path) =>
      zipFiles(path, [{ name: 'manifest.json', data: Buffer.from('{"format":"interactive-story","formatVersion":2}') }]),
  };
  for (const [code, write] of Object.entries(tries)) {
    const path = join(out, `${code}.zip`);
    await write(path);
    await assert.rejects(
      bringBack(path, async () => {
        const at = join(out, 'bad');
        await mkdir(at, { recursive: true });
        return { id: 'none', path: at };
      }),
      (error) => {
        assert.equal(error.code, code);
        return true;
      },
    );
    assert.ok(!existsSync(join(out, 'bad')));
  }
  const out_ = join(out, 'out.zip');
  await zipFiles(out_, [...entries, { name: 'episode/../../evil.txt', data: Buffer.from('x') }]);
  await assert.rejects(openPackage(out_), { code: 'damaged' });
  const twice = join(out, 'twice.zip');
  await zipFiles(twice, [...entries, { name: 'INDEX.html', data: Buffer.from('x') }]);
  await assert.rejects(openPackage(twice), { code: 'damaged' });
});

test('a file that was unpacked and packed again by the computer itself opens as before; one made to fill the disk does not', async () => {
  const made = await packed();
  const folder = join(out, 'again');
  const zip = (name) => {
    execFileSync('/usr/bin/zip', ['-q', '-9', '-r', join(out, name), '.'], { cwd: folder });
    return join(out, name);
  };
  await mkdir(folder);
  execFileSync('/usr/bin/unzip', ['-q', await zipped(made, 'first.zip'), '-d', folder]);
  const opened = await openPackage(zip('again.zip'));
  await opened.extract(join(out, 'again-out'));
  await opened.close();
  for (const { path, sha256 } of made.manifest.files) assert.equal((await hashOf(join(out, 'again-out', path))).sha256, sha256);
  const zeros = Buffer.alloc(3_000_000);
  const at = execFileSync('/usr/bin/find', [folder, '-name', 'manifest.json'], { encoding: 'utf8' }).trim();
  const swollen = structuredClone(made.manifest);
  Object.assign(
    swollen.files.find(({ path }) => path.endsWith('.jpg')),
    { path: 'images/zeros.jpg', bytes: zeros.length, sha256: createHash('sha256').update(zeros).digest('hex') },
  );
  const [gone] = made.manifest.files.filter(({ path }) => path.endsWith('.jpg'));
  await writeFile(at, JSON.stringify(swollen).replaceAll(gone.path, 'images/zeros.jpg'));
  await writeFile(join(at, '..', 'images/zeros.jpg'), zeros);
  const bomb = await openPackage(zip('zeros.zip'));
  await assert.rejects(bomb.verify(), { code: 'damaged', message: 'images/zeros.jpg' });
  await bomb.close();
});

test('the telephone gets this story and nothing else, by an address nobody can guess, until it is closed', async () => {
  const { entries } = await offline(await packed());
  const server = await serve(entries, { host: '127.0.0.1' });
  const at = new URL(server.address);
  assert.match(at.pathname, /^\/[\w-]{22}\/$/);
  const ask = (path, headers = {}, method = 'GET') =>
    new Promise((done, fail) => {
      request({ host: '127.0.0.1', port: at.port, path, method, headers: { host: at.host, ...headers } }, (res) => {
        const data = [];
        res.on('data', (one) => data.push(one));
        res.on('end', () => done({ status: res.statusCode, headers: res.headers, data: Buffer.concat(data) }));
      })
        .on('error', fail)
        .end();
    });
  const page = await ask(at.pathname);
  assert.equal(page.status, 200);
  assert.match(page.data.toString(), /data-offline/);
  assert.equal(server.seen(), 1);
  for (const path of [
    '/',
    '/index.html',
    `${at.pathname}../index.html`,
    `${at.pathname}%2e%2e/story/story.json`,
    `${at.pathname}episode/`,
    `${at.pathname}story/story.json`,
    `${at.pathname}%00`,
  ])
    assert.equal((await ask(path)).status, 404, path);
  assert.equal((await ask(at.pathname, { host: 'evil.example' })).status, 403);
  assert.equal((await ask(at.pathname, {}, 'POST')).status, 405);
  const video = entries.find((one) => one.name.endsWith('.mp4'));
  const part = await ask(`${at.pathname}${video.name}`, { range: 'bytes=0-1' });
  assert.equal(part.status, 206);
  assert.equal(part.data.length, 2);
  assert.equal((await ask(`${at.pathname}${video.name}`, { range: 'bytes=99999999-' })).status, 416);
  await server.close();
  await assert.rejects(ask(at.pathname), /ECONNREFUSED|ECONNRESET|hang up/);
  const one = (address, internal = false) => [{ family: 'IPv4', address, internal }];
  assert.equal(
    homeAddress({ lo0: one('127.0.0.1', true), utun3: one('10.8.0.2'), en5: one('192.168.7.2'), en0: one('192.168.1.23') }),
    '192.168.1.23',
  );
  assert.equal(homeAddress({ en0: one('17.1.2.3') }), null);
});

test('the squares are those of the encoder that was tried on telephones', () => {
  const text = squares('http://192.168.1.23:50123/abcdefghijklmnopqrstuv/')
    .map((row) => row.map((dark) => (dark ? 1 : 0)).join(''))
    .join('/');
  assert.equal(createHash('sha256').update(text).digest('hex').slice(0, 16), '3a7e1a84b6f3ebe3');
});
