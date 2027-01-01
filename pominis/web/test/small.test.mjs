/** The site's small sizes that go along when a film is published: which, under which names, made once, and never in the way of publishing. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { smallSizes, wantedOf } from '../../community/small.mjs';

const root = mkdtempSync(join(tmpdir(), 'small-'));
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const clip = (name, size, crf) => ff('-f', 'lavfi', '-i', `testsrc2=s=${size}:r=24:d=2`, '-f', 'lavfi', '-i', 'sine=d=2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', crf, '-c:a', 'aac', '-metadata', 'AIGC=yes', '-movflags', '+use_metadata_tags', join(root, name)); // prettier-ignore
let made;
before(() => {
  clip('large.mp4', '1920x1080', '14');
  clip('light.mp4', '320x180', '34');
  writeFileSync(join(root, 'broken.mp4'), 'no film');
  ff('-f', 'lavfi', '-i', 'testsrc=s=900x1600:d=0.1', '-frames:v', '1', join(root, 'one.jpg'));
  const names = { 'clips/large.mp4': 'large.mp4', 'clips/light.mp4': 'light.mp4', 'clips/broken.mp4': 'broken.mp4', 'images/one.jpg': 'one.jpg' }; // prettier-ignore
  const files = Object.entries(names).map(([name, file]) => ({ name, file: join(root, file) }));
  made = {
    files,
    manifest: {
      nodes: { a: { kind: 'scene' }, b: { kind: 'scene' }, c: { kind: 'scene' }, d: { kind: 'scene' }, e: { kind: 'ending' } },
      clips: { a: { file: 'clips/large.mp4' }, b: { file: 'clips/light.mp4' }, c: { file: 'clips/broken.mp4' } },
      pictures: { d: [{ file: 'images/one.jpg' }] },
      files: files.map(({ name, file }) => ({ path: name, sha256: createHash('sha256').update(readFileSync(file)).digest('hex') })),
    },
  };
});
after(() => rmSync(root, { recursive: true, force: true }));

test('clips and what one sees of each scene, each once, also of pictures that move and are told in several languages', () => {
  const { clips, shots } = wantedOf(made.manifest);
  assert.deepEqual(clips, ['clips/large.mp4', 'clips/light.mp4', 'clips/broken.mp4']);
  assert.deepEqual(shots, [...clips, 'images/one.jpg']);
  const moving = { nodes: { s: {} }, pictures: { s: [{ file: { en: 'images/a.jpg' }, video: { en: 'clips/a.mp4', zh: 'clips/b.mp4' } }] } };
  assert.deepEqual(wantedOf(moving), { clips: ['clips/a.mp4', 'clips/b.mp4'], shots: ['images/a.jpg'] });
});
/** The still small ones are WebP, which not every ffmpeg can write (Homebrew's cannot): then the pictures go as they are. */
const webp = /libwebp/.test(execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }));
test('a large clip goes along in 720 lines with its mark, a light one is named as it is, a broken one keeps nobody from publishing', async () => {
  const said = [];
  const far = [];
  const out = await smallSizes(root, made, { log: (line) => said.push(line), progress: (now) => far.push(`${now.done}/${now.of}`) });
  const by = new Map(out.map((one) => [one.name, one]));
  assert.deepEqual([...by.keys()].sort(), ['small/clips/large.mp4', 'small/clips/large.mp4.webp', 'small/clips/light.mp4.webp', 'small/images/one.jpg.webp', 'small/one.json'].filter((name) => webp || !name.endsWith('.webp'))); // prettier-ignore
  assert.deepEqual(JSON.parse(by.get('small/one.json').data), ['clips/light.mp4']);
  const { streams, format } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', by.get('small/clips/large.mp4').file])); // prettier-ignore
  const film = streams.find((one) => one.codec_type === 'video');
  assert.deepEqual([film.width, film.height, film.nb_frames, format.tags.AIGC], [1280, 720, '48', 'yes']);
  assert.equal(said.filter((line) => /broken/.test(line)).length > 0, true);
  assert.deepEqual([far[0], far.at(-1)], ['0/3', '3/3']);
});
test('what was made is there for the next version, and what no film has any more goes', async () => {
  const large = async (given) => (await smallSizes(root, given)).find((one) => one.name === 'small/clips/large.mp4')?.file;
  const first = await large(made);
  const { mtimeMs } = statSync(first);
  assert.equal(await large(made), first);
  assert.equal(statSync(first).mtimeMs, mtimeMs);
  const { a: _gone, ...clips } = made.manifest.clips;
  await smallSizes(root, { ...made, manifest: { ...made.manifest, clips } });
  assert.throws(() => statSync(first));
});
test('stopped, it stops', async () => {
  const stop = new AbortController();
  stop.abort(new Error('stopped'));
  await assert.rejects(smallSizes(root, made, { signal: stop.signal }), /stopped/);
});
