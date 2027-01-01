/**
 * Share: a story leaves the Studio, and comes back. What the window (src/share.tsx) asks for, project by project; the work itself is pack/'s.
 *
 *   GET  projects/<p>/share           how it would look to a friend, what is missing scene by scene, how large and how long; the file made last
 *   GET  projects/<p>/share/now       how far the making is, and the telephone; asked every second while the window is open
 *   POST projects/<p>/share/maker     { name?, remix?, tool? }              what somebody has said about themselves here, for their next story (leave.mjs)
 *   POST projects/<p>/share/alone     { on }                         without the episodes after it, which go along when they are written
 *   POST projects/<p>/share/make      { for: 'file' | 'phone' }      begins; one at a time
 *   POST projects/<p>/share/stop      ends it; what is made already is kept for the next time
 *   POST projects/<p>/share/closed    the window is closed: the telephone's address is gone
 *   POST projects/<p>/share/reveal    the file in Finder, where the Studio may open it
 *   GET  projects/<p>/share/file      the file itself, for the browser to save
 *   POST import                       a packed story, or a story.json alone (the body), as a new project; when it is somebody's version of a story made here, first what is new in it
 *                                     (`version`, take.mjs) and no project, unless it is asked for (?alone=1)
 *   POST projects/<p>/take            the same ZIP: what is new comes into this story, at the choice where it begins: { choice, option, scene }
 *
 * `.openfilm/share.json` holds the file made last (and the story's `storyId`, leave.mjs), `.openfilm/cache/pominis-share` the pictures and voices
 * that are made already.
 */
import { createHash, randomInt } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createProject } from 'openfilm/kernel/server/projects';
import { exportsRoot, forgetProject, keepAside, listProjects, reveal, writeAtomic } from 'openfilm/plugin-server';
import { BRAND } from '../../pominis/brand.mjs';
import { linesOf, namesIn, openStory, pickText, reachable, unvoiced, upgradeManifest, walkStory } from './core.mjs';
import { CREDITS } from './credits.mjs'; // whose sounds, music and pictures are in it: it leaves with the story and comes back with it
import { arrives } from './again.mjs';
import { remade } from './remade.mjs';
import { followers } from './episode.mjs';
import { cameFrom, isOpen, keepMaker, keepNote, leaving, maker, noteOf, signed, textOf } from './leave.mjs';
import { fromPackage } from './package.mjs';
import { newIn, takenIn } from './take.mjs';
import { keepCame, placesOf } from './pack/came.mjs';
import { tonguesOf } from './tongue.mjs';
import { fileName, titles, together, writeZip } from './pack/offline.mjs';
import { OpenError, openPackage } from './pack/open.mjs';
import { estimate, pack, problems, published } from './pack/pack.mjs';
import { homeAddress, serve } from './pack/phone.mjs';
import { squares } from './pack/qr.mjs';

const KEEP = '.openfilm/cache/pominis-share';
/** Without a word from the window for so long (a browser closed, a Mac asleep) nobody is there any more: a page in the background is heard once a minute. */
const GONE = 3 * 60_000;
/** In tests nothing may open and nothing be heard outside this Mac. */
const TEST = Boolean(process.env.CI);
const say = (story, text) => pickText(text, story.languages.default) ?? '';

/** Of what a file was made: another hash, and the story has gone on since. */
const stateOf = (story) =>
  createHash('sha256')
    .update(JSON.stringify([published(story), story.studio.clips, story.studio.music, story.studio.cover]))
    .digest('hex')
    .slice(0, 16);

