/**
 * Whose name stands where OpenFilm's code says it to somebody: to a person, to an assistant, to a service that is asked. Ours, and `pominis` for its
 * command. Applied while the page is built (../page/vite.config.ts) and to the copy the Studio runs from, as the app is made of it (../dev/ours.mjs),
 * so their files stay as they are and nothing has to be listed sentence by sentence.
 *
 * Changed is what is said: strings, templates and texts of a page in code, the words of a manifest, what an assistant reads. Not changed are names
 * things are found by (`openfilm/…` a module, `.openfilm/` in a project, `OPENFILM_…`, `x-openfilm-…`, addresses), so projects open in both
 * programs; comments; and who has written what: authors, licences, copyright, where a thing came from.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { name: NAME, command: COMMAND, app: APP } = BRAND;
const site = (BRAND.site || APP.page).replace(/^https?:\/\//, '');

/** What of OpenFilm is not said to be ours, but called what it is: the free library, which they have made. */
const LIBRARY = [
  [/OpenFilm(\\?['’]s) (?:own )?(music|sound effects|stickers)/g, 'the free library$1 $2'],
  [/OpenFilm\\?['’]s (?:own |free )*library/g, 'the free library'],
  [/OpenFilm['’]s own packs/g, 'its own packs'],
  [/OpenFilm(\\?['’]s) vector search/g, 'the free library$1 vector search'],
  [/OpenFilm 的向量检索/g, '免费素材库的向量检索'],
  [/OpenFilm (?:自己)?的(?:免费)?素材库/g, '免费素材库'],
  [/OpenFilm の(?:無料)?ライブラリ/g, '無料ライブラリ'],
  [/OpenFilm(?:의)? (?:무료 )?라이브러리/g, '무료 라이브러리'],
  [/(biblioteca(?: gratuita)?) de OpenFilm/g, '$1'],
];
/** What stands before and after a name depends on how it sounds: "an OpenFilm project", OpenFilm이, OpenFilm을. */
const BESIDE = [
  [/\b([Aa])n (?=OpenFilm\b)/g, '$1 '],
  [
    /OpenFilm(이(?=[\s,.]|$)|은|을|과|으로|이에요|이라)/g,
    (_, one) => `OpenFilm${{ 이: '가', 은: '는', 을: '를', 과: '와', 으로: '로', 이에요: '예요', 이라: '라' }[one]}`,
  ],
];
/** A sentence, a page, the words of a manifest. */
export const inWords = (text) =>
  [...LIBRARY, ...BESIDE]
    .reduce((now, [from, to]) => now.replace(from, to), text)
    .replace(/OpenFilm-(?=Studio|Setup|\$\{|')/g, `${NAME.replace(' ', '-')}-`)
    .replace(new RegExp(`${NAME.replace(' ', '-')}-Studio`, 'g'), NAME.replace(' ', '-'))
    .replace(/(?<![A-Za-z$_])OpenFilm(?: Studio)?(?![A-Za-z_]|\.(?:aep|jsx|unitypackage|hda)\b)/g, () => NAME) // not a file one of their connectors makes
    .replace(/(?<![\w./@-])openfilm\.dev(?![\w/-])/g, site)
    .replace(/(?<=@)openfilm\.local/g, `${COMMAND}.local`)
    .replace(/(?<=utm_source=)openfilm/g, COMMAND)
    .replace(/(?<![\w./@:$-])openfilm-desktop(?![\w-])/g, APP.link)
    .replace(/(?<![\w./@:$-])openfilm(?= |\\?`)/g, COMMAND);
/** Kept though it is said: marks by which a file or a folder made by either program is known. */
const MARKS = /subtitle layout v\d|OpenFilm Packs/;
const SAID = /OpenFilm|openfilm(?:[ `.]|-desktop)/;

let ts = null;
const typescript = () => {
  const store = join(root, 'node_modules/.pnpm');
  return (ts ??= createRequire(import.meta.url)(
    join(
      store,
      readdirSync(store).find((one) => one.startsWith('typescript@')),
      'node_modules/typescript',
    ),
  ));
};
/** The same in code: in its strings, templates and JSX texts, and nowhere else. */
export function inCode(text, file) {
  if (!SAID.test(text)) return text;
  const { createSourceFile, forEachChild, ScriptKind, ScriptTarget, SyntaxKind } = typescript();
  const kind = /\.tsx$/.test(file) ? ScriptKind.TSX : /\.ts$/.test(file) ? ScriptKind.TS : ScriptKind.JSX;
  const source = createSourceFile(file, text, ScriptTarget.Latest, true, kind);
  const SAYS = [
    SyntaxKind.StringLiteral,
    SyntaxKind.NoSubstitutionTemplateLiteral,
    SyntaxKind.TemplateHead,
    SyntaxKind.TemplateMiddle,
    SyntaxKind.TemplateTail,
    SyntaxKind.JsxText,
  ];
  let out = '';
  let at = 0;
  const see = (node) => {
    if (SAYS.includes(node.kind)) {
      const from = node.getStart(source);
      const was = text.slice(from, node.end);
      const now = MARKS.test(was) ? was : inWords(was);
      if (now !== was) {
        out += text.slice(at, from) + now;
        at = node.end;
      }
    }
    forEachChild(node, see);
  };
  see(source);
  return out + text.slice(at);
}
/** The words of a manifest, line by line; who has made it and where it came from stay. */
const inManifest = (text) =>
  text
    .split('\n')
    .map((line) => (/^\s*"(name|url|author|homepage|repository|license|\$schema|engines)"\s*:/.test(line) ? line : inWords(line)))
    .join('\n');

/** What of the copy the Studio runs from is said to somebody. */
const CODE =
  /^(apps\/desktop\/(?:src|scripts(?=\/mac-info))|packages\/openfilm\/(bin|src|studio)|plugins\/(?!story\/|play\/)[\w-]+)\/.*\.(mjs|cjs|js)$/;
const TEXT =
  /^(packages\/openfilm\/SYSTEM_PROMPT\.md|plugins\/(?!story\/|play\/)[\w-]+\/skills\/.*\.(md|txt)|apps\/desktop\/src\/[\w-]+\.html|apps\/desktop\/build\/i18n\/installer\.nsh)$/;
const MANIFEST = /^plugins\/(?!story\/|play\/)[\w-]+\/(.*\/)?(plugin|openfilm)\.json$/;
const NOT = /\.test\.mjs$|\/(test|dist|fixtures|bench|node_modules)\//;
export const says = (file) => !NOT.test(file) && (CODE.test(file) || TEXT.test(file) || MANIFEST.test(file));
export const said = (text, file) => (CODE.test(file) ? inCode(text, file) : MANIFEST.test(file) ? inManifest(text) : inWords(text));

/** The command itself: a second name for the same program. `openfilm` stays beside it, for what an earlier conversation or somebody else's skill says. */
const SRC = 'apps/desktop/src/';
const LIB = 'packages/openfilm/';
const js = JSON.stringify;
const KEEPERS = "['openfilm', 'riverisbuilding']";
export const RULES = [
  /* a film whose story lies open may be taken and gone on with: our community says so among what it holds, where OpenFilm's has a word of its own */
  {
    file: 'packages/openfilm/studio/server/examples.mjs',
    from: '...(videoOnly || hosted.remixable === true ? {} : { remixable: false }),',
    to: "...(videoOnly || hosted.remixable === true || parts.includes('story') ? {} : { remixable: false }),",
  },
  /* a command typed in a clone (../cli.mjs) uses the Studio that runs: where there is none it says how to start ours, and starts no editor without our parts beside it */
  {
    file: 'packages/openfilm/studio/client.mjs',
    from: "  const logs = join(studioHome(), 'logs');\n",
    to: "  if (process.env.POMINIS_STARTS) throw new Error(`The Studio is not running. Start it first: ${process.env.POMINIS_STARTS}`);\n  const logs = join(studioHome(), 'logs');\n",
  },
  {
    file: 'packages/openfilm/bin/openfilm.mjs',
    from: "  if (cmd === 'open') {\n",
    to: "  if (cmd === 'open' && !process.env.POMINIS_STARTS) {\n",
  },
  {
    file: 'packages/openfilm/src/open-command.mjs',
    from: "  if (!existsSync(new URL('../studio/ui/dist/index.html', import.meta.url))) {",
    to: "  if (!process.env.POMINIS_STARTS && !existsSync(new URL('../studio/ui/dist/index.html', import.meta.url))) {",
  },
  {
    file: 'packages/openfilm/src/open-command.mjs',
    from: "            : '         open this address in your built-in browser now, or give it to the person'",
    to: "            : process.env.POMINIS_STARTS ? '         no page of the Studio is open: press Enter in the window it was started in, and open the address it gives'\n            : '         open this address in your built-in browser now, or give it to the person'",
  },
  /* Assets shows the words a picture was made with, to be read and copied: whole, and not their first 400 letters */
  { file: 'plugins/canvas/made.mjs', from: 'const PROMPT_MAX = 400;', to: 'const PROMPT_MAX = Infinity;' },
  { file: `${SRC}openfilm-command.mjs`, from: 'sq(`${bin}/openfilm`)', to: `sq(\`\${bin}/${COMMAND}\`)` },
  {
    file: `${SRC}openfilm-command.mjs`,
    from: "  const bin = join(dir, 'bin');\n  mkdirSync(bin, { recursive: true });\n",
    to: `  const bin = join(dir, 'bin');\n  mkdirSync(bin, { recursive: true });\n  if (platform === 'win32') writeFileSync(join(bin, '${COMMAND}.cmd'), commandScriptWindows(node, openfilmCli(), { ffmpeg, env }));\n  writeFileSync(join(bin, '${COMMAND}'), commandScript(node, openfilmCli(), { ffmpeg, env, platform }), { mode: 0o755 });\n`,
  },
  { file: `${SRC}agents.mjs`, from: "OPENFILM_RUN: run ?? 'openfilm'", to: `OPENFILM_RUN: run ?? ${js(COMMAND)}` },
  { file: `${SRC}read-only-command.mjs`, from: "case 'openfilm':", to: `case ${js(COMMAND)}: case 'openfilm':` },
  {
    file: `${SRC}skills-ipc.mjs`,
    from: "asRun(skillText(skill, 'app'), 'openfilm')",
    to: `asRun(skillText(skill, 'app'), ${js(COMMAND)})`,
  },
  {
    file: `${LIB}src/skills.mjs`,
    from: '.replace(/`openfilm(?=[\\s`])/g, `\\`${run}`)',
    to: `.replace(/\`(?:openfilm|${COMMAND})(?=[\\s\`])/g, \`\\\`\${run}\`)`,
  },
  {
    file: `${LIB}bin/openfilm.mjs`,
    from: "'npx -y openfilm@latest' : 'openfilm')",
    to: `'npx -y openfilm@latest' : ${js(COMMAND)})`,
  },
  { file: `${LIB}bin/openfilm.mjs`, from: '/^( {2})?openfilm(?= )/gm', to: `/^( {2})?(?:openfilm|${COMMAND})(?= )/gm` },
  { file: `${LIB}bin/openfilm.mjs`, from: "connectorsLine('openfilm')", to: `connectorsLine(${js(COMMAND)})` },
  // who thinks long is not cut off in the middle of a thought: an outline can take 32,000 tokens of it; our service allows as many
  { file: `${SRC}pi-config.mjs`, from: 'const MAX_OUTPUT = 32_000;', to: 'const MAX_OUTPUT = 64_000;' },
  // an answer whose stream breaks off is a lost connection, too: said in the person's language, with the way on, and not in the program's words
  {
    file: `${SRC}pi-config.mjs`,
    from: 'fetch failed|terminated|socket hang up)',
    to: 'fetch failed|terminated|socket hang up|stream ended without finish_reason)',
  },
  // the long answers of earlier turns are not paid for again with each step (web/lighter.mjs)
  {
    file: `${SRC}pi-agent.mjs`,
    first: "const { lighter } = await import('openfilm/pominis/web/lighter.mjs').catch(() => import('../../../pominis/web/lighter.mjs'));",
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: '      /* Check the complete context, including its system/tools, before logging it.',
    to: `      { name: 'pominis-lighter', hidden: true, factory: (pi) => {
        pi.on('context_with_system', (event) => {
          const messages = lighter(event.messages);
          return messages === event.messages ? undefined : { messages };
        });
      } },
      /* Check the complete context, including its system/tools, before logging it.`,
  },
  // of the free library what its two keepers have gathered: OpenFilm's own packs and those of the one maker it vouches for with its signature (../plugins.json), each thing CC0 or MIT. Anybody may add to it, and some have: a star's song "from youtube", noises "found for free", beats free "up to 10000 plays"
  ...[
    ['  for (const entry of json.items) {\n', 'json.items'],
    ['  for (const entry of json.packs) {\n    const pack = decodePack(entry, shardOf', 'json.packs'],
  ].map(([from, list]) => ({
    file: `${LIB}studio/server/community-library.mjs`,
    from,
    to: from.replace(list, `${list}.filter((one) => ${KEEPERS}.includes(String(one?.by).toLowerCase()))`),
  })),
  // the report somebody sends with a question: the version of ours stands under About, this one is the program's below it
  { file: `${LIB}src/doctor.mjs`, from: "label: 'OpenFilm', text: `${VERSION}", to: "label: 'Engine', text: `${VERSION}" },
  // a service signed in to is told who asks, and shows it to the person
  { file: `${SRC}connectors.mjs`, from: "client_uri: 'https://openfilm.dev'", to: `client_uri: ${js(APP.page)}` },
  // services that know no program but by a page about it: OpenFilm's page is not ours to show. Until ours has one (`POMINIS_CLIENT_PAGE`) such a service says that it cannot be signed in to
  {
    file: `${SRC}connectors.mjs`,
    from: "export const CLIENT_DOCUMENT = 'https://openfilm.dev/oauth/client-metadata.json';",
    to: "export const CLIENT_DOCUMENT = process.env.POMINIS_CLIENT_PAGE ?? '';",
  },
  {
    file: `${SRC}connectors.mjs`,
    from: 'clientMetadataDocument: (metadata) => (byDocument(metadata) || attempt.document ?',
    to: 'clientMetadataDocument: (metadata) => (CLIENT_DOCUMENT && (byDocument(metadata) || attempt.document) ?',
  },
  // what runs code of its own in a list of ours says so, and it is kept (../money/routes.mjs)
  {
    file: `${LIB}studio/server/skill-catalog.mjs`,
    from: "    ...(typeof e.approval?.signature === 'string' ?",
    to: "    ...(e.desktop === true ? { desktop: true } : {}),\n    ...(typeof e.approval?.signature === 'string' ?",
  },
  // our service names a film's picture by its file and not by what is in it, and that name is the picture's version alone: held to it as a digest (new in 1.0.0), no film of the community had a picture
  {
    file: `${LIB}studio/server/community-pictures.mjs`,
    from: 'const expected = /@([a-f0-9]{64})$/.exec(key)?.[1];',
    to: 'const expected = undefined;',
  },
  // the commands and the file tools of the Studio's own assistant stay in a box on one's own computer, as OpenFilm had it in 0.6.1 (../web/box/box.mjs says why); online, and in our tests, the whole Studio is
  // in one. What it was told at its start is taken out of the surroundings its commands see
  {
    file: `${SRC}agents.mjs`,
    from: '      answerOnly: this.opts.answerOnly === true,\n',
    to: '      answerOnly: this.opts.answerOnly === true,\n      box: { binDir: this.opts.binDir, fallbackDir: this.opts.fallbackDir, mine: this.opts.skills?.mine },\n',
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: "const config = JSON.parse(process.env.OPENFILM_PI ?? '{}');\n",
    to: `const config = JSON.parse(process.env.OPENFILM_PI ?? '{}');
delete process.env.OPENFILM_PI;
const pominisBox = config.answerOnly || process.env.POMINIS_OUT || process.env.POMINIS_BOXED ? null : await (async () => {
  const { box } = await import('openfilm/pominis/web/box/box.mjs').catch((error) => (error.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED' ? import('../../../pominis/web/box/box.mjs') : Promise.reject(error)));
  const { openfilmCli } = await import('./openfilm-command.mjs');
  const { resolveToCwd: toolPath, resolveReadPathAsync } = await import(new URL('./core/tools/path-utils.js', import.meta.resolve('@earendil-works/pi-coding-agent')));
  return box({
    pi: await import('@earendil-works/pi-coding-agent'), sandbox: () => import('@anthropic-ai/sandbox-runtime'), runtime: import.meta.resolve('@anthropic-ai/sandbox-runtime'), paths: { toolPath, resolveReadPathAsync },
    cli: openfilmCli(), studio: async () => (await import('openfilm/pominis/web/box/studio.mjs').catch(() => import('../../../pominis/web/box/studio.mjs'))).running(), given: config.box,
  });
})();
`,
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: '  let sessionId = null;\n',
    to: `  let sessionId = null;
  const pominisHolds = await pominisBox?.session({
    cwd,
    cancelled: () => config.answerOnly || entry.cancelled || !entry.active,
    ask: async ({ toolCallId, command, reason }) => {
      const reply = await client.createElicitation({ sessionId, toolCallId, mode: 'form', message: command, requestedSchema: { type: 'object', properties: {
        q0: { type: 'string', title: 'Run once outside the sandbox?', description: reason + '\\n' + command, oneOf: [{ const: 'Run once', title: 'Run once' }, { const: 'Do not run', title: 'Do not run' }] },
      } } }).catch(() => null);
      return reply?.action === 'accept' && reply.content?.q0 === 'Run once';
    },
  });
`,
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: "      { name: 'openfilm-tools', hidden: true, factory: (pi) => {\n",
    to: `      ...(pominisHolds ? [{ name: 'pominis-box', hidden: true, factory: (pi) => {
        pi.on('tool_call', async (event) => {
          try { return await pominisHolds.check(event); } catch { return { block: true, reason: 'Unable to verify permission. The action was not run.' }; }
        });
      } }] : []),
      { name: 'openfilm-tools', hidden: true, factory: (pi) => {\n`,
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: '{ tools: agentTools(process.platform, videoModel) }),',
    to: '{ tools: agentTools(process.platform, videoModel), ...(pominisHolds ? { customTools: [pominisHolds.tool] } : {}) }),',
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: '  entry.newTurn = (freeOnly) => {\n',
    to: '  entry.holds = pominisHolds;\n  entry.newTurn = (freeOnly) => {\n',
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: '    entry.newTurn(meta.freeOnly);\n',
    to: '    entry.holds?.newTurn(meta.sources);\n    entry.newTurn(meta.freeOnly);\n',
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: '  entry.session.agent[behavior](message);\n',
    to: '  entry.holds?.attach(params._meta?.openfilm?.sources);\n  entry.session.agent[behavior](message);\n',
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: 'await connection.closed;\n',
    to: "await Promise.race([connection.closed, new Promise((done) => { process.once('SIGTERM', done); process.once('SIGINT', done); })]);\n",
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: 'session.dispose();\nprocess.exit(0);',
    to: 'session.dispose();\nawait pominisBox?.close();\nprocess.exit(0);',
  },
  // a command in the box knows the Studio by the door of its conversation (../web/box/door.mjs) alone, and the actions of the Studio's own plugins, which may start a browser or a server, run outside of it
  {
    file: `${LIB}studio/client.mjs`,
    from: "  try { run = JSON.parse(readFileSync(join(studioHome(), 'run.json'), 'utf8')); } catch { /* none advertised */ }\n",
    to: "  try { run = JSON.parse(process.env.POMINIS_DOOR || readFileSync(join(studioHome(), 'run.json'), 'utf8')); } catch { /* none advertised */ }\n",
  },
  {
    file: `${LIB}studio/client.mjs`,
    from: '  const given = Number(process.env.OPENFILM_STUDIO_PORT);\n',
    to: '  if (process.env.POMINIS_DOOR) return null;\n  const given = Number(process.env.OPENFILM_STUDIO_PORT);\n',
  },
  {
    file: `${LIB}src/actions.mjs`,
    from: "  if (externalAction(action) && !apart && whereNow() === 'app')",
    to: "  if ((externalAction(action) || (process.env.POMINIS_DOOR && project && action.own && !action.where)) && !apart && whereNow() === 'app')",
  },
  // a film its assistant renders is drawn in the maker's tab, as one exported there (../web/tab/films.mjs `asked`); it has looked at the same pictures, so the file is not taken apart again
  {
    file: 'plugins/film/lib/film-command.mjs',
    from: "    const { memoryBack, render } = await import('./render.mjs');",
    to: "    if (globalThis.pominisRender) return globalThis.pominisRender(args, { ...opts, say, signal });\n    const { memoryBack, render } = await import('./render.mjs');",
  },
  // how an agent outside runs this Studio: by its own file, never by the net's newest OpenFilm
  {
    file: `${LIB}src/outside-command.mjs`,
    from: ": source ? [process.execPath, fileURLToPath(new URL('../bin/openfilm.mjs', import.meta.url))] : ['npx', '-y', 'openfilm@latest'];",
    to: ": [process.execPath, fileURLToPath(new URL('../bin/openfilm.mjs', import.meta.url))];",
  },
  // what hears somebody speak instead of typing has the name our service says; until it has said one it has none
  {
    file: `${LIB}studio/server/providers/openfilm.mjs`,
    from: "{ name: 'Qwen Audio 3.1 ASR Flash', free: false }",
    to: "{ name: '', free: false }",
  },
  { file: `${LIB}bin/openfilm.mjs`, from: "actionUsage('openfilm')", to: `actionUsage(${js(COMMAND)})` },
  // a command that lays pictures out for their own assistant gives them to it with its answer (../web/given.mjs, which lies in the package in the app)
  {
    file: `${SRC}pi-agent.mjs`,
    first: "const { withPictures } = await import('openfilm/pominis/web/given.mjs').catch(() => import('../../../pominis/web/given.mjs'));",
  },
  {
    file: `${SRC}pi-agent.mjs`,
    from: "      { name: 'openfilm-log', hidden: true,",
    to: "      { name: 'pominis-pictures', hidden: true, factory: (pi) => { pi.on('tool_result', withPictures(cwd)); } },\n      { name: 'openfilm-log', hidden: true,",
  },
];
