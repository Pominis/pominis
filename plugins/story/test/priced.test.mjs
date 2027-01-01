/** No press has the assistant work without a price on it: whatever says a sentence in the chat hands on what stood on the button (../src/turns.ts). */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const SRC = new URL('../src/', import.meta.url);
/** Said in one's own words in a field, without a button: it costs what a message costs, which stands beside the arrow. */
const TYPED = [/^voices\.tsx: .*say\.sayVoice\(/, /^faces\.ts: .*said\.say/];
/** The whole call, over several lines too. */
function calls(text) {
  const found = [];
  for (let at = text.indexOf('sayInChat('); at >= 0; at = text.indexOf('sayInChat(', at + 1)) {
    let deep = 0;
    let to = at + 'sayInChat'.length;
    do {
      if ('([{'.includes(text[to])) deep += 1;
      if (')]}'.includes(text[to])) deep -= 1;
      to += 1;
    } while (deep);
    found.push(text.slice(at, to).replace(/\s+/g, ' '));
  }
  return found;
}
const all = readdirSync(SRC)
  .filter((name) => /\.tsx?$/.test(name) && name !== 'turns.ts')
  .flatMap((name) => calls(readFileSync(new URL(name, SRC), 'utf8')).map((call) => `${name}: ${call}`));

test('every press that says something in the chat says what it costs', () => {
  assert.ok(all.length > 8, `${all.length} calls`);
  const without = all.filter((one) => !/\b(most|hand|again)\b|parts\(left\)/.test(one) && !TYPED.some((typed) => typed.test(one)));
  assert.deepEqual(without, []);
});
test('every step the Studio begins gives its turn the whole sum of its button, and says what it is asked for', () => {
  const steps = all.filter((one) => /say\.say(?:Agree|Plans|Write|DrawThis)\b|sayInChat\(text\b/.test(one));
  assert.ok(steps.length > 6, `${steps.length} steps`);
  const bare = steps.filter((one) => !/\bgoal\b/.test(one) && !/say\.sayGoOn/.test(one) && !/turns\?\.whatif/.test(one));
  assert.deepEqual(bare, []);
  assert.deepEqual(
    steps.filter((one) => /\bparts\b|\.people\b/.test(one)),
    [],
    'none of them a part of it',
  );
  /* whoever writes beside the assistant goes by the same number and the same sum */
  for (const [name, sum] of [
    ['making.tsx', 'sum'],
    ['outline.tsx', 'most'],
  ]) {
    const text = readFileSync(new URL(name, SRC), 'utf8').replace(/\s+/g, ' ');
    assert.match(text, new RegExp(`const turn = onePress\\(${sum}\\)`), name);
    assert.match(text, /story\/write`, \{ writer: one\.id, turn \}|at\("write"\), \{ writer: writer\.id, turn \}/, name);
    assert.match(text, new RegExp(`most(?:: ${sum})?, turn: turn\\.id`), name);
  }
});
test('nothing speaks to the chat past it', () => {
  const past = readdirSync(SRC)
    .filter((name) => /\.tsx?$/.test(name) && name !== 'turns.ts')
    .filter((name) => /["']pominis:say["']/.test(readFileSync(new URL(name, SRC), 'utf8')));
  assert.deepEqual(past, []);
});
test('no price is written with a dollar sign of its own', () => {
  for (const name of ['makingWords.ts', 'words/es.ts', 'words/ja.ts', 'words/ko.ts'])
    assert.doesNotMatch(readFileSync(new URL(name, SRC), 'utf8'), /\$\$\{/, name); // "$1.00" stood for a voice of one credit
});
