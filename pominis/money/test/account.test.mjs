/**
 * What is ordered with one's Pominis account: every order has a number before it leaves, and what was made while nobody could hear it is fetched by
 * that number. Nothing is ordered twice by itself, and nobody is asked to pay for what is there already.
 *
 *   pominis/dev/sandbox.sh run node --test pominis/money/test/account.test.mjs
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { accountStandIn } from '../../dev/stand-in/account.mjs';
import { harness } from './harness.mjs';

const PERSON = 'a'.repeat(48);
const root = mkdtempSync(join(tmpdir(), 'account-'));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (what, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(60)) {
    const found = await what();
    if (found) return found;
  }
  throw new Error('waited in vain');
};
const picture = join(root, 'picture.jpg');
let service;
let studio;
let project;
async function start() {
  const child = spawn(process.execPath, [join(import.meta.dirname, 'studio.mjs')], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
    env: {
      ...process.env,
      TEST_KEY: PERSON,
      OPENFILM_HOME: join(root, 'home'),
      OPENFILM_LIBRARY: join(root, 'projects'),
      OPENFILM_SHARED_HOME: join(root, 'shared'),
      OPENFILM_SKILLS: join(root, 'skills'),
      OPENFILM_EXPORTS: join(root, 'exports'),
      ...service.env,
    },
  });
  let said = '';
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', (data) => {
      said += data;
    });
  const origin = await until(() => /"origin":"([^"]+)"/.exec(said)?.[1]);
  return {
    origin,
    log: () => said,
    kill: () =>
      new Promise((done) => {
        child.once('exit', done);
        process.kill(-child.pid, 'SIGKILL');
      }),
  };
}
const call = async (path, body) => {
  const res = await fetch(`${studio.origin}/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-studio-key': PERSON, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const making = (what = '', body) => call(`pominis/making/${project}${what}?lang=zh`, body);
/** As the page does it: there is a button once the Studio knows what the service draws with. */
const press = async () => {
  await until(async () => (await making()).services?.image?.length);
  return making('/redraw', { scene: 's1', picture: 1, how: '再暗一点' });
};
const row = async () => Object.values((await making()).redraws ?? {}).findLast((one) => one.scene === 's1' && one.how);
const became = (state, ms) =>
  until(async () => {
    const one = await row();
    return one?.state === state ? one : null;
  }, ms);

before(async () => {
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=180x320:d=1', '-frames:v', '1', picture]).status, 0);
  service = await accountStandIn();
  studio = await start();
});
beforeEach(async () => {
  service.fresh();
  const folder = join(root, 'projects', `p${Math.random().toString(36).slice(2, 8)}`);
  for (const one of ['assets', 'story']) mkdirSync(join(folder, one), { recursive: true });
  copyFileSync(picture, join(folder, 'assets/one.jpg'));
  writeFileSync(
    join(folder, 'story/story.json'),
    JSON.stringify({
      format: 'pominis.story',
      formatVersion: 3,
      languages: { default: 'zh' },
      episode: { aspect: '9:16' },
      start: 's1',
      nodes: { s1: { kind: 'scene', title: { zh: '末班车' }, text: { zh: '你没说话。' } } },
      studio: { clips: { s1: { pictures: [{ item: 'assets/one.jpg' }] } } },
    }),
  );
  project = (await call('open', { path: folder, fallback: 0 })).project.id;
});
after(async () => {
  await studio?.kill();
  service.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
});

test('a press is one order, and the picture is there', async () => {
  const said = await press();
  assert.equal(said.status, 200, JSON.stringify(said));
  await became('made');
  assert.equal(service.orders.length, 1);
});
test('the Studio ends while the service draws: the picture is fetched after the start, and was ordered once', async () => {
  service.how.hold = true;
  await press();
  await until(() => service.orders.length === 1);
  await studio.kill();
  studio = await start();
  const now = await row();
  assert.equal(now.state, 'making', 'it is still on its way, and nobody is told to order it again');
  assert.equal((await press()).status, 409, 'and nobody can');
  service.how.hold = false;
  await became('made');
  assert.equal(service.orders.length, 1);
});
test('ready, and it cannot be fetched: it comes as soon as it can, and was ordered once', { timeout: 90000 }, async () => {
  service.how.cut = () => 4; // three times is what OpenFilm itself tries
  await press();
  await became('made', 60000);
  assert.equal(service.orders.length, 1);
});
test('it never arrived at the service, which so has nothing begun and nothing paid: it is sent by itself after the start, once', async () => {
  service.how.hold = true;
  await press();
  await until(() => service.orders.length === 1);
  await studio.kill();
  service.never();
  service.how.hold = false;
  studio = await start();
  await became('made');
  assert.equal(service.orders.length, 1);
});

