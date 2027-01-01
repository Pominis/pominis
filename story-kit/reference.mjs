/**
 * REFERENCE.md, made from the code by build.mjs: the commands as `kit.mjs --help` says them, what the player's page takes and tells, its keys (tried one by one),
 * what it keeps, the functions of core.mjs with their own remarks, and every finding with its sentence in both languages. What has no words here yet stops the build.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, story, take } from './where.mjs';

const code = (path) => readFileSync(join(root, path), 'utf8');

/** What core.mjs promises to keep, in the order in which one needs it. The rest of what it holds is the Studio's own. */
const FUNCTIONS = {
  'Reading a story': ['upgradeManifest', 'isNewer', 'readPlaces', 'pickText', 'toldIn', 'isPackagePath', 'isAddress', 'isLanguageTag'],
  'Checking a story': ['checkShape', 'walkStory', 'packageGaps', 'unknownSpeakers', 'weigh', 'storyStats', 'sentence'],
  'Who says what, and for how long': ['namesIn', 'linesOf', 'shownLine', 'overPicture', 'readingSeconds', 'pictureAt'],
  'Playing a story': ['createPlayback', 'stepPlayback', 'placeOf', 'leadsTo', 'lastChoice'],
};
/** What has its types in core.d.mts, too. */
export const PROMISED = [...Object.values(FUNCTIONS).flat(), 'LIMITS', 'FINDING_CODES'];
const WHERE = [
  ...['upgrade', 'format', 'shape', 'walk', 'speakers', 'weight', 'routes', 'lines', 'playback'].map(
    (name) => `plugins/story/studio/features/story/core/${name}.ts`,
  ),
  'plugins/story/studio/features/story/player/languages.ts',
  'story-kit/src/say.mjs',
  'story-kit/src/lines.mjs',
];
const KEPT = {
  'pominis.player.seen.v1.': 'the scenes, options and endings seen in the story with this `storyId`; the story map is drawn from them',
  'pominis.player.place.v1.': 'where the viewer stopped, until they reach an ending',
  'pominis.player.series.v1.': 'what the last episode of the series with this `series.id` handed on',
  'pominis.player.endings.v1.': 'endings found with a player from before December 2026; read, never written',
  'pominis.player.captions.v1': 'captions on or off',
  'pominis.player.captionLanguage.v1': 'the caption language',
  'pominis.player.auto.v1': 'whether lines advance by themselves',
  'pominis.player.volume.v1': 'the volume',
};
const MEANS = {
  pick: 'choose that option',
  beside: 'move to the neighbouring option; Enter chooses it',
  togglePause: 'pause or resume',
  hold: 'pause or resume, without advancing a line',
  next: 'next line',
  previous: 'previous line',
  steps: (by) => `${Math.abs(by) * 5} seconds ${by < 0 ? 'back' : 'forward'}`,
  speed: (by) => (by < 0 ? 'slower' : 'faster'),
  replay: 'play again from the beginning',
};

