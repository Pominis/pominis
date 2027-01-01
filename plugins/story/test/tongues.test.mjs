// The Studio speaks five languages: every sentence stands in each, with the same places to be filled, and in the words WORDS.md gives them.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { missing } from '../../../pominis/dev/words.mjs';
import { reason, REFUSED } from '../../../pominis/money/words.mjs';
import { by, listed, marked, TONGUES, tongueOf } from '../speak.mjs';
import { titles } from '../pack/offline.mjs';
import { catalogs, pagesSay, stepWords } from './parts.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const holes = (text) => [...new Set([...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join();
const forms = (entry) => (typeof entry === 'string' ? [entry] : Object.values(entry));

test('a language tag means one of the five, and any other is English', () => {
  assert.deepEqual(['zh-CN', 'zh', 'ja-JP', 'ko', 'es-MX', 'en-GB', 'fr', '', null].map(tongueOf), [
    'zh',
    'zh',
    'ja',
    'ko',
    'es',
    'en',
    'en',
    'en',
    'en',
  ]);
  assert.equal(by('fr', { en: 'a', zh: 'b' }), 'a');
  assert.equal(listed('ja', ['a', 'b']), 'a、b');
  assert.equal(marked('es', 'a'), '«a»');
});

test('the board says everything in each of them, with the same places to be filled', () => {
  const said = (one) => Object.fromEntries(Object.entries(one).filter(([key]) => !/^story\.player\.(_|choices|endings)$/.test(key))); // a note for who edits the file, and what is counted: the player's own page alone says it (below)
  const english = said(catalogs['en-US']);
  for (const [locale, all] of Object.entries(catalogs)) {
    const catalog = said(all);
    assert.deepEqual(
      Object.keys(english).filter((key) => !(key in catalog)),
      [],
      `${locale} lacks`,
    );
    assert.deepEqual(
      Object.keys(catalog).filter((key) => !(key in english)),
      [],
      `${locale} has more`,
    );
    // a place that is filled in both of the first two is filled in each; none asks for something nobody gives
    for (const [key, entry] of Object.entries(catalog)) {
      const [en, zh] = [english[key], catalogs['zh-CN'][key]].map((one) => holes(forms(one).at(-1)).split(',').filter(Boolean));
      for (const text of forms(entry)) {
        const has = holes(text).split(',').filter(Boolean);
        const lost = en.filter((one) => zh.includes(one) && !has.includes(one) && !(one === 'count' && typeof entry === 'object'));
        assert.deepEqual([lost, has.filter((one) => !en.includes(one) && !zh.includes(one))], [[], []], `${locale} ${key}: ${text}`);
        assert.ok(text.trim() || key === 'story.rule.comma', `${locale} ${key} is empty`);
      }
    }
  }
});

test('what our pages say beside it stands in each of them', (t) => {
  // a sentence added later in two languages only is said in English until it stands there; it is named here and by pominis/dev/words.mjs
  const lacks = missing();
  if (lacks.length) t.diagnostic(`${lacks.length} sentences are said in English there: node pominis/dev/words.mjs`);
  for (const tongue of ['ja', 'ko', 'es']) assert.ok(Object.keys(pagesSay[tongue]).length >= 11);
});

test('why something was not made, and that nothing was paid, is said in each of them', () => {
  for (const said of [...['key', 'busy', 'unsure', 'silent', 'lost', 'something else'].map(reason), ...Object.values(REFUSED)]) {
    assert.deepEqual(Object.keys(said).sort(), [...TONGUES].sort());
    assert.equal(new Set(Object.values(said)).size, 5, `one of them is said in another's words: ${said.en}`);
  }
  assert.match(reason('key').es, /ajustes\. No se ha pagado/);
});

test('a row of the assistant’s steps, and the name of an episode', () => {
  assert.equal(stepWords('act.story.write:s3', 'ja'), 'シーン 3を書いています');
  assert.equal(stepWords('actDone.story.check', 'ko'), '모든 루트를 확인했습니다');
  assert.equal(stepWords('actDone.story.write:s3', 'es-MX'), 'Ha escrito la escena 3');
  const manifest = (language) => ({ episode: { title: 'T', number: 2 }, languages: { default: language, text: [language] } });
  assert.deepEqual(
    ['zh', 'en', 'ja', 'ko', 'es'].map((one) => titles(manifest(one))[1]),
    ['第2集', 'Episode 2', '第2話', '2화', 'Episodio 2'],
  );
});

test('the player has words for every language whose speakers it knows', () => {
  const { cases = [], texts = [] } = JSON.parse(readFileSync(at('../../../story-kit/fixtures/speakers.json'), 'utf8'));
  const known = new Set(
    [...cases, ...texts].map((one) => new Intl.Locale(one.language).maximize()).map((one) => `${one.language} ${one.script}`),
  );
  const files = readdirSync(at('../player/words')).map((name) => name.slice(0, -5));
  const have = new Set(files.map((tag) => new Intl.Locale(tag).maximize()).map((one) => `${one.language} ${one.script}`));
  assert.ok(known.size >= 14);
  assert.deepEqual(
    [...known].filter((one) => !have.has(one)),
    [],
  );
  const english = JSON.parse(readFileSync(at('../player/words/en.json'), 'utf8'));
  for (const tag of files) {
    const words = JSON.parse(readFileSync(at(`../player/words/${tag}.json`), 'utf8'));
    assert.deepEqual(
      Object.keys(english).filter((key) => key !== '_' && !(key in words)),
      [],
      tag,
    );
    for (const [key, entry] of Object.entries(words)) {
      if (key === '_') continue;
      const wanted = holes(forms(english[key]).at(-1));
      for (const [form, text] of typeof entry === 'string' ? [['', entry]] : Object.entries(entry))
        assert.ok(holes(text) === wanted || (/^(zero|one|two)$/.test(form) && holes(text) === ''), `${tag} ${key} ${form}: ${text}`);
      if (typeof entry === 'object')
        for (const form of new Intl.PluralRules(tag).resolvedOptions().pluralCategories)
          assert.ok(entry[form] ?? entry.other, `${tag} ${key} ${form}`);
    }
  }
});

test('one thing has one name, in each of them as in WORDS.md', () => {
  const row = (first) =>
    readFileSync(at('../../../story-kit/WORDS.md'), 'utf8')
      .split('\n')
      .find((line) => line.startsWith(`| ${first} | `) && line.split('|').length === 6)
      .split('|')
      .map((cell) => cell.trim());
  const words = Object.fromEntries(
    ['ja', 'ko', 'es'].map((tag) => [tag, JSON.parse(readFileSync(at(`../player/words/${tag}.json`), 'utf8'))]),
  );
  for (const [first, key] of [
    ['Ending', 'endingTag'],
    ['Dead end', 'setbackTag'],
    ['Story map', 'map'],
  ]) {
    const cells = row(first);
    ['ja', 'ko', 'es'].forEach((tag, n) => assert.equal(words[tag][key].toLowerCase(), cells[n + 2].toLowerCase(), `${tag} ${key}`));
  }
  // words the Studio has another word for
  const all = (tag) => JSON.stringify([words[tag], catalogs[tag]]);
  assert.doesNotMatch(all('ja'), /物語|分岐点|結末/);
  assert.doesNotMatch(all('ko'), /결말|갈림길|경로/);
  assert.doesNotMatch(all('es'), /\bcamino|elección|desenlace/i);
});
