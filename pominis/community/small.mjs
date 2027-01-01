/**
 * The site's small sizes, made in the maker's own tab while a film is published: every clip a second time in 720 lines, for telephones and slow lines,
 * and a still of what one sees in each scene. They lie beside the manifest under small/ and stand in no list of the story. The site compares each with
 * its clip and takes it over (be: works/small-brought.ts); what is missing or not right it makes itself, as it always did. So nothing here keeps
 * anybody from publishing: a clip that cannot be made small goes without.
 *
 * `small/one.json` names the clips of which a small size would save nothing.
 *
 * What was made once is kept with the project, by what is in the clip: the next version of a film sends it again at once.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { marksOf, probe, run } from '../../plugins/story/pack/media.mjs';

const KEPT = '.openfilm/cache/pominis-small';
/** The same as the site's own (be: works/small-worker.ts): the shorter side, how it looks, what a heavy moment may weigh, what is small as it is, what it has to save. */
const LINES = 720;
const LOOKS = { crf: '23', most: 2500 };
const LIGHT = 1_800_000;
const WORTH = 2 / 3;
const STILL = 360;
/** Another way of making them makes them anew. */
const WAY = '1';

const even = (n) => 2 * Math.round(n / 2);
/** What of a story the site wants small, as it reads it itself: its clips and the pictures that move; and what one sees of each scene. */
export function wantedOf(manifest) {
  const named = (one) => (typeof one === 'string' ? [one] : Object.values(one ?? {}));
  const pictures = Object.values(manifest.pictures ?? {}).flat();
  const clips = [...Object.values(manifest.clips ?? {}).map((one) => one.file), ...pictures.flatMap((one) => named(one.video))];
  const shots = Object.keys(manifest.nodes).flatMap(
    (id) => manifest.clips?.[id]?.file ?? (manifest.pictures?.[id] ?? []).flatMap((one) => named(one.file)),
  );
  return { clips: [...new Set(clips)].filter((name) => name.endsWith('.mp4')), shots: [...new Set(shots)] };
}
const whole = async (path) => ((await stat(path).catch(() => null))?.size ?? 0) > 0;

/** A clip in small at `to`; false: it is small as it is, or nothing is saved, and it keeps its one size. */
async function smaller(from, to, signal) {
  const { video, audio, seconds, tags } = await probe(from, signal);
  const long = video?.seconds ?? seconds;
  const { size } = await stat(from);
  if (!video || !(long > 0)) return false;
  const [w, h] = [video.width, video.height];
  const short = Math.min(w, h);
  if (short <= LINES && (size * 8) / long <= LIGHT) return false;
  if (/2084|b67/.test(video.transfer ?? '')) return false; // the colours of a brighter screen
  const by = Math.min(1, LINES / short);
  const marks = await marksOf(from, tags);
  const part = `${to}.${process.pid}.mp4`;
  try {
    await run(
      'ffmpeg',
      [
        ...['-nostdin', '-v', 'error', '-y', '-i', from, '-map', '0:v:0', '-map', '0:a:0?'],
        ...['-vf', `scale=${even(w * by)}:${even(h * by)}`],
        ...['-c:v', 'libx264', '-crf', LOOKS.crf, '-maxrate', `${LOOKS.most}k`, '-g', '96', '-pix_fmt', 'yuv420p'],
        ...(!audio
          ? ['-an']
          : audio.codec === 'aac' && audio.profile === 'LC' && audio.channels <= 2
          ? ['-c:a', 'copy']
          : ['-c:a', 'aac', '-b:a', '160k']),
        ...[...marks.args, '-f', 'mp4', part],
      ],
      signal,
    );
    await marks.add(part);
    if ((await stat(part)).size > size * WORTH) return false;
    await rename(part, to);
    return true;
  } finally {
    await rm(part, { force: true });
  }
}
/** A still of a clip out of its first seconds, or a picture in small. */
async function still(from, to, signal) {
  const { video, seconds } = await probe(from, signal);
  if (!video) return false;
  const by = Math.min(1, STILL / Math.min(video.width, video.height));
  const film = /\.mp4$/.test(from);
  const at = film ? Math.min(2, ((video.seconds ?? seconds ?? 0) * 2) / 5) : 0;
  const part = `${to}.${process.pid}.webp`;
  try {
    await run(
      'ffmpeg',
      [
        ...['-nostdin', '-v', 'error', '-y', ...(at ? ['-ss', at.toFixed(3)] : []), '-i', from, '-frames:v', '1'],
        ...['-vf', `scale=${even(video.width * by)}:${even(video.height * by)}`, '-c:v', 'libwebp', '-quality', '76', part],
      ],
      signal,
    );
    await rename(part, to);
    return true;
  } finally {
    await rm(part, { force: true });
  }
}
/**
 * `files`: what the package has, [{ name, file }]. Gives what goes along, [{ name, file }]. `progress({ done, of })`: how many of the clips. One that
 * fails is left out; stopped, it stops.
 */
export async function smallSizes(root, { manifest, files }, { signal, progress = () => {}, log = () => {} } = {}) {
  const folder = join(root, KEPT);
  await mkdir(folder, { recursive: true });
  const { clips, shots } = wantedOf(manifest);
  const where = new Map(files.map((one) => [one.name, one.file]));
  const hash = new Map(manifest.files.map((one) => [one.path, one.sha256]));
  const used = new Set();
  const out = [];
  const one = []; // clips that keep their one size: said, or the site would try it once more
  let done = 0;
  const each = async (name, ending, make) => {
    const from = where.get(name);
    if (!from) return;
    const kept = `${createHash('sha256')
      .update(`${WAY} ${ending} ${hash.get(name)}`)
      .digest('hex')
      .slice(0, 24)}.${ending}`;
    const to = join(folder, kept);
    const none = `${to}.none`; // looked at before: it keeps its one size
    try {
      if (!(await whole(to)) && !(await whole(none)) && !(await make(from, to, signal)))
        await run('/bin/sh', ['-c', 'echo 1 > "$0"', none]);
      used.add(kept).add(`${kept}.none`);
      if (ending === 'mp4' && (await whole(none))) one.push(name);
      if (await whole(to)) out.push({ name: `small/${name}${ending === 'webp' ? '.webp' : ''}`, file: to });
    } catch (error) {
      signal?.throwIfAborted();
      log(`small size of ${name}: ${error.message}`);
    }
  };
  progress({ done, of: clips.length });
  for (const name of clips) {
    await each(name, 'mp4', smaller);
    progress({ done: (done += 1), of: clips.length });
  }
  for (const name of shots) await each(name, 'webp', still);
  if (one.length) out.push({ name: 'small/one.json', data: Buffer.from(JSON.stringify(one)) });
  for (const name of await readdir(folder)) if (!used.has(name)) await rm(join(folder, name), { force: true }); // of a film as it was before
  return out;
}
