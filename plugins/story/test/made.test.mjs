/** What a story's pictures were made with goes along with it where others may write on, and is there again where it arrives (made.mjs, remade.mjs).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fingerprint } from '../../../packages/openfilm/src/media-fingerprint.mjs';
import { madeIn, madeWith, recordOf } from '../made.mjs';
import { remade, stillKnown } from '../remade.mjs';

const home = await mkdtemp(join(tmpdir(), 'made-'));
after(() => rm(home, { recursive: true, force: true }));
const folder = async (name, files = {}) => {
  const root = join(home, name);
  for (const [file, text] of Object.entries(files)) {
    await mkdir(join(root, file, '..'), { recursive: true });
    await writeFile(join(root, file), typeof text === 'string' ? text : JSON.stringify(text));
  }
  return root;
};
const asked = (path, prompt, more = {}) => ({
  path,
  verb: 'image',
  at: 1,
  via: 'openfilm',
  by: 'x',
  model: 'openai/gpt-image',
  args: { prompt, ratio: '9:16', frames: 9 },
  refs: [],
  ask: 'a',
  ...more,
});

test('the words, the model, the settings that say something and the files it was given, by the names of the package', async () => {
  const root = await folder('one', {
    '.openfilm/media-made.json': {
      version: 1,
      made: {
        a: asked('assets/face.png', 'Mara, thirty'),
        b: asked('assets/s1.png', 'an older take'),
        c: asked('assets/s1.png', 'Mara at the door', {
          at: 5,
          refs: [
            { as: 'image', path: 'assets/face.png' },
            { as: 'image', path: 'assets/gone.png' },
          ],
        }),
        d: asked('assets/line.wav', undefined, { verb: 'tts', args: { text: 'Who is it?' } }),
        e: asked('assets/unused.png', 'nobody sees it'),
      },
    },
  });
  const made = madeIn(await madeWith(root), [
    ['assets/face.png', 'images/face.jpg'],
    ['assets/s1.png', 'images/s1.jpg'],
    ['assets/line.wav', 'audio/line.m4a'],
    ['assets/own.png', 'images/own.jpg'],
  ]);
  assert.deepEqual(made, {
    'images/face.jpg': { kind: 'image', prompt: 'Mara, thirty', model: 'openai/gpt-image', via: 'openfilm', settings: { ratio: '9:16' } },
    'images/s1.jpg': {
      kind: 'image',
      prompt: 'Mara at the door',
      model: 'openai/gpt-image',
      via: 'openfilm',
      settings: { ratio: '9:16' },
      from: ['images/face.jpg'],
    },
  });
  assert.equal(madeIn(await madeWith(join(home, 'nobody')), [['a', 'b']]), undefined);
  /* kept as PNG where the service sent WebP; and the first picture of a clip was not asked for as one */
  const more = { 'assets/s2.webp': { kind: 'image', prompt: 'A platform' }, 'assets/c.mp4': { kind: 'video', prompt: 'It moves' } };
  assert.deepEqual(
    madeIn(more, [
      ['assets/s2.png', 'images/s2.jpg'],
      ['assets/c.mp4', 'images/cover.jpg'],
      ['assets/c.mp4', 'clips/c.mp4'],
    ]),
    { 'images/s2.jpg': { kind: 'image', prompt: 'A platform' }, 'clips/c.mp4': { kind: 'video', prompt: 'It moves' } },
  );
});

test('a package comes from anybody: only words are taken for words, and only its own files for files', () => {
  const own = (file) => (file === 'images/a.jpg' ? file : null);
  assert.equal(recordOf({ kind: 'image' }), null);
  assert.equal(recordOf({ kind: 'run', prompt: 'x' }), null);
  assert.equal(recordOf('x'), null);
  assert.deepEqual(
    recordOf(
      {
        kind: 'image',
        prompt: ` ${'x'.repeat(40_000)}`,
        model: { a: 1 },
        settings: { ratio: ['1'], size: '1k', evil: 'y' },
        from: ['../../etc', 'images/a.jpg', 7],
      },
      own,
    ),
    {
      kind: 'image',
      prompt: 'x'.repeat(40_000),
      settings: { size: '1k' },
      from: ['images/a.jpg'],
    },
  );
});

test("where it arrives OpenFilm's own record has it, by the file's fingerprint, and nothing is written over", async () => {
  const root = await folder('two', { 'assets/story/images/a.jpg': 'a picture', 'assets/story/images/b.jpg': 'another' });
  const files = [{ path: 'images/a.jpg' }, { path: 'images/b.jpg' }, { path: 'images/lost.jpg' }];
  const made = {
    'images/a.jpg': { kind: 'image', prompt: 'A door', model: 'm', from: ['images/b.jpg'] },
    'images/lost.jpg': { kind: 'image', prompt: 'x' },
    'images/c.jpg': { kind: 'image', prompt: 'x' },
  };
  await remade(root, { files, notes: { x: { made } } }, 'assets/story/');
  const kept = JSON.parse(await readFile(join(root, '.openfilm/media-made.json'), 'utf8'));
  const print = await fingerprint(join(root, 'assets/story/images/a.jpg'));
  assert.deepEqual(Object.keys(kept.made), [print]);
  assert.deepEqual(
    [kept.made[print].args.prompt, kept.made[print].path, kept.made[print].refs[0].path],
    ['A door', 'assets/story/images/a.jpg', 'assets/story/images/b.jpg'],
  );
  const { readMade } = await import('../../../packages/openfilm/studio/server/media-made.mjs');
  assert.equal(readMade(root)[print].model, 'm', 'as OpenFilm reads it');
  await remade(root, { files, notes: { x: { made: { 'images/b.jpg': { kind: 'image', prompt: 'B' } } } } }, 'assets/story/');
  assert.deepEqual(Object.keys(JSON.parse(await readFile(join(root, '.openfilm/media-made.json'), 'utf8')).made), [print]);
  await remade(await folder('three'), { files, notes: {} }, 'assets/story/');
});

test('a picture that is kept in another form than it came in keeps the words it was asked for with', async () => {
  const { readMade, noteMade } = await import('../../../packages/openfilm/studio/server/media-made.mjs');
  const root = await folder('four', { 'assets/a.webp': 'as it came', 'assets/a.png': 'as it is kept', 'assets/face.png': 'a face' });
  await noteMade(root, {
    verb: 'image',
    args: { prompt: 'A door', ratio: '9:16', ref: ['assets/face.png'] },
    paths: ['ref'],
    via: 'openfilm',
    by: 'x',
    model: 'm',
    files: ['assets/a.webp'],
    now: 7,
  });
  await stillKnown(root, 'assets/a.webp', 'assets/a.png');
  await stillKnown(root, 'assets/none.webp', 'assets/face.png');
  const made = readMade(root);
  const one = made[await fingerprint(join(root, 'assets/a.png'))];
  assert.deepEqual([one.path, one.at, one.model, one.args.prompt, one.refs[0].path], ['assets/a.png', 7, 'm', 'A door', 'assets/face.png']);
  assert.equal(Object.keys(made).length, 2);
});
