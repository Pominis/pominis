/**
 * Somebody has written an ending of their own to a story of mine and sent it back: what is new in it, and how it comes into my story, at the choice
 * where it begins, with its pictures and voices and the name of who wrote it.
 *
 *   newIn(mine, version, base)     { by, ways: [{ option, choice, label, scenes, ending, there }], wrong }   there: my story has it already
 *   takenIn(mine, version, base)   { story, files, first, wrong }   my story with all that is new; `files`: what of the package it needs, by path
 *
 * `version`: the package, read (`manifest`); `mine`: my story; `base`: where files of a package lie in a project. What is new is known by the option
 * its line of parents names (`parents[n].options`), where that is not said by the options my story does not have. Nothing of mine is changed.
 */
import { cloneJson, cutMark, openStory, pickText, reachable, upgradeManifest, walkStory } from './core.mjs';
import { fromPackage } from './package.mjs';
import { published } from './pack/pack.mjs';

const OPTIONS = 6;
const LETTER = { scene: 's', choice: 'c', branch: 'b', ending: 'e' };
const say = (story, text) => (text === undefined ? '' : pickText(text, story.languages.default).trim());
const optionOf = (story, pick) => {
  const [choice, id] = pick.split('.');
  return story.nodes[choice]?.options?.find((one) => one.id === id);
};
/** Every link of a node to another one, given a new name by `to`; and what its conditions ask about, by `pick` (`c6.d`). Values of a change are no links. */
function renamed(node, to, pick) {
  const look = (value, key) => {
    if (Array.isArray(value)) return key === 'do' ? value : value.map((one) => look(one, ''));
    if (typeof value === 'string')
      return ['next', 'to', 'else', 'after', 'visited'].includes(key) ? to(value) : key === 'picked' ? pick(value) : value;
    return value && typeof value === 'object' && key !== 'x' && key !== 'config'
      ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, look(one, name)]))
      : value;
  };
  return look(node, '');
}

