/** Who has the line: what is on screen first, then what may come next, and nothing of a way that is closed.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PlayerController, SMALL_PICTURE, Sizes, VoicePlayer, inHand, readPackage } from './parts.mjs';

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
    s2: scene('s4'),
    s3: scene('e1'),
    s4: scene('e1'),
    e1: { kind: 'ending', title: '完' },
  },
};
const clips = Object.fromEntries(['s1', 's2', 's3', 's4'].map((id) => [id, { url: `${id}.mp4`, seconds: 30 }]));

/** A video whose bytes come when the test says so. `says`: whether it tells how much has come. So short that a question is near from its beginning. */
function videos(says = true, duration = 18) {
  const all = [];
  const create = () => {
    const heard = {};
    let ready = 0;
    let hint = 'auto';
    const video = {
      src: '',
      currentTime: 0,
      duration,
      readyState: 0,
      paused: true,
      ended: false,
      muted: false,
      playbackRate: 1,
      loop: false,
      get preload() {
        return hint;
      },
      /** Told to stop, a browser says when it has. `slow`: not yet. */
      set preload(now) {
        const stops = hint === 'auto' && now === 'metadata' && says && !all.slow;
        hint = now;
        if (stops) video.say('suspend');
      },
      ...(says && { buffered: { get length() { return ready ? 1 : 0; }, start: () => 0, end: () => ready } }), // prettier-ignore
      play() {
        video.paused = false;
        return Promise.resolve();
      },
      pause: () => void (video.paused = true),
      load: () => void (ready = video.readyState = video.currentTime = 0),
      setAttribute() {},
      removeAttribute: (name) => void (name === 'src' && (video.src = '')),
      addEventListener: (type, listener) => void (heard[type] = listener),
      removeEventListener() {},
      say: (type) => heard[type]?.(),
      /** So many seconds of it lie ready. */
      has(seconds) {
        ready = seconds;
        video.readyState = 4;
        video.say('progress');
      },
      at(seconds) {
        video.currentTime = seconds;
        video.say('timeupdate');
      },
    };
    all.push(video);
    return video;
  };
  /** What is asked for now, each clip with a sign for those that are not to fetch any more. */
  const line = () => all.filter(({ src }) => src).map(({ src, preload }) => src.slice(0, 2) + (preload === 'auto' ? '' : '-')).sort().join(' '); // prettier-ignore
  return { create, all, line, of: (id) => all.find(({ src }) => src === `${id}.mp4`) };
}
const silent = { src: '', muted: false, playbackRate: 1, play: () => Promise.resolve(), pause() {}, removeAttribute() {}, addEventListener() {} }; // prettier-ignore
const played = (create, input = {}, more = {}) => {
  const player = new PlayerController(
    { story, clips, ...input },
    {
      createVideo: create,
      voice: new VoicePlayer(() => silent),
      scheduler: { now: () => 0, frame: () => 1, cancelFrame() {}, timeout: () => 1, clearTimeout() {} },
      autoPlay: false,
      ...more,
    },
  );
  player.attach({ add() {}, remove() {} });
  return player;
};

test('the first clip is alone until some seconds of it lie ready; then both answers get a beginning, then enough, one after the other', () => {
  const { create, line, of } = videos();
  const player = played(create, {}, { warmStart: true });
  assert.equal(line(), 's1-', 'before the start its beginning');
  player.start();
  assert.equal(line(), 's1');
  of('s1').has(4);
  assert.deepEqual([line(), player.getSnapshot().free], ['s1', false]);
  of('s1').has(6.5);
  assert.deepEqual([line(), player.getSnapshot().free], ['s1 s2', true]);
  of('s2').has(1);
  assert.equal(line(), 's1 s2');
  of('s2').has(1.6);
  assert.equal(line(), 's1 s2- s3', 'the other answer, too, before the first has more');
  of('s3').has(2);
  assert.equal(line(), 's1 s2 s3-');
  of('s2').has(5);
  assert.equal(line(), 's1 s2- s3');
  of('s3').has(30);
  assert.equal(line(), 's1 s2- s3-', 'and no more: one of them is never seen');
});

