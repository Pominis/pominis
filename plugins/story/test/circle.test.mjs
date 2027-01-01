/**
 * The whole circle, once by the Studio's file and once by the kit's: a story is made, leaves, lies on a page, somebody who has nothing but the file
 * and the kit writes an ending to it, and that comes home, into the right story with the right name. And that one story is one story everywhere.
 * Needs ffmpeg and the built kit (pominis/build.sh story).   pominis/dev/test.sh rules
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { keptPlace, keepPlace, readPackage } from './parts.mjs';
import { fromFile, openStory } from '../core.mjs';
import { keepMaker, maker, numbered } from '../leave.mjs';
import { offline, writeZip } from '../pack/offline.mjs';
import { pack } from '../pack/pack.mjs';
import { OUTLINE, STORY, agree, parse, save } from '../plan.mjs';
import { bringBack, takeIn, versionIn } from '../share.mjs';

const KIT = fileURLToPath(new URL('../../../story-kit/kit.mjs', import.meta.url));
const kit = (...words) => execFileSync(process.execPath, [KIT, ...words], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const home = process.env.OPENFILM_HOME;
let box;
const readJson = async (...at) => JSON.parse(await readFile(join(...at), 'utf8'));
const writeJson = async (value, ...at) => {
  await mkdir(dirname(join(...at)), { recursive: true });
  await writeFile(join(...at), JSON.stringify(value, null, 1));
};
const storyOf = async (root) => openStory(await readJson(root, STORY)).story;
const paint = (file, color) =>
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${color}:s=360x640:d=0.1`, '-frames:v', '1', file]);

/** Ada says yes to an outline, the scenes are written, everybody is drawn: a project as the Studio leaves it. */
async function made(name, truth) {
  const root = join(box, name);
  for (const folder of ['assets/image', 'story']) await mkdir(join(root, folder), { recursive: true });
  await writeJson(
    {
      title: 'The door',
      language: 'en',
      aspect: '9:16',
      premise: 'Somebody knocks, and nobody was asked.',
      truth,
      people: [
        { name: 'Ada', you: true, about: 'Wants the door to stay shut.' },
        { name: 'The old man', about: 'Wants to be let in once more.' },
      ],
      start: 's1',
      nodes: {
        s1: { kind: 'scene', title: 'The hall', what: 'A knock.', next: 'c1' },
        c1: { kind: 'choice', title: 'The lamp', prompt: 'Who is it?', options: [{ id: 'a', label: 'Stay quiet', to: 's2' }] },
        s2: { kind: 'scene', title: 'Quiet', what: 'It stops.', next: 'e1' },
        e1: { kind: 'ending', title: 'Next year', what: 'He comes again.' },
      },
    },
    root,
    OUTLINE,
  );
  await agreed(root);
  const story = await storyOf(root);
  Object.assign(story.nodes.s1, { text: '(A lamp. Three knocks.)\nAda: Who is there?' });
  Object.assign(story.nodes.s2, { text: '(The knocking stops.)\nThe old man: Next year, then.' });
  for (const [n, id] of ['s1', 's2'].entries()) {
    paint(join(root, `assets/image/${id}.png`), ['navy', 'gray'][n]);
    story.studio.clips[id] = { pictures: [{ item: `assets/image/${id}.png` }] };
  }
  await save(root, STORY, story);
  const looks = [
    ['Ada', 'person', 'maroon'],
    ['The old man', 'person', 'olive'],
    ['The hall', 'place', 'teal'],
  ];
  for (const [n, [, , color]] of looks.entries()) paint(join(root, `assets/image/look-${n}.png`), color);
  await writeJson(
    {
      style: 'Lamplight, long shadows.',
      looks: looks.map(([who, kind]) => ({ name: who, kind, look: `${who}, as one sees them in the lamplight.` })),
    },
    root,
    'story/looks.json',
  );
  await writeJson(
    {
      people: Object.fromEntries(looks.map(([who], n) => [who, { picture: `assets/image/look-${n}.png`, agreed: true, earlier: [] }])),
      voices: { en: { Ada: { via: 'openrouter', id: 'Kore', name: 'Kore', gender: 'f', age: '', agreed: true } } },
    },
    root,
    'story/cast.json',
  );
  return root;
}
/** The outline is agreed to as the page does it, whatever a check would still like to have better. */
async function agreed(root) {
  if ((await agree(root)).ok) return;
  const { storyOf: draft } = await import('../plan.mjs');
  await save(root, STORY, draft(parse(await readFile(join(root, OUTLINE), 'utf8'))));
}
const LEAVES = {
  async studio(root, zip) {
    const gone = await pack({ root, story: await storyOf(root), me: await maker(), keep: join(root, 'keep') });
    await writeZip(zip, await offline(gone));
  },
  async kit(root, zip) {
    kit('pack', root, zip);
  },
};
/** Bo: no Studio, nothing of ours but the kit; he changes the file as section 9 of the format says. */
async function bo(zip, to, change = () => {}) {
  execFileSync('/usr/bin/unzip', ['-q', zip, '-d', to]);
  const [top] = await readdir(to);
  const folder = join(to, top, 'episode');
  const { storyId, files: _files, ...story } = await readJson(folder, 'manifest.json');
  const { notes } = story;
  const old = notes.cast.find((one) => one.name === 'The old man');
  paint(join(folder, 'images/lamp.png'), 'gold');
  story.nodes.c1.options.push({ id: 'b', label: 'Light the lamp and open', to: 'bo1' });
  story.nodes.bo1 = { kind: 'scene', title: 'The lamp', text: `(Light falls on him.)\n${old.name}: You kept it.`, next: 'bo2' };
  story.nodes.bo2 = { kind: 'ending', title: 'He comes in', summary: notes.truth };
  story.pictures.bo1 = [{ file: old.picture }, { file: 'images/lamp.png', from: 2 }];
  story.parents = [...(story.parents ?? []), { storyId, title: story.episode.title, author: story.credits.author, options: ['c1.b'] }];
  story.credits = { ...story.credits, author: 'Bo' };
  change(story);
  await writeJson(story, folder, 'manifest.json');
  const out = `${to}.zip`;
  kit('check', folder);
  kit('pack', folder, out);
  return { out, storyId: (await readJson(folder, 'manifest.json')).storyId };
}

