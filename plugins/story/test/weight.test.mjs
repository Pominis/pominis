/**
 * What a choice weighs (studio/features/story/core/same.ts, weight.ts), against the long way: every way through hundreds of small stories made by chance is
 * walked one by one by the rules of the player, nothing is put together, and what is said of a choice has to be true of all of them. The stories somebody can
 * read are in story-kit/fixtures/cases.json (`weighs`).   pominis/dev/sandbox.sh run node --test plugins/story/test/weight.test.mjs   (after pominis/build.sh story)
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { beginning, checkShape, goOn, judge, walkStory, waysKey, weigh } from '../core.mjs';

/** Numbers by chance, the same ones every time. */
const chance = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A story without circles: from each of its nodes one goes on to a later one. `round`: with circles. `twins`: some scenes have the same words. */
function made(seed, { round = false, twins = false } = {}) {
  const any = chance(seed);
  const below = (n) => Math.floor(any() * n);
  const pick = (list) => list[below(list.length)];
  const kinds = Array.from({ length: 5 + below(5) }, () =>
    pick(['scene', 'scene', 'choice', 'choice', 'choice', 'branch', 'branch', 'game']),
  );
  const ids = kinds.map((_, n) => `n${n}`);
  const ends = ['e1', 'e2', 'e3'].slice(0, 1 + below(3));
  const to = (n) =>
    round && any() < 0.2 ? pick(ids) : pick([...ids.slice(n + 1, n + 4), ...(n > kinds.length - 4 ? ends : [])]) ?? ends[0];
  const names = ['p', 'q', 'v'];
  const variables = {
    p: { type: 'bool', initial: false, ...(any() < 0.2 && { carry: pick(['in', 'out', 'both']) }) },
    q: { type: 'bool', initial: false },
    v: { type: 'int', initial: 0, min: 0, max: 2, ...(any() < 0.15 && { carry: 'out' }) },
  };
  const change = () => {
    const name = pick(names);
    return { ...(name === 'v' ? { add: 'v', by: pick([1, 1, -1]) } : { set: name, to: any() < 0.8 }), ...(any() < 0.15 && { once: true }) };
  };
  const list = (often) => (any() < often ? { do: [change()] } : {});
  const picks = kinds.flatMap((kind, n) => (kind === 'choice' ? [`n${n}.a`, `n${n}.b`] : []));
  const scenes = kinds.flatMap((kind, n) => (kind === 'scene' ? [`n${n}`] : []));
  const ask = () => {
    const what = pick(['var', 'var', 'var', 'picked', 'visited']);
    const rule =
      what === 'picked' && picks.length
        ? { picked: pick(picks) }
        : what === 'visited' && scenes.length
        ? { visited: pick(scenes) }
        : pick([
            { var: 'p', is: '==', value: true },
            { var: 'q', is: '==', value: true },
            { var: 'v', is: '>=', value: 1 + below(2) },
          ]);
    return any() < 0.2 ? { not: rule } : rule;
  };
  const nodes = {};
  kinds.forEach((kind, n) => {
    if (kind === 'scene') nodes[`n${n}`] = { kind, text: twins && any() < 0.5 ? 'Rain.' : `Scene ${n}`, next: to(n), ...list(0.2) };
    else if (kind === 'branch') nodes[`n${n}`] = { kind, cases: [{ if: ask(), to: to(n) }], else: to(n) };
    else if (kind === 'game')
      nodes[`n${n}`] = {
        kind: 'com.example.game',
        version: 1,
        outcomes: { won: { to: to(n), ...list(0.4) }, lost: { to: to(n) } },
        fallback: { outcome: 'lost', text: 'Lost.' },
      };
    else {
      const same = any() < 0.5 ? to(n) : null;
      const options = ['a', 'b', 'c'].slice(0, any() < 0.7 ? 2 : 3).map((id, at) => ({
        id,
        label: id,
        to: same ?? to(n),
        ...list(0.5),
        ...(at > 0 && any() < 0.25 && { if: ask(), ...(any() < 0.5 && { otherwise: 'locked' }) }),
      }));
      const clock = any();
      nodes[`n${n}`] = {
        kind,
        prompt: `Question ${n}`,
        options,
        ...(clock < 0.4 && { timer: 2 + below(6), ...(clock < 0.2 ? { default: 'a' } : { timeout: { to: same ?? to(n), ...list(0.3) } }) }),
      };
    }
  });
  for (const id of ends)
    nodes[id] = {
      kind: 'ending',
      title: id,
      ...list(0.15),
      ...(any() < 0.35 && { remarks: [{ by: 'Mara', text: 'You did.', if: ask() }] }),
    };
  const asks = kinds.indexOf('choice');
  if (twins && asks >= 0) {
    // the first two options lead to two scenes of their own, which show the same and mostly go on to the same place
    const next = to(asks);
    for (const [at, id] of ['t1', 't2'].entries()) {
      nodes[id] = { kind: 'scene', text: 'Fog.', next: any() < 0.8 ? next : to(asks), ...list(0.2) };
      nodes[`n${asks}`].options[at].to = id;
      scenes.push(id);
    }
  }
  const clips = Object.fromEntries(scenes.map((id) => [id, { seconds: 1 + below(9) }]));
  const story = {
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title: 'T', aspect: '9:16' },
    languages: { default: 'en' },
    variables,
    start: 'n0',
    nodes,
    ...(twins && { clips: Object.fromEntries(scenes.map((id) => [id, { file: `clips/${1 + below(2)}.mp4`, seconds: 5 }])) }),
  };
  return { story, clips: story.clips ?? clips };
}

