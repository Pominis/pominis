/**
 * Pages photographed in the maker's tab, for whoever would open a headless Chromium on the server (../tab/browser.mjs): each page stands in a frame inside a canvas,
 * as it is, runs what it is told and is drawn into the canvas when its picture is wanted. Words come one after the other for each page.
 */
import { AT, Gone } from './desk.mjs';

const later = (ms) => new Promise((r) => setTimeout(r, ms));
let coder = null;
/** A picture as a file: written in a thread, where it is done at once. */
function written(map, type, quality) {
  coder ??= new Worker(`${AT}draw.js`, { type: 'module' });
  return new Promise((done, fail) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => (data.error ? fail(new Error(data.error)) : done(data.blob));
    coder.postMessage({ picture: { map, type, quality }, port: port2 }, [map, port2]);
  });
}
/** In that thread. */
export async function write({ map, type, quality }, port) {
  try {
    const canvas = new OffscreenCanvas(map.width, map.height);
    canvas.getContext('2d').drawImage(map, 0, 0);
    map.close();
    port.postMessage({ blob: await canvas.convertToBlob({ type: `image/${type}`, ...(quality ? { quality: quality / 100 } : {}) }) });
  } catch (error) {
    port.postMessage({ error: String(error?.message ?? error) });
  }
}

