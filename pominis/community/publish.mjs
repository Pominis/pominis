/**
 * A story from this Studio onto Pominis: packed as "Offline copy" packs it, sent as the page of the website sends one, looked at by the same
 * check there, published by the same words. So it is there what it would be if somebody had uploaded the file by hand.
 *
 * `.openfilm/share.json` keeps { work: { id, of } }: which story there it is, and of what it was made. Published again it is a new version of that one.
 *
 * The episode before one that comes out: since the next one was begun here its file says that it goes on, how, and in which series (episode.mjs). Until that
 * file is there, too, the two are two films there, and nobody comes from one to the other. So it is renewed with it, unless the person says no.
 */
import { randomInt } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BRAND } from '../brand.mjs';
import { KINDS, MOST_KINDS } from './genres.mjs';
import { smallSizes } from './small.mjs';
import { accountKey, ask } from '../../packages/openfilm/studio/server/community-share.mjs';
import { keepMaker, keepNote, maker, noteOf, signed } from '../../plugins/story/leave.mjs';
import { fileFor, reason, stateNow } from '../../plugins/story/share.mjs';
import { before, numberOf } from '../../plugins/story/episode.mjs';

const STORIES = '/v1/community/stories';
const AGES = ['all', '13', '16', '18'];
const jobs = new Map();
const codeOf = (error) => error?.extra?.code ?? error?.code ?? '';

/** All of this person's there, as they see them. */
const theirs = async (key, lang) => (key && (await ask('GET', `${STORIES}?lang=${lang}`, { key }).catch(() => null))?.works) || [];
/** The one story there; null: it has never been, or it is gone. */
async function there(root, key, lang, works) {
  const { work } = await noteOf(root);
  if (!work?.id || !key) return null;
  const mine = (works ?? (await theirs(key, lang))).find(({ id }) => id === work.id);
  return mine ? { ...mine, of: work.of } : null;
}
/** The episode before this one, as it stands there. */
async function former(root, works) {
  const one = await before(root);
  const { work } = one ? await noteOf(one.root) : {};
  return work && works.find(({ id }) => id === work.id);
}
const isOut = (work) => ['public', 'link'].includes(work?.state) && !work.held;
/** The episodes before this one that are out and have changed since: [{ root, story, number }], the nearest first. */
async function behind(root, works) {
  const all = [];
  const met = new Set([root]);
  for (let one = await before(root); one && !met.has(one.root); one = await before(one.root)) {
    met.add(one.root);
    const { work } = await noteOf(one.root);
    const mine = work && works.find(({ id }) => id === work.id);
    if (isOut(mine) && work.of !== (await stateNow(one.root, one.story)))
      all.push({ ...one, number: numberOf(one.story), state: mine.state });
  }
  return all;
}
/** What a story may cost there (`sell` of the website's own settings); null: nothing is sold, or nobody says. */
let selling = { at: 0, sell: null };
async function prices() {
  if (Date.now() - selling.at < 10 * 60_000) return selling.sell;
  const said = await ask('GET', '/v1/works/config', { timeoutMs: 6000 }).catch(() => null);
  if (said) selling = { at: Date.now(), sell: said.sell ?? null };
  return selling.sell;
}
const told = (job) =>
  job && {
    state: job.state,
    step: job.step,
    done: job.done,
    of: job.of,
    error: job.error ?? null,
    problems: job.problems ?? [],
    work: job.work ?? null,
    before: job.before ?? null,
  };

/** Whoever has typed no name here signs with the one of their account: what they make of somebody else's story is theirs, and says whose it was. True: it was set now. */
export async function sign(key) {
  if (!key || (await maker()).name) return false;
  const said = await ask('GET', '/v1/community/profile', { key }).catch(() => null);
  const name = said?.profile?.displayName || said?.profile?.name;
  if (!name) return false;
  await keepMaker({ name });
  return true;
}

export async function standing(root, story, lang) {
  const key = await accountKey();
  const signedNow = await sign(key);
  const job = jobs.get(root);
  const works = job?.state === 'making' ? [] : await theirs(key, lang);
  const work = await there(root, key, lang, works);
  const series = story.series?.id && !story.parents?.length ? story.series.id : null;
  return {
    signedIn: Boolean(key),
    signedNow,
    job: told(job),
    sell: key && !story.parents?.length ? await prices() : null,
    /* of an episode: which one it is, what its maker has said for all of them (null: nothing yet), and the earlier ones that are renewed with it */
    ...(series
      ? {
          series: {
            n: numberOf(story),
            terms: works.find((one) => one.series?.id === series && one.terms)?.terms ?? null,
            kind: (works.find((one) => one.series?.id === series && one.kind?.length) ?? (await former(root, works)))?.kind ?? [],
          },
          behind: (await behind(root, works)).map(({ number }) => number),
        }
      : {}),
    work: work && {
      ...{
        id: work.id,
        state: work.state,
        kind: work.kind,
        age: work.age,
        project: work.project === true,
        price: work.price ?? null,
        held: Boolean(work.held),
        page: `${BRAND.site}/w/${work.id}`,
      },
      changed: work.of !== (await stateNow(root, story)),
    },
  };
}
export const publishNow = (root) => told(jobs.get(root));
export const stopPublishing = (root) => jobs.get(root)?.stop.abort();