/** The long way: the story from a stop on as a tree, each different one once: { node, view, handed, ways: [[pick, tree]] }. */
function trees(story, clips) {
  const known = new Map();
  const say = (ahead) => {
    const { stop, state, before } = ahead;
    if (stop.node === null) throw new Error('open');
    const node = story.nodes[stop.node];
    const game = node.kind.includes('.');
    const picks =
      node.kind === 'scene'
        ? [null]
        : node.kind === 'choice'
        ? [...stop.options.filter((one) => !one.locked).map((one) => one.option.id), ...(node.timeout ? ['timeout'] : [])]
        : game
        ? Object.keys(node.outcomes)
        : [];
    const view = [
      node.kind === 'scene' ? `${node.text} ${JSON.stringify(clips[stop.node])}` : stop.node,
      ...stop.options.map((one) => `${one.option.id}${one.locked}`),
      ...(node.remarks ?? []).filter((one) => judge(one.if, before ?? state)).map((one) => one.text),
    ];
    const handed =
      node.kind === 'ending'
        ? Object.keys(story.variables)
            .filter((id) => /out|both/.test(story.variables[id].carry))
            .map((id) => state.values[id])
        : [];
    const ways = picks.map((pick) => [pick, say(goOn(story, ahead, pick))]);
    const name = JSON.stringify([view, handed, ways.map(([pick, tree]) => [pick, tree.id])]);
    if (!known.has(name)) known.set(name, { id: known.size, node: stop.node, view: view.join(), handed: handed.join(), ways });
    const tree = known.get(name);
    if (node.kind === 'choice' && ways.length > 1) (arrivals[stop.node] ??= new Map()).set(tree.id, tree);
    return tree;
  };
  const arrivals = {};
  const values = Object.entries(story.variables).flatMap(([id, { carry }]) => (/in|both/.test(carry) ? [id] : []));
  for (const handed of [{}, ...values.map((id) => ({ [id]: true }))]) say(beginning(story, handed));
  return arrivals;
}
const behind = (tree, all = new Map()) => {
  if (!all.has(tree.id)) {
    all.set(tree.id, tree);
    for (const [, next] of tree.ways) behind(next, all);
  }
  return all;
};
const nodesOf = (all) => new Set([...all.values()].map((one) => one.node));

