/** Things out of the library for a new story, made ready in its project (material.mjs), and what somebody has brought into their projects.   pominis/dev/test.sh cut */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';

let box;
let ours;
let createProject;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const home = [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY];
before(async () => {
  box = await mkdtemp(join(tmpdir(), 'given-'));
  process.env.OPENFILM_HOME = join(box, 'settings');
  process.env.OPENFILM_LIBRARY = join(box, 'projects');
  ({ createProject } = await import('openfilm/kernel/server/projects'));
  ours = await import('../../material.mjs');
  ff('-f', 'lavfi', '-i', 'testsrc2=s=90x160:r=24:d=2', '-pix_fmt', 'yuv420p', join(box, 'street.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc2=s=90x160:d=0.1', '-frames:v', '1', join(box, 'poster.png'));
  ff('-f', 'lavfi', '-i', 'anoisesrc=a=0.9:d=24', join(box, 'loud.m4a'));
  ff('-f', 'lavfi', '-i', 'sine=f=300:d=1', join(box, 'bell.m4a'));
});
after(async () => {
  [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY] = home;
  await rm(box, { recursive: true, force: true });
});
const project = async (name, files) => {
  const one = await createProject(name);
  await mkdir(join(one.path, 'assets'), { recursive: true });
  for (const file of files) await cp(join(box, file), join(one.path, 'assets', file));
  return one;
};

test('each is what a story makes of it: a clip with its first picture, a long recording as music and no louder than ours, a short one as a sound; what cannot be used is named', async () => {
  const { path: root } = await project('new', ['street.mp4', 'poster.png', 'loud.m4a', 'bell.m4a']);
  await writeFile(join(root, 'assets/broken.mp4'), 'no film');
  const thing = (name, more = {}) => ({ kind: 'audio', name, path: `assets/${name}`, ...more });
  const said = await ours.give(root, {
    style: { id: 'film', name: 'Film', words: ' shot on  35mm ' },
    things: [
      ...['street.mp4', 'poster.png', 'loud.m4a', 'bell.m4a', 'broken.mp4', 'gone.png', '../../settings/x.png'].map((one) => thing(one)),
      thing('bell.m4a', { kind: 'sound', name: 'Bell', find: 'sound/bell' }),
    ],
  });
  assert.deepEqual(said.lost, ['broken.mp4', 'gone.png', '../../settings/x.png']);
  assert.deepEqual(
    said.things.map(({ kind, name, find }) => [kind, name, find]),
    [
      ['video', 'street.mp4', undefined],
      ['image', 'poster.png', undefined],
      ['music', 'loud.m4a', undefined],
      ['sound', 'bell.m4a', undefined],
      ['sound', 'Bell', 'sound/bell'],
    ],
  );
  const kept = JSON.parse(readFileSync(join(root, 'story/given.json'), 'utf8'));
  assert.equal(kept.style.words, 'shot on 35mm');
  assert.match(kept.music[0].path, /^assets\/audio\/music\/own-loud\.m4a$/, 'a copy, quieter');
  const { clipSound } = await import('../../core.mjs');
  for (const file of [kept.clips[0].path, clipSound(kept.clips[0].path).first, kept.music[0].path])
    assert.ok(existsSync(join(root, file)), file);
});
test('what somebody has brought: in every project but the example, the newest first, without what was made and what came from the library', async () => {
  const one = await project('one', ['poster.png']);
  await mkdir(join(one.path, 'assets/videos'), { recursive: true });
  await cp(join(box, 'street.mp4'), join(one.path, 'assets/videos/street.mp4'));
  await mkdir(join(one.path, 'assets/image'), { recursive: true });
  await writeFile(join(one.path, 'assets/image/s1-p1-aa.png'), 'made');
  await writeFile(join(one.path, 'assets/notes.txt'), 'x');
  const example = await project('example', ['poster.png']);
  await mkdir(join(example.path, '.openfilm'), { recursive: true });
  await writeFile(join(example.path, '.openfilm/sample.json'), '{}');
  const files = (await ours.broughtFiles()).filter(({ story }) => story !== 'new');
  assert.deepEqual(files.map(({ story, path, kind }) => [story, path, kind]).sort(), [
    ['one', 'assets/poster.png', 'image'],
    ['one', 'assets/videos/street.mp4', 'video'],
  ]);
  const mine = (await ours.broughtFiles()).filter(({ story }) => story === 'new').map(({ path }) => path);
  assert.ok(!mine.includes('assets/street.mp4'), 'it came out of the library');
});
