/**
 * Cut as the page opens it, through the plugin's own routes: somebody cuts, the scene changes in the story, Cut is opened again. `CUT_TABLE=1`
 * prints what became of each kind of work, also of an older Studio.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join as path } from 'node:path';
import test, { after, before } from 'node:test';
import { cuePlain, readVtt } from '../../../film/lib/captions.mjs';
import { readFilmFile } from '../../../film/lib/film-core.mjs';
import { openStory } from '../../core.mjs';
import { parse } from '../../plan.mjs';
import plugin from '../../server.mjs';
import { CHANGES, LINES, WORK, files, story } from './cutwork.mjs';

let root;
const routes = plugin({ project: async () => ({ path: root }), readJson: async (req) => req.body ?? {}, translator: async () => null });
const ask = (name, body, params = {}) => routes[name]({ req: { body }, params: { project: 'p', scene: 's1', ...params } });
const FILE = 'story/story.json';
const at = (name) => path(root, 'timelines/s1', name);
const now = async () => parse(await readFile(path(root, FILE), 'utf8'));
const put = async (one) => {
  const opened = openStory(one);
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  await writeFile(path(root, FILE), JSON.stringify(opened.story));
};
const whole = {
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '天台', aspect: '9:16' },
  ...story,
  nodes: { s1: { ...story.nodes.s1, next: 'e1' }, e1: { kind: 'ending', title: '完' } },
  studio: { ...story.studio, layout: {}, playtest: { routes: {} } },
};
const fresh = async () => {
  await rm(path(root, 'timelines'), { recursive: true, force: true });
  await rm(path(root, '.openfilm'), { recursive: true, force: true });
  await mkdir(path(root, 'story'), { recursive: true });
  await put({ ...whole, episode: { title: '天台', aspect: '9:16' } });
};
const open = () => ask('POST /projects/:project/scenes/:scene/cut', { title: '天台' });
const cutNow = async () => ({ film: await readFile(at('film.html'), 'utf8'), vtt: await readFile(at('lines.vtt'), 'utf8') });
before(async () => {
  root = await files();
});
after(() => rm(root, { recursive: true, force: true }));

test('whatever somebody has done in 剪辑 is there when it is opened again after the scene has changed elsewhere, and so is the change', async () => {
  const rows = [];
  const wrong = [];
  for (const [work, { do: done, see }] of Object.entries(WORK)) {
    await fresh();
    await open();
    const cut = done(await cutNow());
    await writeFile(at('film.html'), cut.film);
    await writeFile(at('lines.vtt'), cut.vtt);
    const next = await now();
    CHANGES['words of another line'].do(next);
    await put(next);
    await open();
    const after_ = await cutNow();
    const [film, vtt] = [readFilmFile(after_.film).value, readVtt(after_.vtt)];
    const clips = new Map(film.tracks.flatMap((track) => track.clips.map((one) => [one.id, one])));
    const track = (id) => film.tracks.find((one) => one.clips.some((two) => two.id === id));
    const first = readFilmFile(cut.film).value;
    const was = new Map(first.tracks.flatMap((one) => one.clips.map((two) => [two.id, two])));
    let there = false;
    try {
      there = Boolean(
        see({
          film: after_.film,
          vtt,
          clip: (id) => clips.get(id),
          cue: (n) => vtt.cues.find((one) => one.id === `l${n}`),
          row: (id) => {
            const list = track(id)?.clips ?? [];
            return { after: list[list.findIndex((one) => one.id === id) + 1]?.at };
          },
          today: (id) => (work.startsWith('a picture cut') ? { ...was.get(id), time: [0, was.get(id).time[1] + 0.6] } : was.get(id)),
        }),
      );
    } catch {
      /* it is gone */
    }
    const change = vtt.cues.some((one) => cuePlain(one.text) === '你终于来了。');
    rows.push(`${there ? 'there' : 'GONE '}  ${change ? 'the change, too' : 'THE CHANGE IS NOT'}   ${work}`);
    if (!there || !change) wrong.push(rows.at(-1));
  }
  if (process.env.CUT_TABLE) console.log(rows.join('\n'));
  assert.deepEqual(wrong, []);
});

