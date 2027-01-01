/**
 * What the app people download does differently from OpenFilm's, said as rules (as page/rules.mjs does for the page): applied to a copy of the
 * sources while the app is built (dev/app.mjs), so their files stay as they are, their release script among them. The build stops when a
 * rule no longer finds its text. Who we are and where our things lie: ../brand.mjs.
 */
import { BRAND } from '../brand.mjs';
export { holds, ruled } from '../page/rules.mjs';

const APP = BRAND.app;
const js = JSON.stringify;
/** Nobody is said to have made what others have made: whose it is stands in the app's folder `licences` and under Settings, About. */
const RIGHTS = `© 2026 ${BRAND.maker} and the authors of the open-source software in it`;
const SRC = 'apps/desktop/src/';
const RELEASE = 'apps/desktop/scripts/release.mjs';
const NODE = 'apps/desktop/scripts/node-programs.mjs';
const INSTALLER = 'apps/desktop/scripts/installer-licenses.mjs';
const LIB = 'packages/openfilm/';
/** The Studio's own parts lie in the package `openfilm` there: what of the app runs outside its archive runs from that package. */
const OURS = 'openfilm/pominis/';
/** What the start from a terminal (install.sh) runs with the app's Node, and so has to lie outside the archive, too. */
const TERMINAL = [
  'chat-ipc',
  'local-agents-ipc',
  'agent-roster',
  'openfilm-agent',
  'openfilm-models',
  'agents',
  'openfilm-command',
  'chat-store',
  'chat-drafts',
  'first-message',
  'chat-file',
  'session-navigation',
  'connectors',
  'skills-ipc',
  'keep-awake',
  'environment',
  'agent-record-worker' /* started by its path */,
].map((one) => `src/${one}.mjs`);

