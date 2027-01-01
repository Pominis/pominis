/** What of OpenFilm's community comes with the Studio (../../shelf): whole, licensed, found by OpenFilm's own code without a network, installed only when somebody says so.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
const box = mkdtempSync(join(tmpdir(), 'shelf-'));
after(() => rmSync(box, { recursive: true, force: true }));
const LIST = fileURLToPath(new URL('../../plugins.json', import.meta.url));
const SHELF = fileURLToPath(new URL('../../shelf/', import.meta.url));
Object.assign(process.env, {
  OPENFILM_HOME: join(box, 'home'),
  OPENFILM_SHARED_HOME: join(box, 'shared'),
  OPENFILM_SKILLS: join(box, 'skills'),
  OPENFILM_SKILLS_INDEX: LIST,
});
const asked = [];
globalThis.fetch = async (url) => {
  asked.push(String(url));
  throw new TypeError('fetch failed');
};
const { layShelf } = await import('../shelf.mjs');
const { indexEntries, installSkill, refreshCatalog } = await import('../../../packages/openfilm/studio/server/skill-catalog.mjs');
const { discoverSkills, listSkills, pluginTrusted } = await import('../../../packages/openfilm/src/skills.mjs');
const list = JSON.parse(readFileSync(LIST, 'utf8'));

test('each work has its licence, its maker and the words of NOTICE.md', () => {
  const notice = readFileSync(new URL('../../NOTICE.md', import.meta.url), 'utf8');
  assert.equal(indexEntries(list).length, list.skills.length);
  for (const { owner, name, license } of list.skills) {
    assert.equal(license, 'MIT', name);
    assert.match(readFileSync(join(SHELF, owner, name, 'LICENSE'), 'utf8'), /Permission is hereby granted, free of charge/);
    assert.ok(notice.includes(`${owner}/${name}`), `${owner}/${name} stands in NOTICE.md`);
  }
});
test('laid out at the start, all of them are there whole, and nobody is asked for anything', async () => {
  const said = [];
  await layShelf((line) => said.push(line));
  await layShelf((line) => said.push(line)); // the next start finds them
  assert.deepEqual(said, []);
  const read = await refreshCatalog();
  assert.deepEqual(read.incomplete, []);
  assert.deepEqual(
    read.entries.map((one) => `${one.owner}/${one.name}`).sort(),
    list.skills.map((one) => `${one.owner}/${one.name}`).sort(),
  );
  assert.deepEqual(asked, []);
  assert.equal(discoverSkills().length, list.skills.length);
});
test('none is installed until somebody says so, and none runs at once because it is here', async () => {
  const has = () => listSkills({ mine: process.env.OPENFILM_SKILLS }).filter((one) => one.source === 'official');
  assert.deepEqual(has(), []);
  await installSkill('webgrs/beat-cut');
  assert.deepEqual(
    has()
      .map((one) => [one.uid, pluginTrusted(one)])
      .sort(),
    [['webgrs/beat-cut', false]],
  );
  assert.deepEqual(
    asked.filter((url) => !/installs/.test(url)),
    [],
  );
});
test('nobody’s film, and no program of another’s taken from the net, is in them', () => {
  for (const file of [
    'openfilm/video-remake/media/preview.mp4',
    'jasperliu/motion-kit/demo',
    'user_0ba0bmqz/cartoon-3d-short/reference/reports/CONTEXT.md',
  ])
    assert.ok(!existsSync(join(SHELF, file)), file);
  for (const { owner, name, files } of list.skills)
    for (const { path } of files)
      if (/\.(md|mjs|js|json)$/.test(path))
        assert.ok(!/npx (-y )?openfilm|Luna Rey/.test(readFileSync(join(SHELF, owner, name, path), 'utf8')), `${name}/${path}`);
});
