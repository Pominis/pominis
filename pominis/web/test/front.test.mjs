/** What the first page has of the website (../../community/front.mjs): its films, which of them may be taken, and their silent seconds passed on in parts.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test, { after, before } from 'node:test';

const FILM = Buffer.from(Array.from({ length: 1000 }, (_, n) => n % 251));
let site;
let studio;
let at;
const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)));
before(async () => {
  site = createServer((req, res) => {
    if (req.url.endsWith('.mp4')) {
      const [, from, to] = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '') ?? [];
      const part = from === undefined ? FILM : FILM.subarray(Number(from), Number(to || FILM.length - 1) + 1);
      const range = from === undefined ? {} : { 'content-range': `bytes ${from}-${Number(from) + part.length - 1}/${FILM.length}` };
      res.writeHead(from === undefined ? 200 : 206, { 'content-type': 'video/mp4', 'content-length': part.length, ...range });
      return res.end(part);
    }
    if (req.url.startsWith('/v1/works/'))
      return res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ fronts: req.url.includes('later01') ? { film: `${here}/later01.mp4` } : {} }));
    if (req.url.endsWith('.html')) return res.writeHead(200, { 'content-type': 'text/html' }).end('<p>');
    const film = (id, more) => ({
      id,
      title: id,
      tells: 'film',
      fronts: { wide: `${here}/${id}.webp`, film: `${here}/${id}.mp4` },
      ...more,
    });
    res.writeHead(200, { 'content-type': 'application/json' }).end(
      JSON.stringify({
        works: [
          film('closed1', { title: 'HELL GRIND 1: One Night’s Work', series: { title: 'HELL GRIND' } }),
          film('openonly', { title: 'NIGHT: Till Morning', open: true, project: false }),
          film('given01', { title: '关灯：第一夜', open: true, project: true }),
          film('nofilm1', { fronts: { wide: `${here}/n.webp` } }),
          film('strange', { fronts: { wide: `${here}/s.webp`, film: `${here}/s.html` } }),
          film('voices1', { tells: 'voices' }),
        ],
      }),
    );
  });
  const here = await listen(site);
  process.env.POMINIS_COMMUNITY = here;
  const { frontRoute } = await import('../../community/front.mjs');
  studio = createServer((req, res) => {
    const url = new URL(req.url, 'http://studio');
    frontRoute(req, res, url.pathname.slice(1).split('/'), url).catch((error) => res.writeHead(error.status ?? 500).end(error.message));
  });
  at = await listen(studio);
});
after(() => (site.close(), studio.close()));

test('a clip is there before anybody has read the front page, whole and in parts', async () => {
  const whole = await fetch(`${at}/clip/given01`);
  assert.deepEqual([whole.status, whole.headers.get('content-type')], [200, 'video/mp4']);
  assert.deepEqual(Buffer.from(await whole.arrayBuffer()), FILM);
  const part = await fetch(`${at}/clip/given01`, { headers: { range: 'bytes=10-19' } });
  assert.deepEqual([part.status, part.headers.get('content-range')], [206, 'bytes 10-19/1000']);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), FILM.subarray(10, 20));
});
test('the clip of a film that is not on the front page is found by its own page; one without has none', async () => {
  const one = await fetch(`${at}/clip/later01`);
  assert.deepEqual([one.status, Buffer.from(await one.arrayBuffer()).length], [200, FILM.length]);
  assert.equal((await fetch(`${at}/clip/without1`)).status, 404);
});
test('films alone, each by its short name, and whether its project may be taken: to be open for a remix is not enough', async () => {
  const { films } = await (await fetch(`${at}/front?lang=zh`)).json();
  assert.deepEqual(
    films.map(({ id, name, clip, project }) => [id, name, clip, project]),
    [
      ['closed1', 'HELL GRIND', '/api/pominis/clip/closed1?closed1.mp4', false],
      ['openonly', 'NIGHT', '/api/pominis/clip/openonly?openonly.mp4', false],
      ['given01', '关灯', '/api/pominis/clip/given01?given01.mp4', true],
      ['nofilm1', 'nofilm1', null, false],
      ['strange', 'strange', '/api/pominis/clip/strange?s.html', false],
    ],
  );
});
test('what is no film, or nobody has, is not passed on', async () => {
  for (const id of ['strange', 'nofilm1', 'nobody1']) assert.equal((await fetch(`${at}/clip/${id}`)).status, 404, id);
});