export const RULES = [
  // the release: our name and ids. The page is there already (pominis/build.sh: one page for the browser, the Mac and Windows); their editor alone, without a chat, nobody opens here
  {
    file: RELEASE,
    from: "run(process.execPath, [vite, 'build', '--config', 'shell/vite.config.ts', '--outDir', join(stage, 'shell/dist'), '--logLevel', 'warn'], { cwd: desktop });",
    to: "cpSync(join(desktop, 'shell/dist'), join(stage, 'shell/dist'), { recursive: true });",
  },
  {
    file: RELEASE,
    from: "run(process.execPath, [vite, 'build', '--config', 'studio/ui/vite.config.ts', '--outDir', editorDist, '--logLevel', 'warn'], { cwd: protocol });",
    to: '',
  },
  // their list of licences is made from that editor; ours is of all that is in the app (licences.mjs)
  ...['write', 'verify'].map((what) => ({
    file: RELEASE,
    from: `${what}DesktopNotices(packedResources, stage, platform + '-' + arch, electronVersion, editorDist);`,
    to: '',
  })),
  { file: RELEASE, from: "const NAME = preview ? 'OpenFilm Preview' : 'OpenFilm';", to: `const NAME = ${js(BRAND.name)};` },
  {
    file: RELEASE,
    from: "const executableName = preview ? 'openfilm-preview' : 'openfilm';",
    to: `const executableName = ${js(APP.link)};`,
  },
  { file: RELEASE, from: "  name: 'openfilm-desktop',", to: `  name: ${js(APP.link)},` },
  {
    file: RELEASE,
    from: "  homepage: 'https://openfilm.dev',\n  author: 'OpenFilm',",
    to: `  homepage: ${js(APP.page)},\n  author: ${js(BRAND.maker)},`,
  },
  {
    file: RELEASE,
    from: "const appId = preview ? 'dev.openfilm.desktop.preview' : 'dev.openfilm.desktop';",
    to: `const appId = ${js(APP.id)};`,
  },
  { file: RELEASE, from: "schemes: [preview ? 'openfilm-preview' : 'openfilm']", to: `schemes: [${js(APP.link)}]` },
  {
    file: RELEASE,
    from: "copyright: 'Copyright © 2026 OpenFilm',",
    to: `copyright: ${js(RIGHTS)},`,
  },
  {
    file: RELEASE,
    from: "maintainer: 'OpenFilm <support@openfilm.dev>',\n      vendor: 'OpenFilm',",
    to: `maintainer: ${js(`${BRAND.maker} <${APP.page}>`)},\n      vendor: ${js(BRAND.maker)},`,
  },
  {
    file: RELEASE,
    from: "ProductName: 'OpenFilm', FileDescription: 'OpenFilm', CompanyName: 'OpenFilm', OriginalFilename: 'OpenFilm.exe',\n    InternalName: 'OpenFilm', LegalCopyright: 'Copyright © 2026 OpenFilm',",
    to: `ProductName: NAME, FileDescription: NAME, CompanyName: ${js(
      BRAND.maker,
    )}, OriginalFilename: \`\${NAME}.exe\`,\n    InternalName: NAME, LegalCopyright: ${js(RIGHTS)},`,
  },
  {
    file: RELEASE,
    from: 'asarUnpack: unpackPatterns(unpacked),',
    to: "asarUnpack: [...unpackPatterns(unpacked), 'src/preload.cjs', 'shell/dist/**'],",
    why: 'the start from a terminal serves the same page',
  },
  {
    file: RELEASE,
    from: 'find(file => modelWeights.test(file))',
    to: "find(file => modelWeights.test(file) && !file.endsWith('plugins/story/eyes/yunet.onnx'))",
  }, // what finds the faces in a picture is 0.2 MB: brought along, no download
  {
    file: RELEASE,
    from: "...(linux ? { executableName, toolsets: { appimage: '1.0.3' } } : {}),",
    to: "...(linux ? { executableName, toolsets: { appimage: '1.0.3' } } : win ? { toolsets: { nsis: '1.2.1' } } : {}),",
  }, // the Windows installer on a Mac without Rosetta: the builder's older tool for it runs on Intel only
  {
    file: RELEASE,
    from: "    if (process.arch === 'arm64') {\n      const { launchPages }",
    to: "    if (process.arch === 'arm64' && !process.env.POMINIS_BOX) {\n      const { launchPages }",
    why: 'the unseen browser of an export ends at once in a sandbox (exit 4); app.sh starts it afterwards, outside',
  },
  {
    file: NODE,
    from: "scripts: ['src/as-node.mjs', 'src/pi-agent.mjs'],",
    to: `scripts: ['src/as-node.mjs', 'src/pi-agent.mjs', ${TERMINAL.map(js).join(', ')}],`,
  },
  // Windows takes away what is named there, and nothing else
  {
    file: 'apps/desktop/build/installer.nsh',
    from: '  !insertmacro ${DO} "resources\\licenses"\n',
    to: '  !insertmacro ${DO} "resources\\licenses"\n  !insertmacro ${DO} "resources\\licences"\n',
  },
  // the finished downloads are opened again and looked through for these: ours lie in `licences`, their editor's are not in it
  {
    file: INSTALLER,
    from: `    'app.asar', 'licenses/LICENSE.OpenFilm.txt', 'licenses/LICENSE.electron.txt', 'licenses/LICENSES.chromium.html', 'licenses/ELECTRON-SOURCE.txt',
    'licenses/THIRD_PARTY_NOTICES.md', 'licenses/THIRD_PARTY_LICENSES.txt', 'licenses/STUDIO_LICENSES.txt', 'licenses/DESKTOP_DEPENDENCIES.txt',
    'licenses/EDITOR_SOURCES.json', 'licenses/SOURCES.md', 'licenses/SOURCE-MANIFEST.json', 'licenses/MEDIA-SOURCES.md',`,
    to: `    'app.asar', 'licences/LICENSE', 'licences/THIRD_PARTY_NOTICES.md', 'licences/NOTICE.md', 'licences/licences.txt',
    'licenses/LICENSE.electron.txt', 'licenses/LICENSES.chromium.html', 'licenses/ELECTRON-SOURCE.txt',`,
  },
  { file: INSTALLER, from: "for (const file of [...notices, 'shell/dist/' + noticesFile]) {", to: 'for (const file of []) {' },
  // whose software is in it, for somebody who opens its folder: OpenFilm's LICENSE and THIRD_PARTY_NOTICES as they are, and every other (licences.mjs)
  {
    file: RELEASE,
    from: "extraResources: [{ from: runtime, to: 'runtime' }],",
    to: "extraResources: [{ from: runtime, to: 'runtime' }, { from: join(desktop, 'licences'), to: 'licences' }],",
  },

  // whose app it is while it runs: name, port, link, and folders beside OpenFilm's, never the same
  {
    file: `${SRC}flavor.mjs`,
    from: "release: { productName: 'OpenFilm', bundleId: 'dev.openfilm.desktop', studioPort: 4747,",
    to: `release: { productName: ${js(BRAND.name)}, bundleId: ${js(APP.id)}, studioPort: ${APP.port},`,
  },
  { file: `${SRC}deep-links.mjs`, from: "export const PROTOCOL = 'openfilm';", to: `export const PROTOCOL = ${js(APP.link)};` },
  {
    file: `${SRC}main.mjs`,
    from: "const STUDIO_HOME = IDENTITY.studioHome ?? process.env.OPENFILM_HOME ?? join(app.getPath('home'), '.openfilm');",
    to: `const STUDIO_HOME = process.env.POMINIS_HOME || join(app.getPath('home'), ${js(APP.home)});`,
  },
  // an agent outside is told where our Studio is, always: no program guesses it
  { file: `${SRC}main.mjs`, from: "STUDIO_HOME === join(app.getPath('home'), '.openfilm') ? {} : ", to: '' },
  ...['src/locations.mjs', 'src/skills.mjs', 'src/media-links.mjs', 'studio/server/projects.mjs'].map((file) => ({
    file: LIB + file,
    from: "join(homedir(), '.openfilm')",
    to: `join(homedir(), ${js(APP.home)})`,
  })),
  {
    file: `${LIB}src/locations.mjs`,
    from: "!relative(join(homedir(), '.openfilm'), home)",
    to: `!relative(join(homedir(), ${js(APP.home)}), home)`,
  },
  // their page of an account (its plan and its use, from their service): ours stands on the website, so this one knows no address at all
  { file: `${SRC}account-view.mjs`, from: "const site = 'https://openfilm.dev';", to: "const site = 'https://openfilm.invalid';" },
  // the file somebody makes for a question has the crashes of our app in it, never those of OpenFilm's beside it
  {
    file: `${LIB}studio/server/diagnostics.mjs`,
    from: String.raw`const APP_PATH = /^Path:[ \t]*\S[^\n]*\/OpenFilm[^/\n]*\.app\//m;`,
    to: String.raw`const APP_PATH = /^Path:[ \t]*\S[^\n]*\/` + BRAND.name + String.raw`[^/\n]*\.app\//m;`,
  },
  {
    file: `${LIB}studio/server/diagnostics.mjs`,
    from: String.raw`dev\.openfilm\.desktop(?:`,
    to: `${APP.id.replaceAll('.', String.raw`\.`)}(?:`,
  },
  // where a broken installation sends one, and Linux an update: never to OpenFilm's own
  {
    file: `${SRC}install-incomplete.mjs`,
    from: "const downloads = 'https://openfilm.dev/download/desktop';",
    to: `return ${js(APP.downloads.replace(/\/latest\/download$/, '/latest') || BRAND.site || APP.page)};`,
  },
  { file: `${SRC}install-incomplete.mjs`, from: "return 'https://openfilm.dev';", to: `return ${js(APP.page)};` },
  {
    file: `${SRC}update-linux.mjs`,
    from: "export const LINUX_DOWNLOAD_URL = 'https://openfilm.dev';",
    to: `export const LINUX_DOWNLOAD_URL = ${js(APP.page)};`,
  },

  // what may leave for OpenFilm's servers: their free library, once somebody opens it, and nothing else (../web/quiet.mjs), in the window's process, the Studio's and what an assistant runs
  { file: `${SRC}main.mjs`, first: `import { CLOSED } from '${OURS}app/begin.mjs';` },
  {
    file: `${SRC}main.mjs`,
    from: '    extra: {\n      OPENFILM_HOME: STUDIO_HOME,',
    to: '    extra: {\n      ...CLOSED,\n      OPENFILM_HOME: STUDIO_HOME,',
  },
  {
    file: `${SRC}main.mjs`,
    from: '    env: {\n      OPENFILM_HOME: env.OPENFILM_HOME,',
    to: '    env: {\n      ...CLOSED,\n      OPENFILM_HOME: env.OPENFILM_HOME,',
  },
  {
    file: `${SRC}studio-process.mjs`,
    first: `import { unasked } from '${OURS}web/quiet.mjs'; import { signedIn } from '${OURS}web/met.mjs'; import { layShelf } from '${OURS}web/shelf.mjs'; import { busy as making } from '${OURS}money/story.mjs';`,
  },
  {
    file: `${SRC}studio-process.mjs`,
    from: 'studio = await startStudio({',
    to: 'await layShelf(); await signedIn(); studio = await unasked(() => startStudio({',
  }, // with what of the community comes along (../shelf)
  {
    file: `${SRC}studio-process.mjs`,
    from: 'editorDir: process.env.OPENFILM_EDITOR_DIR } : {}),\n  });',
    to: 'editorDir: process.env.OPENFILM_EDITOR_DIR } : {}),\n  }));',
  },
  // their own assistant needs an account there: offered once there is a service of ours
  ...(BRAND.service
    ? []
    : [
        {
          file: `${SRC}agent-definitions.mjs`,
          from: '  return !platforms || platforms.includes(platform);',
          to: "  return id !== 'openfilm' && (!platforms || platforms.includes(platform));",
        },
      ]),
  // the computer stays awake while pictures and voices are made, too, not only while an assistant works or a film is drawn
  {
    file: `${SRC}studio-process.mjs`,
    from: "  send({ type: 'ready', origin: studio.origin,",
    to: "  let made = false; setInterval(() => { if (making() !== made) { made = !made; send({ type: 'making', active: made }); } }, 5000).unref();\n  send({ type: 'ready', origin: studio.origin,",
  },
  {
    file: `${SRC}studio.mjs`,
    from: "else if (message?.type === 'exports-active') onExportActivity?.(message.active === true);",
    to: "else if (message?.type === 'exports-active') onExportActivity?.(message.active === true);\n      else if (message?.type === 'making') onExportActivity?.(message.active === true, true);",
  },
  {
    file: `${SRC}main.mjs`,
    from: 'function exportActivity(active) {\n',
    to: "function exportActivity(active, making = false) {\n  if (making || !active) awake.set(active && making, 'making');\n  if (making) return;\n",
  },
  // every turn of an assistant comes to its end, also when its window is closed or the app was killed (../web/turns.mjs)
  {
    file: `${SRC}main.mjs`,
    first: `import { SELF as pominisSelf, turnsEnd } from '${OURS}web/turns.mjs'; const pominisTurns = turnsEnd();`,
  },
  ...[
    ['const { projectFiles } = registerChatIpc(', ''],
    [
      'localAgents = registerLocalAgentIpc(',
      '    studioAddress: () => studio && { origin: studio.origin, pagesOrigin: studio.pagesOrigin },\n',
    ],
  ].map(([what, between]) => ({
    file: `${SRC}main.mjs`,
    from: `  ${what}ipcMain, {\n${between}    trusted: fromPage,`,
    to: `  ${what}pominisTurns.over(ipcMain), {\n${between}    trusted: (event) => event === pominisSelf || fromPage(event),`,
  })),
  // what an assistant is told this Studio is for, and our routes (two of the lines in ../CHANGES.md), from where they lie here
  { file: `${SRC}agents.mjs`, from: "from '../../../pominis/page/guidance.mjs';", to: `from '${OURS}page/guidance.mjs';` },
  {
    file: `${LIB}studio/server/projects.mjs`,
    from: "from '../../../../pominis/web/story-name.mjs';",
    to: "from '../../pominis/web/story-name.mjs';",
  },
  // its names online (web/out.mjs): empty in the app, where the Studio is on one's own computer
  ...['server.mjs', 'pages.mjs', 'plugin-pages.mjs'].map((file) => ({
    file: `packages/openfilm/studio/server/${file}`,
    from: "from '../../../../pominis/web/out.mjs';",
    to: "from '../../pominis/web/out.mjs';",
  })),
  {
    file: `${LIB}studio/server/server.mjs`,
    from: "from '../../../../pominis/money/routes.mjs';",
    to: "from '../../pominis/money/routes.mjs';",
  },
  // the maker of pictures, films and voices with the account: one folder deeper
  ...['gemini-voices', 'queue', 'sent'].map((name) => ({
    file: `${LIB}studio/server/providers/openfilm.mjs`,
    from: `from '../../../../../pominis/money/${name}.mjs';`,
    to: `from '../../../pominis/money/${name}.mjs';`,
  })),
  {
    file: `${LIB}studio/server/fetch-repo.mjs`,
    from: "import('../../../../pominis/community/bring.mjs')",
    to: "import('../../pominis/community/bring.mjs')",
  },
  {
    file: `${LIB}package.json`,
    from: '    "./package.json": "./package.json"\n',
    to: '    "./pominis/*": "./pominis/*",\n    "./package.json": "./package.json"\n',
  },
  { file: `${LIB}package.json`, from: '    "bin",\n', to: '    "bin",\n    "pominis",\n' },
  // a script as a Word file is read with the library OpenFilm brings for its page only
  {
    file: 'plugins/story/script.mjs',
    from: "createRequire(createRequire(import.meta.url).resolve('openfilm/package.json'))('mammoth')",
    to: "createRequire(import.meta.url)('./word.cjs')",
  },
  // in the app our plugin lies in OpenFilm's package, not beside it
  ...['src/media-fingerprint.mjs', 'studio/server/media-made.mjs'].map((file) => ({
    file: 'plugins/story/remade.mjs',
    from: `'../../packages/openfilm/${file}'`,
    to: `'../../${file}'`,
  })),
];

