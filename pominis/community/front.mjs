/**
 * What the Studio's first page shows of the website: the films of its front page, their posters, and one of them taken apart as a project of one's own.
 * Asked as anybody asks, without anybody's key. When the website does not answer there are none, and the page stands without them.
 *
 *   GET  front?lang=         { films: [{ id, title, name, clip, project }] }: in its order; `name`: as short as it stands on a picture; `clip`: the address of its
 *                            few silent seconds: online where they lie, on the network that is made for that, on one's own computer through here; `project`: its
 *                            maker lets everybody have its project (to be open for a remix is not enough)
 *   GET  poster/<id>         the wide poster of one of these: through here, so that the page asks no other address
 *   GET  clip/<id>           those seconds of any film of the community: online the way to where they lie, here passed on as they come, in the parts that are asked for
 *   POST front/<id>          { project: { id } }: its project, as "Remix" on its page brings it (bring.mjs)
 */
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError, json } from '../../packages/openfilm/studio/server/http.mjs';
import { ask } from '../../packages/openfilm/studio/server/community-share.mjs';
import { listProjects } from '../../packages/openfilm/studio/server/projects.mjs';
import { OUT } from '../web/out.mjs';
import { bring } from './bring.mjs';

const ID = /^[a-z0-9]{6,40}$/;
const MOST = 30;
const BYTES = 4 * 2 ** 20;
const FRESH = 5 * 60_000;
const said = new Map(); // by language: { at, films }
const posters = new Map(); // where each lies, as the front page has said it
const clips = new Map();
const kept = new Map(); // and what lay there

async function films(lang) {
  const was = said.get(lang);
  if (was && Date.now() - was.at < FRESH) return was.films;
  const answer = await fetch(`${process.env.POMINIS_COMMUNITY}/v1/works?view=picked&lang=${lang}`, {
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  }).then((res) => (res.ok ? res.json() : null));
  const works = (answer?.works ?? []).filter((one) => ID.test(one.id) && one.tells === 'film' && one.fronts?.wide).slice(0, MOST);
  for (const one of works) {
    posters.set(one.id, String(one.fronts.wide));
    if (one.fronts.film) clips.set(one.id, String(one.fronts.film));
  }
  const now = works.map((one) => ({
    id: one.id,
    title: String(one.title),
    name: String(one.series?.title || one.title)
      .split(/[:：]/)[0]
      .trim(),
    clip: !clips.has(one.id) ? null : OUT ? clips.get(one.id) : `/api/pominis/clip/${one.id}?${clips.get(one.id).split('/').pop()}`,
    project: one.project === true,
  }));
  if (now.length) said.set(lang, { at: Date.now(), films: now });
  return now;
}
/** A Studio that was asleep has not read the front page yet. */
const known = async (id) => posters.has(id) || (await films('en').catch(() => []));
/** Where they lie; a film that is not on the front page is asked for by itself, once. */
async function clipAt(id) {
  await known(id);
  if (!clips.has(id)) {
    const work = await fetch(`${process.env.POMINIS_COMMUNITY}/v1/works/${id}?lang=en`, {
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    }).then((answer) => (answer.ok ? answer.json() : null));
    if (work?.fronts?.film) clips.set(id, String(work.fronts.film));
  }
  return clips.get(id);
}
async function clip(req, res, id) {
  const lies = await clipAt(id).catch(() => undefined);
  if (!lies) throw new HttpError(404, 'no such clip');
  if (OUT) return res.writeHead(302, { location: lies, 'cache-control': 'private, max-age=3600' }).end();
  const gone = new AbortController();
  res.on('close', () => gone.abort()); // nobody looks any more: the rest of it is not fetched
  const { range } = req.headers;
  const from = await fetch(lies, { redirect: 'error', signal: gone.signal, headers: range ? { range } : {} });
  if (!(from.status === 200 || from.status === 206) || !/^video\/mp4\b/.test(from.headers.get('content-type') ?? '')) {
    gone.abort();
    throw new HttpError(404, 'no such clip');
  }
  const same = ['content-length', 'content-range'].flatMap((name) => (from.headers.has(name) ? [[name, from.headers.get(name)]] : []));
  res.writeHead(from.status, {
    ...Object.fromEntries(same),
    'content-type': 'video/mp4',
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=86400', // another clip has another name in its address
    'x-content-type-options': 'nosniff',
  });
  await pipeline(Readable.fromWeb(from.body), res).catch(() => {});
}
async function poster(id) {
  if (!kept.has(id)) await known(id);
  if (!kept.has(id) && posters.has(id)) {
    const res = await fetch(posters.get(id), { redirect: 'error', signal: AbortSignal.timeout(8000) });
    const kind = (res.headers.get('content-type') ?? '').split(';')[0];
    const data = Buffer.from(await res.arrayBuffer());
    if (res.ok && /^image\/(webp|jpeg|png|avif)$/.test(kind) && data.length <= BYTES) kept.set(id, { kind, data });
  }
  return kept.get(id) ?? null;
}
export async function frontRoute(req, res, [area, id], url) {
  const lang = /^zh/i.test(url.searchParams.get('lang') ?? '') ? 'zh' : 'en';
  if (area === 'front' && !id && req.method === 'GET') return json(res, 200, { films: await films(lang).catch(() => []) });
  if (area === 'poster' && ID.test(id ?? '') && req.method === 'GET') {
    const one = await poster(id).catch(() => null);
    if (!one) throw new HttpError(404, 'no such poster');
    res.writeHead(200, { 'content-type': one.kind, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' });
    return res.end(one.data);
  }
  if (area === 'clip' && ID.test(id ?? '') && req.method === 'GET')
    return clip(req, res, id).catch((error) => {
      if (!res.headersSent) throw error instanceof HttpError ? error : new HttpError(404, 'no such clip');
    });
  if (area === 'front' && ID.test(id ?? '') && req.method === 'POST') {
    const { maker } = await ask('GET', `/v1/community/works/${id}`, {});
    const folder = await bring({ owner: maker.name, name: id });
    const project = (await listProjects()).find((one) => one.path === folder);
    if (!project) throw new HttpError(500, 'the film came, and its project is not found');
    return json(res, 200, { project: { id: project.id } });
  }
  throw new HttpError(404, 'no such API');
}