/** What is true of a choice, counted on the trees it can be asked in. */
function truth(story, clips, asked) {
  const kindOf = (id) => story.nodes[id].kind;
  const out = { same: true, back: false, ends: new Set(), seconds: 0, places: new Set(), next: false };
  for (const { ways } of asked) {
    const after = ways.map(([, tree]) => tree);
    if (new Set(after.map((one) => one.id)).size > 1) out.same = false;
    const sets = after.map((one) => behind(one));
    for (const [i, tree] of after.entries())
      for (const [j, other] of after.entries()) {
        if (tree.id === other.id) continue;
        const theirs = nodesOf(sets[j]);
        for (const id of nodesOf(sets[i])) if (kindOf(id) === 'ending' && !theirs.has(id)) out.ends.add(id);
        const first = (one) => (theirs.has(one.node) ? [one] : one.ways.flatMap(([, next]) => first(next)));
        if (first(tree).some((one) => !sets[j].has(one.id))) out.back = true;
        // every place where the same picks from the same place show something else
        const met = new Set();
        const look = (a, b) => {
          if (a.id === b.id || met.has(`${a.id} ${b.id}`)) return;
          met.add(`${a.id} ${b.id}`);
          const [x, y] = [a, b].map((one) => nodesOf(behind(one)));
          for (const id of [...x, ...y]) if (kindOf(id) === 'ending' && !(x.has(id) && y.has(id))) out.places.add(id);
          if (a.node !== b.node) return out.places.add(a.node).add(b.node);
          if (a.view !== b.view) out.places.add(a.node);
          if (a.handed !== b.handed) out.next = true;
          for (const [pick, next] of a.ways) for (const [same, there] of b.ways) if (pick === same) look(next, there);
        };
        for (const a of sets[i].values()) for (const b of sets[j].values()) if (a.node === b.node) look(a, b);
      }
    // the longest until something comes that can come after every pick; a question over the end of a clip stays for its whole time
    const common = (id) => sets.every((one) => one.has(id));
    const long = (tree, clip = 0) => {
      if (common(tree.id)) return clip;
      const node = story.nodes[tree.node];
      if (node.kind === 'scene') return clip + long(tree.ways[0][1], clips[tree.node].seconds);
      if (node.kind !== 'choice' || !node.timer) return NaN;
      return Math.max(clip, node.timer) + Math.max(...tree.ways.map(([, next]) => long(next)));
    };
    for (const tree of after) out.seconds = Math.max(out.seconds, long(tree)); // NaN stays
  }
  return out;
}
const told = ({ findings }) => findings.filter((one) => one.code === 'same_either_way').map((one) => one.node);

test('what is said of a choice is true for whoever comes to it: 1500 stories, every way through them', () => {
  const met = { same: 0, seconds: 0, waits: 0, later: 0, next: 0, endings: 0 };
  for (let seed = 1; seed <= 1500; seed += 1) {
    const { story, clips } = made(seed);
    if (checkShape(story).some((one) => one.level === 'error')) assert.fail(`${seed}: ${JSON.stringify(checkShape(story)[0])}`);
    const { choices } = weigh(story, clips);
    const arrivals = trees(story, clips);
    assert.deepEqual(
      told(walkStory(story)),
      choices.filter((one) => one.same).map((one) => one.node),
      `${seed}: the warning and the weight say the same`,
    );
    for (const one of choices) {
      const asked = [...(arrivals[one.node]?.values() ?? [])];
      const about = `${seed} ${JSON.stringify(one)}`;
      if (!asked.length) {
        assert.deepEqual(one, { node: one.node }, about);
        continue;
      }
      const is = truth(story, clips, asked);
      assert.equal(Boolean(one.same), is.same, about);
      assert.equal(Boolean(one.later || one.next), !is.same && is.back, about);
      assert.equal('seconds' in one, !is.same && !is.back && !is.ends.size, about);
      if ('seconds' in one) assert.equal(one.seconds ?? NaN, is.seconds, about);
      for (const id of one.later ?? []) assert.ok(is.places.has(id), `${about}: ${id}`);
      if (one.next) assert.ok(is.next, about);
      for (const id of one.endings ?? []) assert.ok(is.ends.has(id), about);
      for (const id of is.ends) assert.ok([...(one.later ?? []), ...(one.endings ?? [])].includes(id), `${about}: ${id}`);
      for (const what of ['same', 'later', 'next', 'endings']) if (one[what]) met[what] += 1;
      if ('seconds' in one) met[one.seconds === null ? 'waits' : 'seconds'] += 1;
    }
  }
  for (const [what, times] of Object.entries(met)) assert.ok(times > 40, `${what} was met ${times} times only`);
});

