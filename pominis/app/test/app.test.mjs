// The app people download: every rule for it finds its place, nothing in it is OpenFilm's name or leads to OpenFilm's own app, and the line for a terminal takes only the file its release names.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BRAND } from '../../brand.mjs';
import { changes, named } from '../../dev/ours.mjs';
import { says } from '../names.mjs';
import { RULES, RUNS, holds, moved, placed, placedInPage, ruled } from '../rules.mjs';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const run = promisify(execFile);
const read = (file) => readFileSync(join(root, file), 'utf8');
/** The files as the app has them. */
const made = new Map();
const text = (file) => {
  if (!made.has(file)) made.set(file, read(file));
  return made.get(file);
};
const lost = [];
for (const rule of RULES) {
  if (holds(text(rule.file), rule)) made.set(rule.file, ruled(text(rule.file), rule));
  else lost.push(`${rule.file}: ${rule.from.slice(0, 90)}`);
}
const all = (dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile() && !/node_modules/.test(one.parentPath))
    .map((one) => relative(root, join(one.parentPath, one.name)));
const theirs = ['apps/desktop/src', 'apps/desktop/scripts', 'apps/desktop/build'].flatMap(all);
for (const file of [...theirs, ...all('packages/openfilm/src'), ...all('packages/openfilm/studio/server')])
  if (changes(file)) made.set(file, named(file, text(file)));
/** Without what is only said to who reads the code. */
const bare = (code) =>
  code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*(\/\/|#|\*).*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');

test('every rule for the app finds its place', () => assert.deepEqual(lost, []));

test('the app is ours beside an OpenFilm: its own id, link, port and folders', () => {
  const { app } = BRAND;
  assert.doesNotMatch(JSON.stringify([app.id, app.link, app.home, app.folder]), /openfilm/i);
  const ports = [...read('apps/desktop/src/flavor.mjs').matchAll(/studioPort: (\d+),/g)].map((m) => Number(m[1]));
  assert.ok(ports.length >= 4);
  for (const port of [0, 1, 2, 6].map((n) => app.port + n)) {
    assert.ok(!ports.some((one) => port >= one && port <= one + 2), `port ${port} is theirs`);
    assert.ok(port < 4800 || port > 5000, `port ${port} is among their lanes`);
  }
  const flavor = /release: \{[^}]*\}/.exec(text('apps/desktop/src/flavor.mjs'))[0];
  assert.match(flavor, new RegExp(`${BRAND.name}.*${app.id}.*${app.port}`));
  assert.doesNotMatch(flavor, /openfilm/i);
  for (const file of ['src/locations.mjs', 'src/skills.mjs', 'src/media-links.mjs', 'studio/server/projects.mjs'])
    assert.doesNotMatch(bare(text(`packages/openfilm/${file}`)), /homedir\(\), '\.openfilm'|'OpenFilm', 'Projects'/, file);
  assert.doesNotMatch(bare(text('apps/desktop/src/main.mjs')), /'\.openfilm'/);
});

test("no address of OpenFilm's own app is left: nothing can bring theirs over ours", () => {
  for (const file of theirs.filter((one) => /\.(mjs|cjs|nsh|html)$/.test(one) && !/\.test\.mjs$|upload-release/.test(one)))
    for (const line of bare(text(file)).split('\n'))
      if (/openfilm\.dev|dev\.openfilm\.desktop'/.test(line)) {
        /* these know their site as one among many services, or are their other builds, which nobody makes here */
        assert.match(
          `${file} ${line}`,
          /pi-config\.mjs .*host: |flavor\.mjs .*(Preview|Dev|Bench|dev\.openfilm\.desktop\.)/,
          `${file}: ${line.trim()}`,
        );
      }
});

test("where a person reads a name in the app's own windows it is ours", () => {
  /* there they know their own skill by its words, in an assistant's folder */ for (const file of theirs.filter(
    /* nor is what OpenFilm's service answers read by anybody here */ (one) =>
      says(one) && !['apps/desktop/src/agent-skills.mjs', 'apps/desktop/src/deepseek-offer.mjs'].includes(one),
  ))
    assert.doesNotMatch(bare(text(file)), /(?<![A-Za-z$])OpenFilm(?![A-Za-z])/, file);
  assert.match(text('apps/desktop/src/main.mjs'), /details\.serviceName !== 'Pominis Studio'/);
  assert.match(text('apps/desktop/src/studio.mjs'), /serviceName: 'Pominis Studio'/);
});

