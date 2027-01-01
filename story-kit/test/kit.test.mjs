/** The kit alone: Node and this folder, nothing else. `node --test story-kit/test/kit.test.mjs`. The fixtures are for your player or checker, too (fixtures/README.md). */
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  captionOrder,
  checkShape,
  inLanguage,
  packageGaps,
  pickText,
  toldIn,
  unknownSpeakers,
  upgradeManifest,
  walkStory,
  weigh,
} from '../core.mjs';
import { completed } from '../src/complete.mjs';
import { agrees, ask } from '../fixtures/run.mjs';
import { playCase, playStory } from './clock.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => JSON.parse(readFileSync(join(kit, name), 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'kit-'));
after(() => {
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    if (process.platform !== 'win32') throw error; // Windows holds a folder a program has just stood in
  }
});
const run = async (...words) => {
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [join(kit, 'kit.mjs'), ...words], { cwd: work });
    return { code: 0, said: stdout + stderr };
  } catch (error) {
    return { code: error.code, said: error.stdout + error.stderr };
  }
};
const brief = (findings) => findings.map((one) => [one.code, one.place]);

// ---------------------------------------------------------------- the fixtures

const HEAD = {
  format: read('examples/the-door/story.json').format,
  formatVersion: 1,
  episode: { title: 'T', aspect: '9:16' },
  languages: { default: 'en' },
};
for (const one of [...read('fixtures/cases.json').cases, ...read('fixtures/stories.json').cases])
  test(`plays: ${one.name}`, () => {
    const story = { ...HEAD, ...one.story };
    assert.deepEqual(brief(checkShape(story)), []);
    const { findings } = walkStory(story, one.limit);
    assert.deepEqual(brief(findings), one.findings, one.why);
    const { choices } = weigh(story, Object.fromEntries(Object.entries(one.seconds).map(([id, seconds]) => [id, { seconds }])));
    if (one.weighs) assert.deepEqual(choices, one.weighs, one.why);
    if (one.limit === undefined)
      assert.deepEqual(
        choices.filter((choice) => choice.same).map((choice) => choice.node),
        findings.flatMap(({ code, node }) => (code === 'same_either_way' ? [node] : [])),
      );
    one.plays.forEach((play, n) => {
      const got = playCase(story, one, play);
      const about = `play ${n + 1}: ${play.about ?? one.why}`;
      for (const what of ['events', 'shows', 'sounds', 'moves', 'reads', 'music', 'remarks', 'under', 'last'])
        if (play[what] !== undefined)
          assert.ok(
            agrees(what, got[what], play[what]),
            `${about}\n${what}: ${JSON.stringify(got[what])}\nnot: ${JSON.stringify(play[what])}`,
          );
    });
  });

for (const { name, why, language, text, said, guessed } of read('fixtures/speakers.json').cases)
  test(`who speaks: ${name}`, () => {
    for (const [how, { people, lines, unknown }] of Object.entries({ said, guessed }).filter(([, one]) => one)) {
      const about = `${how}: ${why}`;
      const nodes = { s1: { kind: 'scene', text, next: 'e1' }, e1: { kind: 'ending', title: 'One' } };
      const story = { ...HEAD, languages: { default: language }, ...(people && { people }), start: 's1', nodes };
      assert.deepEqual(checkShape(story), []);
      const asked = unknownSpeakers(story);
      assert.deepEqual(
        asked.map((one) => one.params.name),
        unknown,
        about,
      );
      if (asked.length) assert.deepEqual(unknownSpeakers(patched(story, asked[0].fix)), [], 'the list it proposes answers all of them');
      const on = lines.map((_, at) => ({ at: at + 1, continue: true }));
      const { shows } = playStory(story, {}, on, { language, pictures: { s1: [{ from: 1, url: '1' }] } });
      assert.deepEqual(
        shows.map(([, , , who, words]) => [who, words]),
        lines,
        about,
      );
    }
  });

