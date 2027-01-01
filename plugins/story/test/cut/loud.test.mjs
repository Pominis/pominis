/** How loud: a voice with one shout in it is as loud as the others, nothing peaks above -1 dB, when it comes in and when it leaves in a package. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import test, { after, before } from 'node:test';
import { level, measure } from '../../../../pominis/money/level.mjs';
import { clip, sound } from '../../pack/media.mjs';

let root;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
before(async () => {
  root = await mkdtemp(path(tmpdir(), 'loud-'));
  await mkdir(path(root, 'a'));
  // three seconds that somebody speaks, quietly, and a short shout that stands 12 dB above the rest
  ff(
    '-f',
    'lavfi',
    '-i',
    'aevalsrc=(0.17+0.5*between(t\\,1\\,1.03))*(sin(2*PI*190*t)+0.5*sin(2*PI*570*t))*(0.6+0.4*sin(2*PI*3*t)):d=3:s=48000',
    path(root, 'a/shout.wav'),
  );
  ff('-f', 'lavfi', '-i', 'aevalsrc=0.3*sin(2*PI*200*t):d=3:s=48000', path(root, 'a/even.wav'));
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=108x192:d=3',
    '-i',
    path(root, 'a/shout.wav'),
    '-pix_fmt',
    'yuv420p',
    '-af',
    'volume=1.2',
    '-c:a',
    'aac',
    path(root, 'a/film.mp4'),
  );
});
after(() => rm(root, { recursive: true, force: true }));
const fine = (is, least = -16) => {
  assert.ok(is.lufs >= least && is.lufs <= -13, `${is.lufs} LUFS`);
  assert.ok(is.peak <= -1, `peak ${is.peak}`);
};

test('a voice that comes in is as loud as the others, shout or not', async () => {
  const was = await measure(path(root, 'a/shout.wav'));
  assert.ok(was.peak - was.lufs > 16, `${was.lufs}, ${was.peak}: its peak stood in the way`);
  for (const name of ['shout', 'even']) {
    await copyFile(path(root, `a/${name}.wav`), path(root, `a/in-${name}.wav`));
    const said = await level(root, `a/in-${name}.wav`, 'tts');
    const is = await measure(path(root, said.path));
    fine(is);
    assert.ok(Math.abs(said.lufs - is.lufs) < 0.3, 'and that is what is noted');
    assert.ok(Math.abs(is.seconds - 3) < 0.05);
  }
});
test('so it is in the package, also one that was made before; a sound and a scene that is a film never peak above it', async () => {
  await sound(path(root, 'a/shout.wav'), path(root, 'a/out.m4a'), { kind: 'voice' });
  fine(await measure(path(root, 'a/out.m4a')));
  await sound(path(root, 'a/shout.wav'), path(root, 'a/quiet.m4a'), { kind: 'voice', quiet: true });
  const quiet = await measure(path(root, 'a/quiet.m4a'));
  assert.ok(quiet.lufs < -18, 'who wants it quiet has it quiet');
  await sound(path(root, 'a/shout.wav'), path(root, 'a/sound.m4a'), { kind: 'sound' });
  assert.ok((await measure(path(root, 'a/sound.m4a'))).peak <= -1);
  await clip(path(root, 'a/film.mp4'), path(root, 'a/scene.mp4'));
  assert.ok((await measure(path(root, 'a/scene.mp4'))).peak <= -1);
});
