/**
 * node pominis/dev/sbom.mjs > sbom.spdx.json     what this Studio is made of, for a program: every package of the lock file with its version, its checksum and its licence,
 * as SPDX 2.3. The works of others that lie in our own folders stand in REUSE.toml. Needs the packages (pominis setup). For a release; it is not kept in the repository.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const store = join(root, 'node_modules/.pnpm');
const packages = new Map();
for (const folder of readdirSync(store)) {
  const inside = join(store, folder, 'node_modules');
  let names = [];
  try {
    names = readdirSync(inside, { withFileTypes: true });
  } catch {
    continue;
  }
  for (const one of names.flatMap(({ name }) =>
    name.startsWith('@') ? readdirSync(join(inside, name)).map((more) => `${name}/${more}`) : [name],
  )) {
    if (!folder.startsWith(`${one.replace('/', '+')}@`)) continue; // its own, and not what it uses
    const { name, version, license, homepage } = JSON.parse(readFileSync(join(inside, one, 'package.json'), 'utf8'));
    packages.set(`${name}@${version}`, { name, version, homepage, licence: typeof license === 'string' ? license : license?.type });
  }
}
const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
const sums = new Map(
  [...lock.matchAll(/^ {2}'?((?:@[^/']+\/)?[^@'\n]+@[^:'(\n]+)'?:\n {4}resolution: \{integrity: sha512-([^,}]+)/gm)].map(([, id, sum]) => [
    id,
    sum,
  ]),
);
const spdx = (text) => (text && /^[\w.+-]+(?: (?:AND|OR|WITH) [\w.+-]+)*$/.test(text.replace(/[()]/g, '')) ? text : 'NOASSERTION');
const id = (text) => `SPDXRef-${text.replace(/[^A-Za-z0-9.-]/g, '-')}`;
const own = id(BRAND.name);
const all = [...packages.values()].sort((a, b) => (`${a.name}@${a.version}` < `${b.name}@${b.version}` ? -1 : 1));
console.log(
  JSON.stringify(
    {
      spdxVersion: 'SPDX-2.3',
      dataLicense: 'CC0-1.0',
      SPDXID: 'SPDXRef-DOCUMENT',
      name: `${BRAND.name} ${BRAND.version}`,
      documentNamespace: `${BRAND.app.page}/sbom/${BRAND.version}/${Date.now().toString(36)}`,
      creationInfo: {
        created: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
        creators: [`Organization: ${BRAND.maker}`, 'Tool: pominis/dev/sbom.mjs'],
      },
      packages: [
        {
          SPDXID: own,
          name: BRAND.name,
          versionInfo: BRAND.version,
          downloadLocation: BRAND.repository || 'NOASSERTION',
          filesAnalyzed: false,
          licenseDeclared: spdx(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).license),
          licenseConcluded: 'NOASSERTION',
          copyrightText: 'NOASSERTION',
        },
        ...all.map(({ name, version, homepage, licence }) => ({
          SPDXID: id(`${name}-${version}`),
          name,
          versionInfo: version,
          downloadLocation: `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`,
          filesAnalyzed: false,
          ...(typeof homepage === 'string' && /^https?:/.test(homepage) ? { homepage } : {}),
          licenseDeclared: spdx(licence),
          licenseConcluded: 'NOASSERTION',
          copyrightText: 'NOASSERTION',
          ...(sums.has(`${name}@${version}`)
            ? { checksums: [{ algorithm: 'SHA512', checksumValue: Buffer.from(sums.get(`${name}@${version}`), 'base64').toString('hex') }] }
            : {}),
          externalRefs: [
            {
              referenceCategory: 'PACKAGE-MANAGER',
              referenceType: 'purl',
              referenceLocator: `pkg:npm/${name.replace('@', '%40')}@${version}`,
            },
          ],
        })),
      ],
      relationships: [
        { spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: own },
        ...all.map(({ name, version }) => ({
          spdxElementId: own,
          relationshipType: 'DEPENDS_ON',
          relatedSpdxElement: id(`${name}-${version}`),
        })),
      ],
    },
    null,
    1,
  ),
);
