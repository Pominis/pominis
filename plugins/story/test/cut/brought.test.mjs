/** A clip somebody has brought is a scene of its own: Cut opens with it, what is cut out of it is what the map says and what a viewer sees, here and in the file others get. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps, cutMark, openStory, saidCaptions } from '../../core.mjs';
import { backFromCut, beyond, sceneToCut } from '../../cut.mjs';
import { openCut } from '../../cuts.mjs';
import { readVtt } from '../../../film/lib/captions.mjs';
import { readFilmFile } from '../../../film/lib/film-core.mjs';
import { pack } from '../../pack/pack.mjs';
import { PlayerController, VoicePlayer, indexProject, readPackage, resolveSceneClips } from '../parts.mjs';

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const TEXT = '（夜里）\n阿青：你来了。\n老陈：东西带来了吗？';
const story = openStory({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: '夜', aspect: '16:9' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: { kind: 'scene', title: '门外', next: 's2' },
    s2: { kind: 'scene', title: '电话', text: TEXT, next: 's3' },
    s3: { kind: 'scene', title: '空的', next: 'e1' },
    e1: { kind: 'ending', title: '完' },
  },
  studio: {
    clips: {
      s1: { source: { type: 'video', item: 'assets/videos/门外.mp4' } },
      s2: { source: { type: 'video', item: 'assets/videos/电话.mp4' }, pictures: [{ item: 'assets/image/a.png' }] },
    },
    layout: {},
    playtest: { routes: {} },
  },
}).story;
let root;
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'brought-'));
  for (const folder of ['assets/videos', 'assets/story/cuts', 'assets/image']) await mkdir(join(root, folder), { recursive: true });
  const clip = (path, seconds, hz) =>
    ff('-f', 'lavfi', '-i', `testsrc2=s=320x180:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `sine=f=${hz}:r=48000:d=${seconds}`, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', join(root, path)); // prettier-ignore
  clip('assets/videos/门外.mp4', 4, 200);
  clip('assets/videos/电话.mp4', 6, 300);
  clip('assets/story/cuts/s1-0123456789.mp4', 2, 400);
  ff('-f', 'lavfi', '-i', 'testsrc2=s=90x160:d=0.1', '-frames:v', '1', join(root, 'assets/image/a.png'));
});
after(() => rm(root, { recursive: true, force: true }));
const tracks = (film) => readFilmFile(film).value.tracks;

test('it lies on the time line of its scene, whole and with its sound, and nobody has cut there yet', async () => {
  const { film, captions } = await sceneToCut(root, story, 's1');
  const [clip, ...more] = tracks(film).flatMap((track) => track.clips);
  assert.deepEqual([clip.src, clip.at ?? 0, clip.volume, more.length], ['../../assets/videos/门外.mp4', 0, undefined, 0]);
  assert.ok(Math.abs(clip.time[1] - 4) < 0.05);
  assert.deepEqual(beyond(film, captions, film, captions), []);
  const kinds = {
    start: [/#t=0,[\d.]+/, '#t=1.5,4'],
    length: [/#t=0,[\d.]+/, '#t=0,2.5'],
    swap: [/ *<video id="film"[^>]*><\/video>/, '  <video id="other" src="../../assets/videos/电话.mp4#t=0,4"></video>'],
    clip: [/<\/video>/, '</video>\n  <video id="other" src="../../assets/videos/电话.mp4#t=0,1" at="4"></video>'],
    volume: [/ at="0"/, ' at="0" volume="0.5"'],
  };
  for (const [kind, [from, to]] of Object.entries(kinds))
    assert.ok(beyond(film, captions, film.replace(from, to), captions).includes(kind), kind);
});

test('where somebody speaks in it the captions stand as the player has them, and its times never touch what lies in the story', async () => {
  const { film, captions } = await sceneToCut(root, story, 's2');
  assert.equal(tracks(film).flatMap((track) => track.clips).length, 1, 'what a viewer does not see is not laid there');
  const said = saidCaptions(TEXT, 'zh', { seconds: 6 }).zh;
  const cues = readVtt(captions).cues.filter((cue) => cue.text.trim());
  assert.deepEqual(cues.map((cue) => cue.text), ['你来了。', '东西带来了吗？']); // prettier-ignore
  cues.forEach((cue, n) => assert.ok(Math.abs(cue.start - said[n].start) < 0.05 && Math.abs(cue.end - said[n].end) < 0.05));
  assert.deepEqual(backFromCut(story, 's2', film.replace(/#t=0,[\d.]+/, '#t=2,3'), captions), { ops: [], same: true });
});

test('a scene with nothing in it has its picture track already, and one that was opened empty before gets its clip', async () => {
  const { film } = await sceneToCut(root, story, 's3');
  assert.deepEqual(tracks(film).map((track) => [track.clips.length, Boolean(track.captions)]), [[0, true], [0, false]]); // prettier-ignore
  await openCut(root, story, 's3');
  await openCut(root, applyOps(story, [{ op: 'bindScene', node: 's3', source: { type: 'video', item: 'assets/videos/门外.mp4' } }]).story, 's3'); // prettier-ignore
  assert.match(await readFile(join(root, 'timelines/s3/film.html'), 'utf8'), /门外\.mp4#t=0,4/);
});

test('the cut is what the map says, what plays and what leaves, with the captions it was given there', async () => {
  const cut = { item: 'assets/story/cuts/s1-0123456789.mp4', of: cutMark(story, 's1'), language: 'zh', seconds: 2, times: [], captions: [{ start: 0.5, end: 1.5, text: '开门' }] }; // prettier-ignore
  const now = applyOps(story, [{ op: 'setCut', node: 's1', cut }]).story;
  const paths = ['assets/videos/门外.mp4', 'assets/videos/电话.mp4', cut.item];
  const shot = {
    project: { id: 'p' },
    eventCursor: 1,
    canvasItems: paths.map((id) => ({ id, kind: 'video', title: id, position: { x: 0, y: 0 }, height: 1, asset: id })),
    assets: paths.map((id, n) => ({
      id,
      kind: 'video',
      name: id,
      metadata: { durationSeconds: [4, 6, 2.05][n], width: 320, height: 180 },
    })),
  };
  const { scenes, clips } = resolveSceneClips(shot, now, indexProject(shot));
  assert.deepEqual([scenes.s1.clip.asset, scenes.s1.clip.seconds, clips.s1.seconds, scenes.s1.cut], [cut.item, 2, 2, true]);
  assert.deepEqual(scenes.s1.frames, [`${cut.item}#t=0.30`, `${cut.item}#t=1.00`]);
  assert.deepEqual([scenes.s2.clip.seconds, scenes.s2.frames.length, scenes.s2.cut], [6, 1, undefined]);

  const { manifest, left } = await pack({ root, story: now, keep: join(root, 'keep') });
  assert.deepEqual(left.filter((one) => one.scene !== 's3'), []); // prettier-ignore
  assert.ok(Math.abs(manifest.clips.s1.seconds - 2) < 0.1, `it leaves as it was cut: ${manifest.clips.s1.seconds}`);
  assert.deepEqual(Object.keys(manifest.clips.s1.captions ?? {}), ['zh']);
  for (const language of ['zh-CN', 'en-US']) {
    const pkg = readPackage(JSON.parse(JSON.stringify(manifest)), 'abcdefghij', new URL('http://x/p/abcdefghij/manifest.json'), { language, bytes: 1000 }); // prettier-ignore
    const one = new PlayerController(
      { story: pkg.story, clips: pkg.clips, pictures: pkg.pictures, voices: pkg.voices, language },
      {
        autoPlay: false,
        voice: new VoicePlayer(() => ({ addEventListener() {}, play() {}, pause() {}, removeAttribute() {} })),
        createVideo: () => new Proxy({}, { get: (_t, key) => (key === 'style' ? {} : () => {}), set: () => true }),
      },
    );
    assert.deepEqual(Object.keys(one.clips), ['s1', 's2'], language);
  }
  const old = await pack({ root, story: applyOps(now, [{ op: 'setField', node: 's1', field: 'text', value: '阿青：谁？' }]).story, keep: join(root, 'keep') }); // prettier-ignore
  assert.ok(Math.abs(old.manifest.clips.s1.seconds - 4) < 0.1, 'an old cut is not shown: the clip as it came is');
});
