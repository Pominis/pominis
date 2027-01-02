/** The list of works for the maker's tab: what waits, and what does not when nobody is there who could do it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import { openDesk } from '../tab/desk.mjs';

const PORT = 45391;
const SECRET = 'a-word';
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
let desk;
let open = false;
const heard = [];
const tab = { id: 'tab-1', send: (what, value) => heard.push([what, value]) };
/** A page asks for a work; `can`: what its browser does. */
const asks = (can, more = {}) => desk.asked(tab, JSON.stringify({ take: 1, can, seen: true, small: true, ...more }));
/** Lays a work down, and gives what is said about it, line by line, and when it ended. */
const lay = async (work) => {
  const began = Date.now();
  const res = await fetch(`http://127.0.0.1:${PORT}/in/${SECRET}/work`, { method: 'POST', body: JSON.stringify(work) });
  const lines = (async () => {
    let all = '';
    for await (const part of res.body) all += Buffer.from(part).toString();
    const said = all.trim().split('\n').map((line) => JSON.parse(line)); // prettier-ignore
    return { said, last: said.at(-1), ms: Date.now() - began };
  })();
  return lines;
};
before(() => {
  desk = openDesk({ port: PORT, secret: SECRET, log: () => {}, wake: () => {}, anybody: () => open });
});
after(() => desk.close());

