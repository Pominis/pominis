/** A film that came goes out as it came: its captions in every language with their looks, what moves behind a question, the cards of the site. And its words can be changed without its pictures being drawn anew. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps, clipCaptions, cutMark, cutState, openStory, wordsOps } from '../../core.mjs';
import { beyond, sceneToCut } from '../../cut.mjs';
import { openCut, cutsOf } from '../../cuts.mjs';
import { Drawings, alongWith, looked } from '../../drawn.mjs';
import { cameFrom } from '../../leave.mjs';
import { fromPackage, textsOf } from '../../package.mjs';
import { keepCame, placesOf } from '../../pack/came.mjs';
import { pack } from '../../pack/pack.mjs';

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const BASE = 'assets/story/';
const LOOK = {
  box: 'rgba(0,0,0,0)',
  scale: 0.76,
  weight: 600,
  color: '#e2cd7c',
  spacing: 0.01,
  leading: 1.35,
  shadow: '0.05em 0.07em 0.08em rgba(0,0,0,0.95), 0 0 0.35em rgba(0,0,0,0.6)',
  align: 'center',
  place: { left: 0.08, width: 0.84, top: 0.782 },
};
const EN =
  'WEBVTT\n\n00:00.500 --> 00:01.250\nOh! I landed!\n\n00:01.500 --> 00:02.000\nTwo rows\nof <i>words</i> &amp; more\n\n00:02.500 --> 00:03.500\nThe end.\n';
const ZH = 'WEBVTT\n\n00:00.500 --> 00:01.300\n落地了！\n\n00:01.500 --> 00:02.100\n两行字\n\n00:02.500 --> 00:03.500\n完。\n';
let root;
let manifest;
let text;
let story;
const sha = (data) => createHash('sha256').update(data).digest('hex');
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'came-'));
  const at = join(root, BASE);
  for (const folder of ['clips', 'images', 'subs', 'audio']) await mkdir(join(at, folder), { recursive: true });
  const clip = (name, seconds, hz) =>
    ff('-f', 'lavfi', '-i', `testsrc2=s=320x180:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `sine=f=${hz}:r=48000:d=${seconds}`, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-metadata', 'title=its own words', join(at, 'clips', name)); // prettier-ignore
  clip('open.mp4', 4, 200);
  clip('ask.mp4', 2, 300);
  clip('card.mp4', 1, 400);
  for (const [name, size] of [['cover', '160x90'], ['up', '90x160'], ['wide-en', '160x90'], ['wide-zh', '160x90']]) ff('-f', 'lavfi', '-i', `testsrc2=s=${size}:d=0.1`, '-frames:v', '1', join(at, 'images', `${name}.jpg`)); // prettier-ignore
  await writeFile(join(at, 'subs/open.en.vtt'), EN);
  await writeFile(join(at, 'subs/open.zh.vtt'), ZH);
  const names = ['clips/ask.mp4', 'clips/card.mp4', 'clips/open.mp4', 'images/cover.jpg', 'images/up.jpg', 'images/wide-en.jpg', 'images/wide-zh.jpg', 'subs/open.en.vtt', 'subs/open.zh.vtt']; // prettier-ignore
  const files = await Promise.all(names.map(async (path) => ({ path, bytes: (await stat(join(at, path))).size, sha256: sha(await readFile(join(at, path))) }))); // prettier-ignore
  manifest = {
    format: 'interactive-story',
    formatVersion: 1,
    storyId: 'camefilm12',
    episode: { title: { en: 'It came', zh: '它来了' }, aspect: '16:9' },
    languages: { default: 'en', text: ['en', 'zh'] },
    credits: { author: 'Somebody', remix: false },
    cover: 'images/cover.jpg',
    start: 'open',
    nodes: {
      open: { kind: 'scene', title: 'Open', next: 'ask' },
      ask: { kind: 'choice', prompt: { en: 'And now?', zh: '然后呢？' }, options: [{ id: 'a', label: 'Go', to: 'e1' }, { id: 'b', label: 'Stay', to: 'e2' }] }, // prettier-ignore
      e1: { kind: 'ending', title: 'Gone' },
      e2: { kind: 'ending', title: 'Here' },
    },
    clips: {
      open: { file: 'clips/open.mp4', seconds: 4.017, captions: { en: 'subs/open.en.vtt', zh: 'subs/open.zh.vtt' }, captionLook: { all: LOOK, own: { 1: { color: '#ffffff', scale: 1.2 } } }, spoken: 'en', music: true }, // prettier-ignore
      ask: { file: 'clips/ask.mp4', seconds: 2 },
    },
    x: { fronts: { up: 'images/up.jpg', wide: { en: 'images/wide-en.jpg', zh: 'images/wide-zh.jpg' }, film: 'clips/card.mp4' } },
    files,
    seconds: [9, 12],
  };
  text = `${JSON.stringify(manifest)}\n`; // written another way than ours
  const texts = await textsOf(manifest, (name) => readFile(join(at, name), 'utf8'));
  const opened = openStory(fromPackage(manifest, BASE, texts));
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  story = { ...opened.story, x: { came: cameFrom(manifest, opened.story) } };
  await keepCame(root, BASE, text);
  const [, [cards, alone]] = placesOf(manifest, BASE);
  assert.deepEqual(alone, ['clips/card.mp4', 'images/up.jpg', 'images/wide-en.jpg', 'images/wide-zh.jpg']);
  for (const path of alone) await cp(join(at, path), join(root, cards, path), { recursive: true });
});
after(() => rm(root, { recursive: true, force: true }));
const out = async (now, keep = 'keep') => {
  const said = await pack({ root, story: now, me: { name: 'Somebody' }, keep: join(root, keep) });
  const read = async (one) => one.data ?? (await readFile(one.file));
  return { ...said, by: new Map(await Promise.all(said.files.map(async (one) => [one.name, await read(one)]))) };
};

test('nothing was changed: every file byte for byte under its name, and the very manifest', async () => {
  const said = await out(story);
  assert.deepEqual([...said.by.keys()].sort(), manifest.files.map((one) => one.path).sort());
  for (const { path, sha256 } of manifest.files) assert.equal(sha(said.by.get(path)), sha256, path);
  assert.equal(said.text, text);
  assert.deepEqual(said.left, []);
});

test('a line was changed: only its caption file is another; the pictures, the other language and the cards stay', async () => {
  const { source } = story.studio.clips.open;
  assert.deepEqual(source.said.en[1], { start: 1.5, end: 2, text: 'Two rows\nof words & more' });
  assert.deepEqual([source.language, source.music, source.look.scale, source.said.en[0].look.color], ['en', true, 0.76, '#ffffff']);
  const said = { ...source.said, en: source.said.en.map((cue, n) => (n === 2 ? { ...cue, text: 'The very end.' } : cue)) };
  const now = applyOps(story, [{ op: 'bindScene', node: 'open', source: { ...source, said } }]);
  assert.ok(now.ok);
  const film = await out(now.story, 'keep-line');
  const other = manifest.files.filter((one) => !film.by.has(one.path) || sha(film.by.get(one.path)) !== one.sha256).map((one) => one.path);
  assert.deepEqual(other, ['subs/open.en.vtt']);
  const { file, captions, captionLook, spoken, music } = film.manifest.clips.open;
  assert.deepEqual([file, spoken, music, captionLook], ['clips/open.mp4', 'en', true, manifest.clips.open.captionLook]);
  assert.match(film.by.get(captions.en).toString(), /The very end\./);
  assert.equal(captions.zh, 'subs/open.zh.vtt');
});

test('another cover: the cards that were made for the old one stay at home', async () => {
  await cp(join(root, BASE, 'images/wide-en.jpg'), join(root, 'assets/covers/mine.jpg'));
  const now = { ...story, studio: { ...story.studio, cover: { item: 'assets/covers/mine.jpg' } } };
  const { manifest: made } = await out(now, 'keep-cover');
  assert.match(made.cover, /^images\/[0-9a-f]{12}\.jpg$/);
  assert.equal(made.x, undefined);
});

test('its words lie on its time line as they look to a viewer, and there nobody has cut yet', async () => {
  const { film, captions } = await sceneToCut(root, story, 'open');
  assert.match(
    captions,
    /l2\n00:00:01\.500 --> 00:00:02\.000 line:78\.2% position:50% size:84% align:center\nTwo rows\nof words &amp; more/,
  );
  assert.match(captions, /color: #e2cd7c;/);
  assert.match(captions, /::cue\(#l1\) \{ font-size: 4\.248cqmin; color: #ffffff; \}/);
  assert.deepEqual(beyond(film, captions, film, captions), []);
  assert.ok(beyond(film, captions, film, captions.replace('of words', 'of letters')).includes('words'));
  assert.ok(beyond(film, captions, film, captions.replace('#ffffff', '#00ff00')).includes('dress'));
});

test('words changed in 剪辑 are what a viewer reads, at once: the clip is not drawn anew, and the other language goes along', async () => {
  let now = story;
  await openCut(root, now, 'open');
  const at = join(root, 'timelines/open/lines.vtt');
  const lines = await readFile(at, 'utf8');
  const changed = lines.replace('The end.', 'All over.').replace('00:00:02.500 --> 00:00:03.500', '00:00:03.000 --> 00:00:04.000').replace(/l2\n[\s\S]*?\n\n/, ''); // prettier-ignore
  await writeFile(at, changed);
  const drawings = new Drawings({
    storyOf: async () => now,
    noteOf: async (_root, id) => (await cutsOf(root))[id],
    put: async (_root, ops) => {
      const said = applyOps(now, ops);
      assert.ok(said.ok, JSON.stringify(said));
      now = said.story;
    },
    taken: async () => {},
    ours: () => assert.fail('nothing is drawn'),
  });
  drawings.draw('p', root, 'open');
  await drawings.jobs.get(`${root} open`).done;
  assert.equal(drawings.told(root, 'open').state, 'made', drawings.told(root, 'open').said);
  const { cut } = now.studio.clips.open;
  assert.deepEqual([cut.item, cutState(now, 'open'), cut.language, cut.music], [`${BASE}clips/open.mp4`, 'now', 'en', true]);
  const read = clipCaptions(now, 'open');
  assert.deepEqual(read.en.map((cue) => [cue.start, cue.end, cue.text]), [[0.5, 1.25, 'Oh! I landed!'], [3, 4, 'All over.']]); // prettier-ignore
  assert.deepEqual(read.zh.map((cue) => [cue.start, cue.end, cue.text]), [[0.5, 1.3, '落地了！'], [3, 4, '完。']]); // prettier-ignore
  for (const one of [read.zh[0], read.zh[1], read.en[1]]) assert.deepEqual(one.look, LOOK);
  assert.deepEqual(read.en[0].look, { ...LOOK, color: '#ffffff', scale: 1.2 });
  assert.equal(now.studio.clips.open.source.said.en[2].text, 'All over.', "the words are the clip's from now on");
  assert.equal((await looked(root, now, 'open', (await cutsOf(root)).open)).drawn, true);
  const film = await out(now, 'keep-cut');
  assert.equal(sha(film.by.get('clips/open.mp4')), manifest.files.find((one) => one.path === 'clips/open.mp4').sha256);
});

test('a caption is written where it is read: in the clip as it came, and in one that was cut, there and in the clip', () => {
  const said = (now, language) => clipCaptions(now, 'open')[language].map((cue) => cue.text);
  const one = applyOps(story, wordsOps(story, 'open', 'zh', 0, '到了！')).story;
  assert.deepEqual([said(one, 'zh')[0], said(one, 'en')[0]], ['到了！', 'Oh! I landed!']);
  const { source } = one.studio.clips.open;
  const cut = {
    item: source.item,
    language: 'en',
    seconds: 4,
    times: [],
    captions: source.said.en.slice(1),
    said: { zh: source.said.zh.slice(1) },
  };
  const two = applyOps(one, [{ op: 'setCut', node: 'open', cut: { ...cut, of: cutMark(one, 'open', { language: 'en' }) } }]).story;
  assert.deepEqual(said(two, 'zh'), ['两行字', '完。']);
  const half = applyOps(two, wordsOps(two, 'open', 'zh', 1, '终。')).story;
  const three = applyOps(half, wordsOps(half, 'open', 'en', 0, '')).story;
  assert.deepEqual([said(three, 'zh'), said(three, 'en')], [['两行字', '终。'], ['The end.']]);
  assert.equal(three.studio.clips.open.source.said.zh[2].text, '终。');
  assert.deepEqual(wordsOps(story, 'open', 'en', 0, 'Oh! I landed!'), []);
});

test('a caption that has none beside it in the spoken language moves with its neighbour', () => {
  const made = 'WEBVTT\n\nl1\n00:01.000 --> 00:02.000\na\n\nl2\n00:05.000 --> 00:06.000\nb\n';
  const now = 'WEBVTT\n\nl1\n00:01.000 --> 00:02.000\na\n\nl2\n00:03.000 --> 00:04.000\nb\n';
  const { said } = alongWith({ en: [], zh: [{ start: 4.5, end: 4.9, text: '牌子' }] }, 'en', now, made);
  assert.deepEqual(said.zh, [{ start: 2.5, end: 2.9, text: '牌子' }]);
});
