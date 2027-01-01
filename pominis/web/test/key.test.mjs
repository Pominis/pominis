/** One key for everything: tried at once, kept where OpenFilm keeps such keys, and what it writes with does not pay twice for what it has read.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { createRoster } from '../../../apps/desktop/src/agent-roster.mjs';
import { modelsJson } from '../../../apps/desktop/src/pi-config.mjs';
import { standIn } from '../../dev/stand-in/openrouter.mjs';

const own = mkdtempSync(join(tmpdir(), 'one-key-'));
let service;
let writer;
before(async () => {
  service = await standIn();
  process.env.OPENFILM_OPENROUTER_URL = `http://127.0.0.1:${service.port}`;
  writer = await import('../../money/writer.mjs');
});
after(() => {
  service.close();
  delete process.env.OPENFILM_OPENROUTER_URL;
  rmSync(own, { recursive: true, force: true });
});
const roster = () =>
  createRoster({
    dataDir: own,
    localAgents: async () => [],
    openSignIn: async () => ({ ok: false }),
    closeSessions: () => {},
    seal: (text) => Buffer.from(text),
    unseal: (data) => data.toString(),
    onChange: () => {},
  });
const config = (key) => {
  const { address, model, name, context } = writer.oneKey();
  return { name, format: 'chat', baseUrl: address, model, key, context, levels: ['auto', 'low', 'medium', 'high'], effort: 'auto' };
};

test('what a story costs to write is said in whole dollars, from the price of the model', () => {
  assert.deepEqual(writer.oneKey().story, [1, 3]);
  assert.deepEqual(writer.aStory({ input: 2, cached: 0.1, kept: 2.5, output: 10 }), [1, 1]);
});
test('a key is tried before it is kept: a wrong one, an empty account, a service that is away', async () => {
  const all = roster();
  assert.equal((await all.saveOwnModel(config('sk-or-wrong'))).code, 'key-refused');
  assert.equal(all.harness('byok'), null, 'nothing is kept');
  service.control({ poor: true });
  assert.match((await all.saveOwnModel(config('stand-in-key'))).error, /credit/i);
  service.control({ poor: false });
  assert.equal(all.harness('byok'), null);
  const at = process.env.OPENFILM_OPENROUTER_URL;
  process.env.OPENFILM_OPENROUTER_URL = 'http://127.0.0.1:9';
  assert.equal((await all.saveOwnModel({ ...config('stand-in-key'), baseUrl: writer.oneKey().address })).code, 'unreachable');
  process.env.OPENFILM_OPENROUTER_URL = at;
});
test('the right one makes a model that writes, and its conversation is kept at the service instead of being paid again with each step', async () => {
  const all = roster();
  const said = await all.saveOwnModel(config('stand-in-key'));
  assert.equal(said.ok, true, said.error);
  const { models } = all.harness('byok');
  assert.deepEqual([models[0].name, models[0].model, models[0].effort], ['Claude Opus 5.6', 'anthropic/claude-opus-5.6', 'auto']);
  const kept = (one) =>
    Object.values(modelsJson([one]).providers).flatMap((provider) => provider.models.map((model) => model.compat?.cacheControlFormat));
  assert.ok(kept(models[0]).every((format) => format === 'anthropic'));
  const real = { ...models[0], baseUrl: 'https://openrouter.ai/api/v1' };
  assert.ok(kept(real).every((format) => format === 'anthropic'));
  assert.ok(
    kept({ ...real, model: 'openai/gpt-6.3-astra' }).every((format) => format === undefined),
    'other makers do it by themselves',
  );
  assert.ok(
    kept({ ...real, baseUrl: 'https://example.com/v1' }).every((format) => format === undefined),
    'and another service is not asked',
  );
});
