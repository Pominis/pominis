/**
 * Where ways meet again. A scene that is reached in more than one way is written once and read by people who have done, seen and heard
 * different things: there somebody knows what this way never told them, or holds what they gave away. And there a choice is forgotten when
 * nothing asks for it any more. Three things, all counted from the story and none of them an order to its writer:
 *
 *   meetings(story)    each such place with the ways that lead there, for a sheet somebody reads who has not written it (`sheet`)
 *   forgotten(story)   choices of which nothing is left once their ways have met
 *   detours(story)     scenes only those see who have done something, on a way the others go straight: the smallest echo of a choice
 *
 * That the grave faults sit where ways meet, the table of what differs on each way in, and most of the questions on the sheet are from
 * galforge (scripts/solve.js `--merge`, references/consistency-review.md), the lines before a place as the way to a contradiction from
 * twine-mcp (get_passage_context); both MIT, pominis/NOTICE.md.
 */
import { createHash } from 'node:crypto';
import * as core from './core.mjs';

const { beginning, enumerateRoutes, explore, goOn, isSeen, linesOf, namesIn, routeSteps, waysOn, weigh } = core; // a build from before lacks some: then no choice is named

const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? Object.values(value ?? {})[0] ?? '');
const waysOf = (node) =>
  (node.kind === 'scene'
    ? [node.next]
    : node.kind === 'choice'
    ? [node.timeout?.to, ...node.options.map((one) => one.to)]
    : node.kind === 'branch'
    ? [...node.cases.map((one) => one.to), node.else]
    : []
  ).filter(Boolean);
const optionOf = (node, id) => node.options?.find((one) => one.id === id);

// ---------------------------------------------------------------- a detour

/** Scenes that only a branch leads to and that come back at once to where its other way goes straight: { id: the branch }. */
export function detours(story) {
  const into = {};
  for (const [id, node] of Object.entries(story.nodes)) for (const to of waysOf(node)) (into[to] ??= new Set()).add(id);
  return Object.fromEntries(
    Object.entries(story.nodes).flatMap(([id, node]) => {
      if (node.kind !== 'scene' || !node.next || id === story.start) return [];
      const from = [...(into[id] ?? [])];
      return from.length && from.every((one) => story.nodes[one].kind === 'branch' && waysOf(story.nodes[one]).includes(node.next))
        ? [[id, from[0]]]
        : [];
    }),
  );
}
/** Whether only a branch leads there and others come to the same place without it: then two lines are enough. */
export function aside(story, id) {
  const next = story.nodes[id]?.next;
  const from = Object.values(story.nodes).filter((node) => waysOf(node).includes(id));
  return (
    Boolean(next) &&
    from.length > 0 &&
    from.every((node) => node.kind === 'branch') &&
    Object.entries(story.nodes).some(([other, node]) => other !== id && waysOf(node).includes(next))
  );
}

// ---------------------------------------------------------------- a choice nobody remembers

/** The choices of which nothing is left once their ways have met, by the checker's own count: { node, at, same }. `at`: where they meet, if it is one place; `same`: nothing differs before that either. */
export const forgotten = (story) =>
  (weigh?.(story).choices ?? []).flatMap(({ node, same, seconds, meets }) =>
    same || seconds !== undefined ? [{ node, ...(meets && { at: meets }), ...(same && { same }) }] : [],
  );

// ---------------------------------------------------------------- the places, and the ways that lead there

