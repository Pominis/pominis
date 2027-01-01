/**
 * Stories nobody has thought of, played by two players that share no code: our engine, and examples/another-player, written from the text alone. Where they
 * differ, the text is not clear or one of them is wrong. `STORIES=2000 SEED=7 node --test test/random.test.mjs` looks further. Needs Python 3.9.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkShape, walkStory } from '../core.mjs';
import { playCase } from './clock.mjs';

const player = join(dirname(fileURLToPath(import.meta.url)), '../examples/another-player/player.py');
const python = () => {
  try {
    return /3\.(\d+)/.exec(execFileSync('python3', ['--version'], { encoding: 'utf8' }))?.[1] >= 9;
  } catch {
    return false;
  }
};

/** Chance that is the same every time. */
function chance(seed) {
  let s = seed;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1));
  return { maybe: (share) => next() < share, int, pick: (list) => list[int(0, list.length - 1)] };
}
const LINES = [
  'Rain falls.',
  'ADA: Who is there?',
  '(She waits.)',
  'BO (low): Go. (He turns.) Now.',
  'ADA: (She nods.)',
  '林夏：走吧。',
  'On the wall: a sign',
];

/** A story with a bit of everything the format has; `constructor` is a name like any other. */
function made({ maybe, int, pick }) {
  const some = (name, least, most) => Array.from({ length: int(least, most) }, (_, n) => `${name}${n}`);
  const [scenes, choices, branches, endings] = [['constructor', ...some('s', 2, 6)], some('c', 1, 4), some('b', 0, 3), some('e', 1, 3)];
  const all = [...scenes, ...choices, ...branches, ...endings, 'game'];
  const to = () => pick(all);
  const condition = (level = 0) => {
    const how = int(0, level < 2 ? 8 : 5);
    if (how === 8) return { not: condition(level + 1) };
    if (how > 5) return { [pick(['all', 'any'])]: [condition(level + 1), condition(level + 1)] };
    if (how === 5) return { visited: to() };
    if (how === 4) return { picked: `${pick(choices)}.${pick(['a', 'b'])}` };
    if (how === 3) return { var: 'v', is: pick(['==', '!=']), value: pick(['a', 'b', 'c']) };
    return { var: 'n', is: pick(['==', '!=', '<', '<=', '>', '>=']), value: int(0, 5) };
  };
  const change = () => ({
    ...pick([
      { add: 'n', by: int(-2, 3) },
      { set: 'n', to: int(0, 7) },
      { set: 'v', to: pick(['a', 'b', 'c']) },
    ]),
    ...(maybe(0.3) && { once: true }),
  });
  const doing = () => (maybe(0.35) ? { do: [change(), change()].slice(int(0, 1)) } : {});
  const nodes = {};
  const media = { seconds: {}, pictures: {}, moving: {}, stays: {}, sounds: {}, voices: {} };
  for (const id of scenes) {
    const lines = Array.from({ length: int(0, 3) }, () => pick(LINES));
    nodes[id] = {
      kind: 'scene',
      next: to(),
      ...(lines.length && { text: lines.join('\n') }),
      ...doing(),
      ...(maybe(0.3) && { music: pick(['rain', 'silence']) }),
      ...(maybe(0.2) && { choiceAt: 'end' }),
    };
    const how = int(0, 9);
    if (how < 4) media.seconds[id] = int(3, 20) + 0.5;
    else if (how < 8) {
      const last = Math.max(1, lines.length);
      media.pictures[id] = [1, ...Array.from({ length: last }, (_, n) => [n + 1, pick([0.3, 0.5, 0.7])]).filter(() => maybe(0.4))];
      if (maybe(0.3)) media.stays[id] = { [int(1, media.pictures[id].length)]: int(2, 6) };
      if (media.stays[id]) media.moving[id] = Object.keys(media.stays[id]).map(Number);
      if (maybe(0.3)) media.sounds[id] = [[int(1, last), pick([0, 0.4, 0.6])]];
      if (maybe(0.4) && lines.length) media.voices[id] = { en: lines.map(() => (maybe(0.6) ? int(1, 4) : null)) };
    }
  }
  for (const id of choices) {
    const options = ['a', 'b', 'c'].slice(0, int(2, 3)).map((name) => ({
      id: name,
      label: name,
      to: to(),
      ...doing(),
      ...(maybe(0.35) && { if: condition(), otherwise: pick(['locked', 'hidden']) }),
    }));
    const free = options.find((option) => !option.if);
    const late = free && maybe(0.6) ? { default: free.id } : { timeout: { to: to(), ...doing() } };
    nodes[id] = { kind: 'choice', options, ...(maybe(0.55) && { timer: int(2, 8), ...late }) };
  }
  for (const id of branches)
    nodes[id] = { kind: 'branch', cases: Array.from({ length: int(0, 2) }, () => ({ if: condition(), to: to() })), else: to() };
  for (const id of endings)
    nodes[id] = {
      kind: 'ending',
      title: id,
      ...(maybe(0.3) && id !== 'e0'
        ? { setback: true }
        : { ...doing(), ...(maybe(0.4) && { remarks: [{ by: 'A', text: 'x', if: condition() }] }) }),
    };
  const game = (more) => ({
    kind: 'com.example.game',
    version: 1,
    fallback: { outcome: pick(['a', 'b']), text: 'So be it.' },
    outcomes: more,
  });
  nodes.game = game({ a: { to: to(), ...doing() }, b: { to: to() } });
  if (maybe(0.3)) Object.assign(nodes, { m0: game({ a: doing(), b: { to: 'm1' } }), m1: game({ a: {}, b: {} }) }).e0.after = 'm0';
  const variables = {
    n: { type: 'int', initial: int(0, 3), min: 0, max: 5, carry: pick(['in', 'out', 'both']) },
    v: { type: 'enum', initial: 'a', values: ['a', 'b', 'c'], carry: 'both' },
  };
  const head = { format: 'interactive-story', formatVersion: 1, episode: { title: 'T', aspect: '9:16' }, languages: { default: 'en' } };
  return { story: { ...head, variables, start: pick([...scenes, ...choices, ...branches]), nodes }, media };
}
/** What a viewer does, at times that lie on no edge. A way back only where there was something. */
function inputs({ maybe, int, pick }, scenes) {
  let at = 0;
  return Array.from({ length: int(0, 14) }, () => {
    at = Math.round((at + pick([0.37, 1.13, 2.61, 5.23, 8.71])) * 100) / 100;
    const how = int(0, 99);
    const does =
      how < 42
        ? { pick: pick(['a', 'b', 'c']) }
        : how < 72
        ? { continue: true }
        : how < 77
        ? { previous: true }
        : how < 81
        ? { open: true }
        : how < 86
        ? { outcome: pick(['a', 'b']) }
        : how < 94
        ? { resume: true }
        : { seek: int(0, 9) };
    return { at, ...does };
  });
}
/** Our clock moves in small steps, the other one does not: a tenth of a second apart is the same. */
const close = (a, b) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((one, n) => close(one, b[n]))
    : typeof a === 'number' && typeof b === 'number'
    ? Math.abs(a - b) <= (Math.max(Math.abs(a), Math.abs(b)) >= 100 ? 100 : 0.1)
    : JSON.stringify(a) === JSON.stringify(b);

