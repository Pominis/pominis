/**
 * One picture, one movement, one voice: made when somebody wants it, never paid twice, and what it cost is known afterwards. A real Studio in
 * a process of its own, OpenFilm's real OpenRouter service, and a stand-in for OpenRouter that writes down what it would have billed.
 *
 *   pominis/dev/sandbox.sh run node --test pominis/money/test/*.test.mjs
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { standIn } from '../../dev/stand-in/openrouter.mjs';

const here = import.meta.dirname;
const PERSON = 'a'.repeat(48);
const root = mkdtempSync(join(tmpdir(), 'money-'));
let service;
let studio;
let project;
let picture;
const until = async (what, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    const found = await what();
    if (found) return found;
    await new Promise((done) => setTimeout(done, 60));
  }
  throw new Error('waited in vain');
};

async function start() {
  const child = spawn(process.execPath, [join(here, 'studio.mjs')], {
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
      OPENROUTER_API_KEY: 'stand-in-key',
      OPENFILM_OPENROUTER_URL: `http://127.0.0.1:${service.port}`,
      ELEVENLABS_API_KEY: 'stand-in-key',
      OPENFILM_ELEVENLABS_URL: `http://127.0.0.1:${service.port}`,
    },
  });
  let said = '';
  child.stdout.on('data', (d) => {
    said += d;
  });
  child.stderr.on('data', (d) => {
    said += d;
  });
  const origin = await until(() => /"origin":"([^"]+)"/.exec(said)?.[1]);
  const agentKey = JSON.parse(readFileSync(join(root, 'home/run.json'), 'utf8')).key;
  return {
    child,
    origin,
    agentKey,
    log: () => said,
    kill: (how = 'SIGKILL') =>
      new Promise((done) => {
        child.once('exit', done);
        try {
          process.kill(-child.pid, how);
        } catch {
          done();
        }
      }),
  };
}
const call = async (path, body, key = PERSON) => {
  const res = await fetch(`${studio.origin}/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-studio-key': key, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const choose = (model, key = PERSON) =>
  fetch(`${studio.origin}/api/providers/use`, {
    method: 'PUT',
    headers: { 'x-studio-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ verb: 'image', key: `openrouter/${model}`, via: 'openrouter' }),
  });
const making = (what = '', body, key) => call(`pominis/making/${project}${what}?lang=zh`, body, key);
const wish = (how = '再暗一点', key) => making('/redraw', { scene: 's1', picture: 1, how }, key);
const row = async (node) => {
  const { redraws } = await making();
  return redraws[node] ?? Object.values(redraws).findLast((one) => one.scene === 's1' && one.how);
};
const settled = (node) =>
  until(async () => {
    const one = await row(node);
    return one && one.state !== 'making' && one.state !== 'empty' ? one : null;
  });
const drawn = async (how) => {
  const said = await wish(how);
  assert.equal(said.status, 200, JSON.stringify(said));
  return said.node;
};
/** A page that shows the project: hears the questions, answers them as told. */
async function page(answer) {
  const asked = [];
  const socket = new WebSocket(`${studio.origin.replace('http', 'ws')}/api/projects/${project}/events`, {
    headers: { 'x-studio-key': PERSON },
  });
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  socket.onmessage = async ({ data }) => {
    const event = JSON.parse(data);
    if (event.type !== 'ask') return;
    asked.push(event.ask);
    if (answer !== undefined)
      await call(`get/asks/${event.ask.id}`, typeof answer === 'string' ? { allow: false, feedback: answer } : { allow: answer });
  };
  await new Promise((done) => setTimeout(done, 150));
  return { asked, close: () => socket.close() };
}

