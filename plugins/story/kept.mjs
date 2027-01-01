/**
 * What is there stays there. A film belongs to its picture, a voice to its words, a part chosen by hand to its picture and line; a story changes
 * around them: other words, other lines, another plan, a scene written anew by somebody who has left half of it out. So the program notes
 * how each scene stands, and when it puts pictures in their places again it takes along what stood there, or finds what has fallen out on the
 * way. What a person takes away with their own hands stays away, and stays to be had at its picture.
 *
 *   .openfilm/story-kept.json  { scenes: { s1: { own, list: [picture as in the story + { words, said }], more } }, emptied: [scene], films: [{ file, item, scene, from, at, words, said }], out: [{ item, scene, from, at, words }], takes: { "zh-CN": { line: { file, scene, film } } } }
 *   words: the line it stands at, as it was last; said: the words it was made for. more: the rest of the scene (its sounds with their lines, how it was
 *   cut, a film of the person's own). emptied: scenes a person has taken all pictures out of. films: those that stand nowhere in their scene and were not taken
 *   away. out: pictures that stand in their scene no more, and where they stood: a clip made of one goes there (pominis/money/shots.mjs). takes: voices that were recorded or said again, which no name leads back to (voices.mjs finds all others by their words).
 *
 * Studio's own folder: no part of the story, of a turn or of a version, so that none of them can lose it.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { clipSound, isSeen, linesOf } from './core.mjs';
import { pictureOf, standing } from './pictures.mjs';
import { lineOf } from './voices.mjs';

const FILE = '.openfilm/story-kept.json';
const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? '');
const linesIn = (story, id, language = story.languages.default) => {
  const { text } = story.nodes[id] ?? {};
  return linesOf(typeof text === 'string' ? (language === story.languages.default ? text : '') : say(text, language)).map(
    (line) => line.whole,
  );
};
const bare = ({ words: _w, said: _s, told: _t, ...one }) => one;
export async function readKept(root) {
  try {
    const said = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    return {
      scenes: { ...said?.scenes },
      emptied: said?.emptied ?? [],
      films: said?.films ?? [],
      out: said?.out ?? [],
      takes: { ...said?.takes },
    };
  } catch {
    return { scenes: {}, emptied: [], films: [], out: [], takes: {} };
  }
}
const queue = new Map();
/** One change at a time; written only when something is another. */
function change(root, work) {
  const turn = (queue.get(root) ?? Promise.resolve()).then(async () => {
    const was = await readKept(root);
    const next = work(was);
    if (JSON.stringify(next) === JSON.stringify(was)) return next;
    await mkdir(join(root, '.openfilm'), { recursive: true });
    const part = join(root, `${FILE}.${randomUUID().slice(0, 6)}`);
    await writeFile(part, JSON.stringify(next));
    await rename(part, join(root, FILE));
    return next;
  });
  queue.set(
    root,
    turn.catch(() => {}),
  );
  return turn;
}

// ---------------------------------------------------------------- the same view, after a change

