/** Music under speech, own files, what a viewer reads and the length on the cover (two faults of the second trial).   pominis/dev/sandbox.sh run node --test plugins/story/test/heard.test.mjs */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { asRead, linesOf, openStory, shownLine } from '../core.mjs';
import { sceneToCut } from '../cut.mjs';
import { lengthOf, pack } from '../pack/pack.mjs';
import { MusicPlayer, PlayerController, UNDER, VoicePlayer, readPackage } from './parts.mjs';

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
let root;
/** How loud a file is, in LUFS. */
const loud = (file) =>
  Number(
    /I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(
      spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], {
        encoding: 'utf8',
      }).stderr.split('Summary:')[1],
    )[1],
  );
const near = (a, b, by = 0.6) => assert.ok(Math.abs(a - b) <= by, `${a}, wanted about ${b}`);
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'heard-'));
  for (const one of ['assets/image', 'assets/audio/music', 'assets/audio/vo']) await mkdir(join(root, one), { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=360x640:d=0.1', '-frames:v', '1', join(root, 'assets/image/a.png'));
  const tone = (hz, level, seconds, name) => ff('-f', 'lavfi', '-i', `sine=f=${hz}:d=${seconds},volume=${level}dB`, join(root, name));
  tone(220, -8, 6, 'assets/audio/music/music-lid-00000000.wav');
  tone(220, -30, 6, 'assets/audio/music/mine.wav');
  tone(220, 6, 6, 'assets/audio/music/loud.wav');
  tone(330, -4, 3, 'assets/audio/vo/x.wav');
});
after(() => rm(root, { recursive: true, force: true }));
const story = (music) =>
  openStory({
    format: 'pominis.story',
    formatVersion: 3,
    storyId: 'abcdefghij',
    episode: { title: 'x', aspect: '9:16' },
    languages: { default: 'zh' },
    start: 's1',
    nodes: {
      s1: { kind: 'scene', title: 'a', text: '（她站着。）\n程砚（很轻）：来。（停一下）走吧。\n（她不动。）', music: 'lid', next: 'c1' },
      c1: {
        kind: 'choice',
        prompt: '走吗？',
        timer: 10,
        default: 'a',
        options: [
          { id: 'a', label: '走', to: 'e1' },
          { id: 'b', label: '不走', to: 'e2' },
        ],
      },
      e1: { kind: 'ending', title: '走了' },
      e2: { kind: 'ending', title: '没走' },
    },
    studio: {
      clips: {
        s1: {
          pictures: [{ item: 'assets/image/a.png' }],
          voices: { zh: { '程砚（很轻）：来。（停一下）走吧。': 'assets/audio/vo/x.wav' } },
        },
      },
      layout: {},
      playtest: { routes: {} },
      music: { lid: { item: music } },
    },
  }).story;

