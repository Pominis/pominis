#!/usr/bin/env node
/**
 * Asks a player or a checker of yours, in any language, every question of these fixtures, and says where its answers differ:
 *
 *     node fixtures/run.mjs [--show] <your program and its arguments>
 *
 * It starts the program once, writes one question a line into it, as JSON, and reads one answer a line, as JSON. What it does not do, it leaves
 * out of its answer: `{}` is an answer, too. README.md beside this file has the questions. `--show`: every difference, not only the first ones.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual } from 'node:util';

const read = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, import.meta.url), 'utf8'));
const HEAD = {
  format: 'interactive-story',
  formatVersion: 1,
  episode: { title: 'T', aspect: '9:16' },
  languages: { default: 'en' },
};
const PATIENCE = 20; // seconds for one answer

/** What is asked: { part, name, ask, want: { field: value } }. */
export function questions() {
  const all = [];
  for (const { name, story: given, limit, findings, weighs, seconds, plays, ...media } of [
    ...read('cases').cases,
    ...read('stories').cases,
  ]) {
    const story = { ...HEAD, ...given };
    all.push({ part: 'check', name, ask: { ask: 'check', story, limit, seconds }, want: { findings, weighs } });
    for (const { about, input, handed, known, language, auto, last, ...want } of plays) {
      const { pictures, moving, stays, sounds, voices } = media;
      const later = input.some((one) => ['back', 'again', 'resume', 'previous', 'seek'].some((what) => what in one));
      all.push({
        part: later ? 'later' : 'rules',
        name: about ? `${name}: ${about}` : name,
        ask: { ask: 'play', story, seconds, pictures, moving, stays, sounds, voices, handed, known, language, auto, input },
        want: { ...want, last },
      });
    }
  }
  const { story, cases } = read('shape');
  for (const { name, changes, findings, draft, bytes } of cases)
    all.push({
      part: 'check',
      name,
      ask: { ask: 'check', story: changed(story, changes), published: !draft, bytes },
      want: { findings },
    });
  for (const { name, language, text, said, guessed } of read('speakers').cases)
    for (const one of [said, guessed])
      if (one)
        all.push({
          part: 'words',
          name: `${name}${one === said ? '' : ', guessed'}`,
          ask: { ask: 'lines', language, text, people: one.people },
          want: { lines: one.lines, unknown: one.unknown },
        });
  const readers = read('readers');
  for (const what of ['story', 'text', 'captions'])
    for (const { name, gets, ...ask } of readers[what])
      all.push({ part: 'words', name: `which language, ${what}: ${name}`, ask: { ask: `language of ${what}`, ...ask }, want: { gets } });
  return all;
}
/** JSON Patch, as far as shape.json uses it. */
function changed(doc, steps) {
  const root = { doc: structuredClone(doc) };
  for (const { op, path, value } of steps) {
    const parts = ['doc', ...path.split('/').slice(1)].map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
    const last = parts.pop();
    const parent = parts.reduce((at, part) => at[part], root);
    if (Array.isArray(parent))
      parent.splice(last === '-' ? parent.length : Number(last), op === 'add' ? 0 : 1, ...(op === 'remove' ? [] : [value]));
    else if (op === 'remove') delete parent[last];
    else parent[last] = structuredClone(value);
  }
  return root.doc;
}

const TIMED = ['events', 'shows', 'sounds', 'moves', 'last']; // rows that begin with a time, and end with one in thousandths of a second
/** A tenth of a second does not matter; everything else does. */
export function agrees(field, got, want) {
  if (!TIMED.includes(field)) return isDeepStrictEqual(got, want);
  const [a, b] = field === 'last' ? [[got], [want]] : [got, want];
  const near = (x, y, slack) => typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) <= slack;
  return (
    Array.isArray(a) &&
    a.length === b.length &&
    b.every(
      (row, n) =>
        Array.isArray(a[n]) &&
        a[n].length === row.length &&
        row.every((value, at) => near(a[n][at], value, at ? 100 : 0.1) || isDeepStrictEqual(a[n][at], value)),
    )
  );
}

const PARTS = {
  rules: ['how a story runs (sections 3 to 5)', 'must'],
  words: ['who speaks, which language (sections 2 and 3)', 'must'],
  later: ['going back, another day (section 4)', 'may'],
  check: ['checking (section 7)', 'may'],
};
const NEEDED = { rules: ['events', 'last'], words: ['lines', 'gets'] }; // what a player has to answer; everything else it may leave out

/** Asks `command` everything; gives { parts: { rules: { right, wrong, left } … }, wrong: [{ part, name, field, got, want }] }. */
export async function ask([program, ...words], say = () => {}) {
  const child = spawn(program, words, { stdio: ['pipe', 'pipe', 'inherit'] });
  let failed = null;
  child.on('error', (error) => (failed = error.message));
  child.stdin.on('error', () => {});
  const answers = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const parts = Object.fromEntries(Object.keys(PARTS).map((part) => [part, { right: 0, wrong: 0, left: 0 }]));
  const wrong = [];
  try {
    for (const { part, name, ask, want } of questions()) {
      child.stdin.write(`${JSON.stringify(ask)}\n`);
      let late;
      const { value, done } = await Promise.race([
        answers.next(),
        new Promise((go) => (late = setTimeout(() => go({ value: null }), PATIENCE * 1000))),
      ]);
      clearTimeout(late);
      if (done || value === null)
        throw new Error(failed ?? `${done ? 'the program has ended' : `no answer in ${PATIENCE} seconds`}, at “${name}”`);
      let got;
      try {
        got = JSON.parse(value);
      } catch {
        throw new Error(`this answer is no JSON, at “${name}”: ${value.slice(0, 200)}`);
      }
      if (want.last) got = { ...got, ...(got.events && { last: got.events.at(-1) }) };
      const fields = Object.keys(want).filter((field) => want[field] !== undefined);
      const bad = fields.filter((field) => got[field] !== undefined && !agrees(field, got[field], want[field]));
      const left = fields.filter((field) => got[field] === undefined);
      for (const field of bad) wrong.push({ part, name, field, got: got[field], want: want[field] });
      const missing = left.some((field) => !NEEDED[part] || NEEDED[part].includes(field));
      parts[part][bad.length ? 'wrong' : missing ? 'left' : 'right'] += 1;
      say(name);
    }
  } finally {
    child.kill();
  }
  return { parts, wrong };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').at(-1))) {
  const words = process.argv.slice(2);
  const all = words[0] === '--show' && words.shift();
  if (!words.length) {
    console.log('node fixtures/run.mjs [--show] <your program and its arguments>');
    process.exit(2);
  }
  try {
    const { parts, wrong } = await ask(words);
    for (const { part, name, field, got, want } of all ? wrong : wrong.slice(0, 5))
      console.log(`${name}  [${part}: ${field}]\n  should be ${JSON.stringify(want)}\n  is        ${JSON.stringify(got)}\n`);
    if (!all && wrong.length > 5) console.log(`… and ${wrong.length - 5} more: --show\n`);
    for (const [part, { right, wrong: bad, left }] of Object.entries(parts))
      console.log(
        `${PARTS[part][1].padEnd(5)}${PARTS[part][0].padEnd(50)}${String(right).padStart(4)} right${String(bad).padStart(5)} wrong${String(
          left,
        ).padStart(5)} not done`,
      );
    const short = Object.keys(NEEDED).some((part) => parts[part].left);
    const good = !wrong.length && !short;
    console.log(good ? '\nIt plays Interactive Story, version 1.' : `\nNot yet${short ? ': of “must” nothing may be left out' : ''}.`);
    process.exitCode = good ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
