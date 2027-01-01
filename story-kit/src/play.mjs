/** `play`: a small server for this computer only. The page follows the file: save the story, and it begins again with what is new. */
import { spawn } from 'node:child_process';
import { createReadStream, watch } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { check } from './check.mjs';
import { completed } from './complete.mjs';
import { readStory } from './read.mjs';
import { report } from './say.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.vtt': 'text/vtt; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4',
};
const FOLLOW = '<script src="/follow.js"></script>';
const html = (text) => text.replace(/[&<>]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[sign]));

/** The page in this person's browser, where they have one: not on a server, and not in a test (CI, as most programs understand it). */
export function show(address) {
  const { platform, env } = process;
  if (env.CI || env.BROWSER === 'none' || env.SSH_CONNECTION || (platform === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY)) return;
  const [program, ...words] =
    platform === 'darwin' ? ['open', address] : platform === 'win32' ? ['cmd', '/c', 'start', '', address] : ['xdg-open', address];
  spawn(program, words, { stdio: 'ignore', detached: true, windowsHide: true })
    .on('error', () => {})
    .unref();
}

const LEFT = 60; // minutes without an open page, after which nobody comes back to it
/** `path`: as for `check`. { address, close() }; `left` is called once nobody has had the page open for an hour; `log` hears what the check finds, now and after each change. */
export async function play(path, { player, port = 4321, language = 'en', log = () => {}, left = () => {} }) {
  let now = null;
  const waiting = new Set();
  const read = async () => {
    try {
      const next = await readStory(path);
      const found = await check(next, language);
      now = { ...next, page: found.findings.some((one) => one.level === 'error') ? report(next, found, language) : null };
      log(report(next, found, language));
    } catch (error) {
      now = { ...now, page: error.message };
      log(error.message);
    }
  };
  await read();
  const send = async (req, res, file) => {
    const facts = await stat(file).catch(() => null);
    if (!facts?.isFile()) {
      res.writeHead(404);
      return res.end();
    }
    const head = {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      'cache-control': 'no-cache',
    };
    const part = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    let from = 0;
    let to = facts.size - 1;
    if (part?.[1]) {
      from = Number(part[1]);
      if (part[2]) to = Math.min(to, Number(part[2]));
    } else if (part?.[2]) from = Math.max(0, facts.size - Number(part[2]));
    if (from > to) {
      res.writeHead(facts.size ? 416 : 200, { 'content-range': `bytes */${facts.size}` });
      return res.end();
    }
    res.writeHead(part ? 206 : 200, {
      ...head,
      'content-length': to - from + 1,
      ...(part ? { 'content-range': `bytes ${from}-${to}/${facts.size}` } : {}),
    });
    createReadStream(file, { start: from, end: to })
      .on('error', () => res.destroy())
      .pipe(res);
  };
  const server = createServer(async (req, res) => {
    const own = `127.0.0.1:${server.address().port}`;
    if (![own, own.replace('127.0.0.1', 'localhost')].includes(req.headers.host)) {
      res.writeHead(403);
      return res.end();
    } // no page of the web may ask under a name of its own
    let at;
    try {
      at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const text = (type, words) => {
      res.writeHead(200, { 'content-type': TYPES[type], 'cache-control': 'no-store' });
      res.end(words);
    };
    if (at === '/follow.js') return text('.js', "new EventSource('/changed').onmessage = () => location.reload();");
    if (at === '/changed') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write(':\n\n');
      waiting.add(res);
      return res.on('close', () => waiting.delete(res));
    }
    if (at === '/' && now.page)
      return text(
        '.html',
        `<!doctype html><meta charset="utf-8"><title>Not yet</title><body style="margin:8vh auto;max-width:46em;padding:0 20px;font:15px/1.6 ui-monospace,monospace;white-space:pre-wrap">${html(
          now.page,
        )}\n\nSave the story, and this page checks it again.${FOLLOW}`,
      );
    if (at === '/') {
      if (!req.url.includes('story=')) {
        res.writeHead(302, { location: '/?story=/story/story.json' });
        return res.end();
      }
      return text('.html', (await readFile(join(player, 'index.html'), 'utf8')).replace('</head>', `${FOLLOW}</head>`));
    }
    if (at === '/story/story.json') return text('.json', JSON.stringify(now.story ? completed(now.story, now.file ?? now.path) : {}));
    const base = at.startsWith('/story/') ? now.folder : player;
    const file = join(base, at.replace(/^\/story\//, '/'));
    if (!file.startsWith(base + sep)) {
      res.writeHead(404);
      return res.end();
    }
    return send(req, res, file);
  });
  for (let tries = 0; ; tries += 1) {
    try {
      await new Promise((done, fail) => {
        server.once('error', fail);
        server.listen(port + tries, '127.0.0.1', done);
      });
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || tries > 20) throw error;
    }
  }
  let soon;
  const follow = now?.file
    ? watch(now.folder, { recursive: true }, () => {
        clearTimeout(soon);
        soon = setTimeout(async () => {
          await read();
          for (const res of waiting) res.write('data: new\n\n');
        }, 120);
      })
    : null;
  let alone = 0;
  const looks = setInterval(() => {
    alone = waiting.size ? 0 : alone + 1;
    if (alone >= LEFT) left();
  }, 60_000);
  return {
    address: `http://127.0.0.1:${server.address().port}/`,
    close: async () => {
      clearInterval(looks);
      follow?.close();
      server.closeAllConnections();
      server.close();
      await now?.close?.();
    },
  };
}
