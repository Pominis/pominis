/** What is heard of a clip goes out under the next one when an answer cuts it off (player/videoPool.ts).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PlayerController, VoicePlayer } from './parts.mjs';

const scene = (next) => ({ kind: 'scene', title: 'x', text: '她站着。', next });
const story = {
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: 'x', aspect: '16:9' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: scene('c1'),
    c1: {
      kind: 'choice',
      prompt: '开门吗？',
      timer: 5,
      default: 'a',
      options: [
        { id: 'a', label: '开', to: 's2' },
        { id: 'b', label: '不开', to: 's3' },
      ],
    },
    s2: scene('e1'),
    s3: scene('e1'),
    e1: { kind: 'ending', title: '完' },
  },
};
const all = Object.fromEntries(['s1', 's2', 's3'].map((id) => [id, { url: `${id}.mp4`, seconds: 30 }]));
const { s3: _, ...some } = all;

/** The question is open and the first clip runs. `loud`: its volume can be set. `ready`: the clips behind the answers have their first picture. */
function asked({ loud = true, ready = true, clips = all, pictures = {} } = {}) {
  const videos = [];
  const waits = [];
  const create = () => {
    const heard = {};
    let volume = 1;
    const video = {
      src: '',
      currentTime: 0,
      duration: 30,
      readyState: 0,
      paused: true,
      ended: false,
      muted: false,
      playbackRate: 1,
      loop: false,
      preload: 'auto',
      get volume() {
        return volume;
      },
      set volume(now) {
        if (loud) volume = now;
      },
      play: () => ((video.paused = false), Promise.resolve()),
      pause: () => void (video.paused = true),
      load() {},
      setAttribute: (_name, role) => void (video.role = role),
      removeAttribute: () => void (video.src = ''),
      addEventListener: (type, listener) => void (heard[type] = listener),
      removeEventListener() {},
      say: (type) => heard[type]?.(),
    };
    videos.push(video);
    return video;
  };
  let clock = 0;
  const silent = { src: '', muted: false, playbackRate: 1, play: () => Promise.resolve(), pause() {}, removeAttribute() {}, addEventListener() {} }; // prettier-ignore
  const player = new PlayerController(
    { story, clips, pictures },
    {
      createVideo: create,
      voice: new VoicePlayer(() => silent),
      scheduler: { now: () => clock, frame: (then) => waits.push([clock + 16, then]), cancelFrame() {}, timeout: (then, ms) => waits.push([clock + ms, then]), clearTimeout() {} }, // prettier-ignore
      autoPlay: false,
    },
  );
  player.attach({ add() {}, remove() {} });
  /** So much time goes by. */
  const pass = (ms) => {
    const end = clock + ms;
    for (;;) {
      const next = waits.filter(([at]) => at <= end).sort(([a], [b]) => a - b)[0];
      if (!next) break;
      waits.splice(waits.indexOf(next), 1);
      clock = next[0];
      next[1]();
    }
    clock = end;
  };
  const of = (id) => videos.find(({ src }) => src === `${id}.mp4`);
  const there = (id) => ((of(id).readyState = 4), of(id).say('playing'), pass(400));
  player.start();
  there('s1');
  if (ready) for (const id of ['s2', 's3']) if (of(id)) of(id).readyState = 4;
  for (const seconds of [25.5, 26.5]) {
    of('s1').currentTime = seconds;
    of('s1').say('timeupdate');
  }
  assert.equal(player.getSnapshot().playback.choice?.id, 'c1');
  return { player, of, pass, there, old: of('s1') };
}

test('an answer cuts the clip off: its picture goes at once, its sound over a fifth of a second', () => {
  const { player, of, pass, old } = asked();
  player.pick('b');
  assert.deepEqual([of('s3').role, of('s3').volume, old.role, old.paused, old.src], ['front', 1, 'leaving', false, 's1.mp4']);
  pass(100);
  assert.ok(old.volume > 0.4 && old.volume < 0.6, String(old.volume));
  assert.equal(old.paused, false);
  pass(110);
  assert.deepEqual([old.paused, old.src, old.role], [true, '', 'free'], 'and then it is put away');
});

test('the next clip has no picture yet: the old one stays before it, and is as silent after the same time', () => {
  const { player, of, pass, there, old } = asked({ ready: false });
  player.pick('b');
  pass(100);
  assert.deepEqual([old.role, old.paused, old.volume < 0.6], ['front', false, true]);
  pass(110);
  assert.deepEqual([old.role, old.paused, player.getSnapshot().paused], ['front', true, false]);
  there('s3');
  assert.deepEqual([of('s3').role, old.src], ['front', '']);
});

test('so does the sound of one under pictures', () => {
  const { player, pass, old } = asked({ clips: some, pictures: { s3: [{ url: 'a.jpg' }] } });
  player.pick('b');
  assert.equal(player.getSnapshot().visual.kind, 'picture');
  assert.equal(old.paused, false);
  pass(210);
  assert.equal(old.paused, true);
});

test('a pause stops it at once, and whoever cannot hear it, or whose telephone sets no volume, notices nothing', () => {
  const held = asked();
  held.player.pick('b');
  held.pass(60);
  held.player.pause();
  assert.deepEqual([held.old.paused, held.of('s3').paused], [true, true]);
  for (const one of [asked({ loud: false }), asked()]) {
    if (one.old.volume === 1) one.player.setMuted(true);
    one.player.pick('b');
    assert.deepEqual([one.old.paused, one.old.src], [true, '']);
  }
});

test('an element that has gone out is as loud as ever when its turn comes again', () => {
  const { player, of, pass, old } = asked();
  player.pick('b');
  pass(300);
  assert.ok(old.volume < 0.2);
  player.restart();
  assert.deepEqual([of('s1').volume, of('s1').paused], [1, false]);
});

test('as loud as the viewer wants it: every clip, one that goes out from there, and never silent by the button', () => {
  const { player, of, pass, old } = asked();
  player.setVolume(0.5);
  assert.deepEqual([old.volume, of('s3').volume, player.getSnapshot().volume], [0.5, 0.5, 0.5]);
  player.pick('b');
  assert.equal(of('s3').volume, 0.5);
  pass(40);
  assert.ok(old.volume < 0.5 && old.volume > 0, String(old.volume));
  player.setMuted(true);
  player.setVolume(0.3);
  assert.deepEqual([player.getSnapshot().muted, of('s3').muted, of('s3').volume], [false, false, 0.3], 'who turns it up wants to hear it');
  player.sound = 'muted'; // the browser lets nothing be heard yet, and the slider stands at nothing
  player.setVolume(0.3);
  assert.equal(player.getSnapshot().sound, 'on', 'also up to where it was');
  player.setVolume(0);
  player.enableSound();
  assert.equal(of('s3').volume, 1);
});
