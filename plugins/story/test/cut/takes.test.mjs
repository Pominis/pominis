/** Several clips of the person's own in one scene: on its time line one after the other, and what somebody cuts there lives on when the scene gets another clip or loses one. Needs ffmpeg. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps, cutMark, openStory } from '../../core.mjs';
import { beyond, sceneToCut } from '../../cut.mjs';
import { rowsOn } from '../../cutlist.mjs';
import { openCut } from '../../cuts.mjs';
import { readFilmFile } from '../../../film/lib/film-core.mjs';

const at = (n) => `assets/videos/take ${n}.mp4`;
const source = (...items) => ({ type: 'video', item: items[0], ...(items.length > 1 ? { more: items.slice(1) } : {}) });
const story = openStory({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: 'Drone', aspect: '16:9' },
  languages: { default: 'en' },
  start: 's1',
  nodes: { s1: { kind: 'scene', title: 'Scene 1', next: 'e1' }, e1: { kind: 'ending', title: 'The end' } },
  studio: { clips: { s1: { source: source(at(1), at(2), at(3)) } }, layout: {}, playtest: { routes: {} } },
}).story;
const bound = (...items) => applyOps(story, [{ op: 'bindScene', node: 's1', source: source(...items) }]).story;
let root;
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'takes-'));
  await mkdir(join(root, 'assets/videos'), { recursive: true });
  for (const [n, seconds] of [[1, 4], [2, 3], [3, 2], [4, 5]]) // prettier-ignore
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=320x180:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `sine=f=${n}00:r=48000:d=${seconds}`, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-shortest', join(root, at(n))]); // prettier-ignore
});
after(() => rm(root, { recursive: true, force: true }));
/** The main track: [name of the file, where it stands, from, to], in seconds with one digit. */
const row = (film) =>
  readFilmFile(film)
    .value.tracks.filter((track) => !track.captions)
    .flatMap((track) => track.clips)
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    .map((one) => [one.src.match(/take \d/)[0], Math.round((one.at ?? 0) * 10) / 10, ...one.time.map((n) => Math.round(n * 10) / 10)]);
const file = () => join(root, 'timelines/s1/film.html');
const film = () => readFile(file(), 'utf8');

test('they lie on the time line whole, one after the other, and nobody has cut there yet; to trim one, to take one out and to put them in another order is a cut', async () => {
  const made = await sceneToCut(root, story, 's1');
  assert.deepEqual(row(made.film), [
    ['take 1', 0, 0, 4],
    ['take 2', 4, 0, 3],
    ['take 3', 7, 0, 2],
  ]);
  assert.ok(Math.abs(made.seconds - 9) < 0.1);
  assert.deepEqual(beyond(made.film, made.captions, made.film, made.captions), []);
  const without = made.film.replace(/ *<video id="film-2"[^>]*><\/video>\n/, '');
  assert.ok(beyond(made.film, made.captions, without, made.captions).includes('swap'));
  const [, a, b] = /at="(4[\d.]*)"[\s\S]*at="(7[\d.]*)"/.exec(made.film);
  const turned = made.film
    .replace(`at="${a}"`, 'at="X"')
    .replace(`at="${b}"`, `at="${a}"`)
    .replace('at="X"', `at="${Number(a) + 2}"`);
  assert.deepEqual(beyond(made.film, made.captions, turned, made.captions), ['start']);
  assert.notEqual(cutMark(bound(at(1), at(2)), 's1'), cutMark(story, 's1'));
});

test('a clip that comes to the scene stands behind what is there, however that is cut; one that is taken out leaves no hole; the trims stay', async () => {
  await openCut(root, story, 's1');
  // the first is two seconds shorter, the others have moved up
  const cut = (await film())
    .replace(/#t=0,4[\d.]*/, '#t=1,3')
    .replace(/at="4[\d.]*"/, 'at="2"')
    .replace(/at="7[\d.]*"/, 'at="5"');
  await writeFile(file(), cut);
  assert.deepEqual(row(cut), [
    ['take 1', 0, 1, 3],
    ['take 2', 2, 0, 3],
    ['take 3', 5, 0, 2],
  ]);
  assert.deepEqual((await openCut(root, bound(at(1), at(2), at(3), at(4)), 's1')).joined.lost, []);
  assert.deepEqual(row(await film()), [
    ['take 1', 0, 1, 3],
    ['take 2', 2, 0, 3],
    ['take 3', 5, 0, 2],
    ['take 4', 7, 0, 5],
  ]);
  assert.deepEqual((await openCut(root, bound(at(1), at(3), at(4)), 's1')).joined.lost, []);
  assert.deepEqual(row(await film()), [
    ['take 1', 0, 1, 3],
    ['take 3', 2, 0, 2],
    ['take 4', 4, 0, 5],
  ]);
  // back to what it was: each behind the one it follows
  await openCut(root, story, 's1');
  assert.deepEqual(row(await film()), [
    ['take 1', 0, 1, 3],
    ['take 2', 2, 0, 3],
    ['take 3', 5, 0, 2],
  ]);
});

test('a clip that comes to a scene whose time line somebody has filled out of nothing stands behind all that lies there, also what lies there whole', async () => {
  const bare = applyOps(story, [{ op: 'bindScene', node: 's1', source: null }]).story;
  await openCut(root, bare, 's1', true);
  const mine =
    '<video id="mine" src="../../assets/videos/take 1.mp4"></video>\n<video id="other" src="../../assets/videos/take 3.mp4" at="4"></video>';
  await writeFile(file(), (await film()).replace(/(<section title="Picture">\n)/, `$1${mine}\n`));
  await openCut(root, bound(at(2)), 's1');
  const [track, ...more] = readFilmFile(await film()).value.tracks.filter((one) => !one.captions);
  assert.deepEqual([more.length, track.clips.map((one) => [one.src.match(/take \d/)[0], Math.round(one.at ?? 0)])], [0, [['take 1', 0], ['take 3', 4], ['take 2', 6]]]); // prettier-ignore
  const rows = await rowsOn(readFilmFile(await film()).value, async (path) => (path.includes('1') ? 4 : 2));
  assert.deepEqual(rows.map(({ path, from, to }) => [path.match(/\d/)[0], from, Math.round(to)]), [['1', 0, 4], ['3', 0, 2], ['2', 0, 3]]); // prettier-ignore
});

test('a time line from before a scene could have several clips goes on with its one', async () => {
  const one = bound(at(1));
  await openCut(root, one, 's1', true);
  const note = join(root, '.openfilm/cuts.json');
  const kept = JSON.parse(await readFile(note, 'utf8'));
  delete kept.s1.of.films;
  await writeFile(note, JSON.stringify(kept));
  await writeFile(file(), (await film()).replace(/#t=0,4[\d.]*/, '#t=1,3'));
  await openCut(root, bound(at(1), at(2)), 's1');
  assert.deepEqual(row(await film()), [
    ['take 1', 0, 1, 3],
    ['take 2', 2, 0, 3],
  ]);
});