test(
  'two players that share no code do the same with stories nobody has thought of',
  { skip: !python() && 'needs Python 3.9' },
  async (t) => {
    const by = chance(Number(process.env.SEED ?? 1));
    const child = spawn('python3', [player], { stdio: ['pipe', 'pipe', 'inherit'] });
    t.after(() => child.kill());
    const answers = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let plays = 0;
    for (let n = 0; n < Number(process.env.STORIES ?? 40); ) {
      const { story, media } = made(by);
      assert.deepEqual(checkShape(story), []);
      if (walkStory(story).findings.some((one) => one.level === 'error')) continue; // what a player does with such a story is not defined
      n += 1;
      for (let k = 0; k < 3; k += 1) {
        const play = {
          input: inputs(by, Object.keys(media.pictures)),
          auto: by.maybe(0.4),
          handed: by.maybe(0.3) ? { n: by.int(-3, 9), v: by.pick(['b', 'z']) } : undefined,
          known: by.maybe(0.3) ? { 'com.example.game': 1 } : undefined,
        };
        if (play.known) play.input = play.input.filter((one) => !one.resume); // our player runs no game before an ending, so its engine keeps no outcome for another day
        child.stdin.write(`${JSON.stringify({ ask: 'play', story, ...media, ...play })}\n`);
        const theirs = JSON.parse((await answers.next()).value);
        const end = (play.input.at(-1)?.at ?? 0) + 59; // both stop a minute after the last input
        const told = (one, what) => (what === 'remarks' ? one[what] : one[what].filter(([at]) => at < end));
        const same = (ours) => ['events', 'shows', 'music', 'remarks'].every((what) => close(told(ours, what), told(theirs, what)));
        plays += 1;
        const ours = playCase(story, media, { ...play, step: 0.01 });
        assert.ok(
          same(ours),
          `${JSON.stringify({ story, media, play })}\nours ${JSON.stringify(ours.events)}\ntheirs ${JSON.stringify(theirs.events)}`,
        );
      }
    }
    t.diagnostic(`${plays} plays`);
  },
);