/** The options that are new since my story, each with who has written it. `at`: which of its parents is mine. */
function added(mine, version, at) {
  const line = version.parents.slice(at);
  const by = (n) => say(version, n + 1 < line.length ? line[n + 1].author : version.credits?.author);
  const said = line.flatMap((one, n) =>
    (one.options ?? []).filter((option) => optionOf(version, option)).map((option) => ({ option, by: by(n) })),
  );
  const others = line.every((one) => one.options?.length)
    ? []
    : Object.keys(version.nodes).flatMap((id) =>
        version.nodes[id].options && mine.nodes[id]?.options
          ? version.nodes[id].options
              .filter((one) => !optionOf(mine, `${id}.${one.id}`))
              .map((one) => ({ option: `${id}.${one.id}`, by: say(version, version.credits?.author) }))
          : [],
      );
  return [...said, ...others.filter((one) => !said.some((had) => had.option === one.option))];
}
/** What lies behind each of them, and in none of the ways my story had. */
function compared(mine, manifest, base, texts) {
  const version = upgradeManifest(manifest);
  const theirs = fromPackage(manifest, base, texts);
  const at = version.parents.findLastIndex((one) => one.storyId === mine.storyId);
  const list = added(mine.story, version, at);
  const bare = { ...version, nodes: { ...version.nodes } };
  for (const { option } of list) {
    const [choice, id] = option.split('.');
    bare.nodes[choice] = { ...bare.nodes[choice], options: bare.nodes[choice].options.filter((one) => one.id !== id) };
  }
  const old = reachable(bare);
  return {
    version,
    theirs,
    ways: list.map(({ option, by }) => {
      const [choice] = option.split('.');
      const it = optionOf(version, option);
      const nodes = it.to === undefined ? [] : [...reachable({ ...version, start: it.to })].filter((id) => !old.has(id));
      const first = version.nodes[it.to];
      const same = (id) =>
        mine.story.nodes[id] &&
        say(mine.story, mine.story.nodes[id].title) === say(version, first?.title) &&
        say(mine.story, mine.story.nodes[id].text) === say(version, first?.text);
      return {
        option,
        by,
        choice,
        it,
        nodes,
        there: Boolean(
          mine.story.nodes[choice]?.options?.some((one) => say(mine.story, one.label) === say(version, it.label) && same(one.to)),
        ),
      };
    }),
  };
}
/** `mine`: { storyId, story }. For the question that is asked before anything happens. */
export function newIn(mine, manifest, base, texts) {
  const { version, ways } = compared(mine, manifest, base, texts);
  const kinds = (one, kind) => one.nodes.filter((id) => version.nodes[id].kind === kind);
  const fresh = ways.filter((one) => !one.there);
  const { wrong } = fresh.length ? takenIn(mine, manifest, base, texts) : { wrong: null };
  return {
    by: [...new Set((fresh.length ? fresh : ways).map((one) => one.by).filter(Boolean))],
    ways: ways.map((one) => ({
      choice:
        say(mine.story, mine.story.nodes[one.choice]?.title) ||
        say(version, version.nodes[one.choice].title) ||
        say(version, version.nodes[one.choice].prompt),
      label: say(version, one.it.label),
      scenes: kinds(one, 'scene').length,
      endings: kinds(one, 'ending').map((id) => say(version, version.nodes[id].title)),
      there: one.there,
    })),
    wrong,
  };
}
/** `wrong`: { code, name }: no_choice (it is gone from my story), full (six options are there), no_scene (it leads back to a scene I no longer have), stuck (a viewer would get stuck in it), else null. */
export function takenIn(mine, manifest, base, texts) {
  const { version, theirs, ways } = compared(mine, manifest, base, texts);
  const next = cloneJson(mine.story);
  const files = new Set();
  let first = null;
  const no = (code, name = '') => ({ story: null, files: [], first: null, wrong: { code, name } });
  const free = (kind) => {
    const letter = LETTER[kind] ?? 'x';
    for (let n = 1; ; n += 1) if (!Object.hasOwn(next.nodes, `${letter}${n}`)) return `${letter}${n}`;
  };
  for (const way of ways.filter((one) => !one.there)) {
    const at = next.nodes[way.choice];
    const name = say(version, version.nodes[way.choice].title) || say(version, version.nodes[way.choice].prompt);
    if (at?.kind !== 'choice') return no('no_choice', name);
    if (at.options.length >= OPTIONS) return no('full', name);
    const called = new Map();
    for (const id of way.nodes) {
      const to = Object.hasOwn(next.nodes, id) ? free(version.nodes[id].kind) : id;
      called.set(id, to);
      next.nodes[to] = null;
    } // taken, so that the next one gets another
    const id = way.option.split('.')[1];
    const letter = at.options.some((one) => one.id === id) ? [...'abcdefgh'].find((one) => !at.options.some((had) => had.id === one)) : id;
    const to = (node) => called.get(node) ?? node;
    const pick = (text) => (text === way.option ? `${way.choice}.${letter}` : `${to(text.split('.')[0])}.${text.split('.')[1]}`);
    const lost = (node) => (called.has(node) || mine.story.nodes[node]?.kind === version.nodes[node]?.kind ? null : node);
    for (const old of way.nodes) {
      const now = called.get(old);
      const node = version.nodes[old];
      for (const [, link] of JSON.stringify(
        renamed(
          node,
          (one) => `\u0001${one}\u0001`,
          (one) => one,
        ),
      ).matchAll(/\\u0001(\w+)\\u0001/g))
        if (lost(link)) return no('no_scene', say(version, version.nodes[link]?.title) || link);
      next.nodes[now] = { ...renamed(node, to, pick), ...(node.kind === 'ending' && way.by && !node.author ? { author: way.by } : {}) };
      const clip = theirs.studio.clips[old];
      if (clip) {
        next.studio.clips[now] = cloneJson(clip);
        if (clip.cut) next.studio.clips[now].cut.of = cutMark(next, now, clip.cut);
      }
      const music = node.kind === 'scene' && !next.studio.music?.[node.music] ? theirs.studio.music?.[node.music] : null; // a piece I have is mine, whatever file of the package has its name
      if (music) (next.studio.music ??= {})[node.music] = music;
      for (const [, path] of JSON.stringify([clip ?? {}, music ?? {}]).matchAll(new RegExp(`"${base}([^"]+)"`, 'g'))) files.add(path);
    }
    at.options.push(renamed({ ...way.it, id: letter }, to, pick));
    first ??= { choice: way.choice, option: letter, scene: to(way.it.to) };
    const used = JSON.stringify([way.it, ...way.nodes.map((one) => version.nodes[one])]);
    for (const [variable, value] of Object.entries(version.variables ?? {}))
      if (!next.variables?.[variable] && used.includes(`"${variable}"`)) (next.variables ??= {})[variable] = value;
  }
  if (!first) return { story: mine.story, files: [], first: null, wrong: null };
  if (next.credits?.ai === 'none' && ['assisted', 'generated'].includes(version.credits?.ai))
    next.credits = { ...next.credits, ai: 'assisted' }; // until now nobody had asked one
  const listed = new Set(manifest.files.map((one) => one.path));
  if ([...files].some((path) => !listed.has(path))) return no('stuck');
  const opened = openStory(next);
  if (!opened.ok) return no('stuck');
  const errors = (story) =>
    new Set(
      walkStory(published(story))
        .findings.filter((one) => one.level === 'error')
        .map((one) => `${one.code} ${one.place}`),
    );
  const before = errors(mine.story);
  return [...errors(opened.story)].some((one) => !before.has(one))
    ? no('stuck')
    : { story: opened.story, files: [...files], first, wrong: null };
}
