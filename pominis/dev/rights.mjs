/**
 * node pominis/dev/rights.mjs [repository] [--table]
 * Whose every file is and under what licence, held to REUSE.toml. It refuses: a picture, a sound, a font, a film or a program's file in our folders
 * that no rule names; a licence whose text is not in LICENSES/; a rule that fits nothing any more; and, where the packages lie beside it, a package
 * under a licence that is not in the list below. A recording in OpenFilm's library is refused, too: nobody has given a licence for one. --table writes what there is, as a table.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { rules } from './reuse.mjs';

const words = process.argv.slice(2);
const root = resolve(words.find((one) => !one.startsWith('--')) ?? '.');
const read = (file) => readFileSync(join(root, file), 'utf8');

/** Licences a package may have beside code under the AGPL: none of them asks for more than it does. MPL-2.0 speaks of its own files only; EPL-2.0 alone does not go with it. */
const FINE = new Set(
  'MIT MIT-0 ISC Apache-2.0 BSD BSD-2-Clause BSD-3-Clause 0BSD BlueOak-1.0.0 Unlicense WTFPL Zlib Python-2.0 CC0-1.0 CC-BY-4.0 OFL-1.1 MPL-2.0 GPL-3.0-or-later AGPL-3.0-only AGPL-3.0-or-later'.split(
    ' ',
  ),
);
/** Packages with a licence of their own, all of them OpenFilm's choice. Named here, so that a new one is seen. */
const OWN = {
  '@anthropic-ai/claude-agent-sdk':
    "Anthropic's terms (https://code.claude.com/docs/en/legal-and-compliance): comes with the packages, is not part of this repository; the AGPL of ours allows it by a permission of its own (LICENSING.md)",
  gsap: "GreenSock's standard licence, free of charge, not an open one: OpenFilm's tests draw with it",
  khroma: 'MIT, in its text',
  spawndamnit: 'MIT, in its text',
};

const found = [];
const all = rules(read('REUSE.toml'));
const files = execFileSync('git', ['-C', root, 'ls-files', '-z'], { maxBuffer: 1 << 28, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
/** Our own folders: here whatever is no text has to be named by a rule of its own. */
const OURS = /^(?:pominis|plugins\/(?:story|play)|story-kit|skills)\//;
const DRAWN = /\.svg$/; // written by hand, as code is
/** "No CC0 dedication applies to these recordings" (packages/openfilm/library/LICENSE.md): voices and podcasts of speech services, which earlier versions had. */
const RECORDING = /^packages\/openfilm\/library\/.*\.(?:mp3|wav|m4a|aac|ogg|opus|flac)$/;
for (const name of files) {
  if (name.startsWith('LICENSES/') || name === 'LICENSE' || name === 'DCO') continue; // the texts themselves
  if (!existsSync(join(root, name))) continue;
  const rule = all.findLast((one) => one.fits.test(name));
  if (!rule) {
    found.push(`${name}: no rule of REUSE.toml fits`);
    continue;
  }
  const data = readFileSync(join(root, name));
  rule.files += 1;
  rule.bytes += data.length;
  if (RECORDING.test(name)) found.push(`${name}: a recording in OpenFilm's library, and no licence for it`);
  if (
    OURS.test(name) &&
    !DRAWN.test(name) &&
    data.subarray(0, 8000).includes(0) &&
    (rule.paths.includes('pominis/**') || rule.paths.includes('story-kit/**'))
  )
    found.push(`${name}: whose is it? No rule names it`);
}
for (const one of all) {
  if (!one.files) found.push(`REUSE.toml: nothing fits ${one.paths.join(', ')}`);
  for (const part of one.licence.split(' AND '))
    if (!existsSync(join(root, 'LICENSES', `${part}.txt`))) found.push(`LICENSES/${part}.txt is not there`);
}
for (const name of existsSync(join(root, 'LICENSES')) ? readdirSync(join(root, 'LICENSES')) : [])
  if (!all.some((one) => one.licence.split(' AND ').includes(name.replace(/\.txt$/, ''))))
    found.push(`LICENSES/${name}: no file is under it`);

/** Every package the lock has brought here, tools too. */
const store = join(root, 'node_modules/.pnpm');
const packages = new Map();
if (existsSync(store))
  for (const folder of readdirSync(store)) {
    const at = join(store, folder, 'node_modules');
    if (!existsSync(at) || !statSync(at).isDirectory()) continue;
    for (const first of readdirSync(at))
      for (const name of first.startsWith('@') ? readdirSync(join(at, first)).map((each) => `${first}/${each}`) : [first]) {
        if (!folder.replaceAll('+', '/').startsWith(`${name}@`) || !existsSync(join(at, name, 'package.json'))) continue;
        const one = JSON.parse(readFileSync(join(at, name, 'package.json'), 'utf8'));
        const licence =
          typeof one.license === 'string' ? one.license : one.license?.type ?? one.licenses?.map((each) => each.type ?? each).join(' OR ');
        packages.set(`${one.name}@${one.version}`, { name: one.name, licence: licence ?? 'none said' });
      }
  }
/** `A OR B` is fine when one of them is, `A AND B` when both are. */
const fine = (licence) =>
  licence
    .replace(/^\(|\)$/g, '')
    .split(/ OR /i)
    .some((one) => one.split(/ AND /i).every((each) => FINE.has(each.trim())));
const byLicence = {};
for (const [id, { name, licence }] of packages) {
  (byLicence[licence] ??= []).push(id);
  const own = Object.keys(OWN).find((one) => name === one || name.startsWith(`${one}-`));
  if (!fine(licence) && !own) found.push(`package ${id}: ${licence}`);
}

if (words.includes('--table')) {
  console.log('| Files | MB | Whose | Licence | Where |\n|---|---|---|---|---|');
  for (const one of all)
    console.log(
      `| ${one.files} | ${(one.bytes / 1e6).toFixed(1)} | ${one.whose.join('; ')} | ${one.licence} | ${one.paths
        .map((path) => `\`${path}\``)
        .join(', ')} |`,
    );
  console.log('\n| Packages | Licence |\n|---|---|');
  for (const [licence, ids] of Object.entries(byLicence).sort((a, b) => b[1].length - a[1].length))
    console.log(`| ${ids.length}${ids.length < 4 ? `: ${ids.join(', ')}` : ''} | ${licence} |`);
}
for (const one of found) console.log(`  ${one}`);
console.log(
  `rights: ${files.length} files by ${all.length} rules, ${packages.size || 'no'} packages looked at: ${
    found.length ? `${found.length} findings` : 'every one has its licence'
  }`,
);
process.exit(found.length ? 1 : 0);
