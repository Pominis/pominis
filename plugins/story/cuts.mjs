/**
 * The time lines of scenes: made of the story when somebody opens one in Cut, and from then on theirs. When the scene goes on in the story, what
 * they have done there is carried over to it (join.mjs); what has no place any more is put aside and can be brought back.
 *
 *   .openfilm/cuts.json               { s1: { story, film, made, lines, of, aside } }
 *     story: what the scene was when its time line was made or last met it; made, lines: that time line as the story has it, before anybody has
 *     cut in it; film: its hash; of: its lines, pictures and sounds, by what they are; aside: what was put aside (join.mjs `lost`)
 *   .openfilm/cut-before/s1.json      { film, lines, note }   the cut before it met the changed scene, or before a list of cuts was laid on it: the way back
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { keepAside, writeAtomic } from 'openfilm/plugin-server';
import { editProjectFilm, filmHtml, filmReplaced, readFilmFile } from '../film/lib/film-core.mjs';
import { cueEscape, readVtt, writeVtt } from '../film/lib/captions.mjs';
import { GROUND, backFromCut, dressed, filled, renumbered, sceneToCut as sceneMade, seconds } from './cut.mjs';
import { looked } from './drawn.mjs';
import { join as joined, madeOf } from './join.mjs';

const CUTS = '.openfilm/cuts.json';
const BEFORE = '.openfilm/cut-before';
const FILM = 'film.html';
const LINES = 'lines.vtt';
export const hash = (value) =>
  createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex')
    .slice(0, 16);
export const textOf = (file) => readFile(file, 'utf8').catch(() => null);
const partOf = (story, id, made = 4) =>
  hash([
    made,
    story.nodes[id]?.text,
    { ...story.studio?.clips?.[id], cut: undefined },
    story.nodes[id]?.music && story.studio?.music?.[story.nodes[id].music],
  ]);
/** The scene is still what its time line was made of, also by one from before the pictures had their crops and moves there (3). */
export const sameAs = (was, story, id) => was?.story === partOf(story, id) || was?.story === partOf(story, id, 3);
export const cutsOf = async (root) => {
  try {
    return JSON.parse(await readFile(join(root, CUTS), 'utf8'));
  } catch {
    return {};
  }
};
export const noteCut = async (root, id, value) => {
  const all = await cutsOf(root);
  await mkdir(join(root, '.openfilm'), { recursive: true });
  await writeAtomic(join(root, CUTS), `${JSON.stringify({ ...all, [id]: value }, null, 1)}\n`);
};
/** Files that are about to be made anew, whole, in the history of the project, by their names there (`s1 film.html`). */
export const aside = async (root, paths, message) => {
  const kept = (
    await Promise.all(
      paths.map(async (path) => [path.replace(/^timelines\//, '').replace(/\//g, ' '), await readFile(join(root, path)).catch(() => null)]),
    )
  ).filter(([, text]) => text !== null);
  if (kept.length) await keepAside(root, Object.fromEntries(kept), message);
};
/** Whether somebody has cut there: the pictures or the captions are not as they were made. Null: nobody knows, of one from before that was noted. */
export const touched = (was, film, vtt) => (was?.film !== hash(film) ? true : was.lines === undefined ? null : was.lines !== vtt);

const turns = new Map();
/** One change of a project's time lines after the other: the page asks twice as easily as once. */
const inTurn = (root, work) => {
  const next = (turns.get(root) ?? Promise.resolve()).then(work);
  turns.set(
    root,
    next.catch(() => {}),
  );
  return next;
};
const read = async (root, id) => {
  const at = join(root, 'timelines', id);
  const [film, vtt] = await Promise.all([FILM, LINES].map((name) => textOf(join(at, name))));
  return { at, film, vtt };
};
/** Written by us, so that OpenFilm takes it for the time line as it is and not for somebody's change to lay beside the person's. */
async function write(at, film, vtt) {
  await mkdir(at, { recursive: true });
  if (vtt !== null) await writeAtomic(join(at, LINES), vtt);
  filmReplaced(at); // before it, too: OpenFilm's watcher may read the file in the moment between, and laid the person's old clips on it again (1 in 24)
  await writeAtomic(join(at, FILM), film);
  filmReplaced(at);
}
/** The scene as a time line, and beside it what a scene in words alone stands on. */
async function sceneToCut(root, story, id) {
  const made = await sceneMade(root, story, id);
  const at = join(root, 'timelines', id);
  if (made.ground && (await textOf(join(at, GROUND))) !== made.ground) {
    await mkdir(at, { recursive: true });
    await writeAtomic(join(at, GROUND), made.ground);
  }
  return made;
}
const noteOf = (story, id, made, more = {}) => ({
  story: partOf(story, id),
  film: hash(made.film),
  made: made.film,
  lines: made.captions,
  of: made.of,
  ...more,
});
/** How long the films and sounds of a time line are: a picture that stands longer now goes on as far as there is more of it. */
async function lengths(at, ...films) {
  const files = [...new Set(films.flatMap((film) => [...film.matchAll(/<video\b[^>]*\ssrc="([^"#]+)/g)].map((one) => one[1])))];
  const all = new Map(await Promise.all(files.map(async (src) => [src, await seconds(join(at, src)).catch(() => null)])));
  return (src) => all.get(src) ?? null;
}

/**
 * The time line of a scene, as somebody opens it: made of the story, or as they have cut it, on today's scene. Gives { made: true } and, when the
 * scene had gone on since, `joined`: { lost } or `kept`: true (it could not be put together: it stands as they left it).
 */
export const openCut = (root, story, id, anew = false) => inTurn(root, () => opened(root, story, id, anew));
async function opened(root, story, id, anew) {
  const at = join(root, 'timelines', id);
  const make = async () => {
    const made = await sceneToCut(root, story, id);
    await write(at, made.film, made.captions);
    await noteCut(root, id, noteOf(story, id, made));
    return { made: true };
  };
  if (anew) {
    // their colours are kept by the names of clips
    const looks = await readdir(join(at, 'looks')).catch(() => []);
    await aside(
      root,
      [FILM, LINES, ...looks.map((name) => `looks/${name}`)].map((name) => `timelines/${id}/${name}`),
      'the time line before it was made anew',
    );
    await rm(join(at, 'looks'), { recursive: true, force: true });
    await rm(join(root, BEFORE, `${id}.json`), { force: true });
    return make();
  }
  const { film, vtt } = await read(root, id);
  if (film === null) {
    await make();
    return movedHere(root, story, id);
  }
  const was = (await cutsOf(root))[id];
  if (
    was ? sameAs(was, story, id) : (await looked(root, story, id, null)).more.length === 0 && backFromCut(story, id, film, vtt ?? '').same
  ) {
    if (!was && vtt !== null) return make(); // from before anything was noted, and nobody has cut there
    if (touched(was, film, vtt) === false && !/<(img|video|iframe)\b/.test(film)) return make(); // a scene in words from before it had its length
    const now = filled(film, story);
    const words = vtt === null ? null : dressed(vtt, story, id);
    if (now === film && words === vtt) return { made: true };
    await write(at, now, words);
    await noteCut(root, id, {
      ...was,
      ...(was?.film === hash(film) ? { film: hash(now) } : {}),
      ...(was?.lines === vtt ? { lines: words } : {}),
    });
    return { made: true };
  }
  const changed = touched(was, film, vtt);
  if (changed === false) return make();
  if (changed === null) {
    await aside(root, [`timelines/${id}/${FILM}`, `timelines/${id}/${LINES}`], 'the time line before it was made anew');
    return make();
  }
  if (!was?.made || !was.lines || vtt === null) return { made: true, kept: true }; // what it was made of is not known
  const made = await sceneToCut(root, story, id);
  const base = { film: was.made, vtt: was.lines, of: was.of ?? madeOf(was.made, was.lines) };
  const said = joined({
    made: base,
    cut: { film, vtt },
    now: { film: made.film, vtt: made.captions, of: made.of },
    aside: was.aside,
    long: await lengths(at, film, made.film),
  });
  if (!said) return { made: true, kept: true };
  await aside(root, [`timelines/${id}/${FILM}`, `timelines/${id}/${LINES}`], 'the cut before the scene had changed');
  await mkdir(join(root, BEFORE), { recursive: true });
  await writeAtomic(join(root, BEFORE, `${id}.json`), JSON.stringify({ film, lines: vtt, note: was }));
  for (const track of readFilmFile(film).value.tracks) {
    // captions in another language, made there: they go with their lines
    const src = track.captions?.src;
    if (!src || src === LINES || /^(\.\.|\/|[a-z]+:)/.test(src)) continue;
    const text = await textOf(join(at, src));
    if (text === null) continue;
    const words = readVtt(text);
    await writeAtomic(
      join(at, src),
      writeVtt({
        ...words,
        cues: words.cues.flatMap((cue) => {
          const n = /^l(\d+)$/.exec(cue.id)?.[1];
          const line = n && said.lines.get(n - 1);
          if (n && line === undefined) return [];
          const by = said.shift(cue.start);
          return [{ ...cue, id: n ? `l${line + 1}` : cue.id, start: cue.start + by, end: cue.end + by }];
        }),
      }),
    );
  }
  await write(at, said.film, said.vtt);
  await noteCut(root, id, noteOf(story, id, made, said.lost.length ? { aside: said.lost } : {}));
  const had = new Set((was.aside ?? []).map((one) => JSON.stringify([one.kind, one.words, one.name])));
  const fresh = said.lost.filter((one) => !had.has(JSON.stringify([one.kind, one.words, one.name])));
  return { made: true, joined: { lost: fresh.map(told) } };
}
/**
 * A scene that is opened for the first time may have been made of another one (it was made two, or lines were moved into it): what somebody had done
 * there to lines and pictures that are here now comes along.
 */
async function movedHere(root, story, id) {
  const here = (await cutsOf(root))[id];
  for (const [other, was] of Object.entries(await cutsOf(root)))
    if (other !== id && story.nodes[other]?.kind === 'scene' && was.made && !sameAs(was, story, other))
      await opened(root, story, other, false);
  const all = await cutsOf(root);
  const from = Object.entries(all).flatMap(([other, was]) =>
    other === id
      ? []
      : (was.aside ?? [])
          .filter((one) => one.line === undefined && ['words', 'clip', 'own'].includes(one.kind))
          .map((one) => ({ other, one })),
  );
  if (!from.length) return { made: true };
  const now = { film: here.made, vtt: here.lines, of: here.of };
  const said = joined({
    made: now,
    cut: now,
    now,
    aside: from.map(({ one }) => one),
    fresh: true,
    long: await lengths(join(root, 'timelines', id), here.made),
  });
  const left = new Set((said?.lost ?? []).map((one) => JSON.stringify([one.words, one.was, one.name])));
  const came = said ? from.filter(({ one }) => !left.has(JSON.stringify([one.words, one.was, one.name]))) : [];
  if (!came.length) return { made: true };
  await write(join(root, 'timelines', id), said.film, said.vtt);
  for (const other of new Set(came.map((one) => one.other))) {
    const rest = all[other].aside.filter((one) => !came.some((two) => two.one === one));
    await noteCut(root, other, { ...all[other], aside: rest.length ? rest : undefined });
  }
  return { made: true, joined: { lost: [], from: came[0].other } };
}
/** What was put aside, as the page names it. */
const told = ({ kind, line, words, was, name }) => ({
  kind,
  ...(line ? { line } : {}),
  ...(kind === 'words' ? { words, was } : { name }),
  back: kind === 'words' ? Boolean(line) : kind === 'clip' || kind === 'own',
});
/** For the bar above the time line: what lies aside, and whether there is a cut to go back to. */
export const asideOf = async (root, id) => ({
  aside: ((await cutsOf(root))[id]?.aside ?? []).map(told),
  before: existsSync(join(root, BEFORE, `${id}.json`)),
});

/** Something that was put aside comes back to the time line (`back`), or nobody wants it any more. `n`: which; without it all of them. */
export const settleAside = (root, id, n, back) =>
  inTurn(root, async () => {
    const was = (await cutsOf(root))[id];
    const list = was?.aside ?? [];
    const one = list[n];
    const { at, film, vtt } = await read(root, id);
    if (back && one?.kind === 'words' && one.line && vtt !== null) {
      const words = readVtt(vtt);
      if (!words.cues.some((cue) => cue.id === `l${one.line}`)) return false;
      await write(
        at,
        film,
        writeVtt({ ...words, cues: words.cues.map((cue) => (cue.id === `l${one.line}` ? { ...cue, text: cueEscape(one.words) } : cue)) }),
      );
    } else if (back && one?.cue && vtt !== null) {
      const words = readVtt(vtt);
      let name = one.cue.id;
      while (words.cues.some((cue) => cue.id === name)) name += 'b';
      await write(at, film, writeVtt({ ...words, cues: [...words.cues, { ...one.cue, id: name }].sort((a, b) => a.start - b.start) }));
    } else if (back && one?.clip && film !== null) {
      const { value } = readFilmFile(film);
      if (!value) return false;
      const ids = new Set(value.tracks.flatMap((track) => track.clips.map((clip) => clip.id)));
      let name = `back-${one.clip.id}`;
      while (ids.has(name)) name += '-b';
      const next = filmHtml({ ...value, tracks: [{ clips: [{ ...one.clip, id: name }] }, ...value.tracks] }, film);
      if (readFilmFile(next).problems.length) return false;
      await write(at, next, vtt);
    } else if (back) return false;
    const left = n === undefined ? [] : list.filter((_one, m) => m !== n);
    await noteCut(root, id, { ...was, aside: left.length ? left : undefined });
    return true;
  });
/**
 * A list of cuts laid on the time line of a scene (cutlist.mjs). `edits(film)`: OpenFilm's edits for the film as it is. `open`: the page that shows it
 * makes them itself, so that its ⌘Z knows them; here they are only said. How it was before is kept either way.
 */
export const layCut = (root, story, id, edits, open = false) =>
  inTurn(root, async () => {
    await opened(root, story, id, false);
    const { at, film, vtt } = await read(root, id);
    const { value } = readFilmFile(film);
    if (!value) throw new Error('the time line cannot be read');
    const ops = edits(value);
    await mkdir(join(root, BEFORE), { recursive: true });
    await writeAtomic(join(root, BEFORE, `${id}.json`), JSON.stringify({ film, lines: vtt, note: (await cutsOf(root))[id] }));
    if (!open) await editProjectFilm(at, null, ops);
    return ops;
  });
/** The cut as it was before the scene had changed: what has changed since is not on it, until the story changes again. */
export const cutBefore = (root, story, id) =>
  inTurn(root, async () => {
    const file = join(root, BEFORE, `${id}.json`);
    let kept;
    try {
      kept = JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return false;
    }
    const { at } = await read(root, id);
    await aside(root, [`timelines/${id}/${FILM}`, `timelines/${id}/${LINES}`], 'the cut that had met the changed scene');
    await write(at, kept.film, kept.lines);
    await noteCut(root, id, { ...kept.note, story: partOf(story, id) });
    await rm(file, { force: true });
    return true;
  });
/**
 * The story has the times of the cut now: what it would make of the scene today is what the next change is compared with. Pictures that have changed
 * places are called by their new ones on the time line, too.
 */
export const cutTaken = (root, story, id, order = null) =>
  inTurn(root, async () => {
    const was = (await cutsOf(root))[id];
    const { at, film, vtt } = await read(root, id);
    if (film === null) return;
    const next = order ? renumbered(film, order) : film;
    if (next !== film) await write(at, next, vtt);
    const made = await sceneToCut(root, story, id);
    await noteCut(root, id, { ...noteOf(story, id, made), ...(was?.aside ? { aside: was.aside } : {}) });
  });
