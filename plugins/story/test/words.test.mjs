/** What the player says, in which language, and from which side it is written.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { isHere, nearest, readPackage, toldIn, wordsFor, writing } from './parts.mjs';

test('a translation is used word by word: what it lacks, or has left empty, is said in English', () => {
  const words = wordsFor(['fr-CA', 'en'], { fr: { start: 'Commencer', by: ' ', map: 7 } });
  assert.equal(words.language, 'fr');
  assert.deepEqual([words('start'), words('by', { name: 'Ada' }), words('map')], ['Commencer', 'By Ada', 'Story map']);
  assert.deepEqual([words.labels.replay, words.labels.next], ['Watch again', 'Continue']);
  assert.equal(wordsFor(['de']).language, 'en');
  assert.equal(wordsFor(['de', 'zh-CN'])('start'), '开始观看', 'the next language one reads comes before English');
});
test('a number has the form its language asks for; one that is missing gives the usual one', () => {
  assert.deepEqual(
    [1, 2].map((n) => wordsFor(['en'])('choices', { n })),
    ['1 choice', '2 choices'],
  );
  assert.equal(wordsFor(['zh'])('choices', { n: 1 }), '1 个选择');
  const ru = wordsFor(['ru'], { ru: { choices: { one: '{n} выбор', few: '{n} выбора', other: '{n} выборов' } } });
  assert.deepEqual(
    [1, 3, 5, 21].map((n) => ru('choices', { n })),
    ['1 выбор', '3 выбора', '5 выборов', '21 выбор'],
  );
  assert.equal(
    wordsFor(['ru'], { ru: { choices: { one: '{n} выбор' } } })('choices', { n: 1 }),
    '1 choice',
    'without the usual form it is no word',
  );
});
test('a version says where it is new and who wrote it, in one sentence', () => {
  const say = (tag, at) => {
    const words = wordsFor([tag]);
    return words('newFromBy', { at: words.list(at), name: 'Bo' });
  };
  assert.equal(say('en', ['Two hundred people']), 'new from “Two hundred people” on, by Bo');
  assert.equal(say('zh', ['两百个人']), '从「两百个人」起，由 Bo 新写');
  assert.equal(say('en', ['A', 'B']), 'new from “A” and “B” on, by Bo');
  assert.equal(say('zh', ['A', 'B']), '从「A」和「B」起，由 Bo 新写');
});
test('a viewer gets the language they read best, of those the story is told in', () => {
  const story = (languages, title = 'T') => ({ episode: { title }, languages, nodes: {} });
  const told = (reads, languages, title) => toldIn(story(languages, title), reads);
  assert.equal(told(['fr', 'ar', 'en'], { default: 'en', text: ['en', 'ar'] }), 'ar');
  assert.equal(told(['fr'], { default: 'ar', text: ['ar'] }), 'ar');
  assert.equal(told(['zh-TW'], { default: 'zh-Hans', text: ['zh-Hans', 'zh-Hant'] }), 'zh-Hant');
  assert.equal(told(['zh-CN'], { default: 'en', text: ['en', 'zh'] }), 'zh');
  assert.equal(told(['fr-FR'], { default: 'en' }, { en: 'T', fr: 'T' }), 'fr', 'also where the story does not list its languages');
  assert.equal(nearest(['', 'not a tag', 'pt-PT'], ['es', 'pt-BR']), 'pt-BR');
  const nodes = {
    s1: { kind: 'scene', title: { en: 'Rain', ar: 'مطر' }, next: 'e1' },
    e1: { kind: 'ending', title: { en: 'Home', ar: 'البيت' } },
  };
  const manifest = {
    format: 'interactive-story',
    formatVersion: 1,
    storyId: 'abcdefghij',
    episode: { title: 'T', aspect: '9:16', genre: { en: 'A lesson', ar: 'درس' } },
    languages: { default: 'en', text: ['en', 'ar'] },
    start: 's1',
    nodes,
    clips: {},
    files: [],
  };
  const read = (language) => readPackage(manifest, 'abcdefghij', new URL('https://a.b/manifest.json'), { language });
  assert.deepEqual([read(['ar-EG']).tongue, read(['ar-EG']).endings[0].title], ['ar', 'البيت']);
  assert.deepEqual([read('de').tongue, read('de').endings[0].title], ['en', 'Home']);
});
test('from the right where one writes so; room where signs hang together or stand high', () => {
  assert.deepEqual(
    ['ar', 'he', 'fa', 'ur', 'en', 'ja', 'th', 'az', 'pa-Arab'].map((tag) => writing(tag).dir),
    ['rtl', 'rtl', 'rtl', 'rtl', 'ltr', 'ltr', 'ltr', 'ltr', 'rtl'],
  );
  assert.deepEqual(
    ['ar', 'hi', 'th', 'he', 'en', 'zh', 'ko', 'ru', 'vi'].map((tag) => writing(tag)['data-script']),
    ['tall', 'tall', 'tall', undefined, undefined, undefined, undefined, undefined, undefined],
  );
});
test('a page at the address of the story itself does not lead there again', () => {
  const url = 'https://example.org/door/';
  for (const page of [url, `${url}index.html`, `${url}?lang=en#x`]) assert.equal(isHere(url, page), true, page);
  for (const page of ['https://example.org/other/', 'file:///tmp/door/index.html', 'http://example.org/door/'])
    assert.equal(isHere(url, page), false, page);
  assert.equal(isHere('https://example.org/watch/a.html', 'https://example.org/watch/a.html?f=1'), true);
});