test(
  'a sound that nobody can make waits no longer than a page takes to be loaded again, and the next ones not at all',
  { timeout: 30000 },
  async () => {
    const first = await lay({ kind: 'sound', small: true, needs: ['aac'], spec: {} });
    assert.equal(first.last.code, 'nobody');
    assert.ok(first.ms > 3000 && first.ms < 9000, `${first.ms}`);
    const second = await lay({ kind: 'sound', small: true, needs: ['aac'], spec: {} });
    assert.equal(second.last.code, 'nobody');
    assert.ok(second.ms < 500, `${second.ms}`);
  },
);
test('a page that is open and cannot do it keeps nobody waiting; one that can is given it', { timeout: 30000 }, async () => {
  open = true;
  asks({ avc: true });
  assert.equal(desk.present(['aac']), false);
  assert.equal(desk.present([]), true);
  assert.equal((await lay({ kind: 'sound', small: true, needs: ['aac'], spec: {} })).last.code, 'nobody');
  asks({ aac: true });
  assert.equal(desk.present(['aac']), true);
  heard.length = 0;
  const done = lay({ kind: 'sound', small: true, needs: ['aac'], spec: {} });
  await pause(200);
  asks({ aac: true });
  assert.equal(heard.at(-1)[1].work.kind, 'sound');
  desk.gone(tab.id);
  assert.equal(desk.present(['aac']), false, 'the page is closed');
  assert.equal((await done).last.code, 'nobody', 'what it had goes back, and is not kept waiting either');
});
test(
  'of two tabs the one in front is given the film; one in the background gets it when there is no other',
  { timeout: 30000 },
  async () => {
    open = true;
    const film = { avc: true, paint: true };
    const said = [];
    const front = { id: 'tab-front', send: (what, value) => said.push(value.work) };
    desk.asked(front, JSON.stringify({ away: false }));
    desk.asked(tab, JSON.stringify({ away: true }));
    const waits = lay({ kind: 'film', paint: true, needs: ['avc'], spec: {} });
    await pause(200);
    asks(film, { seen: false });
    assert.equal(heard.at(-1)[1].work, null);
    desk.gone(front.id);
    asks(film, { seen: false });
    assert.equal(heard.at(-1)[1].work.kind, 'film');
    await fetch(`http://127.0.0.1:${PORT}/-/work/${heard.at(-1)[1].work.id}/done`, {
      method: 'POST',
      body: JSON.stringify({ nothing: true }),
    });
    await waits;
  },
);
test('while a film is drawn small copies of clips wait, and sounds and single pictures do not', { timeout: 30000 }, async () => {
  open = true;
  const able = { aac: true, avc: true };
  asks(able);
  const copy = lay({ kind: 'clip', small: true, needs: ['avc'], spec: {} });
  const sound = lay({ kind: 'sound', small: true, needs: ['aac'], spec: {} });
  await pause(200);
  asks(able, { busy: true });
  const { id, kind } = heard.at(-1)[1].work;
  assert.equal(kind, 'sound');
  asks(able, { busy: true });
  assert.equal(heard.at(-1)[1].work, null);
  asks(able);
  assert.equal(heard.at(-1)[1].work.kind, 'clip', 'the film is done');
  for (const one of [id, heard.at(-1)[1].work.id])
    await fetch(`http://127.0.0.1:${PORT}/-/work/${one}/done`, { method: 'POST', body: JSON.stringify({ nothing: true }) });
  await Promise.all([copy, sound]);
});
test(
  'a tab in the background keeps what it has begun, however silent it is, until it is closed; one in front takes over what cannot go on there',
  { timeout: 90000 },
  async () => {
    open = true;
    const film = { avc: true, paint: true };
    const said = [];
    const other = { id: 'tab-2', send: (what, value) => said.push(value.work) };
    const waits = lay({ kind: 'film', paint: true, needs: ['avc'], spec: {} });
    await pause(200);
    asks(film);
    const { id } = heard.at(-1)[1].work;
    const word = (what, body = {}) =>
      fetch(`http://127.0.0.1:${PORT}/-/work/${id}/${what}`, { method: 'POST', body: JSON.stringify(body) });
    desk.asked(tab, JSON.stringify({ away: true }));
    await pause(31_000);
    assert.equal((await word('part', { part: 0.4 })).status, 200, 'it is still its own after half a minute of silence');
    const second = () => desk.asked(other, JSON.stringify({ take: 1, can: film, seen: true, small: true }));
    second();
    assert.equal(said.at(-1), null, 'it goes on there: nobody takes it away');
    await word('part', { said: { hidden: true } });
    await pause(8500);
    second();
    assert.equal(said.at(-1)?.kind, 'film', 'it stood still there, and somebody sits here');
    assert.equal((await word('part', { part: 0.5 })).status, 410);
    desk.gone(other.id);
    desk.asked(other, JSON.stringify({ take: 2, can: film, seen: true, small: true }));
    assert.equal(said.at(-1)?.kind, 'film', 'closed: it is given out anew');
    await fetch(`http://127.0.0.1:${PORT}/-/work/${said.at(-1).id}/done`, { method: 'POST', body: JSON.stringify({ nothing: true }) });
    assert.ok('done' in (await waits).last);
  },
);
test(
  'an assistant that wants to look goes on without, when whoever sat there has left; a film waits for them',
  { timeout: 40000 },
  async () => {
    const secret = 'another-word';
    let here = true;
    const own = openDesk({ port: PORT + 1, secret, anybody: () => here, patience: { closed: 1000, behind: 9000 } });
    const at = `http://127.0.0.1:${PORT + 1}/in/${secret}/work`;
    const end = async (work, stop) => {
      const res = await fetch(at, { method: 'POST', body: JSON.stringify(work), signal: stop });
      let all = '';
      for await (const part of res.body) all += Buffer.from(part).toString();
      return JSON.parse(all.trim().split('\n').at(-1));
    };
    const look = { kind: 'look', paint: true, beside: true, spec: {} };
    const given = [];
    const front = { id: 'front', send: (what, value) => given.push(value.work) };
    const says = (more) => own.asked(front, JSON.stringify({ take: 1, can: { look: true }, seen: true, small: true, ...more }));
    try {
      const first = end(look);
      await pause(100);
      says({});
      assert.equal(given.at(-1).kind, 'look', 'somebody sits there: it is shown');
      here = false;
      own.gone(front.id);
      const began = Date.now();
      const left = await first;
      assert.equal(left.code, 'nobody');
      assert.match(left.failed, /^Nobody sits before the Studio.*Go on without/);
      assert.ok(Date.now() - began < 9000, 'the page is closed');
      const stop = new AbortController();
      let over = false;
      const film = end({ kind: 'film', paint: true, spec: {} }, stop.signal).then(
        () => (over = true),
        () => {},
      );
      /* open again, and behind another window: it is waited for, but longer */
      here = true;
      says({});
      says({ seen: false });
      const second = Date.now();
      assert.equal((await end(look)).code, 'nobody');
      assert.ok(Date.now() - second > 7000, `${Date.now() - second}`);
      assert.equal(over, false, 'a film is waited for');
      stop.abort();
      await film;
    } finally {
      own.close();
    }
  },
);
test('a film waits as long as it takes, and its line is not cut for being silent', { timeout: 60000 }, async () => {
  const waiting = lay({ kind: 'film', paint: true, needs: ['avc'], spec: {} });
  const early = await Promise.race([waiting, pause(25_000)]);
  assert.equal(early, undefined);
  desk.close();
  const { said, last } = await waiting;
  assert.equal(last.code, 'closing');
  assert.ok(
    said.some((line) => Object.keys(line).length === 0),
    'something was said meanwhile',
  );
});

test('a command of the assistant, which has an environment of its own, looks at pages in the tab too, and lays its works on the same list', () => {
  const hands = new URL('../tab/hands.mjs', import.meta.url).href;
  const run = (code, env) =>
    spawnSync(process.execPath, ['--input-type=module', '-e', code], { env, encoding: 'utf8', timeout: 20000 }).stdout.trim();
  const online = { PATH: process.env.PATH, POMINIS_OUT: 'http://localhost:1', POMINIS_PORTS: '45392' };
  const given = JSON.parse(run(`const { handsOf } = await import('${hands}'); console.log(JSON.stringify(handsOf()))`, online));
  assert.equal(given.POMINIS_PORTS, '45392');
  assert.equal(
    run('console.log(typeof globalThis.pominisBrowser, process.env.POMINIS_DESK)', { ...online, ...given }),
    `function ${given.POMINIS_DESK}`,
  );
  assert.equal(
    run(`const { handsOf } = await import('${hands}'); console.log(JSON.stringify(handsOf()))`, { PATH: process.env.PATH }),
    '{}',
    "nothing on one's own computer",
  );
});
