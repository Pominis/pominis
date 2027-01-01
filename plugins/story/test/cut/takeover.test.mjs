/** What somebody has cut is what a viewer sees, without a press: a scene of several clips, a trim, a cut taken back, one that is not wanted, one that fails. Needs ffmpeg. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { applyOps, cutOf, openStory } from '../../core.mjs';
import { cutTaken, cutsOf, openCut } from '../../cuts.mjs';
import { Drawings } from '../../drawn.mjs';
import { leaveCut, takeOver } from '../../takeover.mjs';

const at = (n) => `assets/videos/take ${n}.mp4`;
const ff = (seconds, file) =>
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=320x180:r=24:d=${seconds}`, '-pix_fmt', 'yuv420p', file]);
let root;
let story;
let asked = [];
let how = 'done';
let rate = null;
let wait = () => {};
const storyOf = async () => story;
const put = async (_root, ops) => ((story = applyOps(story, ops).story), {});
const theirs = async (path, method = 'GET', body) => {
  if (path.endsWith('/timelines'))
    return { timelines: ['s1', 's2'].flatMap((id) => [id, `${id}-drawn`]).map((one) => ({ id: `id-${one}`, folder: `timelines/${one}` })) };
  if (method === 'DELETE') return {};
  if (method === 'POST') {
    asked.push(path.match(/id-(s\d)/)[1]);
    rate = body.jobs[0].fps;
    await wait();
    if (how !== 'done') return { exports: [{ id: 'one', status: 'failed', error: 'no encoder' }] };
    const file = join(body.folder, `${body.jobs[0].name}.mp4`);
    ff(2, file);
    return { exports: [{ id: 'one', status: 'done', outputs: [file] }] };
  }
  return { exports: [] };
};
const drawings = new Drawings({
  storyOf,
  noteOf: async (_root, id) => (await cutsOf(root))[id],
  put,
  taken: (_root, id, order) => cutTaken(root, story, id, order),
  ours: theirs,
});
const over = takeOver({ drawings, storyOf, put });
/** The ids that were drawn by this. */
const keep = async (how_) => {
  asked = [];
  await over.now('p', root, how_);
  for (const id of ['s1', 's2']) await drawings.ended(root, id);
  return asked;
};
const film = (id) => join(root, 'timelines', id, 'film.html');
const trim = async (id, from, to) => writeFile(film(id), (await readFile(film(id), 'utf8')).replace(from, to));
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'over-'));
  await mkdir(join(root, 'assets/videos'), { recursive: true });
  for (const n of [1, 2, 3]) ff(4, join(root, at(n)));
  story = openStory({
    format: 'pominis.story',
    formatVersion: 3,
    storyId: 'abcdefghij',
    episode: { title: 'Drone', aspect: '16:9' },
    languages: { default: 'en' },
    start: 's1',
    nodes: { s1: { kind: 'scene', title: 'Scene 1', next: 's2' }, s2: { kind: 'scene', title: 'take 3', next: 'e1' }, e1: { kind: 'ending', title: 'The end' } }, // prettier-ignore
    studio: {
      clips: { s1: { source: { type: 'video', item: at(1), more: [at(2)] } }, s2: { source: { type: 'video', item: at(3) } } },
      layout: {},
      playtest: { routes: {} },
    },
  }).story;
});
after(() => rm(root, { recursive: true, force: true }));

test('a scene of several clips is one film as soon as it is there, and one of a single clip is left alone', async () => {
  assert.deepEqual(await keep(), ['s1']);
  assert.equal(rate, 24, 'as many pictures a second as its clips have');
  assert.ok(existsSync(join(root, cutOf(story, 's1').item)));
  assert.deepEqual(await keep(), [], 'it is there');
  assert.deepEqual(await keep({ scenes: ['s1', 's2'], all: true }), []);
});

