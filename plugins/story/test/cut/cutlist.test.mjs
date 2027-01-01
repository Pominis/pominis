/** A list of cuts: read as people write it, looked at line by line, laid on the time line by OpenFilm's own edits, and taken out again as it was. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps as edited, readFilmFile } from '../../../film/lib/film-core.mjs';
import { applyOps, openStory } from '../../core.mjs';
import { seconds } from '../../cut.mjs';
import { cutBefore, layCut, openCut } from '../../cuts.mjs';
import { layOps, listIn, rowsIn, scenesOps, secondsIn, tableOf } from '../../cutlist.mjs';

let root;
const video = (name) => ({ source: { type: 'video', item: `assets/videos/${name}.mp4` } });
const { story } = openStory({
  format: 'pominis.story',
  formatVersion: 3,
  episode: { title: '夜', aspect: '16:9' },
  languages: { default: 'zh' },
  start: 's1',
  nodes: {
    s1: { kind: 'scene', title: '开场', next: 's2' },
    s2: { kind: 'scene', title: 'take-9', next: 's3' },
    s3: { kind: 'scene', title: '空的' },
    e1: { kind: 'ending', title: '完' },
  },
  studio: { clips: { s1: video('take-54'), s2: video('take-9') }, layout: {}, playtest: { routes: {} } },
});
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'cutlist-'));
  for (const folder of ['assets/videos', 'assets/story/cuts']) await mkdir(join(root, folder), { recursive: true });
  for (const [path, long, rate] of [['videos/take-54', 9, 24], ['videos/take-9', 6, 24], ['videos/大桥, 夜', 4, 25], ['story/cuts/s1-take-54', 2, 24]]) // prettier-ignore
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=64x36:r=${rate}:d=${long}`, '-pix_fmt', 'yuv420p', join(root, `assets/${path}.mp4`)]); // prettier-ignore
});
after(() => rm(root, { recursive: true, force: true }));
const film = async (id) => readFilmFile(await readFile(join(root, 'timelines', id, 'film.html'), 'utf8')).value;
const clips = (value) => value.tracks.flatMap((track) => track.clips).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));

test('a time is read as people write it', () => {
  for (const [cell, is] of Object.entries({
    62.5: 62.5, '62,5': 62.5, '1:02.5': 62.5, '1：02.5': 62.5, '0:01:02.5': 62.5, '00:01:02:12': 62.5, '00:01:02;12': 62.5, '3s': 3, '3 秒': 3, 0: 0,
    '': null, abc: null, '1:2:3:4:5': null, '-3': null, 'take-6': null, '1.5:20': null,
  })) assert.equal(secondsIn(cell), is, cell); // prettier-ignore
  assert.equal(secondsIn('00:00:01:15', 30), 1.5);
});

test('a line is read whatever stands between its cells, with a head or without, with a scene before it or without', () => {
  const find = (name) => ['take-54', 'take-54.mp4', '54', 'take-9', '大桥, 夜'].includes(name);
  const read = (text) => rowsIn(text, find).map(({ scene, take, from, to }) => [scene, take, from, to].join('|'));
  const one = ['|take-54|0|0.875', '|take-9|2.5|'];
  assert.deepEqual(read('take-54, 0, 0.875\ntake-9, 2.5\n'), one);
  assert.deepEqual(read('take-54\t0\t0.875\r\n\r\ntake-9\t2.5\t'), one);
  assert.deepEqual(read('take-54，0，0.875\ntake-9，2.5'), one);
  assert.deepEqual(read('take-54   0 0.875\ntake-9 2.5'), one);
  assert.deepEqual(read('take-54;0;0,875\ntake-9;2,5;'), ['|take-54|0|0,875', '|take-9|2,5|']);
  assert.deepEqual(read('take-54, 0, 0.875, 0.875'), one.slice(0, 1), 'a fourth column that is its length');
  assert.deepEqual(read('开场, take-54, 0, 0.875\n, take-9, 2.5\n桥, "大桥, 夜", 0, 1'), ['开场|take-54|0|0.875', '|take-9|2.5|', '桥|大桥, 夜|0|1']); // prettier-ignore
  assert.deepEqual(read('S1,54,0,3'), ['S1|54|0|3'], 'a take that is a number');
  assert.deepEqual(read('镜头表 第三稿\n场次\t备注\t素材\t入点\t出点\n开场\t好\ttake-54\t0\t0.875'), ['开场|take-54|0|0.875']);
  assert.deepEqual(read('No,In,Out,Clip\n1,0,0.875,take-54.mp4'), ['|take-54.mp4|0|0.875']);
  assert.deepEqual(read('take-99, 0, 2'), ['|take-99|0|2'], 'also where nobody has such a take');
});

test('what is pasted is looked at against the takes: on their own frames, and each slip is named', async () => {
  const said = await listIn(root, story, 'take-54, 0, 0.88\ntake-9.mp4, 1:00, 1:01\nTake 9, 3, 2\nx, 0, 1\n54, 1, zwei\n9, 5', 's1');
  assert.equal(said.wrong, 4);
  const [{ id, name, rows, seconds: long }, ...more] = said.scenes;
  assert.deepEqual([id, name, more.length], ['s1', '开场', 0]);
  assert.deepEqual(rows.map((row) => row.wrong ?? `${row.path.split('/').at(-1)} ${row.from}-${row.to.toFixed(3)}`), ['take-54.mp4 0-0.875', 'end', 'order', 'take', 'time', 'take-9.mp4 5-6.000']); // prettier-ignore
  assert.equal(rows[1].long, 6);
  assert.ok(Math.abs(long - 1.875) < 0.01);
  const many = await listIn(
    root,
    story,
    'S2, take-9, 0, 1\n开场, take-54, 0, 1\n, take-9, 1, 2\ns1 开场, take-54, 3, 4\n新的, "大桥, 夜", 0, 00:00:01:05\n',
  );
  assert.deepEqual(many.scenes.map(({ id, name, rows }) => [id, name, rows.length]), [['s2', 'take-9', 1], ['s1', '开场', 3], [null, '新的', 1]]); // prettier-ignore
  assert.equal(many.scenes[2].rows[0].to, 1.2, 'frames are those of the take');
  assert.equal((await listIn(root, story, 'take-54, 0, 1')).scenes[0].rows[0].wrong, 'scene');
});

test('scenes nobody has yet are made, one after the other from where the list goes on', async () => {
  const { scenes } = await listIn(
    root,
    story,
    '空的, take-54, 0, 1\n桥, take-9, 0, 1\n船, take-54, 0, 1\n开场, take-9, 0, 1\n岸, take-9, 0, 1',
  );
  const next = applyOps(story, scenesOps(story, scenes));
  assert.ok(next.ok, JSON.stringify(next.error));
  assert.deepEqual(scenes.map(({ id }) => id), ['s3', 's4', 's5', 's1', 's6']); // prettier-ignore
  const { nodes, studio } = next.story;
  assert.deepEqual(['s1', 's3', 's4', 's5', 's6'].map((id) => nodes[id].next), ['s2', 's4', 's5', undefined, undefined]); // prettier-ignore
  assert.deepEqual([nodes.s4.title, studio.clips.s4.source.item, studio.clips.s3.source.item, studio.clips.s1.source.item], ['桥', 'assets/videos/take-9.mp4', 'assets/videos/take-54.mp4', 'assets/videos/take-54.mp4']); // prettier-ignore
});

test('it takes the place of the main track; what has not changed keeps what was done to it, the rest of the scene stays, and there is a way back', async () => {
  await openCut(root, story, 's1');
  const lay = async (text, open) => {
    const { scenes, wrong } = await listIn(root, story, text, 's1');
    assert.equal(wrong, 0);
    return layCut(root, story, 's1', (value) => layOps(value, scenes[0].rows), open);
  };
  const was = await readFile(join(root, 'timelines/s1/film.html'), 'utf8');
  const only = await lay('take-9, 0, 1', true);
  assert.equal(await readFile(join(root, 'timelines/s1/film.html'), 'utf8'), was, 'the page that shows it lays it itself');
  assert.deepEqual(clips(edited(readFilmFile(was).value, only)).map(({ src, time }) => [src, time]), [['../../assets/videos/take-9.mp4', [0, 1]]]); // prettier-ignore

  await lay('take-54, 0, 0.875\ntake-9, 2.375, 5.875\ntake-54, 4, 5');
  let now = await film('s1');
  assert.deepEqual(clips(now).map(({ time, at = 0 }) => [...time, at]), [[0, 0.875, 0], [2.375, 5.875, 0.875], [4, 5, 4.375]]); // prettier-ignore
  assert.equal(now.tracks.filter((track) => track.clips.length).length, 1);
  assert.equal(now.tracks.filter((track) => track.captions).length, 1);
  const long = (src) => seconds(join(root, 'timelines/s1', src));
  const table = (await tableOf(now, long)).map((row) => row.join(', ')).join('\n');
  assert.equal(table, 'take-54, 0, 0.875\ntake-9, 2.375, 5.875\ntake-54, 4, 5');
  assert.deepEqual([...new Set(layOps(now, (await listIn(root, story, table, 's1')).scenes[0].rows).map(({ op }) => op))], ['move'], 'the same table changes nothing'); // prettier-ignore

  // somebody makes the second one quiet and twice as fast, and lays a title over all of it; then another list
  const { editProjectFilm } = await import('../../../film/lib/film-core.mjs');
  const second = clips(now)[1].id;
  await editProjectFilm(join(root, 'timelines/s1'), null, [{ op: 'props', edits: [{ clip: second, prop: 'volume', value: 0.2 }, { clip: second, prop: 'speed', value: 2 }] }, { op: 'insert', clip: { src: '../../assets/videos/大桥, 夜.mp4', time: [0, 1] }, at: 0, track: { insert: 0 } }]); // prettier-ignore
  await lay('take-9, 2.375, 5.875\ntake-54, 1, 2');
  now = await film('s1');
  const main = now.tracks.at(-1).clips;
  assert.deepEqual(main.map(({ volume, speed, at = 0 }) => [volume, speed, at]), [[0.2, 2, 0], [undefined, undefined, 1.75]]); // prettier-ignore
  assert.equal(clips(now).length, 3, 'what lies over it stays');
  assert.ok(await cutBefore(root, story, 's1'));
  assert.equal(clips(await film('s1')).length, 4);

  // a scene that was empty has its takes on the one track it had
  await openCut(root, story, 's3');
  const { scenes } = await listIn(root, story, 'take-54, 0, 1\ntake-9, 0, 1', 's3');
  await layCut(root, story, 's3', (value) => layOps(value, scenes[0].rows));
  assert.deepEqual((await film('s3')).tracks.map((track) => track.clips.length), [0, 2]); // prettier-ignore
});