/** What stands at a place, as a viewer has it. */
function wordsAt(story, id) {
  const own = story.languages?.default;
  const node = story.nodes[id];
  if (node.kind === 'scene') return linesOf(say(node.text, own)).map((line) => line.whole);
  if (node.kind === 'choice') return [say(node.prompt, own), ...node.options.map((one) => say(one.label, own))].filter(Boolean);
  return [say(node.title, own), say(node.summary, own)].filter(Boolean);
}
/** From here to an ending, by what was not picked yet on this path: who looks round in a room looks at everything. The key of the path, or null. */
function toEnd(story, ahead, picks) {
  const taken = new Set();
  for (let stops = 0; stops < 400; stops += 1) {
    const { node } = ahead.stop;
    if (node === null) return null;
    if (story.nodes[node].kind === 'ending') return picks.join('-') || '_';
    const ways = waysOn(story, ahead.stop);
    const pick = ways.find((way) => !taken.has(`${node}.${way}`)) ?? ways.at(-1);
    if (story.nodes[node].kind === 'choice') taken.add(`${node}.${pick}`), (picks = [...picks, pick]);
    ahead = goOn(story, ahead, pick);
  }
  return null;
}
/** The paths that are read, by their keys: all of them. A story that has too many, or goes round, has those that were counted, and one more for each pick none of them has: { keys, whole }. */
export function pathsOf(story) {
  const { routes, capped, loops } = enumerateRoutes(story);
  const keys = new Set(routes.map(({ key }) => key));
  if ((!capped && !loops) || !explore) return { keys: [...keys], whole: !capped && !loops };
  const met = new Set();
  const add = (key) => {
    keys.add(key);
    for (const { node, option } of routeSteps(story, key) ?? []) if (option !== undefined) met.add(`${node}.${option}`);
  };
  [...keys].forEach(add);
  for (const { ahead, picks } of explore(story, beginning(story))) {
    const { node } = ahead.stop;
    if (story.nodes[node].kind !== 'choice') continue;
    for (const pick of waysOn(story, ahead.stop)) {
      const key = met.has(`${node}.${pick}`) ? null : toEnd(story, goOn(story, ahead, pick), [...picks, pick]);
      if (key) add(key);
    }
  }
  return { keys: [...keys], whole: false };
}
/**
 * Every scene, choice and ending that is reached in more than one way: { id, ways: [{ scenes, picks, path, last }] }. A way is the scenes seen before,
 * in order, and what was picked, both together in `path`; `last` the place just before. A choice or an ending that always follows the same scene stands with that scene
 * (`then`), where it is read together.
 */
export function meetings(story, { keys } = pathsOf(story)) {
  const found = new Map();
  for (const key of keys) {
    const scenes = [];
    const picks = [];
    const path = [];
    const way = [];
    let last = null;
    for (const { node, option, only } of routeSteps(story, key) ?? []) {
      const { kind } = story.nodes[node];
      if (kind === 'branch') continue;
      if (only) {
        picks.push({ node, option, only });
        continue;
      }
      const ways = found.get(node) ?? new Map();
      found.set(node, ways);
      const name = path.join(' ');
      if (!ways.has(name)) ways.set(name, { scenes: [...scenes], picks: [...picks], path: [...way], last });
      if (kind === 'scene') scenes.push(node);
      if (option !== undefined) picks.push({ node, option });
      path.push(`${node}.${option ?? ''}`);
      way.push(kind === 'choice' ? `${node}.${option}` : node);
      last = node;
    }
  }
  const all = Object.fromEntries([...found].map(([id, ways]) => [id, [...ways.values()]]));
  const then = {};
  const several = (id) => all[id].length > 1;
  for (const [id, ways] of Object.entries(all))
    if (story.nodes[id].kind !== 'scene' && several(id)) {
      const from = new Set(ways.map((way) => way.last));
      const [scene] = from;
      if (from.size === 1 && scene && all[scene].length === ways.length) (then[scene] ??= []).push(id);
    }
  const taken = new Set(Object.values(then).flat());
  return Object.keys(story.nodes)
    .filter((id) => all[id] && several(id) && !taken.has(id))
    .map((id) => ({ id, ways: all[id], then: then[id] ?? [] }));
}

