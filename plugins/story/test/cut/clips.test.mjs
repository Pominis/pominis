/** Clips and music of the person's own: any video they bring, at the line they let it go on, seen to its end, heard, opened in Cut, and in the package. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import test, { after, before } from 'node:test';
import { readFilmFile } from '../../../film/lib/film-core.mjs';
import { ownClip } from '../../clips.mjs';
import { applyOps, clipSound, createPlayback, openStory, stepPlayback, withClipSounds } from '../../core.mjs';
import { backFromCut, sceneToCut } from '../../cut.mjs';
import { pack } from '../../pack/pack.mjs';
import { probe } from '../../pack/media.mjs';
import { fromPackage } from '../../package.mjs';
import { lineOps, newLinesOps } from '../parts.mjs';
import { clipsOps } from '../parts.mjs';

let root;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const LINES = ['（夜里的天台）', '阿青：你来了。', '老陈：东西带来了吗？'];
const story = openStory({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: '天台', aspect: '9:16' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: { s1: { kind: 'scene', title: '天台', text: LINES.join('\n'), next: 'e1' }, e1: { kind: 'ending', title: '完' } },
  studio: {
    clips: {
      s1: {
        pictures: [{ item: 'assets/image/a.png' }, { item: 'assets/image/b.png', from: 2 }],
        voices: { zh: { [LINES[1]]: 'assets/audio/ai.wav' } },
      },
    },
    layout: {},
    playtest: { routes: {} },
  },
}).story;
const film = (name, long, { size = '108x192', sound = null, codec = 'libx264', more = [] } = {}) =>
  ff(
    '-f',
    'lavfi',
    '-i',
    `testsrc2=s=${size}:r=24:d=${long}`,
    ...(sound ? ['-f', 'lavfi', '-i', `${sound}:d=${long}`, '-c:a', 'aac'] : []),
    '-c:v',
    codec,
    '-pix_fmt',
    'yuv420p',
    ...more,
    path(root, `assets/videos/${name}`),
  );
const VOICE = 'sine=f=180';
const NOISE = 'anoisesrc=a=0.05'; // a tone is taken for somebody who speaks, a hiss is not
before(async () => {
  root = await mkdtemp(path(tmpdir(), 'clips-'));
  for (const folder of ['assets/image', 'assets/audio', 'assets/videos']) await mkdir(path(root, folder), { recursive: true });
  for (const name of ['a', 'b'])
    ff('-f', 'lavfi', '-i', 'testsrc2=s=90x160:d=0.1', '-frames:v', '1', path(root, `assets/image/${name}.png`));
  ff('-f', 'lavfi', '-i', 'sine=f=300:d=1', path(root, 'assets/audio/ai.wav'));
  film('我的镜头.mp4', 6, { sound: VOICE });
  film('silent.mp4', 5);
  film('wide.mov', 4, { size: '320x180', sound: NOISE });
  film('phone (1).mov', 3, { codec: 'libx265', more: ['-tag:v', 'hvc1', '-metadata:s:v', 'rotate=90'] });
});
after(() => rm(root, { recursive: true, force: true }));
const put = (one, ops) => {
  const next = applyOps(one, withClipSounds(one, ops));
  assert.ok(next.ok, JSON.stringify(next.error));
  return next.story;
};

test('any video becomes one that every browser plays, with its sound beside it and whether somebody speaks', async () => {
  const own = await ownClip(root, 'assets/videos/我的镜头.mp4');
  assert.deepEqual([own.item, own.name, own.voiced, Math.round(own.seconds)], ['assets/videos/我的镜头.mp4', '我的镜头', true, 6]);
  assert.equal(own.sound, clipSound(own.item).voice);
  assert.ok(existsSync(path(root, own.first)));
  const heard = await probe(path(root, own.sound));
  assert.ok(Math.abs(heard.audio.seconds - 6) < 0.1, 'it begins with its picture');
  assert.deepEqual(await ownClip(root, own.item), own, 'once');
  const silent = await ownClip(root, 'assets/videos/silent.mp4');
  assert.deepEqual([silent.sound, silent.voiced], [null, false]);
  const wide = await ownClip(root, 'assets/videos/wide.mov');
  assert.match(wide.item, /wide-plain\.mp4$/);
  assert.deepEqual([wide.voiced, wide.sound], [false, clipSound(wide.item).noise]);
  const phone = await ownClip(root, 'assets/videos/phone (1).mov');
  assert.equal(phone.name, 'phone 1');
  const now = await probe(path(root, phone.item));
  assert.equal(now.video.codec, 'h264');
  await assert.rejects(ownClip(root, 'assets/audio/ai.wav'), { code: 'no_video' });
});

test("on a line it is that line's picture and voice; on a line that has a clip, and where no line is free, it gets one of its own", async () => {
  const [own, silent, wide] = await Promise.all(
    ['我的镜头.mp4', 'silent.mp4', 'wide.mov'].map((name) => ownClip(root, `assets/videos/${name}`)),
  );
  const said = clipsOps(story, 's1', 2, [own, wide]);
  assert.deepEqual(said.lines, [2, 3]);
  const now = put(story, said.ops);
  const clip = now.studio.clips.s1;
  assert.equal(now.nodes.s1.text, [LINES[0], LINES[1], '（wide）', LINES[2]].join('\n'));
  assert.deepEqual(
    clip.pictures.map((one) => [one.item, one.from]),
    [
      ['assets/image/a.png', undefined],
      [own.item, 2],
      [wide.item, 3],
    ],
  );
  assert.equal(clip.voices.zh[LINES[1]], own.sound, 'the voice of the clip, and the other one stays a file of the project');
  assert.deepEqual(clip.sounds, [{ item: wide.sound, from: 3 }]);
  assert.deepEqual(now.studio.quiet, [wide.sound], 'as loud as they made it');
  const far = clipsOps(story, 's1', null, [silent, own]);
  assert.deepEqual(far.lines, [3, 4]);
  const bare = openStory({
    ...story,
    nodes: { ...story.nodes, s1: { kind: 'scene', title: '空', next: 'e1' } },
    studio: { ...story.studio, clips: {} },
  }).story;
  const alone = clipsOps(bare, 's1', null, [own, silent]);
  assert.deepEqual(alone.lines, [1, 2]);
  assert.equal(put(bare, alone.ops).nodes.s1.text, '（我的镜头）\n（silent）');
  const third = put(
    { ...story, studio: { ...story.studio, clips: {} } },
    clipsOps({ ...story, studio: { ...story.studio, clips: {} } }, 's1', 3, [own]).ops,
  );
  assert.deepEqual(third.studio.clips.s1.pictures, [{ item: own.first }, { item: own.item, from: 3 }], 'before it stands how it begins');
});

test('its sound goes where it goes: with other words, to another line, and away with it', async () => {
  const own = await ownClip(root, 'assets/videos/我的镜头.mp4');
  const wide = await ownClip(root, 'assets/videos/wide.mov');
  let now = put(story, clipsOps(story, 's1', 2, [own, wide]).ops);
  const voices = () => now.studio.clips.s1.voices?.zh ?? {};
  now = put(now, lineOps(now, 's1', 2, '阿青：你怎么才来。'));
  assert.deepEqual(voices(), { '阿青：你怎么才来。': own.sound });
  now = put(now, newLinesOps(now, 's1', 0, ['（风声）']));
  assert.equal(voices()['阿青：你怎么才来。'], own.sound);
  assert.equal(now.studio.clips.s1.sounds[0].from, 4);
  const move = (from) =>
    now.studio.clips.s1.pictures
      .map((one) => (one.item === own.item ? { ...one, from } : one))
      .sort((a, b) => (a.from ?? 1) - (b.from ?? 1));
  now = put(now, [{ op: 'setPictures', node: 's1', pictures: move(5) }]);
  assert.deepEqual(voices(), { [LINES[2]]: own.sound });
  now = put(now, [
    { op: 'setPictures', node: 's1', pictures: now.studio.clips.s1.pictures.filter((one) => ![own.item, wide.item].includes(one.item)) },
  ]);
  assert.deepEqual([voices(), now.studio.clips.s1.sounds ?? []], [{}, []]);
});

test('cut in 剪辑 it stays one thing: moved, and taken out with its sound', async () => {
  const [own, wide] = [await ownClip(root, 'assets/videos/我的镜头.mp4'), await ownClip(root, 'assets/videos/wide.mov')];
  const now = put(story, clipsOps(story, 's1', 2, [own, wide]).ops);
  const { film: html, captions } = await sceneToCut(root, now, 's1');
  assert.doesNotMatch(html, /id="(?:line-2|sound-1)"/);
  assert.deepEqual(backFromCut(now, 's1', html, captions).ops, [], 'nobody has taken its noise away');
  const { ops } = backFromCut(
    now,
    's1',
    html.replace(/ *<video id="pic-[23]"[^>]*><\/video>\n(?: *<img id="pic-[23]-end"[^>]*>\n)?/g, ''),
    captions,
  );
  const gone = applyOps(now, ops).story.studio.clips.s1;
  assert.deepEqual([gone.pictures.length, gone.voices?.zh ?? {}, gone.sounds ?? []], [1, {}, []]);
});

test('it is seen to its end in the player, opens in 剪辑 as the clip it is, and goes with the package and back', async () => {
  const [own, silent] = [await ownClip(root, 'assets/videos/我的镜头.mp4'), await ownClip(root, 'assets/videos/silent.mp4')];
  const now = put(story, clipsOps(story, 's1', 2, [own, silent]).ops);
  const { film: html, seconds } = await sceneToCut(root, now, 's1');
  assert.deepEqual(readFilmFile(html).problems, []);
  assert.match(
    html,
    /<video id="pic-2" data-name="我的镜头"[^>]*我的镜头\.mp4#t=0,6(?:\.\d+)?" at="2" volume="[1-4](?:\.\d+)?"/,
    'with its sound in it, as loud as in the story',
  );
  assert.doesNotMatch(html, /id="line-2"/);
  assert.match(html, /<video id="pic-3"[^>]*volume="0"/);
  assert.match(html, /<video id="pic-3"[^>]*silent\.mp4#t=0,5" at="[\d.]+" volume/, 'as fast as it is');
  assert.match(html, /<img id="pic-3-end"/);
  assert.ok(seconds > 2 + 6 + 5, String(seconds));
  const { manifest, left } = await pack({ root, story: now, keep: path(root, 'keep') });
  assert.deepEqual(left, []);
  const [, second, third] = manifest.pictures.s1;
  assert.ok(second.video && Math.abs(second.stays - 6) < 0.1 && third.stays === 5, JSON.stringify(manifest.pictures.s1));
  assert.ok(manifest.voices.s1.zh[1]);
  assert.ok(manifest.seconds[0] >= 13, JSON.stringify(manifest.seconds));
  const home = fromPackage(manifest, 'assets/story/');
  assert.deepEqual(
    home.studio.clips.s1.pictures.map((one) => /\.mp4$/.test(one.item)),
    [false, true, true],
  );
  // the line of a silent clip in brackets stays for it: nobody has to press, and nothing is cut off
  const pictures = {
    s1: manifest.pictures.s1.map((one) => ({ url: one.file, video: one.video, from: one.from, at: one.at, stays: one.stays })),
  };
  let state = stepPlayback(createPlayback(now, null, { pictures, voices: { s1: { zh: [null, 'v', null, null] } }, auto: true }), {
    type: 'restart',
  }).state;
  const line = () => state.screen?.line;
  const wait = (s) => {
    for (let n = 0; n < s * 10; n += 1) state = stepPlayback(state, { type: 'tick', dt: 0.1, heard: 0.5 }).state;
  };
  wait(2.1);
  assert.equal(line(), 1);
  wait(5);
  state = stepPlayback(state, { type: 'voice', line: 1, ended: true }).state;
  wait(0.7);
  assert.equal(line(), 1, 'its voice is over, the clip is not');
  wait(0.5);
  assert.equal(line(), 2);
  wait(4.5);
  assert.equal(line(), 2);
  wait(0.8);
  assert.equal(line(), 3);
});
