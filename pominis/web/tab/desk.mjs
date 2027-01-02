/**
 * What is drawn, encoded or measured for a maker is done in the tab the maker has open, and not on this machine (hands.mjs says where it is asked for).
 * Here is the list of it: whoever needs something lays it down and waits (`/in/<secret>/work`, from any process of this Studio); the page of a tab that can
 * do it takes it (page.js), does it in a frame under another name than its own (../draw), and brings the files back in pieces.
 *
 *   one work   { kind, files: [paths it may read], out: where the file it makes is to lie, film: { port, path } a film's page served in here, spec: what is wanted,
 *                paint: true when a browser has to paint for it, first: true when somebody waits for it with nothing else to look at }
 *   its answer lines of JSON: { state: 'waiting' | 'taken' }, { part, said }, and at the end { done } or { failed, code }
 *
 * Nothing is lost with a tab: one that says nothing for a while, or is closed, gives its work back, and the next one begins it anew. What a tab brings is
 * written beside its place and moved there when it is whole. A work has another name each time it is taken, so a tab that comes back late changes nothing.
 */
import { createReadStream, readFileSync } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { createInflateRaw } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { basename, dirname, extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { OUT } from '../out.mjs';

/** Under the film's name: `/-/work/…` (the door hands it here, ../out.mjs). */
export const AT = '/-/work/';
const SILENT_MS = 25_000; // a tab that works says something every second or two; a computer that slept is asked again when it wakes
/**
 * So long an assistant that wants to look at a page waits for somebody who sits before the Studio: since it was closed, and since it went behind another
 * window. Then it goes on without looking: who has written down an idea and left finds a story, and no assistant that stood still the whole time.
 */
const PATIENCE = { closed: 60_000, behind: 180_000 };
const NOT_LOOKED = 'Nobody sits before the Studio, so nothing can be looked at now. Go on without looking; look when they are back.';
const MADE = new URL('../draw/made.js', import.meta.url);
const TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const BENCH =
  '<!doctype html><html><head><meta charset="utf-8"><title>·</title></head><body><script type="module" src="draw.js"></script></body></html>';
/**
 * In the frame that draws: after five minutes in the background a browser lets a page's timers run once a minute, and a film waits by hundreds of them.
 * A worker's are not held back. So while nobody looks, a timer and the next picture's moment come from there; else everything is the browser's own.
 * And in a frame nobody has seen yet it loads no video, not even to say how long it is: that question (timeline.mjs `factsOf`) then goes the way of a
 * file the browser cannot read, and OpenFilm asks the Studio.
 */
const AWAKE = `(()=>{const w=window,set=w.setTimeout.bind(w),every=w.setInterval.bind(w),clear=w.clearTimeout.bind(w),raf=w.requestAnimationFrame.bind(w),stop=w.cancelAnimationFrame.bind(w),seen=()=>document.visibilityState==='visible',jobs=new Map();let n=1e9,worker=null;const far=(run,ms,again)=>{if(!worker){worker=new Worker(URL.createObjectURL(new Blob(['const t=new Map();onmessage=({data:[id,ms,again]})=>{if(ms<0){clearTimeout(t.get(id));t.delete(id)}else t.set(id,(again?setInterval:setTimeout)(()=>postMessage(id),ms))}'])));worker.onmessage=({data})=>{const one=jobs.get(data);if(!one)return;if(!one.again)jobs.delete(data);one.run()}}jobs.set(++n,{run,again});worker.postMessage([n,Math.max(0,Number(ms)||0),again]);return n};const end=(id)=>jobs.delete(id)&&(worker.postMessage([id,-1]),true);w.setTimeout=(fn,ms,...a)=>seen()||typeof fn!=='function'?set(fn,ms,...a):far(()=>fn(...a),ms,false);w.setInterval=(fn,ms,...a)=>seen()||typeof fn!=='function'?every(fn,ms,...a):far(()=>fn(...a),ms,true);w.clearTimeout=w.clearInterval=(id)=>void(end(id)||clear(id));w.requestAnimationFrame=(fn)=>seen()?raf(fn):far(()=>fn(performance.now()),16,false);w.cancelAnimationFrame=(id)=>void(end(id)||stop(id));const media=HTMLMediaElement.prototype,own=Object.getOwnPropertyDescriptor(media,'src');let once=seen();document.addEventListener('visibilitychange',()=>{once||=seen()});Object.defineProperty(media,'src',{...own,set(url){if(once||!/[?&]film-facts=1/.test(url))own.set.call(this,url);else queueMicrotask(()=>this.dispatchEvent(new Event('error')))}})})()`;
/** Before the first script of a film's page and of every page in it: exact pictures, as an export's browser is told, and the clock every system has. */
const EXACT = `<script>(()=>{const top=new URL(location.href).searchParams.has('draw');let up=false;try{up=parent!==window&&parent.__filmExact===true}catch{}if(top||up)Object.defineProperty(window,'__filmExact',{value:true});if(top){${AWAKE};addEventListener('load',()=>import('${AT}draw.js'))}})();</script>`;

/** In a page that is photographed: it is the outermost, as it would be in a window of its own, and what goes wrong in it is said to the frame around it. */
const LISTENS = `(()=>{const outer=parent,up=(said)=>outer.postMessage({source:'pominis-look',said},'*');if(!window.frameElement?.hasAttribute('data-page'))return;Object.defineProperty(window,'parent',{configurable:true,get:()=>window});addEventListener('error',(e)=>{if(e.message)up({kind:'error',text:e.message})});addEventListener('unhandledrejection',(e)=>up({kind:'error',text:String(e.reason?.message??e.reason)}));const say=console.error;console.error=(...a)=>{up({kind:'console',type:'error',text:a.map(String).join(' ')});say.apply(console,a)}})()`;

export function openDesk({ port, secret, log = () => {}, wake = () => {}, anybody = () => true, patience = PATIENCE }) {
  /** @type {any[]} */
  const works = [];
  const taken = new Map();
  const gifts = new Map();
  let n = 0;
  const free = (work) => {
    if (work.id) taken.delete(work.id);
    work.id = null;
    work.tab = null;
  };
  const end = (work, line) => {
    if (work.over) return;
    work.over = true;
    free(work);
    works.splice(works.indexOf(work), 1);
    if (line) work.say(line);
    work.close();
    /* for a measure: how long each kind waited for a tab, and how long the tab had it */
    if (process.env.POMINIS_DESK_LOG)
      log(
        `work ${work.kind} waited ${(work.took ?? Date.now()) - work.laid} took ${work.took ? Date.now() - work.took : '-'} ${
          line ? Object.keys(line)[0] : 'left'
        }`,
      );
    if (work.part) void rm(work.part, { force: true });
  };
  const back = (work, why) => {
    if (work.over) return;
    log(`tab: ${work.kind} ${work.n} is given back (${why})`);
    free(work);
    work.say({ state: 'waiting', part: 0 });
    wake(works.length);
  };
  /** The tabs that have asked for a work, with what their browsers can do: a page that is open and never asks (another browser, a page of the site) takes none. */
  const hands = new Map();
  /** Whether a tab is there that could do this. A page asks at least every fifteen seconds while it has nothing to do; one in the background once a minute. */
  const present = (needs = []) =>
    anybody() &&
    [...hands].some(
      ([id, one]) =>
        (Date.now() - one.at < 90_000 || [...taken.values()].some((work) => work.tab === id)) && needs.every((need) => one.can[need]),
    );
  let there = Date.now();
  /** When a tab that can show a page was last in front, or had one to show. */
  let sat = Date.now();
  const sits = () =>
    anybody() &&
    ([...hands.values()].some((one) => one.can.look && one.seen && !one.away && Date.now() - one.at < 20_000) ||
      [...taken.values()].some((work) => work.kind === 'look'));
  const leftAlone = () => Date.now() - sat > (present(['look']) ? patience.behind : patience.closed);
  const watch = setInterval(() => {
    /* a tab in the background hardly speaks, and need not: what it has begun stays its own until it is closed */
    for (const work of taken.values())
      if (Date.now() - work.heard > SILENT_MS && !hands.get(work.tab)?.away) back(work, 'its tab is silent');
    if (present()) there = Date.now();
    if (sits()) sat = Date.now();
    /* small things need not wait for somebody to open the Studio: whoever asked may do them another way (tools.mjs) */
    for (const work of [...works])
      if (work.small && !work.id && Date.now() - work.laid > 5000 && !present(work.needs))
        end(work, { failed: 'nobody has the Studio open', code: 'nobody' });
      else if (work.kind === 'look' && !work.id && Date.now() - work.laid > 5000 && leftAlone())
        end(work, { failed: NOT_LOOKED, code: 'nobody' });
      else if (Date.now() - (work.said ?? work.laid) > 20_000) {
        /* a line that says nothing for five minutes is cut: whoever waits for a tab waits as long as it takes */
        work.said = Date.now();
        work.say({});
      }
  }, 2000);
  watch.unref();

  /**
   * The next work for a tab. `can`: what its browser can do; `seen`: it is in front, so it paints; `busy`: a film is being drawn in it, which somebody
   * waits for: small copies of clips, which are encoded as well, come after it.
   */
  const take = (tab, { can = {}, seen = true, small = true, busy = false } = {}) => {
    /* a film goes to a tab that is in front, where there is one */
    const behind = !seen && anybody() && [...hands].some(([id, one]) => id !== tab && !one.away && Date.now() - one.at < 20_000);
    const fits = (work) =>
      !work.id &&
      (work.paint
        ? work.beside
          ? can.look && seen
          : can.paint && !behind
        : small && !(busy && work.kind === 'clip' && !work.spec?.copy)) &&
      (work.needs ?? []).every((one) => can[one]);
    let work = works.find((one) => one.first && fits(one)) ?? works.find(fits);
    if (!work && seen) {
      /* begun in a tab that is in the background and cannot go on there, while somebody sits before this one */
      const stands = works.find(
        (one) =>
          one.paint &&
          !one.beside &&
          one.stands &&
          Date.now() - one.stands > 8000 &&
          one.tab !== tab &&
          hands.get(one.tab)?.away &&
          can.paint,
      );
      if (stands) {
        back(stands, 'another tab is in front');
        work = fits(stands) ? stands : null;
      }
    }
    if (!work) return null;
    Object.assign(work, { id: randomBytes(18).toString('hex'), tab, heard: Date.now(), took: Date.now() });
    taken.set(work.id, work);
    work.say({ state: 'taken' });
    const { id, kind, spec, paint, stage, film, called } = work;
    return {
      id,
      n: work.n,
      kind,
      spec,
      paint,
      beside: work.beside,
      stage,
      called,
      ...(kind === 'look' ? { film: `${id}/look?draw=${id}` } : {}),
      ...(film ? { film: `${id}/film${film.path}${film.path.includes('?') ? '&' : '?'}draw=${id}` } : {}),
    };
  };
  /** A page asks through its open line: a text { take, can, seen, small }; `take` its own number for the question. */
  const asked = (tab, text) => {
    let what = null;
    try {
      what = JSON.parse(text);
    } catch {
      /* no word of ours */
    }
    if (what?.take)
      hands.set(tab.id, {
        ...hands.get(tab.id),
        at: Date.now(),
        can: { ...hands.get(tab.id)?.can, ...what.can },
        seen: what.seen !== false,
      });
    if (sits()) sat = Date.now();
    if (typeof what?.away === 'boolean') {
      hands.set(tab.id, { can: {}, ...hands.get(tab.id), at: Date.now(), away: what.away });
      for (const work of taken.values()) if (work.tab === tab.id) work.heard = Date.now();
    }
    if (what?.take) tab.send('pominis:work:given', { take: what.take, work: take(tab.id, what) });
  };
  /** A tab is gone: what it had goes to another, or waits. */
  const gone = (tab) => {
    hands.delete(tab);
    for (const work of [...taken.values()]) if (work.tab === tab) back(work, 'its tab is closed');
  };

  /** A finished file for the maker's own computer: an address that works for ten minutes. */
  const give = (path, name = basename(path)) => {
    const key = randomBytes(18).toString('hex');
    gifts.set(key, { path, name });
    setTimeout(() => gifts.delete(key), 600_000).unref();
    return `given/${key}/${encodeURIComponent(name)}`;
  };

  const answer = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  };
  const read = async (req, most = 4 << 20) => {
    const all = [];
    let size = 0;
    for await (const one of req) {
      size += one.length;
      if (size > most) throw new Error('too much');
      all.push(one);
    }
    return all.length ? JSON.parse(Buffer.concat(all).toString()) : {};
  };
  async function file(req, res, path, more = {}) {
    const { size } = await stat(path);
    const [, a, b] = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
    const from = a ? Number(a) : b ? Math.max(0, size - Number(b)) : 0;
    const to = a && b ? Math.min(Number(b), size - 1) : size - 1;
    const headers = {
      'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      'cache-control': 'no-store',
      ...more,
    };
    if (req.headers.range && from >= size && size) return void res.writeHead(416, { ...headers, 'content-range': `bytes */${size}` }).end();
    res.writeHead(req.headers.range ? 206 : 200, {
      ...headers,
      'content-length': Math.max(0, to - from + 1),
      ...(req.headers.range ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}),
    });
    if (req.method === 'HEAD' || !size) return void res.end();
    await pipeline(createReadStream(path, { start: from, end: to }), res).catch(() => {});
  }
  /** A film's own page and its files, from the port OpenFilm's own code serves them at (films.mjs). */
  function film(req, res, { port, host = `127.0.0.1:${port}` }, path, first, answered = () => {}) {
    const headers = { ...req.headers, host };
    delete headers['accept-encoding'];
    delete headers.origin;
    const asked = request({ host: '127.0.0.1', port, path, method: req.method, headers, agent: false }, (said) => {
      if (said.statusCode >= 400) answered(said.statusCode, req.headers['sec-fetch-dest']);
      /* a page as it is written (`film-host=0`: the timeline reads it) goes through as it is */
      if (!/^text\/html/.test(said.headers['content-type'] ?? '') || /[?&]film-host=0/.test(path)) {
        res.writeHead(said.statusCode, said.headers);
        return void said.pipe(res);
      }
      const all = [];
      said.on('data', (one) => all.push(one));
      said.on('end', () => {
        const html = Buffer.concat(all).toString();
        const at = Math.max(0, html.search(/<script\b/i));
        const ours = Buffer.from(
          html.slice(0, at) +
            EXACT +
            html
              .slice(at)
              .replace('pictureClock:true', 'pictureClock:false')
              .replace('reuseWakeFrame:true', 'reuseWakeFrame:false')
              .replace('videoOnDemand:true', 'videoOnDemand:false'),
        );
        const { 'content-length': _length, 'transfer-encoding': _chunks, connection: _open, ...others } = said.headers;
        res.writeHead(said.statusCode, { ...others, 'content-length': ours.length });
        res.end(ours);
      });
    });
    asked.on('error', (error) => {
      log(`tab: ${path.split('?')[0]}: ${error.message}`);
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
    res.on('close', () => asked.destroy());
    req.pipe(asked);
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname === `/in/${secret}/work` && req.method === 'POST') {
        const asked = await read(req);
        res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
        const work = {
          ...asked,
          n: ++n,
          id: null,
          laid: Date.now(),
          say: (line) => void res.write(`${JSON.stringify(line)}\n`),
          close: () => void res.end(),
        };
        res.on('close', () => end(work)); // whoever asked has ended it
        works.push(work);
        work.say({ n: work.n, state: 'waiting' });
        /* a tab that is only being loaded again is waited for; where nobody has been for a while nothing is */
        if (work.small && !present(work.needs) && Date.now() - there > 5000)
          return void end(work, { failed: 'nobody has the Studio open', code: 'nobody' });
        return void wake(works.length);
      }
      /* a word to a browser that is a frame in a tab (browser.mjs); its answer is the answer to this request */
      const [, told] = new RegExp(`^/in/${secret}/tell/(\\d+)$`).exec(url.pathname) ?? [];
      if (told && req.method === 'POST') {
        const work = works.find((one) => one.n === Number(told));
        if (!work?.id) return answer(res, 410, { gone: true });
        const word = await read(req, 64 << 20);
        const number = (work.words = (work.words ?? 0) + 1);
        const page = (work.pages ??= {})[word.page] ?? (work.pages[word.page] = {});
        if (word.first) page.first = word.first;
        if (word.html !== undefined) page.html = word.html;
        (work.answers ??= new Map()).set(number, res);
        res.on('close', () => work.answers.delete(number));
        /* the page it goes to, by the name it is asked under (online the film's own), and where that is here */
        if (word.what === 'goto') {
          const { origin, port: at } = new URL(word.url);
          const own = Number(process.env.OPENFILM_STUDIO_PORT ?? 4899);
          const here = origin === OUT?.film ? own + 1 : origin === OUT?.more ? own + 2 : Number(at);
          const known = (work.places ??= []);
          let n = known.findIndex((one) => one.origin === origin);
          if (n < 0)
            n = known.push({ origin, port: here, host: OUT && here !== Number(at) ? `localhost:${here}` : `127.0.0.1:${here}` }) - 1;
          Object.assign(word, { place: n, origin });
        }
        const { first: _first, html: _html, ...short } = word;
        (work.next ??= []).push({ n: number, ...short });
        return void work.turn?.();
      }
      if (!url.pathname.startsWith(AT)) return void res.writeHead(404).end();
      const [id, what, ...rest] = url.pathname.slice(AT.length).split('/');
      if (id === 'draw.js')
        return void res
          .writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' })
          .end(readFileSync(MADE));
      if (id === 'bench')
        return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(BENCH);
      if (id === 'given') {
        const gift = gifts.get(what);
        if (!gift) return void res.writeHead(404).end();
        const how = url.searchParams.has('look') ? 'inline' : 'attachment';
        return await file(req, res, gift.path, { 'content-disposition': `${how}; filename*=UTF-8''${encodeURIComponent(gift.name)}` });
      }
      const work = taken.get(id);
      if (!work) return answer(res, 410, { gone: true });
      work.heard = Date.now();
      if (what === 'film' && work.film) return film(req, res, work.film, `/${rest.join('/')}${url.search}`, EXACT);
      if (work.kind === 'look') {
        if (what === 'look')
          return void res
            .writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
            .end(BENCH.replace('src="draw.js"', `src="${AT}draw.js"`));
        /* what was said to it since the last time; a quiet browser is asked again after a while */
        if (what === 'next') {
          if (!work.next?.length)
            await Promise.race([
              new Promise((ok) => (work.turn = ok)),
              new Promise((ok) => setTimeout(ok, 15_000).unref()),
              new Promise((ok) => res.on('close', ok)),
            ]);
          return answer(res, 200, { all: (work.next ?? []).splice(0) });
        }
        const page = work.pages?.[rest[0]];
        const first =
          page && `<script>${LISTENS}${(page.first ?? []).map((one) => `;${one.replace(/<\/script/gi, '<\\/script')}`).join('')}</script>`;
        if (what === 'content' && page)
          return void res
            .writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
            .end(first + page.html);
        const place = work.places?.[Number(rest[1])];
        if (what === 'at' && page && place)
          return film(req, res, place, `/${rest.slice(2).join('/')}${url.search}`, first, (status, type) => {
            (work.events ??= []).push({
              page: Number(rest[0]),
              kind: 'response',
              status,
              type,
              url: `${place.origin}/${rest.slice(2).join('/')}${url.search}`,
            });
          });
        if (what === 'answer') {
          const to = work.answers?.get(Number(rest[0]));
          if (!to) return answer(res, 200, {});
          const type = req.headers['content-type'] ?? '';
          if (/^image\//.test(type)) {
            to.writeHead(200, { 'content-type': type });
            req.pipe(to);
            await new Promise((ok) => req.on('end', ok).on('close', ok));
          } else {
            const body = await read(req, 64 << 20);
            answer(to, 200, { ...body, events: [...(work.events ?? []).splice(0), ...(body.events ?? [])] });
          }
          return answer(res, 200, {});
        }
      }
      if (what === 'spec') return answer(res, 200, { kind: work.kind, spec: work.spec, stage: work.stage });
      if (what === 'file') return await file(req, res, work.files[Number(rest[0])]);
      if (req.method !== 'POST') return void res.writeHead(405).end();
      if (what === 'part') {
        const { part, said } = await read(req);
        if (said?.hidden !== undefined) work.stands = said.hidden ? work.stands || Date.now() : 0; // it needs its tab in front to go on
        work.say({ part, ...(said ? { said } : {}) });
        return answer(res, 200, {});
      }
      if (what === 'out') {
        const place = work.out;
        if (!place) return void res.writeHead(404).end();
        work.part ??= `${place}.${work.n}.part`;
        const at = Number(url.searchParams.get('at'));
        await mkdir(dirname(work.part), { recursive: true });
        if (work.opened !== id) {
          work.opened = id;
          await rm(work.part, { force: true });
          await (await open(work.part, 'w')).close();
        }
        const to = await open(work.part, 'r+');
        try {
          let where = at;
          for await (const one of url.searchParams.has('packed') ? req.pipe(createInflateRaw()) : req) {
            work.heard = Date.now();
            await to.write(one, 0, one.length, where);
            where += one.length;
          }
        } finally {
          await to.close();
        }
        return answer(res, 200, {});
      }
      if (what === 'done') {
        const done = await read(req, 64 << 20);
        if (work.out && work.opened !== id && !done.nothing) return answer(res, 400, { error: 'no file has come' });
        if (work.out && !done.nothing) {
          await rename(work.part, work.out);
          work.part = null;
        }
        end(work, { done });
        return answer(res, 200, {});
      }
      if (what === 'failed') {
        const { error, code } = await read(req);
        end(work, { failed: String(error ?? '').slice(0, 2000), code });
        return answer(res, 200, {});
      }
      if (what === 'back') {
        back(work, (await read(req)).why ?? 'its tab gave it back');
        return answer(res, 200, {});
      }
      res.writeHead(404).end();
    } catch (error) {
      if (res.headersSent) res.destroy();
      else answer(res, error.code === 'ENOENT' ? 404 : 500, { error: error.message, code: error.code });
    }
  });
  server.requestTimeout = 0;
  server.listen(port, '127.0.0.1');
  return {
    asked,
    gone,
    give,
    present,
    close: () => {
      clearInterval(watch);
      for (const work of [...works]) end(work, { failed: 'The Studio is closing.', code: 'closing' });
      server.closeAllConnections();
      server.close();
    },
  };
}
