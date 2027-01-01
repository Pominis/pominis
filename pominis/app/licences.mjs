/**
 * Whose software is in this Studio, with the text of each licence: OpenFilm, which most of it is, and every other. Read from what is really there (our
 * lock's packages, the files their licences lie in), so that nothing has to be kept by hand but the few that are no packages (../NOTICE.md says where
 * each of those stands in our code). The page shows it under Settings, General, About (../page/About.tsx, `assets/licences.json`), and the app has the
 * same as files in its folder `licences` (../dev/app.mjs).
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8').trim();
const VISION = 'packages/openfilm/models/vision/licenses/';
const FONTS = 'packages/openfilm/library/text/text/files/fonts/';
const mit = (whose) => read('LICENSES/MIT.txt').replace(/^Copyright .*$/m, `Copyright (c) ${whose}`);
const apache = (whose) => `Copyright (c) ${whose}\n\n${read('LICENSES/Apache-2.0.txt')}`;
const ofl = (whose) =>
  `Copyright ${whose}\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\n\n${read('LICENSES/OFL-1.1.txt')}`;

/** What is no package. `where`: the app brings it as a program or a file of its own, with its licence beside it. */
const OTHERS = () => [
  {
    name: 'Pominis Studio',
    licence: 'AGPL-3.0',
    url: 'https://pominis.com',
    text: `${read('NOTICE')}\n\n${read('LICENSING.md')}\n\n${read('LICENSE')}`,
  },
  {
    name: 'OpenFilm',
    version: JSON.parse(read('packages/openfilm/package.json')).version,
    licence: 'MIT',
    url: 'https://github.com/openfilm/openfilm',
    text: `${read('packages/openfilm/LICENSE')}\n\n${read('THIRD_PARTY_NOTICES.md')}`,
  },
  {
    name: "OpenFilm's library",
    licence: 'CC0-1.0',
    url: 'https://openfilm.dev/library',
    text: read('packages/openfilm/library/LICENSE.md'),
  },
  { name: 'Smiley Sans', licence: 'OFL-1.1', url: 'https://atelier-anchor.com', text: read(`${FONTS}SmileySans-OFL.txt`) },
  {
    name: 'ZCOOL KuaiLe',
    licence: 'OFL-1.1',
    url: 'https://github.com/googlefonts/zcool-kuaile',
    text: read(`${FONTS}ZCOOLKuaiLe-OFL.txt`),
  },
  { name: 'BiRefNet', licence: 'MIT', url: 'https://github.com/ZhengPeng7/BiRefNet', text: read(`${VISION}BiRefNet-LICENSE.txt`) },
  { name: 'MODNet', licence: 'Apache-2.0', url: 'https://github.com/ZHKKKe/MODNet', text: read(`${VISION}MODNet-LICENSE.txt`) },
  {
    name: 'MediaPipe',
    licence: 'Apache-2.0',
    url: 'https://github.com/google-ai-edge/mediapipe',
    text: read(`${VISION}MediaPipe-LICENSE.txt`),
  },
  { name: 'RNNoise', licence: 'BSD-3-Clause', url: 'https://github.com/xiph/rnnoise', text: read('plugins/sound/RNNOISE-LICENSE.txt') },
  { name: 'ViTMatte', licence: 'MIT', url: 'https://github.com/hustvl/ViTMatte', text: read(`${VISION}ViTMatte-MIT.txt`) },
  {
    name: 'FFmpeg nv-codec-headers',
    licence: 'MIT',
    url: 'https://github.com/FFmpeg/nv-codec-headers',
    text: read('packages/openfilm/src/native-grade/NOTICE.txt'),
  },
  {
    name: 'Roboto',
    licence: 'OFL-1.1',
    url: 'https://github.com/googlefonts/roboto-classic',
    text: ofl('2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic)'),
  },
  {
    name: 'Anton',
    licence: 'OFL-1.1',
    url: 'https://github.com/googlefonts/AntonFont',
    text: ofl('2020 The Anton Project Authors (https://github.com/googlefonts/AntonFont.git)'),
  },
  {
    name: 'Material Symbols',
    licence: 'Apache-2.0',
    url: 'https://github.com/google/material-design-icons',
    text: apache('Google LLC'),
  },
  { name: 'YuNet', licence: 'MIT', url: 'https://github.com/opencv/opencv_zoo', text: read('plugins/story/eyes/LICENSE') },
  { name: 'OpenFMV', licence: 'MIT', url: 'https://github.com/Sheldon23357/OpenFMV', text: mit('2026 Sheldon23357') },
  {
    name: 'OpenFMV (another project of that name)',
    licence: 'MIT',
    url: 'https://github.com/Comedian1926/OpenFMV',
    text: mit('2026 OpenFMV contributors'),
  },
  { name: 'galforge', licence: 'MIT', url: 'https://github.com/lyra-planet/galforge', text: mit('2026 lyra-planet') },
  { name: 'twine-mcp', licence: 'MIT', url: 'https://github.com/Unveil-gg/twine-mcp', text: mit('2026 Unveil') },
  {
    name: 'OpenDirector',
    licence: 'Apache-2.0',
    url: 'https://github.com/ThinkFlowLab/OpenDirector',
    text: apache('2026 ThinkFlowLab and the OpenDirector contributors'),
  },
  ...JSON.parse(read('pominis/plugins.json')).skills.map(({ owner, name, version, license }) => ({
    name: `${owner}/${name}`,
    version,
    licence: license,
    url: `https://openfilm.dev/@${owner}`,
    text: read(`pominis/shelf/${owner}/${name}/LICENSE`),
  })),
  { name: 'FFmpeg', licence: 'GPL-3.0', url: 'https://ffmpeg.org', where: 'runtime/ffmpeg' },
  { name: 'Node.js', licence: 'MIT', url: 'https://nodejs.org', where: 'runtime/node' },
  { name: 'Chromium', licence: 'BSD-3-Clause', url: 'https://www.chromium.org', where: 'runtime/ms-playwright' },
];

