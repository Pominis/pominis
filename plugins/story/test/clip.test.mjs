/** The fifteen seconds up to the first choice, as a time line. Needs ffmpeg. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { readFilmFile } from '../../film/lib/film-doc.mjs';
import { openStory } from '../core.mjs';
import { sceneToCut } from '../cut.mjs';
import { wayOf } from '../way.mjs';

let root;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const scene = (text, next) => ({ kind: 'scene', text, next, music: 'sea' });
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'clip-'));
  for (const folder of ['assets/image', 'assets/audio', 'assets/video']) await mkdir(join(root, folder), { recursive: true });
  for (const name of ['a', 'b'])
    ff('-f', 'lavfi', '-i', 'testsrc2=s=400x600:d=0.1', '-frames:v', '1', join(root, `assets/image/${name}.png`));
  ff('-f', 'lavfi', '-i', 'testsrc2=s=270x480:r=24:d=4', '-pix_fmt', 'yuv420p', join(root, 'assets/video/four.mp4'));
  for (const [name, d] of [
    ['sea', 7],
    ['voice', 2],
    ['wind', 5],
  ])
    ff('-f', 'lavfi', '-i', `sine=f=300:d=${d}`, join(root, `assets/audio/${name}.wav`));
});
after(() => rm(root, { recursive: true, force: true }));
const story = (lines, change = () => {}) => {
  const raw = {
    format: 'pominis.story',
    formatVersion: 3,
    episode: { title: '门外面', aspect: '9:16' },
    languages: { default: 'zh' },
    start: 's1',
    nodes: {
      s1: scene('（茶桌上的手机。）\n程母：你陪我听一遍，就一遍。\n（她没有动。）\n（窗外在下雨。）', 's2'),
      s2: scene(lines, 'c1'),
      c1: {
        kind: 'choice',
        prompt: '她把手机递过来。',
        options: [
          { id: 'a', label: '按下去', to: 'e1' },
          { id: 'b', label: '交给程砚 <b>', to: 'e1' },
          { id: 'c', label: '只有听过的人', to: 'e1', if: { visited: 's2' } },
        ],
      },
      e1: { kind: 'ending', title: '完' },
    },
    studio: {
      clips: {
        s1: {
          pictures: [{ item: 'assets/image/a.png' }, { item: 'assets/image/b.png', from: 3, dissolve: true }],
          voices: { zh: { '程母：你陪我听一遍，就一遍。': 'assets/audio/voice.wav' } },
          sounds: [{ item: 'assets/audio/wind.wav', loop: true }],
        },
        s2: { pictures: [{ item: 'assets/image/a.png' }, { item: 'assets/image/b.png', video: 'assets/video/four.mp4', from: 3 }] },
      },
      layout: {},
      playtest: { routes: {} },
      music: { sea: { item: 'assets/audio/sea.wav' } },
    },
  };
  change(raw);
  const opened = openStory(raw);
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  return opened.story;
};
const clipOf = (one, clip = { by: '作者 小林 · AI 生成', address: 'pominis.com/play/door' }) =>
  wayOf(
    root,
    one,
    'a',
    async (id) => {
      const { film, captions } = await sceneToCut(root, one, id);
      return { film, vtt: captions, music: 'assets/audio/sea.wav' };
    },
    clip,
  );
const spans = (film, pattern) =>
  [...film.matchAll(/<(?:img|video|audio|iframe)\b[^>]*>/g)]
    .flatMap(([tag]) => {
      const id = /\sid="([^"]*)"/.exec(tag)[1];
      if (!pattern.test(id)) return [];
      const at = Number(/\sat="(-?[\d.]+)"/.exec(tag)?.[1] ?? 0);
      const [, from, to] = (/#t=([\d.]+),([\d.]+)/.exec(tag) ?? []).map(Number);
      return [{ id, at, from, until: at + (to - from) / Number(/\sspeed="([\d.]+)"/.exec(tag)?.[1] ?? 1), tag }];
    })
    .sort((a, b) => a.at - b.at);
const whole = (list, until) => {
  let at = 0;
  for (const one of list) {
    assert.ok(Math.abs(one.at - at) < 0.06, `${one.id} begins at ${one.at}, and before it ended at ${at}`);
    at = one.until;
  }
  assert.ok(Math.abs(at - until) < 0.06, `ends at ${at}, not at ${until}`);
};

test('fifteen seconds that lead to the first choice: they begin with a line, something is seen and heard all the time, and they end on the question with title, maker and address', async () => {
  const way = await clipOf(story('（手机在桌上震动。）\n程宁：是照姐开车，你放心，二十分钟就到。\n（她的手指停在上面。）\n林照：别按。'));
  const film = way.files['film.html'];
  assert.deepEqual(readFilmFile(film).problems, []);
  assert.ok(way.seconds > 12 && way.seconds <= 15.01, String(way.seconds));
  assert.equal(way.ending, null);
  whole(spans(film, /-pic-/), way.seconds);
  whole(spans(film, /^music/), way.seconds);
  assert.ok(
    spans(film, /./).every((one) => one.at >= 0),
    'nothing before it begins',
  );
  const [first] = spans(film, /-pic-/);
  if (/animation/.test(first.tag) && first.at === 0 && first.from > 0)
    assert.match(first.tag, /animation: \w+ [\d.]+s -[\d.]+s both/, 'its slow movement goes on where it was');
  const page = way.files['to-choice.html'];
  for (const words of ['她把手机递过来。', '按下去', '交给程砚 &lt;b>', '门外面', '作者 小林 · AI 生成', 'pominis.com/play/door'])
    assert.ok(page.includes(words), words);
  assert.ok(!page.includes('只有听过的人'), 'only what everybody finds there');
  const [card] = spans(film, /^to-choice$/);
  assert.ok(card.until - card.at >= 3.6 && Math.abs(card.until - way.seconds) < 0.01);
  const said = [...way.files['lines.vtt'].matchAll(/\n([\d:.]+) --> ([\d:.]+)/g)].map((one) =>
    one.slice(1).map((time) => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)),
  );
  assert.ok(said.length && said.every(([a, b]) => a >= 0 && b <= card.at + 0.01));
});
test('a story that asks early gives fewer seconds and all of them; without an address its place stays empty; one without a choice gives none', async () => {
  const early = await clipOf(
    story('', (raw) => {
      raw.nodes.s1.next = 'c1';
      raw.nodes.s1.text = '程母：你听。';
      raw.studio.clips.s1.pictures = [{ item: 'assets/image/a.png' }];
      delete raw.studio.clips.s1.voices;
      delete raw.nodes.s2;
      delete raw.studio.clips.s2;
      delete raw.nodes.c1.options[2].if;
    }),
    { by: '', address: '' },
  );
  assert.ok(early.seconds < 10);
  whole(spans(early.files['film.html'], /-pic-/), early.seconds);
  assert.doesNotMatch(early.files['to-choice.html'], /<b class|<small>/);
  assert.equal(
    await clipOf(
      story('程母：你听。', (raw) => {
        raw.nodes.s2.next = 'e1';
        delete raw.nodes.c1;
      }),
    ),
    null,
  );
});
