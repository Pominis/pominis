/** Prices: only what a service has published, the dearest of its offers, rounded up; everything else is unknown. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { KNOWN, costOf, eachOf, forgetPrices, priceOf, readPrice, redrawOf, shown } from '../prices.mjs';

const image = (...pricing) => ({ data: { endpoints: pricing.map((rows) => ({ pricing: rows })) } });
test('a picture: by the picture or by its tokens, the dearest endpoint', () => {
  const each = (cost_usd, variant) => ({ billable: 'output_image', unit: 'image', cost_usd, variant });
  assert.equal(readPrice('image', 'x/y', image([each('0.02', '1k'), each('0.09', '4k')], [each('0.03')]), 'now').picture, 0.03);
  assert.equal(
    readPrice('image', 'google/gemini-nano-banana-2.1', image([{ billable: 'output_image', unit: 'token', cost_usd: '0.00003' }]), 'now')
      .picture,
    0.00003 * 1120,
  );
  assert.equal(
    readPrice('image', 'x/by-token', image([{ billable: 'output_image', unit: 'token', cost_usd: '0.00003' }]), 'now'),
    null,
    'nobody says how many tokens',
  );
  for (const odd of [null, {}, { data: { endpoints: [] } }, image([]), image([each('-1')]), image([each('free')])])
    assert.equal(readPrice('image', 'x/y', odd, 'now'), null);
});
test('a video: a second at 720p with sound', () => {
  const list = {
    data: [
      {
        id: 'a/b',
        pricing_skus: {
          duration_seconds_with_audio_720p: '0.10',
          duration_seconds_without_audio_720p: '0.05',
          duration_seconds_with_audio_1080p: '0.3',
        },
      },
      { id: 'c/d', pricing_skus: { cents_per_second_output: '7' } },
    ],
  };
  assert.equal(readPrice('video', 'a/b', list, 'now').second, 0.1);
  assert.equal(readPrice('video', 'c/d', list, 'now').second, 0.07);
  assert.equal(readPrice('video', 'e/f', list, 'now'), null);
  const tokens = {
    data: [
      {
        id: 'bytedance/seedance-2.0-fast',
        pricing_skus: { video_tokens: '0.0000056', video_tokens_without_audio: '0.0000056', video_tokens_with_video_input: '0.0000033' },
      },
      { id: 'x/y', pricing_skus: { video_tokens: '0.0000056' } },
    ],
  };
  assert.equal(
    Math.round(costOf(readPrice('video', 'bytedance/seedance-2.0-fast', tokens, 'now'), 'video', 4) * 100),
    48,
    'by its tokens, as ByteDance counts them',
  );
  assert.equal(readPrice('video', 'x/y', tokens, 'now'), null, 'how another counts them nobody has said');
  assert.equal(costOf({ second: 0.1 }, 'video', 5), 0.5);
  assert.equal(costOf(null, 'video', 5), null);
  assert.equal(costOf({ picture: 1 }, 'tts'), null);
});
test('what stands on a button: to the cent, a single thing up to the next one', () => {
  assert.deepEqual([0, 0.0336, 0.0672, 0.1344, 0.5, 64 * 0.0336, null].map(shown), [0, 0.04, 0.07, 0.13, 0.5, 2.15, null]);
  assert.equal(shown(KNOWN['google/gemini-nano-banana-2.1'].picture), 0.04);
});
test('the list of all video models is asked for once, whoever wants a price at that moment; when it cannot be read, the copy counts', async () => {
  let asked = 0;
  const server = createServer((req, res) => {
    asked += 1;
    setTimeout(() => {
      res.writeHead(asked > 1 ? 429 : 200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          data: [
            { id: 'a/b', pricing_skus: { duration_seconds_720p: '0.1' } },
            { id: 'google/gemini-omni-1.2-flash', pricing_skus: { duration_seconds_with_audio_720p: '0.07' } },
          ],
        }),
      );
    }, 50);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const was = process.env.OPENFILM_OPENROUTER_URL;
  process.env.OPENFILM_OPENROUTER_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    forgetPrices();
    const all = await Promise.all(
      ['a/b', 'google/gemini-omni-1.2-flash', 'c/d', 'e/f'].map((model) => priceOf({ id: 'openrouter' }, 'video', model)),
    );
    assert.deepEqual(
      all.map((one) => one?.second ?? null),
      [0.1, 0.07, null, null],
    );
    assert.equal(asked, 1);
    forgetPrices();
    assert.equal((await priceOf({ id: 'openrouter' }, 'video', 'google/gemini-omni-1.2-flash')).second, 0.069504);
  } finally {
    server.close();
    if (was === undefined) delete process.env.OPENFILM_OPENROUTER_URL;
    else process.env.OPENFILM_OPENROUTER_URL = was;
    forgetPrices();
  }
});

test('a face drawn from a picture is billed as a picture of the model for faces, whatever draws the scenes', () => {
  const credits = (picture, look) => ({ currency: 'credits', picture, ...(look ? { look } : {}) });
  const service = { price: credits(11, 8), scenes: { price: credits(2) } };
  assert.deepEqual([eachOf(service, true), eachOf(service, false), redrawOf(service)], [8, 2, 11]);
  assert.equal(redrawOf(null), null);
});
