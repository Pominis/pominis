/**
 * The skill as somebody has it who ran `npx skills add`: its folder alone, copied into one with a blank and Chinese signs in its name, and Node, with no other program to
 * be found. From an outline to a file, and an ending to somebody else's story.   node --test story-kit/test/skill.test.mjs   (after node story-kit/build.mjs)
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NAME, skill } from '../skill/build.mjs';
import { root } from '../where.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '..');
const built = join(root, 'skills', NAME);
const box = mkdtempSync(join(tmpdir(), 'skill-'));
after(() => rmSync(box, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const work = join(box, '我的 stories');
const mine = join(work, '.agents', 'skills', NAME);
await cp(built, mine, { recursive: true }); // Node 22's cpSync loses the letters of such a name on Windows
const files = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) =>
      join(one.parentPath, one.name)
        .slice(folder.length + 1)
        .replaceAll('\\', '/'),
    )
    .sort();
const page = (name) => readFileSync(join(built, name), 'utf8');
const pages = files(built).filter((name) => name.endsWith('.md'));
const say = (value) => `${JSON.stringify(value, null, 1)}\n`;
const read = (...at) => readFileSync(join(work, ...at), 'utf8');
const write = (text, ...at) => {
  mkdirSync(dirname(join(work, ...at)), { recursive: true });
  writeFileSync(join(work, ...at), text);
};
/** Nothing of this computer but Node: whatever asked for a shell or for another program would not find it. */
const { TMPDIR, TEMP, TMP, SystemRoot } = process.env;
const run = (...words) =>
  new Promise((done) =>
    execFile(
      process.execPath,
      [join(mine, 'scripts', 'kit.mjs'), ...words],
      { cwd: work, env: { PATH: '', CI: '1', ...(TMPDIR && { TMPDIR }), ...(TEMP && { TEMP, TMP }), ...(SystemRoot && { SystemRoot }) } },
      (error, stdout, stderr) => done({ code: error?.code ?? 0, said: stdout + stderr }),
    ),
  );