before(async () => {
  box = await mkdtemp(join(tmpdir(), 'circle-'));
  process.env.OPENFILM_HOME = join(box, 'settings');
  await keepMaker({ name: 'Ada', remix: true });
});
after(async () => {
  if (home === undefined) delete process.env.OPENFILM_HOME;
  else process.env.OPENFILM_HOME = home;
  await rm(box, { recursive: true, force: true });
});

for (const [how, leave] of Object.entries(LEAVES))
  test(`the circle by the ${how}'s file: an ending somebody wrote with the kit alone comes home to the right one of two stories called "The door"`, async () => {
    const hers = await made(`${how}-hers`, 'He lived here once.');
    const other = await made(`${how}-other`, 'He is a thief.');
    const file = await readJson(hers, STORY);
    assert.deepEqual([file.format, file.formatVersion], ['interactive-story', 1]);
    assert.match(file.storyId, /^[a-z2-7]{10}$/, 'from the first day');
    assert.notEqual(file.storyId, (await readJson(other, STORY)).storyId, 'the title makes no story');

    const zip = join(box, `${how}.zip`);
    await leave(hers, zip);
    const { out, storyId } = await bo(zip, join(box, `${how}-bo`));
    assert.notEqual(storyId, file.storyId, 'his is a story of its own');

    const projects = async () => [other, hers].map((path) => ({ id: path, path }));
    const { version } = await versionIn(out, storyOf, projects);
    assert.deepEqual([version.project.id, version.by, version.wrong], [hers, ['Bo'], null]);
    assert.deepEqual(version.ways, [
      { choice: 'The lamp', label: 'Light the lamp and open', scenes: 1, endings: ['He comes in'], there: false },
    ]);
    const first = await takeIn(out, hers, storyOf, async () => {});
    assert.deepEqual(first, { choice: 'c1', option: 'b', scene: 'bo1' });
    const now = await storyOf(hers);
    assert.deepEqual([now.nodes.bo2.author, now.nodes.bo2.summary], ['Bo', 'He lived here once.']);
    assert.equal(now.studio.clips.bo1.pictures.length, 2);
    assert.equal((await readJson(hers, STORY)).storyId, file.storyId, 'and it is still the same story');

    // the next version, on the page: whoever stopped in the first one goes on
    const next = join(box, `${how}-next`);
    await cp(hers, next, { recursive: true });
    const again = await pack({ root: next, story: await storyOf(next), me: await maker(), keep: join(next, 'keep') });
    assert.deepEqual([again.manifest.storyId, again.manifest.credits.author], [file.storyId, 'Ada']);
  });