/** How many of the texts a viewer meets are there in a language. */
function languages(story) {
  const own = story.languages.default;
  const missing = new Map([...new Set([own, ...(story.languages.text ?? [])])].map((tag) => [tag, 0]));
  /* what it was made from keeps its own name in every language */
  const { nodes, variables: _v, credits: _c, languages: _l, parents: _p, ...head } = published(story);
  const TEXTS = new Set(['title', 'synopsis', 'text', 'label', 'prompt', 'notice', 'summary', 'lockedText', 'by', 'message', 'answer']);
  const look = (value, name) => {
    if (value === null || value === undefined || name === 'if' || name === 'do') return;
    if (TEXTS.has(name) && (typeof value === 'string' || Object.values(value).every((one) => typeof one === 'string'))) {
      for (const tag of missing.keys())
        if (typeof value === 'string' ? tag !== own && value.trim() : !String(value[tag] ?? '').trim())
          missing.set(tag, missing.get(tag) + 1);
      return;
    }
    if (typeof value === 'object') for (const [key, one] of Object.entries(value)) look(one, Array.isArray(value) ? name : key);
  };
  look({ ...head, nodes: Object.values(nodes) }, '');
  return [...missing].map(([tag, count]) => ({ tag, missing: count }));
}
/** What a friend would miss, by scene, in the order of the story: { scene, name, what, count }. */
export function lacks(root, story, left) {
  const seen = reachable(story);
  const out = [];
  const gone = new Set();
  /** Of the pictures of a scene those that lie nowhere yet, each once: one of them may be seen at several lines, from near and in other scenes, and is drawn a single time. */
  const undrawn = ({ pictures = [] }) => {
    const all = [...new Set(pictures.map(({ item }) => item))].filter((item) => !existsSync(join(root, item)));
    const more = all.filter((item) => !gone.has(item));
    for (const item of more) gone.add(item);
    return all.length ? more.length : null;
  };
  const own = story.languages.default;
  const spoken = Object.values(story.studio.clips).some((clip) => Object.keys(clip.voices?.[own] ?? {}).length);
  for (const id of Object.keys(story.nodes)) {
    const node = story.nodes[id];
    if (seen.has(id) && node.kind === 'choice') {
      const count = node.options.filter((one) => !say(story, one.label)?.trim()).length;
      if (count) out.push({ scene: id, name: called(story, id), what: 'option', count });
    }
    if (!seen.has(id) || node.kind !== 'scene') continue;
    const add = (what, count) => {
      if (count) out.push({ scene: id, name: say(story, node.title) || id.toUpperCase(), what, count });
    };
    const clip = story.studio.clips[id] ?? {};
    const mine = left.filter((one) => one.scene === id);
    const of = (what) => mine.find((one) => one.what === what);
    if (isOpen(story, id) && !clip.pictures?.length && !clip.source && !clip.cut) {
      add('unwritten', 1);
      continue;
    }
    if (of('pictures')) add('pictures', 1);
    if (of('picture')) add('picture', undrawn(clip) ?? of('picture').count);
    if (!clip.source?.more?.length) add('clip', of('clip')?.count ?? 0); // several clips, and a cut whose scene has gone on: drawn before the story goes out (beforeOut)
    if (clip.source && !of('clip')) continue;
    if (spoken && !of('pictures'))
      add(
        'voice',
        (of('voice')?.count ?? 0) +
          (Object.keys(clip.voices?.[own] ?? {}).length
            ? unvoiced(story, id, own).length
            : linesOf(say(story, node.text), namesIn(story)).filter((line) => line.name).length),
      );
    add('sound', mine.filter((one) => one.what === 'sound').length);
  }
  const music = left.filter((one) => one.what === 'music').length;
  if (music) out.push({ scene: null, name: '', what: 'music', count: music });
  return out;
}
/** What keeps it at home: somebody would get stuck in it. By the scene it is in. */
const STUCK = ['dead_end', 'dead_end_fallback', 'never_ends', 'instant_loop', 'no_option'];
function stuck(story) {
  const form = problems(story);
  const found = form.length
    ? form
    : walkStory(published(story)).findings.filter((one) => one.level === 'error' && STUCK.includes(one.code));
  return [
    ...new Map(
      found.map((one) => {
        const id = /\/nodes\/([^/]+)/.exec(one.place ?? one.path ?? '')?.[1] ?? null;
        const node = id && story.nodes[id];
        return [id, { scene: node ? id : null, name: node ? called(story, id) : '', code: one.code }];
      }),
    ).values(),
  ];
}
const called = (story, id) => say(story, story.nodes[id].title) || say(story, story.nodes[id].prompt) || id.toUpperCase();
/** Choices after which nothing is different. It keeps nothing at home. `scene`: the one that leads there. */
const hollow = (story) =>
  walkStory(story)
    .findings.filter((one) => one.code === 'same_either_way')
    .map(({ node }) => ({
      scene: Object.keys(story.nodes).find((id) => story.nodes[id].kind === 'scene' && story.nodes[id].next === node) ?? null,
      name: called(story, node),
    }));

// ---------------------------------------------------------------- making it

