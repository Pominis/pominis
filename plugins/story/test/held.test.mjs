/** Held at a question, or while somebody has written: the answer lets the story go on, whatever comes next.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PlayerController, VoicePlayer } from './parts.mjs';

const scene = (next, text = '她站着。') => ({ kind: 'scene', title: 'x', text, next });
const question = (options) => ({ kind: 'choice', prompt: '开门吗？', timer: 5, default: options[0][0], options: options.map(([id, to]) => ({ id, label: id, to })) }); // prettier-ignore
const story = {
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: 'x', aspect: '16:9' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: scene('c1'),
    c1: question([
      ['voice', 'spoken'],
      ['clip', 'filmed'],
      ['words', 'read'],
      ['card', 'bare'],
      ['asked', 'c2'],
      ['end', 'e1'],
    ]),
    c2: question([
      ['voice', 'spoken'],
      ['clip', 'filmed'],
    ]),
    spoken: scene('m1', '程砚：来。\n程砚：走吧。'),
    filmed: scene('e1'),
    read: scene('e1', '门开了。\n外面很黑。'),
    bare: scene('e1', '第二天。'),
    m1: {
      kind: 'std.message',
      version: 1,
      config: { character: '程砚', message: '到了吗？', replies: [{ id: 'yes', label: '到了。', answer: '好。' }] },
      outcomes: { yes: { to: 'late' }, silence: { to: 'e1' } },
      fallback: { outcome: 'silence', text: '到了吗？' },
    },
    late: scene('e1', '程砚：那就好。'),
    e1: { kind: 'ending', title: '完' },
  },
};

/** The question is open and somebody has let the story stand still. `auto`: words go on by themselves. */
function held(way, { filmed = false } = {}) {
  const videos = [];
  const waits = [];
  let clock = 0;
  const element = (more) => {
    const heard = {};
    return {
      src: '',
      currentTime: 0,
      duration: 20,
      readyState: 4,
      paused: true,
      ended: false,
      muted: false,
      volume: 1,
      playbackRate: 1,
      play() {
        this.paused = false;
        return Promise.resolve();
      },
      pause() {
        this.paused = true;
      },
      load() {},
      setAttribute() {},
      removeAttribute() {},
      addEventListener: (type, listener) => void (heard[type] = listener),
      removeEventListener() {},
      say: (type) => heard[type]?.(),
      ...more,
    };
  };
  const voice = element();
  const music = [];
  const picture = [{ url: 'a.jpg' }];
  const player = new PlayerController(
    {
      story,
      clips: { ...(filmed && { s1: { url: 's1.mp4', seconds: 20 } }), filmed: { url: 'filmed.mp4', seconds: 20 } },
      pictures: { ...(!filmed && { s1: picture }), spoken: picture, read: picture, late: picture },
      music: {},
      voices: { spoken: { zh: ['1.m4a', '2.m4a'] }, late: { zh: ['3.m4a'] } },
    },
    {
      createVideo: () => (videos.push(element()), videos.at(-1)),
      createMusic: () => ({ unlock() {}, set: (state) => music.push(state), expect() {}, once() {}, hush() {}, destroy() {} }),
      voice: new VoicePlayer(() => voice),
      scheduler: { now: () => clock, frame: (then) => waits.push([clock + 16, then]), cancelFrame() {}, timeout: (then, ms) => waits.push([clock + ms, then]), clearTimeout() {} }, // prettier-ignore
      autoPlay: false,
      auto: true,
    },
  );
  /** So much time goes by, for what plays as well. */
  const pass = (ms) => {
    const end = clock + ms;
    while (clock < end) {
      const next = Math.min(end, ...waits.map(([at]) => at));
      for (const one of [voice, ...videos]) if (!one.paused) one.currentTime += (next - clock) / 1000;
      clock = next;
      for (const one of waits.filter(([at]) => at <= clock)) {
        waits.splice(waits.indexOf(one), 1);
        one[1]();
      }
    }
  };
  const now = () => {
    const { paused, playback } = player.getSnapshot();
    return {
      paused,
      phase: playback.phase,
      node: playback.node,
      line: playback.screen?.line,
      played: playback.played,
      open: playback.choice?.id,
    };
  };
  player.attach({ add() {}, remove() {} });
  player.start();
  for (let i = 0; i < 400 && now().open !== 'c1'; i++) pass(100);
  assert.equal(now().open, 'c1');
  pass(500);
  player[way]();
  assert.equal(now().paused, true);
  const before = now().played;
  pass(60_000);
  assert.equal(now().played, before, 'it stands still');
  return { player, pass, now, voice, clip: (name) => videos.find(({ src }) => src === `${name}.mp4`) };
}