test('what was trimmed is what a viewer sees once somebody has left the time line; taken back there it is the clip again', async () => {
  await openCut(root, story, 's2');
  assert.deepEqual(await keep({ scenes: ['s2'] }), [], 'only looked at');
  const whole = await readFile(film('s2'), 'utf8');
  await trim('s2', /#t=0,/, '#t=1,');
  assert.deepEqual(await keep(), [], 'nobody has said that it was open');
  assert.deepEqual(await keep({ scenes: ['s2'] }), ['s2']);
  const first = cutOf(story, 's2').item;
  await trim('s2', /#t=1,/, '#t=2,');
  await keep({ scenes: ['s2'] });
  assert.notEqual(cutOf(story, 's2').item, first);
  await writeFile(film('s2'), whole);
  assert.deepEqual(await keep({ scenes: ['s2'] }), []);
  assert.equal(cutOf(story, 's2'), null);
});

test('a cut that is not wanted stays away until somebody cuts there anew', async () => {
  await trim('s2', /#t=0,/, '#t=1,');
  await keep({ scenes: ['s2'] });
  await leaveCut(root, 's2');
  await put(root, [{ op: 'setCut', node: 's2', cut: null }]);
  assert.deepEqual(await keep({ scenes: ['s2'] }), []);
  await trim('s2', /#t=1,/, '#t=1.5,');
  assert.deepEqual(await keep({ scenes: ['s2'] }), ['s2']);
});

test('who goes on cutting while it is drawn gets the later one; a scene that has changed is drawn again before the story goes out', async () => {
  let go;
  wait = () => new Promise((done) => (go = done));
  await trim('s2', /#t=1.5,/, '#t=2.2,');
  await over.now('p', root, { scenes: ['s2'] });
  while (!go) await new Promise((done) => setTimeout(done, 20));
  await trim('s2', /#t=2.2,/, '#t=2.5,');
  const later = over.now('p', root, { scenes: ['s2'] });
  await new Promise((done) => setTimeout(done, 100));
  wait = () => {};
  go();
  await later;
  await drawings.ended(root, 's2');
  assert.match(await readFile(film('s2'), 'utf8'), /#t=2.5,/);
  assert.deepEqual(await keep({ scenes: ['s2'] }), []);
  story = applyOps(story, [{ op: 'bindScene', node: 's1', source: { type: 'video', item: at(1), more: [at(2), at(3)] } }]).story;
  assert.equal(cutOf(story, 's1'), null);
  const out = await over.whole('p', root);
  assert.ok(cutOf(out, 's1'));
  assert.equal((await readFile(film('s1'), 'utf8')).match(/<video/g).length, 3);
});

test('a scene that is changed in the story while it is drawn does not get what it was before; going out it is drawn as it is then', async () => {
  let go;
  const clips = (...items) => [{ op: 'bindScene', node: 's1', source: { type: 'video', item: items[0], ...(items.length > 1 ? { more: items.slice(1) } : {}) } }]; // prettier-ignore
  story = applyOps(story, clips(at(3), at(1))).story;
  wait = () => new Promise((done) => (go = done));
  const out = over.whole('p', root);
  while (!go) await new Promise((done) => setTimeout(done, 20));
  story = applyOps(story, clips(at(3), at(2))).story;
  wait = () => {};
  go();
  const left = await out;
  assert.ok(cutOf(left, 's1'));
  assert.match(await readFile(film('s1'), 'utf8'), /take 3[\s\S]*take 2/);
  // and made one clip again, it is that clip, not the film of both
  go = null;
  story = applyOps(story, clips(at(1), at(2))).story;
  wait = () => new Promise((done) => (go = done));
  await over.now('p', root);
  while (!go) await new Promise((done) => setTimeout(done, 20));
  story = applyOps(story, clips(at(1))).story;
  wait = () => {};
  go();
  assert.equal(await drawings.ended(root, 's1'), 'stopped');
  assert.equal(cutOf(story, 's1'), null);
});

test('a scene that cannot be drawn is not tried for ever, and no story goes out with half of it', async () => {
  how = 'failed';
  story = applyOps(story, [{ op: 'bindScene', node: 's1', source: { type: 'video', item: at(2), more: [at(3)] } }]).story;
  assert.deepEqual(await keep(), ['s1']);
  assert.deepEqual(await keep(), []);
  await assert.rejects(over.whole('p', root), /s1.*no encoder/);
  how = 'done';
  assert.ok(cutOf(await over.whole('p', root), 's1'));
});
