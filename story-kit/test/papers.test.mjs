/**
 * What lies here is one: the built files are what the sources give today, and the schema, the texts and the read-mes say what the code does.
 * What builds it again or asks another validator needs the packages the kit is built with (where.mjs), and is left out where there are none.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as core from '../core.mjs';
import { installed, take } from '../where.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...name) => readFileSync(join(kit, ...name), 'utf8');
const skip = !installed && 'needs the packages the kit is built with';
const fresh = mkdtempSync(join(tmpdir(), 'kit-'));
before(async () => {
  if (installed) await (await import('../build.mjs')).build(fresh);
});
after(() => rmSync(fresh, { recursive: true, force: true }));
const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) =>
      join(one.parentPath, one.name)
        .slice(folder.length + 1)
        .replaceAll('\\', '/'),
    )
    .sort();

test('what lies in the folder is what the sources give today', { skip }, () => {
  for (const file of [
    'core.mjs',
    'kit.mjs',
    'core.d.mts',
    'server.mjs',
    'server.d.mts',
    'try.html',
    'REFERENCE.md',
    ...filesIn(join(fresh, 'player')).map((name) => `player/${name}`),
  ])
    assert.ok(readFileSync(join(kit, file)).equals(readFileSync(join(fresh, file))), `${file} is old: node build.mjs`);
  assert.deepEqual(filesIn(join(kit, 'player')), filesIn(join(fresh, 'player')));
});
test('types: a program in TypeScript reads, checks and plays a story with them, and is told of a slip', { skip }, () => {
  const ts = take('typescript');
  const says = (code) => {
    writeFileSync(join(fresh, 'use.mts'), code);
    const program = ts.createProgram([join(fresh, 'use.mts')], {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      lib: ['lib.es2023.d.ts'],
      types: [],
      strict: true,
      noEmit: true,
    });
    return ts.getPreEmitDiagnostics(program).map((one) => ts.flattenDiagnosticMessageText(one.messageText, ' '));
  };
  const code = `
    import { checkShape, createPlayback, LIMITS, linesOf, namesIn, pickText, readPlaces, sentence, stepPlayback, walkStory } from './core.mjs';
    import type { ChoiceOption, Finding, Manifest, PlaybackEvent, StoryNode } from './core.mjs';
    import { check, openPackage, OpenError } from './server.mjs';
    export function look(text: string): string[] {
      const story = JSON.parse(text) as Manifest;
      const found: Finding[] = checkShape(story, { published: true });
      if (!found.some((one) => one.level === 'error')) found.push(...walkStory(story, LIMITS.states).findings);
      return found.map((one) => \`\${readPlaces(text).lineOf(one.place)} \${sentence(one, 'en', story)}\`);
    }
    export function options(node: StoryNode): readonly ChoiceOption[] { return node.kind === 'choice' ? (node as { options: ChoiceOption[] }).options : []; }
    export function play(story: Manifest, events: PlaybackEvent[]): string | undefined {
      let state = createPlayback(story);
      for (const event of events) ({ state } = stepPlayback(state, event));
      const [first] = linesOf(pickText(story.episode.title, 'en'), namesIn(story));
      return state.ending?.id ?? first?.words;
    }
    export async function take(path: string): Promise<number> {
      try {
        const opened = await openPackage(path);
        const story = await opened.extract('here');
        return (await check({ story, text: JSON.stringify(story), folder: 'here' })).findings.length;
      } catch (error) { if (error instanceof OpenError && error.code === 'damaged') return -1; throw error; }
    }`;
  assert.deepEqual(says(code), []);
  assert.match(says(`import { checkShape } from './core.mjs';\ncheckShape({}, { publishd: true });`).join(), /publishd/);
  assert.match(
    says(`import { createPlayback } from './core.mjs';\nexport const x: string = createPlayback({} as never);`).join(),
    /not assignable/,
  );
});
test('how long a choice makes a difference is counted with the voices of the package, and as long as a picture stays', async () => {
  const story = {
    ...{
      format: 'interactive-story',
      formatVersion: 1,
      storyId: 'voices',
      episode: { title: 'T', aspect: '9:16' },
      languages: { default: 'en' },
    },
    start: 'c1',
    nodes: {
      c1: { kind: 'choice', options: ['s1', 's2', 'e1'].map((to, n) => ({ id: 'abc'[n], label: to, to })) },
      s1: { kind: 'scene', text: 'ADA: One.\nADA: Two.', next: 'e1' },
      s2: { kind: 'scene', text: 'Three.', next: 'e1' },
      e1: { kind: 'ending', title: 'End' },
    },
    clips: {},
    pictures: { s1: [{ file: 'images/a.jpg' }], s2: [{ file: 'images/b.jpg', video: 'clips/b.mp4', stays: 4 }] },
    voices: { s1: { en: ['audio/one.m4a', 'audio/two.m4a'] } },
  };
  const file = (path, seconds) => ({ path, bytes: 1, sha256: '0'.repeat(63) + (path.length % 10), ...(seconds && { seconds }) });
  story.files = [file('images/a.jpg'), file('images/b.jpg'), file('clips/b.mp4', 6), file('audio/one.m4a', 2.5), file('audio/two.m4a', 3)];
  const { check } = await import('../server.mjs');
  const at = (now) => check({ story: now, text: JSON.stringify(now), draft: false, folder: fresh }).then((one) => one.choices);
  assert.deepEqual(await at(story), [{ node: 'c1', seconds: 6.5, meets: 'e1' }], '2.5 and 3 seconds, and half a second after each');
  delete story.voices.s1.en;
  delete story.voices.s1;
  assert.deepEqual(
    await at(story),
    [{ node: 'c1', seconds: 4.1, meets: 'e1' }],
    'two lines that are read, 1.5 + 0.06 x 9 each: 4.08, and 4 for the picture',
  );
});

/** The schema by a validator that is not ours: { draft, whole }, for a draft and for a package. */
function schemaSays() {
  const Ajv = take('ajv/dist/2020').default;
  const ajv = new Ajv({ strict: false, allErrors: false });
  ajv.addSchema(JSON.parse(read('story.schema.json')), 'story');
  return { draft: ajv.compile({ $ref: 'story' }), whole: ajv.compile({ allOf: [{ $ref: 'story' }, { $ref: 'story#/$defs/published' }] }) };
}
test('the schema says what the checker says, by a validator that is not ours', { skip }, () => {
  const { draft, whole } = schemaSays();
  const { story, cases } = JSON.parse(read('fixtures/shape.json'));
  assert.ok(whole(story), JSON.stringify(whole.errors));
  for (const one of cases) {
    const changed = structuredClone(story);
    for (const { op, path, value } of one.changes) {
      const parts = path
        .split('/')
        .slice(1)
        .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
      const last = parts.pop();
      const at = parts.reduce((up, part) => up[part], changed);
      if (!Array.isArray(at)) {
        if (op === 'remove') delete at[last];
        else at[last] = value;
      } else if (op === 'remove') at.splice(Number(last), 1);
      else at.splice(last === '-' ? at.length : Number(last), op === 'replace' ? 1 : 0, value);
    }
    assert.equal((one.draft ? draft : whole)(changed), !one.schema, one.name);
  }
});
test(
  'three thousand stories, each with something changed at random: what the schema refuses the checker refuses, what only the checker finds no schema can say, and nothing throws',
  { skip },
  () => {
    const { whole } = schemaSays();
    let seed = 7;
    const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(chance() * list.length)];
    const places = (value, at = []) =>
      value && typeof value === 'object' ? Object.keys(value).flatMap((key) => [[...at, key], ...places(value[key], [...at, key])]) : [];
    const VALUES = [null, true, 0, -1, 1.5, 61, 1e300, '', 'a', 'A', 'constructor', '__proto__', 'timeout', 'silence', '../x.jpg', 'images/a.jpg', 'images/con.jpg', 'https://x.y/', 'javascript:alert(1)']; // prettier-ignore
    VALUES.push(
      'en',
      [],
      {},
      [null],
      { en: 'x' },
      { EN: 'x' },
      'x'.repeat(81),
      'x'.repeat(2001),
      'std.message',
      'com.x',
      [0.5, 0.5],
      [2, 1],
      '\u0000',
    );
    // rules no schema can say: links, ids that are used twice, the default language, order, sizes, what belongs together
    const BEYOND =
      /^shape_(config|default|duplicate_id|enum|file_missing|file_size|link_missing|link_unknown|message_place|path|path_twice|picture_from|picture_scene|range|seconds|sound_scene|start|text_default|unknown_outcome|unknown_pick|unknown_variable|variable_value|voice_lines|voice_scene|after_kind|after_entry|compare|operator|own_parent|condition_size)$/;
    const stories = [JSON.parse(read('fixtures/shape.json')).story, JSON.parse(read('examples/last-train/manifest.json'))];
    for (let n = 0; n < 3000; n += 1) {
      const story = structuredClone(stories[n % 2]);
      const way = pick(places(story));
      const last = way.pop();
      const at = way.reduce((up, key) => up[key], story);
      const how = pick(['value', 'value', 'value', 'gone', 'name']);
      if (how === 'value') at[last] = pick(VALUES);
      else if (Array.isArray(at)) at.splice(Number(last), 1);
      else {
        const value = at[last];
        delete at[last];
        if (how === 'name')
          Object.defineProperty(at, pick(['constructor', '__proto__', 'x', 'extra', 'to', 'a', 'Xx']), {
            value,
            enumerable: true,
            configurable: true,
            writable: true,
          });
      }
      const found = core.checkShape(story, { published: true });
      const about = `${[...way, last].join('/')} ${how}`;
      if (!whole(story)) assert.ok(found.length, `only the schema: ${about} ${JSON.stringify(whole.errors[0])}`);
      else for (const { code } of found) assert.match(code, BEYOND, `the schema lets it pass: ${about}`);
      if (!found.some((one) => one.level === 'error')) core.walkStory(story, 2000);
    }
  },
);
test('the text of the format: its stories pass, every code of the checker is in it, both languages have the same blocks and terms', () => {
  const blocks = (name) => [...read(name).matchAll(/```.*?\n([^]*?)```/g)].map(([, text]) => text);
  const [en, zh] = [blocks('FORMAT.md'), blocks('FORMAT.zh-CN.md')];
  assert.deepEqual(zh, en);
  const stories = en.filter((text) => text.includes('"formatVersion": 1,')).map((text) => JSON.parse(text));
  assert.equal(stories.length, 3);
  for (const story of stories) {
    assert.deepEqual(core.checkShape(story, { published: Boolean(story.files) }), []);
    assert.deepEqual(
      core.walkStory(story).findings.filter((one) => one.level === 'error'),
      [],
    );
  }
  // and so does every piece of one, put where it belongs
  const pieces = en
    .filter((text) => text.trim().startsWith('{') || text.trim().startsWith('['))
    .map((text) => JSON.parse(text.replaceAll('…', '0'.repeat(64))));
  assert.ok(pieces.length > 9, String(pieces.length));
  const head = { format: 'interactive-story', formatVersion: 1, languages: { default: 'en' } };
  const end = { kind: 'ending', title: 'End' };
  for (const piece of pieces.flat()) {
    if (piece.formatVersion) continue; // whole ones, above
    const nodes = { s1: { kind: 'scene', next: 'c1' }, c1: { kind: 'choice', options: [{ id: 'd', label: 'd', to: 'e1' }, { id: 'e', label: 'e', to: 'x' }] }, x: end, e1: { ...end, after: 'm1' } }; // prettier-ignore
    nodes.m1 = {
      kind: 'std.message',
      version: 1,
      config: { character: 'A', message: 'B', replies: [{ id: 'a', label: 'a' }] },
      outcomes: { a: {} },
      fallback: { outcome: 'a', text: 'C' },
    };
    const story = {
      ...head,
      episode: { title: 'T', aspect: '9:16' },
      start: 's1',
      variables: { ledger: { type: 'bool', initial: false }, trust: { type: 'int', initial: 0, min: 0, max: 100 } },
      nodes,
    };
    if (piece.kind === 'std.message') nodes.m1 = piece;
    else if (piece.kind) Object.assign(nodes, { x: piece }, Object.fromEntries(['s2a', 's2b', 's2c', 's5', 's6'].map((id) => [id, end])));
    else if (piece.nodes || piece.series)
      Object.assign(story, piece, { nodes: { s1: nodes.s1, c1: nodes.c1, x: end, e1: end, ...piece.nodes } });
    else if (piece.clips) {
      const { files: _files, ...rest } = piece;
      Object.assign(story, rest);
      nodes.s2 = { kind: 'scene', text: 'One.\nTwo.\nThree.\nFour.', next: 'c1' };
    } else Object.assign(story, piece);
    assert.deepEqual(core.checkShape(story), [], JSON.stringify(piece).slice(0, 200));
  }
  const { notes } = JSON.parse(en.find((text) => text.includes('"notes"')));
  assert.deepEqual(
    core.checkShape({ ...stories.find((one) => one.storyId === 'lasttrain'), notes }, { published: true }),
    [],
    'and so do its notes',
  );
  const said = read('FORMAT.md');
  for (const code of core.FINDING_CODES)
    if (!code.startsWith('shape_') && !/^(label|name|scene|clip|picture_(missing|long)|sound_missing|voice|route)_?/.test(code))
      assert.ok(said.includes(`\`${code}\``), code);
  const terms = (name) =>
    [
      ...new Set(
        [
          ...read(name)
            .replace(/```[^]*?```/g, '')
            .matchAll(/`([^`\n]+)`/g),
        ].map(([, term]) => term.replace('长度', 'length')),
      ),
    ].sort();
  assert.deepEqual(terms('FORMAT.zh-CN.md'), terms('FORMAT.md'));
});
test('the guides count the fixtures as they are, and the read-mes say which version this is', () => {
  const [version] = /^\d+\.\d+/.exec(JSON.parse(read('package.json')).version);
  assert.match(read('README.md'), new RegExp(`^Version ${version}\\. `, 'm'));
  assert.match(read('README-zh-CN.md'), new RegExp(`^版本 ${version}。`, 'm'));
  const count = (name) => JSON.parse(read('fixtures', name)).cases.length;
  const stories = count('cases.json') + count('stories.json');
  const changes = JSON.parse(read('fixtures/shape.json')).cases.filter((one) => one.changes.length).length;
  for (const name of ['GUIDE.md', 'GUIDE.zh-CN.md'])
    assert.match(read(name), new RegExp(`${stories} (stories|个故事)[^\\n]*?\\b${changes} (changes|处改动)`), name);
  assert.match(read('fixtures/README.md'), new RegExp(`${count('cases.json')} small stories[^]*${changes} changes`));
});
test('the name of the format stands in package.json, and every text has that one; what a text links to is there', () => {
  const { title } = JSON.parse(read('package.json'));
  const texts = filesIn(kit).filter((name) => name.endsWith('.md') && !/node_modules|^skills?\//.test(name)); // the skill is read as it is built: skill.test.mjs
  for (const name of texts) {
    const text = read(name);
    for (const [, said] of text.matchAll(/<!--name-->(.*?)<!--\/name-->/g)) assert.equal(said, title, name);
    for (const [, to] of text.matchAll(/\]\((?!https?:|#)([^)#]+)(?:#[^)]*)?\)/g))
      assert.ok(/^(player|core\.mjs|kit\.mjs)/.test(to) || existsSync(join(kit, dirname(name), to)), `${name} → ${to}`);
  }
});