test('never two of them at once: the next waits until the one before has come in, and the clip on screen has made up for it', () => {
  const { create, all, line, of } = videos();
  const player = played(create);
  player.start();
  of('s1').has(6.5);
  all.slow = true;
  of('s2').has(1.6);
  assert.equal(line(), 's1 s2-', 'it was told to stop, and still draws');
  all.slow = false;
  of('s1').at(1);
  of('s2').say('suspend');
  assert.equal(line(), 's1 s2-', 'five seconds and a half are not enough for another one');
  of('s1').has(7.1);
  assert.equal(line(), 's1 s2- s3');
});

test('when little is left of the clip on screen it has the line again, and what has come of the others stays', () => {
  const { create, line, of } = videos();
  const player = played(create);
  player.start();
  of('s1').has(7);
  of('s2').has(1);
  of('s1').at(3.5);
  assert.equal(line(), 's1 s2', 'three seconds and a half are enough to go on');
  of('s1').at(4.5);
  assert.equal(line(), 's1 s2-');
  of('s1').has(9);
  assert.equal(line(), 's1 s2-', 'and not at once back');
  of('s1').has(11);
  assert.equal(line(), 's1 s2');
  assert.equal(inHand(of('s2'), 0), 1);
});

test('with long to go the clip on screen has run for a moment, and has twice as much in hand, before another one gets a turn', () => {
  const { create, line, of } = videos(true, 60);
  const player = played(create);
  player.start();
  of('s1').has(60);
  assert.deepEqual([line(), player.getSnapshot().free], ['s1', true], 'however fast the line is; music may come');
  of('s1').at(1.9);
  assert.equal(line(), 's1');
  of('s1').at(2);
  assert.equal(line(), 's1 s2');
});

test('what lies ready of a long one is counted: twelve seconds, and below six it has the line again; near its end as ever', () => {
  const { create, line, of } = videos(true, 60);
  const player = played(create, { clips: { ...clips, s1: { url: 's1.mp4', seconds: 60 } } });
  player.start();
  of('s1').has(13);
  of('s1').at(2);
  assert.equal(line(), 's1', 'eleven are not enough');
  of('s1').has(14);
  assert.equal(line(), 's1 s2');
  of('s1').at(7.5);
  assert.equal(line(), 's1 s2');
  of('s1').at(8.5);
  assert.equal(line(), 's1 s2-');
  of('s1').at(39);
  of('s1').has(46);
  assert.equal(line(), 's1 s2-');
  of('s1').at(40);
  assert.equal(line(), 's1 s2', 'with twenty seconds to go six are enough');
});

test('held by the viewer in its first moment it lets the others have the line', () => {
  const { create, line, of } = videos(true, 60);
  const player = played(create);
  player.start();
  of('s1').has(13);
  player.hold();
  of('s1').say('progress');
  assert.equal(line(), 's1 s2');
});

test('a browser that stops by itself has enough, whatever it says it has', () => {
  const { create, line, of } = videos();
  const player = played(create);
  player.start();
  of('s1').has(2);
  of('s1').say('suspend');
  assert.equal(line(), 's1 s2');
  of('s1').at(1.9);
  assert.equal(line(), 's1 s2');
  of('s2').say('suspend');
  assert.equal(line(), 's1 s2- s3', 'one that is not fetched before it is touched keeps nobody waiting');
  of('s1').say('waiting');
  assert.equal(line(), 's1 s2- s3-');
});

test('two roads with the same clip take one place, so the fourth answer has its beginning, too', () => {
  const { create, line, of } = videos();
  const nodes = {
    ...story.nodes,
    c1: { kind: 'choice', prompt: '谁去？', timer: 5, timeout: { to: 'late' }, options: ['s2', 's3', 's4', 's5'].map((to, i) => ({ id: 'abcd'[i], label: to, to })) }, // prettier-ignore
    late: scene('e1'),
    s5: scene('e1'),
  };
  const five = { ...clips, late: clips.s2, s5: { url: 's5.mp4', seconds: 30 } };
  const player = played(create, { story: { ...story, nodes }, clips: five });
  player.start();
  of('s1').has(18);
  for (const id of ['s2', 's3', 's4', 's5']) of(id).has(6);
  assert.equal(line(), 's1 s2- s3- s4- s5-');
});