test('an ending written with the skill alone, to a story of the Studio, comes home into it; one to a story in words, too', async () => {
  const skill = fileURLToPath(new URL('../../../skills/pominis-story/scripts/kit.mjs', import.meta.url));
  const by = (...words) => execFileSync(process.execPath, [skill, ...words], { encoding: 'utf8', cwd: box });
  const hers = await made('skill-hers', 'He lived here once.');
  await LEAVES.studio(hers, join(box, 'skill.zip'));
  const plain = join(box, 'skill-words');
  await mkdir(join(plain, 'story'), { recursive: true });
  const { pictures: _none, ...words } = await readJson(hers, STORY);
  await writeJson({ ...words, storyId: 'inwords123', x: { studio: { clips: {} } } }, plain, STORY);
  await writeJson({ ...words, storyId: 'inwords123', x: undefined, credits: { author: 'Ada', remix: true } }, box, 'sent/story.json');
  by('pack', 'sent', 'sent.html');

  for (const [file, home] of [
    ['skill.zip', hers],
    ['sent.html', plain],
  ]) {
    const mine = `bo of ${file}`;
    const told = by('ending', file, mine);
    assert.match(told, /c1 asks: Who is it\?/);
    const story = await readJson(box, mine, 'story.json');
    story.nodes.c1.options.push({ id: 'b', label: 'Open', to: 'n1' });
    story.nodes.n1 = { kind: 'scene', title: 'Open', text: 'The old man: You kept it.', next: 'n2' };
    story.nodes.n2 = { kind: 'ending', title: 'He comes in', summary: 'He knows where the cups are.' };
    if (file === 'skill.zip') {
      assert.match(told, /THE TRUTH BEHIND IT.* He lived here once\./);
      const face = /^- The old man: .*\((images\/\S+)\)$/m.exec(told)[1];
      story.pictures.n1 = [{ file: face }];
    }
    story.credits.author = 'Bo';
    await writeJson(story, box, mine, 'story.json');
    by('check', mine);
    const out = /^(.*\.zip): /m.exec(by('pack', mine, `${mine}.zip`))[1];
    const { version } = await versionIn(join(box, out), storyOf, async () => [{ id: home, path: home }]);
    assert.deepEqual([version.project.id, version.by, version.ways[0].endings, version.wrong], [home, ['Bo'], ['He comes in'], null]);
    assert.deepEqual(await takeIn(join(box, out), home, storyOf, async () => {}), { choice: 'c1', option: 'b', scene: 'n1' });
    const now = await storyOf(home);
    assert.deepEqual([now.nodes.n2.author, now.studio.clips.n1?.pictures?.length], ['Bo', file === 'skill.zip' ? 1 : undefined]);
  }
});

test('where a viewer stopped survives a new version, and is no other story of that name; whichever of the two has packed it', async () => {
  const hers = await made('place', 'x');
  const kept = new Map();
  const storage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value),
    removeItem: (key) => kept.delete(key),
  };
  const read = async (leave, name) => {
    const zip = join(box, `${name}.zip`);
    await leave(hers, zip);
    const to = join(box, name);
    execFileSync('/usr/bin/unzip', ['-q', zip, '-d', to]);
    const manifest = await readJson(to, (await readdir(to))[0], 'episode/manifest.json');
    return readPackage(manifest, manifest.storyId, new URL('https://example.org/door/manifest.json'), {});
  };
  const one = await read(LEAVES.studio, 'place-1');
  keepPlace(storage, one.storyId, { node: 's2', picks: ['a'], played: 9 }, 'en');
  const story = await storyOf(hers);
  story.episode.title = 'The door, once more';
  await save(hers, STORY, story);
  const two = await read(LEAVES.kit, 'place-2');
  assert.deepEqual(keptPlace(storage, two.storyId, two.story, {}), { node: 's2', picks: ['a'], played: 9 });
  const other = await numbered(await mkdtemp(join(box, 'none-')), { ...story, storyId: undefined });
  assert.equal(keptPlace(storage, other.storyId, two.story, {}), null);
});

