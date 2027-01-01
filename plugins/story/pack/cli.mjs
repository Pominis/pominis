/**
 * node plugins/story/pack/cli.mjs <project folder> <out.zip>      a story as one file, without the Studio: Node and ffmpeg are enough
 * node plugins/story/pack/cli.mjs --check <file.zip>              whether a file is a story, whole and as the format says
 * Nothing of a service or of Pominis is asked. The same code as the Share window (share.mjs).
 */
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { openStory } from '../core.mjs';
import { offline, writeZip } from './offline.mjs';
import { pack } from './pack.mjs';
import { openPackage } from './open.mjs';
import { maker } from '../leave.mjs';
import { CREDITS } from '../credits.mjs';

const [first, second] = process.argv.slice(2);
if (first === '--check' && second) {
  const found = await openPackage(resolve(second));
  try {
    await found.verify();
    console.log(JSON.stringify({ storyId: found.manifest.storyId, files: found.manifest.files.length }));
  } finally {
    await found.close();
  }
} else if (first && second) {
  const root = resolve(first);
  const out = resolve(second);
  const opened = openStory(JSON.parse(await readFile(join(root, 'story/story.json'), 'utf8')));
  if (!opened.ok) throw new Error(`story/story.json: ${opened.findings[0].code}`);
  const keep = process.env.POMINIS_KEEP ?? join(root, '.openfilm/cache/pominis-share');
  let told = 0;
  const made = await pack({
    root,
    story: opened.story,
    me: await maker(),
    keep,
    again: process.env.POMINIS_AGAIN !== 'no',
    ...(process.env.POMINIS_JOBS ? { jobs: Number(process.env.POMINIS_JOBS) } : {}),
    progress: ({ done, of, seconds }) => {
      if (performance.now() - told > 2000) {
        told = performance.now();
        console.error(`${Math.round((100 * done) / Math.max(1, of))} %, about ${seconds} s`);
      }
    },
  });
  const whole = await offline({ ...made, credits: await readFile(join(root, CREDITS)).catch(() => null) });
  await mkdir(dirname(out), { recursive: true });
  await writeZip(out, whole);
  console.log(
    JSON.stringify({
      out,
      files: whole.entries.length,
      made: made.made,
      seconds: Number((performance.now() / 1000).toFixed(1)),
      packing: Number(made.seconds.toFixed(1)),
      left: made.left,
    }),
  );
} else {
  console.error('node plugins/story/pack/cli.mjs <project folder> <out.zip>');
  process.exit(1);
}
