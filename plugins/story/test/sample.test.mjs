// The example on the shelf: which one lies there, whose stays when another comes with a later release, and that it opens with its clips and its captions.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const home = await mkdtemp(join(tmpdir(), 'sample-'));
Object.assign(process.env, {
  OPENFILM_HOME: join(home, 'home'),
  OPENFILM_LIBRARY: join(home, 'projects'),
  POMINIS_GUEST: '',
  POMINIS_SAMPLE: '',
});
after(() => rm(home, { recursive: true, force: true }));
const { sample } = await import('../sample.mjs');
const { listProjects } = await import('openfilm/kernel/server/projects');
const shelf = async () => (await listProjects()).filter((one) => !one.missing);
const read = async (root, file) => JSON.parse(await readFile(join(root, file), 'utf8'));

/** Another finished story, as one is sent: the example that is in the sources, under another name, without people and with captions. */
const other = join(home, 'other');
const ours = fileURLToPath(new URL('../../../story-kit/examples/last-train', import.meta.url));
const manifest = await read(ours, 'manifest.json');
await cp(ours, other, { recursive: true });
await mkdir(join(other, 'subs'));
await writeFile(join(other, 'subs/one.en.vtt'), 'WEBVTT\n');
const { notes: _people, ...bare } = manifest;
await writeFile(
  join(other, 'manifest.json'),
  JSON.stringify({ ...bare, storyId: 'another1', episode: { ...manifest.episode, title: { en: 'Another Story' } } }),
);

test('the one in the sources comes first; with another release it stays with whoever has it, whole', async () => {
  const { project, made } = await sample('en', true);
  const [mine] = await shelf();
  assert.deepEqual([made, project.id, mine.title ?? mine.name], [true, mine.id, 'One Light Goes Off']);
  const before = await readFile(join(mine.path, 'story/story.json'), 'utf8');
  process.env.POMINIS_SAMPLE = other;
  assert.deepEqual(await sample('en', true), { project: { id: mine.id }, made: false });
  assert.equal(await readFile(join(mine.path, 'story/story.json'), 'utf8'), before);
  assert.equal((await shelf()).length, 1);
});
test('on the shelf of everybody the new one takes its place, once for each language, with its captions', async () => {
  process.env.POMINIS_GUEST = '1';
  const { project } = await sample('en', true);
  const all = await shelf();
  assert.deepEqual([all.length, all[0].id], [1, project.id]);
  assert.match(JSON.stringify(await read(all[0].path, 'story/story.json')), /Another Story/);
  assert.ok(existsSync(join(all[0].path, 'assets/story/subs/one.en.vtt')));
  assert.equal((await read(all[0].path, '.openfilm/sample.json')).from, 'another1');
  assert.deepEqual(await sample('en', true), { project: { id: project.id }, made: false });
});