test('music lies at least 15 dB under who speaks, also where no clip is, and comes up again slowly', () => {
  const states = [];
  const music = { unlock() {}, set: (state) => states.push(state), expect() {}, once() {}, hush() {}, destroy() {} };
  const now = { value: 0 };
  const timers = [];
  const scheduler = {
    now: () => now.value,
    frame: () => 1,
    cancelFrame() {},
    timeout: (f, ms) => {
      timers.push([f, ms]);
      return timers.length;
    },
    clearTimeout() {},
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
  const s = story('assets/audio/music/music-lid-00000000.wav');
  const player = new PlayerController(
    {
      story: s,
      clips: {},
      pictures: { s1: [{ url: 'a.jpg' }] },
      music: { lid: { url: 'lid', seconds: 6 } },
      voices: { s1: { zh: [null, 'x.m4a', null] } },
    },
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
  assert.equal(states.at(-1)?.under ?? null, null, 'nobody speaks in the first line');
  player.next();
  assert.equal(states.at(-1).under, 'voice');
  player.next();
  assert.equal(states.at(-1).under, null);
  assert.ok(-20 + 20 * Math.log10(UNDER.voice) <= -16 - 15, 'music of -20 LUFS against voices of about -16');
  const set = [];
  const gain = () => ({
    gain: { value: 0, cancelScheduledValues() {}, setTargetAtTime: (to, _at, slow) => set.push([to, slow]) },
    connect() {},
  });
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    createGain: gain,
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
    createBufferSource: () => ({ connect() {}, start() {}, stop() {} }),
    decodeAudioData: async () => ({ duration: 6 }),
  };
  const real = new MusicPlayer(
    async () => new ArrayBuffer(8),
    () => context,
  );
  real.unlock();
  const track = { url: 'lid', seconds: 6 };
  const to = (under) => {
    set.length = 0;
    real.set({ track, under, running: true, muted: false });
    return set[0];
  };
  to(null);
  const down = to('voice');
  const up = to(null);
  real.destroy();
  assert.equal(down[0], UNDER.voice);
  assert.equal(up[0], 1);
  assert.ok(down[1] < 0.2, 'down before the second word');
  assert.ok(up[1] > down[1] * 3, 'up slowly, so that it does not pump between two lines');
});
/** A story in pictures with a voice in its second line, and hands on everything that goes on by itself. */
const told = (auto = false) => {
  const music = [];
  const voice = [];
  const frames = [];
  const now = { value: 0 };
  const heard = {};
  const element = {
    src: '',
    muted: false,
    playbackRate: 1,
    currentTime: 0,
    duration: 4,
    play: () => (voice.push('play'), Promise.resolve()),
    pause: () => voice.push('pause'),
    removeAttribute() {},
    addEventListener: (name, f) => (heard[name] = f),
  };
  const player = new PlayerController(
    {
      story: story('assets/audio/music/music-lid-00000000.wav'),
      clips: {},
      pictures: { s1: [{ url: 'a.jpg' }] },
      music: { lid: { url: 'lid', seconds: 6 } },
      voices: { s1: { zh: [null, 'x.m4a', null] } },
    },
    {
      createMusic: () => ({ unlock() {}, set: (state) => music.push(state), expect() {}, once() {}, hush() {}, destroy() {} }),
      createVideo: () => ({ ...element, preload: '', setAttribute() {}, removeEventListener() {}, load() {}, style: {}, dataset: {} }),
      voice: new VoicePlayer(() => element),
      scheduler: {
        now: () => now.value,
        frame: (f) => frames.push(f),
        cancelFrame() {},
        timeout: () => 1,
        clearTimeout() {},
      },
      autoPlay: true,
      auto,
    },
  );
  player.attach({ add() {}, remove() {} });
  player.unlock();
  player.play();
  /** So many seconds pass, a picture at a time. */
  const pass = (seconds) => {
    for (let i = 0; i < seconds * 20; i++) {
      now.value += 50;
      for (const f of frames.splice(0)) f(now.value);
    }
  };
  const at = () => player.getSnapshot().playback.screen.line;
  return { player, music, voice, pass, at };
};
test('the button of the bar stops a voice where it is, and the next press lets it go on: the line stays', () => {
  const { player, music, voice, at } = told();
  player.next();
  assert.equal(at(), 1);
  voice.length = 0;
  player.hold();
  assert.deepEqual([at(), player.getSnapshot().paused, music.at(-1).running, voice.at(-1)], [1, true, false, 'pause']);
  player.hold();
  assert.deepEqual([at(), player.getSnapshot().paused, music.at(-1).running, voice.at(-1)], [1, false, true, 'play']);
});
test('it stops the time to the next line, which then goes on from there', () => {
  const { player, pass, at } = told();
  player.setAuto(true);
  const left = () => player.getSnapshot().playback.goesOnIn;
  pass(0.5);
  const before = left();
  assert.ok(before > 0);
  player.hold();
  pass(60);
  assert.deepEqual([at(), left()], [0, before]);
  player.hold();
  pass(before + 0.3);
  assert.equal(at(), 1);
});
test('where a line waits for the viewer it holds the music, says so, and never leads on; the space bar still does', () => {
  const { player, music, at } = told();
  player.hold();
  assert.deepEqual([at(), player.getSnapshot().paused, music.at(-1).running], [0, true, false]);
  player.hold();
  assert.deepEqual([at(), player.getSnapshot().paused, music.at(-1).running], [0, false, true]);
  player.togglePause();
  assert.equal(at(), 1);
});
test('music and the sound of the place go on over the words of an ending, and then go out; whoever goes back into the story hears them again', () => {
  const set = [];
  const param = (name) => ({
    value: 1,
    cancelScheduledValues: () => set.push([name, 'anew']),
    setTargetAtTime: (to, when) => set.push([name, to, when]),
  });
  const gains = ['all', 'track', 'place'];
  const context = {
    currentTime: 100,
    state: 'running',
    destination: {},
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
    createGain: () => ({ gain: param(gains.shift()), connect() {} }),
    createBufferSource: () => ({ connect() {}, start() {}, stop() {} }),
    decodeAudioData: async () => ({ duration: 6 }),
  };
  const real = new MusicPlayer(
    async () => new ArrayBuffer(8),
    () => context,
  );
  real.unlock();
  const now = { track: { url: 'lid', seconds: 6 }, place: { url: 'hall', seconds: 6 }, under: null, running: true, muted: false };
  const of = (name, more, at) => {
    set.length = 0;
    context.currentTime = at;
    real.set({ ...now, ...more });
    return set.filter((one) => one[0] === name && one[1] !== 'anew').map(([, ...rest]) => rest);
  };
  of('track', { under: 'voice', over: false }, 100);
  assert.deepEqual(of('track', { over: true }, 120), [
    [1, 120],
    [0, 130],
  ]);
  assert.deepEqual(of('place', { over: true, muted: true }, 121).at(-1), [0, 130], 'it does not begin again when something else changes');
  assert.deepEqual(of('track', { over: true, muted: false }, 140), [[0, 140]], 'and does not come back');
  assert.deepEqual(of('place', { over: false }, 150), [[1, 150]]);
  real.destroy();
});
test("in a package a person's own quieter music stays as quiet, a louder one goes down, and ours is as loud as it is to be", async () => {
  const made = async (item) => {
    const keep = join(root, '.openfilm/cache/pominis-share');
    const { manifest, files } = await pack({ root, story: story(item), keep });
    const file = files.find((one) => one.name === manifest.music.lid.file).file;
    return [loud(join(root, item)), loud(file)];
  };
  const [quiet, still] = await made('assets/audio/music/mine.wav');
  assert.ok(quiet < -40);
  near(still, quiet);
  near((await made('assets/audio/music/loud.wav'))[1], -20);
  near((await made('assets/audio/music/music-lid-00000000.wav'))[1], -20);
});
test('a viewer never reads how a line is to be said, neither on a picture nor on a card nor in Cut', async () => {
  const [, line] = linesOf(story('x').nodes.s1.text);
  assert.deepEqual(shownLine(line), { name: '程砚', words: '来。 走吧。' });
  assert.deepEqual(shownLine(linesOf('Rosa (quietly): Forty.')[0]), { name: 'Rosa', words: 'Forty.' });
  assert.deepEqual(shownLine({ name: '', words: '他来了（晚了）。' }), { name: '', words: '他来了（晚了）。' });
  assert.equal(shownLine({ name: 'A', words: '（笑）' }).words, '（笑）');
  assert.equal(
    asRead('（她站着。）\n程砚（很轻）：来。\nRosa (quietly): Forty.\n旁白（真的）。'),
    '她站着。\n程砚：来。\nRosa: Forty.\n旁白（真的）。',
  );
  const { captions, film } = await sceneToCut(root, story('assets/audio/music/mine.wav'), 's1');
  assert.doesNotMatch(captions, /停一下|很轻/);
  assert.match(captions, /走吧/);
  assert.ok(20 * Math.log10(Number(/id="music"[^>]*volume="([\d.]+)"/.exec(film)[1])) < -11);
});
test('the cover says how long a way really is: measured voices, and nobody waits for the clock to run out', async () => {
  const { manifest } = await pack({
    root,
    story: story('assets/audio/music/mine.wav'),
    keep: join(root, '.openfilm/cache/pominis-share'),
  });
  const [least, most] = manifest.seconds;
  assert.equal(least, most);
  near(least, 2 + 3.5 + 2 + 5, 0.6);
  const read = readPackage(manifest, 'abcdefghij', new URL('https://a.b/manifest.json'), {});
  assert.deepEqual([read.minSeconds, read.maxSeconds], [least, most]);
  const old = readPackage({ ...manifest, x: undefined }, 'abcdefghij', new URL('https://a.b/manifest.json'), {});
  assert.ok(old.minSeconds > 0, 'an older package is reckoned as before');
  for (const bad of [{ seconds: 'x' }, { seconds: [1] }, { seconds: [-1, 2] }, 7])
    assert.ok(
      readPackage({ ...manifest, x: bad && typeof bad === 'object' ? bad : {} }, 'abcdefghij', new URL('https://a.b/manifest.json'), {})
        .minSeconds > 0,
    );
  const round = lengthOf(
    {
      ...story('x'),
      nodes: {
        ...story('x').nodes,
        e1: { kind: 'ending', title: 'z' },
        c1: {
          ...story('x').nodes.c1,
          options: [
            { id: 'a', label: 'a', to: 's1' },
            { id: 'b', label: 'b', to: 'e2' },
          ],
        },
      },
    },
    {},
    {},
  );
  assert.ok(round.seconds[0] > 0 && round.seconds[1] < 60, 'where one can go round, the shortest way to each ending counts');
});
