// An older app finds a newer one at our address, fetches it and says so; what is damaged, older or not there it leaves alone.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BRAND } from '../../brand.mjs';
import { NEWS } from '../../news.mjs';
import { layFeed, named } from '../feed.mjs';

const OLDER = fileURLToPath(new URL('./older-app.mjs', import.meta.url));
/** As electron-builder leaves them after a release (its names: apps/desktop/scripts/release.mjs). */
const KINDS = {
  mac: ['arm64', 'latest-mac.yml', (v) => [`Pominis-Studio-${v}-arm64-mac.zip`, 'Pominis-Studio-arm64.dmg'], 'darwin'],
  win: ['x64', 'latest.yml', () => ['Pominis-Studio-Setup-x64.exe'], 'win32'],
  linux: ['x64', 'latest-linux.yml', () => ['Pominis-Studio-x64.AppImage', 'Pominis-Studio-x64.deb'], 'linux'],
};
async function release(folder, kind, version) {
  const [, feed, names] = KINDS[kind];
  await mkdir(folder, { recursive: true });
  const files = [];
  for (const url of names(version)) {
    const bytes = randomBytes(200_000);
    await writeFile(join(folder, url), bytes);
    files.push({ url, sha512: createHash('sha512').update(bytes).digest('base64'), size: bytes.length });
  }
  const rows = files.map((one) => `  - url: ${one.url}\n    sha512: ${one.sha512}\n    size: ${one.size}\n`).join('');
  await writeFile(
    join(folder, feed),
    `version: ${version}\nfiles:\n${rows}path: ${files[0].url}\nsha512: ${files[0].sha512}\nreleaseDate: '2026-12-24T00:00:00.000Z'\n`,
  );
}
/** The address of ours, on this computer. */
async function address(t, root, asked = []) {
  const server = http.createServer(async (request, response) => {
    const path = new URL(request.url, 'http://x').pathname;
    asked.push(path);
    const bytes = await readFile(join(root, path)).catch(() => null);
    response.writeHead(bytes ? 200 : 404, bytes ? { 'content-length': bytes.length } : {});
    response.end(bytes);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const end = () => {
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  };
  t.after(end);
  return { url: `http://127.0.0.1:${server.address().port}/studio`, end };
}
/** The app of `version` with that address in it, as the builder writes it (app-update.yml); no address, no file. */
async function app(root, kind, url, { version = BRAND.version, appImage } = {}) {
  const [arch, , , platform] = KINDS[kind];
  const home = await mkdtemp(join(root, 'app-'));
  for (const one of ['resources', 'data/logs', 'home']) await mkdir(join(home, one), { recursive: true });
  if (url)
    await writeFile(
      join(home, 'resources/app-update.yml'),
      `provider: generic\nurl: ${url}/${kind}/${arch}\nchannel: latest\nuseMultipleRangeRequest: false\nupdaterCacheDirName: pominis-studio-updater\n`,
    );
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [OLDER, JSON.stringify({ platform, arch, version, resources: join(home, 'resources'), data: join(home, 'data'), appImage })],
    {
      env: { PATH: process.env.PATH, HOME: join(home, 'home'), LOCALAPPDATA: join(home, 'home'), XDG_CACHE_HOME: join(home, 'home') },
      timeout: 40000,
    },
  );
  return stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}
const steps = (said) => said.flatMap((one) => one.status ?? []).filter((one, n, all) => one !== all[n - 1]);

test('an older app finds the newer one, fetches it and says that it is there: on a Mac, on Windows and as a Linux AppImage', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'feed-'));
  t.after(() => rm(root, { recursive: true }));
  const asked = [];
  const place = await address(t, root, asked);
  for (const kind of ['mac', 'win', 'linux']) {
    await release(join(root, 'made', kind), kind, '9.8.7');
    const laid = layFeed(join(root, 'made', kind), join(root, 'studio'), kind, KINDS[kind][0]);
    assert.match(laid.at(-1), /\.yml$/, 'the list is put there last');
    const said = await app(root, kind, place.url, {
      appImage: kind === 'linux' ? join(root, 'made/linux/Pominis-Studio-x64.AppImage') : undefined,
    });
    const way = steps(said);
    assert.deepEqual(
      way.filter((one) => one !== 'downloading'),
      ['checking', 'available', ...(kind === 'mac' ? ['staging'] : []), 'ready', 'installing'].slice(
        0,
        way.filter((one) => one !== 'downloading').length,
      ),
      kind,
    );
    const ready = said.find((one) => one.status === 'ready');
    assert.deepEqual([ready?.version, ready?.availableVersion, ready?.error], [BRAND.version, '9.8.7', null], kind);
    if (kind === 'mac') assert.equal(said.find((one) => one.handed)?.handed, 200_000, 'whole, to the Mac’s own installer');
  }
  assert.ok(
    asked.every((path) => path.startsWith('/studio/')),
    'nothing else is asked for',
  );
  assert.ok(asked.some((path) => path === '/studio/mac/arm64/latest-mac.yml'));
});
test('a Linux package is not changed by the app: it says that there is a newer one, and leads to it', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'feed-'));
  t.after(() => rm(root, { recursive: true }));
  const place = await address(t, root);
  await release(join(root, 'studio/linux/x64'), 'linux', '9.8.7');
  const said = await app(root, 'linux', place.url);
  assert.equal(said.findLast((one) => one.status).status, 'available');
  assert.equal(said.at(-1).opens, `${place.url}/linux/x64/Pominis-Studio-x64.deb`);
});
test('the same version, an older one, a damaged file, an address nobody answers at: nothing is taken, and it is said', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'feed-'));
  t.after(() => rm(root, { recursive: true }));
  const place = await address(t, root);
  const at = join(root, 'studio/mac/arm64');
  assert.equal((await app(root, 'mac', place.url)).at(-1).error, 'unavailable');
  await release(at, 'mac', BRAND.version);
  assert.equal((await app(root, 'mac', place.url)).at(-1).status, 'current');
  assert.equal((await app(root, 'mac', place.url, { version: '99.0.0' })).at(-1).status, 'current', 'never back');
  await release(at, 'mac', '9.8.7');
  await writeFile(join(at, 'Pominis-Studio-9.8.7-arm64-mac.zip'), randomBytes(200_000));
  const said = await app(root, 'mac', place.url);
  assert.deepEqual([said.at(-1).status, said.at(-1).error, said.some((one) => one.handed)], ['error', 'failed', false]);
  await place.end();
  assert.equal((await app(root, 'mac', place.url)).at(-1).error, 'offline');
});
test('without an address the app never looks', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'feed-'));
  t.after(() => rm(root, { recursive: true }));
  assert.deepEqual(steps(await app(root, 'mac', '')), ['off']);
});
test('a feed that names what was not made is not laid out', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'feed-'));
  t.after(() => rm(root, { recursive: true }));
  await writeFile(join(root, 'latest.yml'), 'version: 1.0.0\nfiles:\n  - url: a.exe\npath: a.exe\n');
  assert.deepEqual(named('files:\n  - url: a.exe\n    sha512: x\npath: a.exe\n'), ['a.exe']);
  assert.throws(() => layFeed(root, join(root, 'to'), 'win', 'x64'), /not made: a\.exe/);
});
test('the version that is built has its notes, in five languages', () => {
  assert.equal(NEWS.version, BRAND.version, 'pominis/news.mjs is written for each version');
  assert.deepEqual(Object.keys(NEWS.notes).sort(), ['en', 'es', 'ja', 'ko', 'zh-CN']);
  const kinds = NEWS.notes.en.map((one) => one.kind);
  for (const [language, notes] of Object.entries(NEWS.notes)) {
    assert.deepEqual(
      notes.map((one) => one.kind),
      kinds,
      language,
    );
    for (const one of notes) assert.ok(one.text.length > 8 && !/OpenFilm/.test(one.text), language);
  }
});