test('after an answer the other way is given up, and the one that was taken has the line', () => {
  const { create, line, of } = videos();
  const player = played(create);
  player.start();
  of('s1').has(30);
  for (const [id, seconds] of [['s2', 2], ['s3', 2], ['s2', 5], ['s3', 5]]) of(id).has(seconds); // prettier-ignore
  player.dispatch({ type: 'mediaTime', seconds: 26 });
  player.pick('b');
  assert.equal(line(), 's3', 'five seconds of it are there, and it goes on alone');
  assert.equal(of('s3').paused, false);
});

/** A player with a clock the test moves; `passes`: so much time goes by. */
const watched = (video) => {
  let clock = 0;
  const waits = [];
  const player = played(
    video.create,
    {},
    {
      scheduler: { now: () => clock, frame: (then) => waits.push([clock + 16, then]), cancelFrame() {}, timeout: (then, ms) => waits.push([clock + ms, then]), clearTimeout() {} }, // prettier-ignore
    },
  );
  const passes = (ms) => {
    const end = clock + ms;
    for (;;) {
      const [next] = waits.filter(([at]) => at <= end).sort(([a], [b]) => a - b);
      if (!next) break;
      waits.splice(waits.indexOf(next), 1);
      clock = next[0];
      next[1]();
    }
    clock = end;
  };
  return { player, passes };
};

test('the line of the clip on screen dies: when it has run dry it is asked for anew at that very moment, over another address, behind the last picture', () => {
  const video = videos();
  const { player, passes } = watched(video);
  player.start();
  const first = video.of('s1');
  first.has(9);
  passes(8000);
  Object.assign(first, { currentTime: 8.9, readyState: 2 }).say('waiting');
  assert.equal(video.all.filter(({ src }) => src.startsWith('s1')).length, 1, 'it is given a moment');
  passes(300);
  const second = video.all.find(({ src }) => src === 's1.mp4#1');
  assert.deepEqual([first.src, first.paused, second.paused], ['s1.mp4', true, false], 'the last picture stands');
  second.readyState = 1;
  second.say('loadedmetadata');
  assert.equal(second.currentTime, 8.9);
  Object.assign(second, { readyState: 4 }).say('seeked');
  second.say('playing');
  passes(400);
  assert.deepEqual([first.src, player.getSnapshot().loadError, player.getSnapshot().paused], ['', null, false]);
});

test('a slow line is no dead one, nor is a machine that cannot keep up; and with each try the player is more patient', () => {
  const video = videos();
  const { player, passes } = watched(video);
  player.start();
  const first = video.of('s1');
  for (let has = 0.1; has < 0.9; has += 0.1) {
    passes(2500);
    first.has(has);
    first.readyState = 2;
  }
  const asked = () => video.all.map(({ src }) => src).filter((src) => src.startsWith('s1')).join(' '); // prettier-ignore
  assert.equal(asked(), 's1.mp4', 'a little every two and a half seconds');
  first.has(6);
  first.readyState = 2;
  first.say('waiting');
  passes(20000);
  assert.equal(asked(), 's1.mp4', 'enough has come, it is only not shown');
  const other = videos();
  const again = watched(other);
  again.player.start();
  again.passes(2900);
  assert.equal(other.all.filter(({ src }) => src.startsWith('s1')).length, 1);
  again.passes(200);
  assert.ok(
    other.all.some(({ src }) => src === 's1.mp4#1'),
    'no answer at all for three seconds',
  );
  again.passes(5000);
  assert.ok(!other.all.some(({ src }) => src === 's1.mp4#2'));
  again.passes(1200);
  assert.ok(
    other.all.some(({ src }) => src === 's1.mp4#2'),
    'then for six',
  );
});

