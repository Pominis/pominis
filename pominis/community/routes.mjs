/**
 * What our half of the community asks for, under `/api/pominis/` (../money/routes.mjs); what OpenFilm's own window asks for goes OpenFilm's way
 * (community-share.mjs) to the same server. The person's alone: no assistant plays, publishes or takes a story here.
 *
 *   GET  work/<id>              its page: endings, the ones reached, whose, from which story, whether others may change it (stories.ts of the backend)
 *   GET  work/<id>/play         { folder, manifest, texts } for the player
 *   GET  work/<id>/picture      its picture without the title in it, where there is one
 *   POST work/<id>/happened     what the player said; an ending reached here is reached on the website, for somebody signed in
 *   GET  player/…               the player itself, on a page that takes its story from the frame it stands in
 *   GET  publish/<project>      { signedIn, work, job }: how the story stands there; publish/<project>/now: only how far it is
 *   POST publish/<project>      { kind, age, state, open, project } publishes it, or its new version;  publish/<project>/stop
 *   GET  front, poster/<id>, clip/<id>, POST front/<id>   what the first page shows of the website (front.mjs)
 *   GET  stories                one's own: { signedIn, name, there, here }, those of the community and those of this computer
 */
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { accountKey, ask } from '../../packages/openfilm/studio/server/community-share.mjs';
import { HttpError, json, readJson } from '../../packages/openfilm/studio/server/http.mjs';
import { listProjects, projectById } from '../../packages/openfilm/studio/server/projects.mjs';
import { openStory, pickText } from '../../plugins/story/core.mjs';
import { noteOf } from '../../plugins/story/leave.mjs';
import { PLAYER } from '../../plugins/story/pack/offline.mjs';
import { STORY, parse } from '../../plugins/story/plan.mjs';
import { frontRoute } from './front.mjs';
import { publish, publishNow, standing, stopPublishing } from './publish.mjs';

/** A work's picture comes through here: where the community answers the Studio is an address that the person's browser need not reach (online it is the online Studio's server own way out). */
async function picture(res, id) {
  const answer = await fetch(`${process.env.POMINIS_COMMUNITY}${WORKS}${id}/picture`, { signal: AbortSignal.timeout(8000) }).catch(
    () => null,
  );
  const kind = (answer?.headers.get('content-type') ?? '').split(';')[0];
  const data = answer?.ok && /^image\/(webp|jpeg|png|avif)$/.test(kind) ? Buffer.from(await answer.arrayBuffer()) : null;
  if (!data || data.length > 8 * 2 ** 20) throw new HttpError(404, 'no such picture');
  res.writeHead(200, { 'content-type': kind, 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff' });
  res.end(data);
}

const WORKS = '/v1/community/works/';
const ID = /^[a-z0-9]{6,40}$/;
const SAMPLE = '.openfilm/sample.json'; // the example that comes with the Studio (sample.mjs)
const TOLD = ['open', 'start', 'choice', 'pick', 'end', 'place'];

async function storyIn(root) {
  try {
    const opened = openStory(parse(await readFile(join(root, STORY), 'utf8')));
    return opened.ok ? opened.story : null;
  } catch {
    return null;
  }
}

/** Nothing that comes with a story is ever run: scripts from this folder only, as the website says it. */
const page = (script) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <meta name="referrer" content="no-referrer" />
    <link rel="icon" href="data:," />
    <title></title>
    <script src="./episode.js"></script>
    <script defer src="./assets/${script}"></script>
  </head>
  <body style="background: #000">
    <div id="root" data-offline></div>
  </body>
</html>
`;
const RULES =
  "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src * data:; media-src * data: blob:; connect-src *; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const EPISODE = 'try { window.pominisEpisode = window.frameElement.pominisEpisode; } catch {}\n'; // it lies on the frame's own element
async function player(res, parts) {
  const [script] = readdirSync(join(PLAYER, 'assets'));
  const said = (type, more = {}) =>
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...more });
  const what = parts.join('/') || 'index.html';
  if (what === 'index.html') return said('text/html; charset=utf-8', { 'content-security-policy': RULES }), res.end(page(script));
  if (what === 'episode.js') return said('text/javascript'), res.end(EPISODE);
  if (what !== `assets/${script}`) throw new HttpError(404, 'no such file');
  said('text/javascript');
  await pipeline(createReadStream(join(PLAYER, 'assets', script)), res).catch(() => {});
}

export async function communityRoute(req, res, parts, url, studio) {
  if (studio.caller !== 'person') throw new HttpError(403, 'what somebody plays and publishes is their own doing');
  const [area, id, what] = parts;
  const lang = /^zh/i.test(url.searchParams.get('lang') ?? '') ? 'zh' : 'en';
  const get = req.method === 'GET';
  if (area === 'front' || area === 'poster' || area === 'clip') return frontRoute(req, res, parts, url);
  if (area === 'player' && get) return player(res, parts.slice(1));
  if (area === 'stories' && get && parts.length === 1) {
    const key = await accountKey();
    const [there, me, here] = await Promise.all([
      key ? ask('GET', `/v1/community/stories?lang=${lang}`, { key }).catch(() => null) : null,
      key ? ask('GET', '/v1/community/profile', { key }).catch(() => null) : null,
      Promise.all(
        (
          await listProjects()
        )
          .filter(({ missing }) => !missing)
          .map(async ({ id, path }) => {
            const story = existsSync(join(path, SAMPLE)) ? null : await storyIn(path);
            return (
              story && {
                id,
                title: pickText(story.episode.title, story.languages.default) ?? '',
                there: (await noteOf(path)).work?.id ?? null,
              }
            );
          }),
      ),
    ]);
    return json(res, 200, { signedIn: Boolean(key), name: me?.profile?.name ?? '', there: there?.works ?? [], here: here.filter(Boolean) });
  }
  if (area === 'work' && ID.test(id ?? '') && parts.length <= 3) {
    const key = await accountKey();
    if (get && !what) return json(res, 200, { ...(await ask('GET', `${WORKS}${id}?lang=${lang}`, { key })), signedIn: Boolean(key) });
    if (get && what === 'picture') return picture(res, id);
    if (get && what === 'play') return json(res, 200, await ask('GET', `${WORKS}${id}/play?lang=${lang}`, { key }));
    if (!get && what === 'happened') {
      const event = (await readJson(req, 4096)) ?? {};
      if (!key || !TOLD.includes(event.e)) return json(res, 200, {});
      return json(res, 200, await ask('POST', `${WORKS}${id}/events?lang=${lang}`, { key, body: event }));
    }
  }
  if (area === 'publish' && id && parts.length <= 3) {
    const { path } = await projectById(id);
    if (get && what === 'now') return json(res, 200, { job: publishNow(path) });
    if (!get && what === 'stop') return json(res, 200, (stopPublishing(path), {}));
    const story = await storyIn(path);
    if (!story) throw new HttpError(409, 'there is no story here');
    if (get && !what) return json(res, 200, await standing(path, story, lang));
    if (!get && !what) return json(res, 200, await publish(path, story, (await readJson(req, 4096)) ?? {}, lang));
  }
  throw new HttpError(404, 'no such API');
}
