/**
 * A finished story for a telephone in the same Wi-Fi: a small server of its own, which knows the files of this one package and nothing else.
 * Its address holds 128 bits nobody can guess, it answers GET and HEAD only, to the address it was opened with only (so that no page of the
 * web can reach it through a name of its own), and it is gone when `close` is called. It listens on the address of the home network, never
 * on every one this computer has; without such an address it does not start.
 */
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  vtt: 'text/vtt; charset=utf-8',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  m4a: 'audio/mp4',
};
const HOME = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
/** This computer's address in the home network: the Wi-Fi's (en0, en1) before any other; none of a VPN or of a computer inside this one. */
export function homeAddress(all = networkInterfaces()) {
  const found = Object.entries(all)
    .filter(([name]) => !/^(utun|tun|tap|ppp|bridge|vmnet|vboxnet|docker|br-|veth|awdl|llw|lo)/.test(name))
    .flatMap(([name, list]) =>
      (list ?? [])
        .filter((one) => (one.family === 'IPv4' || one.family === 4) && !one.internal && HOME.test(one.address))
        .map((one) => ({ name, address: one.address })),
    );
  return (
    found.sort(
      (a, b) => Number(!/^(en[01]|wl|Wi-?Fi)/i.test(a.name)) - Number(!/^(en[01]|wl|Wi-?Fi)/i.test(b.name)) || (a.name < b.name ? -1 : 1),
    )[0]?.address ?? null
  );
}

/** `entries`: what offline.mjs gave. { address, seen(), close() }; seen: how many other devices have opened it. */
export async function serve(entries, { host }) {
  const secret = randomBytes(16).toString('base64url');
  const files = new Map(entries.map((one) => [one.name, one]));
  const devices = new Set();
  let own = '';
  const server = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, async (req, res) => {
    const refuse = (status) => {
      res.writeHead(status, { 'content-type': 'text/plain', connection: 'close' });
      res.end();
    };
    try {
      if (req.headers.host !== own) return refuse(403);
      if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(405);
      let path;
      try {
        path = decodeURIComponent(req.url.split('?')[0]);
      } catch {
        return refuse(400);
      }
      if (!path.startsWith(`/${secret}/`)) return refuse(404);
      const one = files.get(path.slice(secret.length + 2) || 'index.html');
      if (!one) return refuse(404);
      if (one.name === 'index.html') devices.add(req.socket.remoteAddress);
      const size = one.data ? one.data.length : (await stat(one.file)).size;
      const head = {
        'content-type': TYPES[one.name.split('.').at(-1)] ?? 'application/octet-stream',
        'accept-ranges': 'bytes',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      };
      const asked = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      let [from, to] = [0, size - 1]; // a video is asked for in parts
      if (asked && (asked[1] || asked[2])) {
        if (asked[1]) {
          from = Number(asked[1]);
          if (asked[2]) to = Math.min(to, Number(asked[2]));
        } else from = Math.max(0, size - Number(asked[2]));
        if (from > to || from >= size) {
          res.writeHead(416, { 'content-range': `bytes */${size}` });
          return res.end();
        }
        res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 });
      } else res.writeHead(200, { ...head, 'content-length': size });
      if (req.method === 'HEAD' || !size) return res.end();
      if (one.data) return res.end(one.data.subarray(from, to + 1));
      const source = createReadStream(one.file, { start: from, end: to });
      source.on('error', () => res.destroy());
      res.on('close', () => source.destroy());
      source.pipe(res);
    } catch {
      if (!res.headersSent) refuse(500);
      else res.destroy();
    }
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, host, done);
  });
  own = `${host}:${server.address().port}`;
  return {
    address: `http://${own}/${secret}/`,
    seen: () => devices.size,
    close: () =>
      new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      }),
  };
}