test('the addresses a build was made with stand in the app, where no surroundings say them', () => {
  const env = { POMINIS_SERVICE: 'https://a.example', POMINIS_COMMUNITY: 'https://b.example', POMINIS_SITE: 'https://c.example' };
  const text = placed(read('pominis/brand.mjs'), env);
  for (const [name, at] of [
    ['service', 'a'],
    ['community', 'b'],
    ['site', 'c'],
  ])
    assert.match(text, new RegExp(`\\n  ${name}: "https://${at}\\.example",`));
  assert.equal(placed(read('pominis/brand.mjs'), {}), read('pominis/brand.mjs'));
  assert.equal(placed("site: tried('POMINIS_SITE', 'https://d.example')", { POMINIS_SITE: 'none' }), 'site: ""');
});
test('they stand in the page of the app, too, which is built already and has short names', () => {
  const page =
    'const k=(e,t="")=>n;const r={app:{updates:k("POMINIS_UPDATES")},site:k("POMINIS_SITE"),service:$a("POMINIS_SERVICE"),x:"POMINIS_SITE"}';
  assert.equal(
    placedInPage(page, { POMINIS_SITE: 'https://c.example', POMINIS_SERVICE: 'https://a.example' }),
    'const k=(e,t="")=>n;const r={app:{updates:k("POMINIS_UPDATES")},site:"https://c.example",service:"https://a.example",x:"POMINIS_SITE"}',
  );
});
test('what of ours runs in the app finds every file it asks for, from where it lies there', () => {
  // OpenFilm's own files that ask for ours, however deep they lie: ours are in its package there, not beside it
  const askers = ['packages/openfilm', 'apps/desktop/src']
    .flatMap((folder) => all(folder))
    .filter((one) => /\.(mjs|js|cjs)$/.test(one) && !/node_modules|\/dist\/|\.test\./.test(one) && read(one).includes('../pominis/'));
  assert.ok(askers.length >= 7, askers.join(' '));
  for (const file of askers) {
    const text = RULES.filter((rule) => rule.file === file).reduce((now, rule) => now.replace(rule.from, () => rule.to), read(file));
    for (const [, asked] of text.matchAll(/(?:from|import\()\s*'(\.[^']*\/pominis\/[^']+)'/g)) {
      const at = normalize(join(dirname(file), asked));
      assert.ok(at.startsWith('packages/openfilm/pominis/'), `${file} looks for ${asked} where the app has nothing`);
      assert.match(at.slice('packages/openfilm/'.length), RUNS, `${file} asks for ${asked}, which is not brought along`);
    }
  }
  const files = all('pominis').filter((one) => RUNS.test(one));
  assert.ok(files.length > 20);
  for (const file of files.filter((one) => one.endsWith('.mjs')))
    for (const [, asked] of moved(read(file)).matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)) {
      const at = normalize(join('packages/openfilm', dirname(file), asked)); // the package is node_modules/openfilm there, the app four folders above ours
      const lies = at.startsWith('packages/openfilm/pominis/')
        ? at.slice('packages/openfilm/'.length)
        : at.startsWith('packages/openfilm/plugins/')
        ? at.slice('packages/openfilm/'.length)
        : at.startsWith('packages/openfilm/')
        ? at
        : `apps/desktop/${normalize(join('node_modules/openfilm', dirname(file), asked))}`;
      assert.ok(existsSync(join(root, lies)), `${file} asks for ${asked}: no ${lies}`);
      if (lies.startsWith('pominis/')) assert.match(lies, RUNS, `${file} asks for ${lies}, which is not brought along`);
    }
});

test('our plugin finds every file it asks for from where it lies in the app, which is in the package of OpenFilm', () => {
  const files = all('plugins/story').filter(
    (one) => one.endsWith('.mjs') && !/node_modules|\/(?:test|studio|src|player\/dist|sample)\/|\/build\.mjs$/.test(one),
  );
  assert.ok(files.length > 40, String(files.length));
  for (const file of files)
    for (const [, asked] of text(file).matchAll(/^(?:import|export)[^;]*?from\s*'(\.[^']+)'/gm)) {
      const lies = normalize(join(dirname(file), asked));
      assert.ok(
        lies.startsWith('pominis/')
          ? RUNS.test(lies) && existsSync(join(root, lies))
          : existsSync(join(root, lies.startsWith('plugins/') ? '' : 'packages/openfilm', lies)),
        `${file} asks for ${asked}: the app has no ${lies}`,
      );
    }
});

test("the box around our assistant's commands goes along: its packager sees the sandbox's package, and our files for it are there", async () => {
  const { importsOf } = await import('../../../apps/desktop/scripts/node-programs.mjs');
  const named = importsOf(text('apps/desktop/src/pi-agent.mjs')); // what it is not named lies in the archive, where the app's Node reads nothing
  assert.ok(named.includes('@anthropic-ai/sandbox-runtime') && named.includes('openfilm/pominis/web/box/box.mjs'), named.join(' '));
  assert.ok(JSON.parse(read('apps/desktop/package.json')).dependencies['@anthropic-ai/sandbox-runtime'], 'a dependency of the app');
  for (const file of ['box', 'door', 'fence', 'files', 'studio']) assert.match(`pominis/web/box/${file}.mjs`, RUNS);
});

