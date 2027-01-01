/** Somebody's ending comes into my story: what is new is said, one press takes it in, and what does not fit is refused. No ffmpeg: the packages are made by hand. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkShape, openStory, walkStory } from '../core.mjs';
import { newIn, takenIn } from '../take.mjs';

const BASE = 'assets/story/';
const HASH = '0'.repeat(64);
const scene = (title, text, next, more = {}) => ({ kind: 'scene', title, text, next, ...more });
const nodes = () => ({
  s1: scene('红点', '程母：你陪我听。', 'c1'),
  c1: {
    kind: 'choice',
    title: '十一秒',
    prompt: '她把手机递过来。',
    options: [
      { id: 'a', label: '按下去', to: 's2' },
      { id: 'b', label: '交给程砚', to: 's3' },
    ],
  },
  s2: scene('留言', '程宁：门外面啊。', 'c2'),
  s3: scene('原话', '程砚：她说门外面。', 'c2'),
  c2: { kind: 'choice', prompt: '两百个人在外面。', options: [{ id: 'a', label: '出去说', to: 'e1' }] },
  e1: { kind: 'ending', title: '两百个人' },
});
const mine = (change = () => {}) => {
  const raw = {
    format: 'pominis.story',
    formatVersion: 3,
    episode: { title: '门外面', aspect: '9:16' },
    languages: { default: 'zh' },
    credits: { author: '小林' },
    start: 's1',
    nodes: nodes(),
    studio: {
      clips: { s1: { pictures: [{ item: 'assets/image/s1.png' }] } },
      layout: {},
      playtest: { routes: {} },
      music: { hall: { item: 'assets/audio/hall.mp3' } },
    },
  };
  change(raw);
  const opened = openStory(raw);
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  return { storyId: 'firstmaker', story: opened.story };
};
/** 阿明 lets 程砚 speak for himself: two scenes and an ending, only for who has listened. */
function version(change = () => {}) {
  const m = {
    format: 'interactive-story',
    formatVersion: 1,
    storyId: 'secondone1',
    episode: { title: '门外面', aspect: '9:16' },
    languages: { default: 'zh' },
    credits: { author: '阿明', remix: true, ai: 'generated' },
    parents: [{ storyId: 'firstmaker', title: '门外面', author: '小林', options: ['c2.b'] }],
    start: 's1',
    nodes: nodes(),
    clips: {},
    pictures: { s1: [{ file: 'images/s1.jpg' }], s4: [{ file: 'images/s4.jpg', video: 'clips/s4.mp4' }], s5: [{ file: 'images/s5.jpg' }] },
    sounds: { s4: [{ file: 'audio/door.m4a' }] },
    voices: { s4: { zh: ['audio/s4-1.m4a', null] } },
    music: { hall: { file: 'audio/hall.m4a', seconds: 20 }, rain: { file: 'audio/rain.m4a', seconds: 20 } },
    files: [],
  };
  m.nodes.c2.options.push({ id: 'b', label: '让程砚自己去说', to: 's4', if: { all: [{ picked: 'c1.a' }, { visited: 's2' }] } });
  Object.assign(m.nodes, {
    s4: scene('轮到他说', '程砚：我去。\n（他走到门口。）', 's5', { music: 'rain' }),
    s5: scene('话筒', '程砚：是我开的。', 'e2', { music: 'hall' }),
    e2: { kind: 'ending', title: '他说了', summary: '那天没有开席。' },
  });
  change(m);
  m.files = [
    'images/s1.jpg',
    'images/s4.jpg',
    'clips/s4.mp4',
    'images/s5.jpg',
    'audio/door.m4a',
    'audio/s4-1.m4a',
    'audio/hall.m4a',
    'audio/rain.m4a',
  ].map((path) => ({ path, bytes: 1, sha256: HASH }));
  assert.deepEqual(checkShape(m, { published: true }), []);
  return m;
}

