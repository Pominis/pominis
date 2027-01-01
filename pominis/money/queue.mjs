/**
 * How an order at our service is asked after, and what is held back there: pictures without credits by the plan go like all others until a great many were
 * made in a month; then each waits for the one before it. By the number of its order: when it begins and what it costs to begin now. The server keeps the
 * line; here is only what it said last, for the page. Each order asks when its time comes, and once in a while before, so after a restart all of it is
 * known again soon.
 */
import { ACCOUNT, accountDoor, serviceAt } from './account.mjs';

export { asked } from './account.mjs';

const standing = new Map();
/** `ctx`: { root, order } of the run, the order of ours it is made under (heard.mjs); `queued`: { begins, credits } as the server says it; null: it is not held back. */
export const stands = (key, { root, order }, queued) => {
  if (queued) standing.set(key, { ...standing.get(key), root, order, ...queued });
  else standing.delete(key);
};
/** When this order of ours begins, as the server said last; null: it does not stand in line there. */
export const beginsAt = (order) => (order && [...standing.values()].find((one) => one.order === order)?.begins) ?? null;
const HOLD = 20; // seconds our server may keep its answer back until the order is made: then one hears of it at once, and it is asked three times a minute instead of twenty
const asking = new Map(); // by the number of an order: when it was asked after first, and last
/** What stands behind the address an order is asked after at, each time it is. */
export function waits(key, now = Date.now()) {
  asking.set(key, { first: asking.get(key)?.first ?? now, last: now });
  return `&wait=${HOLD}`;
}
/**
 * So long until it is asked after again, `wait` at most: a server that has kept its answer back is asked again at once. One that did not (it has too many to
 * wait for, or is an older one) is asked every second at first, and less often for a film, which takes minutes.
 */
export function pause(key, wait, now = Date.now()) {
  const one = asking.get(key);
  return one ? Math.max(0, Math.min(wait, Math.max(1000, (now - one.first) / 20)) - (now - one.last)) : wait;
}
/** Nobody asks after it any more. */
export const over = (key) => {
  standing.delete(key);
  asking.delete(key);
};
const SOONEST = 3000;
const LONGEST = 45_000; // a server that has heard nothing of it for two minutes lets the next one pass
const NEAR = 60_000;
/** One whose turn is near asks every few seconds as ever (`least`), so that no time is lost between two; one that waits long halfway to its time; and each as soon as it has been paid for. Null: it does not stand in line. */
export function turnOf(key, least, signal) {
  const one = standing.get(key);
  if (!one) return null;
  const left = one.begins - Date.now();
  const wait = left > NEAR ? Math.min(LONGEST, left / 2) : Math.min(least, SOONEST);
  return new Promise((done, fail) => {
    const ends = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      one.wake = undefined;
    };
    const go = () => {
      ends();
      done(true);
    };
    const stop = () => {
      ends();
      fail(signal.reason);
    };
    const timer = setTimeout(go, wait);
    one.wake = go;
    signal?.addEventListener('abort', stop, { once: true });
  });
}
/** All of these `making` stand in line, and none begins soon: nobody has to be kept awake for them. */
export const rests = (making) =>
  making > 0 && standing.size >= making && [...standing.values()].every(({ begins }) => begins - Date.now() > 5 * 60_000);
/* Pictures without credits are for whoever is there: when a page of the Studio asked for anything last. Online the online Studio's server says it, whatever stands here. */
let here = Date.now();
export const isHere = () => {
  here = Date.now();
};
/** What goes along with an order. */
export const away = () => ({ 'x-studio-away': String(Math.round((Date.now() - here) / 1000)) });
const of = (root) => [...standing].filter(([, one]) => one.root === root);
/** Of this project: how many wait, when the first of them begins, what it costs to make all of them now. Null: none does. */
export function lineOf(root) {
  const all = of(root).map(([, one]) => one);
  return all.length
    ? { count: all.length, begins: Math.min(...all.map((one) => one.begins)), credits: all.reduce((sum, one) => sum + one.credits, 0) }
    : null;
}
/** All that wait in this project are paid for and begin; says how many. An answer that is not kind (too few credits, too many at once) ends it: the others go on waiting. */
export async function beginNow(root) {
  const door = await accountDoor();
  let begun = 0;
  for (const [key] of door ? of(root) : []) {
    const res = await door.fetch(serviceAt('/v1/media/run/now'), {
      method: 'POST',
      headers: { authorization: 'Bearer {key}', 'content-type': 'application/json' },
      body: JSON.stringify({ key }),
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { begun, why: res.status === 402 ? 'poor' : 'later', by: ACCOUNT };
    standing.get(key)?.wake?.();
    standing.delete(key);
    begun += 1;
  }
  return { begun };
}
