/**
 * What may leave for OpenFilm's servers: their free library, when somebody asks for it, and nothing else. Loaded before
 * anything of theirs.
 *
 * The addresses their code reads from the environment are ours (../brand.mjs) or lead to a port nobody listens on, so what asks for them
 * is told at once that there is none (their own answer for a Studio without a community: what needs one is not offered then). A request that names their site all the same is refused here, but for the library: its list, its files
 * (/library/…) and its search, which sends the words that are searched and nothing else. And that only once somebody has opened it, or an
 * assistant searches in it: OpenFilm reads the list at every start and with every project.
 */
import { existsSync } from 'node:fs';
import { Server } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.mjs';

const NOWHERE = 'http://127.0.0.1:9';
const env = process.env;
const OWN = 'https://openfilm.dev/library';
/* `none` (brand.mjs) is no address: whoever reads these themselves finds nothing, and so does every program that is begun from here */
for (const name of ['POMINIS_SERVICE', 'POMINIS_COMMUNITY', 'POMINIS_SITE']) if (env[name] === 'none') env[name] = '';
env.OPENFILM_API_URL ??= BRAND.service || NOWHERE;
if (BRAND.service) env.POMINIS_SERVICE ??= BRAND.service;
if (BRAND.community) env.POMINIS_COMMUNITY ??= BRAND.community;
env.OPENFILM_COMMUNITY_URL ??= BRAND.community || NOWHERE;
env.OPENFILM_COMMUNITY_STATS ??= BRAND.community ? `${BRAND.community}/v1/community/stats` : NOWHERE;
env.OPENFILM_COMMUNITY_INSTALLS ??= BRAND.community ? `${BRAND.community}/v1/community/installs` : NOWHERE;
if (!BRAND.community || !env.POMINIS_OUT) env.OPENFILM_NO_STATS ??= '1'; // on somebody's own computer nothing is counted
if (!BRAND.community) {
  env.OPENFILM_EXAMPLES_INDEX ??= NOWHERE;
}
/* the community's list has what stands in ours, and what people publish; without one it is ours alone */
if (!BRAND.community)
  env.OPENFILM_SKILLS_INDEX ??= /^https:/.test(BRAND.plugins)
    ? BRAND.plugins
    : fileURLToPath(new URL(`../${BRAND.plugins}`, import.meta.url));
if (BRAND.library !== OWN) env.OPENFILM_LIBRARY_URL ??= BRAND.library || NOWHERE;
env.OPENFILM_NO_UPDATE_CHECK ??= '1';

const theirs = /(^|\.)openfilm\.(dev|ai|com)$/i;
const SEARCH = '/v1/library/search';
let asked = false;
/** What only counts is never sent from somebody's own computer. */
const counts = BRAND.community && !env.POMINIS_OUT ? new URL(BRAND.community).origin : '';
/** Whether a request to a server of theirs may go. */
export const lets = (url, method) =>
  asked && ((/^(GET|HEAD)$/.test(method) && url.pathname.startsWith('/library/')) || (method === 'POST' && url.pathname === SEARCH));
const send = globalThis.fetch;
globalThis.fetch = function fetch(input, init) {
  let url;
  try {
    url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  } catch {
    return send.call(this, input, init); /* fetch says it itself */
  }
  if (url.href === NOWHERE + SEARCH && BRAND.library === OWN) url = input = new URL(SEARCH, OWN); // it asks where accounts are, too; those stay nowhere
  const method = (init?.method ?? input.method ?? 'GET').toUpperCase();
  if (url.origin === NOWHERE) return Promise.resolve(Response.json({ message: `Cannot ${method} ${url.pathname}` }, { status: 404 }));
  if (counts && method === 'POST' && url.origin === counts && /^\/v1\/community\/(views|installs)$/.test(url.pathname))
    return Promise.resolve(Response.json({}));
  if (!theirs.test(url.hostname) || lets(url, method)) return send.call(this, input, init);
  console.warn(`not called: ${url.hostname}${url.pathname}`);
  return Promise.reject(new TypeError('fetch failed: Pominis Studio does not call this address'));
};

/** A story's plan names a sound the free library is to be searched for (money/stock.mjs): from now on it may be read. */
export const asks = () => {
  asked = true;
};

/** Theirs reads the library's list as its first act; their own switch for tests keeps it from that one. */
export function unasked(begin) {
  const was = env.NODE_TEST_CONTEXT;
  env.NODE_TEST_CONTEXT = 'not asked for';
  try {
    return begin();
  } finally {
    if (was === undefined) delete env.NODE_TEST_CONTEXT;
    else env.NODE_TEST_CONTEXT = was;
  }
}
/* Somebody asks: the page says so when the library is on the screen (`?open`, page/library.ts), or wants something of it; an assistant searches.
   Until then a project that names its things gets the list that was read last, or none; the first page asks for both lists by itself. */
const ASKS = /^\/api\/(library(\/(file|fetch|pages|packs)\b|\?refresh)|get\/library\b)/;
/* A story of the community is one file, fetched whole when somebody makes it their own (../community/bring.mjs). What the page of a film looks for beside
   its video, a text about it, a board it was made on, a render in its folder, there is none of, and that is no fault. */
const NONE = { kept: { kept: [] }, readme: { readme: null, languages: [] }, video: { path: null } };
const ABOUT = /^\/api\/examples\/[^/]+\/(kept|readme|video)(?:\?|$)/;
/** Only a page or a program of this computer is answered here; what another website sends goes on to the Studio, which refuses it. */
const near = ({ headers }) =>
  /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(headers.host ?? '') &&
  !/^(?:cross|same)-site$/.test(headers['sec-fetch-site'] ?? '');
const emit = Server.prototype.emit;
const kept = () =>
  existsSync(
    join(env.OPENFILM_LIBRARY_CACHE || join(env.OPENFILM_SHARED_HOME || env.OPENFILM_HOME || '', 'library'), 'community/v2/catalog.json'),
  );
Server.prototype.emit = function (what, req, res, ...rest) {
  if (what !== 'request' || !near(req)) return emit.call(this, what, req, res, ...rest);
  if (req.url === '/api/library?open') {
    asked = true;
    res.writeHead(204);
    res.end();
    return true;
  }
  const about = BRAND.community && req.method === 'GET' && ABOUT.exec(req.url)?.[1];
  if (about) {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(NONE[about]));
    return true;
  }
  if (!asked) {
    if (ASKS.test(req.url) || (req.url === '/api/library/added' && req.method === 'PUT')) asked = true;
    else if (/^\/api\/library(\/added)?$/.test(req.url) && req.method === 'GET' && !kept()) {
      void import('../../packages/openfilm/studio/server/library.mjs').then(({ libraryAdded, libraryIndex }) => {
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify(req.url.endsWith('/added') ? { ids: libraryAdded() } : libraryIndex()));
      });
      return true;
    }
  }
  return emit.call(this, what, req, res, ...rest);
};
