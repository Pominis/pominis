/** A spoken line is listened to: other words are found, words that only sound alike or are written otherwise are not, and nothing is marked where nobody can listen. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { note, noted } from '../level.mjs';
import { alike, listen, listening, misread } from '../listen.mjs';

test('what is heard against what is to be said', () => {
  for (const [words, heard] of [
    ['别出声。是你让我给的。', '別出聲 是你讓我給的'],
    ['照照，还有十分钟。我进来了？', '昭昭，还有十分钟，我进来了。'],
    ['Quiet. You told me to give you this.', 'quiet, you told me to give you this'],
    ['是我。', '十五'],
    ['Aunt He, who was driving that night?', 'Aunt Her who was driving that night'],
  ])
    assert.equal(misread(words, heard), false, `${words} / ${heard}: ${alike(words, heard)}`);
  for (const [words, heard] of [
    ['先问他，那晚是谁开的车。', '先问'],
    ['Ask him first who was driving that night.', 'Ask him'],
    ['你那时候天天吃药，写过很多东西。', '谢谢大家观看'],
    ['我不认识你。', ''],
    ['走吧。妈在茶室，等你敬茶。', '走吧妈在茶室等你敬茶妈在茶室等你敬茶妈在茶室等你敬茶妈在茶室等你敬茶'],
  ])
    assert.equal(misread(words, heard), true, `${words} / ${heard}: ${alike(words, heard)}`);
});
test('one after the other; the mark stands with what was heard; without a listener, or when it fails, nothing is said', async () => {
  const root = await mkdtemp(join(tmpdir(), 'listen-'));
  await mkdir(join(root, 'assets'));
  for (const name of ['a', 'b', 'c']) {
    await writeFile(join(root, `assets/${name}.m4a`), 'x');
    await note(root, `assets/${name}.m4a`, { kind: 'tts', seconds: 2 });
  }
  let told = 0;
  const line = (name, words) => ({
    project: 'p',
    root,
    file: `assets/${name}.m4a`,
    words,
    changed: () => {
      told += 1;
    },
  });
  let at = 0;
  const by = (said) => async () => {
    at += 1;
    assert.equal(at, 1);
    await new Promise((done) => setTimeout(done, 10));
    at -= 1;
    if (said instanceof Error) throw said;
    return said;
  };
  const all = [
    listen(line('a', '先问他，那晚是谁开的车。'), by('你好你好')),
    listen(line('b', '先问他，那晚是谁开的车。'), by(null)),
    listen(line('c', '先问他，那晚是谁开的车。'), by(new Error('stopped'))),
  ];
  assert.equal(listening('p'), true);
  await Promise.all(all);
  assert.equal(listening('p'), false);
  const facts = noted(root);
  assert.deepEqual([facts['assets/a.m4a'].odd, facts['assets/a.m4a'].heard, told], ['other', '你好你好', 1]);
  assert.equal(facts['assets/b.m4a'].odd, undefined);
  assert.equal(facts['assets/c.m4a'].odd, undefined);
});