const WAYS = ['hold', 'togglePause', 'pause'];
/** What came after the answer moves, and nothing says that it stands still. */
const goesOn = ({ pass, now }, node) => {
  assert.deepEqual([now().paused, now().node], [false, node]);
  const { played } = now();
  pass(700);
  assert.ok(now().played > played, `${node} goes on`);
};

for (const way of WAYS)
  for (const filmed of [false, true]) {
    const where = `${way}, ${filmed ? 'over a clip' : 'over a picture'}`;
    test(`${where}: a line that is spoken is heard, and the next one after it`, () => {
      const it = held(way, { filmed });
      it.player.pick('voice');
      assert.deepEqual([it.voice.src, it.voice.paused], ['1.m4a', false]);
      goesOn(it, 'spoken');
      it.voice.say('ended');
      it.pass(3000);
      assert.deepEqual([it.now().line, it.voice.src, it.voice.paused], [1, '2.m4a', false]);
    });
    test(`${where}: a clip runs`, () => {
      const it = held(way, { filmed });
      it.player.pick('clip');
      assert.equal(it.clip('filmed').paused, false);
      goesOn(it, 'filmed');
    });
    test(`${where}: words alone go on in their reading time, with a picture and without`, () => {
      for (const [option, node] of [
        ['words', 'read'],
        ['card', 'bare'],
      ]) {
        // prettier-ignore
        const it = held(way, { filmed });
        it.player.pick(option);
        goesOn(it, node);
        it.pass(60_000);
        assert.equal(it.now().phase, 'ended');
      }
    });
    test(`${where}: another question has its time, and its answer is taken as well`, () => {
      const it = held(way, { filmed });
      it.player.pick('asked');
      goesOn(it, 'c2');
      assert.equal(it.now().open, 'c2');
      it.player[way]();
      it.pass(60_000);
      it.player.pick('voice');
      assert.deepEqual([it.now().node, it.voice.paused], ['spoken', false]);
    });
    test(`${where}: an ending is there, and from the beginning it plays again`, () => {
      const it = held(way, { filmed });
      it.player.pick('end');
      assert.deepEqual([it.now().phase, it.now().paused], ['ended', false]);
      it.player.restart();
      assert.deepEqual([it.now().paused, it.now().node, it.clip('s1')?.paused ?? false], [false, 's1', false]);
    });
  }

test('held in the very moment in which the question opens: the first press on an answer lets it go on, the second answers', () => {
  const it = held('hold');
  it.player.pick('asked');
  it.player.hold();
  it.pass(60_000);
  it.pass(1000);
  it.player.pick('voice');
  assert.equal(it.now().paused, false);
  it.pass(700);
  it.player.pick('voice');
  goesOn(it, 'spoken');
});

test('held while somebody waits for a reply: the reply lets it go on', () => {
  const it = held('hold');
  it.player.pick('voice');
  for (let i = 0; i < 40 && it.now().phase === 'card'; i++) {
    it.voice.say('ended');
    it.pass(1000);
  }
  assert.equal(it.now().phase, 'extension');
  it.player.hold();
  assert.equal(it.now().paused, true);
  it.player.reply('yes');
  assert.deepEqual([it.voice.src, it.voice.paused], ['3.m4a', false]);
  goesOn(it, 'late');
});
