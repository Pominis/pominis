/** Your cut: what was done in Cut beyond times is named, the scene is drawn once, a viewer sees it until the scene changes, other spoken languages keep the pictures. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps, cutCaptions, cutOf, cutState, openStory, undoOps } from '../core.mjs';
import { beyond, musicTouched, sceneToCut, toDraw } from '../cut.mjs';
import { Drawings, looked } from '../drawn.mjs';
import { fromPackage } from '../package.mjs';
import { pack } from '../pack/pack.mjs';
import { PlayerController, VoicePlayer, readPackage } from './parts.mjs';

let root;
let story;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const raw = () => ({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: { zh: '灯', en: 'Light' }, aspect: '9:16' },
  languages: { default: 'zh', text: ['zh', 'en'] },
  start: 's1',
  nodes: {
    s1: {
      kind: 'scene',
      title: { zh: '码头', en: 'Pier' },
      text: { zh: '风很大。\n（她回头。）\n阿海：上来。', en: 'Wind.\n(She turns.)\nHAI: Come up.' },
      music: 'sea',
      next: 'e1',
    },
    e1: { kind: 'ending', title: { zh: '完', en: 'End' } },
  },
  studio: {
    clips: {
      s1: {
        pictures: [{ item: 'assets/image/a.png' }, { item: 'assets/image/b.png', from: 3, area: [0.25, 0.1, 0.5] }],
        voices: { zh: { '阿海：上来。': 'assets/audio/zh.wav' }, en: { 'HAI: Come up.': 'assets/audio/en.wav' } },
      },
    },
    layout: {},
    playtest: { routes: {} },
    music: { sea: { item: 'assets/audio/sea.wav' } },
  },
});
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'drawn-'));
  for (const folder of ['assets/image', 'assets/audio', 'timelines/s1/.openfilm']) await mkdir(join(root, folder), { recursive: true });
  for (const name of ['a', 'b'])
    ff('-f', 'lavfi', '-i', 'testsrc2=s=400x600:d=0.1', '-frames:v', '1', join(root, `assets/image/${name}.png`));
  for (const [name, hz] of [
    ['zh', 300],
    ['en', 500],
    ['sea', 100],
  ])
    ff('-f', 'lavfi', '-i', `sine=f=${hz}:d=${name === 'sea' ? 3 : 1}`, join(root, `assets/audio/${name}.wav`));
  const opened = openStory(raw());
  assert.ok(opened.ok, JSON.stringify(opened.findings));
  story = opened.story;
});
after(() => rm(root, { recursive: true, force: true }));
const put = async (film, vtt) => {
  await writeFile(join(root, 'timelines/s1/film.html'), film);
  await writeFile(join(root, 'timelines/s1/lines.vtt'), vtt);
};
/** Their export: a video in the folder it was asked for, by the name it was asked for. */
const theirs =
  (seen) =>
  async (path, method = 'GET', body) => {
    if (path.endsWith('/timelines'))
      return {
        timelines: ['s1', 's1-drawn']
          .filter((one) => existsSync(join(root, 'timelines', one)))
          .map((one) => ({ id: `id-${one}`, folder: `timelines/${one}` })),
      };
    if (method === 'DELETE') {
      seen.gone = path;
      await rm(join(root, 'timelines/s1-drawn'), { recursive: true, force: true });
      return {};
    }
    if (method === 'POST') {
      seen.asked = (seen.asked ?? 0) + 1;
      seen.film = await readFile(join(root, 'timelines/s1-drawn/film.html'), 'utf8');
      seen.body = body;
      const file = join(body.folder, `${body.jobs[0].name}.mp4`);
      ff('-f', 'lavfi', '-i', 'testsrc2=s=108x192:d=6', '-f', 'lavfi', '-i', 'sine=f=200:d=6', '-pix_fmt', 'yuv420p', file);
      return { exports: [{ id: 'one', status: 'done', outputs: [file] }] };
    }
    return { exports: [] };
  };

