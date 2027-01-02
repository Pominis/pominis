/**
 * The system's sandbox around one command: OpenFilm 0.6.1's apps/desktop/src/process-sandbox.mjs, which 0.6.2 took out (box.mjs says why it is here). One set of rules and a pair of proxies for each
 * process; what of the network is open is fixed for its life, what of the files is said anew with every command.
 */
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const literal = (path) => ({ path, literal: true });
/** Reading is open by default in the runtime. Here it begins closed, at /, and the system, the tools and what is named are opened again. Every path is taken as it is written, brackets and stars too. */
const systemOf = (mac) =>
  [
    '/bin', '/sbin', '/lib', '/lib64', '/dev', '/usr/bin', '/usr/sbin', '/usr/share', '/usr/lib',
    '/usr/lib64', '/usr/libexec', '/usr/local/bin', '/usr/local/lib', '/usr/local/share',
    '/etc/ssl', '/etc/hosts', '/etc/localtime', '/etc/ld.so.cache', '/etc/passwd', '/etc/group',
    ...(mac ? [
      '/System', '/private/var/select', '/Library/Developer', '/Library/Fonts', '/usr/local/Cellar',
      '/usr/local/opt', '/usr/local/etc/openssl@3', '/opt/homebrew/etc/openssl@3',
      '/opt/homebrew/bin', '/opt/homebrew/lib', '/opt/homebrew/opt', '/opt/homebrew/share', '/opt/homebrew/Cellar',
    ] : ['/etc/fonts', '/var/cache/fontconfig']),
  ].filter(existsSync).map((path) => realpathSync(path)); // prettier-ignore

export function createFence({ sandbox, runtime, ports, platform = process.platform }) {
  const mac = platform === 'darwin';
  const linux = platform === 'linux';
  const seccomp = linux && runtime ? fileURLToPath(new URL(`../vendor/seccomp/${process.arch}/apply-seccomp`, runtime)) : null;
  let denyRead = [];
  let ready;
  let manager;
  let temp;
  const previous = process.env.CLAUDE_CODE_TMPDIR;

  async function missing() {
    if (!mac && !linux) return 'This system has no sandbox for commands.';
    if (!runtime) return 'The package of the sandbox is not here.';
    const { SandboxManager } = await sandbox();
    if (!SandboxManager.isSupportedPlatform()) return 'The system sandbox is unavailable on this platform.';
    if (linux && !existsSync(seccomp)) return 'The Linux sandbox needs its seccomp helper.';
    if (mac && !existsSync('/usr/bin/sandbox-exec')) return 'sandbox-exec is missing.';
    const { errors, warnings } = await SandboxManager.checkDependenciesAsync();
    // a missing filter for Unix sockets is a warning to the runtime; here it is needed
    return [...errors, ...warnings.filter((one) => one.includes('seccomp'))].join('\n') || null;
  }
  async function begin() {
    const why = await missing();
    if (why) return why;
    // Seatbelt also refuses the way through /tmp, /etc and /var where their links are hidden: closed are what they lead to, below /private
    denyRead = mac
      ? readdirSync('/', { withFileTypes: true })
          .filter((file) => !file.isSymbolicLink())
          .map((file) => literal(`/${file.name}`))
      : ['/'];
    const { SandboxManager } = await sandbox();
    temp = realpathSync(mkdtempSync(join(tmpdir(), 'pominis-shell-')));
    process.env.CLAUDE_CODE_TMPDIR = temp; // in place of the runtime's folder for everybody, /tmp/claude
    manager = SandboxManager;
    await manager.initialize({
      network: {
        strictAllowlist: true,
        deniedDomains: [],
        // on Linux a command has a network of its own, and the runtime's proxy is the one way out
        allowedDomains: linux ? ports.map((port) => `127.0.0.1:${port}`) : [],
        ...(linux ? {} : { allowLocalPorts: ports }),
      },
      ...(linux ? { seccomp: { applyPath: seccomp } } : {}),
      filesystem: { denyRead, allowWrite: [], denyWrite: [] },
    });
    return null;
  }

  return {
    async wrap(command, { cwd, read, signal }) {
      // only where something is known to be missing may the person say yes to one command; a fault, a command that failed or one that was stopped is never tried again without the box
      const unavailable = await (ready ??= begin());
      if (unavailable) return { unavailable };
      signal?.throwIfAborted();
      const write = [realpathSync(cwd), temp];
      const helpers = linux ? [seccomp, manager.getLinuxHttpSocketPath(), manager.getLinuxSocksSocketPath()] : [];
      const filesystem = {
        denyRead,
        allowRead: [...new Set([...systemOf(mac), ...helpers, ...write, ...read].filter((path) => path && isAbsolute(path)))].map(literal),
        allowWrite: write.map(literal),
        denyWrite: ['/tmp/claude', '/private/tmp/claude'],
      };
      const setup = `export PATH="$OPENFILM_SHELL_PATH"; unset OPENFILM_SHELL_PATH\n${
        linux ? 'unset NO_PROXY no_proxy; export NODE_USE_ENV_PROXY=1\n' : ''
      }`;
      const wrapped = await manager.wrapWithSandbox(setup + command, '/bin/bash', { filesystem }, signal);
      if (!wrapped || wrapped === command || wrapped === setup + command) throw new Error('Could not isolate this command.');
      return { command: wrapped, temp };
    },
    cleanup() {
      manager?.cleanupAfterCommand();
    },
    async close() {
      try {
        await manager?.reset();
      } finally {
        if (temp) {
          if (previous === undefined) delete process.env.CLAUDE_CODE_TMPDIR;
          else process.env.CLAUDE_CODE_TMPDIR = previous;
          rmSync(temp, { recursive: true, force: true });
        }
      }
    },
  };
}
