/**
 * What an assistant has had before its eyes. A command answers in words, so OpenFilm's own (browser, film) name the file of a picture and the assistant opens it. Most
 * do not. OpenFilm's own assistant therefore gets it with the answer (../../pominis/web/given.mjs); Claude Code, Codex and the others take none from a command and are told
 * to open it. Either way it stands in OpenFilm's log of the turn that a picture came to them, and only that counts as looked at (mode.mjs), never the command.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const LOGS = '.openfilm/logs'; // apps/desktop chat-store.mjs `logsDir`: a line for everything an assistant does, whichever it is
/** Set by the assistant that gets the pictures with the answer, for the commands it runs. */
export const GIVEN = 'POMINIS_PICTURES_GIVEN';
const WITH = 'Before you, with this answer';
/** Said after the name of one that could not be given. */
export const LOST = ' could not be put here.';
/** How a command begins that lays pictures out. */
export const laidOut = (files) =>
  process.env[GIVEN]
    ? `${WITH} (${files.join(', ')})`
    : `Read ${files.join(', ')} now, with the tool that opens a file; one you have not opened does not count as looked at`;
/** The pictures an answer says it comes with. */
export const givenIn = (text) => [
  ...new Set(
    [...text.matchAll(new RegExp(`^${WITH} \\(([^)\\n]+)\\)`, 'gm'))]
      .flatMap(([, list]) => list.split(', '))
      .filter((one) => /^\.openfilm\/faces\/[\w-]+\.jpg$/.test(one)),
  ),
];

const read = new Map(); // a page asks again and again: what a log said, as long as it is as long
/** When each sheet last came to an assistant, by its name: opened by a tool that reads, or given with an answer. */
async function cameIn(file, size) {
  const had = read.get(file);
  if (had?.size === size) return had.came;
  const steps = new Map();
  const came = new Map();
  for (const line of (await readFile(file, 'utf8')).split('\n')) {
    if (!line.includes('"tool_call')) continue;
    let one;
    try {
      one = JSON.parse(line);
    } catch {
      continue; // half a line
    }
    const { update } = one;
    if (!/^tool_call/.test(update?.sessionUpdate)) continue;
    const was = steps.get(update.toolCallId) ?? { names: [] };
    const text = JSON.stringify([update.title, update.locations, update.rawInput]);
    const step = {
      kind: update.kind ?? was.kind,
      names: [...was.names, ...[...text.matchAll(/faces[\\/]+([\w-]+\.jpg)/g)].map(([, name]) => name)],
    };
    steps.set(update.toolCallId, step);
    if (update.status !== 'completed') continue;
    const parts = (update.content ?? []).map((part) => part?.content);
    const said = parts.map((part) => part?.text ?? '').join('\n');
    const given = parts.some((part) => part?.type === 'image') ? givenIn(said).filter((path) => !said.includes(`${path}${LOST}`)) : [];
    for (const name of step.kind === 'read' ? step.names : given.map((path) => path.split('/').at(-1))) came.set(name, one.t);
  }
  if (read.size > 200) read.clear();
  read.set(file, { size, came });
  return came;
}
/** A file's time is behind the clock: by a few milliseconds on Linux, by up to two seconds on some disks. What counts is the time of each line in it. */
const BEHIND = 2000;
/** Of what was laid out (mode.mjs `laid`), the keys of what an assistant has had before it since, whole. */
export async function seenOf(root, laid) {
  const open = Object.entries(laid);
  if (!open.length) return [];
  const since = Math.min(...open.map(([, one]) => one.at));
  const last = new Map();
  for (const name of await readdir(join(root, LOGS)).catch(() => [])) {
    if (!/(?<!\.model)\.jsonl$/.test(name)) continue;
    const file = join(root, LOGS, name);
    const { mtimeMs, size } = await stat(file).catch(() => ({ mtimeMs: 0 })); // gone meanwhile
    if (mtimeMs >= since - BEHIND) for (const [one, at] of await cameIn(file, size)) last.set(one, Math.max(at, last.get(one) ?? 0));
  }
  return open.filter(([, one]) => one.files.every((path) => last.get(path.split('/').at(-1)) >= one.at)).map(([key]) => key);
}