const keyOf = (item) => pictureOf(item)?.key ?? item;
/** Which of `had` each view goes on as: the same picture at the same words, else the nearest to where it stood. { of: view number → one of had, left } */
export function pairs(views, had, same = (view, one) => keyOf(view.item) === keyOf(one.item)) {
  const all = views.flatMap((view, n) =>
    had.flatMap((one, m) =>
      same(view, one)
        ? [
            {
              n,
              m,
              far:
                (view.words && view.words === one.said
                  ? 0
                  : view.words && view.words === one.words
                  ? 0.1
                  : 1 + Math.abs((view.from ?? 1) - (one.from ?? 1))) +
                Math.abs((view.at ?? 0) - (one.at ?? 0)) / 2 +
                Math.abs(n - m) / 100,
            },
          ]
        : [],
    ),
  );
  const of = new Map();
  const taken = new Set();
  for (const { n, m } of all.sort((a, b) => a.far - b.far))
    if (!of.has(n) && !taken.has(m)) {
      of.set(n, had[m]);
      taken.add(m);
    }
  return { of, left: had.filter((_, m) => !taken.has(m)) };
}
/** The pictures of a scene as they stand in the story, each with the words it stood at when it was last looked at; of a scene that has lost them all, how it stood then. */
export function stands(kept, story, id) {
  const pictures = story.studio?.clips?.[id]?.pictures ?? [];
  const known = kept.scenes[id]?.list ?? [];
  if (!pictures.length) return known;
  const lines = linesIn(story, id);
  const place = (one) => JSON.stringify([one.item, one.from ?? 1, one.at ?? 0]);
  const by = new Map(known.map((one) => [place(one), one]));
  return pictures.map((one) => {
    const was = by.get(place(one));
    return { ...one, words: was?.words ?? lines[(one.from ?? 1) - 1] ?? '', said: was?.said ?? lines[(one.from ?? 1) - 1] ?? '' };
  });
}
/** Films to the views of their pictures: those that stood in the scene (`had`), and of those that have fallen out what belongs here. `list`: pictures with their `words`; one that has a film keeps it. */
export function withFilms(list, scene, { had = [], films = [], there = () => true }) {
  const open = list.flatMap((view, n) => (view.video ? [] : [{ ...view, n }]));
  const shown = new Set(list.flatMap((view) => view.video ?? []));
  const all = [...had.flatMap((one) => (one.video ? [{ ...one, file: one.video }] : [])), ...films].filter(
    (one) => !shown.has(one.file) && there(one.file),
  );
  const { of } = pairs(
    open,
    all,
    (view, one) =>
      view.item === one.item && (one.scene === undefined || one.scene === scene || one.words === view.words || one.said === view.words),
  );
  const next = [...list];
  const put = new Set();
  for (const [n, one] of [...of].sort(([a], [b]) => a - b)) {
    if (one.scene !== undefined && put.has(one.file)) continue;
    put.add(one.file);
    const { n: at, ...view } = open[n];
    next[at] = { ...view, video: one.file };
  }
  return next;
}
/** Things that stood at lines, each at its words again, else at its number; what has no line any more is left out. */
function atWords(list, lines) {
  const used = new Set();
  return list.flatMap((one) => {
    let at = one.from ?? 1;
    if (lines[at - 1] !== one.words) {
      const found = lines.findIndex((line, n) => line === one.words && !used.has(`${n} ${one.at ?? 0}`));
      if (found >= 0) at = found + 1;
      else if (at > lines.length) return [];
    }
    used.add(`${at - 1} ${one.at ?? 0}`);
    return [{ ...bare(one), from: at }];
  });
}
/** What else a scene had that has lost everything, as operations: its sounds, how it was cut, a film of its own. */
export function restOf(kept, story, id, there = () => true) {
  const { sounds, cut, source } = kept.scenes[id]?.more ?? {};
  if (story.studio?.clips?.[id]?.sounds?.length) return [];
  const list = atWords(sounds ?? [], linesIn(story, id))
    .filter((one) => there(one.item))
    .map(({ from, ...one }) => ({ ...one, ...(from > 1 ? { from } : {}) }));
  return [
    ...(source && there(source.item) ? [{ op: 'bindScene', node: id, source }] : []),
    ...(list.length ? [{ op: 'setSounds', node: id, sounds: list }] : []),
    ...(cut && there(cut.item) ? [{ op: 'setCut', node: id, cut }] : []),
  ];
}
/** A scene that was arranged by hand, and has lost its pictures: as it stood, each at its words. Null: there is nothing to bring back. */
export function restored(kept, story, id, there = () => true) {
  const was = kept.scenes[id];
  if (!was?.own || story.studio?.clips?.[id]?.pictures?.length) return null;
  const list = atWords(
    was.list.filter((one) => there(one.item)),
    linesIn(story, id),
  ).map(({ video, ...one }) => ({ ...one, ...(video && there(video) ? { video } : {}) }));
  list.sort((a, b) => a.from - b.from || (a.at ?? 0) - (b.at ?? 0));
  return list.length
    ? list.map(({ from, at, dissolve, ...one }, n) => ({
        ...one,
        ...(n && from > 1 ? { from } : {}),
        ...(n && at ? { at } : {}),
        ...(n && dissolve ? { dissolve } : {}),
      }))
    : null;
}

