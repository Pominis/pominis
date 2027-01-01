/**
 * The last frame of a film as a picture of the project: what the next scene begins with when it goes on from there, and what stands under a
 * question in the video of one way. Taken on this computer, for nothing; under a name made of the film's, so it is taken once.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
const run = promisify(execFile);

/** What it is called; `of`: the picture the film begins with, which gives it its name, so that it counts as that picture (pictures.mjs `pictureOf`). */
export const endName = (film, of = null) =>
  `${
    of
      ? of.replace(/\.\w+$/, '')
      : `assets/image/${film
          .split('/')
          .pop()
          .replace(/\.\w+$/, '')}`
  }-end-${createHash('sha256').update(film).digest('hex').slice(0, 6)}.png`;
/** `comes(path)`: told before it is written. Null: the film cannot be read. */
export async function lastFrame(root, film, { of = null, comes = null } = {}) {
  const end = endName(film, of);
  if (existsSync(join(root, end))) return end;
  await mkdir(dirname(join(root, end)), { recursive: true });
  await comes?.(end);
  await run('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-sseof', '-0.5', '-i', join(root, film), '-update', '1', join(root, end)]).catch(
    (error) => console.error(`its last frame: ${error.message}`),
  );
  return existsSync(join(root, end)) ? end : null;
}
