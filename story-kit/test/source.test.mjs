/** The kit and the Studio are one: made of the same sources, giving the same bytes. Needs this repository with its packages, and `pominis/build.sh story` before it. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../build.mjs';
import * as studio from '../../plugins/story/core.mjs';
import { licenceOf, rules } from '../../pominis/dev/reuse.mjs';
import { offline } from '../../plugins/story/pack/offline.mjs';
import { hashOf } from '../../plugins/story/pack/pack.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(kit, '..');
const read = (...name) => readFileSync(join(kit, ...name), 'utf8');
const fresh = mkdtempSync(join(tmpdir(), 'kit-'));
let made;
before(async () => {
  made = await build(fresh);
});
after(() => rmSync(fresh, { recursive: true, force: true }));
const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name).slice(folder.length + 1))
    .sort();

test("every line of the kit comes from the Studio's sources or from story-kit/src; none from OpenFilm, none from a package", () => {
  const inputs = Object.values(made).flatMap(({ metafile }) => Object.keys(metafile.inputs));
  assert.ok(inputs.length > 25);
  for (const file of inputs)
    assert.match(file, /^(plugins\/story\/(src|studio|pack|player|eyes)\/|plugins\/story\/\w+\.mjs$|story-kit\/src\/)/);
  for (const file of ['core.mjs', 'kit.mjs'])
    for (const [, from] of readFileSync(join(fresh, file), 'utf8').matchAll(/^(?:import|export)[^;]*? from "([^"]+)";$/gm))
      assert.match(from, /^node:|^\.\/core\.mjs$/);
});
test('whoever takes the kit or the player takes nothing that is under the AGPL: every source of theirs is under Apache-2.0 or MIT', () => {
  const all = rules(readFileSync(join(root, 'REUSE.toml'), 'utf8'));
  const inputs = new Set(Object.values(made).flatMap(({ metafile }) => Object.keys(metafile.inputs)));
  const strict = [...inputs].filter((file) => !/^(?:Apache-2\.0|MIT|Apache-2\.0 AND MIT)$/.test(licenceOf(all, file) ?? ''));
  assert.deepEqual(strict, [], 'name them in REUSE.toml, among what others may put into anything');
});
test("the player is the Studio's, byte for byte", () => {
  const dist = join(root, 'plugins/story/player/dist');
  for (const name of filesIn(dist))
    assert.ok(
      readFileSync(join(dist, name)).equals(readFileSync(join(fresh, 'player', name === 'index.html' ? 'offline/index.html' : name))),
      name,
    );
});
test('a story packed by the kit is the one the Studio packs, file by file', async () => {
  const from = join(kit, 'examples/last-train');
  const text = readFileSync(join(from, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(text);
  const theirs = await offline({
    manifest,
    text: `${JSON.stringify(manifest, null, 1)}\n`,
    files: await Promise.all(
      manifest.files.map(async ({ path }) => ({ name: path, file: join(from, path), ...(await hashOf(join(from, path))) })),
    ),
  });
  cpSync(join(kit, 'package.json'), join(fresh, 'package.json'));
  execFileSync(process.execPath, [join(fresh, 'kit.mjs'), 'pack', from, join(fresh, 'out')], { stdio: 'pipe' });
  assert.deepEqual(filesIn(join(fresh, 'out')), theirs.entries.map((one) => one.name).sort());
  for (const one of theirs.entries)
    assert.ok((one.data ?? (await readFile(one.file))).equals(readFileSync(join(fresh, 'out', one.name))), one.name);
});
test('both checkers say the same about every fixture', async () => {
  const ours = await import(join(fresh, 'core.mjs'));
  const head = { format: 'interactive-story', formatVersion: 1, episode: { title: 'T', aspect: '9:16' }, languages: { default: 'en' } };
  for (const { story, limit } of [...JSON.parse(read('fixtures/cases.json')).cases, ...JSON.parse(read('fixtures/stories.json')).cases])
    for (const what of ['checkShape', 'walkStory'])
      assert.deepEqual(
        ours[what]({ ...head, ...story }, what === 'walkStory' ? limit : undefined),
        studio[what]({ ...head, ...story }, what === 'walkStory' ? limit : undefined),
      );
  for (const { story } of JSON.parse(read('fixtures/cases.json')).cases)
    assert.deepEqual(ours.weigh({ ...head, ...story }, {}), studio.weigh({ ...head, ...story }, {}));
});

// ---------------------------------------------------------------- the words

test('one thing has one word in everything people read: the Studio, the kit, the read-mes; what WORDS.md no longer says is said nowhere', () => {
  const root_ = (dir, ending) =>
    readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
      .filter((one) => one.isFile() && ending.test(one.name) && !/node_modules/.test(one.parentPath))
      .map((one) => join(one.parentPath, one.name));
  const code = [
    ...root_('plugins/story/studio', /\.tsx?$/),
    ...root_('plugins/story/src', /\.tsx?$/),
    ...root_('pominis/page', /\.tsx?$/),
    ...root_('story-kit/src', /\.mjs$/),
    ...root_('pominis/examples', /^ui\.js$/),
    join(root, 'plugins/story/pack/offline.mjs'),
  ];
  const plain = [
    ...root_('story-kit', /\.(md|json)$/).filter((name) => !/fixtures|WORDS\.md|package\.json|manifest\.json/.test(name)),
    ...root_('plugins/story/player/words', /\.json$/),
    ...root_('plugins/story/skills', /\.md$/),
    ...['README.md', 'README.zh-CN.md', 'pominis/PLUGINS.md', 'plugins/story/plugin.json'].map((name) => join(root, name)),
  ];
  // a path is a path: no route, and no way through, to or of its own; 路线 and not 路 or 走法
  const GONE =
    /(?<![.{])\broutes?\b|\bways? (?:through|that breaks off|of its own|meet)\b|\b(?:every|each|longest|another|\d+|\{count\}) ways?\b(?! (?:to|of)\b)|(?:条|的|那条|这条)路(?![线由上径边口过])|走法|换作是你|写一个你的结局|你的版本|[Mm]ake your version|[Yy]our own version|haven't seen begins/;
  const strings = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;
  const seen = (text) => /[\u4e00-\u9fff]|[A-Za-z]{2,} [A-Za-z]/.test(text); // a sentence, and no name of a field
  const found = [
    ...code.flatMap((file) =>
      (
        readFileSync(file, 'utf8')
          .replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '')
          .match(strings) ?? []
      )
        .filter(seen)
        .map((text) => [file, text]),
    ),
    ...plain.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((text) => [file, text]),
    ),
  ]
    .filter(([, text]) => GONE.test(text))
    .map(([file, text]) => `${file.slice(root.length)}: …${text.slice(Math.max(0, GONE.exec(text).index - 40)).slice(0, 110)}`);
  assert.deepEqual(found, []);
  const door = /\| ([^|]+) \| ([^|]+) \| `door` \|/.exec(read('WORDS.md'));
  for (const [n, tag] of ['en', 'zh'].entries())
    assert.equal(JSON.parse(readFileSync(join(root, `plugins/story/player/words/${tag}.json`), 'utf8')).door, door[n + 1]);
});
test("the paper for people who change the code counts the changed places in OpenFilm's files as they are", () => {
  const places = /(\d+) places in \d+ files/.exec(read('../pominis/CHANGES.md'))[1];
  assert.match(read('../pominis/README.md'), new RegExp(`the ${places} places we changed`));
});
