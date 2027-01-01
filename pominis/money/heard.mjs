/**
 * Listens to the services OpenFilm runs (studio/server/providers), without a line of theirs changed: what each run has cost is written down
 * with its project, whoever wanted it, and an order of ours (orders.mjs, story.mjs) hears when its request leaves and what came back.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { listProviders } from '../../packages/openfilm/studio/server/providers/index.mjs';
import { listProjects } from '../../packages/openfilm/studio/server/projects.mjs';
import { outerProject } from '../../packages/openfilm/src/project-folder.mjs';
import { change, newId } from './ledger.mjs';
import { costOf, priceOf } from './prices.mjs';
import { ACCOUNT, realOf } from './account.mjs';
import { withSound } from './openrouter-sound.mjs';
import { inPlace } from './places.mjs';

/** The order something is made under: { order, leaves(), came(result), failed(error), sends, away }; `order`: its number with us; `away`: no request of it has reached the service; `sends`: a small copy that goes to the service in place of a large picture, by its path. */
const under = new AsyncLocalStorage();
async function note(root, provider, verb, args, result) {
  const home = resolve(outerProject(root) ?? root);
  const project = (await listProjects()).find((one) => resolve(one.path) === home);
  const { model, dur } = result?.receipt ?? {};
  const real = realOf(result?.receipt);
  if (!project) return;
  const price = await priceOf(provider, verb, model);
  const each = costOf(price, verb, dur ?? (Number(args.duration) || 0), String(args.text ?? '').length);
  await change(project.id, (orders) => {
    orders.push({
      id: newId(),
      kind: 'other',
      verb,
      state: 'made',
      maker: provider.name,
      ...(model ? { model } : {}),
      ...(price?.currency ? { currency: price.currency } : {}),
      each,
      at: new Date().toISOString(),
      madeAt: new Date().toISOString(),
      ...(typeof real === 'number' ? { real } : {}),
    });
  });
}
/**
 * Nothing has left this computer when the connection was never made: that is certain, and so nothing was paid. A service's own code says only
 * "connection ended", and it runs in a process of its own; but every request leaves through this one, and is known by the words it carries.
 */
const NEVER = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ENETDOWN',
  'EADDRNOTAVAIL',
  'UND_ERR_CONNECT_TIMEOUT',
]);
const never = (error) => NEVER.has(error?.cause?.code ?? error?.code ?? error?.cause?.errors?.[0]?.code);
const waiting = new Set();
let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  const leave = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const { body } = init ?? {};
    const mine =
      waiting.size && !/\/s\/run(\?|$)/.test(String(url?.url ?? url)) && (typeof body === 'string' || Buffer.isBuffer(body))
        ? [...waiting].filter((order) => body.includes(order.words))
        : [];
    if (!mine.length) return leave(url, init); // `s/run` is the way to a service's code in its process here, and no way out
    try {
      const answer = await leave(url, init);
      for (const order of mine) order.left = true;
      if (answer.status === 403) {
        const said = await answer
          .clone()
          .text()
          .catch(() => '');
        for (const order of mine) order.said = said.slice(0, 2000);
      }
      /* what it says about it: their sentence for a 403 is always the key */ return answer;
    } catch (error) {
      for (const order of mine)
        if (never(error)) order.refused = true;
        else order.left = true;
      throw error;
    }
  };
}
const films = new Set();
/** The films that are being made for the canvas of this project, { root, args }, from the press until each stands at its line: they are not offered again meanwhile (shots.mjs `filmWays`). */
export const filmsComing = (root) => [...films].filter((one) => one.root === resolve(root));
const heard = new WeakSet();
/** Every service that is there now; one that is added later is heard from the next look on. */
export function listen() {
  watch();
  for (const provider of listProviders()) {
    if (heard.has(provider)) continue;
    heard.add(provider);
    withSound(provider);
    const { run } = provider;
    provider.run = async function listened(verb, args, ctx) {
      const given = ctx;
      const order = under.getStore();
      const again = ctx?.recoverOnly === true; // only collects what was paid for before
      if (!order) {
        const since = Date.now();
        const made = () => run.call(this, verb, args, ctx);
        /* a line that is spoken takes a second and no place, and the list of voices none */ const waits =
          provider.id === ACCOUNT && !again && verb !== 'tts' && verb !== 'voice';
        const film = verb === 'video' && ctx?.root ? { root: resolve(ctx.root), args } : null;
        const lines = film && import('./shots.mjs'); // there, not above: it needs what needs this file
        const tell = () => void lines.then(({ changed }) => changed(ctx.root)).catch(() => {});
        const over = () => {
          films.delete(film);
          tell();
        };
        if (film) {
          films.add(film);
          tell();
        }
        let result;
        try {
          result = await (waits ? inPlace(made, ctx?.signal) : made());
        } catch (error) {
          if (film) over();
          throw error;
        }
        if (film)
          void lines
            .then(({ came }) => came(ctx.root, result, since))
            .catch((error) => console.error(`its line: ${error.message}`))
            .then(over);
        if (!again && !provider.ready && verb !== 'voice' && ctx?.root)
          await note(ctx.root, provider, verb, args, result).catch((error) => console.error(`ledger: ${error.message}`));
        return result;
      }
      if (!again) await order.leaves();
      order.words = JSON.stringify(String(args.prompt ?? args.text ?? '')).slice(1, -1);
      order.left = order.refused = false;
      order.said = '';
      if (order.words) waiting.add(order);
      ctx = { ...ctx, order: order.order };
      const small = order.sends ?? {};
      const copied = new Set(Object.values(small));
      if (copied.size) {
        args = { ...args, ref: [args.ref].flat().map((path) => small[path] ?? path) };
        ctx = {
          ...ctx,
          read: async (path) => (copied.has(path) ? new Uint8Array(await readFile(join(given.root, path))) : given.read(path)),
          openInput: undefined, // it opens files by their path, and none of Studio's own folder: these are read
        };
      }
      try {
        const result = await run.call(this, verb, args, ctx);
        await order.came(result);
        return result;
      } catch (error) {
        order.away = order.refused && !order.left;
        if (order.said) error.said = order.said;
        order.failed(error);
        throw error;
      } finally {
        waiting.delete(order);
      }
    };
  }
}
/**
 * Makes something under an order. The services are listened to first: a Studio that has just begun goes on with a lot before anything has asked for one of
 * them, and what leaves unheard is not written down as sent. Had it ended again then, the same line would have been ordered, and billed, once more.
 */
export const madeUnder = (order, work) => {
  listen();
  return under.run(order, work);
};
