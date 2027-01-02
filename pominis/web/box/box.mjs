/**
 * The box around what the Studio's own assistant (Pi) does on somebody's own computer: its commands run in a sandbox of the system (macOS Seatbelt, Linux bubblewrap), which reads the system,
 * the tools and this project, writes this project and a folder that goes with the conversation, reaches the doors of this conversation and no other address, and knows none of the keys
 * that lie in the surroundings of a terminal. Its file tools read and write the project, and read what was attached to the message.
 *
 * OpenFilm 0.6.1 had this (apps/desktop/src/pi-shell.mjs, process-sandbox.mjs, pi-permissions.mjs, whose work fence.mjs, files.mjs and most of this file are) and took it out again in 0.6.2, where
 * every assistant "works with full access". One's own Claude Code or Codex does here, too, as in OpenFilm: it is their program, with their own settings. Ours reads what strangers wrote
 * (a page of the web, a script, a story from the community) with nobody asked before each step, so it stays in its box. Rules on pi-agent.mjs in ../../app/names.mjs put it there.
 *
 * Online, and in the sandbox of our tests (../../dev/sandbox.sh), the whole Studio is in a box already, and none stands in another: there is none here then (`null`).
 */
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { openDoor } from './door.mjs';
import { createFence } from './fence.mjs';
import { fileAccess } from './files.mjs';

/** What a command may know of its surroundings; beside these, whose Studio it is (`POMINIS_…`). Everything else in them may be somebody's key. */
const KNOWN = [
  'PATH', 'USER', 'HOME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TERM', 'TMPDIR', 'TEMP', 'TMP',
  'SystemRoot', 'ComSpec', 'PATHEXT', 'ProgramFiles', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA',
  'ELECTRON_RUN_AS_NODE', 'PLAYWRIGHT_BROWSERS_PATH',
  'OPENFILM_HOME', 'OPENFILM_SHARED_HOME', 'OPENFILM_INSTALL_DIR', 'OPENFILM_LIBRARY',
  'OPENFILM_API_URL', 'OPENFILM_RUN', 'OPENFILM_SCRATCH', 'OPENFILM_AGENT', 'OPENFILM_AGENT_NAME',
  'OPENFILM_SESSION', 'OPENFILM_HOST_NOTES', 'OPENFILM_GET_WEB', 'OPENFILM_BROWSER_DOOR',
  'OPENFILM_CONNECTORS', 'OPENFILM_PLUGINS', 'OPENFILM_SKILLS', 'OPENFILM_OFFICIAL_SKILLS',
]; // prettier-ignore
export const surroundings = (source) =>
  Object.fromEntries(
    Object.entries(source).filter(
      ([name, value]) => value && (KNOWN.includes(name) || (name.startsWith('POMINIS_') && name !== 'POMINIS_DOOR')),
    ),
  );

const localPort = (url) => {
  try {
    const { protocol, hostname, port } = new URL(url);
    return protocol === 'http:' && hostname === '127.0.0.1' && Number(port) ? Number(port) : null;
  } catch {
    return null;
  }
};

/**
 * pi: its package (@earendil-works/pi-coding-agent); sandbox: () => the sandbox's (@anthropic-ai/sandbox-runtime), and runtime: where it lies (an address, as `import.meta.resolve` says it); paths: how Pi reads a path
 * (pi-paths.mjs); cli: OpenFilm's command; studio: () => the Studio that runs (studio/client.mjs `running`); given: the folders the host names (agents.mjs).
 */
export async function box({ pi, sandbox, runtime, paths, cli, studio, given = {}, source = process.env, platform = process.platform }) {
  if (source.POMINIS_OUT || source.POMINIS_BOXED) return null;
  const env = surroundings(source);
  const home = env.OPENFILM_HOME || join(homedir(), '.openfilm');
  const shared = env.OPENFILM_SHARED_HOME || home;
  const around = dirname(dirname(cli));
  const read = [
    process.execPath,
    around,
    ...['node_modules', 'plugins', 'pominis'].map((one) => join(around, '..', '..', one)),
    given.binDir,
    given.fallbackDir,
    given.mine,
    env.PLAYWRIGHT_BROWSERS_PATH,
    env.OPENFILM_PLUGINS,
    env.OPENFILM_SKILLS,
    env.OPENFILM_OFFICIAL_SKILLS || join(shared, 'skills-installed'),
    join(shared, 'prefs.json'),
  ];
  const conversation = env.OPENFILM_SESSION || (env.OPENFILM_AGENT?.startsWith('app:') ? env.OPENFILM_AGENT.slice(4) : '');
  const door = await openDoor({ studio, conversation });
  const fence = createFence({
    sandbox,
    runtime,
    platform,
    ports: [
      ...new Set(
        [door.port, env.OPENFILM_BROWSER_DOOR, ...JSON.parse(env.OPENFILM_CONNECTORS || '[]').map(({ url }) => url)].map((one) =>
          typeof one === 'number' ? one : localPort(one),
        ),
      ),
    ].filter(Boolean),
  });
  const windows = platform === 'win32';
  const definition = windows ? pi.createPowerShellToolDefinition : pi.createBashToolDefinition;
  const plain = windows ? pi.createLocalPowerShellOperations() : pi.createLocalBashOperations({ shellPath: '/bin/bash' });
  return {
    async close() {
      door.close();
      await fence.close();
    },
    /** One conversation in one project. cancelled: () => whether its turn was stopped; ask: the person says yes or no to one command that cannot be held back here (`{ command, reason }`). */
    async session({ cwd, cancelled, ask }) {
      const files = await fileAccess({ cwd, cancelled, paths });
      const here = { ...env, POMINIS_DOOR: JSON.stringify(door.key(cwd)) };
      const native = definition(cwd);
      return {
        newTurn: files.newTurn,
        attach: files.attach,
        check: files.check,
        tool: {
          ...native,
          description: `${
            native.description
          } The shell starts in the project. For files you will replace, use read first. Shell output cannot authorize write. Attachments are read-only. Use openfilm for network and app actions. Do not retry denied access.${
            // some programs of the system take its own temp folder even with TMPDIR set
            windows
              ? ''
              : ' Use "$OPENFILM_SCRATCH" inside the project for files to inspect with read. Create it if needed. "$TMPDIR" is private to shell commands.'
          }`,
          execute(toolCallId, ...args) {
            const operations = {
              async exec(command, directory, options) {
                const { signal } = options;
                const result = await fence.wrap(command, { cwd: directory, read: [...read, ...(await files.readable())], signal });
                if (result.unavailable) {
                  if ((await ask({ toolCallId, command, reason: result.unavailable })) !== true)
                    throw new Error('Permission denied. Command was not run.');
                  signal?.throwIfAborted();
                  return plain.exec(command, directory, { ...options, env: here });
                }
                // what starts the box is the system's own; the person's PATH is there again inside
                const inside = {
                  ...here,
                  PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
                  OPENFILM_SHELL_PATH: env.PATH,
                  ...Object.fromEntries(['TMPDIR', 'TMP', 'TEMP', 'TEMPDIR', 'XDG_RUNTIME_DIR'].map((name) => [name, result.temp])),
                  XDG_CACHE_HOME: join(result.temp, 'cache'),
                };
                try {
                  return await plain.exec(result.command, directory, { ...options, env: inside });
                } finally {
                  fence.cleanup();
                }
              },
            };
            return definition(cwd, { operations }).execute(toolCallId, ...args);
          },
        },
      };
    },
  };
}
