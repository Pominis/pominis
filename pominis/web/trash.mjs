/**
 * While it is tried (../dev/sandbox.sh) nothing can be put into macOS's Trash, and OpenFilm would refuse to delete a file, replace a plugin
 * or remove one. There what is deleted goes to the folder POMINIS_TRASH. Projects
 * keep OpenFilm's own bin with its way back. Loaded before anything of theirs.
 */
import childProcess from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { basename, extname, join } from 'node:path';
import { promisify } from 'node:util';

const TO = process.env.POMINIS_TRASH;
const run = childProcess.execFile;
async function put(path) {
  await mkdir(TO, { recursive: true });
  const end = extname(path);
  const name = basename(path, end);
  let to = join(TO, `${name}${end}`);
  for (let n = 2; existsSync(to); n += 1) to = join(TO, `${name} ${n}${end}`);
  await rename(path, to);
  return { stdout: '', stderr: '' };
}
if (TO) {
  childProcess.execFile = Object.assign((...given) => run(...given), {
    [promisify.custom]: (file, args, ...rest) => (file === '/usr/bin/trash' ? put(args[0]) : run[promisify.custom](file, args, ...rest)),
  });
  syncBuiltinESMExports();
}
