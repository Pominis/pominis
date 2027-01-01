// The app people download, built from a copy of the sources with our rules (../app/rules.mjs) by OpenFilm's own release script, unsigned. Started by app.sh, inside the sandbox.
import { execFileSync } from 'node:child_process';
import {
  constants,
  copyFileSync,
  cpSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statfsSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.mjs';
import { RULES, RUNS, holds, moved, placed, placedInPage, ruled } from '../app/rules.mjs';
import { layFeed } from '../app/feed.mjs';
import { asText, licences } from '../app/licences.mjs';
import { changes, named, packages } from './ours.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const [platform, arch] = process.argv.slice(2);
const at = join(root, '.dev/app');
const copy = join(at, 'src');
const out = join(at, 'out');
const mb = (bytes) => `${Math.round(bytes / 1e6)} MB`;
const say = (text) => console.log(`== ${text}`);
const room = (step) => {
  const s = statfsSync(root);
  const free = s.bavail * s.bsize;
  if (free < 2.5e9) throw new Error(`${step}: only ${mb(free)} of the disk are free, 2.5 GB have to stay`);
  return free;
};

/* 1. the copy: files take no room of their own (a clone of APFS), packages are links */
say(`copy (${mb(room('start'))} free)`);
rmSync(copy, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const files = readFileSync(join(at, 'files.txt'), 'utf8')
  .split('\0')
  .filter((one) => one && existsSync(join(root, one)) && !/(^|\/)\.gitignore$/.test(one));
const put = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to, constants.COPYFILE_FICLONE);
};
for (const file of files) put(join(root, file), join(copy, file));
cpSync(join(root, 'apps/desktop/shell/dist'), join(copy, 'apps/desktop/shell/dist'), {
  recursive: true,
  mode: constants.COPYFILE_FICLONE,
  filter: (from) => !from.endsWith('.whole'),
});
packages(copy);
put(join(at, 'modules.yaml'), join(copy, 'node_modules/.modules.yaml')); // what pnpm says of the packages, for `pnpm list`

/* 2. our rules and names, our parts where the app runs them, our signs */
say('rules');
const edit = (file, how) => {
  const path = join(copy, file);
  const before = readFileSync(path, 'utf8');
  const after = how(before);
  if (after !== before) {
    rmSync(path);
    writeFileSync(path, after, { mode: lstatSync(join(root, file)).mode });
  }
};
const lost = RULES.filter((rule) => {
  let found = true;
  edit(rule.file, (text) => {
    found = holds(text, rule);
    return found ? ruled(text, rule) : text;
  });
  return !found;
});
if (lost.length)
  throw new Error(
    `pominis/app/rules.mjs: not found any more:\n${lost.map((rule) => `  ${rule.file}: ${rule.from.slice(0, 100)}`).join('\n')}`,
  );
for (const file of files) if (changes(file)) edit(file, (text) => named(file, text));
for (const file of files)
  if (RUNS.test(file)) {
    const to = join(copy, 'packages/openfilm', file);
    put(join(root, file), to);
    const text = readFileSync(to, 'utf8');
    const now = file === 'pominis/brand.mjs' ? placed(text) : moved(text);
    if (now !== text) {
      rmSync(to);
      writeFileSync(to, now);
    }
  }
// the page is built already, and in the app nobody tells it the addresses: they are laid into it
const PAGE = join(copy, 'apps/desktop/shell/dist/assets');
let laid = 0;
for (const name of readdirSync(PAGE).filter((one) => one.endsWith('.js'))) {
  const text = readFileSync(join(PAGE, name), 'utf8');
  const now = text.includes('POMINIS_COMMUNITY') ? placedInPage(text) : text;
  if (now === text) continue;
  laid += 1;
  rmSync(join(PAGE, name));
  writeFileSync(join(PAGE, name), now);
}
if (BRAND.site && !laid)
  throw new Error('the page of the app does not know the website: placedInPage (pominis/app/rules.mjs) finds no place any more');
for (const [name, to] of [
  ['icon.icns', 'build'],
  ['icon.ico', 'build'],
  ['icon.png', 'build'],
  ['tray-black.png', 'src'],
  ['tray-white.png', 'src'],
])
  put(join(root, 'pominis/app/mark', name), join(copy, 'apps/desktop', to, name));
const LICENCES = join(copy, 'apps/desktop/licences');
mkdirSync(LICENCES, { recursive: true });
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'pominis/NOTICE.md'])
  put(join(root, file), join(LICENCES, file.split('/').at(-1)));
writeFileSync(join(LICENCES, 'licences.txt'), asText(licences()));
put(join(root, 'pominis/app/alone.html'), join(copy, 'packages/openfilm/studio/ui/dist/index.html')); // their editor alone is not built (rules.mjs); without a page in its place their command tells an assistant to build it
for (const name of ['product.json', 'product.official.json'])
  writeFileSync(join(copy, 'packages/openfilm', name), `${JSON.stringify({ desktop: { updates: BRAND.app.updates } }, null, 2)}\n`);
