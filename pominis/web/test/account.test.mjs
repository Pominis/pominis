/** The account's side of money and of the community, without a server: how credits are said, what a price is, what is never sent. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { coins, lacking, nextTakes, paidIn } from '../../../plugins/story/coins.mjs';

test('credits are whole and said in words; what was paid in two ways stands side by side', () => {
  assert.equal(coins(11, 'credits'), '11 credits');
  assert.equal(coins(1, 'credits'), '1 credit');
  assert.equal(coins(1240.2, 'credits', 'zh-CN'), '1,241 积分');
  assert.equal(coins(1, 'credits', 'es'), '1 crédito');
  assert.equal(coins(2.951, 'USD'), '$2.95');
  assert.equal(paidIn({ sum: 33, currency: 'credits', more: [{ sum: 0.5, currency: 'USD' }] }), '33 credits + $0.50');
  assert.equal(paidIn({ sum: 0, currency: 'credits' }), '0 credits');
});

test('what is missing is counted in whole credits; left to the AI, only the very next thing is held against the purse, never all that is to come', () => {
  assert.deepEqual(
    [lacking(112, 107), lacking(6, 1), lacking(5, 5), lacking(3, 40), lacking(null, 0), lacking(8, null)],
    [5, 5, 0, 0, 0, 0],
  );
  const turns = { outline: 25, write: 60, plans: 20, look: 15 };
  const all = { currency: 'credits', amount: 120, count: 40, voices: 10, music: 0, sounds: 0, blocked: null };
  const at = (now, more = {}) => nextTakes({ now, turns, pictures: { run: null, offers: {}, ...more } });
  assert.deepEqual(
    [at('outline'), at('story'), at('looks'), at(null)],
    [25, 60, 20, 15],
    'half an answer is of no use: all that is said for the step',
  );
  assert.equal(at('all', { offers: { all } }), 2.4, 'one of fifty, not the 120 of all of them');
  assert.equal(at('all', { offers: { all: { ...all, blocked: 'plans' } } }), 20, 'they are planned first');
  const run = { state: 'stopped', left: 2, rest: 6, currency: 'credits' };
  assert.equal(at('all', { run, offers: { all } }), 3, 'one more of the two that are left');
  assert.equal(lacking(at('all', { run }), 1), 2);
  assert.equal(at('all', { run: { ...run, currency: 'USD' } }), null, 'a key of one’s own is nobody’s credits');
  assert.equal(nextTakes({ now: 'all', pictures: null, turns: undefined }), null);
});
test('a price is what our server says, with the maker’s own beside it; without a word from it there is none', async () => {
  const asked = [];
  const list = {
    image: { 'openai/gpt-image-2.6-sunburst': { picture: { credits: 11, usd: 0.054 } } },
    video: {
      'google/gemini-omni-1.2-flash': {
        sizes: { '360p': { second: { credits: 4.7, usd: 0.023 } }, '720p': { second: { credits: 13.9, usd: 0.0695 } } },
      },
    },
  };
  const server = createServer((req, res) => {
    asked.push(`${req.method} ${req.url} ${req.headers.authorization ?? 'no key'}`);
    res.end(JSON.stringify(list));
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  process.env.OPENFILM_API_URL = `http://127.0.0.1:${server.address().port}`;
  const { creditsFor, forgetAccountPrices } = await import('../../money/account.mjs');
  forgetAccountPrices();
  const picture = await creditsFor('image', 'openrouter/openai/gpt-image-2.6-sunburst');
  assert.deepEqual([picture.currency, picture.picture, picture.maker.picture], ['credits', 11, 0.054]);
  assert.equal((await creditsFor('video', 'google/gemini-omni-1.2-flash')).second, 13.9);
  assert.equal(await creditsFor('image', 'openrouter/somebody/else'), null);
  assert.deepEqual(asked, ['GET /v1/media/prices no key']);
  await new Promise((go) => server.close(go));
});

test('what the page of a film looks for beside it a story has not, and that is said without an error; without a community nothing is answered here', () => {
  const quiet = new URL('../quiet.mjs', import.meta.url).href;
  const ask = (community) =>
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `await import(${JSON.stringify(quiet)});
        const server = (await import('node:http')).createServer((req, res) => { res.statusCode = 502; res.end('theirs'); });
        await new Promise((go) => server.listen(0, '127.0.0.1', go));
        for (const what of ['kept', 'readme?lang=zh-CN', 'video', 'files/a.png']) {
          const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/examples/mira.wabc/' + what);
          console.log(res.status, await res.text());
        }
        process.exit(0);`,
      ],
      { env: { ...process.env, POMINIS_COMMUNITY: community, OPENFILM_LIBRARY_URL: 'http://127.0.0.1:9' }, encoding: 'utf8' },
    )
      .trim()
      .split('\n');
  assert.deepEqual(ask('http://127.0.0.1:9'), ['200 {"kept":[]}', '200 {"readme":null,"languages":[]}', '200 {"path":null}', '502 theirs']);
  assert.deepEqual(new Set(ask('')), new Set(['502 theirs']));
});