test('what had no place is named, comes back by a press, and the cut as it was before is one press away', async () => {
  await fresh();
  await open();
  const made = await cutNow();
  const cut = WORK['words of a caption'].do(made);
  await writeFile(at('lines.vtt'), cut.vtt);
  const next = await now();
  CHANGES['a line written anew'].do(next);
  await put(next);
  const state = await ask('GET /projects/:project/scenes/:scene/cut');
  assert.deepEqual(state, { made: true, changed: true });
  const said = await open();
  assert.deepEqual(said.joined.lost, [{ kind: 'words', line: 3, words: '货带来了？', was: '东西带来了吗？', back: true }]);
  assert.match((await cutNow()).vtt, /少废话/);
  const back = await ask('GET /projects/:project/scenes/:scene/cut/back');
  assert.equal(back.changed, false);
  assert.equal(back.aside.length, 1);
  assert.equal(back.before, true);
  assert.deepEqual(back.more, []);
  assert.deepEqual((await open()).joined, undefined, 'said once');
  await ask('POST /projects/:project/scenes/:scene/cut/aside', { n: 0, back: true });
  assert.match((await cutNow()).vtt, /货带来了？/);
  assert.deepEqual((await ask('GET /projects/:project/scenes/:scene/cut/back')).aside, []);
  await ask('POST /projects/:project/scenes/:scene/cut/before');
  assert.deepEqual(await cutNow(), cut, 'as they left it');
  assert.equal((await ask('GET /projects/:project/scenes/:scene/cut/back')).changed, false);
  CHANGES['words of another line'].do(next);
  await put(next);
  assert.equal((await open()).joined.lost.length, 1);
  assert.match((await cutNow()).vtt, /你终于来了。/); // and what changes later meets it again
});

test('times that went home are not counted twice, and pictures that changed places or are gone are called by their new ones', async () => {
  const taken = async () => {
    const { ops, order } = await ask('GET /projects/:project/scenes/:scene/cut/back');
    assert.ok(ops.length);
    await ask('POST /projects/:project/story/put', { operations: ops });
    await ask('POST /projects/:project/scenes/:scene/cut/taken', { order });
  };
  await fresh();
  await open();
  const one = await cutNow();
  const move = (film, id, by) =>
    film.replace(new RegExp(`(id="${id}"[^>]* at=")([\\d.]+)"`), (_all, head, from) => `${head}${Number(from) + by}"`);
  const where = async (id) => Number(new RegExp(`id="${id}"[^>]* at="([\\d.]+)"`).exec((await cutNow()).film)[1]);
  await writeFile(at('film.html'), move(one.film, 'pic-3', -0.5).replace(/ *<img id="pic-2"[^>]*>\n/, ''));
  await taken();
  assert.equal((await now()).studio.clips.s1.pictures.length, 4);
  const stood = await where('pic-2');
  assert.match((await cutNow()).film, /id="pic-2"[^>]*s1-p3-/, 'the third picture is the second now');
  const again = await ask('GET /projects/:project/scenes/:scene/cut/back');
  assert.deepEqual([again.same, again.ops], [true, []]);
  assert.deepEqual(
    (await now()).studio.clips.s1.pictures.map((two) => two.item.slice(16, 18)),
    ['p1', 'p3', 'p4', 'p5'].map((name) => name),
  );
  const next = await now();
  next.nodes.s1.text = next.nodes.s1.text.replace(LINES[5], '老陈：你先说。');
  await put(next);
  await open();
  assert.ok(Math.abs((await where('pic-2')) - stood) < 0.02, 'moved once');
});

test('a time line nobody has touched follows the story without a word, and one that nobody has noted is kept beside', async () => {
  await fresh();
  await open();
  const next = await now();
  CHANGES['a line put in before'].do(next);
  await put(next);
  assert.deepEqual(await open(), { made: true });
  assert.match((await cutNow()).vtt, /谁在那儿/);
  assert.equal(existsSync(path(root, '.openfilm/cut-before/s1.json')), false);
});

