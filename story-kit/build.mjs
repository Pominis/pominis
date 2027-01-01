/**
 * The kit out of the Studio's own sources; nothing here is a second copy of them (test/source.test.mjs).
 *   core.mjs      checker and engine (plugins/story/src/core.ts), for Node and browsers, no DOM
 *   player/       plugins/story/player/dist, the very player the Studio gives away, what it says in each language (plugins/story/player/words),
 *                 and a page that opens any story with it (src/open.mjs)
 *   REFERENCE.md  the kit's interface, out of all of these (reference.mjs)
 *   server.mjs    opening and checking a story somebody has sent, for a server (src/server.mjs); not part of the skill
 *   core.d.mts    the types of what core.mjs promises (types.mjs); those of server.mjs lie in src/
 *   try.html      a story written, checked and played in one page that works from the disk (src/try.mjs); not part of the skill
 *   kit.mjs       new, check, meet, play, pack, ending, import: src/cli.mjs with the Studio's packer (plugins/story/pack) and its judge of an outline (plugins/story/outline.mjs)
 *   ../skills/pominis-story/   all three once more, with the words that teach an assistant to write such a story (skill/build.mjs): what `npx skills add` installs
 * Needs the packages of this repository, and `pominis/build.sh story` before it (where.mjs). Its result needs Node alone.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROMISED, reference } from './reference.mjs';
import { inPage } from './src/complete.mjs';
import { types } from './types.mjs';
import { NAME, skill } from './skill/build.mjs';
import { also, player as buildPlayer, root, story, take } from './where.mjs';

const here = dirname(fileURLToPath(import.meta.url));

/** try.html: its script, the stories one can begin with, and a page as `pack` has just made it, into which it puts the story that is being written. */
async function onePage(out, common) {
  const made = await take('esbuild').build({
    ...common,
    entryPoints: [join(here, 'src/try.mjs')],
    format: 'iife',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    write: false,
  });
  const door = readFileSync(join(here, 'examples/the-door/story.json'), 'utf8').trimEnd();
  const folder = mkdtempSync(join(tmpdir(), 'try-'));
  try {
    writeFileSync(join(folder, 'story.json'), door.replace('"formatVersion": 1', '"formatVersion": 1, "storyId": "thedoor000"'));
    execFileSync(process.execPath, [join(out, 'kit.mjs'), 'pack', join(folder, 'story.json'), join(folder, 'page.html')], {
      stdio: 'pipe',
    });
    const given = JSON.stringify({ page: readFileSync(join(folder, 'page.html'), 'utf8'), stories: { 'The door': door } });
    const text = readFileSync(join(here, 'src/try.html'), 'utf8')
      .replace('/* given */', () => given.replaceAll('<', '\\u003c'))
      .replace('/* script */', () => inPage(made.outputFiles[0].text));
    writeFileSync(join(out, 'try.html'), text);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return made;
}

/** Writes core.mjs, kit.mjs, server.mjs, try.html and player/ into `out`; gives the files each of them was made of. */
export async function build(out = here) {
  const esbuild = take('esbuild');
  const own = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
  await buildPlayer?.();
  /** Of the Studio's sentences only those about what a check finds. */
  const findings = {
    name: 'findings',
    setup(b) {
      b.onLoad({ filter: /i18n\/messages\/[\w-]+\/story\.ts$/ }, async ({ path }) => {
        const { code } = await esbuild.transform(readFileSync(path, 'utf8').replace(/^(?:import .*| {2}\.\.\..*)$/gm, ''), {
          loader: 'ts',
        });
        const { story } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
        const mine = Object.entries(story).filter(([key]) => key.startsWith('story.finding.'));
        return { contents: `export const story = ${JSON.stringify(Object.fromEntries(mine), null, 1)}`, loader: 'js' };
      });
    },
  };
  const common = {
    bundle: true,
    format: 'esm',
    target: 'es2022',
    logLevel: 'warning',
    metafile: true,
    absWorkingDir: root,
    plugins: [findings],
    define: {
      KIT_SCHEMA: JSON.stringify(JSON.parse(readFileSync(join(here, 'story.schema.json'), 'utf8')).$id), // src/starter.mjs
    },
  };
  const core = await esbuild.build({
    ...common,
    entryPoints: [join(here, 'src/core.ts')],
    platform: 'node',
    outfile: join(out, 'core.mjs'),
    charset: 'utf8', // people copy this one file: it can be read, and no check takes its Chinese sentences for something hidden
    plugins: [
      findings,
      {
        name: 'source',
        setup(b) {
          b.onResolve({ filter: /(^|\/)core\.mjs$/ }, () => ({ path: join(story, 'src/core.ts') })); // its sentences are the kit's (src/say.mjs)
        },
      },
    ],
  });
  const besideCore = (from, to) =>
    esbuild.build({
      ...common,
      entryPoints: [join(here, 'src', from)],
      platform: 'node',
      outfile: join(out, to),
      plugins: [
        findings,
        {
          name: 'alone',
          setup(b) {
            b.onResolve({ filter: /(^|\/)core\.mjs$/ }, () => ({ path: './core.mjs', external: true }));
            b.onResolve({ filter: /^openfilm\/kernel\/server\/zip$/ }, () => ({ path: join(here, 'src/zip.mjs') })); // the one thing the packer takes from OpenFilm
          },
        },
      ],
    });
  const kit = await besideCore('cli.mjs', 'kit.mjs');
  const { name, version } = own;
  writeFileSync(
    join(out, 'kit.mjs'),
    readFileSync(join(out, 'kit.mjs'), 'utf8').replace('KIT_VERSION', `${name} ${version}, format version 1`),
  );
  const server = await besideCore('server.mjs', 'server.mjs');
  const dist = join(story, 'player/dist');
  const player = join(out, 'player');
  rmSync(player, { recursive: true, force: true });
  mkdirSync(join(player, 'offline'), { recursive: true });
  cpSync(join(dist, 'assets'), join(player, 'assets'), { recursive: true });
  cpSync(join(story, 'player/words'), join(player, 'words'), { recursive: true });
  cpSync(join(dist, 'LICENSES.txt'), join(player, 'LICENSES.txt'));
  cpSync(join(dist, 'index.html'), join(player, 'offline/index.html'));
  writeFileSync(join(player, 'index.html'), readFileSync(join(here, 'src/index.html')));
  const [script] = readdirSync(join(dist, 'assets'));
  const page = await esbuild.build({
    ...common,
    entryPoints: [join(here, 'src/open.mjs')],
    outfile: join(player, 'open.js'),
    define: { PLAYER: JSON.stringify(`./assets/${script}`) },
  });
  writeFileSync(join(out, 'core.d.mts'), types(join(here, 'src/core.ts'), PROMISED));
  cpSync(join(here, 'src/server.d.mts'), join(out, 'server.d.mts'));
  const tried = await onePage(out, common);
  writeFileSync(join(out, 'REFERENCE.md'), await reference(out));
  return { core, kit, server, page, tried };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build();
  for (const place of also) cpSync(join(here, 'core.mjs'), join(root, place));
  skill(join(root, 'skills', NAME));
  console.log(`core.mjs, kit.mjs, server.mjs, try.html, player/, and skills/${NAME}`);
}
