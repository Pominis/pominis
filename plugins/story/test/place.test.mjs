/** The sound of a place under its scenes: in the player, on the time line, in a package; and whose sounds are in it.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { openStory } from '../core.mjs';
import { creditLines, sourcesIn } from '../credits.mjs';
import { backFromCut, beyond, sceneToCut } from '../cut.mjs';
import { fromPackage } from '../package.mjs';
import { pack } from '../pack/pack.mjs';
import { MusicPlayer, PlayerController, VoicePlayer, readPackage } from './parts.mjs';
import { around } from '../../../pominis/money/level.mjs';

let root;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const HALL = 'assets/audio/bed/bed-hall-00000000.m4a';
const DOOR = 'assets/audio/sfx/sfx-door-00000000.wav';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'place-'));
  for (const one of ['assets/image', 'assets/audio/bed', 'assets/audio/sfx', 'story']) await mkdir(join(root, one), { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=360x640:d=0.1', '-frames:v', '1', join(root, 'assets/image/a.png'));
  ff('-f', 'lavfi', '-i', 'anoisesrc=d=4:a=0.02:seed=3', join(root, 'assets/audio/bed/raw.wav'));
  ff('-f', 'lavfi', '-i', 'sine=f=300:d=0.5', join(root, DOOR));
});
after(() => rm(root, { recursive: true, force: true }));
const room = { item: HALL, loop: true };
const scene = (next, extra = {}) => ({
  kind: 'scene',
  title: 'x',
  text: '（她站着，很久没有说话。）\n（她还是不动，门在她身后。）',
  next,
  ...extra,
});
const clip = (sounds) => ({ pictures: [{ item: 'assets/image/a.png' }], ...(sounds ? { sounds } : {}) });
const story = openStory({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: 'x', aspect: '9:16' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: { s1: scene('s2'), s2: scene('s3'), s3: scene('e1'), e1: { kind: 'ending', title: '完' } },
  studio: {
    clips: { s1: clip([room, { item: DOOR, from: 2 }]), s2: clip([room]), s3: clip(null) },
    layout: {},
    playtest: { routes: {} },
    quiet: [HALL, DOOR],
  },
}).story;

test('a place is heard over and over, on into the next scene without a break, and is no noise that comes once', async () => {
  const states = [];
  const once = [];
  const music = {
    unlock() {},
    set: (state) => states.push(state),
    expect: (urls) => assert.ok(!urls.includes('hall')),
    once: (url) => once.push(url),
    hush() {},
    destroy() {},
  };
  const element = {
    src: '',
    muted: false,
    playbackRate: 1,
    play: () => Promise.resolve(),
    pause() {},
    removeAttribute() {},
    addEventListener() {},
  };
  const scheduler = { now: () => 0, frame: () => 1, cancelFrame() {}, timeout: () => 1, clearTimeout() {} };
  const sounds = {
    s1: [
      { url: 'hall', loop: true, seconds: 3 },
      { url: 'door', from: 2 },
    ],
    s2: [{ url: 'hall', loop: true, seconds: 3 }],
  };
  const pictures = Object.fromEntries(['s1', 's2', 's3'].map((id) => [id, [{ url: 'a.jpg' }]]));
  const player = new PlayerController(
    { story, clips: {}, pictures, sounds },
    {
      createMusic: () => music,
      createVideo: () => ({ ...element, preload: '', setAttribute() {}, removeEventListener() {}, load() {}, style: {}, dataset: {} }),
      voice: new VoicePlayer(() => element),
      scheduler,
      autoPlay: true,
    },
  );
  player.attach({ add() {}, remove() {} });
  player.unlock();
  player.play();
  const now = () => states.at(-1)?.place?.url ?? null;
  const heard = [];
  for (let n = 0; n < 5; n += 1) {
    player.next();
    heard.push(now());
  }
  assert.deepEqual(heard, ['hall', 'hall', 'hall', null, null]);
  assert.deepEqual(once, ['door']);
  let begun = 0;
  const levels = [];
  const gain = () => ({ gain: { value: 0, cancelScheduledValues() {}, setTargetAtTime: (to) => levels.push(to) }, connect() {} });
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    createGain: gain,
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
    createBufferSource: () => ({
      connect() {},
      start() {
        begun += 1;
      },
      stop() {},
    }),
    decodeAudioData: async () => ({ duration: 6 }),
  };
  const real = new MusicPlayer(
    async () => new ArrayBuffer(8),
    () => context,
  );
  real.unlock();
  const track = { url: 'lid', seconds: 6 };
  const place = { url: 'hall', seconds: 3 };
  const set = async (state) => {
    real.set({ track, place, under: null, running: true, muted: false, ...state });
    await new Promise((done) => setTimeout(done, 5));
  };
  await set({});
  assert.equal(begun, 2, 'music and the place, both');
  await set({ place: { ...place }, under: 'voice' });
  await set({ track: null });
  assert.equal(begun, 2, 'the same place goes on');
  await set({ place: { url: 'room', seconds: 3 } });
  assert.equal(begun, 4);
  real.destroy();
});
test('the round has no seam and is as long as whole frames of its file', async () => {
  const said = await around(root, 'assets/audio/bed/raw.wav', { lively: 1 });
  assert.equal(said.path, 'assets/audio/bed/raw.m4a');
  assert.ok(Math.abs(said.lufs + 42) < 1, String(said.lufs));
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', join(root, said.path), '-ac', '1', '-ar', '48000', '-f', 'f32le', '-']);
  const s = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));
  assert.equal(s.length % 1024, 0);
  assert.ok(said.seconds > 3 && said.seconds < 4);
  let most = 0;
  for (let i = 1; i < s.length; i += 1) most = Math.max(most, Math.abs(s[i] - s[i - 1]));
  assert.ok(Math.abs(s[0] - s.at(-1)) <= most);
  ff('-i', join(root, said.path), '-c', 'copy', join(root, HALL));
});
test('on the time line it lies under the whole scene; it stays when something else is moved, and goes when somebody takes it away', async () => {
  const { film, captions, seconds } = await sceneToCut(root, story, 's1');
  const beds = [...film.matchAll(/<audio id="bed-1[^>]*>/g)];
  assert.ok(beds.length > 1);
  const last = /#t=0,([\d.]+)" at="([\d.]+)"/.exec(beds.at(-1)[0]);
  assert.ok(Math.abs(Number(last[1]) + Number(last[2]) - seconds) < 0.01);
  assert.deepEqual(backFromCut(story, 's1', film, captions), { ops: [], same: true });
  const later = film.replace(/(id="sound-2"[^>]* at=")([\d.]+)"/, (_all, a, at) => `${a}${Number(at) + 0.6}"`);
  const moved = backFromCut(story, 's1', later, captions).ops;
  assert.equal(moved.length, 1);
  assert.deepEqual(moved[0].sounds[0], room);
  assert.ok(moved[0].sounds[1].at > 0);
  assert.deepEqual(beyond(film, captions, later, captions), []);
  const without = film.replace(/\s*<audio id="bed-[^>]*><\/audio>/g, '');
  assert.deepEqual(backFromCut(story, 's1', without, captions).ops[0].sounds, [{ item: DOOR, from: 2 }]);
});
test('a package has it with its length, and the names of whose sounds are in it; both come back', async () => {
  const cast = {
    sources: {
      [DOOR]: { cid: 'sound/door', name: { en: 'Door', zh: '门' }, by: 'openfilm', license: 'CC0-1.0', url: 'https://example.org/door' },
      [HALL]: {
        cid: 'sound/hall',
        name: { en: 'Hall', zh: '大厅' },
        by: 'somebody',
        license: 'CC-BY-4.0',
        url: 'https://example.org/hall',
        credit: 'Ada Byron',
      },
      'assets/audio/sfx/gone.m4a': { cid: 'sound/gone', name: { en: 'Gone' }, by: 'openfilm', license: 'CC0-1.0', url: 'x' },
    },
  };
  assert.deepEqual(creditLines(sourcesIn(story, cast)), [
    '- 门 / Door (sound/door): Free library — CC0-1.0, https://example.org/door',
    '- 大厅 / Hall (sound/hall): Ada Byron — CC-BY-4.0, https://example.org/hall',
  ]);
  await writeFile(join(root, 'story/cast.json'), JSON.stringify(cast));
  const { manifest } = await pack({ root, story, keep: join(root, 'keep') });
  const [place, door] = manifest.sounds.s1;
  assert.equal(place.loop, true);
  assert.ok(place.seconds > 3);
  assert.equal(manifest.sounds.s2[0].file, place.file, 'one file for the place');
  assert.deepEqual([door.loop, door.from], [undefined, 2]);
  assert.deepEqual(
    manifest.credits.sources.map((one) => [one.name, one.by, one.license]),
    [
      ['门', '免费素材库', 'CC0-1.0'],
      ['大厅', 'Ada Byron', 'CC-BY-4.0'],
    ],
  );
  const read = readPackage(manifest, 'abcdefghij', new URL('https://a.b/manifest.json'), {});
  assert.deepEqual([read.sounds.s1[0].loop, read.sounds.s1[0].seconds], [true, place.seconds]);
  const back = fromPackage(manifest, 'assets/story/');
  assert.ok(openStory(back).ok);
  assert.deepEqual(back.studio.clips.s2.sounds, [{ item: `assets/story/${place.file}`, loop: true }]);
  assert.equal(back.credits.sources.length, 2);
});