test('one story in thirteen languages: nothing is wrong with it, and in each of them the same people say the same lines', () => {
  const story = read('fixtures/languages.json');
  assert.equal(story.languages.text.length, 13);
  assert.deepEqual([...checkShape(story), ...walkStory(story).findings, ...packageGaps(story), ...unknownSpeakers(story)], []);
  const [father, lee, woman] = story.people.map((one) => one.name);
  for (const language of story.languages.text) {
    const on = Array.from({ length: 6 }, (_, at) => ({ at: at + 1, continue: true }));
    const pictures = { s1: [{ from: 1, url: '1' }], s2: [{ from: 1, url: '1' }] };
    const { shows } = playStory(story, {}, on, { language, pictures });
    const who = shows.map(([, , , name]) => name.replace(/ ?[(\uff08].*$/, ''));
    assert.deepEqual(who, ['', father[language], lee[language], woman[language], '', lee[language]], language);
  }
});

function patched(doc, steps) {
  const root = { doc: structuredClone(doc) };
  for (const { op, path, value } of steps) {
    const parts = ['doc', ...path.split('/').slice(1)].map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
    const last = parts.pop();
    const parent = parts.reduce((at, part) => at[part], root);
    if (!Array.isArray(parent)) {
      if (op === 'remove') delete parent[last];
      else parent[last] = structuredClone(value);
    } else if (op === 'remove') parent.splice(Number(last), 1);
    else parent.splice(last === '-' ? parent.length : Number(last), op === 'replace' ? 1 : 0, structuredClone(value));
  }
  return root.doc;
}
const shapes = read('fixtures/shape.json');
for (const one of shapes.cases)
  test(`shape: ${one.name}`, () => {
    const story = patched(shapes.story, one.changes);
    const options = { published: !one.draft, bytes: one.bytes };
    const findings = checkShape(story, options);
    assert.deepEqual(brief(findings), one.findings);
    assert.ok(!one.fix || findings.every((found) => found.fix));
    for (const found of findings)
      if (found.fix)
        assert.ok(
          !brief(checkShape(patched(story, found.fix), options)).some(([code, place]) => code === found.code && place === found.place),
          `the fix of ${found.code}`,
        );
  });
const readers = read('fixtures/readers.json');
for (const { name, languages, reads, gets } of readers.story)
  test(`which language: ${name}`, () => assert.equal(toldIn({ ...HEAD, languages, nodes: {} }, reads), gets));
for (const { name, text, default: own, language, gets } of readers.text)
  test(`which language of a text: ${name}`, () => assert.equal(pickText(text, own, language), gets));
for (const { name, has, default: own, chosen, gets } of readers.captions)
  test(`which captions: ${name}`, () => {
    const files = Object.fromEntries(has.map((tag) => [tag, tag]));
    assert.equal(inLanguage({ s1: files }, chosen, captionOrder(has, own)).s1 ?? null, gets);
  });
for (const { name, was, is } of read('fixtures/older.json').cases)
  test(`a file from before 24 December 2026: ${name}`, () => {
    assert.deepEqual(upgradeManifest({ ...HEAD, ...was }), { ...HEAD, ...is });
    assert.deepEqual(upgradeManifest({ ...HEAD, ...is }), { ...HEAD, ...is }, 'and one of today stays as it is');
  });
test('another program can ask itself all of this: ours by the same questions, and a second player, in Python, written from the text alone', async (t) => {
  const programs = [[process.execPath, join(kit, 'test/program.mjs')]];
  const python = await promisify(execFile)('python3', ['--version']).then(
    ({ stdout }) => /3\.(\d+)/.exec(stdout)?.[1] >= 9,
    () => false,
  );
  if (python) programs.push(['python3', join(kit, 'examples/another-player/player.py')]);
  else t.diagnostic('no Python 3.9 here: the second player was not asked');
  for (const program of programs) {
    const { parts, wrong } = await ask(program);
    assert.deepEqual(wrong, [], program.join(' '));
    assert.deepEqual([parts.rules.left, parts.words.left, parts.later.left], [0, 0, 0]);
  }
  assert.match((await ask([process.execPath, '-e', '']).catch((error) => error)).message, /has ended/);
});
test('a text in several languages: the exact tag, the same primary language, the default', () => {
  const text = { en: 'Rain', 'zh-Hans': '雨', 'zh-Hant': '雨（繁）' };
  assert.deepEqual(
    ['zh-Hant', 'zh-CN', 'en-GB', 'ja', undefined].map((language) => pickText(text, 'en', language)),
    ['雨（繁）', '雨', 'Rain', 'Rain', 'Rain'],
  );
});

// ---------------------------------------------------------------- the three commands

const door = join(work, 'door');
cpSync(join(kit, 'examples/the-door'), door, { recursive: true });
const file = join(door, 'story.json');
const text = readFileSync(file, 'utf8');
test('check: a good story, one that leads nowhere with its line, one that is no JSON, nothing at all', async () => {
  const good = await run('check', 'door');
  assert.equal(good.code, 0, good.said);
  assert.match(good.said, /3 scenes, 1 choice, 3 endings, 3 paths/);
  writeFileSync(join(work, 'wrong.json'), text.replace('"next": "ask"', '"next": "aks"'));
  const wrong = await run('check', 'wrong.json');
  assert.equal(wrong.code, 1);
  assert.match(wrong.said, new RegExp(`line ${text.slice(0, text.indexOf('"next": "ask"')).split('\n').length}  This leads to “aks”`));
  const machine = JSON.parse((await run('check', 'wrong.json', '--json')).said);
  assert.ok(machine.findings[0].params, 'and with its values, for whoever says it in other words');
  assert.deepEqual(brief(machine.findings), [['shape_link_unknown', '/nodes/hall/next']]);
  writeFileSync(join(work, 'half.json'), text.slice(0, 400));
  assert.match((await run('check', 'half.json')).said, /not JSON yet.*line \d+/);
  assert.match((await run('check', 'nobody')).said, /no such file/);
});
test('check: a story that is newer than it, a name that stands twice, a mark before the first letter, and somebody who mistyped a name', async () => {
  const kept = { ...JSON.parse(text), chapters: [1], nodes: { ...JSON.parse(text).nodes } };
  kept.nodes.hall = { ...kept.nodes.hall, mood: 'wet' };
  writeFileSync(join(work, 'newer.json'), JSON.stringify(kept));
  const newer = await run('check', 'newer.json');
  assert.equal(newer.code, 0, 'a field it does not know stops nobody');
  assert.match(newer.said, /warning.*`chapters`.*[^]*warning.*`mood`/);
  assert.equal((await run('check', 'newer.json', '--strict')).code, 1);
  assert.equal((await run('pack', 'newer.json', 'newer')).code, 0);
  const packed = JSON.parse(readFileSync(join(work, 'newer/episode/manifest.json'), 'utf8'));
  assert.deepEqual([packed.chapters, packed.nodes.hall.mood], [[1], 'wet'], 'and it goes along');
  writeFileSync(join(work, 'later.json'), text.replace('"formatVersion": 1', '"formatVersion": 2'));
  assert.match((await run('check', 'later.json')).said, /version 2 of the format; this kit reads version 1/);
  writeFileSync(join(work, 'twice.json'), text.replace('"nodes": {', '"nodes": { "ask": { "kind": "ending", "title": "Lost" },'));
  const twice = await run('check', 'twice.json', '--json');
  assert.equal(twice.code, 1);
  const lineOf = (words) => text.slice(0, text.indexOf(words)).split('\n').length;
  const [one, ...more] = JSON.parse(twice.said).findings;
  assert.deepEqual(
    [one.code, one.place, one.line, one.params.first, more],
    ['shape_name_twice', '/nodes/ask', lineOf('"ask": {'), lineOf('"nodes"'), []],
  );
  writeFileSync(join(work, 'marked.json'), `\ufeff${text}`);
  assert.equal((await run('check', 'marked.json')).code, 0);
  writeFileSync(join(work, 'wide.json'), Buffer.from(`\ufeff${text}`, 'utf16le'));
  assert.match((await run('check', 'wide.json')).said, /UTF-16/);
  for (const [name, language] of [
    ['GUIDE.md', 'en'],
    ['GUIDE.zh-CN.md', 'zh'],
  ]) {
    const [shown] = /^.*“aks”.*$/m.exec(readFileSync(join(kit, name), 'utf8'));
    assert.ok(
      (await run('check', 'wrong.json', '--lang', language)).said.split('\n').includes(shown),
      `${name} shows what it says: ${shown}`,
    );
  }
});
test('check --json answers in JSON whatever it is given; a word that is no option is refused, and the exit code says which of the two it was', async () => {
  for (const path of ['nobody.json', 'half.json']) {
    const { code, said } = await run('check', path, '--json');
    assert.equal(code, 1);
    assert.deepEqual(brief(JSON.parse(said).findings), [['unreadable', '']]);
  }
  assert.equal((await run('check', 'door', '--jsn')).code, 2);
  assert.equal((await run('chekc', 'door')).code, 2);
  assert.match((await run('--version')).said, /^pominis-story \d+\.\d+\.\d+, format version 1$/m);
});
test('check: a thousand scenes are looked at in seconds, and of a story that is too large for all of it nobody says that every path ends', async () => {
  const story = (scenes, values) => {
    const nodes = { e1: { kind: 'ending', title: 'One' }, e2: { kind: 'ending', title: 'Two' } };
    const variables = Object.fromEntries(values.map((id) => [id, { type: 'int', initial: 0, min: 0, max: 40 }]));
    for (let n = 0; n < scenes; n += 1) {
      const more = values.length ? { do: [{ add: values[n % values.length], by: 1 }] } : {};
      nodes[`s${n}`] = { kind: 'scene', text: `Rain, ${n}.`, next: `c${n}` };
      const to = [n + 1, n + 2].map((next) => (next < scenes ? `s${next}` : values.length ? 'b1' : 'e1'));
      nodes[`c${n}`] = { kind: 'choice', options: to.map((next, at) => ({ id: 'ab'[at], label: 'On', to: next, ...(at === 0 && more) })) };
    }
    if (values.length)
      nodes.b1 = { kind: 'branch', cases: values.map((id) => ({ if: { var: id, is: '>', value: 30 }, to: 'e2' })), else: 'e1' };
    return JSON.stringify({ ...HEAD, start: 's0', variables, nodes });
  };
  writeFileSync(join(work, 'thousand.json'), story(990, []));
  const began = Date.now();
  const thousand = await run('check', 'thousand.json');
  assert.match(thousand.said, /990 scenes[^]*Every path through it reaches an ending/);
  assert.ok(Date.now() - began < 20_000, `${Date.now() - began} ms`);
  const { findings } = walkStory(JSON.parse(story(300, ['v1', 'v2', 'v3'])), 500);
  assert.deepEqual(findings.at(-1).code, 'not_fully_checked');
  writeFileSync(
    join(work, 'wide-one.json'),
    story(
      990,
      Array.from({ length: 9 }, (_, n) => `v${n}`),
    ),
  );
  assert.match((await run('check', 'wide-one.json')).said, /So far as it was looked at/);
});
test('pack: the episodes of a series in one folder, each leading to the next; what a viewer would stumble over is said', async () => {
  const at = join(kit, 'examples/harbour');
  const made = await run('pack', join(at, '1'), join(at, '2'), '--out', 'harbour');
  assert.equal(made.code, 0, made.said);
  const page = (name) => {
    const window = {};
    new Function('window', readFileSync(join(work, 'harbour', name), 'utf8'))(window);
    return window.pominisEpisode;
  };
  assert.deepEqual(page('player/episode.js').beside, { harbour2: 'episode-2/index.html' });
  assert.deepEqual(page('episode-2/player/episode.js').beside, { harbour1: '../index.html' });
  assert.ok(existsSync(join(work, 'harbour/episode-2/player/LICENSES.txt')));
  const second = JSON.parse(readFileSync(join(at, '2/story.json'), 'utf8'));
  const first = {
    ...second,
    storyId: 'before1',
    pictures: undefined,
    cover: undefined,
    episode: { title: 'Before', aspect: '9:16', number: 1 },
  };
  mkdirSync(join(work, 'before'), { recursive: true });
  writeFileSync(join(work, 'before/story.json'), JSON.stringify(first));
  const short = await run('pack', 'before', join(at, '2'), '--out', 'short');
  assert.match(short.said, /Nobody gets on from “Before”[^]*put "next": "harbour2"[^]*takes `trust`[^]*takes `jon`/);
  assert.equal(JSON.parse(readFileSync(join(work, 'short/episode/manifest.json'), 'utf8')).episode.next, 'harbour2');
  assert.match((await run('pack', 'door', join(at, '2'), '--out', 'x')).said, /has no `series`/);
});
test('check: a file that is not there, and one that is not what its name says', async () => {
  const story = JSON.parse(text);
  story.pictures = { hall: [{ file: 'images/hall.jpg' }, { file: 'images/knock.png', from: 2 }] };
  cpSync(join(kit, 'examples/the-door'), join(work, 'files'), { recursive: true });
  writeFileSync(join(work, 'files/story.json'), JSON.stringify(story));
  cpSync(join(kit, 'package.json'), join(work, 'files/images/knock.png'), { recursive: true });
  const { code, said } = await run('check', 'files');
  assert.equal(code, 1);
  assert.match(said, /images\/hall\.jpg is not there/);
  assert.match(said, /images\/knock\.png is not a PNG/);
});
test('pack: a ZIP and a folder with the same in them, checked again; a changed file is noticed; an unplayable story is not packed', async () => {
  const made = await run('pack', 'door', 'door.zip');
  assert.equal(made.code, 0, made.said);
  assert.equal((await run('check', 'door.zip')).code, 0);
  assert.equal((await run('pack', 'door', 'site/door')).code, 0);
  const manifest = JSON.parse(readFileSync(join(work, 'site/door/episode/manifest.json'), 'utf8'));
  assert.match(manifest.storyId, /^[a-z0-9]{4,64}$/);
  assert.deepEqual(manifest.files, []);
  assert.match(readFileSync(join(work, 'site/door/index.html'), 'utf8'), /player\/episode\.js/);
  const again = await run('pack', 'door.zip', 'again');
  assert.equal(again.code, 0, again.said);
  assert.deepEqual(JSON.parse(readFileSync(join(work, 'again/episode/manifest.json'), 'utf8')), manifest);
  assert.match((await run('pack', 'wrong.json', 'x.zip')).said, /Nothing was packed/);
  const story = { ...JSON.parse(text), pictures: { hall: [{ file: 'images/hall.jpg' }] } };
  mkdirSync(join(work, 'one/images'), { recursive: true });
  writeFileSync(join(work, 'one/story.json'), JSON.stringify(story));
  writeFileSync(join(work, 'one/images/hall.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9, ...Buffer.alloc(20)]));
  assert.equal((await run('pack', 'one', 'two')).code, 0);
  assert.equal((await run('check', 'two')).code, 0);
  writeFileSync(join(work, 'two/episode/images/hall.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9, ...Buffer.alloc(21)]));
  assert.match((await run('check', 'two')).said, /hall\.jpg has changed/);
});
test('new: a small story to begin with, in English or Chinese, that passes, is packed, and says where its schema lies; never where something is already', async () => {
  for (const [language, title, tag] of [
    ['en', 'My story', 'en'],
    ['zh', '我的故事', 'zh-CN'],
  ]) {
    const { code, said } = await run('new', `new-${language}`, '--lang', language);
    assert.equal(code, 0, said);
    const story = JSON.parse(readFileSync(join(work, `new-${language}/story.json`), 'utf8'));
    assert.deepEqual([story.episode.title, story.languages.default], [title, tag]);
    const { $id } = read('story.schema.json');
    assert.equal(story.$schema, $id.includes('<') ? undefined : $id);
    assert.doesNotMatch((await run('check', `new-${language}`)).said, /warning|error|\?\?/);
    assert.equal((await run('pack', `new-${language}`, `new-${language}.html`)).code, 0);
  }
  const again = await run('new', 'new-en');
  assert.deepEqual([again.code, /not empty: name a new folder/.test(again.said)], [1, true]);
  assert.equal((await run('new')).code, 2, 'without a folder it says what there is');
});
test('pack: whoever has the page has the story, also where its words look like the end of a script', async () => {
  const text = 'He typed </script> and <!-- nothing.\nThen “quotes”, \\ and \u2028.';
  const nodes = { s1: { kind: 'scene', text, next: 'e1' }, e1: { kind: 'ending', title: 'End' } };
  writeFileSync(join(work, 'signs.json'), JSON.stringify({ ...HEAD, start: 's1', nodes }));
  assert.equal((await run('pack', 'signs.json', 'signs.html')).code, 0);
  assert.equal((await run('check', 'signs.html')).code, 0);
  assert.equal((await run('ending', 'signs.html', 'signs-mine')).code, 1, 'nobody has said that one may');
  const page = readFileSync(join(work, 'signs.html'), 'utf8');
  const { manifest } = JSON.parse(/window\.pominisEpisode=(\{.*\});\n/.exec(page)[1]);
  assert.equal(JSON.parse(manifest).nodes.s1.text, text);
});
test('pack: a story gets its storyId once, in its own file, whatever its title is; the examples have none, so that a copy of one is a story of its own', async () => {
  assert.equal(JSON.parse(readFileSync(join(kit, 'examples/the-door/story.json'), 'utf8')).storyId, undefined);
  const ids = [];
  for (const name of ['ada', 'bo']) {
    cpSync(join(kit, 'examples/the-door'), join(work, name), { recursive: true });
    const first = await run('pack', name, `${name}-1`);
    assert.match(first.said, /now has a storyId, ([a-z2-7]{10})\. Leave it in/);
    const kept = readFileSync(join(work, name, 'story.json'), 'utf8');
    const { storyId } = JSON.parse(kept);
    assert.equal(kept.replace(`, "storyId": "${storyId}"`, ''), text, 'nothing else of the file is touched');
    writeFileSync(join(work, name, 'story.json'), kept.replace('"The door"', '"The door, once more"'));
    assert.match((await run('pack', name, `${name}-2`)).said, new RegExp(`Its storyId is ${storyId}`));
    assert.equal(JSON.parse(readFileSync(join(work, `${name}-2/episode/manifest.json`), 'utf8')).storyId, storyId);
    ids.push(storyId);
  }
  assert.notEqual(ids[0], ids[1], 'two stories called “The door”');
});
test('pack: how long each sound and video lasts stands beside it, and how long the story is; what was measured before is measured again', async () => {
  const from = join(work, 'measured');
  cpSync(join(kit, 'examples/last-train'), from, { recursive: true });
  const { files, seconds: _s, ...draft } = JSON.parse(readFileSync(join(from, 'manifest.json'), 'utf8'));
  rmSync(join(from, 'manifest.json'));
  writeFileSync(join(from, 'story.json'), JSON.stringify({ ...draft, seconds: [1, 9000] }));
  const said = await run('pack', 'measured', 'measured-1');
  assert.equal(said.code, 0, said.said);
  const made = JSON.parse(readFileSync(join(work, 'measured-1/episode/manifest.json'), 'utf8'));
  assert.equal(made.files.length, files.length);
  for (const { path, seconds } of made.files) assert.equal(seconds > 0, /\.(m4a|mp4)$/.test(path), path);
  const long = new Map(made.files.map((one) => [one.path, one.seconds]));
  for (const { file, seconds } of Object.values(made.music)) assert.ok(Math.abs(long.get(file) - seconds) < 0.1, file);
  assert.ok(made.seconds[0] > 30 && made.seconds[0] < made.seconds[1] && made.seconds[1] < 600, String(made.seconds));
});
test('pack: the notes, with the truth in them and the faces, go along only where others may write on', async () => {
  const face = Buffer.from([0xff, 0xd8, 0xff, 0xd9, ...Buffer.alloc(20)]);
  mkdirSync(join(work, 'noted/images'), { recursive: true });
  writeFileSync(join(work, 'noted/images/ada.jpg'), face);
  const notes = { truth: 'She has hidden the key.', cast: [{ name: 'ADA', picture: 'images/ada.jpg' }] };
  for (const [remix, there] of [
    [true, true],
    [false, false],
    [undefined, false],
  ]) {
    const story = { ...JSON.parse(text), storyId: 'abcdefghij', credits: { author: 'Ada', remix }, notes };
    writeFileSync(join(work, 'noted/story.json'), JSON.stringify(story));
    const said = await run('pack', 'noted', `noted-${remix}`);
    assert.equal(said.code, 0, said.said);
    assert.equal(/leaves them out.*\[notes_closed \/notes\]/.test(said.said), !there);
    const all = readdirSync(join(work, `noted-${remix}`), { recursive: true, withFileTypes: true })
      .filter((one) => one.isFile())
      .map((one) => join(one.parentPath, one.name));
    assert.equal(
      all.some((name) => readFileSync(name).includes('hidden the key')),
      there,
    );
    assert.equal(
      all.some((name) => name.endsWith('ada.jpg')),
      there,
    );
    assert.equal((await run('check', `noted-${remix}`)).code, 0);
  }
});
test('play: a story without a storyId has one of the place it lies in, so that a viewer goes on where they were, and never in another one', () => {
  const story = JSON.parse(text);
  const id = (place) => completed(story, place).storyId;
  assert.equal(id('https://example.org/a/story.json'), id('https://example.org/a/story.json'));
  assert.notEqual(id('https://example.org/a/story.json'), id('https://example.org/b/story.json'));
  assert.equal(completed({ ...story, storyId: 'mine1' }, 'x').storyId, 'mine1');
});
test('pack: whose sounds and pictures are in it (CREDITS.md) goes along, out of a folder, a packed folder and a ZIP; without the file there is none', async () => {
  mkdirSync(join(work, 'owes'), { recursive: true });
  writeFileSync(join(work, 'owes/story.json'), text);
  writeFileSync(join(work, 'owes/CREDITS.md'), 'Rain: Bo, CC BY 4.0\n');
  for (const [from, to] of [
    ['owes', 'owes-1'],
    ['owes-1', 'owes.zip'],
    ['owes.zip', 'owes-2'],
  ])
    assert.equal((await run('pack', from, to)).code, 0, from);
  for (const folder of ['owes-1', 'owes-2']) assert.equal(readFileSync(join(work, folder, 'CREDITS.md'), 'utf8'), 'Rain: Bo, CC BY 4.0\n');
  assert.equal(existsSync(join(work, 'site/door/CREDITS.md')), false);
});
test('the page lets the player do what it does: its silent sound, which opens the speaker of an iPhone at the first touch, lies in the page itself', () => {
  const media = /media-src ([^;"]+)/.exec(readFileSync(join(kit, 'player/index.html'), 'utf8'))[1].split(' ');
  const [script] = readdirSync(join(kit, 'player/assets')).filter((name) => name.endsWith('.js'));
  assert.match(readFileSync(join(kit, 'player/assets', script), 'utf8'), /data:audio\//);
  assert.ok(media.includes('data:'), media.join(' '));
  assert.ok(media.includes("'self'") && media.includes('blob:'));
});
test('one thing has one name: what WORDS.md says is what the player says; every language has the same words, and a word that is missing is said in English', () => {
  const tags = readdirSync(join(kit, 'player/words')).map((name) => name.slice(0, -5));
  const words = Object.fromEntries(tags.map((tag) => [tag, read(`player/words/${tag}.json`)]));
  const rows = [...readFileSync(join(kit, 'WORDS.md'), 'utf8').matchAll(/^\|[^|]*\| ([^|]*) \| ([^|]*) \| `(\w+)` \|$/gm)];
  assert.ok(rows.length > 9);
  for (const [, en, zh, key] of rows) assert.deepEqual([words.en[key], words.zh[key]], [en, zh], key);
  const { _: _how, ...keys } = words.en;
  const holes = (word) => JSON.stringify(word).match(/\{\w+\}/g) ?? [];
  for (const [tag, all] of Object.entries(words).filter(([one]) => one !== 'en')) {
    assert.deepEqual(Object.keys(all), Object.keys(keys), tag);
    for (const key of Object.keys(all)) assert.deepEqual(new Set(holes(all[key])), new Set(holes(words.en[key])), `${tag} ${key}`);
  }
});
test('a language somebody has translated goes along with a story that is told in it, and only with that; one that is not JSON is named', async () => {
  const own = join(work, 'kit');
  cpSync(kit, own, { recursive: true, filter: (from) => !/examples|node_modules/.test(from.slice(kit.length)) });
  writeFileSync(join(own, 'player/words/fr.json'), JSON.stringify({ start: 'Commencer' }));
  const packed = async (languages) => {
    mkdirSync(join(work, 'told'), { recursive: true });
    writeFileSync(join(work, 'told/story.json'), JSON.stringify({ ...JSON.parse(text), languages }));
    const { stderr } = await promisify(execFile)(process.execPath, [join(own, 'kit.mjs'), 'pack', 'told', 'told-out'], { cwd: work }).catch(
      (error) => error,
    );
    const page = {};
    new Function('window', readFileSync(join(work, 'told-out/player/episode.js'), 'utf8'))(page);
    return { said: stderr, words: page.pominisEpisode.words };
  };
  assert.deepEqual((await packed({ default: 'en', text: ['en', 'fr-CA'] })).words, { fr: { start: 'Commencer' } });
  assert.equal((await packed({ default: 'en' })).words, undefined);
  assert.equal(existsSync(join(work, 'told-out/player/words')), false);
  writeFileSync(join(own, 'player/words/fr.json'), '{ "start": ');
  assert.match((await packed({ default: 'fr' })).said, /^words\/fr\.json: /m);
});
test('whose it is goes along by itself; where it is not said, `pack` says so; a language that lacks words is named once, with how many', async () => {
  const story = JSON.parse(text);
  story.url = 'https://example.org/door/';
  story.parents = [{ title: 'Another door', author: 'Bo', options: ['ask.open'] }];
  mkdirSync(join(work, 'whose'), { recursive: true });
  writeFileSync(join(work, 'whose/story.json'), JSON.stringify(story));
  const said = await run('pack', 'whose', 'whose-out');
  assert.equal(said.code, 0, said.said);
  assert.doesNotMatch(said.said, /does not say/);
  const made = JSON.parse(readFileSync(join(work, 'whose-out/episode/manifest.json'), 'utf8'));
  assert.deepEqual([made.url, made.parents, made.credits], [story.url, story.parents, story.credits]);
  assert.match(
    readFileSync(join(work, 'whose-out/README.txt'), 'utf8'),
    /By Pominis · Made with AI\r\nChanged from “Another door” by Bo\r\nOn the web: https:\/\/example\.org\/door\/[^]*You may write your own ending/,
  );
  delete story.credits;
  writeFileSync(join(work, 'whose/story.json'), JSON.stringify(story));
  assert.match((await run('pack', 'whose', 'whose-two')).said, /does not say who made it .* and whether others may write their own ending/);
  story.languages.text = ['en', 'zh'];
  story.nodes.hall.text = { en: 'Rain.', zh: '雨。' };
  story.nodes.ask.options[1].label = { en: 'Open the door', zh: ' ' };
  writeFileSync(join(work, 'whose/story.json'), JSON.stringify(story));
  const gaps = JSON.parse((await run('check', 'whose', '--json')).said).findings;
  assert.deepEqual(brief(gaps), [['text_gap', '/nodes/ask/prompt']]);
  assert.match(gaps[0].text, /^\d+ texts are not in “zh”/);
  assert.equal((await run('check', 'whose')).code, 0, 'nobody gets stuck by it');
});
test('play: on this computer only, the story and its files, parts of a file, nothing outside the folder', async () => {
  const child = spawn(process.execPath, [join(kit, 'kit.mjs'), 'play', 'door', '--port', '4777'], { cwd: work });
  after(() => child.kill());
  const address = await new Promise((done) => {
    let said = '';
    child.stdout.on('data', (data) => {
      said += data;
      const found = /http:\/\/127\.0\.0\.1:\d+/.exec(said);
      if (found) done(found[0]);
    });
  });
  const get = (path, headers = {}) =>
    new Promise((done, fail) =>
      request(address + path, { headers }, (res) => {
        let body = '';
        res.on('data', (data) => (body += data)).on('end', () => done({ status: res.statusCode, headers: res.headers, body }));
      })
        .on('error', fail)
        .end(),
    );
  assert.equal((await get('/')).status, 302);
  assert.match((await get('/?story=/story/story.json')).body, /open\.js/);
  assert.equal(JSON.parse((await get('/story/story.json')).body).episode.title, 'The door');
  const part = await get('/open.js', { range: 'bytes=0-9' });
  assert.deepEqual([part.status, part.body.length], [206, 10]);
  assert.equal((await get('/', { host: 'evil.example' })).status, 403);
  assert.equal((await get('/story/%E0%A4%A')).status, 400, 'an address that is none ends nothing');
  assert.notEqual((await get('/story/%2e%2e/wrong.json')).status, 200);
});