edit(
  'apps/desktop/package.json',
  (text) =>
    `${JSON.stringify(
      {
        ...JSON.parse(text),
        version: BRAND.version,
        productName: BRAND.name,
        description: `${BRAND.name}: interactive stories, made with an assistant beside you.`,
      },
      null,
      2,
    )}\n`,
);
{
  const need = createRequire(join(root, 'packages/openfilm/package.json'));
  const esbuild = createRequire(createRequire(need.resolve('vite')).resolve('vite'))('esbuild');
  await esbuild.build({
    entryPoints: [need.resolve('mammoth')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    legalComments: 'inline',
    logLevel: 'error',
    outfile: join(copy, 'plugins/story/word.cjs'),
  });
}
// the story to look at first (plugins/story/sample.mjs): the one in the folder POMINIS_SAMPLE names, else the one that is in the sources
if (process.env.POMINIS_SAMPLE) cpSync(process.env.POMINIS_SAMPLE, join(copy, 'plugins/story/sample'), { recursive: true });
else
  for (const file of files)
    if (file.startsWith('story-kit/examples/last-train/')) put(join(root, file), join(copy, 'plugins/story/sample', file.slice(30)));

/* 3. their release script */
say(`release ${platform} ${arch} (${mb(room('release'))} free)`);
const began = Date.now();
const env = {
  ...process.env,
  npm_config_ignore_scripts: 'true',
  npm_config_manage_package_manager_versions: 'false',
  NODE_USE_ENV_PROXY: '1',
};
delete env.OPENFILM_SIGN_IDENTITY;
delete env.APPLE_TEAM_ID;
const sign = platform === 'mac' && process.env.POMINIS_SIGN; // "Name (TEAMID)" of a Developer ID, only when somebody says so (app.sh); then their script signs and notarizes
if (sign) {
  const team = /\(([A-Z0-9]{10})\)$/.exec(sign)?.[1];
  if (!team) throw new Error('POMINIS_SIGN has to be "Name (TEAMID)", as `security find-identity -v -p codesigning` says it');
  Object.assign(env, {
    OPENFILM_SIGN_IDENTITY: sign,
    APPLE_TEAM_ID: team,
    OPENFILM_NOTARY_PROFILE: process.env.POMINIS_NOTARY || 'pominis-notary',
  });
} else Object.assign(env, { CSC_IDENTITY_AUTO_DISCOVERY: 'false', POMINIS_BOX: '1' }); // in our sandbox: the export's browser is tried by app.sh
execFileSync(process.execPath, ['scripts/release.mjs', ...(sign ? [] : ['--unsigned']), `--platform=${platform}`, `--arch=${arch}`], {
  cwd: join(copy, 'apps/desktop'),
  stdio: 'inherit',
  env,
});
say(`made in ${Math.round((Date.now() - began) / 1000)} s (${mb(room('made'))} free)`);

/* 4. what npm took is what the lock file names, file by file (their script compares the versions) */
const work = join(copy, 'apps/desktop/.release', platform === 'mac' ? arch : `${platform}-${arch}`);
const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
const sums = new Map(
  [...lock.matchAll(/^ {2}'?((?:@[^/\s]+\/)?[^@\s']+)@([^\s':(]+)'?:\n {4}resolution: \{integrity: ([^}]+)\}/gm)].map((m) => [
    `${m[1]}@${m[2]}`,
    m[3],
  ]),
);
const taken = Object.entries(JSON.parse(readFileSync(join(work, 'app/node_modules/.package-lock.json'), 'utf8')).packages)
  .filter(([path]) => path !== 'node_modules/openfilm')
  .map(([path, one]) => [`${path.replace(/^.*node_modules\//, '')}@${one.version}`, one.integrity]);
const other = taken.filter(([name, sum]) => sums.get(name) !== sum);
console.log(`${taken.length} packages, ${taken.length - other.length} with the checksum of the lock file`);
if (other.length)
  throw new Error(`not the lock file's:\n${other.map(([name, sum]) => `  ${name} ${sum} (${sums.get(name) ?? 'not in it'})`).join('\n')}`);

/* 5. the finished files, with their checksums (app/install.sh reads them) */
const made = readdirSync(join(work, 'out')).filter((one) => /\.(dmg|zip|exe|deb|AppImage)$/.test(one));
if (BRAND.app.updates) for (const one of layFeed(join(work, 'out'), join(out, 'updates'), platform, arch)) console.log(relative(root, one)); // what an app that is out there looks for (app/UPDATES.md)
for (const one of made) renameSync(join(work, 'out', one), join(out, one));
const sum = async (file) => {
  const hash = createHash('sha256');
  for await (const some of createReadStream(file)) hash.update(some);
  return hash.digest('hex');
};
const all = [];
for (const one of readdirSync(out)
  .filter((name) => /\.(dmg|zip|exe|deb|AppImage)$/.test(name))
  .sort())
  all.push(`${await sum(join(out, one))}  ${one}`);
writeFileSync(join(out, 'SHA256SUMS'), `${all.join('\n')}\n`);
writeFileSync(
  join(out, 'install.sh'),
  readFileSync(join(root, 'pominis/app/install.sh'), 'utf8').replace('@@DOWNLOADS@@', BRAND.app.downloads),
  { mode: 0o755 },
);
for (const one of made) console.log(`${relative(root, join(out, one))} ${mb(lstatSync(join(out, one)).size)}`);
