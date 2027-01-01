/** What a scene's clips are called on the time line, and its times taken home. `pominis/dev/sandbox.sh run node --test plugins/story/test/*.test.mjs` */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { applyOps, openStory } from '../core.mjs';
import { fromPackage } from '../package.mjs';
import { backFromCut, dressed, filled, sceneToCut } from '../cut.mjs';
import { names } from '../names.mjs';

const story = {
  languages: { default: 'zh' },
  episode: { aspect: '9:16' },
  start: 's1',
  nodes: { s1: { kind: 'scene', title: { zh: '末班车' }, text: { zh: '车门开了。\n老人：“坐吧。”' }, music: 'train' } },
  studio: {
    clips: {
      s1: {
        pictures: [
          { item: 'assets/story/images/b08596329bbf.jpg' },
          { item: 'assets/story/images/ca6d6c760a55.jpg', from: 2, at: 0.4, items: { en: 'assets/story/images/182b654e063c.jpg' } },
        ],
        sounds: [{ item: 'assets/story/audio/s1-5a37efddd060.m4a', from: 2 }],
      },
    },
    music: { train: { item: 'assets/story/audio/train-1bae3f2b01d5.m4a' } },
  },
};

test('files are called by their place in the story, never by the code they are kept under', () => {
  const zh = names(story, 'zh');
  const en = names(story, 'en');
  assert.equal(zh('assets/story/images/ca6d6c760a55.jpg', 'ca6d6c760a55.jpg'), 'S1 第 2 张图');
  assert.equal(zh('assets/story/audio/train-1bae3f2b01d5.m4a', 'train-1bae3f2b01d5.m4a'), '列车声');
  assert.equal(en('assets/story/audio/s1-5a37efddd060.m4a', 's1-5a37efddd060.m4a'), 'Sound 1');
  assert.equal(zh('assets/story/images/182b654e063c.jpg', '182b654e063c.jpg'), 'S1 第 2 张图');
  assert.equal(zh('assets/audio/s8-35dc7734e71d.m4a', 's8-35dc7734e71d.m4a'), '未命名');
  assert.equal(zh('assets/audio/奶奶的歌.mp3', '奶奶的歌.mp3'), '奶奶的歌.mp3');
});