/** By project folder: the making that goes on or ended last, and the telephone's server. */
const jobs = new Map();
const phones = new Map();
async function hangUp(root) {
  const one = phones.get(root);
  if (!one) return;
  phones.delete(root);
  clearInterval(one.timer);
  await one.server.close();
}
async function answer(root, entries) {
  await hangUp(root);
  const host = TEST ? '127.0.0.1' : homeAddress();
  if (!host) throw Object.assign(new Error('no home network'), { code: 'no_wifi' });
  const server = await serve(entries, { host });
  const one = { server, heard: Date.now(), squares: squares(server.address).map((row) => row.map((dark) => (dark ? 1 : 0)).join('')) };
  one.timer = setInterval(() => {
    if (Date.now() - one.heard > GONE) void hangUp(root);
  }, 10_000);
  one.timer.unref();
  phones.set(root, one);
}
/** The name of the file: the story's. One of the same name that is another story's stays. */
async function place(root, name) {
  const folder = exportsRoot();
  await mkdir(folder, { recursive: true });
  const mine = (await noteOf(root)).file;
  for (let n = 1; ; n += 1) {
    const path = join(folder, `${name}${n > 1 ? ` ${n}` : ''}.zip`);
    if (path === mine || !existsSync(path)) return path;
  }
}

/** The episodes after this one that can go along: written, and nobody gets stuck in them. `alone`: somebody wants this one by itself. */
async function along(root, story) {
  const me = await maker();
  const all = [];
  for (const one of await followers(story)) {
    const out = await leaving(one.root, one.story, me);
    if (Object.keys(one.story.nodes).some((id) => isOpen(one.story, id)) || stuck(out).length) break;
    all.push({ ...one, out });
  }
  return { all, alone: (await noteOf(root)).alone === true };
}
/** Of what a file with several of them was made. */
/** Its page on Pominis, once it has been published there; '': it has none. */
export const homeOf = async (root) => {
  const { work } = await noteOf(root);
  return BRAND.site && work?.id ? `${BRAND.site}/w/${work.id}` : '';
};
const stateOfAll = (list) => list.map(stateOf).join('.');

/** The story packed, { whole, of }, `of` saying of what it was made; `others`: the episodes that go along. */
async function packed(root, story, job, me, others) {
  const list = [{ root, story }, ...others];
  const made = [];
  for (const one of list) {
    const before = made.length;
    const pack_ = await pack({
      ...{ root: one.root, story: one.story, me, keep: join(one.root, KEEP), signal: job.stop.signal },
      progress: ({ done, of, seconds }) => Object.assign(job, { done: before * of + done, of: list.length * of, seconds }),
    });
    made.push({ ...pack_, credits: await readFile(join(one.root, CREDITS)).catch(() => null) });
  }
  const whole = await together(made);
  job.stop.signal.throwIfAborted();
  return { made, whole, of: async () => stateOfAll([await leaving(root, story, me), ...others.map((one) => one.out)]) };
}
/** What has to be done to a story before it is packed (server.mjs: every cut in it is drawn); gives the story as it is then. */
export const beforeOut = { now: async (_root, story, _job) => story };
/** The file of this one story at `path`, for the community (../../pominis/community/publish.mjs): of what it was made. Refused as the window refuses it. `beside({ manifest, files })`: files that go along in the package and stand in no list of it, [{ name, file }]. */
export async function fileFor(root, given, job, path, beside = async () => []) {
  const story = await beforeOut.now(root, given, job);
  const me = await maker();
  const out = await leaving(root, story, me);
  if (signed(story, me).closed) throw Object.assign(new Error('closed'), { code: 'closed' });
  if (stuck(out).length) throw Object.assign(new Error('a way leads nowhere'), { code: 'story_open' });
  const { made, whole, of } = await packed(root, story, job, me, []);
  const more = await beside(made[0]);
  await writeZip(
    path,
    { ...whole, entries: [...whole.entries, ...more.map((one) => ({ ...one, name: `episode/${one.name}` }))] },
    job.stop.signal,
  );
  return of();
}
/** Of what a file of this one story would be made now. */
export const stateNow = async (root, story) => stateOfAll([await leaving(root, story, await maker())]);