export async function look({ id }) {
  document.body.style.cssText = 'margin:0;background:transparent';
  const pages = new Map();
  const events = [];
  addEventListener('message', ({ data, source }) => {
    if (data?.source !== 'pominis-look') return;
    for (const [number, one] of pages)
      if (one.frame.contentWindow === source || one.frame.contentWindow === source?.parent) events.push({ page: number, ...data.said });
  });
  const place = (one) => {
    const { width, height } = one;
    one.canvas.width = Math.max(1, Math.round(width * one.k));
    one.canvas.height = Math.max(1, Math.round(height * one.k));
    one.canvas.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px`;
    one.box.style.cssText = `position:relative;width:${width}px;height:${height}px;overflow:hidden`;
    one.frame.style.cssText = `display:block;border:0;width:${width}px;height:${height}px;background:transparent;color-scheme:normal`;
  };
  const loaded = (one, src, timeout) =>
    new Promise((ok, no) => {
      const late = setTimeout(() => no(Object.assign(new Error(`Timeout ${timeout}ms exceeded.`), { name: 'TimeoutError' })), timeout);
      one.frame.onload = () => {
        clearTimeout(late);
        ok();
      };
      one.frame.src = src;
    });
  const run = (one, { fn, text, arg, way = [], owner }) => {
    const w = way.reduce((at, n) => at.frames[n], one.frame.contentWindow);
    if (owner) return w.parent.eval(`(${fn})`)(w.frameElement);
    /* the function is made in the page itself, so that every name in it is the page's */
    return fn ? w.eval(`(${fn})`)(...(arg ? w.JSON.parse(JSON.stringify(arg)) : [])) : w.eval(text);
  };
  /** Addresses in the page are ours; whoever asked knows them as the ones it gave. */
  const origins = [];
  const theirs = (text) =>
    text
      .replace(/https?:\/\/[^/"\\]+\/-\/work\/\w+\/at\/\d+\/(\d+)/g, (_all, n) => origins[n] ?? '')
      .replace(/\/-\/work\/\w+\/at\/\d+\/\d+\//g, '/');
  /** The pages inside a page, as far as they are of the same place. */
  const inside = (w, way = []) => {
    const all = [];
    for (let n = 0; n < w.frames.length; n++) {
      try {
        const at = w.frames[n];
        const { href } = at.location;
        if (href !== 'about:blank') all.push({ way: [...way, n], url: href });
        all.push(...inside(at, [...way, n]));
      } catch {
        /* from another site */
      }
    }
    return all;
  };
  const DO = {
    async open({ page, width, height }) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('content', 'drawable');
      canvas.setAttribute('layoutsubtree', '');
      const box = document.createElement('div');
      box.setAttribute('drawable', '');
      const frame = document.createElement('iframe');
      frame.dataset.page = '';
      box.append(frame);
      canvas.append(box);
      document.body.append(canvas);
      const one = { canvas, box, frame, width, height, k: 1 };
      pages.set(page, one);
      place(one);
    },
    async goto({ page, url, place: at, origin, timeout }) {
      const { pathname, search, hash } = new URL(url);
      origins[at] = origin;
      await loaded(pages.get(page), `${AT}${id}/at/${page}/${at}${pathname}${search}${hash}`, timeout);
    },
    async content({ page, timeout }) {
      await loaded(pages.get(page), `${AT}${id}/content/${page}?${Date.now()}`, timeout);
    },
    async size({ page, width, height }) {
      Object.assign(pages.get(page), { width, height });
      place(pages.get(page));
    },
    async evaluate(one) {
      const value = await run(pages.get(one.page), one);
      return value === undefined ? null : JSON.parse(JSON.stringify(value) ?? 'null');
    },
    async wait(one) {
      for (const end = Date.now() + one.timeout; ; await later(50)) {
        if (await run(pages.get(one.page), one)) return;
        if (Date.now() > end)
          throw Object.assign(new Error(`page.waitForFunction: Timeout ${one.timeout}ms exceeded.`), { name: 'TimeoutError' });
      }
    },
    async picture({ page, type, quality, clip, fullPage, ground, scale }) {
      const one = pages.get(page);
      const before = one.height;
      if (fullPage) {
        const { documentElement: root, body } = one.frame.contentDocument;
        one.height = Math.max(root.scrollHeight, body?.scrollHeight ?? 0);
      }
      const area = clip ?? { x: 0, y: 0, width: one.width, height: one.height };
      one.k = 1;
      place(one);
      await new Promise((ok, no) => {
        const late = setTimeout(() => no(new Error('Unable to capture screenshot: this tab is not painted')), 20_000);
        const see = () => {
          if (document.visibilityState !== 'visible') return document.addEventListener('visibilitychange', see, { once: true });
          one.canvas.addEventListener('paint', () => (clearTimeout(late), ok()), { once: true });
          one.canvas.requestPaint();
        };
        see();
      });
      /* drawn into a canvas as large as the picture: what is a letter or a line in the page is one there, at any size */
      const [w, h] = [Math.max(1, Math.round(area.width * scale)), Math.max(1, Math.round(area.height * scale))];
      one.canvas.width = w;
      one.canvas.height = h;
      const ctx = one.canvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      if (ground.a > 0) {
        ctx.fillStyle = `rgba(${ground.r},${ground.g},${ground.b},${ground.a})`;
        ctx.fillRect(0, 0, w, h);
      }
      await new Promise((ok, no) => {
        const late = setTimeout(() => no(new Error('Unable to capture screenshot: this tab is not painted')), 20_000);
        one.canvas.addEventListener('paint', () => (clearTimeout(late), ok()), { once: true });
        one.canvas.requestPaint();
      });
      ctx.drawElementImage(one.box, -area.x * scale, -area.y * scale, one.width * scale, one.height * scale);
      const map = await createImageBitmap(one.canvas);
      if (fullPage) {
        one.height = before;
        place(one);
      }
      return written(map, type === 'jpg' ? 'jpeg' : type, quality);
    },
    async close({ page }) {
      pages.get(page)?.canvas.remove();
      pages.delete(page);
    },
  };
  /** Words for one page wait for one another; pages do not. */
  const lines = new Map();
  const answer = async ({ n, what, ...args }) => {
    const reply = async (body, type) => {
      const res = await fetch(`${AT}${id}/answer/${n}`, { method: 'POST', body, headers: type ? { 'content-type': type } : {} });
      if (res.status === 410) throw new Gone('gone');
    };
    try {
      if (!DO[what]) throw new Error(`nobody here knows ${what}`);
      if (what !== 'open' && !pages.has(args.page)) throw new Error('Target page, context or browser has been closed');
      const value = await DO[what](args);
      if (value instanceof Blob) return await reply(value, value.type);
      const frames = pages.has(args.page) && what !== 'size' ? inside(pages.get(args.page).frame.contentWindow) : undefined;
      await reply(theirs(JSON.stringify({ value, frames, events: events.splice(0) })));
    } catch (error) {
      if (error instanceof Gone) return;
      const own = error?.name === 'TimeoutError' || /^page\.|^Unable|^Target/.test(error?.message ?? '');
      await reply(
        JSON.stringify({
          error: {
            name: error?.name,
            message: own ? error.message : `page.evaluate: ${error?.name ?? 'Error'}: ${error?.message ?? error}`,
          },
          events: events.splice(0),
        }),
      ).catch(() => {});
    }
  };
  for (;;) {
    const res = await fetch(`${AT}${id}/next`).catch(() => null);
    if (res?.status === 410) throw new Gone('gone');
    if (!res?.ok) {
      await later(500);
      continue;
    }
    const words = await res.json();
    if (words.over) return { nothing: true };
    for (const one of words.all) {
      const key = one.page;
      const turn = (lines.get(key) ?? Promise.resolve()).then(() => answer(one));
      /* a long wait in a page (a picture that loads) is asked after meanwhile: only what moves the page waits for its turn */
      if (one.what === 'evaluate' && lines.has(key)) void answer(one);
      else lines.set(key, turn);
    }
  }
}