test('it is a skill as every program takes it: its name is its folder, it says when it is wanted, and it is small', () => {
  const [, head] = /^---\n([^]*?)\n---\n/.exec(page('SKILL.md'));
  assert.equal(/^name: (.*)$/m.exec(head)[1], NAME);
  assert.match(NAME, /^[a-z0-9]+(-[a-z0-9]+)+$/);
  const about = JSON.parse(/^description: (".*")$/m.exec(head)[1]);
  assert.ok(about.length > 100 && about.length <= 1024, `${about.length} signs`);
  const sizes = files(built).map((name) => statSync(join(built, name)).size);
  assert.ok(sizes.reduce((sum, one) => sum + one, 0) < 1_200_000 && sizes.length < 40);
  const words = (name) => page(name).split(/\s+/).length;
  assert.ok(words('SKILL.md') < 2700, `SKILL.md: ${words('SKILL.md')} words`);
  assert.ok(page('SKILL.md').split('\n').length < 200);
  for (const name of pages) if (name !== 'SKILL.md') assert.ok(words(name) < 900, `${name}: ${words(name)} words`);
});
test('what its pages name is there; no shell is needed, and nothing of the Studio is said but in one line', () => {
  for (const name of pages) {
    const text = page(name);
    for (const [, to] of text.matchAll(/\]\((?!https?:|#)([^)#]+)\)/g)) assert.ok(existsSync(join(built, to)), `${name} → ${to}`);
    for (const [, to] of text.matchAll(/`((?:references|scripts)\/[\w./]+)`/g)) assert.ok(existsSync(join(built, to)), `${name}: ${to}`);
    assert.doesNotMatch(text, /openfilm|\{\{|story\/(?:story|outline)\.json|\bbash\b|\bchmod\b| && |\$\(|\bpnpm\b/i, name);
    const studio = text.split('\n').filter((line) => /Studio/.test(line));
    assert.ok(studio.length <= (name === 'SKILL.md' || name === 'LICENSE.md' ? 1 : 0), `${name}: ${studio.join(' | ')}`);
  }
});
test("it says what the Studio's skill says, in the same words, and brings the very kit: nothing is written twice", () => {
  const fresh = join(box, 'fresh', NAME);
  skill(fresh);
  assert.deepEqual(files(built), files(fresh));
  for (const name of files(fresh))
    assert.ok(readFileSync(join(fresh, name)).equals(readFileSync(join(built, name))), `${name} is old: node story-kit/build.mjs`);
  const studio = (name) => readFileSync(join(kit, '../plugins/story/skills/story', name), 'utf8').split('\n');
  const same = (theirs, ours) => {
    const here = new Set(page(ours).split('\n'));
    return studio(theirs).filter((line) => line.length > 60 && here.has(line)).length;
  };
  assert.ok(same('SKILL.md', 'SKILL.md') >= 35); // the example is a story to be filmed there, and one that is read here
  assert.ok(same('references/choices.md', 'references/choices.md') > 8);
  assert.ok(same('references/scenes.md', 'references/scenes.md') >= 3);
});

const example = JSON.parse(/```json\n([^]*?)```/.exec(page('SKILL.md'))[1]);
const outline = JSON.parse(readFileSync(join(kit, 'test/dead-a.json'), 'utf8')); // the same story, longer
const texts = Object.entries(outline.nodes)
  .filter(([, node]) => node.kind === 'scene')
  .map(
    ([id, node]) =>
      `## ${id} ${node.title}\n${node.what} ${'It is late, and the house is quiet, and nobody has put the lamp on yet. '.repeat(
        4,
      )}\nRosa: "Forty."\nThe Girl: You heard me.\n`,
  );
test('from an outline to a story: each answer says the next step, with a line that runs as it stands; the outline of its own page holds, too', async () => {
  write(JSON.stringify(example), 'example', 'outline.json');
  assert.match(
    (await run('check', 'example')).said,
    /^The outline holds: 7 scenes, 4 on the longest path, 2 choices, 3 endings, 4 paths\.\nNOW read/,
  );
  write(say(outline), 'The Dead A', 'outline.json');
  const first = await run('check', 'The Dead A');
  assert.equal(first.code, 0, first.said);
  assert.match(first.said, /The outline holds: 11 scenes, 5 on the longest path, 4 choices, 5 endings, 6 paths/);
  assert.doesNotMatch(first.said, /must|should|\bother\b.*directions/);
  assert.match(first.said, /read \.agents\/skills\/pominis-story\/references\/scenes\.md and write The Dead A\/scenes\.md/);
  assert.match(first.said, /## s1 Behind the hammer\n {3}One note is dead/);
  assert.match(first.said, /Then: node \.agents\/skills\/pominis-story\/scripts\/kit\.mjs check "The Dead A"$/m);
  assert.match((await run('play', 'The Dead A')).said, /not written yet/);

  write(texts.slice(1).join('\n'), 'The Dead A', 'scenes.md');
  const lacks = await run('check', 'The Dead A');
  assert.deepEqual([lacks.code, /lacks ## s1 Behind the hammer\./.test(lacks.said)], [1, true], lacks.said);
  write(`${texts.join('\n')}\n## s99 Nowhere\nx\n`, 'The Dead A', 'scenes.md');
  assert.match((await run('check', 'The Dead A')).said, /"## s99 Nowhere" is no scene or ending/);

  write(
    `\ufeff${`# The Dead A\n\n${texts.join('\n')}\n### e5: Nothing at all\nShe locks the door.\n`.replaceAll('\n', '\r\n')}`,
    'The Dead A',
    'scenes.md',
  );
  const made = await run('check', 'The Dead A');
  assert.equal(made.code, 0, made.said);
  assert.match(made.said, /The Dead A\/story\.json is made of both/);
  assert.match(made.said, /Every path through it reaches an ending/);
  assert.match(made.said, /kit\.mjs meet "The Dead A"` and answer as it says/);
  assert.match(made.said, /THEN play it.*kit\.mjs play "The Dead A"$/m);
  assert.deepEqual(readdirSync(join(work, 'The Dead A')).sort(), ['draft', 'story.json']);
  const story = JSON.parse(read('The Dead A', 'story.json'));
  assert.match(story.nodes.s1.text, /\nRosa: Forty\.\nThe Girl: You heard me\.$/, 'freed of marks');
  assert.deepEqual([story.nodes.e5.title, story.nodes.e5.summary], ['Nothing at all', 'She locks the door.']);
  assert.deepEqual([story.credits, story.notes.truth, story.notes.cast[0].you], [{ ai: 'generated' }, outline.truth, true]);
  assert.equal(story.x, undefined);

  write(say(outline), 'The Dead A', 'outline.json');
  assert.match((await run('check', 'The Dead A')).said, /has a story\.json already/, 'a story is not written over');
  rmSync(join(work, 'The Dead A', 'outline.json'));
});
test('what is wrong with an outline is said, and what only might be better does not stop anybody', async () => {
  const bad = structuredClone(outline);
  bad.nodes.s4.next = 'c9';
  write(say(bad), 'bad', 'outline.json');
  const said = await run('check', 'bad');
  assert.deepEqual([said.code, /must: s4 "Exact change"/.test(said.said)], [1, true], said.said);
  write('{ "title": "x", }', 'bad', 'outline.json');
  assert.match((await run('check', 'bad')).said, /bad\/outline\.json cannot be read: /);
  const small = structuredClone(outline);
  small.length = 'long';
  write(say(small), 'small', 'outline.json');
  const other = await run('check', 'small');
  assert.deepEqual([other.code, /Better changed, where you agree:\n- should: It is too small/.test(other.said)], [0, true], other.said);
  small.language = 'nl'; // one the player has no words in
  write(say(small), 'small', 'outline.json');
  write(texts.join('\n'), 'small', 'scenes.md');
  assert.match((await run('check', 'small')).said, /translate \S+\/player\/words\/en\.json into \S+\/player\/words\/nl\.json/);
});
test('meet: the places for a reader who has not written them, as many as one answer holds, and the line for the others', async () => {
  const said = await run('meet', 'The Dead A');
  assert.equal(said.code, 0, said.said);
  assert.match(said.said, /WHERE PATHS MEET\ns4 and c2: 2 paths lead here/);
  assert.match(said.said, /answer them, and change nothing/);
  const long = JSON.parse(read('The Dead A', 'story.json'));
  const many = Array.from({ length: 12 }, (_, n) => `m${n}`);
  for (const [n, id] of many.entries())
    long.nodes[id] = {
      kind: 'scene',
      title: id,
      text: 'Somebody walks through the house, and stops. '.repeat(40),
      next: many[n + 1] ?? long.nodes.s4.next,
    };
  long.nodes.s4.next = many[0];
  write(say(long), 'long', 'story.json');
  const first = await run('meet', 'long');
  const [, rest] = /Then the others: node \S+ meet long ([\w ]+)$/m.exec(first.said) ?? [];
  assert.ok(rest, first.said.slice(-600));
  assert.match((await run('meet', 'long', ...rest.split(' '))).said, new RegExp(`WHERE PATHS MEET\\n${rest.split(' ')[0]}\\b`));
});
test('pack: a story in words is one page that asks for nothing; one with a picture is a ZIP; whoever has the page has the story', async () => {
  const first = await run('pack', 'The Dead A');
  assert.equal(first.code, 0, first.said);
  assert.match(first.said, /The Dead A\.html: the whole story in one page, 0\.\d MB/);
  assert.match(first.said, /does not say who made it .* and whether others may write their own ending/);
  const html = read('The Dead A.html');
  assert.doesNotMatch(html.replace(/<script[^]*?<\/script>/g, ''), /\bsrc=|\bhref="(?!data:)/);
  assert.equal(
    html.replace(/<script>[^]*?<\/script>/g, '').match(/<script/g).length,
    1,
    'the story, the player, and the licences as plain text',
  );
  assert.ok(!html.includes(outline.truth), 'nobody has said that others may write on, so the truth stays at home');
  assert.match(html, /Sheldon23357/, 'with its licences');
  const { storyId } = JSON.parse(read('The Dead A', 'story.json'));
  assert.match((await run('check', 'The Dead A.html')).said, /The Dead A: 11 scenes/);
  assert.match((await run('pack', 'The Dead A.html', 'again.zip')).said, new RegExp(`again\\.zip: \\d+ files.*${storyId}`));
  write('<html></html>', 'other.html');
  assert.match((await run('check', 'other.html')).said, /no story in this page/);

  const story = { ...JSON.parse(read('The Dead A', 'story.json')), pictures: { s1: [{ file: 'images/hall.jpg' }] } };
  write(say(story), 'drawn', 'story.json');
  write(Buffer.from([0xff, 0xd8, 0xff, 0xd9, ...Buffer.alloc(20)]), 'drawn', 'images', 'hall.jpg');
  assert.match((await run('pack', 'drawn')).said, /The Dead A\.zip: \d+ files/);
  assert.match((await run('pack', 'drawn', 'x.html')).said, /Only a story in words alone is one page/);
});
test("ending: somebody else's story is opened with all one has to know, what is theirs stays, and the file says where the new part begins", async () => {
  assert.match((await run('ending', 'The Dead A.html', 'bo')).said, /"The Dead A": its author has not said/);
  const story = JSON.parse(read('The Dead A', 'story.json'));
  story.credits = { author: 'Ada', remix: true, ai: 'none' };
  story.url = 'https://example.org/a/';
  write(say(story), 'The Dead A', 'story.json');
  assert.equal((await run('pack', 'The Dead A')).code, 0);
  const opened = await run('ending', 'The Dead A.html', 'bo');
  assert.equal(opened.code, 0, opened.said);
  for (const words of [
    outline.truth,
    'Rosa, whom the viewer plays',
    'c4.a Put your hand on it → s10 "How it came there"',
    'nobody picks → s11',
  ])
    assert.ok(opened.said.includes(words), words);
  assert.match((await run('ending', 'The Dead A.html', 'bo')).said, /bo is not empty/);
  const bo = JSON.parse(read('bo', 'story.json'));
  assert.deepEqual([bo.storyId, bo.url, bo.credits], [undefined, undefined, { remix: true, ai: 'assisted' }]);
  assert.deepEqual(bo.parents, [{ storyId: story.storyId, title: 'The Dead A', author: 'Ada', url: 'https://example.org/a/' }]);
  assert.match((await run('check', 'bo')).said, /Nothing is new yet/);

  bo.nodes.c4.options.push({ id: 'b', label: 'Say it is hers', to: 'n1' });
  bo.nodes.n1 = { kind: 'scene', title: 'Hers', text: 'He turns round.\nThe Girl: Yes.', next: 'n2' };
  bo.nodes.n2 = { kind: 'ending', title: 'Two weeks early', summary: 'They leave that night.' };
  const touched = structuredClone(bo);
  touched.nodes.s4.text = 'Something else.';
  write(say(touched), 'bo', 'story.json');
  const no = await run('check', 'bo');
  assert.deepEqual([no.code, /Not as the author has written it: s4\./.test(no.said)], [1, true], no.said);
  write(say(bo), 'bo', 'story.json');
  assert.match((await run('check', 'bo')).said, /New in it: c4\.b, .*\nIt does not say yet by whom/);
  const now = JSON.parse(read('bo', 'story.json'));
  assert.deepEqual(now.parents.at(-1).options, ['c4.b']);
  now.credits.author = 'Bo';
  write(say(now), 'bo', 'story.json');
  assert.doesNotMatch((await run('check', 'bo')).said, /by whom/);
  const sent = await run('pack', 'bo');
  assert.match(sent.said, /The Dead A \(Bo\)\.zip: \d+ files[^]*Send it to Ada, too: /);
  const back = JSON.parse((await run('check', 'The Dead A (Bo).zip', '--json')).said);
  assert.deepEqual(back.findings, []);
});
