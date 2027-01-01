/** A real Studio in a process of its own, OpenFilm's real OpenRouter service, a stand-in that writes down what it would have billed, and a story that is written to its end. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { accountStandIn } from '../../dev/stand-in/account.mjs';
import { standIn } from '../../dev/stand-in/openrouter.mjs';
import { brief, looksFor, outlineFor, planFor, soundFor, textOf, wanted } from '../../dev/stand-in/stories.mjs';
import { forFile } from '../../../plugins/story/core.mjs';
import { OUTLINE, STORY, agree, check, parse } from '../../../plugins/story/plan.mjs';
import { LOOKS, planFile } from '../../../plugins/story/pictures.mjs';
import { SOUND } from '../../../plugins/story/voices.mjs';
import { FIRST, WRITING } from '../../../plugins/story/writing/kept.mjs';

export const PERSON = 'a'.repeat(48);
export const pause = (ms) => new Promise((done) => setTimeout(done, ms));
export const until = async (what, ms = 60000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    const found = await what();
    if (found) return found;
    await pause(80);
  }
  throw new Error('waited in vain');
};
export const fileHash = (path) => createHash('sha256').update(readFileSync(path).toString('base64')).digest('hex').slice(0, 12);
const put = (root, file, value) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), JSON.stringify(forFile(value)));
};

/** A lot that says it is done has made everything of it or says what it could not make, and what lacks is offered again: nobody is told that it is finished while something is missing without a word. In every test. */
function named(at) {
  if (at.run.state !== 'done') return at;
  const open = at.offers[at.run.what]?.keys ?? [];
  if (at.run.made + at.run.failed !== at.run.of)
    throw new Error(`done, and nobody says what became of ${at.run.of - at.run.made - at.run.failed}: ${JSON.stringify(at.run)}`);
  const lost = at.failed.filter(
    (one) =>
      ![...open, ...(at.offers.all?.keys ?? []), ...(at.offers.sample?.keys ?? []), ...(at.offers.old?.keys ?? [])].includes(one.key),
  );
  if (lost.length) throw new Error(`could not be made and is offered nowhere: ${lost.map((one) => one.key).join(', ')}`);
  return at;
}
/** `sound`: 'openrouter' (the one key does it all), 'elevenlabs', or null: nobody speaks, which leaves the pictures alone. */
export async function harness({
  library = null /* the address of a stand-in for the free library; null: there is none */,
  sound = null,
  model = 'google/gemini-nano-banana-2.1' /* its price is published; null: what nobody has chosen */,
  account = false /* one's Pominis account draws and speaks, and no key of one's own */,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'story-money-'));
  let service = await standIn();
  const paid = account ? await accountStandIn() : null;
  let studio;
  const { port } = service;
  const start = async () => {
    const child = spawn(process.execPath, [join(import.meta.dirname, 'studio.mjs')], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
      env: {
        ...process.env,
        TEST_KEY: PERSON,
        TEST_NOBODY: join(root, 'nobody'),
        ...(library ? { OPENFILM_COMMUNITY_LIBRARY_URL: library } : { OPENFILM_LIBRARY_URL: 'http://127.0.0.1:9' }),
        OPENFILM_HOME: join(root, 'home'),
        OPENFILM_LIBRARY: join(root, 'projects'),
        OPENFILM_SHARED_HOME: join(root, 'shared'),
        OPENFILM_SKILLS: join(root, 'skills'),
        OPENFILM_EXPORTS: join(root, 'exports'),
        ...(paid ? paid.env : { OPENROUTER_API_KEY: 'stand-in-key', OPENFILM_OPENROUTER_URL: `http://127.0.0.1:${service.port}` }),
        ...(sound === 'elevenlabs'
          ? { ELEVENLABS_API_KEY: 'stand-in-key', OPENFILM_ELEVENLABS_URL: `http://127.0.0.1:${service.port}` }
          : {}),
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
    studio = {
      child,
      origin,
      agentKey: JSON.parse(readFileSync(join(root, 'home/run.json'), 'utf8')).key,
      log: () => said,
      kill: () =>
        new Promise((done) => {
          child.once('exit', done);
          try {
            process.kill(-child.pid, 'SIGKILL');
          } catch {
            done();
          }
        }),
    };
    return studio;
  };
  await start();
  const choose = (one) =>
    fetch(`${studio.origin}/api/providers/use`, {
      method: 'PUT',
      headers: { 'x-studio-key': PERSON, 'content-type': 'application/json' },
      body: JSON.stringify({ verb: 'image', key: `openrouter/${one}`, via: 'openrouter' }),
    });
  if (model && !paid) await choose(model);
  const call = async (path, body, key = PERSON, method = null) => {
    const res = await fetch(`${studio.origin}/api/${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      // a connection of its own each time: while a test waits for ffmpeg, the Studio closes one that lies idle, and the next request would break on it
      headers: { 'x-studio-key': key, 'content-type': 'application/json', connection: 'close' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
  };
  const use = (verb, choice) => call('providers/use', { verb, ...choice }, PERSON, 'PUT');
  for (const verb of ['tts', 'music', 'sfx'])
    if (sound === null && !paid) await use(verb, { off: true });
    else if (sound === 'elevenlabs') await use(verb, { provider: 'elevenlabs' });
  return {
    root,
    account: paid,
    /** Online, with the page open in no tab, or in one again. */
    away: (yes) => (yes ? writeFileSync(join(root, 'nobody'), '') : rmSync(join(root, 'nobody'), { force: true })),
    get service() {
      return service;
    },
    use,
    choose,
    /** The services cannot be reached for a while: nothing answers at their address. */
    offline() {
      service.close();
    },
    async online() {
      const { bills, said } = service;
      service = await standIn({ port, bills, said });
    },
    call,
    start,
    get studio() {
      return studio;
    },
    close: async () => {
      await studio.kill();
      service.close();
      paid?.close();
      rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
    },
    /** A project whose story is written, with its looks and the plans of these scenes. `film`: a series that is filmed, of which the first scene alone is written. */
    async project({ zh = true, plans = true, sheets = true, heard = true, texts = {}, film = false } = {}) {
      const folder = join(root, 'projects', `p${Math.random().toString(36).slice(2, 8)}`);
      mkdirSync(folder, { recursive: true });
      put(folder, OUTLINE, outlineFor(zh, film ? 'film' : 'first'));
      await agree(folder);
      const story = parse(readFileSync(join(folder, STORY), 'utf8'));
      for (const id of Object.keys(story.nodes))
        if (story.nodes[id].kind === 'scene' && !(film && id !== story.start))
          story.nodes[id].text = texts[id] ?? (film ? brief(textOf(zh, id)) : textOf(zh, id));
      put(folder, STORY, story);
      if (film) put(folder, WRITING, { state: 'stopped', why: FIRST, by: 'quick', written: [story.start] });
      const { project } = await call('open', { path: folder, fallback: 0 });
      const plan = async () => {
        const { lines } = await check(folder);
        for (const one of wanted(lines.join('\n'))) put(folder, planFile(one.scene), planFor(zh, one));
      };
      if (sheets) put(folder, LOOKS, looksFor(zh, true, film));
      if (sheets && heard)
        put(
          folder,
          SOUND,
          soundFor(
            zh,
            Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene'),
          ),
        );
      if (plans) await plan();
      const at = (what = '', body, key) => call(`pominis/making/${project.id}/${what}${what.includes('?') ? '&' : '?'}lang=zh`, body, key);
      const now = () => at('pictures');
      if (paid) await until(async () => (await at('')).services?.voice?.length); // the Studio has to hear first what the account's service makes
      const press = (what, more = {}) => at('draw', { what, ...more });
      const done = (what) =>
        until(async () => {
          const one = await now();
          return one.run && (!what || one.run.what === what) && one.run.state !== 'running' && one.run.coming === 0 ? named(one) : null;
        }, 180_000); // a whole story takes a minute and a half on a Mac that has other things to do
      return {
        folder,
        id: project.id,
        at,
        now,
        press,
        done,
        plan,
        read: (file) => parse(readFileSync(join(folder, file), 'utf8')),
        /** A film of this picture, made as OpenFilm's canvas has it made, by an assistant: the file. Where it goes is shots.mjs's to say; with `out` nothing takes it to a line by itself. */
        async film(item, how, { out = `film-${Math.random().toString(36).slice(2, 8)}`, alone = false } = {}) {
          const args = {
            out,
            prompt: `${how}${alone ? '，有人在门外喊：“喂！”' : ''}`,
            'first-frame': item,
            duration: '3',
            'aspect-ratio': '9:16',
          };
          const ask = { folder, verb: 'video', args, via: 'openrouter', model: 'google/gemini-omni-1.2-flash', yes: true };
          const said = await call('get', ask); // the person's own yes: an assistant is asked for it on the page since OpenFilm 0.6.1
          if (!said.ok) throw new Error(JSON.stringify(said));
          const file = `assets/video/${out}.mp4`;
          if (!alone) await until(async () => (await at('')).landed.some((one) => one.file === file), 20_000);
          return file;
        },
        put: (file, value) => put(folder, file, value),
        /** Everybody drawn and agreed to, the first scene drawn, the other scenes planned. */
        async begun() {
          await press('looks');
          await done('looks');
          await press('sample', { agree: true });
          await done('sample');
          await plan();
          return now();
        },
      };
    },
  };
}
