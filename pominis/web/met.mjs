/**
 * Nothing is asked of our service, our community or our website before somebody asks for it. The addresses stand in ../brand.mjs; until a person signs in,
 * publishes or opens the community, what OpenFilm's code and ours would ask there by itself (its start, the first page, a project) is told that there is
 * nothing, and no connection is made, not even to look the name up. Whoever is signed in has asked: their account is read as the Studio starts.
 *
 *   GET  /api/pominis/met     { met }: whether it may be asked already (page/met.ts)
 *   POST /api/pominis/met     somebody opens the community or signs in: from now on, until this Studio ends. When nobody answers there, 503 with the words for it
 *   POST /api/providers/openfilm/sign-in   signing in asks, too; when nobody answers there it says so in words, and no page of a browser opens on nothing
 *
 * Online the person is with us already, and this file does nothing. A test holds it to all of this: test/met.test.mjs, and `pominis/dev/walk.sh en silent` in a browser.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import http from 'node:http';
import net from 'node:net';
import { BRAND } from '../brand.mjs';
import { by } from '../../plugins/story/speak.mjs';

const place = (address) => {
  const { hostname, port, protocol } = new URL(address);
  return `${hostname}:${port || (protocol === 'http:' ? 80 : 443)}`;
};
const OURS = new Set([BRAND.service, BRAND.community, BRAND.site].filter(Boolean).map(place));
const send = globalThis.fetch; // before quiet.mjs stands before it
let met = Boolean(process.env.POMINIS_OUT) || !OURS.size;
export const isMet = () => met;
/** Whether this address is ours and nobody has asked for it yet. */
export const unasked = (url) => !met && OURS.has(place(url));
export const NOT_YET = () => Response.json({ message: 'nobody has asked for this yet', code: 'unasked' }, { status: 404 });
/** What only counts is never sent from somebody's own computer, whoever has asked for what. */
export const counts = (url, method) =>
  !process.env.POMINIS_OUT && method === 'POST' && OURS.has(place(url)) && /^\/v1\/community\/(views|installs)$/.test(url.pathname);

/** Below everything that asks: OpenFilm keeps a connection of its own to a service, beside `fetch` (service-fetch.mjs). `host:port`, or a proxy that is to open it. */
const knock = new AsyncLocalStorage(); // the one request that looks whether somebody answers, while everything else still waits
const closed = (host, port) => !met && !knock.getStore() && typeof host === 'string' && OURS.has(`${host}:${port || 443}`);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const given = Array.isArray(args[0]) ? args[0][0] : args[0];
  const [host, port] = given && typeof given === 'object' ? [given.host ?? given.hostname, given.port] : [args[1], given];
  if (!closed(host, Number(port))) return connect.apply(this, args);
  process.nextTick(() => this.destroy(Object.assign(new Error(`not asked for: ${host}`), { code: 'ECONNREFUSED' })));
  return this;
};
const request = http.request;
http.request = function (...args) {
  const how = args.find((one) => one && typeof one === 'object' && one.method === 'CONNECT');
  const [host, port] = String(how?.path ?? '').split(':');
  if (!how || !closed(host, Number(port))) return request.apply(this, args);
  throw Object.assign(new Error(`not asked for: ${host}`), { code: 'ECONNREFUSED' });
};

const AWAY = {
  zh: '暂时无法连接 Pominis，请稍后再试。你的作品都在这台电脑上，可以继续编辑。',
  en: 'Pominis cannot be reached right now. Try again later. Your work is on this computer, and you can go on with it.',
  ja: '現在 Pominis に接続できません。しばらくしてからお試しください。作品はこのコンピューターにあり、続けて編集できます。',
  ko: '지금은 Pominis에 연결할 수 없습니다. 나중에 다시 시도해 주세요. 작품은 이 컴퓨터에 있으며 계속 편집할 수 있습니다.',
  es: 'Ahora mismo no se puede conectar con Pominis. Inténtalo más tarde. Tu trabajo está en este ordenador y puedes seguir con él.',
};
/** In the language the person's browser asks in, or their page has said (`x-pominis-lang`). */
const away = (req) => by(String(req.headers['x-pominis-lang'] || req.headers['accept-language'] || 'en').split(',')[0], AWAY);
/** Whether our service answers as it should: a page of something else at the same address is none. */
async function answers() {
  try {
    const answer = await knock.run(true, () =>
      send(`${BRAND.service}/v1/media/models`, { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } }),
    );
    return answer.ok && /json/.test(answer.headers.get('content-type') ?? '');
  } catch {
    return false;
  }
}
/** Looks at a request to the Studio's own server before anything else does; true: it is answered here. `next`: on with it. */
export function meets(req, res, next) {
  const say = (status, words) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(words));
  };
  const path = req.url.split('?')[0];
  const opens = path === '/api/pominis/met';
  if (opens && (req.method !== 'POST' || met)) {
    req.resume();
    return say(200, { met }), true;
  }
  if (!opens && (path !== '/api/providers/openfilm/sign-in' || req.method !== 'POST' || process.env.POMINIS_OUT || !BRAND.service))
    return false;
  req.pause();
  void answers().then((there) => {
    if (there) met = true;
    if (there && !opens) return next();
    req.resume();
    return there ? say(200, { met }) : say(503, { met, error: away(req), code: 'away' });
  });
  return true;
}
/** Somebody is signed in already, from another day; or in the other process of the app. */
export async function signedIn() {
  if (met) return;
  const { accountKey } = await import('../../packages/openfilm/studio/server/community-share.mjs');
  if (await accountKey().catch(() => null)) met = true;
}