const json = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
/** A package's folder as the one in `from` finds it. */
function find(name, from) {
  for (let up = from; ; up = dirname(up)) {
    const at = join(up, 'node_modules', name);
    if (existsSync(join(at, 'package.json'))) return realpathSync(at);
    if (up === dirname(up)) return null;
  }
}
/** What our build takes into a file of ours (`word.cjs`, ../dev/app.mjs), where no package of that name lies any more. */
const BUILT_IN = () => [find('mammoth', join(root, 'packages/openfilm'))].filter(Boolean);
/** What the app runs in. It is a tool to its package, so nothing above names it. */
function electron() {
  const at = find('electron', join(root, 'apps/desktop'));
  if (!at) return [];
  const one = packed(at);
  return [
    {
      ...one,
      text: `${one.text}\n\nIt has Chromium in it, and what Chromium is made of. Their licences are in LICENSES.chromium.html of this version:\nhttps://github.com/electron/electron/releases/tag/v${one.version}`,
    },
  ];
}
/** Every package that is brought along, from these folders on: what they ask for, and what that asks for. Not what is optional: the app leaves it out (their release.mjs). */
function brought(from) {
  const seen = new Set(BUILT_IN().filter((dir) => dir.includes('/node_modules/')));
  const look = (dir) => {
    const { dependencies = {}, optionalDependencies = {} } = json(dir);
    for (const name of Object.keys(dependencies)) {
      const at = name in optionalDependencies ? null : find(name, dir);
      if (!at || seen.has(at)) continue;
      if (at.includes('/node_modules/')) seen.add(at);
      look(at);
    }
  };
  for (const dir of [...from.map((one) => join(root, one)), ...BUILT_IN()]) look(dir);
  return seen;
}
const address = (one) => {
  const given = typeof one.repository === 'string' ? one.repository : one.repository?.url ?? one.homepage ?? '';
  const web = given
    .replace(/^git\+|\.git$/g, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^(?:github:)?([\w.-]+\/[\w.-]+)$/, 'https://github.com/$1');
  return /^https?:\/\//.test(web) ? web : `https://www.npmjs.com/package/${one.name}`;
};
/** One package, with the text it brings; none: what its manifest says of itself. */
function packed(dir) {
  const one = json(dir);
  const files = readdirSync(dir, { withFileTypes: true }).flatMap((each) =>
    each.isFile() && !/\.(js|json)$/.test(each.name) ? [each.name] : [],
  );
  const file = files.find((name) => /^(licen[cs]e|copying)/i.test(name));
  const notice = files.find((name) => /^notice/i.test(name));
  const licence =
    typeof one.license === 'string'
      ? one.license
      : one.license?.type ?? one.licenses?.map((each) => each.type ?? each).join(' OR ') ?? 'see its text';
  const by = typeof one.author === 'string' ? one.author : one.author?.name;
  const text = [file, notice].flatMap((name) => (name ? [readFileSync(join(dir, name), 'utf8').trim()] : [])).join('\n\n');
  const known = { MIT: mit, 'Apache-2.0': apache }[licence];
  const none = `${licence}${by ? `, ${by}` : ''}. The package brings no text of its own${
    known ? `; its licence says:\n\n${known(by ?? `the authors of ${one.name}`)}` : '.'
  }`;
  return { name: one.name, version: one.version, licence, url: address(one), text: text || none };
}
/** What the page takes into its styles, where no program sees it. */
const STYLES = () => ['@fontsource-variable/inter', 'tailwindcss'].flatMap((name) => find(name, join(root, 'packages/openfilm')) ?? []);
/** `bundled`: the folders of packages a page was built of. */
export function licences(bundled = []) {
  const folders = new Set([...STYLES(), ...brought(['packages/openfilm', 'apps/desktop', 'plugins/story', 'plugins/play']), ...bundled]);
  const all = new Map();
  for (const one of [...OTHERS(), ...electron(), ...[...folders].map(packed)]) all.set(`${one.name} ${one.version ?? ''}`, one);
  return [...all.values()].sort((a, b) => a.name.replace('@', '').localeCompare(b.name.replace('@', ''), 'en', { sensitivity: 'base' }));
}
/** For the page: each text once. */
export function forPage(list) {
  const texts = [];
  return {
    list: list.map(({ text, ...one }) => {
      if (!text) return one;
      let n = texts.indexOf(text);
      if (n < 0) n = texts.push(text) - 1;
      return { ...one, text: n };
    }),
    texts,
  };
}
/** For somebody who opens the app's folder. */
export const asText = (list) =>
  list
    .map(
      (one) =>
        `${one.name}${one.version ? ` ${one.version}` : ''} (${one.licence})\n${one.url}\n\n${
          one.text ?? `Its licence lies beside it, in ${one.where}.`
        }\n`,
    )
    .join(`\n${'-'.repeat(80)}\n\n`);
