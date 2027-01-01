/**
 * The Studio from a terminal, for people who like that (install.sh): the files of the same app, run by the app's own Node, and the page in the
 * person's browser. The same settings, projects and assistants as the app's, so one of the two runs at a time.
 *   pominis-studio            starts it and opens the browser (Ctrl-C stops it)
 *   pominis-studio --no-open  says the address only
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.mjs';

const { app, name, version } = BRAND;
const env = process.env;
const given = process.argv.slice(2);
if (given.includes('--version')) {
  console.log(version);
  process.exit(0);
}
if (given.some((one) => one !== '--no-open')) {
  console.log(
    `${name} ${version}\n  ${app.link}            starts it and opens the browser (Ctrl-C stops it)\n  ${app.link} --no-open  says the address only`,
  );
  process.exit(given.includes('--help') ? 0 : 1);
}

const runtime = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../../../runtime'); // beside app.asar.unpacked
env.OPENFILM_HOME = env.POMINIS_HOME || join(homedir(), app.home);
env.OPENFILM_STUDIO_PORT ??= String(app.port);
env.OPENFILM_EXPORTS ??= join(homedir(), 'Desktop');
env.OPENFILM_NO_BROWSER ??= '1';
if (existsSync(join(runtime, 'ffmpeg'))) env.PATH = `${join(runtime, 'ffmpeg')}${delimiter}${env.PATH ?? ''}`;
if (existsSync(join(runtime, 'ms-playwright'))) env.PLAYWRIGHT_BROWSERS_PATH ??= join(runtime, 'ms-playwright');
if (process.platform === 'darwin') env.OPENFILM_INSTALL_DIR ??= resolve(runtime, '../../..'); // the camera and the Mac's graphics chip have programs in there
mkdirSync(env.OPENFILM_HOME, { recursive: true });

const taken = await new Promise((done) => {
  const one = createConnection({ host: '127.0.0.1', port: Number(env.OPENFILM_STUDIO_PORT) }, () => {
    one.destroy();
    done(true);
  });
  one.on('error', () => done(false));
});
if (taken) {
  console.log(
    `${name} is open already, as an app or in another terminal: close it there first. (Port ${env.OPENFILM_STUDIO_PORT} is in use.)`,
  );
  process.exit(1);
}

/* the address works once, so it is opened, not only said */
const opener = { darwin: ['open'], win32: ['cmd', '/c', 'start', ''], linux: ['xdg-open'] }[process.platform];
globalThis.pominisReady =
  given.includes('--no-open') || !opener
    ? null
    : (address) => {
        spawn(opener[0], [...opener.slice(1), address], { stdio: 'ignore', detached: true })
          .on('error', () => {})
          .unref();
      };
await import('../web/server.mjs');