test('a scene that is made two: what was done to the lines of its second half is in the new scene, whichever is opened first', async () => {
  for (const first of ['s1', 's2']) {
    await fresh();
    await open();
    const cut = await cutNow();
    const done = WORK['words of a caption'].do(cut);
    const quiet = done.film
      .replace(/(id="line-3"[^>]*)>/, '$1 volume="0.5">')
      .replace(/(id="pic-3"[^>]*style=")/, '$1filter: sepia(.6); ')
      .replace(/(id="pic-1"[^>]*style=")/, '$1filter: sepia(.2); ');
    const four = Number(/id="line-4"[^>]* at="([\d.]+)"/.exec(cut.film)[1]);
    const title = quiet.replace(
      '<section title="Picture">',
      `<section>\n  <iframe id="title" src="titles/a.html#t=0,1" at="${four + 0.2}"></iframe>\n</section>\n<section title="Picture">`,
    );
    await writeFile(at('film.html'), title);
    await writeFile(
      at('lines.vtt'),
      `${done.vtt}\nc7\n${'00:00:' + (four + 0.1).toFixed(3).padStart(6, '0')} --> 00:00:${(four + 0.6)
        .toFixed(3)
        .padStart(6, '0')} line:10%\n咚\n`,
    );
    const next = await now();
    const [a, b] = [LINES.slice(0, 2), LINES.slice(2)];
    const { pictures, voices, sounds } = next.studio.clips.s1;
    next.nodes.s1.text = a.join('\n');
    next.nodes.s1.next = 's2';
    next.nodes.s2 = { kind: 'scene', title: '后半', text: b.join('\n'), next: 'e1' };
    const half = (list, from, to) =>
      list
        .filter((one) => (one.from ?? 1) >= from && (one.from ?? 1) <= to)
        .map(({ from: n = 1, ...one }) => ({ ...one, ...(n - from ? { from: n - from + 1 } : {}) }));
    next.studio.clips = {
      s1: {
        pictures: half(pictures, 1, 2),
        voices: { zh: Object.fromEntries(Object.entries(voices.zh).filter(([line]) => a.includes(line))) },
        sounds: half(sounds, 1, 2),
      },
      s2: {
        pictures: half(pictures, 3, 6),
        voices: { zh: Object.fromEntries(Object.entries(voices.zh).filter(([line]) => b.includes(line))) },
        sounds: half(sounds, 3, 6),
      },
    };
    await put(next);
    const enter = (scene) => ask('POST /projects/:project/scenes/:scene/cut', { title: '' }, { scene });
    if (first === 's1') assert.equal((await enter('s1')).joined.lost.length, 5);
    const said = await enter('s2');
    assert.deepEqual(said.joined, { lost: [], from: 's1' });
    const there = await readFile(path(root, 'timelines/s2/film.html'), 'utf8');
    assert.match(there, /id="pic-1"[^>]*s1-p3[^>]*sepia\(\.6\)/);
    assert.match(there, /id="line-1"[^>]*volume="0\.5"/);
    const two = Number(/id="line-2"[^>]* at="([\d.]+)"/.exec(there)[1]);
    assert.ok(
      Math.abs(Number(/id="title"[^>]* at="([\d.]+)"/.exec(there)[1]) - two - 0.2) < 0.02,
      'a title of their own stands at the same words',
    );
    assert.match(await readFile(path(root, 'timelines/s2/lines.vtt'), 'utf8'), /\n咚\n/);
    assert.match(await readFile(path(root, 'timelines/s2/lines.vtt'), 'utf8'), /货带来了？/);
    await enter('s1');
    assert.match((await cutNow()).film, /id="pic-1"[^>]*sepia\(\.2\)/);
    assert.deepEqual((await ask('GET /projects/:project/scenes/:scene/cut/back')).aside, []);
  }
});

test('a scene in words alone has the time its words need, on a ground, who speaks before what is said; its captions are cut like any other, and once it has pictures the ground is gone', async () => {
  await fresh();
  const bare = await now();
  const pictures = bare.studio.clips.s1;
  bare.studio.clips = {};
  bare.nodes.s1.text = '（门开了一条缝。）\n小满：谁在那儿？\n没有人回答。';
  await put(bare);
  // one from before, without a length: made anew, for nobody has cut there
  await open();
  const cut = await cutNow();
  const [track] = readFilmFile(cut.film).value.tracks.filter((one) => one.clips.length);
  const [ground] = track.clips;
  const cues = readVtt(cut.vtt).cues;
  assert.equal(readFilmFile(cut.film).problems.length, 0);
  assert.equal(ground.id, 'ground');
  const long = /#t=0,([\d.]+)/.exec(cut.film)[1];
  assert.ok(Math.abs(Number(long) - cues.at(-1).end) < 0.01 && Number(long) > 6, long);
  assert.deepEqual(
    cues.map((one) => cuePlain(one.text)),
    ['门开了一条缝。', '小满：谁在那儿？', '没有人回答。'],
  );
  assert.match(await readFile(at('ground.html'), 'utf8'), /radial-gradient/);
  assert.equal((await ask('GET /projects/:project/scenes/:scene/cut/back')).same, true, 'as it was made it says nothing new to the story');
  const empty = cut.film.replace(/<iframe id="ground"[^>]*><\/iframe>/, '');
  const { createHash } = await import('node:crypto');
  const note = JSON.parse(await readFile(path(root, '.openfilm/cuts.json'), 'utf8'));
  await writeFile(at('film.html'), empty);
  note.s1.film = createHash('sha256').update(empty).digest('hex').slice(0, 16);
  await writeFile(path(root, '.openfilm/cuts.json'), JSON.stringify(note));
  await open();
  assert.match((await cutNow()).film, /id="ground"/, 'an empty one of before gets its length');
  // somebody has cut there, and then it is drawn
  const mine = (await cutNow()).vtt.replace('没有人回答。', '没有人应声。');
  await writeFile(at('lines.vtt'), mine);
  await put({ ...(await now()), studio: { ...bare.studio, clips: { s1: { pictures: [{ item: pictures.pictures[0].item }] } } } });
  await open();
  const then = await cutNow();
  assert.ok(!then.film.includes('id="ground"') && then.film.includes('id="pic-1"'), then.film);
  assert.match(then.vtt, /没有人应声/);
});
test('one way as a film: what plays goes on through scenes that say nothing of music, comes up under the question, and goes out over the words of the ending; under what is said lies the shade of the player', async () => {
  await fresh();
  const one = await now();
  Object.assign(one.nodes, {
    s1: { ...one.nodes.s1, next: 'c1' },
    c1: {
      kind: 'choice',
      prompt: '跟不跟他走？',
      options: [
        { id: 'a', label: '跟', to: 's2' },
        { id: 'b', label: '不跟', to: 'e1' },
      ],
    },
    s2: { kind: 'scene', title: '楼梯', text: '老陈：下面有车。\n阿青：我知道。', next: 'e1' },
    e1: { kind: 'ending', title: '下楼', summary: '车还没有熄火。' },
  });
  one.studio.clips.s2 = { pictures: [{ item: one.studio.clips.s1.pictures[0].item }] };
  await put(one);
  const film = async () => {
    const { folder, seconds } = await ask('POST /projects/:project/story/way', { route: 'a', anew: true });
    const text = await readFile(path(root, folder, 'film.html'), 'utf8');
    assert.deepEqual(readFilmFile(text).problems, []);
    const tags = [...text.matchAll(/<(?:audio|iframe)\b[^>]*>/g)].map(([tag]) => {
      const [, from, to] = (/#t=([\d.]+),([\d.]+)/.exec(tag) ?? []).map(Number);
      const begins = Number(/\sat="([\d.]+)"/.exec(tag)?.[1] ?? 0);
      return { id: /\sid="([^"]*)"/.exec(tag)[1], at: begins, to: begins + to - from, tag };
    });
    return { tags, seconds };
  };
  const { tags, seconds } = await film();
  const music = tags.filter(({ id }) => /^music/.test(id));
  let end = 0;
  for (const { at: from, to } of music) {
    assert.ok(Math.abs(from - end) < 0.02, `silent from ${end} to ${from}`);
    end = to;
  }
  assert.ok(Math.abs(end - seconds) < 0.06, `it ends at ${end} of ${seconds}`);
  const points = music.flatMap(({ at: from, tag }) =>
    JSON.parse(/overrides='([^']+)'/.exec(tag)[1])[0].volume.map(([t, loud]) => [from + t, loud]),
  );
  const loud = (t) => {
    const n = points.findIndex(([at_]) => at_ >= t);
    const [[a, x], [b, y]] = [points[Math.max(0, n - 1)], points[n]];
    return b > a ? x + ((y - x) * (t - a)) / (b - a) : y;
  };
  const card = (id) => tags.find((other) => other.id === id);
  const [ask_, last] = [card('c1'), card('e1')];
  assert.ok(loud(ask_.at - 2) < 0.3 && loud((ask_.at + ask_.to) / 2) > 0.7 && loud(ask_.to + 1.5) < 0.3, JSON.stringify(points));
  assert.ok(loud(last.at + 1.2) > 0.7 && points.at(-1)[1] === 0 && last.to - last.at >= 5);
  const shades = tags.filter(({ id }) => /^shade/.test(id));
  assert.ok(
    shades.length > 1 && shades.every(({ at: from, to }) => to <= ask_.at + 0.01 || (from >= ask_.to - 0.01 && to <= last.at + 0.01)),
    'where somebody speaks, and not under the question',
  );
  // silence is said, and kept
  one.nodes.s2.music = 'silence';
  await put(one);
  const quiet = (await film()).tags.filter(({ id }) => /^music/.test(id));
  assert.ok(quiet.length && quiet.every(({ to }) => to <= ask_.to + 0.05));
});