/** An exported function without its body, and what is said above it. */
function signatures() {
  const ts = take('typescript');
  const found = new Map();
  for (const path of WHERE) {
    const file = ts.createSourceFile(path, code(path), ts.ScriptTarget.Latest, true);
    file.forEachChild((node) => {
      const said = ts.getJSDocCommentsAndTags(node).at(-1)?.getText() ?? '';
      const remark = said
        .replace(/^\/\*\*?|\*\/$/g, '')
        .replace(/^\s*\* ?/gm, '')
        .replace(/^@.*$/gm, '')
        .replace(/\s+/g, ' ')
        .trim();
      const add = (name, text) =>
        found.set(name, {
          text: text
            .replace(/^export (?:async )?/, '')
            .replace(/\/\*\* @type \{(.+?)\} \*\/ (\w+|\{[^}]*\}+(?: \})?)/g, '$2: $1')
            .replace(/\s+/g, ' ')
            .replace(/,? \}/g, ' }')
            .replace(/\( /g, '(')
            .replace(/, \)/g, ')'),
          remark,
        });
      if (ts.isFunctionDeclaration(node) && node.name && node.body)
        add(node.name.text, file.text.slice(node.getStart(), node.body.getStart()).trim());
      if (ts.isVariableStatement(node))
        for (const { name, initializer: made } of node.declarationList.declarations)
          if (made && ts.isArrowFunction(made))
            add(
              name.getText(),
              `function ${name.getText()}${file.text.slice(made.getStart(), made.equalsGreaterThanToken.getStart()).trim()}`,
            );
    });
  }
  return found;
}
/** An interface as it stands in the source, without what only our code needs. */
const declared = (path, name) => {
  const text = code(path);
  const from = text.indexOf(`export interface ${name} {`);
  if (from < 0) throw new Error(`reference: ${path} has no ${name}`);
  return text.slice(from, text.indexOf('\n}', from) + 2).replace(/^export /, '');
};
/** What each key does, by asking the player's own keyboard with every key in every situation. */
async function keys() {
  const { outputFiles } = await take('esbuild').build({
    entryPoints: [join(story, 'studio/features/story/player/keyboard.ts')],
    bundle: true,
    format: 'esm',
    write: false,
    logLevel: 'warning',
  });
  const { keyAction } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);
  const situations = {
    'while a film plays': { options: null, ended: false, film: true, canPause: true },
    'while a line or card is shown': { options: null, ended: false, lines: true, canPause: true },
    'while a choice is open': { options: [{ id: 'a', number: 1 }], ended: false, canPause: true },
    'at an ending': { options: null, ended: true, canPause: false },
  };
  const names = {
    1: '1 to 6',
    ' ': 'Space',
    k: 'K',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    j: 'J',
    l: 'L',
    '<': '<',
    '>': '>',
    r: 'R',
  };
  const rows = Object.entries(names).map(([key, name]) => {
    const does = Object.values(situations).map((situation) => {
      const action = keyAction({ key }, situation);
      if (!action) return '';
      const means = MEANS[action.type];
      if (!means) throw new Error(`reference: no words for the key ${name} (${action.type})`);
      return typeof means === 'function' ? means(action.by) : key === ' ' && situation.lines ? 'next line' : means;
    });
    return `| ${name} | ${does.join(' | ')} |`;
  });
  return [
    `| Key | ${Object.keys(situations).join(' | ')} |`,
    `|---|${'---|'.repeat(4)}`,
    ...rows,
    '| F | full screen on or off | the same | the same | the same |',
  ];
}
function kept() {
  const files = ['player/captions.ts', 'player/place.ts', 'player/viewer.ts', 'studio/features/story/player/exploration.ts'];
  const names = files.flatMap((name) => [...code(`plugins/story/${name}`).matchAll(/"(pominis\.player\.[\w.]+)"/g)].map(([, key]) => key));
  for (const key of names) if (!KEPT[key]) throw new Error(`reference: what is ${key}?`);
  return Object.entries(KEPT).map(([key, what]) => `| \`${key}${key.endsWith('.') ? '…' : ''}\` | ${what} |`);
}