test("a scene goes to the time line in the story's shape, its clips with names, and comes back as it was", async () => {
  const root = await mkdtemp(join(tmpdir(), 'cut-'));
  await writeFile(join(root, 'x'), '');
  const { film, captions } = await sceneToCut(root, story, 's1');
  assert.match(film, /width=1080, height=1920/);
  assert.equal(film.match(/width: 1080px; height: 1920px; object-fit: cover/g).length, 2);
  assert.equal(
    filled(film.replaceAll(/style="left[^"]*"/g, 'style="object-fit: cover"'), story),
    film.replaceAll(/; animation: [^"]*/g, ''),
  );
  assert.match(film, /id="pic-2" data-name="第 2 张图"/);
  assert.match(film, /id="sound-1" data-name="音效 1"/);
  assert.match(film, /id="music" data-name="列车声"/);
  assert.deepEqual(backFromCut(story, 's1', film, captions), { ops: [], same: true });
  const later = film.replace(/(id="pic-2"[^>]* at=")([\d.]+)"/, (_all, before, at) => `${before}${Number(at) + 0.5}"`);
  const back = backFromCut(story, 's1', later, captions);
  assert.equal(back.same, false);
  assert.equal(back.ops[0].op, 'setPictures');
  assert.ok(back.ops[0].pictures[1].at > 0.4);
  const heard = backFromCut(
    story,
    's1',
    film.replace(/(id="sound-1"[^>]* at=")([\d.]+)"/, (_all, before, at) => `${before}${Number(at) + 0.5}"`),
    captions,
  );
  assert.deepEqual(
    heard.ops.map((one) => one.op),
    ['setSounds'],
  );
  assert.ok(heard.ops[0].sounds[0].at > 0, 'a sound that was moved comes back to its line');
  assert.equal(
    names(story, 'zh', { letter: '那封信' })('assets/audio/music/music-letter-9117877c.m4a', 'music-letter-9117877c.m4a'),
    '那封信',
  );
  assert.equal(
    names(story, 'zh', { 'music-letter': '那封信', 'sfx-letter': '信纸' })(
      'assets/audio/sfx/sfx-letter-9117877c.m4a',
      'sfx-letter-9117877c.m4a',
    ),
    '信纸',
  );
});

test('whichever picture is taken out of a scene there, and however far the others move up, the story takes the cut: every other picture is in it, in its order', async () => {
  const root = join(import.meta.dirname, '../../../story-kit/examples/last-train');
  const { story: example } = openStory(fromPackage(JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')), './'));
  const secondsOf = (time) => time.split(':').reduce((sum, one) => sum * 60 + Number(one), 0);
  const clock = (time) => new Date(Math.round(time * 1000)).toISOString().slice(11, 23);
  let tried = 0;
  for (const [id, { pictures = [] }] of Object.entries(example.studio.clips)) {
    if (example.nodes[id].kind !== 'scene' || !pictures.length) continue;
    const { film, captions } = await sceneToCut(root, example, id);
    const at = [...film.matchAll(/id="pic-(\d+)"[^>]* at="([\d.]+)"/g)].map(([, , time]) => Number(time));
    for (let out = 0; out < pictures.length - 1; out += 1)
      for (const stays of [0, 1, 99]) {
        // OpenFilm moves up what comes after it, and the voices and captions that hang on that: the last line, or all of them, may stay where they are
        const [gone, begins] = [at[out + 1] - at[out], at[out]];
        const cut = film
          .replace(new RegExp(`  <(img|video) id="pic-${out + 1}"[^>]*>(</video>)?\\n`), '')
          .replace(
            /(id="pic-\d+"[^>]* at=")([\d.]+)"/g,
            (_all, before, time) => `${before}${Number(time) > begins ? Number(time) - gone : time}"`,
          );
        const lines = [...captions.matchAll(/-->/g)].length;
        let n = 0;
        const words = captions.replace(/([\d:.]+) --> ([\d:.]+)/g, (all, from, to) => {
          n += 1;
          return secondsOf(from) > begins && n <= lines - stays
            ? `${clock(secondsOf(from) - gone)} --> ${clock(secondsOf(to) - gone)}`
            : all;
        });
        const { ops } = backFromCut(example, id, cut, words);
        const next = applyOps(example, ops);
        assert.ok(next.ok, `${id} without picture ${out + 1}: ${JSON.stringify(next)}`.slice(0, 300));
        assert.deepEqual(
          next.story.studio.clips[id].pictures.map(({ item }) => item),
          pictures.filter((_one, k) => k !== out).map(({ item }) => item),
        );
        tried += 1;
      }
  }
  assert.ok(tried > 100, `${tried}`);
});
test('the words on the picture are those of the player: no name before them, 8 % free at both sides, a time line from before gets them too', () => {
  const old =
    'WEBVTT\n\nl1\n00:00:00.000 --> 00:00:01.500\n车门开了。\n\nl2\n00:00:01.500 --> 00:00:03.000\n老人：坐吧。\n\nl3\n00:00:03.000 --> 00:00:04.000\n我自己写的\n';
  const spoken = { ...story, nodes: { s1: { ...story.nodes.s1, text: { zh: '车门开了。\n老人：坐吧。' } } } };
  const now = dressed(old, spoken, 's1');
  assert.match(now, /^WEBVTT\n\nREGION\nid:words\nwidth:84%/);
  assert.match(now, /viewportanchor:8%,/);
  assert.match(now, /01\.500 region:words align:left\n<c\.told>车门开了。<\/c>\n/);
  assert.match(now, /align:left\n坐吧。\n/);
  assert.doesNotMatch(now, /老人/);
  assert.match(now, /align:left\n我自己写的\n/);
  assert.equal(dressed(now, spoken, 's1'), now); // once
});