test('one file: the kit reads what the Studio writes, the Studio opens a plain story.json, with its ending for a story made here, too', async () => {
  const hers = await made('file', 'He lived here once.');
  const alone = join(box, 'alone/story.json');
  await mkdir(dirname(alone));
  await cp(join(hers, STORY), alone);
  assert.match(kit('check', alone), /The door: 2 scenes, 1 choice, 1 ending, 1 path/);
  const before = fromFile(await readJson(alone));
  await writeJson(before, box, 'before/story.json');
  assert.match(kit('check', join(box, 'before/story.json')), /2 scenes/, 'and as it was written until 23 December 2026');

  const brought = async (file) => {
    const root = await mkdtemp(join(box, 'brought-'));
    const said = await bringBack(file, async () => ({ id: 'p', path: root }));
    return { root, said, story: await storyOf(root) };
  };
  const door = join(box, 'plain/story.json');
  await mkdir(dirname(door));
  await cp(fileURLToPath(new URL('../../../story-kit/examples/the-door/story.json', import.meta.url)), door);
  const plain = await brought(door);
  assert.deepEqual([plain.said.title, plain.said.bare, Object.keys(plain.story.studio.clips)], ['The door', undefined, []]);
  assert.match(plain.story.storyId, /^[a-z2-7]{10}$/);
  assert.deepEqual(plain.story.nodes, (await readJson(door)).nodes);
  const hidden = await brought(alone);
  assert.equal(hidden.said.bare, true, 'its pictures are files of a project, and did not come along');
  assert.equal(hidden.story.storyId, before.storyId);

  // an ending in words alone, sent as the one file it is
  const { x: _x, ...bos } = await readJson(alone);
  bos.nodes.c1.options.push({ id: 'b', label: 'Open', to: 'bo1' });
  bos.nodes.bo1 = { kind: 'ending', title: 'Nobody' };
  bos.parents = [{ storyId: bos.storyId, title: 'The door', author: 'Ada', options: ['c1.b'] }];
  bos.credits = { author: 'Bo', remix: true };
  for (const storyId of [undefined, bos.storyId]) {
    // also when he has forgotten to take hers out
    await writeJson({ ...bos, storyId }, box, 'bos.json');
    const { version } = await versionIn(join(box, 'bos.json'), storyOf, async () => [{ id: 'hers', path: hers }]);
    assert.deepEqual([version.project.id, version.by, version.ways[0].endings], ['hers', ['Bo'], ['Nobody']]);
  }
  assert.deepEqual(await takeIn(join(box, 'bos.json'), hers, storyOf, async () => {}), { choice: 'c1', option: 'b', scene: 'bo1' });
  assert.equal((await storyOf(hers)).nodes.bo1.author, 'Bo');
});

test('a plain file that is none, a newer one and a broken one are refused by their own reasons', async () => {
  const refused = async (text) => {
    await writeFile(join(box, 'odd.json'), text);
    return bringBack(join(box, 'odd.json'), async () => assert.fail('nothing is begun')).then(
      () => 'opened',
      (error) => error.code,
    );
  };
  const door = await readJson(fileURLToPath(new URL('../../../story-kit/examples/the-door/story.json', import.meta.url)));
  assert.equal(await refused('hello'), 'no_zip');
  assert.equal(await refused('{ "name": "x" }'), 'no_story');
  assert.equal(await refused(JSON.stringify({ ...door, formatVersion: 2 })), 'newer');
  assert.equal(await refused(JSON.stringify({ ...door, nodes: [] })), 'damaged');
});

test('a story keeps its number: found in the note of its last sharing, given once, and never that of a story it was made from', async () => {
  const root = await mkdtemp(join(box, 'number-'));
  const story = { format: 'pominis.story', formatVersion: 3, episode: { title: 'The door' } };
  await writeJson({ storyId: 'n7vl522rv6', file: '/x.zip' }, root, '.openfilm/share.json');
  assert.equal((await numbered(root, story)).storyId, 'n7vl522rv6', 'an old one, as others know it');
  assert.deepEqual(await readJson(root, '.openfilm/share.json'), { storyId: 'n7vl522rv6', file: '/x.zip' });
  assert.equal((await numbered(root, { ...story, storyId: 'hasone' })).storyId, 'hasone');
  const child = { ...story, storyId: 'n7vl522rv6', parents: [{ storyId: 'n7vl522rv6', title: 'The door' }] };
  const own = (await numbered(root, child)).storyId;
  assert.match(own, /^(?!n7vl522rv6)[a-z2-7]{10}$/);
  assert.equal((await numbered(root, child)).storyId, own, 'the same one the next time');
});