// ---------------------------------------------------------------- how it stands is noted

/**
 * `placed`: how the program has put each scene (cast.json): another way is somebody's own. `made`: the line a film was ordered for, by its file.
 * `program`: the program itself has just put it so. What somebody has moved to another line is meant for that line; a film the program has taken along is not.
 */
export function noted(was, story, { placed = {}, made = new Map(), program = false } = {}) {
  const next = {
    scenes: { ...was.scenes },
    emptied: was.emptied.filter((id) => story?.nodes[id] && !story.studio.clips[id]?.pictures?.length),
    films: [...was.films],
    out: was.out ?? [],
    takes: structuredClone(was.takes),
  };
  for (const [id, node] of Object.entries(story?.nodes ?? {})) {
    if (node.kind !== 'scene') continue;
    const clip = story.studio.clips[id];
    if (clip) takesOf(next.takes, story, id, clip);
    if (!clip?.pictures?.length && !clip?.source) continue;
    const lines = linesIn(story, id);
    const now = (clip.pictures ?? []).map((one) => ({ ...one, words: lines[(one.from ?? 1) - 1] ?? '' }));
    const old = was.scenes[id]?.list ?? [];
    const { of } = pairs(now, old);
    const by = new Map([...of].map(([n, one]) => [one, now[n]]));
    const list = now.map((one, n) => {
      const had = of.get(n);
      const same =
        had &&
        had.item === one.item &&
        had.video === one.video &&
        ((had.from ?? 1) === (one.from ?? 1) || had.words === one.words || (program && Boolean(one.video)));
      return {
        ...one,
        said: same ? had.said : made.get(one.video) ?? one.words,
        ...(same && had.told === one.words ? { told: had.told } : {}),
      };
    });
    const films = new Set(list.flatMap((one) => one.video ?? []));
    // a film whose picture still stands at its words, without it: somebody has taken it away
    const gone = old
      .filter((one) => {
        const view = by.get(one);
        return one.video && !films.has(one.video) && !(view && view.item === one.item && view.words === one.words);
      })
      .map(({ video: file, item, from, at, words, said }) => ({
        file,
        item,
        scene: id,
        ...(from ? { from } : {}),
        ...(at ? { at } : {}),
        words,
        said,
      }));
    next.films = [
      ...next.films.filter((one) => one.scene !== id || (!films.has(one.file) && !gone.some((other) => other.file === one.file))),
      ...gone,
    ].slice(-400);
    next.out = without(
      next.out,
      id,
      old.filter((one) => !by.has(one)),
      now,
    );
    const { sounds, cut, source } = clip;
    next.scenes[id] = {
      own: placed[id] !== standing(clip.pictures),
      list,
      ...(sounds || cut || source
        ? {
            more: {
              ...(source ? { source } : {}),
              ...(cut ? { cut } : {}),
              ...(sounds ? { sounds: sounds.map((one) => ({ ...one, words: lines[(one.from ?? 1) - 1] ?? '' })) } : {}),
            },
          }
        : {}),
    };
  }
  return next;
}
/** Where the pictures `gone` stood that a scene has no more; what stands in it again (`now`) is not out. */
const without = (out, scene, gone, now = []) =>
  [
    ...out.filter((one) => one.scene !== scene || ![...now, ...gone].some((other) => other.item === one.item)),
    ...gone
      .filter((one) => !now.some((other) => other.item === one.item))
      .map(({ item, from, at, words }) => ({ item, scene, ...(from ? { from } : {}), ...(at ? { at } : {}), words })),
  ].slice(-200);
