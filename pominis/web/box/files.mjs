/**
 * What the file tools of the Studio's own assistant may open: OpenFilm 0.6.1's apps/desktop/src/pi-permissions.mjs, which 0.6.2 took out (box.mjs says why it is here). Its commands are
 * held by fence.mjs.
 */
import { lstat, realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

const within = (root, target) => {
  const path = relative(root, target);
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`);
};
/** Of a file that is not there yet the nearest folder that is; a link that leads nowhere is no new file. */
async function destination(path) {
  try {
    return await realpath(path);
  } catch (error) {
    if (error.code !== 'ENOENT' || dirname(path) === path) throw error;
    try {
      await lstat(path);
    } catch (missing) {
      if (missing.code !== 'ENOENT') throw missing;
      return join(await destination(dirname(path)), basename(path));
    }
    throw error;
  }
}
const denied = { block: true, reason: 'Permission denied. Do not retry this action through another tool.' };

/** paths: Pi's own way of reading a path (`resolveReadPathAsync`, `toolPath`: pi-paths.mjs). */
export async function fileAccess({ cwd, cancelled, paths }) {
  const root = await realpath(cwd);
  let sources = [];
  /** What the person attached, as the page names it; what a text or an answer names opens nothing. */
  function attach(files) {
    if (!Array.isArray(files)) return;
    for (const file of files) {
      if (typeof file?.path !== 'string' || !isAbsolute(file.path)) continue;
      sources.push(
        realpath(file.path).then(
          (path) => ({ path, folder: file.kind === 'folder' }),
          () => null,
        ),
      );
    }
  }
  return {
    newTurn(files) {
      sources = [];
      attach(files);
    },
    attach,
    /** For a command: what is attached now. */
    async readable() {
      const files = await Promise.all(sources);
      if (cancelled() || (await realpath(cwd)) !== root) throw new Error('Project access is no longer available.');
      return files.filter(Boolean).map((file) => file.path);
    },
    /** A call of a tool: nothing where it may go on, else why it may not. */
    async check({ toolName, input }) {
      if (cancelled()) return denied;
      if (toolName === 'ask' || toolName === 'inspect_video') return undefined;
      if (toolName === 'bash' || toolName === 'powershell')
        return typeof input?.command === 'string' && input.command.trim() ? undefined : denied;
      if (!['read', 'edit', 'write'].includes(toolName) || typeof input?.path !== 'string') return denied;
      const read = toolName === 'read';
      const target = await destination(read ? await paths.resolveReadPathAsync(input.path, cwd) : paths.toolPath(input.path, cwd));
      const inProject = within(root, target);
      const attached =
        read &&
        !inProject &&
        (await Promise.all(sources)).some((file) => file && (file.folder ? within(file.path, target) : file.path === target));
      if (cancelled()) return denied;
      return inProject || attached
        ? undefined
        : {
            block: true,
            reason: 'File tools can only edit the project and read the project or current attachments. Do not retry through another tool.',
          };
    },
  };
}
