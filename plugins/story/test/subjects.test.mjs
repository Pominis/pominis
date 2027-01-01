/** The people of the stories in OpenFilm's page of subjects (subjects.mjs): read where they are, copied only into another project.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';

let box;
let createProject;
let listCharacters;
let ours;
const home = [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY, process.env.OPENFILM_SHARED_HOME];
before(async () => {
  box = await mkdtemp(join(tmpdir(), 'subjects-'));
  process.env.OPENFILM_HOME = join(box, 'settings');
  process.env.OPENFILM_LIBRARY = join(box, 'projects');
  process.env.OPENFILM_SHARED_HOME = join(box, 'shared');
  ({ createProject } = await import('openfilm/kernel/server/projects'));
  ours = await import('../subjects.mjs');
  ({ listCharacters } = await import('../../canvas/characters.mjs'));
});
after(async () => {
  [process.env.OPENFILM_HOME, process.env.OPENFILM_LIBRARY, process.env.OPENFILM_SHARED_HOME] = home;
  await rm(box, { recursive: true, force: true });
});
async function project(name, people) {
  const one = await createProject(name);
  await mkdir(join(one.path, 'story'), { recursive: true });
  await mkdir(join(one.path, 'assets/image'), { recursive: true });
  const looks = people.map(([who, kind, look]) => ({ name: who, kind, look }));
  await writeFile(join(one.path, 'story/looks.json'), JSON.stringify({ style: 's', looks }));
  const cast = {};
  for (const [n, [who, , , brought]] of people.entries()) {
    if (brought === null) continue;
    const picture = `assets/image/${name}-${n}.png`;
    await writeFile(join(one.path, picture), `${name} ${who}`);
    cast[who] = { picture, agreed: true, ...(brought ? { brought: true } : {}) };
  }
  await writeFile(join(one.path, 'story/cast.json'), JSON.stringify({ people: cast }));
  return one;
}

test('everybody of the stories is there once, those of the open one first; here they are the file itself, elsewhere a copy', async () => {
  const rosa = ['Rosa', 'person', 'Forty, mustard coat.'];
  const one = await project('one', [
    rosa,
    ['The hall', 'place', 'Long, one lamp.', true],
    ['The Mother', 'voice', ''],
    ['Nobody yet', 'person', 'Not drawn.', null],
  ]);
  const two = await project('two', [rosa, ['The key', 'thing', 'Iron, large.']]);
  const said = await ours.subjects(two.id);
  assert.deepEqual(
    said.map(({ name, kind, pictures }) => [name, kind, pictures[0].role]),
    [
      ['Rosa', 'person', 'turnaround'],
      ['The key', 'object', 'turnaround'],
      ['The hall', 'place', 'face'],
    ],
  );
  assert.ok(said[0].id.includes(two.id), 'she is of the story that is open');
  const hall = said[2];
  assert.equal((await ours.subject(one.path, hall.id)).pictures[0].path, 'assets/image/one-1.png');
  const there = await ours.subject(two.path, hall.id);
  assert.match(there.pictures[0].path, /^assets\/characters\//);
  assert.ok(existsSync(join(two.path, there.pictures[0].path)));
  assert.deepEqual(await ours.subject(two.path, hall.id), there, 'taken twice, it lies there once');
  assert.equal(await ours.subject(two.path, 'story.x.y'), null);
});

test('of a picture one is made where no project is open, and is among the subjects of the canvas from then on; what is no picture makes none', async () => {
  const picture = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  const { subject } = await ours.made(picture, { name: ' Lin Zhao ', kind: 'person', type: 'image/png' });
  assert.deepEqual([subject.name, subject.kind, subject.pictures.map(({ role }) => role)], ['Lin Zhao', 'person', ['face']]);
  assert.deepEqual(
    (await listCharacters()).map(({ id }) => id),
    [subject.id],
  );
  assert.equal(await ours.made(picture, { name: '  ', kind: 'person', type: 'image/png' }), null, 'nobody without a name');
  assert.equal(await ours.made(Buffer.from('<svg onload="1"/>'), { name: 'x', kind: 'person', type: 'image/png' }), null);
  assert.equal(await ours.made(picture, { name: 'x', kind: 'person', type: 'image/svg+xml' }), null);
  assert.equal((await listCharacters()).length, 1);
});

test('the people of the example are told in the language of the page, as its story is, until somebody changes one of them', async () => {
  process.env.POMINIS_SAMPLE = new URL('../../../story-kit/examples/last-train', import.meta.url).pathname; // one with people in it
  const { sample } = await import('../sample.mjs');
  const { project } = await sample('en', true);
  const names = async () =>
    (await ours.subjects(project.id)).filter((one) => one.id.startsWith(`story.${project.id}.`)).map((one) => one.name);
  const { path } = (await (await import('openfilm/kernel/server/projects')).listProjects()).find((one) => one.id === project.id);
  const told = async () => JSON.parse(await readFile(join(path, 'story/story.json'), 'utf8')).languages.default;
  assert.ok((await names()).includes('OLD MAN'));
  const looks = join(path, 'story/looks.json');
  const english = await readFile(looks, 'utf8');
  assert.equal((await sample('zh', true)).made, true);
  assert.ok((await names()).includes('老人') && !(await names()).includes('OLD MAN'));
  assert.equal((await sample('zh', true)).made, false, 'nothing is written twice');
  /* one laid before they went together: the story in Chinese, its people in English */
  const cast = join(path, 'story/cast.json');
  const chinese = await readFile(cast, 'utf8');
  await sample('en', true);
  const [story, mark] = await Promise.all(['story/story.json', '.openfilm/sample.json'].map((file) => readFile(join(path, file), 'utf8')));
  assert.notEqual(await readFile(cast, 'utf8'), chinese);
  await sample('zh', true);
  await Promise.all([writeFile(join(path, 'story/story.json'), story), writeFile(join(path, '.openfilm/sample.json'), mark)]);
  assert.equal((await sample('en', true)).made, true);
  assert.equal(await readFile(looks, 'utf8'), english);
  /* somebody has given the old man another coat: it is theirs now, and stays as it is */
  const own = english.replace('dark gray', 'bright yellow');
  assert.notEqual(own, english);
  await writeFile(looks, own);
  assert.equal((await sample('zh', true)).made, false);
  assert.equal(await readFile(looks, 'utf8'), own);
  assert.equal(await told(), 'en');
});
