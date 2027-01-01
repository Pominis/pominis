/**
 * A browser that is a frame in the maker's tab. OpenFilm opens a headless Chromium to photograph pages: the pictures of a film an assistant looks at, the picture
 * on a card, small pictures of a title, single pictures of an export. Its `launch` (packages/openfilm/src/browser.mjs, one line) asks here first; what is
 * given back speaks as much of Playwright's language as those callers use, and every word of it goes to the tab (../draw/look.mjs).
 *
 * A tab that is closed is a browser that has crashed: whoever used it opens another, which waits for the next tab.
 */
import { EventEmitter } from 'node:events';
import { DESK, ask } from './hands.mjs';

const said = (error) => Object.assign(new Error(error.message), { name: error.name === 'TimeoutError' ? 'TimeoutError' : 'Error' });
const gone = () => new Error('Target page, context or browser has been closed');

class Browser extends EventEmitter {
  constructor() {
    super();
    this.open = true;
    this.pages = new Map();
    this.count = 0;
    this.stop = new AbortController();
    this.ready = new Promise((ok, no) => {
      this.over = ask(
        { kind: 'look', paint: true, beside: true, spec: {} },
        {
          signal: this.stop.signal,
          onNumber: (n) => (this.number = n),
          onState: (state) => {
            if (state === 'taken' && !this.taken) {
              this.taken = true;
              ok();
            } else if (state === 'waiting' && this.taken) this.stop.abort(gone()); // its tab is gone, and all its pages with it
          },
        },
      ).then(
        () => {},
        (error) => no(error),
      );
      this.over.then(() => {
        if (!this.open) return;
        this.open = false;
        this.emit('disconnected');
      });
    });
    this.ready.catch(() => {});
  }
  /** One word to the tab and its answer. */
  async tell(what, args = {}, late = 60_000) {
    if (!this.open) throw gone();
    await this.ready;
    const stop = AbortSignal.any([this.stop.signal, AbortSignal.timeout(late + 15_000)]);
    const res = await fetch(`${DESK.address}/tell/${this.number}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ what, ...args }),
      signal: stop,
    }).catch((error) => {
      throw this.stop.signal.aborted ? gone() : error;
    });
    if (res.status === 410) throw gone();
    if (/^image\//.test(res.headers.get('content-type') ?? '')) return Buffer.from(await res.arrayBuffer());
    const { value, error, events = [], frames } = await res.json();
    if (frames) this.pages.get(args.page)?.framed(frames);
    for (const one of events) this.pages.get(one.page)?.heard(one);
    if (error) throw said(error);
    return value;
  }
  version() {
    return 'the tab';
  }
  isConnected() {
    return this.open;
  }
  contexts() {
    return [];
  }
  async newContext(how = {}) {
    return new Context(this, how);
  }
  async newPage(how = {}) {
    const context = await this.newContext(how);
    const page = await context.newPage();
    page.own = context;
    return page;
  }
  async close() {
    if (!this.open) return;
    this.open = false;
    this.stop.abort(gone());
    await this.over;
    this.emit('disconnected');
  }
}
class Context extends EventEmitter {
  constructor(browser, { viewport, deviceScaleFactor } = {}) {
    super();
    Object.assign(this, {
      browser: () => browser,
      of: browser,
      viewport: viewport ?? { width: 1280, height: 720 },
      scale: deviceScaleFactor ?? 1,
      first: [],
      all: [],
    });
  }
  async addInitScript(script, arg) {
    this.first.push(typeof script === 'function' ? `(${script})(${JSON.stringify(arg) ?? ''})` : script.content ?? String(script));
  }
  async route() {}
  async newPage() {
    const page = new Page(this, ++this.of.count);
    this.of.pages.set(page.number, page);
    this.all.push(page);
    await this.of.tell('open', { page: page.number, ...this.viewport });
    this.emit('page', page);
    return page;
  }
  async newCDPSession(page) {
    return page.session;
  }
  async close() {
    await Promise.all(this.all.map((page) => page.close()));
  }
}
class Page extends EventEmitter {
  constructor(context, number) {
    super();
    Object.assign(this, {
      of: context.of,
      number,
      first: [],
      at: 'about:blank',
      shut: false,
      scale: context.scale,
      ground: { r: 255, g: 255, b: 255, a: 1 },
      size: { ...context.viewport },
    });
    this.context = () => context;
    this.session = Object.assign(new EventEmitter(), { send: (what, args) => this.devtools(what, args), detach: async () => {} });
  }
  tell(what, args, late) {
    if (this.shut) return Promise.reject(gone());
    return this.of.tell(what, { page: this.number, ...args }, late);
  }
  /** The pages inside it, as they stood at its last answer: { way: which one in which, url }. */
  framed(list) {
    this.inner = list.map(({ way, url }) => {
      const kept = this.inner?.find((one) => String(one.way) === String(way));
      const one = kept ?? {
        way,
        evaluate: (fn, arg) => this.evaluate(fn, arg, way),
        isDetached: () => false,
        frameElement: async () => ({ evaluate: (fn) => this.evaluate(fn, undefined, way, true) }),
      };
      one.url = () => url;
      return one;
    });
  }
  mainFrame() {
    return (this.main ??= {
      url: () => this.at,
      evaluate: (fn, arg) => this.evaluate(fn, arg),
      frameElement: () => Promise.reject(new Error('it has none')),
    });
  }
  frames() {
    return [this.mainFrame(), ...(this.inner ?? [])];
  }
  /** What the page said of itself since the last word: errors, lines of its console, files that were not there. */
  heard({ kind, text, status, url, type }) {
    if (kind === 'error') this.emit('pageerror', new Error(text));
    else if (kind === 'console') this.emit('console', { type: () => type, text: () => text });
    else if (kind === 'response') {
      const request = { url: () => url, method: () => 'GET', resourceType: () => type ?? 'other', failure: () => null };
      this.emit('response', { url: () => url, status: () => status, request: () => request });
    }
  }
  async addInitScript(script, arg) {
    this.first.push(typeof script === 'function' ? `(${script})(${JSON.stringify(arg) ?? ''})` : String(script));
  }
  async goto(url, { timeout = 30_000 } = {}) {
    this.at = url;
    await this.tell('goto', { url, first: [...this.context().first, ...this.first], timeout }, timeout);
    return null;
  }
  async setContent(html, { timeout = 30_000 } = {}) {
    this.html = html;
    await this.tell('content', { html, first: [...this.context().first, ...this.first], timeout }, timeout);
  }
  url() {
    return this.at;
  }
  isClosed() {
    return this.shut || !this.of.open;
  }
  viewportSize() {
    return this.size;
  }
  async evaluate(fn, arg, way = undefined, owner = undefined) {
    return this.tell(
      'evaluate',
      {
        fn: typeof fn === 'function' ? String(fn) : null,
        text: typeof fn === 'string' ? fn : null,
        way,
        owner,
        arg: arg === undefined ? null : [arg],
      },
      30 * 60_000,
    );
  }
  async waitForFunction(fn, arg, { timeout = 30_000 } = {}) {
    await this.tell(
      'wait',
      {
        fn: typeof fn === 'function' ? String(fn) : null,
        text: typeof fn === 'string' ? fn : null,
        arg: arg === undefined ? null : [arg],
        timeout,
      },
      timeout,
    );
  }
  async setViewportSize(size) {
    this.size = size;
    await this.tell('size', size);
  }
  /** A PDF of pages that are one picture each, which is what is asked for (slides.mjs): the pictures go into it as they are, and nothing is painted for it. */
  async pdf({ width, height } = {}) {
    const pictures = [...(this.html ?? '').matchAll(/src="data:image\/jpeg;base64,([^"]+)"/g)].map((one) => Buffer.from(one[1], 'base64'));
    if (!pictures.length) throw new Error('A PDF of this page is made only by the Studio on your own computer.');
    return pdfOf(pictures, Number.parseFloat(width), Number.parseFloat(height));
  }
  async screenshot({ type = 'png', quality, fullPage = false, omitBackground = false, timeout = 30_000 } = {}) {
    return this.tell(
      'picture',
      { type, quality, fullPage, ground: omitBackground ? { r: 0, g: 0, b: 0, a: 0 } : this.ground, scale: this.scale },
      timeout,
    );
  }
  /** The few words of Chrome's own protocol host.mjs says. */
  async devtools(what, args = {}) {
    if (what === 'Emulation.setDeviceMetricsOverride') {
      this.scale = args.deviceScaleFactor || this.scale;
      return this.setViewportSize({ width: args.width, height: args.height });
    }
    if (what === 'Emulation.setDefaultBackgroundColorOverride') {
      this.ground = args.color ?? { r: 255, g: 255, b: 255, a: 1 };
      return {};
    }
    if (what === 'Page.captureScreenshot') {
      const { format = 'png', quality, clip } = args;
      const bytes = await this.tell('picture', {
        type: format,
        quality,
        clip,
        ground: this.ground,
        scale: this.scale * (clip?.scale ?? 1),
      });
      return { data: bytes.toString('base64') };
    }
    if (what === 'Runtime.evaluate') return { result: { value: 0 } };
    return {};
  }
  async close() {
    if (this.shut) return;
    this.shut = true;
    this.of.pages.delete(this.number);
    if (this.of.open) await this.of.tell('close', { page: this.number }).catch(() => {});
    this.emit('close');
  }
}

export async function launch() {
  const browser = new Browser();
  await browser.ready;
  return browser;
}

/** How large a JPEG is, from its own head. */
function sizeOf(jpeg) {
  for (let at = 2; at + 9 < jpeg.length; at += 2 + jpeg.readUInt16BE(at + 2)) {
    const mark = jpeg[at + 1];
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark))
      return { h: jpeg.readUInt16BE(at + 5), w: jpeg.readUInt16BE(at + 7), grey: jpeg[at + 9] === 1 };
  }
  throw new Error('a picture of the PDF cannot be read');
}
/** JPEGs as the pages of a PDF, each whole in its page of `w` by `h` points of the screen. */
export function pdfOf(pictures, w, h) {
  const [W, H] = [w * 0.75, h * 0.75];
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  const at = [];
  let size = parts[0].length;
  const put = (...some) => {
    for (const one of some.map((part) => (typeof part === 'string' ? Buffer.from(part, 'latin1') : part))) {
      parts.push(one);
      size += one.length;
    }
  };
  const object = (n, ...some) => {
    at[n] = size;
    put(`${n} 0 obj\n`, ...some, '\nendobj\n');
  };
  const two = (n) => Number(n.toFixed(2));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pictures.length} /Kids [${pictures.map((_, n) => `${3 + n * 3} 0 R`).join(' ')}] >>`);
  for (const [n, jpeg] of pictures.entries()) {
    const [page, words, image] = [3 + n * 3, 4 + n * 3, 5 + n * 3];
    const one = sizeOf(jpeg);
    const by = Math.min(W / one.w, H / one.h);
    const [x, y] = [(W - one.w * by) / 2, (H - one.h * by) / 2];
    const draw = `0 0 0 rg 0 0 ${two(W)} ${two(H)} re f q ${two(one.w * by)} 0 0 ${two(one.h * by)} ${two(x)} ${two(y)} cm /P Do Q`;
    object(
      page,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${two(W)} ${two(
        H,
      )}] /Contents ${words} 0 R /Resources << /XObject << /P ${image} 0 R >> >> >>`,
    );
    object(words, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(
      image,
      `<< /Type /XObject /Subtype /Image /Width ${one.w} /Height ${one.h} /ColorSpace /Device${
        one.grey ? 'Gray' : 'RGB'
      } /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    );
  }
  const index = size;
  put(
    `xref\n0 ${at.length}\n0000000000 65535 f \n${at
      .slice(1)
      .map((one) => `${String(one).padStart(10, '0')} 00000 n \n`)
      .join('')}`,
  );
  put(`trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${index}\n%%EOF\n`);
  return Buffer.concat(parts);
}