test('what is new is said before anything happens: at which choice, the words, how many scenes, the ending, by whom', () => {
  assert.deepEqual(newIn(mine(), version(), BASE), {
    by: ['阿明'],
    ways: [{ choice: '两百个人在外面。', label: '让程砚自己去说', scenes: 2, endings: ['他说了'], there: false }],
    wrong: null,
  });
});
test('taken in: the option, its scenes and its ending with the name of who wrote it, their pictures, voices and sounds; not a word, picture or piece of music of mine is another', () => {
  const had = mine();
  const before = JSON.stringify(had.story);
  const { story, files, first, wrong } = takenIn(had, version(), BASE);
  assert.equal(wrong, null);
  assert.equal(JSON.stringify(had.story), before);
  assert.deepEqual(first, { choice: 'c2', option: 'b', scene: 's4' });
  for (const [id, node] of Object.entries(had.story.nodes))
    assert.deepEqual(id === 'c2' ? { ...story.nodes.c2, options: story.nodes.c2.options.slice(0, 1) } : story.nodes[id], node);
  assert.deepEqual(story.studio.clips.s1, had.story.studio.clips.s1);
  assert.deepEqual(
    [story.nodes.e2.author, story.nodes.e1.author, story.credits.author, story.parents],
    ['阿明', undefined, '小林', undefined],
    'his ending has his name, the story is still hers',
  );
  assert.equal(
    takenIn(
      mine((raw) => {
        raw.credits.ai = 'none';
      }),
      version(),
      BASE,
    ).story.credits.ai,
    'assisted',
    'now an AI has had a part in it',
  );
  assert.deepEqual(
    files.sort(),
    ['audio/door.m4a', 'audio/rain.m4a', 'audio/s4-1.m4a', 'clips/s4.mp4', 'images/s4.jpg', 'images/s5.jpg'],
    'only what is new',
  );
  assert.deepEqual(
    story.studio.music,
    { hall: { item: 'assets/audio/hall.mp3' }, rain: { item: 'assets/story/audio/rain.m4a' } },
    'her own music where it has the same name',
  );
  const older = mine((raw) => {
    raw.studio.music = { hall: { item: 'assets/story/audio/hall-of-an-older-file.m4a' } };
  });
  assert.deepEqual(
    [takenIn(older, version(), BASE).wrong, takenIn(older, version(), BASE).files.some((path) => /hall/.test(path))],
    [null, false],
    'also where it lies among the files of a package, of which his knows nothing',
  );
  assert.deepEqual(story.studio.clips.s4.voices, { zh: { '程砚：我去。': 'assets/story/audio/s4-1.m4a' } });
  const again = newIn({ ...had, story }, version(), BASE);
  assert.deepEqual(
    [again.ways[0].there, takenIn({ ...had, story }, version(), BASE).first],
    [true, null],
    'a second time there is nothing new',
  );
});
test('my story has gone on meanwhile: letters and numbers that are taken get others, and conditions go along', () => {
  const had = mine((raw) => {
    raw.nodes.c2.options.push({ id: 'b', label: '求她', to: 's4' });
    raw.nodes.s4 = scene('求她', '林照：求你。', 'e2');
    raw.nodes.e2 = { kind: 'ending', title: '三个人知道' };
  });
  const { story, first } = takenIn(had, version(), BASE);
  assert.deepEqual(first, { choice: 'c2', option: 'c', scene: 's5' });
  assert.deepEqual(
    story.nodes.c2.options.map((one) => [one.id, one.label, one.to]),
    [
      ['a', '出去说', 'e1'],
      ['b', '求她', 's4'],
      ['c', '让程砚自己去说', 's5'],
    ],
  );
  assert.deepEqual(
    [story.nodes.s4.title, story.nodes.s5.title, story.nodes.s5.next, story.nodes[story.nodes.s5.next].next],
    ['求她', '轮到他说', 's6', 'e3'],
  );
  assert.deepEqual(story.nodes.c2.options[2].if, { all: [{ picked: 'c1.a' }, { visited: 's2' }] });
  assert.deepEqual([story.nodes.e2.title, story.nodes.e3.title], ['三个人知道', '他说了']);
  assert.ok(story.studio.clips.s5.pictures[0].video.endsWith('s4.mp4'));
});
test('a version of a version brings both endings, each with the name of its own maker; one that says no option is compared', () => {
  const third = version((m) => {
    m.credits.author = 'Bo';
    m.storyId = 'thirdone22';
    m.parents.push({ storyId: 'secondone1', title: '门外面', author: '阿明', options: ['c1.c'] });
    m.nodes.c1.options.push({ id: 'c', label: '关机', to: 's6' });
    Object.assign(m.nodes, { s6: scene('黑屏', '（屏幕黑了。）', 'e3'), e3: { kind: 'ending', title: '没人听见' } });
  });
  const { story } = takenIn(mine(), third, BASE);
  assert.deepEqual([story.nodes.e2.author, story.nodes.e3.author], ['阿明', 'Bo']);
  assert.deepEqual(newIn(mine(), third, BASE).by, ['阿明', 'Bo']);
  const two = version((m) => {
    m.parents[0].options.push('c1.c');
    m.nodes.c1.options.push({ id: 'c', label: '关机', to: 's6' });
    Object.assign(m.nodes, { s6: scene('黑屏', '（屏幕黑了。）', 'e3'), e3: { kind: 'ending', title: '没人听见' } });
  });
  assert.deepEqual(
    newIn(mine(), two, BASE).ways.map((one) => one.endings),
    [['他说了'], ['没人听见']],
    'two endings by the same person',
  );
  const unsaid = version((m) => {
    delete m.parents[0].options;
  });
  assert.equal(takenIn(mine(), unsaid, BASE).story.nodes.e2.author, '阿明');
  const { ways } = newIn(
    mine(),
    version((m) => {
      delete m.parents[0].options;
      m.nodes.c2.options.pop();
      for (const id of ['s4', 's5', 'e2']) delete m.nodes[id];
      m.pictures = { s1: m.pictures.s1 };
      m.sounds = {};
      m.voices = {};
      m.nodes.s1.text = '程母：你听。';
    }),
    BASE,
  );
  assert.deepEqual(ways, [], 'only other words: nothing one could take in');
});
test('what does not fit is refused with its reason, and nothing is changed: the choice is gone, it is full, it leads back to a scene that is gone, somebody would get stuck', () => {
  const code = (had, made) => {
    const said = takenIn(had, made, BASE);
    assert.equal(said.story, null);
    return said.wrong;
  };
  assert.deepEqual(
    code(
      mine((raw) => {
        raw.nodes.s2.next = 'e1';
        raw.nodes.s3.next = 'e1';
        delete raw.nodes.c2;
      }),
      version(),
    ),
    { code: 'no_choice', name: '两百个人在外面。' },
  );
  assert.equal(
    code(
      mine((raw) => {
        for (const id of 'bcdef') raw.nodes.c2.options.push({ id, label: id, to: 'e1' });
      }),
      version(),
    ).code,
    'full',
  );
  assert.deepEqual(
    code(
      mine((raw) => {
        raw.nodes.c1.options.pop();
        delete raw.nodes.s3;
      }),
      version((m) => {
        m.nodes.s5.next = 's3';
        delete m.nodes.e2;
      }),
    ),
    { code: 'no_scene', name: '原话' },
  );
  const loop = version((m) => {
    m.nodes.s5.next = 's4';
    delete m.nodes.e2;
  });
  assert.ok(walkStory(loop).findings.length);
  assert.equal(code(mine(), loop).code, 'stuck');
});
