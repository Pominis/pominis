/** For library.test.mjs: a Studio as pominis/web/server.mjs starts it, on an internet that is a stand-in: what leaves is written down, openfilm.dev answers with a library of a few things. */
import { published, officialPacks, serveCommunity } from '../../../packages/openfilm/studio/fake-community.mjs';
const library = await serveCommunity({ pub: published(officialPacks()) });
const at = library.url.replace(/\/v1$/, '');
const here = globalThis.fetch;
const left = [];
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (/^(127\.0\.0\.1|localhost)$/.test(url.hostname)) return here(input, init);
  left.push({
    method: init?.method ?? 'GET',
    url: url.href,
    ...(init?.body ? { body: String(init.body) } : {}),
    key: new Headers(init?.headers).has('authorization'),
  });
  if (url.pathname === '/v1/library/search') return Response.json({ found: [] });
  if (url.pathname.startsWith('/library/community/'))
    return here(`${at}${url.pathname.slice('/library/community'.length)}`, { signal: init?.signal });
  throw new TypeError('fetch failed');
};
const { unasked } = await import('../quiet.mjs');
const { startStudio } = await import('../../../packages/openfilm/studio/server/server.mjs');
const studio = await unasked(() =>
  startStudio({ port: 0, advertise: true, keepKey: true, key: 'k'.repeat(48), indexMedia: false, stays: true, openBrowser: () => {} }),
);
process.on('message', async (what) => {
  if (what === 'left') return process.send({ left: left.splice(0) });
  if (what.try) {
    const [url, init] = what.try;
    process.send({
      tried: await fetch(url, init).then(
        (r) => r.status,
        (e) => e.message,
      ),
    });
  }
});
process.send({ origin: studio.origin, key: studio.key });