/** `out`: where kit.mjs and core.mjs have been built. */
export async function reference(out) {
  const core = await import(`${pathToFileURL(join(out, 'core.mjs'))}?${Date.now()}`);
  const help = execFileSync(process.execPath, [join(out, 'kit.mjs'), '--help'], { encoding: 'utf8' }).trim();
  const page = code('story-kit/src/open.mjs')
    .match(/^ \* {3}[?&].*$/gm)
    .map((line) => /^ \* {3}(\S+)\s+(.*)$/.exec(line))
    .map(([, one, what]) => `| \`${one}\` | ${what} |`);
  const told = JSON.parse(/TOLD[^=]*= new Set\((\[.*?\])\)/.exec(code('plugins/story/player/embed.ts'))[1]);
  const found = signatures();
  const functions = Object.entries(FUNCTIONS).flatMap(([title, names]) => [
    `### ${title}`,
    '',
    ...names.flatMap((name) => {
      const one = found.get(name);
      if (!one || typeof core[name] !== 'function') throw new Error(`reference: core.mjs has no ${name}`);
      if (!one.remark) throw new Error(`reference: nothing is said of ${name}`);
      return ['```ts', one.text, '```', one.remark, ''];
    }),
  ]);
  const cell = (text) => text.replaceAll('|', '\\|').replace(/\s+/g, ' ');
  const level = (name) =>
    name === 'shape_unknown_field' ||
    !(
      core.SHAPE_CODES.includes(name) ||
      ['shape_name_twice', 'dead_end', 'dead_end_fallback', 'never_ends', 'instant_loop', 'no_option'].includes(name)
    )
      ? 'warning'
      : 'error';
  const studio = /^(label_empty|name_doubtful|scene_|clip_aspect|picture_missing|picture_long|sound_missing|voice_|route_)/; // what only the Studio asks for
  const codes = ['shape_name_twice', ...core.FINDING_CODES]
    .filter((name) => name.startsWith('shape_') || !studio.test(name))
    .map((name) => {
      const [en, zh] = ['en', 'zh'].map((language) => core.sentence({ code: name }, language));
      if (en === name || zh === name) throw new Error(`reference: ${name} has no sentence`);
      return `| \`${name}\` | ${level(name)} | ${cell(en)} | ${cell(zh)} |`;
    });
  const limits = Object.entries(core.LIMITS).map(([name, value]) => `| \`${name}\` | ${value.toLocaleString('en')} |`);
  return `# Reference

Generated from the code by \`build.mjs\`; a test keeps it up to date. The story file is described in [FORMAT.md](FORMAT.md). To get started, see the [README](README.md).

## Commands

\`\`\`
${help}
\`\`\`

\`check --json\` prints \`{ findings: [{ code, level, place, text, params?, fix?, line? }], stats, speaks, choices, sameLast }\`; \`place\` is a JSON Pointer, \`fix\` a JSON Patch that removes the finding, \`choices\` says what difference each choice makes ([section 7](FORMAT.md#7-checking)).

## The player's page

| In the address | |
|---|---|
${page.join('\n')}

**Messages to the page around it**, by \`postMessage\`: ${told
    .map((name) => `\`${name}\``)
    .join(', ')}, with the fields of [section 6](FORMAT.md#6-a-story-on-somebodys-page). It accepts no messages.

**Keys**, while the player or nothing has the focus:

${(await keys()).join('\n')}

**What it stores**, in the viewer's browser only (\`localStorage\` of the site it is on):

| | |
|---|---|
${kept().join('\n')}

### For a page of the player's own address

A page on the same origin as the player can show the title and the ending itself and use its own buttons. Before the player's script runs, it sets \`window.pominisEpisode\` to an episode with \`host: true\`, or to a promise of one. \`window.pominisPlayer\` is then available.

\`\`\`ts
${declared('plugins/story/player/viewer.ts', 'PackedEpisode')}

${declared('plugins/story/player/host.ts', 'HostPlayer')}

${declared('plugins/story/player/host.ts', 'HostNow')}
\`\`\`

## \`core.mjs\`

For Node and browsers, without a user interface or a clock of its own. These names are stable within version 1 of the format and have types ([\`core.d.mts\`](core.d.mts)); everything else in the file is internal to the Studio and may change. [\`test/clock.mjs\`](test/clock.mjs) uses it to play a story from the first scene to the ending in a hundred lines.

${functions.join('\n')}
## Limits

\`LIMITS\` of \`core.mjs\`; lengths in characters, times in seconds.

| | |
|---|---|
${limits.join('\n')}

## Checker messages

The parts in braces are filled in from the \`params\` of the finding.

| Code | | English | 中文 |
|---|---|---|---|
${codes.join('\n')}
`;
}
