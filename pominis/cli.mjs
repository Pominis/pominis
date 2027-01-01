#!/usr/bin/env node
/**
 * `pominis`: everything one does here from a terminal, by one name. `npm link` in this folder puts it into one's terminal; `node pominis/cli.mjs` is the same without that.
 * It holds nothing of its own: each word runs the script that has always done it. What it does not know is a command of the Studio (`pominis skill add`, `pominis story show`),
 * the one an assistant types, too.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from './brand.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (name) => join(root, name);
const KIT = ['new', 'check', 'meet', 'play', 'pack', 'ending', 'import'];
const SCRIPTS = {
  setup: [at('pominis/dev/first.sh'), 'ready'],
  demo: [at('pominis/dev.sh'), 'demo'],
  start: [at('pominis/start.sh')],
  build: [at('pominis/build.sh')],
  test: [at('pominis/dev/test.sh')],
};
const HELP = `${BRAND.name} ${BRAND.version}

The Studio
  pominis setup            check the requirements and install the packages, once
  pominis demo             start the Studio with mock services: no key, no account, no cost
  pominis start            start the Studio for real use, with your assistants and services

Stories, without the Studio (story-kit/)
  pominis new <folder>     create a small story that plays, to start from
  pominis check <story>    check that every path reaches an ending
  pominis play <story>     play it in your browser; the page reloads when you save
  pominis pack <story>     make one file to send, or a folder for the web
  pominis import <folder>  turn finished clips and a table of what leads where into a story

Working on the Studio
  pominis build story      rebuild after a change in plugins/story or story-kit; without arguments, build everything
  pominis test rules kit   run the quick tests; without arguments, run all of them

Any other command goes to the Studio itself: pominis help, pominis skill add <address>`;

const [word, ...rest] = process.argv.slice(2);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {}); // the script ends by it, and this after it
/** `then`: what comes after it when it went well. */
function run(program, words, more = {}, then = null) {
  const child = spawn(program, words, { stdio: 'inherit', ...more });
  child.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });
  child.on('exit', (code, signal) => (then && code === 0 ? then() : process.exit(code ?? (signal ? 130 : 1))));
}
const there = () => existsSync(at('node_modules/.pnpm'));
if (!word || word === '--help' || word === '-h') console.log(HELP);
else if (word === '--version' || word === '-v') console.log(BRAND.version);
else if (KIT.includes(word))
  run(process.execPath, [at('story-kit/kit.mjs'), word, ...rest], { env: { ...process.env, POMINIS_CALLED: 'pominis' } });
else if (Object.hasOwn(SCRIPTS, word)) {
  if (process.platform === 'win32')
    console.log(
      'The Studio starts from its source on a Mac or Linux; on Windows under WSL. What needs no Studio runs here, too: pominis --help',
    );
  else {
    const go = (name, more = []) =>
      run(
        SCRIPTS[name][0],
        [...SCRIPTS[name].slice(1), ...more],
        { cwd: root, env: { ...process.env, ...(name === word ? {} : { POMINIS_GOES_ON: '1' }) } },
        name === word ? null : () => go(word, rest),
      );
    if (word !== 'setup' && !there()) go('setup'); // the first time
    else go(word, rest);
  }
} else {
  /* the same folders, addresses and port as `pominis start` has (start.sh, web/quiet.mjs), so that what is added here is there, and nothing goes to OpenFilm's servers */
  const own = join(homedir(), 'PominisStudio');
  const port = process.env.POMINIS_PORT || '4899';
  for (const [name, place] of Object.entries({
    OPENFILM_HOME: join(own, 'studio'),
    OPENFILM_SHARED_HOME: join(own, 'studio/shared'),
    OPENFILM_LIBRARY: join(own, 'Projects'),
    OPENFILM_EXPORTS: join(own, 'Exports'),
    OPENFILM_SKILLS: join(own, 'Skills'),
    OPENFILM_STUDIO_PORT: port,
  }))
    process.env[name] ??= place;
  await import('./web/quiet.mjs');
  /** Theirs would start an editor of its own beside ours. */
  const runs = () => {
    try {
      return Boolean(process.kill(JSON.parse(readFileSync(join(process.env.OPENFILM_HOME, 'run.json'), 'utf8')).pid, 0));
    } catch {
      return false;
    }
  };
  if (word === 'open' && !runs()) {
    console.error('The Studio is not running. Start it first: pominis start');
    process.exit(1);
  }
  const inside = ['.dev/ours/packages/openfilm/bin/openfilm.mjs', 'packages/openfilm/bin/openfilm.mjs'].map(at).find(existsSync);
  if (there()) run(process.execPath, [inside, ...(rest.length || word !== 'help' ? [word, ...rest] : ['--help'])]);
  else {
    console.error(`There is no ${word} yet. First: pominis setup\n\n${HELP}`);
    process.exit(2);
  }
}
