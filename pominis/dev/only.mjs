// node pominis/dev/only.mjs <file for its port> <file for its log>   the one way out while the app is built (app.sh): a proxy that lets nothing through but the
// addresses OpenFilm's release script fetches from, over TLS, and writes down each. The build itself runs in the sandbox without a network of its own.
import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
const HOSTS = [
  'registry.npmjs.org', // packages, at the versions of the lock file
  'nodejs.org', // Node
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
  'raw.githubusercontent.com', // Electron, ffmpeg and its licence, electron-builder's tools
  'cdn.playwright.dev',
  'playwright.download.prss.microsoft.com',
  'storage.googleapis.com', // the headless browser
];
const [portFile, log] = process.argv.slice(2);
const say = (line) => appendFileSync(log, `${new Date().toISOString()} ${line}\n`);
const server = createServer((_req, res) => {
  res.writeHead(403);
  res.end();
});
server.on('connect', (req, socket, head) => {
  const [host, port] = req.url.split(':');
  socket.on('error', () => {});
  if (port !== '443' || !HOSTS.includes(host)) {
    say(`REFUSED ${req.url}`);
    return void socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  }
  const out = connect(443, host, () => {
    socket.write('HTTP/1.1 200 OK\r\n\r\n');
    out.write(head);
    out.pipe(socket);
    socket.pipe(out);
  });
  let got = 0;
  out.on('data', (some) => {
    got += some.length;
  });
  out.on('close', () => {
    say(`${host} ${got}`);
    socket.destroy();
  });
  out.on('error', (error) => {
    say(`${host} ${error.code}`);
    socket.destroy();
  });
  socket.on('close', () => out.destroy());
});
server.listen(0, '127.0.0.1', () => writeFileSync(portFile, String(server.address().port)));
