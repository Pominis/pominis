/** A story goes onto Pominis from here: with its price, and with the episode before it (../../community/publish.mjs).   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before, beforeEach } from 'node:test';

const SELL = { least: 50, most: 5000, episodes: [30, 50, 80, 100], usual: 50, tips: [100], fee: 9, share: 80 };
/** What is there, and what was asked of it, in its order. */
let works = [];
let asked = [];
let refuses = null;
/** A work whose file the check does not take. */
let faulty = null;
const service = createServer(async (req, res) => {
  const parts = [];
  for await (const part of req) parts.push(part);
  const { pathname } = new URL(req.url, 'http://x');
  const say = (value, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  const said = () => JSON.parse(Buffer.concat(parts).toString() || '{}');
  if (pathname === '/v1/works/config') return say({ enabled: true, sell: SELL });
  if (pathname === '/v1/community/profile') return say({ profile: { displayName: '阿禾' } });
  if (pathname === '/v1/community/stories' && req.method === 'GET') return say({ works });
  if (pathname === '/v1/community/stories')
    return say({ url: `http://127.0.0.1:${service.address().port}/file`, fields: { a: 'b' }, key: 'k' });
  if (pathname === '/file') return res.writeHead(204).end();
  if (pathname === '/v1/community/stories/checks') {
    const { work } = said();
    asked.push(`file ${work ?? 'new'}`);
    if (!work) works.push({ id: `w${works.length + 1}`, state: 'draft', kind: [], price: null, terms: null });
    return say({ id: work ?? works.at(-1).id });
  }
  if (pathname.startsWith('/v1/community/stories/checks/')) {
    const work = pathname.split('/').at(-1);
    return say(work === faulty ? { problems: [{ title: 'x', text: 'y' }] } : { work });
  }
  const work = works.find(({ id }) => id === pathname.split('/').at(-1));
  if (req.method === 'PATCH' && work) {
    if (refuses) return say({ error: refuses, message: 'no' }, 403);
    asked.push([work.id, said()]);
    return say(Object.assign(work, said()));
  }
  return say({ error: 'not_found' }, 404);
});
let box;
let publishing;
let episode;
let projects;
let core;
const STORY = 'story/story.json';
before(async () => {
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  box = await mkdtemp(join(tmpdir(), 'publish-'));
  Object.assign(process.env, {
    OPENFILM_HOME: join(box, 'settings'),
    OPENFILM_LIBRARY: join(box, 'projects'),
    OPENFILM_API_URL: `http://127.0.0.1:${service.address().port}`,
    OPENFILM_API_KEY: 'ofk_of_nobody',
  });
  process.env.POMINIS_SERVICE = process.env.OPENFILM_API_URL;
  process.env.POMINIS_COMMUNITY = process.env.OPENFILM_API_URL;
  projects = await import('../../../packages/openfilm/studio/server/projects.mjs');
  episode = await import('../../../plugins/story/episode.mjs');
  core = await import('../../../plugins/story/core.mjs');
  publishing = await import('../../community/publish.mjs');
});
after(async () => {
  service.close();
  await rm(box, { recursive: true, force: true });
});
beforeEach(() => {
  works = [];
  asked = [];
  refuses = null;
  faulty = null;
});
const read = async (root) => core.openStory(JSON.parse(await readFile(join(root, STORY), 'utf8'))).story;
const write = async (root, story) => {
  await mkdir(join(root, 'story'), { recursive: true });
  await writeFile(join(root, STORY), JSON.stringify(story));
};
let n = 0;
const story = (title) => ({
  format: 'interactive-story',
  formatVersion: 1,
  storyId: `publishtest${(n += 1)}`,
  episode: { title, aspect: '9:16', synopsis: '有人敲门。' },
  languages: { default: 'zh-CN' },
  start: 's1',
  nodes: { s1: { kind: 'scene', title: '走廊', text: '（三下敲门声。）', next: 'e1' }, e1: { kind: 'ending', title: '明年' } },
});
const HOW = { kind: ['mystery'], age: '13', state: 'public', open: true, project: false };
/** Until it is made, or has failed. */
const sent = async (root, how) => {
  const said = await publishing.publish(root, await read(root), { ...HOW, ...how }, 'zh');
  if (said.refused) return said;
  for (let turn = 0; turn < 400; turn += 1) {
    const job = publishing.publishNow(root);
    if (job.state !== 'making') return job;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error('it is never made');
};
const standing = async (root) => publishing.standing(root, await read(root), 'zh');

test('a film gets the price that was said with it, says what may be asked, and one that was not said is not sent', async () => {
  const { path: root } = await projects.createProject('门');
  await write(root, story('门'));
  const before = await standing(root);
  assert.deepEqual(before.sell, SELL);
  assert.equal(before.series, undefined);
  assert.equal((await sent(root, { price: 150, terms: { free: 1, price: 50 } })).state, 'made');
  assert.deepEqual(asked, ['file new', ['w1', { ...HOW, price: 150 }]]);
  assert.equal((await standing(root)).work.price, 150);
  asked = [];
  assert.deepEqual(await publishing.publish(root, await read(root), { ...HOW, only: true, kind: ['love'] }, 'zh'), {});
  assert.deepEqual(asked, [['w1', { ...HOW, kind: ['love'] }]]);
  refuses = 'priced';
  assert.deepEqual(await publishing.publish(root, await read(root), { ...HOW, only: true, project: true }, 'zh'), { refused: 'priced' });
});

test('the second episode: the price of its series, the genre of the first, and the first one goes along, whose file knows only now that the story goes on', async () => {
  const { path: one } = await projects.createProject('潮');
  await write(one, story('潮'));
  assert.equal((await sent(one)).state, 'made');
  const put = async (operations) => {
    const done = core.applyOps(await read(one), operations);
    assert.ok(done.ok, JSON.stringify(done.error));
    await write(one, done.story);
  };
  const made = await episode.nextEpisode(one, await read(one), '', put);
  const { path: two } = (await projects.listProjects()).find(({ id }) => id === made.project.id);
  const { series } = await read(one);
  await write(two, { ...story('潮'), storyId: 'publishsecond', series, episode: { ...story('潮').episode, number: 2 } });
  assert.deepEqual((await standing(two)).series, { n: 2, terms: null, kind: ['mystery'] }); // the first one is not in the series there yet
  works[0] = { ...works[0], series: { id: series.id }, terms: { free: 1, price: 80 } };
  const now = await standing(two);
  assert.deepEqual([now.series, now.behind, now.work], [{ n: 2, terms: { free: 1, price: 80 }, kind: ['mystery'] }, [1], null]);
  asked = [];
  const terms = { free: 1, price: 50 };
  assert.equal((await sent(two, { terms, price: 999 })).state, 'made');
  assert.deepEqual(asked, ['file new', 'file w1', ['w2', { ...HOW, terms }]]); // nothing is said of the first one: what its maker has said there stays
  assert.deepEqual((await standing(two)).behind, []);
  assert.equal((await standing(one)).work.changed, false);
});

test('the first one stays as it is when somebody wants that; what goes wrong with it is not said of the second, which is out', async () => {
  const { path: one } = await projects.createProject('灯');
  await write(one, story('灯'));
  await sent(one);
  const put = async (operations) => write(one, core.applyOps(await read(one), operations).story);
  const made = await episode.nextEpisode(one, await read(one), '', put);
  const { path: two } = (await projects.listProjects()).find(({ id }) => id === made.project.id);
  const { series } = await read(one);
  await write(two, { ...story('灯'), storyId: 'publishthird', series, episode: { ...story('灯').episode, number: 2 } });
  asked = [];
  assert.equal((await sent(two, { alone: true })).state, 'made');
  assert.deepEqual(
    asked.map((one) => (typeof one === 'string' ? one : one[0])),
    ['file new', 'w2'],
  );
  assert.deepEqual((await standing(two)).behind, [1]);
  faulty = 'w1';
  const job = await sent(two);
  assert.deepEqual([job.state, job.error.said, works[1].state], ['failed', 'before', 'public']);
});
