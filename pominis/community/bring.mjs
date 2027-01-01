/**
 * Somebody's story as a project of one's own: "Remix" on its page. OpenFilm fetches a film's files one by one (fetch-hosted.mjs) and opens the
 * folder; a story is one file, the one its maker sent, so it is fetched and opened as a story file always is here (share.mjs): its people, voices and
 * scenes, and the name of whoever made it, which stays on it. Only what its maker lets others change is given out by our server.
 */
import { randomInt } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { accountKey, ask } from '../../packages/openfilm/studio/server/community-share.mjs';
import { FetchError } from '../../packages/openfilm/studio/server/fetch-error.mjs';
import { projectById } from '../../packages/openfilm/studio/server/projects.mjs';
import { bringBack } from '../../plugins/story/share.mjs';
import { sign } from './publish.mjs';

const MOST = 1100 * 1024 * 1024;
/** `film`: { owner, name } of its address; as fetchHostedProject: the folder it is in now. */
export async function bring({ owner, name }, { signal, onProgress = () => {} } = {}) {
  const part = join(tmpdir(), `pominis-remix-${process.pid}-${randomInt(1e9)}.zip`);
  onProgress({ phase: 'lookup', percent: null, bytes: 0, total: null });
  try {
    const key = await accountKey();
    const { film } = await ask('GET', `/v1/community/films/${owner}/${name}`, { key });
    await sign(key);
    const { maker, page } = await ask('GET', `/v1/community/works/${name}`, { key });
    const [file] = film.files;
    if (file.bytes > MOST) throw new FetchError('It is too big.', 413, 'too-big');
    const res = await fetch(file.url, { signal });
    if (!res.ok || !res.body) throw new FetchError('The story could not be fetched. Check your connection and try again.', 502, 'network');
    let bytes = 0;
    await pipeline(
      Readable.fromWeb(res.body),
      async function* (source) {
        for await (const chunk of source) {
          bytes += chunk.length;
          if (bytes > file.bytes) throw new FetchError('What came is not the story.', 502, 'failed');
          onProgress({ phase: 'download', percent: Math.min(100, Math.round((bytes / file.bytes) * 100)), bytes, total: file.bytes });
          yield chunk;
        }
      },
      createWriteStream(part),
    );
    if (bytes !== file.bytes) throw new FetchError('What came is not the story.', 502, 'network');
    signal?.throwIfAborted();
    const { project } = await bringBack(part, undefined, 0, {
      author: maker.displayName || maker.name,
      ...(/^https:/.test(page) ? { url: page } : {}), // the format knows no other address
    });
    return (await projectById(project.id)).path;
  } catch (error) {
    if (signal?.aborted) throw new FetchError('Cancelled.', 499, 'cancelled');
    if (error instanceof FetchError) throw error;
    if (error?.extra?.code === 'closed') throw new FetchError(error.message, 403, 'access');
    if (error?.status === 404) throw new FetchError('This story is no longer in the community.', 404, 'access');
    if (error?.extra || error?.name === 'TypeError')
      throw new FetchError('The story could not be fetched. Check your connection and try again.', 502, 'network');
    throw error;
  } finally {
    await rm(part, { force: true });
  }
}