test('a page hears when something of the story can be seen: the first frame of a clip, a picture that is there, words at once', () => {
  const frames = [];
  const { create, of } = videos();
  const player = played((...a) => Object.assign(create(...a), { requestVideoFrameCallback: (then) => frames.push(then), cancelVideoFrameCallback() {} })); // prettier-ignore
  player.start();
  of('s1').has(1);
  assert.equal(player.getSnapshot().seen, false);
  frames.pop()();
  assert.equal(player.getSnapshot().seen, true);
  const { s1: _, ...others } = clips;
  const drawn = played(videos().create, { clips: others, pictures: { s1: [{ url: 'a.jpg' }] } }, { tellsPictures: true });
  assert.equal(drawn.getSnapshot().seen, false, 'not before it begins');
  drawn.start();
  assert.equal(drawn.getSnapshot().seen, false);
  drawn.shows();
  assert.equal(drawn.getSnapshot().seen, true);
  const told = played(videos().create, { clips: others }, { tellsPictures: true });
  told.start();
  assert.equal(told.getSnapshot().seen, true);
});

test('a browser that stops a clip in its first moment is not taken at its word, once; later, or again, it stands still as ever', () => {
  const { create, of } = videos();
  const player = played(create);
  player.start();
  const video = of('s1');
  video.has(5);
  const stops = (seconds) => {
    video.currentTime = seconds;
    video.paused = true;
    video.say('pause');
  };
  stops(0);
  assert.deepEqual([video.paused, player.getSnapshot().paused], [false, false]);
  stops(0.1);
  assert.deepEqual([video.paused, player.getSnapshot().paused], [true, true]);
  player.hold();
  assert.equal(video.paused, false);
  const other = videos();
  const later = played(other.create);
  later.start();
  other.of('s1').has(5);
  Object.assign(other.of('s1'), { currentTime: 3, paused: true }).say('pause');
  assert.equal(later.getSnapshot().paused, true);
});

test('a page begins it: the clip is asked for first, and the loudspeaker for the music comes after its first picture; inside a tap it comes at once', () => {
  const heard = [];
  const music = { unlock: () => heard.push('unlock'), set() {}, expect() {}, once: (url) => heard.push(url), hush() {}, destroy() {} };
  const timed = [];
  const begun = (byPage) => {
    const { create, line, of } = videos();
    const frames = [];
    const player = played(
      (...a) => Object.assign(create(...a), { requestVideoFrameCallback: (then) => frames.push(then), cancelVideoFrameCallback() {} }),
      { music: { lid: { url: 'lid', seconds: 6 } }, sounds: { s1: [{ url: 'door' }] } },
      { byPage, createMusic: () => music, scheduler: { now: () => 0, frame: () => 1, cancelFrame() {}, timeout: (then, ms) => timed.push([ms, then]), clearTimeout() {} } }, // prettier-ignore
    );
    player.unlock();
    player.start();
    of('s1').has(1);
    return { line, frames };
  };
  begun(false);
  assert.ok(heard.includes('unlock'));
  heard.length = timed.length = 0;
  const { line, frames } = begun(true);
  assert.deepEqual([line(), heard], ['s1', []]);
  timed.length = 0;
  frames.pop()();
  assert.deepEqual(heard, [], 'nor in the moment the picture comes');
  for (const [ms, then] of timed) if (ms === 400) then();
  assert.equal(heard[0], 'unlock');
});

test('a sound of the first picture that nobody could hear yet is heard after it', () => {
  const heard = [];
  const timed = [];
  const { s1: _, ...others } = clips;
  const player = played(
    videos().create,
    { clips: others, pictures: { s1: [{ url: 'a.jpg' }] }, sounds: { s1: [{ url: 'door' }] } },
    { byPage: true, tellsPictures: true, createMusic: () => ({ unlock() {}, set() {}, expect() {}, once: (url) => heard.push(url), hush() {}, destroy() {} }), scheduler: { now: () => 0, frame: () => 1, cancelFrame() {}, timeout: (then, ms) => timed.push([ms, then]), clearTimeout() {} } }, // prettier-ignore
  );
  player.start();
  assert.deepEqual(heard, []);
  timed.length = 0;
  player.shows();
  for (const [, then] of timed.splice(0)) then();
  assert.deepEqual(heard, ['door']);
});