before(async () => {
  picture = join(root, 'picture.jpg');
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=180x320:d=1', '-frames:v', '1', picture]).status, 0);
  service = await standIn();
  studio = await start();
  await choose('google/gemini-nano-banana-2.1'); // one whose price is published
});
beforeEach(async () => {
  service.bills.length = 0;
  service.control({ next: [], price: 0.03 });
  const folder = join(root, 'projects', `p${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(join(folder, 'assets'), { recursive: true });
  mkdirSync(join(folder, 'story'));
  copyFileSync(picture, join(folder, 'assets/one.jpg'));
  writeFileSync(
    join(folder, 'story/story.json'),
    JSON.stringify({
      format: 'pominis.story',
      formatVersion: 3,
      languages: { default: 'zh' },
      episode: { aspect: '9:16' },
      start: 's1',
      nodes: { s1: { kind: 'scene', title: { zh: '末班车' }, text: { zh: '你没说话。\n老人：（低声）行。那就下一站。' } } },
      studio: { clips: { s1: { pictures: [{ item: 'assets/one.jpg' }] } } },
    }),
  );
  const opened = await call('open', { path: folder, fallback: 0 });
  project = opened.project.id;
});
const folder = async () => (await call('projects')).projects.find((one) => one.id === project).path;
afterEach(() => {
  service.control({ next: [] });
});
after(async () => {
  await studio.kill();
  service.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
});

test('a press draws the picture once, the old one stays, and what it cost is known', async () => {
  const { node, state } = await wish();
  assert.equal(state.services.image[0].price.picture.toFixed(3), '0.030');
  const made = await settled(node);
  assert.equal(made.state, 'made');
  assert.equal(service.bills.length, 1);
  assert.match(service.bills[0].prompt, /^照着第一张参考图重画.*只改这一点：再暗一点$/);
  assert.equal(service.bills[0].references, 1);
  assert.deepEqual((await making()).spent, { money: { USD: 0.03 }, count: { picture: 1 }, unknown: 0 }, 'what the service says it cost');
  const file = Object.keys((await making()).redraws)[0];
  assert.ok(existsSync(join(await folder(), file)));
  assert.ok(existsSync(join(await folder(), 'assets/one.jpg')), 'the old one stays');
});
test('what so many pictures and voices would cost is told, unknown where no price is published', async () => {
  const said = await call(`pominis/making/${project}/estimate?pictures=60&voices=90`);
  assert.deepEqual([said.pictures.count, said.pictures.sum, said.pictures.currency], [60, 1.8, 'USD']);
  assert.ok(said.pictures.service);
  assert.equal(said.voices.sum, null);
  assert.equal(service.bills.length, 0);
});
test('a second press, at the same moment or while it is drawn, pays nothing', async () => {
  service.control({ next: ['slow:500'] });
  const said = await Promise.all([wish(), wish(), wish()]);
  assert.deepEqual(said.map((one) => one.status).sort(), [200, 409, 409]);
  await settled(said.find((one) => one.node).node);
  await new Promise((done) => setTimeout(done, 300));
  assert.equal(service.bills.length, 1);
});
test('an assistant has one drawn without a question, and its answer says what it cost', async () => {
  const seen = await page();
  const said = await wish('再暗一点', studio.agentKey);
  assert.deepEqual([said.made, said.cost, said.shown, said.number], [true, 0.03, true, 1]);
  assert.equal(service.bills.length, 1);
  assert.equal(seen.asked.length, 0);
  service.control({ next: ['400'] });
  const no = await wish('更亮', studio.agentKey);
  assert.equal(no.made, false);
  assert.match(no.said, /未接受.*未产生费用/);
  seen.close();
});
test("an assistant draws again only as much as the person was told: a sixth of the pictures, at least two; then it has to ask, a person's press goes on, and so does the assistant once it was answered", async () => {
  const { begin } = await import('../../../plugins/story/told.mjs');
  await begin(await folder());
  for (const how of ['再暗一点', '更亮']) assert.equal((await wish(how, studio.agentKey)).made, true);
  const no = await wish('换个角度', studio.agentKey);
  assert.equal(no.status, 409);
  assert.match(no.error, /sixth|六分之一/);
  assert.equal(service.bills.length, 2, 'nothing was sent');
  const mine = await wish('再近一点');
  assert.equal(mine.status, 200);
  await settled(mine.node);
  await begin(await folder());
  assert.equal((await wish('换个角度', studio.agentKey)).made, true);
  assert.equal(service.bills.length, 4);
});
test("OpenFilm's own ways are as they are, and what they cost is in the sum of the project", async () => {
  const seen = await page();
  const args = {
    folder: await folder(),
    verb: 'image',
    args: { out: 'cat', prompt: 'a cat', ref: ['assets/one.jpg'] },
    via: 'openrouter',
    model: 'google/gemini-nano-banana-2.1',
  };
  assert.equal((await call('get', args, studio.agentKey)).ok, true);
  assert.equal((await call('get', { ...args, args: { ...args.args, out: 'dog' } })).ok, true);
  assert.equal(seen.asked.length, 0);
  assert.equal(service.bills.length, 2);
  assert.deepEqual((await making()).spent, { money: { USD: 0.06 }, count: { picture: 2 }, unknown: 0 });
  assert.deepEqual((await making()).run, null);
  seen.close();
});
test('one choice of a model for the story, the settings and the canvas; an assistant reads it and does not change it; one picture may take another', async () => {
  const models = async () => (await making('/models')).models.find((one) => one.kind === 'image');
  const now = await models();
  assert.deepEqual([now.model, now.price.unit, now.by], ['google/gemini-nano-banana-2.1', 'picture', 'OpenRouter']);
  const theirs = await call('providers');
  assert.equal(theirs.model.image, now.model, 'the settings say the same');
  const put = (key) => choose('google/gemini-3-pro-image', key);
  assert.equal((await put(studio.agentKey)).status, 403);
  assert.equal((await models()).model, now.model);
  const read = await making('/models', {}, studio.agentKey);
  assert.deepEqual(read.models[0], { kind: 'image', name: 'Nano Banana 2.1', service: 'OpenRouter' });
  assert.equal((await call(`pominis/making/${project}/models`, undefined, studio.agentKey)).status, 403);
  const one = await making('/redraw', { scene: 's1', picture: 1, how: 'x', via: 'openrouter', model: 'google/gemini-3-pro-image' });
  await settled(one.node);
  assert.equal(service.bills.at(-1).model, 'google/gemini-3-pro-image');
  assert.equal((await models()).model, now.model);
  const { prices } = await making('/models').then(() => call(`pominis/making/${project}/models?kind=image`));
  assert.ok(prices['openrouter|google/gemini-nano-banana-2.1'].price.amount > 0);
  assert.equal(prices['openrouter|openai/gpt-image-2.5-flare'].price, null);
  assert.equal((await put('a'.repeat(48))).status, 200);
  assert.equal((await models()).model, 'google/gemini-3-pro-image');
  await drawn('y');
  await until(() => service.bills.length === 2);
  assert.equal(service.bills[1].model, 'google/gemini-3-pro-image');
  await choose(now.model);
});
test('a refusal of the service is said in plain words, costs nothing, and can be tried again', async () => {
  for (const [how, words] of [
    ['401', /未接受此密钥/],
    ['402', /余额不足/],
    ['429', /服务繁忙/],
    ['400', /未接受此要求/],
  ]) {
    service.control({ next: [how] });
    const one = await settled(await drawn(`试 ${how}`));
    assert.equal(one.state, 'failed');
    assert.match(one.said, words);
    assert.match(one.said, /未产生费用/);
    assert.doesNotMatch(one.said, /\d{3}|Error|http/i);
  }
  assert.equal(service.bills.length, 0);
  assert.equal((await settled(await drawn('再来'))).state, 'made');
});
test('OpenRouter has no room beside what is under way: it is asked again in a moment, and nobody hears of a balance', async () => {
  service.control({ next: ['full', 'full'] });
  const made = await settled(await drawn());
  assert.equal(made.state, 'made');
  assert.equal(service.bills.length, 1);
});
test('when nobody can know whether it was paid, it says so and does not try again by itself', async () => {
  for (const how of ['500', 'cut', 'empty']) {
    service.bills.length = 0;
    service.control({ next: [how] });
    const one = await settled(await drawn(`试 ${how}`));
    assert.equal(one.state, 'failed');
    assert.equal(one.paid, true);
    assert.match(one.said, /扣费状态未知/);
    await making();
    await new Promise((done) => setTimeout(done, 300));
    assert.equal(service.bills.length, 1, how);
  }
});
test('killed while the service was drawing: after the start it is not sent again', async () => {
  service.control({ next: ['hang'] });
  const node = await drawn();
  await until(() => service.bills.length === 1);
  await studio.kill();
  studio = await start();
  const one = await settled(node);
  assert.equal(one.state, 'failed');
  assert.match(one.said, /扣费状态未知/);
  await making();
  await new Promise((done) => setTimeout(done, 400));
  assert.equal(service.bills.length, 1);
  assert.equal((await settled(await drawn())).state, 'made');
  assert.equal(service.bills.length, 2, 'a person may want it once more');
});
test('killed at other moments: what was not sent goes on, what has landed is found', async () => {
  const ledger = join(root, 'home/pominis/orders', `${project}.json`);
  const edit = (change) => {
    const kept = JSON.parse(readFileSync(ledger, 'utf8'));
    change(kept.orders.at(-1));
    writeFileSync(ledger, JSON.stringify(kept));
  };
  const node = await drawn();
  await settled(node);
  const id = JSON.parse(readFileSync(ledger, 'utf8')).orders.at(-1).id;
  const sent = join(root, 'home/pominis/orders', `${project}.sent`);
  assert.deepEqual(readdirSync(sent), [`${id}-1`]);
  await studio.kill();
  edit((order) => {
    order.state = 'sent';
    delete order.file;
  });
  studio = await start();
  assert.equal((await settled(node)).state, 'made', 'the file is there: it was made');
  assert.equal(service.bills.length, 1);
  await studio.kill();
  rmSync(sent, { recursive: true });
  edit((order) => {
    order.state = 'agreed';
    order.attempt = 2;
    delete order.file;
  });
  studio = await start();
  assert.equal((await settled(node)).state, 'made');
  assert.equal(service.bills.length, 2, 'wanted and never sent: sent once');
  await studio.kill();
  edit((order) => {
    order.state = 'agreed';
    order.attempt = 3;
    delete order.file;
  });
  writeFileSync(join(sent, `${id}-3`), '');
  studio = await start();
  assert.equal((await settled(node)).state, 'failed', 'marked as sent: nobody knows');
  assert.equal(service.bills.length, 2);
  await studio.kill();
  edit((order) => {
    order.state = 'agreed';
    order.attempt = 4;
    order.at = new Date(Date.now() - 25 * 3600_000).toISOString();
    delete order.file;
  });
  studio = await start();
  await making();
  await new Promise((done) => setTimeout(done, 300));
  assert.equal((await making()).redraws[id], undefined, 'a wish of yesterday that was never sent is let go');
  assert.equal(service.bills.length, 2);
});
test('one line is said again: how it is said goes along and is not spoken, and what it cost is not known here', async () => {
  const { voices, services } = await making();
  assert.equal(services.voice[0].price, null);
  const voice = voices[0].id;
  assert.equal((await making('/speak', { scene: 's1', line: 2, voice: 'nobody' })).code, 'voice_unknown');
  assert.equal((await making('/speak', { scene: 's1', line: 7, voice })).code, 'line_unknown');
  assert.equal(service.bills.length, 0);
  assert.equal((await making('/speak', { scene: 's1', line: 2, voice })).status, 200);
  const made = await until(async () => Object.entries((await making()).lines).find(([, one]) => one.state === 'made'));
  assert.match(made[0], /^assets\/audio\/vo\/s1-2-said-\w+\.m4a$/);
  assert.equal(made[1].of, '老人：（低声）行。那就下一站。');
  assert.deepEqual([service.bills.length, service.bills[0].prompt, service.bills[0].voice], [1, '[低声] 行。那就下一站。', voice]);
  assert.equal((await making()).said['老人'], voice, 'they keep it');
  assert.equal((await making()).spent.unknown, 1);
});
test('what cannot be drawn again says why', async () => {
  assert.equal((await making('/redraw', { scene: 's1', picture: 4 })).error, '本场没有此图片。');
  assert.equal((await making('/redraw', { scene: 'nowhere', picture: 1 })).code, 'picture_unknown');
  rmSync(join(await folder(), 'assets/one.jpg'));
  assert.equal((await making('/redraw', { scene: 's1', picture: 1 })).code, 'picture_gone');
});