test('what is more than times is named by its kind; moved pictures, their lengths and a dissolve are not', async () => {
  const { film, captions } = await sceneToCut(root, story, 's1');
  const more = (change, words = captions) => beyond(film, captions, change(film), words);
  assert.deepEqual(
    more((f) => f),
    [],
  );
  assert.match(film, /id="pic-2"[^>]*left: -[\d.]+px; top: -?[\d.]+px; width: [\d.]+px/);
  assert.match(film, /animation: nearer 18s both/);
  assert.deepEqual(
    more((f) =>
      f
        .replace(/(id="pic-2"[^>]* at=")([\d.]+)"/, (_a, b, at) => `${b}${Number(at) - 0.6}"`)
        .replace(/(id="pic-1"[^>]*#t=0,)([\d.]+)"/, (_a, b, to) => `${b}${Number(to) - 0.6}"`)
        .replace(/(id="pic-2"[^>]*)>/, `$1 overrides='[{"fade":[0.4,0]}]'>`),
    ),
    [],
  );
  const cases = {
    volume: [/volume="0.25"/, 'volume="0.6"'],
    speed: [/(id="line-3"[^>]*)>/, '$1 speed="1.2">'],
    look: [/object-fit: cover; animation/, 'object-fit: cover; filter: saturate(.3); animation'],
    crop: [/object-fit: cover; animation/, 'object-fit: cover; clip-path: inset(10%); animation'],
    box: [/left: 0px/, 'left: 40px'],
    motion: [/nearer 18s/, 'spin 2s'],
    fade: [/(id="pic-2"[^>]*)>/, `$1 overrides='[{"fade":[0.4,1]}]'>`],
    text: [
      /<section title="Picture">/,
      '<section>\n<iframe id="title" src="titles/a.html#t=0,2"></iframe>\n</section>\n<section title="Picture">',
    ],
    audio: [/<\/body>/, '<section><audio id="bang" src="../../assets/bang.mp3"></audio></section></body>'],
    music: [/ *<audio id="music[^>]*><\/audio>\n/g, ''],
    voice: [/ *<audio id="line-3[^>]*><\/audio>\n/, ''],
    off: [/(id="pic-1"[^>]*)>/, '$1 disabled>'],
    swap: [/image\/a\.png/, 'image/b.png'],
    place: [/(id="line-3"[^>]* at=")[\d.]+"/, '$19"'],
  };
  for (const [kind, [from, to]] of Object.entries(cases))
    assert.ok(
      more((f) => {
        const next = f.replace(from, to);
        assert.notEqual(next, f, kind);
        return next;
      }).includes(kind),
      `${kind}: ${more((f) => f.replace(from, to))}`,
    );
  const lastPicture = [...film.matchAll(/id="(pic-\d+)"/g)].at(-1)[1];
  assert.deepEqual(
    more((f) => f.replace(new RegExp(`(id="${lastPicture}"[^>]*#t=0,)([\\d.]+)"`), (_a, b, to) => `${b}${Number(to) - 0.8}"`)),
    ['length'],
    'the last picture cut shorter is said',
  );
  assert.deepEqual(
    more((f) => f, captions.replace('上来。', '快上来！')),
    ['words'],
  );
});

test('the scene is drawn without captions and without the music that goes on; a viewer sees it until the scene changes', async () => {
  const { film, captions } = await sceneToCut(root, story, 's1');
  const cut = film.replace('object-fit: cover; animation', 'object-fit: cover; --of-lut: url(looks/a.ctf); animation');
  await mkdir(join(root, 'timelines/s1/looks'), { recursive: true });
  await writeFile(join(root, 'timelines/s1/looks/a.ctf'), 'colder');
  await put(cut, captions.replace('上来。', '快上来！'));
  assert.equal(musicTouched(film, cut), false);
  assert.doesNotMatch(toDraw(cut, false), /<track|id="music/);
  assert.match(toDraw(cut, true), /id="music/);
  let now = story;
  const seen = {};
  const note = { made: film, lines: captions };
  const all = new Drawings({
    storyOf: async () => now,
    noteOf: async () => note,
    taken: async () => {},
    put: async (_root, ops) => {
      const next = applyOps(now, ops);
      assert.ok(next.ok, JSON.stringify(next.error));
      now = next.story;
      return {};
    },
    ours: theirs(seen),
  });
  assert.deepEqual(await looked(root, now, 's1', note), {
    more: ['look', 'words'],
    state: null,
    drawn: false,
    others: ['en'],
    cannot: [],
    burn: false,
  });
  assert.equal(all.draw('p', root, 's1').job.state, 'making');
  await all.jobs.get(`${root} s1`).done;
  assert.equal(all.told(root, 's1').state, 'made', all.told(root, 's1').said);
  assert.equal(seen.body.jobs[0].captions, false);
  assert.doesNotMatch(seen.film, /<track|id="music/);
  assert.match(seen.film, /url\([^)]*\/s1\/looks\/a\.ctf\)/, 'what lies beside the time line is found from its copy');
  assert.match(seen.gone, /timelines\?folder=timelines%2Fs1-drawn/);
  assert.equal(existsSync(join(root, 'timelines/s1-drawn')), false);
  const made = cutOf(now, 's1');
  assert.equal(made.language, 'zh');
  assert.equal(made.music, undefined);
  assert.equal(made.times.length, 3);
  assert.ok((await looked(root, now, 's1', note)).drawn);
  await writeFile(join(root, 'timelines/s1/looks/a.ctf'), 'warmer');
  assert.equal((await looked(root, now, 's1', note)).drawn, false, 'another colour is another cut');
  await writeFile(join(root, 'timelines/s1/looks/a.ctf'), 'colder');
  const said = cutCaptions(now, 's1');
  assert.deepEqual(
    said.zh.map((one) => one.text),
    ['风很大。', '快上来！'],
  );
  assert.deepEqual(
    said.en.map((one) => one.text),
    ['Wind.', 'Come up.'],
  );
  assert.equal(said.en[1].start, made.times[2][0]);
  // the same again is not drawn a second time; another language's words change nothing, this one's do
  all.draw('p', root, 's1');
  await all.jobs.get(`${root} s1`).done;
  assert.equal(seen.asked, 1);
  const say = (zh, en) => applyOps(now, [{ op: 'setField', node: 's1', field: 'text', value: { zh, en } }]).story;
  assert.equal(cutState(say(now.nodes.s1.text.zh, 'Wind.\n(She turns.)\nHAI: Up!'), 's1'), 'now');
  const later = say('风很大。\n（她回头。）\n阿海：别上来。', now.nodes.s1.text.en);
  assert.equal(cutState(later, 's1'), 'old');
  assert.equal(cutOf(later, 's1'), null);
  assert.equal(applyOps(now, undoOps(story, now)).story.studio.clips.s1.cut, undefined);

  // in the package: the video for who hears Chinese, the pictures for who hears English
  const { manifest, left } = await pack({ root, story: now, keep: join(root, 'keep') });
  assert.deepEqual(left, []);
  assert.deepEqual([manifest.clips.s1.spoken, manifest.clips.s1.music, manifest.clips.s1.x], ['zh', undefined, undefined]);
  assert.equal(Object.keys(manifest.clips.s1.captions).length, 2);
  assert.equal(manifest.pictures.s1.length, 2);
  assert.deepEqual(Object.keys(manifest.voices.s1), ['en']);
  const played = (language) => {
    const pkg = readPackage(JSON.parse(JSON.stringify(manifest)), 'abcdefghij', new URL('http://x/p/abcdefghij/manifest.json'), {
      language,
      bytes: 1000,
    });
    const one = new PlayerController(
      { story: pkg.story, clips: pkg.clips, pictures: pkg.pictures, voices: pkg.voices, language },
      {
        autoPlay: false,
        voice: new VoicePlayer(() => ({ addEventListener() {}, play() {}, pause() {}, removeAttribute() {} })),
        createVideo: () => new Proxy({}, { get: (_t, key) => (key === 'style' ? {} : () => {}), set: () => true }),
      },
    );
    return one.clips && Object.keys(one.clips);
  };
  assert.deepEqual(played('zh-CN'), ['s1']);
  assert.deepEqual(played('en-US'), []);
  const home = fromPackage(manifest, 'assets/story/');
  assert.equal(cutState(home, 's1'), 'now');
  assert.equal(home.studio.clips.s1.source, undefined);
  // changed since: the pictures leave the Studio, and nothing is missing
  const old = await pack({ root, story: later, keep: join(root, 'keep') });
  assert.equal(old.manifest.clips.s1, undefined);
  assert.equal(old.manifest.pictures.s1.length, 2);
});
void cp;

test('scenes that are asked for together are drawn one after the other; one that waits can be stopped, and one that fails holds up nobody', async () => {
  const all = new Drawings({ storyOf: async () => story, noteOf: async () => null, taken: async () => {}, put: async () => ({}) });
  const seen = [];
  let open;
  all.make = async (_project, _root, id) => {
    seen.push(`${id} begins`);
    if (id === 's1') await new Promise((done) => (open = done));
    if (id === 's3') throw new Error('no room');
    seen.push(`${id} ends`);
  };
  for (const id of ['s1', 's2', 's3', 's4']) all.draw('p', root, id);
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual(seen, ['s1 begins']);
  all.stop(root, 's2');
  assert.equal(all.told(root, 's2').state, 'stopped', 'at once');
  open();
  await all.last;
  assert.deepEqual(seen, ['s1 begins', 's1 ends', 's3 begins', 's4 begins', 's4 ends']);
  assert.deepEqual(Object.entries(all.all(root)).map(([id, { state }]) => `${id} ${state}`), ['s1 made', 's2 stopped', 's3 failed', 's4 made']); // prettier-ignore
});

test('the captions look to a viewer as they look there: colour, size, place, one of them alone; divided and taken away; what cannot be shown is said, or drawn in', async () => {
  const { film, captions } = await sceneToCut(root, story, 's1');
  const { dressed } = await import('../dress.mjs');
  const { safeLook } = await import('../core.mjs');
  assert.deepEqual(dressed(captions, captions, false), {
    captions: dressed(captions, captions, false).captions,
    look: null,
    changed: false,
    cannot: [],
  });
  // as their inspector writes it: the plain look given up for variables
  const yellow = captions.replace(
    /::cue \{[^}]*\}/,
    '::cue { --font: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif; --size: 7.92cqmin; --weight: 700; --color: #ffe100; --box: transparent; --shadow: 0 .06em .47em rgba(0, 0, 0, .75); line-height: 1.6; }\n::cue(#l1) { --color: #ff2d55; }',
  );
  const top = yellow.replaceAll('region:words align:left', 'line:20% align:center');
  const { look, captions: said, cannot } = dressed(top, captions, false);
  assert.deepEqual(look, { scale: 1.5, weight: 700, align: 'center', place: { left: 0, width: 1, top: 0.2 } });
  assert.deepEqual(
    said.map((one) => one.look),
    [{ color: '#ff2d55' }, { color: '#ffe100' }],
  );
  assert.deepEqual(cannot, []);
  assert.deepEqual(beyond(film, captions, film, top), ['dress']);
  const moves = dressed(
    yellow
      .replace('--weight: 700;', '--weight: 700; --in: of-in-fade; --font: "Smiley Sans", sans-serif;')
      .replace('--font: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif; ', ''),
    captions,
    false,
  );
  assert.deepEqual(moves.cannot.toSorted(), ['font', 'motion']);
  assert.deepEqual(
    safeLook({
      color: 'red; background: url(http://x)',
      fill: 'url(http://x/a.png)',
      shadow: '0 0 1px url(x)',
      font: 'a}b',
      scale: 99,
      box: '#fff',
      place: { left: 0, width: 4 },
    }),
    { box: '#fff' },
    'nothing reaches out of a page',
  );
  await put(film.replace('object-fit: cover; animation', 'object-fit: cover; filter: sepia(.4); animation'), top);
  let now = story;
  const seen = {};
  const note = { made: film, lines: captions };
  const all = new Drawings({
    storyOf: async () => now,
    noteOf: async () => note,
    taken: async () => {},
    put: async (_root, ops) => {
      const next = applyOps(now, ops);
      assert.ok(next.ok, JSON.stringify(next.error));
      now = next.story;
      return {};
    },
    ours: theirs(seen),
  });
  const press = async (options) => {
    all.draw('p', root, 's1', options);
    await all.jobs.get(`${root} s1`).done;
    assert.equal(all.told(root, 's1').state, 'made', all.told(root, 's1').said);
    return looked(root, now, 's1', note);
  };
  assert.ok((await press()).drawn);
  assert.equal(seen.asked, 1);
  assert.deepEqual(cutCaptions(now, 's1').en[0].look, look, 'who reads another language has the size and the place, too');
  // another colour, a caption divided, one taken away: the film is the same one, so one press and it is there
  const later = top
    .replace('#ffe100', '#00e5ff')
    .replace(
      /l3\n(\S+) --> (\S+)( [^\n]*)\n上来。/,
      (_all, from, to, how) => `l3\n${from} --> 00:00:05.000${how}\n上\n\nc9\n00:00:05.000 --> ${to}${how}\n来`,
    )
    .replace(/l1\n[^\n]+\n[^\n]+\n\n/, '');
  await writeFile(join(root, 'timelines/s1/lines.vtt'), later);
  assert.equal((await looked(root, now, 's1', note)).drawn, false);
  assert.ok((await press()).drawn);
  assert.equal(seen.asked, 1, 'not drawn again');
  assert.deepEqual(
    cutCaptions(now, 's1').zh.map((one) => [one.text, one.look.color]),
    [
      ['上', '#00e5ff'],
      ['来', '#00e5ff'],
    ],
  );
  const { manifest } = await pack({ root, story: now, keep: join(root, 'keep') });
  assert.equal(manifest.clips.s1.captionLook.all.color, '#00e5ff');
  assert.equal(manifest.clips.s1.captionLook.all.scale, 1.5);
  const { dressCues, readPackage: open } = await import('./parts.mjs');
  const pkg = open(JSON.parse(JSON.stringify(manifest)), 'abcdefghij', new URL('http://x/p/abcdefghij/manifest.json'), {
    language: 'zh-CN',
    bytes: 1000,
  });
  assert.equal(dressCues({ s1: [{ start: 0, end: 1, text: '上' }] }, pkg.looks, 'zh').s1[0].look.color, '#00e5ff');
  // drawn into the picture, exactly as there, nothing stands over it
  const inside = await press({ burnt: true });
  assert.ok(inside.drawn && inside.burnt);
  assert.equal(seen.asked, 2);
  assert.equal(seen.body.jobs[0].captions, true);
  assert.match(seen.film, /<track/);
  assert.deepEqual(cutCaptions(now, 's1'), {});
});

test('one way as a film: its scenes one after the other with their captions, the choice with what was picked, music that goes on, the ending', async () => {
  const { wayOf } = await import('../way.mjs');
  const two = structuredClone(story);
  Object.assign(two.nodes, {
    s1: { ...two.nodes.s1, next: 'c1' },
    c1: {
      kind: 'choice',
      prompt: { zh: '上去吗？' },
      options: [
        { id: 'a', label: { zh: '上去' }, to: 's2' },
        { id: 'b', label: { zh: '回家' }, to: 'e1' },
      ],
    },
    s2: { kind: 'scene', text: { zh: '塔上。' }, music: 'sea', next: 'e1' },
  });
  two.studio.clips.s2 = { pictures: [{ item: 'assets/image/b.png' }] };
  const way = await wayOf(root, two, 'a', async (id) => {
    const { film, captions } = await sceneToCut(root, two, id);
    return {
      film: id === 's2' ? film.replace('object-fit: cover', 'object-fit: cover; --of-lut: url(looks/x.ctf)') : film,
      vtt: captions,
      music: 'assets/audio/sea.wav',
    };
  });
  const film = way.files['film.html'];
  const { readFilmFile } = await import('../../film/lib/film-doc.mjs');
  assert.deepEqual(readFilmFile(film).problems, []);
  assert.equal(way.ending, 'e1');
  assert.match(film, /id="s2-pic-1"[^>]*url\([^)]*\/s2\/looks\/x\.ctf\)/);
  assert.match(film, /<iframe id="c1" src="c1\.html#t=0,2\.6"/);
  assert.match(way.files['c1.html'], /n === 0/);
  assert.match(way.files['c1.html'], /上去吗？/);
  assert.match(way.files['e1.html'], /结局/);
  const at = (id) => Number(new RegExp(`id="${id}"[^>]* at="([\\d.]+)"`).exec(film)[1]);
  const long = Number(/id="s1-pic-2"[^>]*#t=0,([\d.]+)/.exec(film)[1]);
  assert.ok(Math.abs(at('s1-pic-2') + long - at('s2-pic-1')) < 0.01, 'the last picture stands under the choice');
  const music = [...film.matchAll(/id="music-\d+"[^>]*#t=0,([\d.]+)" at="([\d.]+)"/g)].map((one) => [Number(one[2]), Number(one[1])]);
  assert.equal(music[0][0], 0);
  for (let n = 1; n < music.length; n += 1)
    assert.ok(Math.abs(music[n - 1][0] + music[n - 1][1] - music[n][0]) < 0.01, 'one after the other, without a gap');
  assert.ok(Math.abs(music.at(-1)[0] + music.at(-1)[1] - way.seconds) < 0.06);
  assert.deepEqual(
    [...way.files['lines.vtt'].matchAll(/align:left\n([^\n]+)/g)].map((one) => one[1].replace(/<[^>]*>/g, '')),
    ['风很大。', '上来。', '塔上。'],
  );
  assert.equal(await wayOf(root, two, 'x', async () => ({})), null);
});

test('one way as a film, where the last picture before a choice and before the ending moves: something is seen and the place is heard all the time; a film goes on to its end and then stands', async () => {
  const { wayOf } = await import('../way.mjs');
  const { endName } = await import('../ends.mjs');
  await mkdir(join(root, 'assets/video'), { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=270x480:r=24:d=4', '-pix_fmt', 'yuv420p', join(root, 'assets/video/four.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc2=s=270x480:r=24:d=1', '-pix_fmt', 'yuv420p', join(root, 'assets/video/one.mp4'));
  ff('-f', 'lavfi', '-i', 'anoisesrc=d=5:a=0.1', join(root, 'assets/audio/wind.wav'));
  const two = structuredClone(story);
  Object.assign(two.nodes, {
    s1: { ...two.nodes.s1, next: 'c1' },
    c1: {
      kind: 'choice',
      prompt: { zh: '上去吗？' },
      options: [
        { id: 'a', label: { zh: '上去' }, to: 'c2' },
        { id: 'b', label: { zh: '回家' }, to: 'e1' },
      ],
    },
    c2: {
      kind: 'choice',
      prompt: { zh: '真的？' },
      options: [
        { id: 'a', label: { zh: '是' }, to: 's2' },
        { id: 'b', label: { zh: '不' }, to: 'e1' },
      ],
    },
    s2: { kind: 'scene', text: { zh: '塔上。' }, next: 'e1' },
    e1: { ...two.nodes.e1, summary: { zh: '灯一直亮着。' } },
  });
  two.studio.clips.s1.pictures[1].video = 'assets/video/four.mp4';
  two.studio.clips.s1.sounds = [{ item: 'assets/audio/wind.wav', loop: true }];
  two.studio.clips.s2 = { pictures: [{ item: 'assets/image/a.png', video: 'assets/video/one.mp4' }] };
  const way = await wayOf(root, two, 'a-a', async (id) => {
    const { film, captions } = await sceneToCut(root, two, id);
    return { film, vtt: captions, music: null };
  });
  const film = way.files['film.html'];
  const { readFilmFile } = await import('../../film/lib/film-doc.mjs');
  assert.deepEqual(readFilmFile(film).problems, []);
  const spans = (pattern) =>
    [...film.matchAll(/<(?:img|video|audio)\b[^>]*>/g)]
      .flatMap(([tag]) => {
        const id = /\sid="([^"]*)"/.exec(tag)[1];
        if (!pattern.test(id)) return [];
        const [, from, to] = /#t=([\d.]+),([\d.]+)/.exec(tag).map(Number);
        const at = Number(/\sat="([\d.]+)"/.exec(tag)?.[1] ?? 0);
        return [{ id, from, to, at, until: at + (to - from) / Number(/\sspeed="([\d.]+)"/.exec(tag)?.[1] ?? 1) }];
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
  const seen = spans(/-pic-/);
  whole(seen, way.seconds);
  assert.deepEqual(
    seen.map((one) => one.id),
    ['s1-pic-1', 's1-pic-2', 's1-pic-2-on', 's1-pic-2-end', 's2-pic-1', 's2-pic-1-end'],
  );
  const [, , on, end] = seen;
  assert.ok(Math.abs(on.to - 3.96) < 0.02 && Math.abs(on.from - 1.5) < 0.01, 'it goes on where the scene has left it, as fast as it was');
  assert.ok(end.until - end.at > 2, 'two questions, one after the other: then it stands');
  assert.ok(existsSync(join(root, endName('assets/video/four.mp4'))));
  const s2 = seen[4].at;
  whole(spans(/^s1-bed/), s2);
  assert.match(way.files['e1.html'], /灯一直亮着。/);
  assert.ok(way.seconds - seen[4].until > 3);
});