test('a clip that does not load is no reason to wait for its picture', () => {
  const { create, of } = videos();
  const player = played(create);
  player.start();
  of('s1').say('error');
  assert.equal(player.getSnapshot().seen, true);
});

test('a browser that does not say what it has gets everything at once, as ever', () => {
  const { create, line } = videos(false);
  const player = played(create);
  player.start();
  assert.equal(line(), 's1 s2 s3');
});

test('a picture and its voice come before music, sounds, and the clips behind it', () => {
  const { create, line } = videos();
  const music = [];
  const expected = [];
  const { s1: _, ...others } = clips;
  const player = played(
    create,
    { clips: others, pictures: { s1: [{ url: 'a.jpg' }] }, music: { lid: { url: 'lid', seconds: 6 } }, sounds: { s1: [{ url: 'hall', loop: true, seconds: 3 }], s2: [{ url: 'door' }] }, story: { ...story, nodes: { ...story.nodes, s1: { ...story.nodes.s1, music: 'lid' } } } }, // prettier-ignore
    { tellsPictures: true, createMusic: () => ({ unlock() {}, set: (state) => music.push(state), expect: (urls) => expected.push(...urls), once() {}, hush() {}, destroy() {} }) }, // prettier-ignore
  );
  player.start();
  assert.deepEqual([line(), music.at(-1).track, music.at(-1).place, expected], ['', null, null, []]);
  player.stands('a.jpg');
  assert.deepEqual([line(), music.at(-1).track.url, music.at(-1).place.url], ['s2', 'lid', 'hall']);
});

/** The same story with a small file of three of its clips, on a page whose picture has this shorter side, with a clock the test moves. */
const twoSizes = (side) => {
  const video = videos();
  const page = { side, now: 0 };
  const files = new Map(['s1', 's2', 's3'].map((id) => [`${id}.mp4`, { small: `small/${id}.mp4`, needs: 1.5e6, whole: 4e6 }]));
  const player = played(video.create, {}, {
    sizes: new Sizes(files, () => page.side, () => false),
    scheduler: { now: () => page.now, frame: () => 1, cancelFrame() {}, timeout: () => 1, clearTimeout() {} },
  }); // prettier-ignore
  const what = () => video.all.map(({ src }) => src).filter(Boolean).sort().join(' '); // prettier-ignore
  const file = (src) => video.all.find((one) => one.src === src);
  /** So many seconds of the clip come in at so many bits a second, a piece every half second. */
  const comes = (src, seconds, bits, weighs) => {
    for (let has = 0; has < seconds; ) {
      page.now += 500;
      has = Math.min(seconds, has + (bits * 0.5) / weighs);
      file(src).has(has);
    }
  };
  return { ...video, page, player, what, file, comes };
};

test('on a phone the small files are fetched, and of a clip that has none the whole one', () => {
  const { player, what, file } = twoSizes(390);
  player.start();
  assert.equal(what(), 'small/s1.mp4');
  file('small/s1.mp4').has(30);
  file('small/s2.mp4').has(6);
  assert.equal(what(), 'small/s1.mp4 small/s2.mp4 small/s3.mp4');
  player.dispatch({ type: 'mediaTime', seconds: 26 });
  player.pick('a');
  assert.equal(file('small/s2.mp4').paused, false, 'what lay ready plays');
  file('small/s2.mp4').has(30);
  assert.equal(what(), 's4.mp4 small/s2.mp4');
});

test('on a large picture the whole ones, as long as the line carries them', () => {
  const { player, what, comes } = twoSizes(SMALL_PICTURE + 1);
  player.start();
  assert.equal(what(), 's1.mp4', 'nothing is known of the line yet');
  comes('s1.mp4', 7, 11e6, 4e6);
  assert.equal(what(), 's1.mp4 s2.mp4');
});