test('two scenes with the same clip and words are one to a viewer, here as well', () => {
  let met = 0;
  for (let seed = 1; seed <= 800; seed += 1) {
    const { story, clips } = made(seed, { twins: true });
    const arrivals = trees(story, clips);
    const same = Object.keys(story.nodes).filter((id) => arrivals[id] && truth(story, clips, [...arrivals[id].values()]).same);
    assert.deepEqual(told(walkStory(story)), same, String(seed));
    assert.deepEqual(
      weigh(story, clips)
        .choices.filter((one) => one.same)
        .map((one) => one.node),
      same,
      String(seed),
    );
    const byNode = structuredClone(story);
    delete byNode.clips;
    for (const [id, node] of Object.entries(byNode.nodes)) if (node.kind === 'scene') node.text = id;
    if (told(walkStory(byNode)).length < same.length) met += 1;
  }
  assert.ok(met > 20, `it mattered ${met} times only`);
});

test('one voice under two names is one voice, as a packer names them by their scene; another one is a difference', () => {
  const scene = (next) => ({ kind: 'scene', text: 'ADA: Go.', next });
  const story = {
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title: 'T', aspect: '9:16' },
    languages: { default: 'en' },
    start: 'c1',
    nodes: {
      c1: { kind: 'choice', options: ['s1', 's2'].map((to, n) => ({ id: 'ab'[n], label: to, to })) },
      s1: scene('e1'),
      s2: scene('e1'),
      e1: { kind: 'ending', title: 'End' },
    },
    pictures: { s1: [{ file: 'images/a.jpg' }], s2: [{ file: 'images/a.jpg' }] },
    voices: { s1: { en: ['audio/s1-go.m4a'] }, s2: { en: ['audio/s2-go.m4a'] } },
    files: ['s1', 's2'].map((id) => ({ path: `audio/${id}-go.m4a`, bytes: 1, sha256: 'aa' })),
  };
  assert.deepEqual(told(walkStory(story)), ['c1']);
  assert.deepEqual(weigh(story, {}).choices, [{ node: 'c1', same: true }]);
  const other = { ...story, files: story.files.map((one, n) => ({ ...one, sha256: `a${n}` })) };
  assert.deepEqual(told(walkStory(other)), []);
  assert.ok(weigh(other, {}).choices[0].seconds > 0);
});

test('round and round: two ways of counting agree, and whoever picks the same from there on never sees a difference', () => {
  let met = 0;
  for (let seed = 1; seed <= 1500; seed += 1) {
    const { story, clips } = made(seed, { round: true });
    const same = told(walkStory(story));
    const { choices } = weigh(story, clips);
    assert.deepEqual(
      choices.filter((one) => one.same).map((one) => one.node),
      same,
      String(seed),
    );
    const any = chance(seed);
    const view = ({ stop, state, before }) => {
      const { remarks = [] } = story.nodes[stop.node];
      return [
        stop.node,
        stop.options.map((one) => one.locked),
        remarks.map((one) => judge(one.if, before ?? state)),
        story.nodes[stop.node].kind === 'ending' && state.values,
      ];
    };
    const picksAt = ({ stop }) => {
      const node = story.nodes[stop.node];
      if (node.kind === 'choice')
        return [...stop.options.filter((one) => !one.locked).map((one) => one.option.id), ...(node.timeout ? ['timeout'] : [])];
      return node.outcomes ? Object.keys(node.outcomes) : [null];
    };
    const carried = Object.keys(story.variables).filter((id) => /out|both/.test(story.variables[id].carry));
    const seen = (ahead) => {
      const [node, options, remarks, values] = view(ahead);
      return JSON.stringify([node, options, remarks, values && carried.map((id) => values[id])]);
    };
    for (let walk = 0; same.length && walk < 20; walk += 1) {
      let at = beginning(story, any() < 0.5 ? { p: true } : {});
      let twin = null; // the same viewer, who has picked something else once
      for (let stops = 0; stops < 60 && at.stop.node && story.nodes[at.stop.node].kind !== 'ending'; stops += 1) {
        const picks = picksAt(at);
        const pick = picks[Math.floor(any() * picks.length)];
        const other = picks[Math.floor(any() * picks.length)];
        const parts = !twin && same.includes(at.stop.node) && other !== pick;
        twin = parts ? goOn(story, at, other) : twin && goOn(story, twin, pick);
        at = goOn(story, at, pick);
        if (!twin) continue;
        met += 1;
        assert.equal(seen(twin), seen(at), `${seed}: ${same}`);
      }
    }
  }
  assert.ok(met > 1000, `${met} stops only`);
});