/** `how`: { kind, age, state, open, project, price | terms }, as the form of the website has them, without a price: it stays; `only`: these alone, the story there stays; `alone`: the episodes before it stay as they are. What it is called and its line are read from its file. */
export async function publish(root, story, how, lang) {
  if (jobs.get(root)?.state === 'making') return { refused: 'busy' };
  const key = await accountKey();
  if (!key) return { refused: 'sign-in' };
  const me = await maker();
  if (story.x?.came && !me.name) return { refused: 'name' };
  if (!signed(story, me).own) return { refused: 'theirs' };
  const kind = (Array.isArray(how.kind) ? how.kind : []).filter((one) => KINDS.includes(one)).slice(0, MOST_KINDS);
  const said = {
    kind,
    age: AGES.includes(how.age) ? how.age : '13',
    state: how.state === 'link' ? 'link' : 'public',
    ...(story.parents?.length ? {} : { open: how.open !== false, project: how.project === true }), // an ending to somebody else's story is changed where that story is
    ...(story.parents?.length || how[story.series ? 'terms' : 'price'] === undefined
      ? {}
      : story.series
      ? { terms: how.terms }
      : { price: how.price }), // looked at there
  };
  if (how.only) {
    const work = await there(root, key, lang);
    if (work)
      return ask('PATCH', `${STORIES}/${work.id}`, { key, body: said }).then(
        () => ({}),
        (error) => ({ refused: codeOf(error) || 'other' }),
      );
  }
  const job = { state: 'making', step: 'pack', done: 0, of: 0, stop: new AbortController() };
  jobs.set(root, job);
  /* between its check and its publishing: so a price that is said for the whole series finds the earlier ones in it */
  const earlier = async () => {
    for (const one of how.alone === true ? [] : await behind(root, await theirs(key, lang))) {
      Object.assign(job, { step: 'before', done: 0, of: 0, before: one.number });
      await send(one.root, one.story, null, key, { step: '', done: 0, of: 0, stop: job.stop }, lang);
    }
  };
  void send(root, story, said, key, job, lang, earlier).then(
    (work) => Object.assign(job, { state: 'made', work }),
    (error) => {
      if (job.stop.signal.aborted) job.state = 'stopped';
      else
        Object.assign(job, {
          state: 'failed',
          problems: error.problems ?? [],
          error: { ...reason(error, story), ...(codeOf(error) ? { said: codeOf(error) } : {}) },
        });
    },
  );
  return { job: told(job) };
}

async function send(root, story, said, key, job, lang, between = async () => {}) {
  const path = join(tmpdir(), `pominis-publish-${process.pid}-${randomInt(1e9)}.zip`);
  const { signal } = job.stop;
  try {
    const of = await fileFor(root, story, job, path, (made) => {
      job.step = 'small';
      return smallSizes(root, made, {
        signal,
        progress: (now) => Object.assign(job, now),
        log: (line) => console.error(`publishing: ${line}`),
      });
    });
    job.step = 'send';
    const form = await ask('POST', STORIES, { key, body: { bytes: (await stat(path)).size } });
    signal.throwIfAborted();
    const body = new FormData();
    for (const [name, value] of Object.entries(form.fields)) body.append(name, value);
    body.append('file', await openAsBlob(path), 'story.zip');
    const sent = await fetch(form.url, { method: 'POST', body, signal });
    if (!sent.ok) throw Object.assign(new Error(`the file did not arrive (${sent.status})`), { code: 'network' });
    job.step = 'check';
    const before = await there(root, key, lang);
    const { id } = await ask('POST', `${STORIES}/checks`, { key, body: { key: form.key, ...(before ? { work: before.id } : {}) } });
    const work = await seen(id, key, signal, lang);
    let late = null; // this one comes out all the same
    await between().catch((error) => {
      signal.throwIfAborted();
      late = Object.assign(error, { code: 'before', extra: undefined, problems: [] });
    });
    job.step = 'publish';
    if (said) await ask('PATCH', `${STORIES}/${work}`, { key, body: said });
    await keepNote(root, { work: { id: work, of } });
    if (late) throw late;
    return { id: work, state: said?.state ?? before.state };
  } finally {
    await rm(path, { force: true });
  }
}
/** Waits until the check has looked: the story there. What it finds is told in its own words. */
async function seen(id, key, signal, lang) {
  for (let turn = 0; turn < 600; turn += 1) {
    await new Promise((go) => setTimeout(go, 700));
    signal.throwIfAborted();
    const check = await ask('GET', `${STORIES}/checks/${id}?lang=${lang}`, { key });
    if (check.work) return check.work;
    if (check.problems?.length || check.not)
      throw Object.assign(new Error('the check found something'), { code: 'found', problems: check.problems ?? [] });
  }
  throw Object.assign(new Error('nobody has looked at it'), { code: 'network' });
}