const LONG = { timeout: 170000 };
/** Every order was wanted once: no line and no picture twice. */
const once = ({ orders }) => assert.equal(new Set(orders.map(({ verb, words, voice }) => `${verb} ${voice} ${words}`)).size, orders.length);
test(
  'a lot of voices and pictures of which every third cannot be fetched at first: all of it comes by itself, each ordered once',
  LONG,
  async () => {
    const h = await harness({ account: true });
    try {
      h.account.how.cut = (n) => (n % 3 ? 0 : 4);
      const p = await h.project();
      await p.press('hear');
      let at = await p.done('hear');
      assert.deepEqual([at.run.made, at.run.failed], [7, 0]);
      assert.ok(at.sound.speakers.every((one) => one.voices[0].path && existsSync(join(p.folder, one.voices[0].path))));
      await p.press('looks');
      at = await p.done('looks');
      assert.deepEqual([at.run.made, at.run.failed], [at.run.of, 0]);
      once(h.account);
      assert.equal(h.account.orders.length, 7 + at.run.of);
    } finally {
      await h.close();
    }
  },
);
test(
  'a plan with four places: a first scene and the rest of the story keep to them, with the lines beside; each is ordered once',
  LONG,
  async () => {
    const h = await harness({ account: true });
    try {
      Object.assign(h.account.how, { places: 4, time: 600 });
      await h.call('pominis/credits'); // as the page asks: with it comes how many the plan has
      const p = await h.project();
      await p.begun();
      await p.press('all');
      const at = await p.done('all');
      assert.deepEqual([at.run.made, at.run.failed], [at.run.of, 0]);
      assert.deepEqual(h.account.most, { now: 4, refused: 0 });
      once(h.account);
    } finally {
      await h.close();
    }
  },
);
test(
  'pictures the plan has without credits: as many at a time as it has places, nothing paid and nothing said of a line; held back after a great many, the card says who is next and how long it lasts',
  LONG,
  async () => {
    const h = await harness({ account: true });
    try {
      Object.assign(h.account.how, { places: 8, free: true, time: 1600 });
      await h.call('pominis/credits');
      const p = await h.project();
      await p.begun();
      const went = Date.now();
      await p.press('all');
      const told = [];
      const at = await until(async () => {
        const one = await p.now();
        const { run } = one;
        if (run.state !== 'running') return one;
        assert.deepEqual(run.waiting, []);
        assert.ok(run.drawing.length <= 8);
        if (run.seconds !== null) told.push([Date.now(), run.seconds]);
        return null;
      }, 180_000);
      const took = (Date.now() - went) / 1000;
      const { pictures: made } = at.run.kinds;
      assert.deepEqual([at.run.made, at.run.failed, at.run.paid.sum], [at.run.of, 0, at.run.kinds.voices.of]);
      assert.deepEqual(h.account.most, { now: 8, refused: 0 });
      assert.ok(took < made.of, `${made.of} pictures of 1.6 seconds took ${took}`);
      const end = Date.now();
      for (const [when, seconds] of told) {
        const left = (end - when) / 1000;
        assert.ok(Math.abs(seconds - left) < 5 + left / 2, `${seconds} s were said, and it took ${left}`);
      }
      once(h.account);
      Object.assign(h.account.how, { apart: 60_000 });
      const keys = at.list.slice(-10).map((one) => one.key);
      await p.press('again', { keys });
      const slow = await until(async () => {
        const one = await p.now();
        return one.run.what === 'again' && one.run.waiting.length === 10 && !one.run.drawing.length ? one : null;
      });
      assert.deepEqual(new Set(slow.run.waiting), new Set(keys));
      assert.ok(slow.run.seconds > 8 * 60 && slow.run.seconds <= 10 * 60, `ten a minute apart: ${slow.run.seconds}`);
      const { line } = await p.at('line');
      assert.deepEqual([line.count, line.credits], [8, 40]);
      await p.at('stop', {});
    } finally {
      await h.close();
    }
  },
);
test(
  'the Studio ends again and again, each time a little later after it has begun: every line and every picture has one number at our service',
  LONG,
  async () => {
    const h = await harness({ account: true });
    try {
      const p = await h.project();
      await p.begun();
      h.account.how.time = 700;
      await p.press('all');
      for (const ms of [20, 120, 240, 360, 520, 800]) {
        await h.studio.kill();
        await h.start();
        void p.now().catch(() => {}); // the page is open, and asks as soon as somebody answers
        await pause(ms);
      }
      const at = await p.done('all');
      assert.deepEqual([at.run.made, at.run.failed], [at.run.of, 0]);
      once(h.account);
    } finally {
      await h.close();
    }
  },
);
test('the Studio ends twice in the middle of a lot, and nobody has the page open: every piece once, none missing', LONG, async () => {
  const h = await harness({ account: true });
  try {
    const p = await h.project();
    h.account.how.time = 900;
    await p.press('hear');
    for (const more of [2, 5]) {
      await until(() => h.account.orders.length >= more);
      await h.studio.kill();
      await pause(300);
      await h.start();
      await p.now();
    }
    const at = await p.done('hear');
    assert.deepEqual([at.run.made, at.run.failed], [7, 0]);
    once(h.account);
    assert.equal(h.account.orders.length, 7);
  } finally {
    await h.close();
  }
});
test(
  'the credits end in the middle: pictures and voices both wait, it says what going on takes, and after more credits everything comes',
  LONG,
  async () => {
    const h = await harness({ account: true });
    try {
      const p = await h.project();
      await p.begun();
      h.account.how.purse = 23;
      await p.press('all');
      let at = await until(async () => {
        const one = await p.now();
        return one.run.state === 'stopped' && !one.run.coming ? one : null;
      });
      assert.equal(at.run.why, 'balance');
      assert.equal(at.run.failed, 0, 'nothing has failed: it was not paid for yet');
      assert.equal(at.run.left, at.run.of - at.run.made);
      assert.ok(at.run.rest > 0 && at.run.rest <= at.run.left * 5, `going on is said to take ${at.run.rest}`);
      h.account.how.purse = null;
      await p.at('go', { run: at.run.id });
      at = await p.done('all');
      assert.deepEqual([at.run.made, at.run.failed], [at.run.of, 0]);
      once(h.account);
    } finally {
      await h.close();
    }
  },
);
test(
  'nobody has the page open: everything that was wanted is ordered and comes, the lot ends, and only the loudness waits until somebody is there',
  LONG,
  async () => {
    const h = await harness({ account: true });
    try {
      const p = await h.project();
      h.away(true);
      await p.press('hear');
      let at = await p.done('hear');
      assert.deepEqual([at.run.made, at.run.failed, at.run.quiet, at.run.here], [7, 0, 7, false]);
      await p.press('looks');
      at = await p.done('looks');
      assert.deepEqual([at.run.made, at.run.failed], [at.run.of, 0], 'the pictures are not kept waiting');
      await h.studio.kill();
      await h.start();
      at = await p.now();
      assert.equal(at.run.quiet, 7);
      h.away(false);
      at = await until(async () => {
        const one = await p.now();
        return one.run.quiet === 0 ? one : null;
      });
      assert.ok(at.sound.speakers.every((one) => /\.m4a$/.test(one.voices[0].path) && existsSync(join(p.folder, one.voices[0].path))));
      once(h.account);
    } finally {
      await h.close();
    }
  },
);
test('all shots of a way are asked for in one moment, and the plan makes only so many at once: the others wait for a place, and none is refused; where something else has the places it is asked for again', async () => {
  service.how.places = 2;
  service.how.time = 400;
  await making(); // as a page does that is open
  await call('pominis/credits'); // the plan says how many
  const { path: folder } = (await call('projects')).projects.find((one) => one.id === project);
  const all = (names) =>
    Promise.all(
      names.map((out) =>
        call('get', {
          folder,
          verb: 'image',
          args: { out, prompt: `shot ${out}` },
          via: 'openfilm',
          model: 'openrouter/google/gemini-nano-banana-2.1',
          yes: true,
        }),
      ),
    );
  const made = (await all(['a', 'b', 'c', 'd', 'e'])).map(({ ok }) => ok);
  assert.deepEqual([made, service.most.now, service.most.refused], [[true, true, true, true, true], 2, 0]);
  service.how.places = 1; // the other place is another window's
  const again = (await all(['f', 'g', 'h'])).map(({ ok }) => ok);
  assert.deepEqual(again, [true, true, true]);
  assert.ok(service.most.refused > 0);
});
