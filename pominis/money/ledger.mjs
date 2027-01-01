/**
 * What was asked for, agreed to and paid, on this computer: one small file for each project under Studio's own folder, never in the
 * project, because the assistant may write there. Changes are made one at a time and written whole.
 *
 *   <home>/pominis/orders/<project>.json     { version: 1, orders: [order] }
 *   <home>/pominis/orders/<project>.sent/    an empty file for every attempt that was sent, made before the request leaves
 *
 * Many pictures under one yes (story.mjs) are orders with a `batch`, beside one entry of kind `batch` that holds what was agreed to.
 *
 * An order: { id, kind: image | video, by: person | assistant, scene, number, of, how, all, at, state, attempt, quote?, agreed?, file?,
 * real?, why?, taken? }. States: asked (nobody has agreed) → agreed → sent → made | failed (nothing was paid) | unsure (nobody can tell
 * whether it was made and paid) ; dropped: nobody wants it any more.
 */
import { mkdir, open, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const KEPT = 2000;
const home = () => join(process.env.OPENFILM_HOME || join(homedir(), '.pominis-studio'), 'pominis', 'orders');
const name = (project) => {
  if (!/^[\w.-]{1,120}$/.test(project)) throw new Error('not a project');
  return project;
};
const fileOf = (project) => join(home(), `${name(project)}.json`);
const cache = new Map();
const turns = new Map();

export async function read(project) {
  if (cache.has(project)) return cache.get(project);
  let orders = [];
  try {
    const raw = JSON.parse(await readFile(fileOf(project), 'utf8'));
    if (raw?.version === 1 && Array.isArray(raw.orders)) orders = raw.orders;
    else throw new Error('unreadable');
  } catch (error) {
    /* a damaged file counts as nothing agreed to: everything asks again; the file is kept beside */
    if (error.code !== 'ENOENT') await rename(fileOf(project), `${fileOf(project)}.damaged-${Date.now()}`).catch(() => {});
  }
  if (!cache.has(project)) cache.set(project, orders);
  return cache.get(project);
}
/** One change at a time: `work` gets the orders and may change them; they are on the disk before this resolves. */
export function change(project, work) {
  const turn = (turns.get(project) ?? Promise.resolve()).then(async () => {
    const orders = structuredClone(await read(project));
    const result = await work(orders);
    await mkdir(home(), { recursive: true, mode: 0o700 });
    const file = fileOf(project);
    const part = `${file}.${randomBytes(4).toString('hex')}.part`;
    const handle = await open(part, 'wx', 0o600);
    const kept = orders.length > KEPT ? orders.slice(-KEPT) : orders;
    try {
      await handle.writeFile(`${JSON.stringify({ version: 1, orders: kept }, null, 1)}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(part, file);
    cache.set(project, kept);
    return result;
  });
  turns.set(
    project,
    turn.catch(() => {}),
  );
  return turn;
}
/** The projects in which something was wanted and is not at its end: a lot that runs, a piece that is to be sent or was. */
export async function unfinished() {
  const names = (await readdir(home()).catch(() => [])).filter((one) => one.endsWith('.json')).map((one) => one.slice(0, -5));
  const open = [];
  for (const project of names) {
    const orders = await read(project).catch(() => []);
    if (orders.some(({ kind, state }) => (kind === 'batch' ? state === 'running' : ['agreed', 'sent'].includes(state)))) open.push(project);
  }
  return open;
}
const sentFile = (project, order, attempt) => join(home(), `${name(project)}.sent`, `${name(order)}-${attempt}`);
/** Marks an attempt as sent, once: false when somebody (this Studio before a crash, another one) has marked it already. */
export async function markSent(project, order, attempt) {
  await mkdir(join(home(), `${name(project)}.sent`), { recursive: true, mode: 0o700 });
  try {
    await writeFile(sentFile(project, order, attempt), new Date().toISOString(), { flag: 'wx', flush: true });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}
export const wasSent = (project, order, attempt) => existsSync(sentFile(project, order, attempt));
/** When it was sent, as its mark says: the ledger itself may have been a moment behind when the program ended, and so may what stands in the mark. */
export const sentWhen = (project, order, attempt) => {
  const file = sentFile(project, order, attempt);
  try {
    return readFileSync(file, 'utf8').trim() || statSync(file).mtime.toISOString();
  } catch {
    return null;
  }
};
export const newId = () => randomBytes(6).toString('hex');