test('a line that does not carry them gets small ones from the next clip on; the one on screen stays as it is', () => {
  const { player, what, comes, page, file } = twoSizes(900);
  player.start();
  comes('s1.mp4', 9.5, 4.5e6, 4e6);
  assert.equal(what(), 's1.mp4 small/s2.mp4');
  const first = file('s1.mp4');
  comes('small/s2.mp4', 6, 4.5e6, 1.5e6);
  page.side = 300;
  player.resized();
  assert.equal(what(), 's1.mp4 small/s2.mp4 small/s3.mp4');
  assert.equal(first.src, 's1.mp4');
});

test('on a tight line the clip on screen keeps more in hand before others get their turn, and gets the line back sooner', () => {
  const { player, what, comes, file } = twoSizes(390);
  player.start();
  comes('small/s1.mp4', 8, 3e6, 1.5e6);
  assert.equal(what(), 'small/s1.mp4', 'eight seconds are not enough here');
  comes('small/s1.mp4', 9.5, 3e6, 1.5e6);
  assert.equal(what(), 'small/s1.mp4 small/s2.mp4');
  file('small/s1.mp4').at(5);
  assert.equal(file('small/s2.mp4').preload, 'metadata', 'four and a half are too few');
});

test('a browser that takes its time, for enough lies ready, says nothing of the line', () => {
  const { player, what, page, file } = twoSizes(900);
  player.start();
  file('s1.mp4').has(9);
  for (let has = 9; has < 14; has += 0.5) {
    page.now += 1000;
    file('s1.mp4').has(has);
  }
  assert.match(what(), /^s1.mp4 s2.mp4/);
});

test('the picture grows: what waits behind it is fetched whole, what is on screen keeps its size', () => {
  const { player, what, page, file } = twoSizes(390);
  player.start();
  file('small/s1.mp4').has(30);
  file('small/s2.mp4').has(2);
  page.side = 1080;
  player.resized();
  assert.equal(what(), 's2.mp4 small/s1.mp4');
});

test('a small file that is not there: its clip is fetched whole, where it was to begin, and nobody hears of it', () => {
  const { player, what, file } = twoSizes(390);
  player.start();
  file('small/s1.mp4').say('error');
  assert.equal(what(), 's1.mp4');
  assert.deepEqual([file('s1.mp4').paused, player.getSnapshot().loadError], [false, null]);
  file('s1.mp4').has(30);
  file('small/s2.mp4').say('error');
  assert.equal(what(), 's1.mp4 s2.mp4');
  file('s1.mp4').say('error');
  assert.notEqual(player.getSnapshot().loadError, null, 'the whole one says so, as ever');
});

test('which clips have a small file is said beside the story; what is not in order there is passed over', () => {
  const manifest = {
    format: 'interactive-story',
    formatVersion: 1,
    storyId: 'abcdefgh',
    episode: { title: 'x', aspect: '16:9' },
    languages: { default: 'zh' },
    start: 's1',
    nodes: { s1: { kind: 'scene', title: 'x', next: 'e1' }, e1: { kind: 'ending', title: '完' } },
    clips: { s1: { file: 'clips/a.mp4', seconds: 10 } },
    files: ['clips/a.mp4', 'clips/b.mp4', 'clips/c.mp4', 'clips/d.mp4'].map((path) => ({ path, bytes: 5e6, sha256: 'a'.repeat(64) })),
  };
  const small = { 'clips/a.mp4': { file: 'small/x.mp4', bytes: 2e6 }, 'clips/b.mp4': { file: '../x.mp4', bytes: 2e6 }, 'clips/c.mp4': { file: 'small/y.mp4', bytes: 6e6 }, 'clips/z.mp4': { file: 'small/z.mp4', bytes: 1 }, 'clips/d.mp4': 7 }; // prettier-ignore
  const read = (more) => [...readPackage(manifest, 'abcdefgh', new URL('https://x.test/p/manifest.json'), more).sizes];
  assert.deepEqual(read({ small }), [
    ['https://x.test/p/clips/a.mp4', { small: 'https://x.test/p/small/x.mp4', needs: 1.6e6, whole: 4e6 }],
  ]);
  assert.deepEqual([read({}), read({ small: 'x' })], [[], []]);
});