/** Voices no name leads back to. One that is taken from its line while the scene stands is taken away; one that goes with its whole scene is not. What is said in a film (`film`) goes with it. */
function takesOf(takes, story, id, clip) {
  const films = new Map((clip.pictures ?? []).flatMap(({ video }) => (video ? [[clipSound(video).voice, video]] : [])));
  for (const language of new Set([...Object.keys(clip.voices ?? {}), ...Object.keys(takes)])) {
    const has = clip.voices?.[language] ?? {};
    const mine = (takes[language] ??= {});
    const lines = new Set(linesIn(story, id, language));
    for (const [words, file] of Object.entries(has))
      if (lineOf(file) === null) mine[words] = { file, scene: id, ...(films.has(file) ? { film: films.get(file) } : {}) };
      else if (mine[words]?.scene === id) delete mine[words];
    const lost = !Object.keys(has).length && lines.size > 1;
    for (const [words, one] of Object.entries(mine))
      if (one.scene === id && !Object.hasOwn(has, words))
        if ((!lost && lines.has(words)) || (one.film && clip.pictures?.length && !films.has(one.file))) delete mine[words];
    if (!Object.keys(mine).length) delete takes[language];
  }
}
export const remember = (root, story, more) => (story ? change(root, (was) => noted(was, story, more)) : readKept(root));
/** A film that has come when its picture was gone. */
export const setAside = (root, film) =>
  change(root, (was) => ({ ...was, films: [...was.films.filter((one) => one.file !== film.file || one.scene !== film.scene), film] }));
/** A person has taken all pictures out of a scene: they do not come back by themselves; its films stay to be had. */
export const emptied = (root, ids) =>
  change(root, (was) => ({
    ...was,
    scenes: Object.fromEntries(Object.entries(was.scenes).filter(([id]) => !ids.includes(id))),
    emptied: [...new Set([...was.emptied, ...ids])],
    out: ids.reduce((out, id) => without(out, id, was.scenes[id]?.list ?? []), was.out),
  }));
/** Another story takes the place of this one: how its scenes stood says nothing any more. */
export const another = (root) => change(root, (was) => ({ ...was, scenes: {}, emptied: [], films: [], out: [] }));

// ---------------------------------------------------------------- what no longer fits is said

export const signs = (text) => [
  ...text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, ''),
];
/** How much of two lines is the same, in its order: 1 all of it. */
export function alike(a, b) {
  const [x, y] = [signs(a), signs(b)];
  if (!x.length || !y.length) return x.length === y.length ? 1 : 0;
  let row = new Array(y.length + 1).fill(0);
  for (const one of x) {
    const next = [0];
    for (let n = 1; n <= y.length; n += 1) next[n] = one === y[n - 1] ? row[n - 1] + 1 : Math.max(row[n], next[n - 1]);
    row = next;
  }
  return (2 * row[y.length]) / (x.length + y.length);
}
const LEAST = 0.55;
/** Pictures and films that stand at a line that says something else by now: { scene, number, film, said, words }. A picture only where it is the line: what stands in brackets is seen and not heard. */
export function unfit(kept, story) {
  return Object.keys(story?.nodes ?? {}).flatMap((id) =>
    story.studio.clips[id]?.pictures?.length && !story.studio.clips[id].source
      ? stands(kept, story, id).flatMap(({ item, video, from = 1, said, told }, n) => {
          const words = linesIn(story, id)[from - 1] ?? '';
          if (!said || !words || !(video || isSeen(words) || isSeen(said)) || alike(said, words) >= LEAST) return [];
          return [{ scene: id, number: n + 1, item, film: video ?? null, said, words, told: told === words }];
        })
      : [],
  );
}
/** They fit all the same (`what`: 'said'), or it was said to the assistant (`what`: 'told'). `ones`: { scene, number } */
export const settleFit = (root, story, ones, what = 'said') =>
  change(root, (was) => {
    const next = structuredClone(
      noted(was, story, {
        placed: Object.fromEntries(
          Object.entries(was.scenes)
            .filter(([, one]) => !one.own)
            .map(([id]) => [id, standing(story.studio.clips[id]?.pictures)]),
        ),
      }),
    );
    for (const { scene, number } of ones) {
      const one = next.scenes[scene]?.list[number - 1];
      if (one) one[what] = one.words;
    }
    return next;
  });
/** Whether a file of it is in the project. */
export const thereIn = (root) => (path) => existsSync(join(root, path));
