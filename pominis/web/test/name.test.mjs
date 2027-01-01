/** A project is called by its story wherever it is shown, and not by its folder.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
const own = mkdtempSync(join(tmpdir(), 'names-'));
process.env.OPENFILM_HOME = join(own, 'home');
process.env.OPENFILM_LIBRARY = join(own, 'projects');
process.env.POMINIS_SAMPLE = new URL('../../../story-kit/examples/last-train', import.meta.url).pathname; // told in two languages, with pictures
const { createProject, duplicateProject, listProjects, renameProject } = await import(
  '../../../packages/openfilm/studio/server/projects.mjs'
);
const { fromFile } = await import('../../../plugins/story/core.mjs');
test.after(() => rmSync(own, { recursive: true, force: true }));
const put = (root, file, value) => {
  mkdirSync(join(root, 'story'), { recursive: true });
  writeFileSync(join(root, 'story', file), typeof value === 'string' ? value : JSON.stringify(value));
};
const named = async (id) => (await listProjects()).find((one) => one.id === id).name;
test('by its folder until there is a name, by the outline, by the story; its folder stays, and with it what the assistant knows', async () => {
  const { id, path } = await createProject('婚礼前十分钟，有人塞给我一封信');
  assert.equal(await named(id), '婚礼前十分钟，有人塞给我一封信');
  put(path, 'outline.json', { title: '十分钟', nodes: {} });
  assert.equal(await named(id), '十分钟');
  put(path, 'story.json', { episode: { title: { 'zh-CN': '十分钟以后', en: 'Ten Minutes' } }, languages: { default: 'zh-CN' } });
  assert.equal(await named(id), '十分钟以后');
  put(path, 'story.json', '{ "episode": { "title": "half wri');
  assert.equal(await named(id), '十分钟以后', 'while it is being written it keeps its name');
  assert.equal(existsSync(path), true);
  assert.equal(basename(path), '婚礼前十分钟，有人塞给我一封信');
});
test('written twice within one tick of the clock, as Linux counts a file’s time, it still has its new name', async () => {
  const { id, path } = await createProject('Tick');
  const tick = new Date('2026-01-01T00:00:00Z');
  put(path, 'story.json', { episode: { title: { en: 'Old' } }, languages: { default: 'en' } });
  utimesSync(join(path, 'story/story.json'), tick, tick);
  assert.equal(await named(id), 'Old');
  put(path, 'story.json', { episode: { title: { en: 'Newer' } }, languages: { default: 'en' } });
  utimesSync(join(path, 'story/story.json'), tick, tick);
  assert.equal(await named(id), 'Newer');
});
test('who renames the project renames the story, in its own language; without a story the folder is meant, as in OpenFilm', async () => {
  const { id, path } = await createProject('Idea');
  put(path, 'story.json', { episode: { title: { en: 'Old', zh: '旧' } }, languages: { default: 'en' }, nodes: { s1: {} } });
  const now = await renameProject(id, '  The Last Train ');
  assert.equal(now.name, 'The Last Train');
  assert.equal(now.path, path);
  assert.deepEqual(JSON.parse(readFileSync(join(path, 'story/story.json'), 'utf8')).episode.title, { en: 'The Last Train', zh: '旧' });
  const copy = await duplicateProject(id);
  assert.equal(copy.name, 'The Last Train copy');
  assert.equal(await named(id), 'The Last Train');
  await assert.rejects(renameProject(id, '   '));
  const bare = await createProject('Notes');
  assert.equal(basename((await renameProject(bare.id, 'Sketches')).path), 'Sketches');
});
test('the second episode of a series that bears its name is told from the first one by its number, one with a name of its own is not', async () => {
  const { id, path } = await createProject('Second');
  const story = {
    episode: { title: { 'zh-CN': '十分钟' }, number: 2 },
    series: { id: 's', title: '十分钟' },
    languages: { default: 'zh-CN' },
  };
  put(path, 'story.json', story);
  assert.equal(await named(id), '十分钟 2');
  const { id: first, path: there } = await createProject('First');
  put(there, 'story.json', { ...story, episode: { ...story.episode, number: 1 } });
  assert.equal(await named(first), '十分钟');
  const { id: other, path: third } = await createProject('Third');
  put(third, 'story.json', { ...story, episode: { title: '警察来了', number: 3 } });
  assert.equal(await named(other), '警察来了');
});
test('its card on the shelf has the picture a viewer sees first; a damaged file keeps the one it had, a project without a story has none of ours', async () => {
  const { storyCover } = await import('../story-name.mjs');
  const { path } = await createProject('Cover');
  assert.equal(storyCover(path), null);
  const picture = (item) => ({ pictures: [{ item }] });
  const story = { start: 's2', nodes: { s1: {}, s2: {} }, studio: { clips: { s1: picture('assets/a.png') } } };
  put(path, 'story.json', story);
  assert.equal(storyCover(path), 'assets/a.png', 'the start has none yet: the first there is');
  const later = (value) => {
    put(path, 'story.json', value);
    utimesSync(join(path, 'story/story.json'), new Date(), new Date(Date.now() + (tick += 5000)));
  };
  let tick = 0;
  later({ ...story, studio: { clips: { ...story.studio.clips, s2: picture('assets/b.png') } } });
  assert.equal(storyCover(path), 'assets/b.png');
  later({ ...story, studio: { clips: {}, cover: { item: 'assets/c.png' } } });
  assert.equal(storyCover(path), 'assets/c.png');
  later('{ "start": "s1');
  assert.equal(storyCover(path), 'assets/c.png');
});
test('versions are saved by themselves from the first start on; who turns that off has chosen', async () => {
  const home = process.env.OPENFILM_HOME;
  const { versionsOn } = await import('../versions.mjs');
  const { readPrefs, writePrefs } = await import('../../../packages/openfilm/studio/server/prefs.mjs');
  assert.equal(readPrefs().autoVersions, true);
  writePrefs({ autoVersions: false });
  assert.equal(versionsOn(home), false);
  assert.equal(readPrefs().autoVersions, false);
});
test('the example lies on the shelf once, as a project of its own, told in the language of the page, with all its pictures', async () => {
  const { sample } = await import('../../../plugins/story/sample.mjs');
  const [first, twice] = await Promise.all([sample('en', true), sample('en', true)]);
  assert.deepEqual(twice, { project: first.project, made: false }, 'two pages at the same moment');
  assert.equal(first.made, true);
  const now = async () => (await listProjects()).find((one) => one.id === first.project.id);
  const { path, name, example } = await now();
  assert.deepEqual([name, example], ['One Light Goes Off', true]);
  const read = () => fromFile(JSON.parse(readFileSync(join(path, 'story/story.json'), 'utf8')));
  const story = read();
  assert.equal(story.languages.default, 'en');
  const used = JSON.stringify(story.studio).match(/assets\/story\/[^"]+/g);
  assert.ok(used.length > 100);
  assert.deepEqual(
    [...new Set(used)].filter((one) => !existsSync(join(path, one))),
    [],
  );
  assert.deepEqual(
    await sample('zh', true),
    { project: first.project, made: true },
    'nobody has changed it: the page speaks Chinese, and so does it',
  );
  assert.deepEqual([(await now()).name, read().languages.default], ['关一盏灯', 'zh']);
  await renameProject(first.project.id, '我的灯');
  assert.deepEqual(
    [(await now()).name, (await now()).example],
    ['我的灯', undefined],
    'with a name of its own it is a story like any other',
  );
  assert.deepEqual(await sample('en', true), { project: null, made: false }, 'and no second one is laid beside it');
  assert.equal((await sample('en')).made, true, 'but who asks for it has it again');
});

test('where many read at once the example lies there once for each language, and none of them changes another', async () => {
  const { sample } = await import('../../../plugins/story/sample.mjs');
  const { subjects } = await import('../../../plugins/story/subjects.mjs');
  const { toldIn } = await import('../story-name.mjs');
  const mark = async () => (await listProjects()).filter((one) => one.example);
  const [old] = await mark(); // from before: one for everybody
  process.env.POMINIS_GUEST = '1';
  try {
    const [zh, en, again] = [await sample('zh', true), await sample('en', true), await sample('zh', true)];
    assert.notEqual(zh.project.id, en.project.id);
    assert.ok([zh.project.id, en.project.id].includes(old.id), 'the one that lay there is one of them');
    assert.deepEqual(again, { project: zh.project, made: false });
    const all = await mark();
    assert.equal(all.length, 2);
    for (const [language, name, who] of [
      ['zh', '关一盏灯', '老人'],
      ['en', 'One Light Goes Off', 'OLD MAN'],
      ['ja', 'One Light Goes Off', 'OLD MAN'],
    ]) {
      assert.deepEqual(
        toldIn(all, language).map((one) => one.name),
        [name],
      );
      const its = `story.${toldIn(all, language)[0].id}.`;
      const said = (await subjects('', language)).filter((one) => all.some(({ id }) => one.id.startsWith(`story.${id}.`)));
      assert.ok(said.some((one) => one.name === who));
      assert.ok(
        said.every((one) => one.id.startsWith(its)),
        'nobody of the other one',
      );
    }
    assert.deepEqual((await sample('ja', true)).project, en.project, 'it is not told in Japanese');
  } finally {
    delete process.env.POMINIS_GUEST;
  }
});