test('for the page: a story whose key is the same needs no new walk', () => {
  const { story } = made(7, { twins: true });
  delete story.clips;
  const [one, other] = ['t1', 't2'];
  story.nodes[one].text = 'Some words.';
  const typed = structuredClone(story);
  typed.nodes[one].text = 'Other words.';
  assert.equal(waysKey(typed), waysKey(story));
  typed.nodes[one].text = typed.nodes[other].text;
  assert.notEqual(waysKey(typed), waysKey(story), 'two scenes that have become the same');
});

test('endings that end with the same clip or picture are named: on whatever path one comes, by the file and not by its name', () => {
  const scene = (next) => ({ kind: 'scene', next });
  const ending = (title) => ({ kind: 'ending', title });
  const story = {
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title: 'T', aspect: '9:16' },
    languages: { default: 'en' },
    start: 'c1',
    nodes: {
      c1: { kind: 'choice', options: ['s1', 's2', 's3', 's4', 's5'].map((to, n) => ({ id: 'abcde'[n], label: to, to })) },
      s1: scene('c2'),
      c2: { kind: 'choice', options: ['e1', 'e2'].map((to, n) => ({ id: 'ab'[n], label: to, to })) },
      s2: scene('e3'),
      s3: scene('e4'),
      s4: scene('e2'),
      s5: scene('e5'),
      ...Object.fromEntries(['e1', 'e2', 'e3', 'e4', 'e5'].map((id) => [id, ending(id)])),
    },
    clips: { s1: { file: 'clips/one.mp4', seconds: 5 }, s4: { file: 'clips/four.mp4', seconds: 5 } },
    pictures: { s2: [{ file: 'images/a.jpg' }, { file: 'images/same.jpg' }], s3: [{ file: 'images/copy.jpg' }] },
    files: [
      { path: 'images/same.jpg', bytes: 1, sha256: 'aa' },
      { path: 'images/copy.jpg', bytes: 1, sha256: 'aa' },
    ],
  };
  // e1 always ends with the clip e2 ends with, too, but e2 has another path to it; e3 and e4 with one picture under two names; e5 with a card
  assert.deepEqual(weigh(story, story.clips).sameLast, ['e1', 'e3', 'e4']);
});

/** A ring of choices whose every answer is asked for by later ones: made to wear the checker out, a file of a few MB took more than 2 GB before. */
test('a story in which very much still counts is left sooner, with a word about it', () => {
  const count = 200;
  const at = (n) => `c${n % count}`;
  const nodes = { e1: { kind: 'ending', title: 'Out' } };
  for (let n = 0; n < count; n += 1)
    nodes[at(n)] = {
      kind: 'choice',
      options: ['a', 'b', 'c'].map((id, k) => ({
        id,
        label: id,
        to: k ? at(n * 7 + k * 13) : n === count - 1 ? 'e1' : at(n + 1),
        do: [{ add: `v${(n + k) % count}`, by: k + 1 }],
        ...(k && { if: { var: `v${(n + 5) % count}`, is: '>=', value: k - 1 } }),
      })),
    };
  const int = { type: 'int', initial: 0, min: 0, max: 9999 };
  const story = {
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title: 'Heavy', aspect: '9:16' },
    languages: { default: 'en' },
    variables: Object.fromEntries(Array.from({ length: count }, (_, n) => [`v${n}`, int])),
    start: 'c0',
    nodes,
  };
  assert.deepEqual(checkShape(story), []);
  const { states, complete, findings } = walkStory(story, 5000);
  assert.equal(complete, false);
  assert.ok(states <= 1001, `${states} states of two hundred numbers each`);
  assert.deepEqual([...new Set(findings.map(({ code }) => code))], ['not_fully_checked']);
});
