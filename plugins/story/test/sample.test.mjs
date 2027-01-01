// The example on the shelf: which one lies there, whose stays when another comes with a later release, and that it opens with its clips and its captions.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const home = await mkdtemp(join(tmpdir(), 'sample-'));
Object.assign(process.env, {
  OPENFILM_HOME: join(home, 'home'),
  OPENFILM_LIBRARY: join(home, 'projects'),
  OPENFILM_SHARED_HOME: join(home, 'shared'),
  POMINIS_GUEST: '',
  POMINIS_SAMPLE: fileURLToPath(new URL('../../../story-kit/examples/last-train', import.meta.url)),
});
after(() => rm(home, { recursive: true, force: true }));
const { sample } = await import('../sample.mjs');
const { deleteProject, listProjects } = await import('openfilm/kernel/server/projects');
const { binList } = await import('openfilm/kernel/server/recycle-bin');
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

test('with another release it stays with whoever has begun something in it, whole', async () => {
  const { project, made } = await sample('en', true);
  const [mine] = await shelf();
  assert.deepEqual([made, project.id, mine.title ?? mine.name], [true, mine.id, 'One Light Goes Off']);
  const before = await readFile(join(mine.path, 'story/story.json'), 'utf8');
  process.env.POMINIS_SAMPLE = other;
  const begun = [
    ['.openfilm/chat/turns/one.json', '{}'],
    ['timelines/s1/film.html', '<p>'],
    ['assets/images/own.png', 'x'],
  ];
  for (const [file, text] of begun) {
    await mkdir(join(mine.path, file, '..'), { recursive: true });
    await writeFile(join(mine.path, file), text);
    assert.deepEqual(await sample('en', true), { project: { id: mine.id }, made: false }, file);
    await rm(
      join(
        mine.path,
        file
          .split('/')
          .slice(0, file.startsWith('.') ? 3 : 2)
          .join('/'),
      ),
      { recursive: true },
    );
  }
  await writeFile(join(mine.path, 'story/story.json'), before.replace('One Light Goes Off', 'My Own'));
  assert.deepEqual(await sample('en', true), { project: { id: mine.id }, made: false });
  await writeFile(join(mine.path, 'story/story.json'), before);
  assert.equal((await shelf()).length, 1);
});
test('an example nobody has touched makes room for the new one, and lies in the bin', async () => {
  const [old] = await shelf();
  const { project, made } = await sample('en', true);
  const all = await shelf();
  assert.deepEqual([made, all.length, all[0].id, all[0].id !== old.id], [true, 1, project.id, true]);
  assert.match(JSON.stringify(await read(all[0].path, 'story/story.json')), /Another Story/);
  assert.ok((await binList()).some((one) => one.name === 'One Light Goes Off'));
  await deleteProject(project.id);
  assert.deepEqual(await sample('en', true), { project: null, made: false }, 'who has put it into the bin does not find it again');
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
test('the one in the sources is a film with its clips, its captions and its makers named', async () => {
  const at = fileURLToPath(new URL('../sample', import.meta.url));
  const { clips, credits, episode, files } = await read(at, 'manifest.json');
  assert.equal(episode.title.en, 'CHARGE: Your Move');
  assert.match(JSON.stringify(credits.sources), /Blender Foundation.*CC BY 4\.0/);
  for (const { path, bytes } of files) assert.equal((await stat(join(at, path))).size, bytes, path);
  assert.ok(Object.keys(clips).length >= 10);
});
