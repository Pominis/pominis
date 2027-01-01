/**
 * What somebody ordered on the canvas and the Studio ended before it was there: it is made and paid for at the service, and lies there. OpenFilm keeps the order
 * with the project and brings it when somebody presses again in the same browser, or presses the line it shows in Cut (studio/server/get.mjs, `recoverRuns`).
 * Here it comes by itself, into the project's files and onto its card: as the Studio starts, and as its canvas is opened (../page/left.ts), for a page that is
 * loaded anew while a film is made stops waiting for it as well. Whoever opened the project at another computer would pay twice.
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const LEFT = /\.request\.json$/;
/** The orders of a project that were begun before `since` and have not come: { verb, args, model, created }. */
export async function left(root, since) {
  const dir = join(root, '.openfilm/media-runs');
  const names = (await readdir(dir).catch(() => [])).filter((one) => LEFT.test(one));
  const rows = await Promise.all(names.map((one) => readFile(join(dir, one), 'utf8').then(JSON.parse, () => null)));
  return rows.flatMap((one) => (one?.about?.args && one.created < since ? [{ ...one.about, created: one.created }] : []));
}
/** Where a thing lies that was to be called `out`; null: it has not come. */
async function lies(root, out) {
  for (const folder of await readdir(join(root, 'assets'), { withFileTypes: true }).catch(() => [])) {
    if (!folder.isDirectory()) continue;
    const name = (await readdir(join(root, 'assets', folder.name))).find((one) => one.startsWith(`${out}.`));
    if (name) return `assets/${folder.name}/${name}`;
  }
  return null;
}
/** The card that had asked for it: the same kind, words and model; one with nothing on it yet before one that is made another time. `but`: those another order has. */
const cardOf = (nodes, about, but = new Set()) => {
  const fits = nodes.filter(
    (one) => one.make === about.verb && !but.has(one.id) && one.prompt === about.args.prompt && (!one.model || one.model === about.model),
  );
  return fits.find((one) => !one.path) ?? fits[0];
};
/** The board with each thing on its card. Null: no card waits for one. */
export function laid(nodes, came) {
  const next = structuredClone(nodes);
  let some = false;
  for (const { about, path } of came) {
    const card = cardOf(next, about);
    if (!card || card.versions?.includes(path)) continue;
    Object.assign(card, { path, versions: [...(card.versions ?? []), path] });
    some = true;
  }
  return some ? next : null;
}
const board = (id) => `/api/plugins/canvas/projects/${encodeURIComponent(id)}/boards/main`;
async function one({ id, path: root }, api, log) {
  const orders = await left(root, Infinity);
  if (!orders.length) return 0;
  try {
    const { failed = [] } = await api('/api/get/recover', 'POST', { folder: root });
    for (const { out, why } of failed) log(`not collected: ${out}: ${why}`);
    const came = (await Promise.all(orders.map(async (about) => ({ about, path: await lies(root, about.args.out) })))).filter(
      ({ path }) => path,
    );
    const now = came.length ? await api(board(id)) : null;
    const nodes = now && laid(now.nodes ?? [], came);
    if (nodes) await api(board(id), 'PUT', { nodes, edges: now.edges ?? [], base: now.rev });
    return came.length;
  } catch (error) {
    log(`collecting: ${error.message}`);
    return 0;
  }
}
const going = new Map();
/** What a project { id, path } still waits for is brought, once at a time however many ask; `api(path, method, body)`: the Studio's own. Gives how many came. */
export function bring(project, api, log = () => {}) {
  if (!going.has(project.path))
    going.set(
      project.path,
      one(project, api, log).finally(() => going.delete(project.path)),
    );
  return going.get(project.path);
}
/** The same for all projects in which something was ordered before `since`. */
export async function collect({ projects, api, since, log = () => {} }) {
  let sum = 0;
  for (const project of projects) if ((await left(project.path, since)).length) sum += await bring(project, api, log);
  return sum;
}
/** The cards of a project whose order has not come: [{ node, created }]. */
export async function waiting({ id, path: root }, api) {
  const orders = await left(root, Infinity);
  if (!orders.length) return [];
  const { nodes = [] } = await api(board(id));
  const taken = new Set();
  return orders.flatMap((about) => {
    const card = cardOf(nodes, about, taken);
    if (!card) return [];
    taken.add(card.id);
    return [{ node: card.id, created: about.created }];
  });
}