const HAN = /\p{Script=Han}/u;
const COUNT = /[二两三四五六七八九十百千半\d]/;
const clean = (text) => text.replace(/^[^：:]{1,40}[：:]\s*/, '').replace(/^[（(][^）)]*[）)]\s*/, '');
/** The runs of words a text has: of Chinese signs without marks, else of words. */
const runs = (text) =>
  HAN.test(text)
    ? text
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .map((run) => [...run])
    : text
        .toLowerCase()
        .split(/[^\p{L}\p{N}'’ -]+/u)
        .map((run) => run.split(/\s+/).filter(Boolean))
        .filter((run) => run.length);
/** The longest pieces of `line` that stand in `text`, too: from four signs or three words on, or three signs with a number in them. */
function shared(line, text) {
  const han = HAN.test(line);
  const least = han ? 4 : 3;
  const glue = han ? '' : ' ';
  const there = runs(text).map((run) => `${glue}${run.join(glue)}${glue}`);
  const out = [];
  const has = (piece) => there.some((run) => run.includes(`${glue}${piece.join(glue)}${glue}`));
  for (const run of runs(line))
    for (let from = 0; from < run.length; from += 1) {
      let to = from;
      while (to < run.length && has(run.slice(from, to + 1))) to += 1;
      const piece = run.slice(from, to);
      if (!piece.length) continue;
      if (piece.length >= least || (han && piece.length === 3 && COUNT.test(piece[0]))) {
        out.push(piece.join(glue));
        from = to - 1;
      }
    }
  return out;
}
/** Words of a place that stood somewhere on some of its ways and nowhere on the others: { words, from, not }, `not` the numbers of those ways. No fault, a place to look at first. */
export function onlySome(story, { id, ways, then }) {
  const own = story.languages?.default;
  const here = [id, ...then]
    .flatMap((one) => wordsAt(story, one))
    .filter((line) => !isSeen(line))
    .map(clean);
  const before = ways.map((way) => [
    ...way.scenes.map((one) => [one, wordsAt(story, one).join('\n')]),
    ...way.picks.map(({ node, option }) => [
      node,
      [say(story.nodes[node].prompt, own), say(optionOf(story.nodes[node], option)?.label, own)].join('\n'),
    ]),
  ]);
  const everywhere = new Map(before.flat());
  const out = [];
  /* where words are written apart, three small ones ("looks at the") are said by everybody: one of them has to be a word this story has in a few places only */
  const all = Object.keys(story.nodes)
    .filter((one) => ['scene', 'choice', 'ending'].includes(story.nodes[one].kind))
    .map((one) => wordsAt(story, one).join('\n'));
  const places = all.map((text) => new Set(runs(text).flat()));
  const telling = (words) =>
    HAN.test(words)
      ? all.filter((text) => text.includes(words)).length <= 3
      : words.split(' ').some((word) => /\d|.{4}/u.test(word) && places.filter((one) => one.has(word)).length <= 3);
  const names = [...((core.namesIn && namesIn(story)) ?? [])].flatMap((name) =>
    runs(name).map((run) => run.join(HAN.test(name) ? '' : ' ')),
  );
  const named = (line) =>
    names.filter((name) =>
      runs(line).some((run) => ` ${run.join(HAN.test(name) ? '' : ' ')} `.includes(HAN.test(name) ? name : ` ${name} `)),
    );
  for (const line of new Set(here))
    for (const [, text] of everywhere)
      for (const words of [...shared(line, text), ...named(line)]) {
        const has = (text_) =>
          runs(text_).some((run) => ` ${run.join(HAN.test(words) ? '' : ' ')} `.includes(HAN.test(words) ? words : ` ${words} `));
        const not = before.flatMap((way, n) => (way.some(([, one]) => has(one)) ? [] : [n + 1]));
        if (
          !not.length ||
          not.length === ways.length ||
          !(telling(words) || names.includes(words)) ||
          out.some((one) => one.words.includes(words))
        )
          continue;
        for (let n = out.length - 1; n >= 0; n -= 1) if (words.includes(out[n].words)) out.splice(n, 1);
        out.push({ words, from: [...everywhere].filter(([, one]) => has(one)).map(([one]) => one), not });
      }
  return out;
}

// ---------------------------------------------------------------- the sheet

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 10);
/** How a place stands: what is written there and what each way to it has had. When that is another, it is worth another look. */
export const marksOf = (story, places = meetings(story)) =>
  Object.fromEntries(
    places.map((one) => [
      one.id,
      hash([
        [one.id, ...one.then].map((id) => wordsAt(story, id)),
        one.ways.map((way) => [way.scenes.map((id) => wordsAt(story, id)), way.picks]),
      ]),
    ]),
  );
const LISTED = 12; // ways that are written out one by one
/** Of very many ways so few that every scene and every pick is on one of them and missing on another. */
function some(ways) {
  if (ways.length <= LISTED) return ways.map((way, n) => [way, n + 1]);
  const items = (way) => new Set([...way.scenes, ...way.picks.map((one) => `${one.node}.${one.option}`)]);
  const sets = ways.map(items);
  const all = new Set(sets.flatMap((set) => [...set]));
  const open = new Set([...all].flatMap((one) => [`+${one}`, `-${one}`]));
  const gives = (set) => [...open].filter((one) => (one[0] === '+') === set.has(one.slice(1)));
  const out = [];
  while (out.length < LISTED) {
    const [best, n] = sets.map((set, at) => [out.includes(at) ? [] : gives(set), at]).sort((a, b) => b[0].length - a[0].length)[0];
    if (!best.length) break;
    for (const one of best) open.delete(one);
    out.push(n);
  }
  return out.sort((a, b) => a - b).map((n) => [ways[n], n + 1]);
}
const ASKED = [
  'Read the story once as a viewer has it, then each place below, path by path: you have seen only what stands on that path, and nobody in the story knows more than was said or shown to them there, or than they knew before it began. Ask:',
  '1. Does somebody say, know or answer to something that on this path nobody has told or shown them? Does the viewer meet a name, a number or a thing as known that this path never had?',
  '2. Is something here in a hand, on a table, in a pocket, that on this path was given away, left behind, broken or never found? Is somebody here, or missing, against what this path has just shown?',
  '3. Do the first lines follow from the last lines of each path? Is something told as new that on this path is known already, or taken for granted that was denied?',
  '4. Numbers, times, who did what: do they say the same as on each path?',
  'Facts only. Not how it is written, not what could be better, no path that is missing. Before you write a fault down, look for the line on that path that explains it after all, also a silent one in brackets; what somebody can know from their own past, or guesses, or what the story keeps from the viewer on purpose, is none. No fault at all is a good answer.',
  'Your answer, one line each: the place and its line, the words, on which path, and which line of which scene it goes against.',
];
/** One scene, choice or ending as it stands, its lines by number. */
export function written(story, id) {
  const own = story.languages?.default;
  const node = story.nodes[id];
  const title = say(node.title, own);
  if (node.kind === 'scene') return [`${id} "${title}"`, ...wordsAt(story, id).map((line, n) => `  ${n + 1}. ${line}`)];
  if (node.kind === 'choice')
    return [
      `${id} is asked: ${say(node.prompt, own) || title}`,
      ...node.options.map((one) => `  ${id}.${one.id} ${say(one.label, own)}`),
      ...(node.timeout ? [`  ${id}.timeout nobody picks`] : []),
    ];
  return [`${id} ending "${title}"`, `  ${say(node.summary, own)}`];
}
/** What somebody reads who has not written it. `open`: the places it is about; as many of them as one answer holds: { lines, places, left }. */
export function sheet(story, open, most = 24_000) {
  const paths = pathsOf(story);
  const all = meetings(story, paths).filter((one) => open.includes(one.id));
  const parts = [];
  const texts = new Map();
  let size = ASKED.join('').length;
  const own = story.languages?.default;
  for (const place of all) {
    const { id, ways, then } = place;
    const list = some(ways);
    const everybody = ways[0].scenes.filter((one) => ways.every((way) => way.scenes.includes(one)));
    const needs = new Set([id, ...then, ...ways.flatMap((way) => [...way.scenes, ...way.picks.map((one) => one.node)])]);
    const lines = [
      `${[id, ...then].join(' and ')}: ${ways.length} paths lead here.${
        everybody.length ? ` Seen on all of them: ${everybody.join(', ')}.` : ''
      } Everything else only on some.`,
      ...list.map(([way, n]) => `  path ${n}: ${way.path.join(' > ')}`),
      ...(list.length < ways.length ? [`  and ${ways.length - list.length} more, made of the same parts`] : []),
      ...[...new Set(ways.map((way) => way.last))]
        .filter((one) => one && story.nodes[one].kind === 'scene')
        .map((one) => `  just before, in ${one}: ${wordsAt(story, one).slice(-2).join(' / ')}`),
      ...onlySome(story, place)
        .slice(0, 8)
        .map(
          (one) =>
            `  look here first: "${one.words}" stands in ${one.from.join(', ')} and nowhere on path ${one.not.slice(0, 8).join(', ')}${
              one.not.length > 8 ? ' …' : ''
            }`,
        ),
    ];
    const fresh = [...needs].filter((one) => !texts.has(one)).map((one) => [one, written(story, one)]);
    const more = [...lines, ...fresh.flatMap(([, rows]) => rows)].join('\n').length;
    if (parts.length && size + more > most) break;
    size += more;
    for (const [one, rows] of fresh) texts.set(one, rows);
    parts.push(lines.join('\n'));
    place.shown = true;
  }
  const order = [...new Set([...enumerateRoutes(story).routes.flatMap((route) => route.nodes), ...texts.keys()])].filter((id) =>
    texts.has(id),
  );
  const places = all.filter((one) => one.shown).map((one) => one.id);
  return {
    places,
    left: all.length - places.length,
    lines: places.length
      ? [
          `"${say(
            story.episode?.title,
            own,
          )}": the places where paths meet again. Each is written once and read by people who have done, seen and heard different things before.`,
          ...(paths.whole
            ? []
            : [
                `Not every path is here: this story has too many to be read one by one${
                  enumerateRoutes(story).loops ? ', because one can go round in it' : ''
                }. These are ${paths.keys.length} of them, and every pick is on at least one. Say so in your answer.`,
              ]),
          ...ASKED,
          '',
          'THE STORY, each part once',
          ...order.flatMap((id) => texts.get(id)),
          '',
          'WHERE PATHS MEET',
          ...parts,
        ]
      : [],
  };
}
