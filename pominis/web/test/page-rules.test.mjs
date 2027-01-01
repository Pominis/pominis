/** Every rule on OpenFilm's page holds, one after the other as the build lays them on, in a Studio with a community and an account as in one without: the second is what somebody has who builds this source as it is. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const LOOK = `
  import { readFileSync } from 'node:fs';
  const { RULES, holds, ruled } = await import('./pominis/page/rules.mjs');
  const texts = new Map();
  const gone = [];
  for (const rule of RULES) {
    const text = texts.get(rule.file) ?? readFileSync(rule.file, 'utf8');
    if (holds(text, rule)) texts.set(rule.file, ruled(text, rule));
    else gone.push(rule.file + ': ' + String(rule.from ?? rule.first).slice(0, 90));
  }
  console.log(JSON.stringify({ rules: RULES.length, gone }));`;
const ADDRESS = 'http://127.0.0.1:9';
for (const [what, env] of Object.entries({
  'as this source stands, without any address': {},
  'with a community, an account and a website': { POMINIS_SERVICE: ADDRESS, POMINIS_COMMUNITY: ADDRESS, POMINIS_SITE: ADDRESS },
}))
  test(`the rules on their page hold ${what}`, () => {
    const { POMINIS_SERVICE: _a, POMINIS_COMMUNITY: _b, POMINIS_SITE: _c, ...rest } = process.env;
    const said = execFileSync(process.execPath, ['--input-type=module', '-e', LOOK], {
      cwd: join(root),
      env: { ...rest, ...env },
      encoding: 'utf8',
    });
    const { rules, gone } = JSON.parse(said);
    assert.ok(rules > 100);
    assert.deepEqual(gone, []);
  });
