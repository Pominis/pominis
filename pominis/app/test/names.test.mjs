// Whose name is said: ours to a person, to an assistant and to a service; and what others have made stays theirs, with their licences (../names.mjs, ../licences.mjs).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../../brand.mjs';
import { changes, named } from '../../dev/ours.mjs';
import { RULES, inCode, inWords, says } from '../names.mjs';
import { ruled } from '../../page/rules.mjs';
import { asText, forPage, licences } from '../licences.mjs';
import { asTyped } from '../../page/steps.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const files = ['apps/desktop/src', 'packages/openfilm', 'plugins'].flatMap((dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile() && !/node_modules|\/dist(\/|$)/.test(one.parentPath))
    .map((one) => relative(root, join(one.parentPath, one.name))),
);

test('what an assistant reads is the Studio’s: its prompt, every skill, every command', () => {
  const texts = files.filter((file) => /SYSTEM_PROMPT\.md$|\/skills\/.*\.md$/.test(file));
  assert.ok(texts.length > 15);
  for (const file of texts) {
    const now = changes(file) ? named(file, read(file)) : read(file);
    assert.doesNotMatch(now, /(?<![\w./@-])openfilm(?= |`)/, file);
    if (!file.startsWith('plugins/story/'))
      assert.doesNotMatch(now, /(?<![A-Za-z_])OpenFilm(?![A-Za-z_]|\.(?:aep|jsx|unitypackage|hda))/, file); // but for names a connector gives to files and things in them
  }
  assert.match(named('packages/openfilm/SYSTEM_PROMPT.md', read('packages/openfilm/SYSTEM_PROMPT.md')), /^# Pominis Studio\n/);
  assert.match(named('plugins/canvas/skills/canvas/SKILL.md', read('plugins/canvas/skills/canvas/SKILL.md')), /`pominis canvas apply/);
});

test('names things are found by stay, so that a project opens in both programs', () => {
  for (const kept of [
    '.openfilm/canvas.json',
    'openfilm/kernel/zip',
    'OPENFILM_HOME',
    'x-openfilm-session',
    'https://openfilm.dev/library/a.json',
    'openfilm.json',
    'dev.openfilm',
  ])
    assert.equal(inWords(kept), kept);
  const layout = "const NOTE = 'NOTE OpenFilm subtitle layout v1 ';";
  assert.equal(inCode(layout, 'a.mjs'), layout, 'a mark in a file of the person’s');
  for (const file of files.filter((one) => one.endsWith('.mjs') && says(one))) {
    const now = named(file, read(file));
    const was = RULES.reduce((text, rule) => (rule.file === file ? ruled(text, rule) : text), read(file)); // a rule may say one more of them itself
    const marks = (text) => (text.match(/\.openfilm\b|OPENFILM_\w+|x-openfilm-\w+|openfilm\/(?!pominis\/)[\w./-]+/g) ?? []).sort().join(); // openfilm/pominis/… is ours, where it lies in the app
    if (was !== now && !file.endsWith('openfilm-command.mjs')) assert.equal(marks(now), marks(was), file);
  }
});

test('a comment is no saying, and what others have made is not said to be ours', () => {
  assert.equal(inCode("// OpenFilm's\nsay('OpenFilm is open');", 'a.mjs'), "// OpenFilm's\nsay('Pominis Studio is open');");
  assert.equal(inWords("OpenFilm's own library has it"), 'the free library has it');
  assert.equal(inWords('OpenFilm 的免费素材库'), '免费素材库');
  assert.equal(inWords('it is not an OpenFilm project'), 'it is not a Pominis Studio project');
  assert.equal(inWords('OpenFilm이 열려 있는 동안, OpenFilm을 종료'), 'Pominis Studio가 열려 있는 동안, Pominis Studio를 종료');
  for (const file of files.filter((one) => /plugin\.json$/.test(one) && changes(one))) {
    const [was, now] = [read(file), named(file, read(file))].map((text) => JSON.parse(text));
    for (const field of ['name', 'author', 'license', 'homepage', 'repository'])
      assert.deepEqual(now[field], was[field], `${file} ${field}`);
  }
  for (const file of files.filter((one) => /LICEN[CS]E|NOTICE|TRADEMARK|-OFL|-MIT/.test(one))) assert.ok(!changes(file), file);
});

test('a command stands in the chat by its name here', () => {
  assert.equal(
    asTyped("'/Users/ada/Library/Application Support/Pominis Studio/bin/pominis' canvas apply a.json"),
    'pominis canvas apply a.json',
  );
  assert.equal(asTyped('openfilm canvas read && openfilm film look 2'), 'pominis canvas read && pominis film look 2');
  assert.equal(asTyped('ls .openfilm/cache && cat openfilm.json'), 'ls .openfilm/cache && cat openfilm.json');
});

test('the licences of everything go along, OpenFilm’s among them, whole', () => {
  const list = licences();
  const theirs = list.find((one) => one.name === 'OpenFilm');
  assert.ok(theirs.text.startsWith(read('packages/openfilm/LICENSE').trim()));
  assert.match(theirs.text, /Copyright \(c\) 2026 OpenFilm contributors/);
  assert.ok(theirs.text.includes(read('THIRD_PARTY_NOTICES.md').trim()));
  for (const one of list) assert.ok(one.where || one.text?.length > 40, one.name);
  for (const name of [
    'FFmpeg',
    'YuNet',
    'OpenFMV',
    'OpenDirector',
    '@fontsource-variable/inter',
    'electron-updater',
    'playwright-core',
    'electron',
    'mammoth',
  ])
    assert.ok(
      list.some((one) => one.name === name),
      name,
    );
  assert.ok(list.findIndex((one) => one.name === 'OpenFilm') > 20, 'one among others, by the alphabet');
  const page = forPage(list);
  assert.equal(page.texts[page.list.find((one) => one.name === 'OpenFilm').text], theirs.text);
  assert.ok(asText(list).includes(theirs.text));
  assert.ok(!('text' in page.list.find((one) => one.name === 'FFmpeg')));
  assert.equal(BRAND.command, 'pominis');
});