async function make(root, given, job) {
  const story = await beforeOut.now(root, given, job);
  const me = await maker();
  const { all, alone } = await along(root, story);
  const { whole, of } = await packed(root, story, job, me, alone ? [] : all);
  if (job.for === 'phone') return answer(root, whole.entries);
  job.writing = true;
  const path = await place(root, whole.folder);
  await writeZip(path, whole, job.stop.signal);
  await keepNote(root, { file: path, of: await of() });
}
/** Why it did not work, in a code the window has words for, and the scene it is about. */
export function reason(error, story) {
  const code =
    error.code === 'ENOSPC' || error.errno === 'ENOSPC' || /No space left/i.test(error.message ?? '')
      ? 'disk_full'
      : error.name === 'MediaError' && error.source
      ? 'file_broken'
      : ['no_ffmpeg', 'no_wifi', 'story_open', 'closed', 'player_missing'].includes(error.code)
      ? error.code
      : 'other';
  const scene = error.source
    ? Object.keys(story.studio.clips).find((id) =>
        JSON.stringify(story.studio.clips[id]).includes(JSON.stringify(error.source).slice(1, -1)),
      )
    : null;
  return {
    code,
    ...(scene ? { scene, name: say(story, story.nodes[scene]?.title) || scene.toUpperCase() } : {}),
    detail: code === 'other' ? String(error.message ?? error).slice(0, 200) : '',
  };
}
const told = (job) =>
  job
    ? {
        for: job.for,
        state: job.state,
        done: job.done,
        of: job.of,
        seconds: job.seconds,
        writing: Boolean(job.writing),
        error: job.error ?? null,
      }
    : null;
const phone = (root) => {
  const one = phones.get(root);
  return one ? { address: one.server.address, squares: one.squares, seen: one.server.seen(), here: TEST } : null;
};

export async function closeShares() {
  for (const job of jobs.values()) job.stop.abort();
  await Promise.all([...phones.keys()].map(hangUp));
}