/** Of this folder, what runs in the app; from there the ways to OpenFilm's own files are others. */
export const RUNS =
  /^pominis\/(brand\.mjs|plugins\.json|NOTICE\.md|PLUGINS\.md|app\/(begin|unseen|terminal)\.mjs|page\/guidance\.mjs|(money|community)\/[\w-]+\.mjs|web\/(tab\/)?[\w-]+\.(mjs|js|html)|web\/draw\/made\.js|shelf\/.+)$/;
/** The addresses this build was made with (POMINIS_SITE, _SERVICE, _COMMUNITY, _UPDATES) stand in the app's own brand.mjs: where it runs nobody sets them. */
export const placed = (text, env = process.env) =>
  text.replace(/tried\('(POMINIS_\w+)'(?:, '[^']*')?\)/g, (as, name) =>
    env[name] ? JSON.stringify(env[name] === 'none' ? '' : env[name]) : as,
  );
/** The same in the page as it is built, where `tried` has a name of one or two letters. Without them the installed app knew neither the website nor the community on its page. */
export const placedInPage = (text, env = process.env) =>
  text.replace(/(?<![\w$.])[\w$]+\("(POMINIS_(?:SITE|SERVICE|COMMUNITY|UPDATES))"\)/g, (as, name) =>
    env[name] ? JSON.stringify(env[name] === 'none' ? '' : env[name]) : as,
  );
export const moved = (text) => text.replaceAll('../../packages/openfilm/', '../../').replaceAll('../../apps/desktop/', '../../../../');