test('what the start from a terminal runs of the app lies outside its archive, also what is started by its path', () => {
  const scripts = [
    .../scripts: \[([^\]]*)\]/.exec(text('apps/desktop/scripts/node-programs.mjs'))[1].matchAll(/"src\/([\w-]+\.mjs)"/g),
  ].map((m) => m[1]);
  const seen = new Set();
  const look = (name) => {
    if (seen.has(name) || !existsSync(join(root, 'apps/desktop/src', name))) return;
    seen.add(name);
    for (const m of read(`apps/desktop/src/${name}`).matchAll(/(?:from|import\()\s*'\.\/([\w-]+\.mjs)'/g)) look(m[1]);
  };
  for (const one of scripts) look(one);
  for (const file of readdirSync(join(root, 'pominis/web')).filter((one) => one.endsWith('.mjs')))
    for (const m of read(`pominis/web/${file}`).matchAll(/apps\/desktop\/src\/([\w-]+\.mjs)/g))
      assert.ok(seen.has(m[1]), `${file} needs ${m[1]}`);
  /* named in a comment only */ for (const name of [...seen].filter((one) => !/from 'electron'/.test(read(`apps/desktop/src/${one}`))))
    for (const m of read(`apps/desktop/src/${name}`).matchAll(/new URL\('\.\/([\w-]+\.mjs)', import\.meta\.url\)/g))
      assert.ok([...seen, 'as-node.mjs', 'pi-agent.mjs'].includes(m[1]), `${name} starts ${m[1]}`);
});

test(
  'the line for a terminal: puts the release of this Mac there, takes no other file, leaves what was there when something is wrong',
  { skip: process.platform !== 'darwin' },
  async () => {
    const work = mkdtempSync(join(tmpdir(), 'line-'));
    const from = join(work, 'release');
    const home = join(work, 'own');
    mkdirSync(from);
    try {
      const arch = process.arch;
      const env = { ...process.env, HOME: work, POMINIS_HOME: home, POMINIS_FROM: from, TMPDIR: work };
      const release = async (version, says) => {
        const app = join(work, `make-${version}`, 'Pominis Studio.app/Contents/Resources');
        const at = join(app, 'app.asar.unpacked/node_modules/openfilm/pominis/app');
        mkdirSync(at, { recursive: true });
        mkdirSync(join(app, 'runtime/node'), { recursive: true });
        writeFileSync(join(app, 'runtime/node/node'), '#!/bin/sh\nshift\nexec cat "$1"\n', { mode: 0o755 });
        writeFileSync(join(at, 'terminal.mjs'), says);
        const name = `Pominis-Studio-${version}-${arch}-mac.zip`;
        await run('/usr/bin/ditto', ['-c', '-k', join(work, `make-${version}`), join(from, name)]);
        return `${createHash('sha256')
          .update(readFileSync(join(from, name)))
          .digest('hex')}  ${name}\n`;
      };
      const line = (...given) => run('/bin/bash', [join(root, 'pominis/app/install.sh'), ...given], { env });
      const first = await release('0.1.0', 'the first');
      writeFileSync(
        join(from, 'SHA256SUMS'),
        `${'0'.repeat(64)}  Pominis-Studio-0.1.0-${arch === 'arm64' ? 'x64' : 'arm64'}-mac.zip\n${first}`,
      );
      assert.match((await line('--no-open')).stdout, /the first$/);
      assert.match((await line('--no-open')).stdout, /is here already/);
      assert.match(readFileSync(join(home, 'bin/pominis-studio'), 'utf8'), /app\/now\/Pominis Studio\.app/);
      const second = await release('0.2.0', 'the second');
      writeFileSync(
        join(from, 'SHA256SUMS'),
        second.replace(/^./, (one) => (one === '0' ? '1' : '0')),
      );
      await assert.rejects(line('--no-start'), /is not the file its release names/);
      assert.match((await run(join(home, 'bin/pominis-studio'))).stdout, /the first/);
      writeFileSync(join(from, 'SHA256SUMS'), second);
      assert.match((await line('--no-start')).stdout, /Next time/);
      assert.match((await run(join(home, 'bin/pominis-studio'))).stdout, /the second/);
      assert.deepEqual(readdirSync(join(home, 'app')).sort(), ['0.2.0', 'now']);
      await assert.rejects(
        run('/bin/bash', [join(root, 'pominis/app/install.sh')], { env: { ...env, POMINIS_FROM: 'http://127.0.0.1/' } }),
        /no address/,
      );
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  },
);

test('from a terminal it says so when the Studio is open already', async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  const home = mkdtempSync(join(tmpdir(), 'open-'));
  try {
    await assert.rejects(
      run(process.execPath, [join(root, 'pominis/app/terminal.mjs'), '--no-open'], {
        env: { ...process.env, POMINIS_HOME: home, OPENFILM_STUDIO_PORT: String(server.address().port) },
      }),
      (error) => /is open already/.test(error.stdout),
    );
  } finally {
    server.close();
    rmSync(home, { recursive: true, force: true });
  }
});
