/** What stands on a button is what our server takes, or more (../prices.mjs, ../shots.mjs, ../../../plugins/story/writing/ask.mjs). */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

const PRICES = {
  video: {
    'heygen/heygen-video-1': {
      sizes: {
        '480p': { second: { credits: 4 }, referred: { credits: 5 } },
        '768p': { second: { credits: 7 }, referred: { credits: 10 } },
      },
      reference: { credits: 8 },
    },
  },
  words: { 'deepseek/deepseek-v4.1-flash-1214': { input: { credits: 75 }, cached: { credits: 1.5 }, output: { credits: 300 } } },
  tts: { 'google/gemini-3.8-flash-tts': { second: { credits: 0.045 }, character: { credits: 0.0000333 } } },
};
const service = createServer((_req, res) => res.end(JSON.stringify(PRICES)));
let account;
let prices;
let sound;
before(async () => {
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  process.env.OPENFILM_API_URL = `http://127.0.0.1:${service.address().port}`;
  account = await import('../account.mjs');
  prices = await import('../prices.mjs');
  sound = await import('../sound.mjs');
});
after(() => service.close());

test('a film from a picture and a recording: its seconds and the picture beside the recording, 58 and not 50', async () => {
  const { asked } = await import('../shots.mjs');
  const price = await account.creditsFor('video', 'heygen/heygen-video-1');
  assert.equal(prices.costOf(asked(price, true), 'video', 5), 58);
  assert.equal(prices.costOf(asked(price, false), 'video', 5), 35);
});
test('a voice is reckoned slowly spoken: twenty lines cost no more than was said', async () => {
  const price = await account.creditsFor('tts', 'google/gemini-3.8-flash-tts');
  const services = { tts: { provider: { id: 'openfilm', name: 'Pominis' }, model: { id: 'x' }, price } };
  const lines = Array.from({ length: 20 }, () => ({ kind: 'tts', seconds: 3, signs: 40 }));
  assert.ok(sound.sumOf(lines, services, 'credits').sum >= 20 * 3 * 1.3 * 0.045);
});
test('a writer: the first scene of 7,000 tokens read and 2,500 written costs 7.3 credits, and 5 was said', async () => {
  const { WRITERS, priceOf } = await import('../../../plugins/story/writing/ask.mjs');
  const words = { 'google/gemini-4-hydrogen': { input: { credits: 375 }, output: { credits: 1875 } } };
  const quick = WRITERS.find((one) => one.id === 'quick');
  assert.ok(priceOf(quick, words, quick.first) >= (7000 * 375 + 2500 * 1875) / 1e6);
  assert.ok(priceOf(quick, words, quick, 20) > 1.8 * priceOf(quick, words, quick, 10), 'twice as many scenes');
});
test('"Make the first scene" agrees to the voices, and says what their lines cost before: 11, and 10 was said', () => {
  const line = { state: 'missing', who: 'Rosa', scene: 's1', language: 'en', out: 's1-1', seconds: 3, words: 'When is he back?' };
  const at = {
    people: [{ name: 'Rosa', voices: { en: { id: 'v', via: 'openfilm', agreed: false } }, samples: {} }],
    lines: [line],
    pieces: [],
  };
  const of = (more) => sound.wantedSounds(at, 'sample', { first: 's1', services: { tts: {} }, ...more }).length;
  assert.deepEqual([of({}), of({ agree: true })], [0, 1]);
  at.people[0].voices = {};
  assert.equal(of({ agree: true }), 1, 'also before a voice was found for somebody');
});
test('who thinks long has room for a whole answer: an outline was cut off in the middle of a thought at 17,871 tokens, and 3 credits had been said', async () => {
  const { turnMost } = await import('../turns.mjs');
  const most = await turnMost('outline');
  assert.ok(most * 1e6 >= 32_000 * 300, `${most}`);
});