/** `story(root)`: the project's story as it stands, null when there is none. */
export function shareRoutes(studio, storyOf) {
  const rootOf = async (params) => (await studio.project(params.project)).path;
  const refused = (status, code) => ({ refused: { status, code, message: code } });
  const arrived = async (req, work) => {
    const part = join(tmpdir(), `pominis-import-${process.pid}-${randomInt(1e9)}.zip`);
    try {
      await pipeline(req, createWriteStream(part));
      return await work(part);
    } catch (error) {
      return refused(422, error instanceof OpenError ? error.code : /ENOSPC/.test(String(error.code)) ? 'disk_full' : 'damaged');
    } finally {
      await rm(part, { force: true });
    }
  };
  const file = async (root) => {
    const kept = await noteOf(root);
    const there = kept.file ? await stat(kept.file).catch(() => null) : null;
    return there ? { path: kept.file, bytes: there.size, at: there.mtimeMs, of: kept.of } : null;
  };
  return {
    'GET /projects/:project/share': async ({ params }) => {
      const root = await rootOf(params);
      const story = await storyOf(root);
      if (!story) return { story: false };
      const me = await maker();
      const out = await leaving(root, story, me);
      const wrong = stuck(out);
      const plan = await estimate({ root, story, me, keep: join(root, KEEP) });
      const { all, alone } = await along(root, story);
      for (const one of alone ? [] : all) {
        const more = await estimate({ root: one.root, story: one.story, me, keep: join(one.root, KEEP) });
        Object.assign(plan, { bytes: plan.bytes + more.bytes, seconds: plan.seconds + more.seconds });
      }
      const whose = signed(story, me);
      const [parent] = out.parents ?? [];
      const last = await file(root);
      return {
        story: true,
        ai: out.credits.ai ?? null,
        maker: {
          author: whose.author,
          remix: out.credits.remix !== false,
          tool: Boolean(out.credits.tool),
          url: out.url ?? '',
          own: whose.own,
          closed: whose.closed,
          from: parent ? { title: say(story, parent.title), author: parent.author ? say(story, parent.author) : '' } : null,
        },
        plan: { bytes: plan.bytes, seconds: plan.seconds, counts: plan.counts },
        missing: lacks(root, story, plan.left),
        stuck: wrong,
        same: wrong.length ? [] : hollow(out),
        next: all.map((one) => ({ title: say(one.story, one.story.episode.title), number: one.story.episode.number })),
        alone,
        languages: await tonguesOf(root, story).then(({ tongues }) =>
          languages(out).map((one) => ({
            ...one,
            old: Math.max(0, (tongues.find(({ tag }) => tag === one.tag)?.open ?? 0) - one.missing),
          })),
        ),
        file: last && {
          path: last.path,
          bytes: last.bytes,
          at: last.at,
          changed: last.of !== stateOfAll([out, ...(alone ? [] : all).map((one) => one.out)]),
        },
        reveal: !TEST,
        home: await homeOf(root),
        job: told(jobs.get(root)),
        phone: phone(root),
      };
    },
    'GET /projects/:project/share/now': async ({ params }) => {
      const root = await rootOf(params);
      const one = phones.get(root);
      if (one) one.heard = Date.now();
      return { job: told(jobs.get(root)), phone: phone(root) };
    },
    'POST /projects/:project/share/maker': async ({ req, params }) => {
      await rootOf(params);
      return keepMaker(await studio.readJson(req, 1024));
    },
    'POST /projects/:project/share/alone': async ({ req, params }) => {
      const { on } = await studio.readJson(req, 256);
      await keepNote(await rootOf(params), { alone: on === true });
      return {};
    },
    'POST /projects/:project/share/make': async ({ req, params }) => {
      const root = await rootOf(params);
      const { for: what } = await studio.readJson(req, 1024);
      const story = await storyOf(root);
      if (!story || !['file', 'phone'].includes(what)) return refused(409, 'no_story');
      const had = jobs.get(root);
      if (had?.state === 'making') return refused(409, 'busy');
      const job = { for: what, state: 'making', done: 0, of: 0, seconds: null, stop: new AbortController() };
      jobs.set(root, job);
      void make(root, story, job).then(
        () => {
          job.state = 'made';
        },
        (error) => {
          if (job.stop.signal.aborted) job.state = 'stopped';
          else {
            job.state = 'failed';
            job.error = reason(error, story);
            studio.log?.warn?.(`share: ${error.code ?? ''} ${error.message}`);
          }
        },
      );
      return { job: told(job) };
    },
    'POST /projects/:project/share/stop': async ({ params }) => {
      const job = jobs.get(await rootOf(params));
      if (job?.state === 'making') job.stop.abort();
      return {};
    },
    'POST /projects/:project/share/closed': async ({ params }) => {
      const root = await rootOf(params);
      const job = jobs.get(root);
      if (job?.state === 'making' && job.for === 'phone') job.stop.abort();
      await hangUp(root);
      return {};
    },
    'POST /projects/:project/share/reveal': async ({ params }) => {
      const last = await file(await rootOf(params));
      if (!last || TEST) return refused(409, 'no_finder');
      reveal(last.path);
      return {};
    },
    'GET /projects/:project/share/file': async ({ params, res }) => {
      const last = await file(await rootOf(params));
      if (!last) throw new studio.HttpError(404, 'no file yet');
      res.writeHead(200, {
        'content-type': 'application/zip',
        'content-length': last.bytes,
        'cache-control': 'no-store',
        'content-disposition': `attachment; filename="story.zip"; filename*=UTF-8''${encodeURIComponent(
          last.path.split('/').at(-1),
        ).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16)}`)}`,
      });
      await pipeline(createReadStream(last.path), res).catch(() => {});
    },
    'POST /import': async ({ req }) => {
      return arrived(
        req,
        async (part) =>
          (new URL(req.url, 'http://studio').searchParams.get('alone') ? null : await versionIn(part, storyOf)) ?? bringBack(part),
      );
    },
    'POST /projects/:project/take': async ({ req, params }) => {
      const root = await rootOf(params);
      return arrived(req, async (part) => {
        const said = await takeIn(part, root, storyOf);
        return said.wrong ? refused(409, said.wrong.code) : said;
      });
    },
  };
}

const MEDIA = 'assets/story/'; // where the files of a package lie in a project
/** By which `storyId` others know this story: its own, if it was made here. A story from before 23 December 2026 may have left under another one than it came with. */
const numbersOf = async (root, story, me) => {
  const came = story.x?.came;
  const mine = !came || [undefined, me.name].includes(came.author ?? came.by);
  return [
    mine || story.storyId !== came.storyId ? story.storyId : null,
    (await noteOf(root)).storyId,
    mine && !story.parents?.length ? came?.storyId : null,
  ].filter(Boolean);
};
/** Somebody's version of a story made here: { version: { project, title, by, ways, wrong } }; null when it is none, or brings no way of its own. */
export async function versionIn(path, storyOf, projects = listProjects) {
  const found = await openPackage(path);
  try {
    const { parents = [], storyId: own } = upgradeManifest(found.manifest);
    if (!parents.length) return null;
    const me = await maker();
    const made = [];
    for (const { id, path: root, missing } of await projects()) {
      if (missing) continue;
      const story = await storyOf(root).catch(() => null);
      if (!story) continue;
      const numbers = await numbersOf(root, story, me);
      if (numbers.includes(own) && !parents.some((parent) => parent.storyId === own)) continue; // the very story, on the same computer
      const storyId = numbers.find((one) => parents.some((parent) => parent.storyId === one));
      if (storyId) made.push({ id, story, storyId, at: parents.findLastIndex((parent) => parent.storyId === storyId) });
    }
    const [mine] = made.sort((a, b) => b.at - a.at);
    if (!mine) return null;
    const { by, ways, wrong } = newIn(mine, found.manifest, MEDIA, found.texts);
    return ways.length
      ? { version: { project: { id: mine.id }, title: say(mine.story, mine.story.episode.title), by, ways, wrong } }
      : null;
  } finally {
    await found.close();
  }
}
/** What is new in it comes into the story of this project: its files first, then the story, whole; the story as it was stays in the project's history. */
export async function takeIn(path, root, storyOf, aside = keepAside) {
  const found = await openPackage(path);
  try {
    const { parents = [] } = upgradeManifest(found.manifest);
    const story = await storyOf(root);
    const numbers = story ? await numbersOf(root, story, await maker()) : [];
    const storyId = numbers.find((one) => parents.some((parent) => parent.storyId === one));
    if (!storyId) return { wrong: { code: 'no_version' } };
    const said = takenIn({ storyId, story }, found.manifest, MEDIA, found.texts);
    if (said.wrong) return { wrong: said.wrong };
    if (!said.first) return { wrong: { code: 'there' } };
    await found.extract(join(root, MEDIA), said.files);
    const file = join(root, 'story/story.json');
    const before = await readFile(file, 'utf8');
    if (JSON.stringify(await storyOf(root)) !== JSON.stringify(story)) return { wrong: { code: 'busy' } };
    await aside(root, { 'story.json': before }, 'the story before an ending of somebody else was taken in');
    await writeAtomic(file, await textOf(root, said.story));
    return said.first;
  } finally {
    await found.close();
  }
}

/** So many episodes of one file become projects: it may come from anybody. */
const SERIES = 40;
/** A package as a new project: { project, title }; with several episodes in it a project for each, and the first one's is said. A file that is no story, or a broken one, leaves nothing behind. `from`: { author, url }, known of a file that does not say them itself. */
export async function bringBack(path, begin = createProject, which = 0, from = {}) {
  const found = await openPackage(path, which);
  try {
    const { manifest } = found;
    const [series, , own] = titles(manifest);
    const title = own || series;
    const opened = openStory(fromPackage(manifest, MEDIA, found.texts));
    if (!opened.ok) throw new OpenError('damaged', opened.findings[0].code);
    const story = { ...opened.story, x: { came: { ...from, ...cameFrom(manifest, opened.story) } } }; // the same story, with its `storyId`, until somebody else changes it
    const project = await begin(fileName(title));
    try {
      for (const [folder, files] of placesOf(manifest, MEDIA)) if (files.length) await found.extract(join(project.path, folder), files);
      await mkdir(join(project.path, 'story'), { recursive: true });
      await writeFile(join(project.path, 'story/story.json'), await textOf(project.path, story), { flag: 'wx' });
      if (!found.bare) await keepCame(project.path, MEDIA, found.text);
      await arrives(project.path, manifest, MEDIA);
      await remade(project.path, manifest, MEDIA);
      if (found.credits) await writeFile(join(project.path, CREDITS), found.credits);
    } catch (error) {
      await rm(project.path, { recursive: true, force: true });
      await forgetProject(project.id).catch(() => {});
      throw error;
    }
    for (let n = 1; !which && n <= Math.min(found.further ?? 0, SERIES); n += 1) await bringBack(path, begin, n, from).catch(() => {}); // a broken one behind it keeps nobody from this one
    return { project: { id: project.id }, title, ...(found.bare ? { bare: true } : {}) };
  } finally {
    await found.close();
  }
}
