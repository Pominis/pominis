/**
 * A scene that somebody has edited in Cut, and that has gone on in the story since: both live on. Three time lines are known: the one that was
 * made of the story then (`made`), the one somebody has cut out of it (`cut`), and the one the story would have made today (`now`). Whatever
 * differs between the first two is somebody's work: it is said again on today's clips and captions, which are found by what they are (the line's
 * words, the picture's file), not by their numbers. OpenFilm's own merge by clips (plugins/film/server/person-merge.mjs) then puts the film
 * together. What has no place any more is handed back in `lost`, so that it can be said and brought back; nothing is dropped without a word.
 */
import { declarations, filmHtml, kindOf, merge3, readFilmFile } from '../film/lib/film-core.mjs';
import { cssRules, cueEscape, cuePlain, readVtt, vttSeconds, vttTime, writeVtt } from '../film/lib/captions.mjs';
import { alike as likeness, pairs } from './kept.mjs';

const EPS = 0.02;
const LEAST = 0.5; // seconds a picture keeps at the least
const round = (n) => Math.round(n * 1000) / 1000;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const near = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < EPS;
/** A clip of ours by its name: what it is, which one, and what comes behind its number (a second round of a loop, the last picture of a clip). */
const OURS = /^(pic|line|sound|bed)-(\d+)((?:-\d+|-end)?)$/;
const TAKE = /^film(?:-\d+)?$/; // the clips a scene is (cut.mjs)
const filmName = (n) => `film${n ? `-${n + 1}` : ''}`;
const TOKEN = /\b((?:pic|line|sound|bed)-\d+(?:-\d+|-end)?|music(?:-\d+)?)(?=--)/g; // a keyframe is called after its clip

// ---------------------------------------------------------------- what is what

/** What a time line was made of, read from itself, where nothing else is noted (before 23 December 2026). */
export function madeOf(film, vtt) {
  const cues = readVtt(vtt).cues;
  const clips = readFilmFile(film).value?.tracks.flatMap((track) => track.clips) ?? [];
  const lineAt = (at) => Math.max(1, cues.findLastIndex((cue) => cue.start <= at + EPS) + 1);
  const numbered = (kind) =>
    clips.filter((one) => OURS.exec(one.id)?.[1] === kind && !OURS.exec(one.id)[3]).sort((a, b) => OURS.exec(a.id)[2] - OURS.exec(b.id)[2]);
  const pictures = numbered('pic').map(({ src, at = 0 }) => ({ item: src.replace(/^(\.\.\/)+/, ''), from: lineAt(at) }));
  const sounds = [];
  for (const kind of ['sound', 'bed'])
    for (const { id, src, at = 0 } of numbered(kind))
      sounds[OURS.exec(id)[2] - 1] = { item: src.replace(/^(\.\.\/)+/, ''), from: lineAt(at), ...(kind === 'bed' ? { loop: true } : {}) };
  const films = clips.filter((one) => TAKE.test(one.id)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map(({ src }) => src.replace(/^(\.\.\/)+/, '')); // prettier-ignore
  return { lines: null, pictures, ...(films.length ? { films } : {}), sounds: Array.from(sounds, (one) => one ?? { item: '' }) };
}

/** Which of today's lines each old one is (both counted from 0): the same words, else nearly the same, else alone between two that are the same. */
export function linesTo(old, now) {
  const to = new Map();
  const free = new Set(now.keys());
  const put = (a, b) => {
    to.set(a, b);
    free.delete(b);
  };
  const table = Array.from({ length: old.length + 1 }, () => new Array(now.length + 1).fill(0));
  for (let a = old.length - 1; a >= 0; a -= 1)
    for (let b = now.length - 1; b >= 0; b -= 1)
      table[a][b] = old[a] === now[b] ? table[a + 1][b + 1] + 1 : Math.max(table[a + 1][b], table[a][b + 1]);
  for (let a = 0, b = 0; a < old.length && b < now.length; ) {
    if (old[a] === now[b]) put(a++, b++);
    else if (table[a + 1][b] >= table[a][b + 1]) a += 1;
    else b += 1;
  }
  const left = () => old.map((_line, a) => a).filter((a) => !to.has(a));
  for (const a of left()) {
    const found = [...free].filter((b) => old[a] === now[b]).sort((x, y) => Math.abs(x - a) - Math.abs(y - a))[0];
    if (found !== undefined) put(a, found);
  } // it has changed its place
  const like = left()
    .flatMap((a) => [...free].map((b) => ({ a, b, is: likeness(old[a], now[b]) })))
    .filter(({ is }) => is >= 0.55)
    .sort((x, y) => y.is - x.is || Math.abs(x.a - x.b) - Math.abs(y.a - y.b));
  for (const { a, b } of like) if (!to.has(a) && free.has(b)) put(a, b);
  for (let a = 0; a < old.length; ) {
    // as many old ones as new ones between two that are known: they were written anew, each in its place
    if (to.has(a)) {
      a += 1;
      continue;
    }
    let end = a;
    while (end < old.length && !to.has(end)) end += 1;
    const from = a ? to.get(a - 1) + 1 : 0;
    const until = end < old.length ? to.get(end) : now.length;
    const gap = [];
    for (let b = from; b < until; b += 1) if (free.has(b)) gap.push(b);
    if (gap.length === end - a) gap.forEach((b, n) => put(a + n, b));
    a = end;
  }
  return to;
}

/** From the names of the old clips to today's: { of: Map(old name → new name), another: names whose picture is another one now }. */
function namesTo(made, now, lines) {
  const of = new Map();
  const another = new Set();
  const wordsAt = (from) => (lines.has((from ?? 1) - 1) ? `line ${lines.get((from ?? 1) - 1)}` : ''); // a line is called by where it is today
  const views = now.of.pictures.map((one) => ({ ...one, words: `line ${(one.from ?? 1) - 1}` }));
  const had = made.of.pictures.map((one, n) => ({ ...one, n, said: wordsAt(one.from), words: wordsAt(one.from) }));
  const isOne = (view, one) =>
    [view.item, view.video].some((file) => file && (file === one.item || file === one.video)) ||
    (view.item && one.item && keyOf(view.item) === keyOf(one.item));
  const found = pairs(views, had, isOne).of;
  for (const [n, one] of found) of.set(`pic-${one.n + 1}`, `pic-${n + 1}`);
  const open = views.map((_view, n) => n).filter((n) => !found.has(n)); // another picture at the same place: what was done to the place stays
  for (const one of had)
    if (!of.has(`pic-${one.n + 1}`) && one.said) {
      const n = open.find((at) => views[at].words === one.said);
      if (n !== undefined) {
        of.set(`pic-${one.n + 1}`, `pic-${n + 1}`);
        another.add(`pic-${n + 1}`);
        open.splice(open.indexOf(n), 1);
      }
    }
  for (const [a, b] of lines) of.set(`line-${a + 1}`, `line-${b + 1}`);
  const taken = new Set();
  made.of.sounds.forEach((one, a) => {
    const all = now.of.sounds
      .flatMap((other, b) =>
        !taken.has(b) && other.item === one.item && Boolean(other.loop) === Boolean(one.loop)
          ? [{ b, far: Math.abs((other.from ?? 1) - 1 - (lines.get((one.from ?? 1) - 1) ?? 0)) }]
          : [],
      )
      .sort((x, y) => x.far - y.far);
    if (all.length) {
      taken.add(all[0].b);
      of.set(`${one.loop ? 'bed' : 'sound'}-${a + 1}`, `${one.loop ? 'bed' : 'sound'}-${all[0].b + 1}`);
    }
  });
  // the clips a scene is: the same file, first to last; one clip in the place of another is that clip
  const [had_, has] = [made, now].map((one) => one.of.films ?? []);
  const left = new Set(has.keys());
  had_.forEach((item, a) => {
    const b = has.findIndex((file, n) => left.has(n) && file === item);
    if (b >= 0) left.delete(b), of.set(filmName(a), filmName(b));
  });
  if (had_.length === has.length)
    had_.forEach((_item, a) => {
      if (!of.has(filmName(a)) && left.has(a)) of.set(filmName(a), filmName(a));
    });
  return {
    of,
    another,
    name: (id) => {
      if (TAKE.test(id)) return of.get(id) ?? (made.of.films ? null : id);
      const [, kind, n, rest] = OURS.exec(id) ?? [];
      if (!kind) return /^music(-\d+)?$/.test(id) ? id : null;
      const to = of.get(`${kind}-${n}`);
      return to ? to + rest : null;
    },
  };
}
const DRAWN = /^assets\/image\/(.+)-[0-9a-f]{8}(?:-[0-9a-z-]+)?\.\w+$/;
const keyOf = (item) => DRAWN.exec(item ?? '')?.[1] ?? item;

/**
 * How much later (or earlier) than the story has it each thing of a row stands today. `rows`: { id, line, at, by } in their old order: the line it is
 * at, where it stood in the cut, how much somebody had moved it. One thing alone that was moved is moved; where all that follows was, too, something
 * was cut out or put in at that line: that goes with the line, wherever it is today, and away with it, but for what somebody has put in (`put`).
 */
function moves(rows, lines, put) {
  let prev = 0;
  const steps = [];
  const own = new Map();
  rows.forEach((row, n) => {
    const next = rows[n + 1]?.by;
    const alone = next !== undefined && near(prev, next) && !near(row.by, prev);
    own.set(row.id, alone ? row.by - prev : 0);
    if (alone || near(row.by, prev)) return;
    const from = n ? rows[n - 1].at : 0;
    const inside = put
      .filter((clip) => (clip.at ?? 0) >= from - EPS && (clip.at ?? 0) <= row.at + EPS)
      .reduce((sum, clip) => sum + (spanOf(clip) ?? 0), 0);
    steps.push({ after: n - 1, line: n ? rows[n - 1].line : -1, by: row.by - prev, kept: Math.max(0, Math.min(row.by - prev, inside)) });
    prev = row.by;
  });
  return new Map(
    rows.flatMap((row, n) => {
      const line = lines.get(row.line);
      if (line === undefined) return [];
      return [
        [
          row.id,
          round(
            own.get(row.id) +
              steps.reduce((sum, step) => {
                const at = step.line < 0 ? -1 : lines.get(step.line);
                if (at === undefined) return sum + (step.after < n ? step.kept : 0);
                return sum + (at < line || (at === line && step.after < n) ? step.by : 0);
              }, 0),
          ),
        ],
      ];
    }),
  );
}

// ---------------------------------------------------------------- a clip

const spanOf = ({ time, speed = 1 }) => (time?.length === 2 ? (time[1] - time[0]) / speed : null);
const isSeen_ = (track) => !track.captions && !track.clips.some((clip) => kindOf(clip) === 'sound');
const endOf = (clip) => (clip.at ?? 0) + (spanOf(clip) ?? 0);
/** A picture stands this long: a still one simply does, a film goes on to where its file ends and is slowed for the rest, as when it was laid there. */
function stretched(clip, seconds, whole = null) {
  const long = Math.max(LEAST, seconds);
  const [from = 0, to = 0] = clip.time ?? [];
  const speed = clip.speed ?? 1;
  if (kindOf(clip) !== 'video') return { ...clip, time: [from, round(from + long * speed)] };
  const last = Math.max(whole ?? to, to);
  const until = Math.min(last, from + long * speed);
  const slower = (until - from) / long;
  const { speed: _s, ...rest } = clip;
  return { ...rest, time: [from, round(until)], ...(Math.abs(slower - 1) > 0.001 ? { speed: round(slower) } : {}) };
}
const styleOf = (text) => new Map(declarations(text ?? ''));
const styleText = (style) => [...style].map(([name, value]) => `${name}: ${value}`).join('; ');
const OF_BOX = /^(--fx-a[xy]|object-fit)$/; // where a slow movement has its middle belongs to where the picture lies

/** One clip of today with what somebody has done to it: `b` as it was made then, `m` as it was cut, `n` today; `by`: how much later it stands. `gone(kind)`: that does not fit any more. */
function onto(b, m, n, { another, tail, by, renamed, gone, whole }) {
  const out = structuredClone(n);
  const sound = kindOf(m) === 'sound';
  const put = (key, value) => {
    if (value === undefined) delete out[key];
    else out[key] = structuredClone(value);
  };
  const swapped = m.src !== b.src;
  if (swapped) out.src = m.src;
  const file = swapped || n.src === b.src || [m, n].every((one) => kindOf(one) === 'still'); // somebody's trim was made for this file
  if (!near(by, 0)) put('at', round(Math.max(0, (n.at ?? 0) + by)));
  for (const key of ['volume', 'disabled', 'reverse', 'class', 'size', 'stream']) if (!same(m[key], b[key])) put(key, m[key]);
  const [was, is] = [spanOf(b), spanOf(m)];
  const trimmed = !same(m.time, b.time) || !near(m.speed ?? 1, b.speed ?? 1);
  if (trimmed) {
    const [head, sped] = [!near(m.time?.[0], b.time?.[0]), !near(m.speed ?? 1, b.speed ?? 1)];
    if (sound || swapped || head || sped || tail || was === null || is === null) {
      if (file) {
        put('time', m.time);
        put('speed', m.speed);
      } else gone('start');
    } else if (!near(is, was)) Object.assign(out, stretched(out, spanOf(n) + is - was, whole(out.src)));
  }
  const moved = !same(m.box, b.box);
  if (moved && another) gone('box');
  else if (moved) put('box', m.box);
  const [sb, sm, sn] = [b, m, n].map((one) => styleOf(renamed(one.style)));
  for (const name of new Set([...sb.keys(), ...sm.keys()]))
    if (sm.get(name) !== sb.get(name) && !(another && OF_BOX.test(name))) {
      if (sm.has(name)) sn.set(name, sm.get(name));
      else sn.delete(name);
    }
  put('style', sn.size ? styleText(sn) : undefined);
  if (!same(m.overrides, b.overrides)) put('overrides', m.overrides && JSON.parse(renamed(JSON.stringify(m.overrides))));
  const attrs = { ...n.attrs };
  for (const key of new Set([...Object.keys(b.attrs ?? {}), ...Object.keys(m.attrs ?? {})]))
    if (m.attrs?.[key] !== b.attrs?.[key]) {
      if (m.attrs?.[key] === undefined) delete attrs[key];
      else attrs[key] = m.attrs[key];
    }
  put('attrs', Object.keys(attrs).length ? attrs : undefined);
  return out;
}
/** Whether somebody has done more to a clip than move or trim it, which other clips do to it as well. */
const worked = (b, m) => {
  const [x, y] = [b, m].map(({ at: _a, time: _t, ...rest }) => rest);
  return !same(x, y);
};

// ---------------------------------------------------------------- the captions

const ruleOf = (prelude, to) => prelude.replace(/::cue\(\s*#([\w-]+)\s*\)/g, (_all, id) => `::cue(#${to(id) ?? id})`);
/**
 * Today's captions with what somebody has done to them: their words, times, place and look, those they have divided, joined, taken away or added.
 * `lines`: old line → today's; `later`: how much later than the story has it each stands; `shift(at)`: how much later that moment of the cut comes today. A line that says something else by now keeps
 * its look and its place, not the words that were written for the old one.
 */
function captions(base, cut, now, lines, later, shift, lost, aside) {
  const [B, M, N] = [base, cut, now].map((vtt) => new Map(vtt.cues.map((cue) => [cue.id, cue])));
  const back = new Map([...lines].map(([a, b]) => [b, a]));
  const own = cut.cues.filter((cue) => !B.has(cue.id));
  const part = new Map(); // a caption that was divided: whose second half is this
  for (const cue of own)
    for (const [id, was] of B) {
      const first = M.get(id);
      if (
        first &&
        cue.start > first.start &&
        cue.start < first.start + was.end - was.start - EPS &&
        first.end < first.start + was.end - was.start - EPS
      )
        part.set(cue.id, id);
    }
  const stamped = (text, by) =>
    near(by, 0)
      ? text
      : text.replace(/<(\d[\d:.]*)>/g, (all, at) =>
          Number.isFinite(vttSeconds(at)) ? `<${vttTime(Math.max(0, vttSeconds(at) + by))}>` : all,
        ); // words that light up one by one
  const moved = (cue) => {
    const by = shift(cue.start);
    return { ...cue, start: round(cue.start + by), end: round(cue.end + by), text: stamped(cue.text, by) };
  };
  const say = (cues, was, line) => {
    const all = cues.map((cue) => cuePlain(cue.text).trim());
    lost.push({
      kind: 'words',
      words: all.join(/[\u3040-\u9fff]/.test(all[0]) ? '' : ' '),
      was,
      ...(line === undefined ? {} : { line: line + 1 }),
    });
  };
  for (const [n, was] of base.cues.entries())
    if (
      M.has(was.id) &&
      !lines.has(n) &&
      M.get(was.id).text === was.text &&
      cssRules(cut.styles.join('\n')).some(({ prelude }) => prelude.includes(`#${was.id})`))
    )
      lost.push({ kind: 'look', name: cuePlain(was.text).trim() });
  const settings = new Set(
    [...lines.keys()].flatMap((a) => {
      const [was, is] = [B.get(`l${a + 1}`), M.get(`l${a + 1}`)];
      return was && is ? [is.settings === was.settings ? null : is.settings] : [];
    }),
  );
  const all = settings.size === 1 ? [...settings][0] : null; // laid somewhere else, all of them: a new line, too
  const out = [];
  const stale = new Set();
  now.cues.forEach((today, b) => {
    const a = back.get(b);
    const id = `l${a + 1}`;
    const [was, is] = a === undefined ? [] : [B.get(id), M.get(id)];
    if (!was) {
      out.push(all ? { ...today, settings: all } : today);
      return;
    }
    const other = was.text !== today.text;
    const halves = own.filter((cue) => part.get(cue.id) === id);
    const [old, new_] = [was, today].map((cue) => cuePlain(cue.text).trim());
    if (!is) {
      // taken away, or joined to the one before it
      const over =
        other &&
        cut.cues.find(
          (cue) =>
            B.has(cue.id) &&
            cue.start < (was.start + was.end) / 2 &&
            cue.end > (was.start + was.end) / 2 &&
            cue.text !== B.get(cue.id).text,
        );
      if (over) {
        stale.add(over.id);
        out.push(today);
      }
      return;
    }
    const said = cuePlain(is.text).trim();
    const words = is.text !== was.text;
    const fits = !other || !(words || halves.length) || said === new_;
    const by = { start: later.get(id) ?? 0, long: is.end - is.start - (was.end - was.start) };
    if (!fits) {
      say([is, ...halves], old, b);
      halves.forEach((cue) => stale.add(cue.id));
    }
    const start = near(by.start, 0) ? today.start : round(Math.max(0, today.start + by.start));
    const end = round(start + today.end - today.start + (near(by.long, 0) || (!fits && halves.length) ? 0 : by.long));
    out.push({
      ...today,
      start,
      end: Math.max(end, round(start + 0.1)),
      settings: is.settings === was.settings ? today.settings : is.settings,
      text: words && fits ? stamped(is.text, start - is.start) : today.text,
    });
  });
  for (const id of stale) {
    const [was, is, b] = [B.get(id), M.get(id), lines.get(Number(id.slice(1)) - 1)];
    const at = b === undefined ? -1 : out.findIndex((cue) => cue.id === `l${b + 1}`);
    if (was && is && at >= 0) {
      say([is], cuePlain(was.text).trim(), b);
      out[at] = N.get(`l${b + 1}`);
    }
  }
  for (const [n, was] of base.cues.entries()) {
    const is = M.get(was.id);
    if (is && !lines.has(n) && is.text !== was.text)
      say([is, ...own.filter((cue) => part.get(cue.id) === was.id)], cuePlain(was.text).trim());
  }
  for (const one of aside)
    if (one.kind === 'words') {
      // the line says again what these words were written for
      const at = out.findIndex(
        (cue) => /^l\d+$/.test(cue.id) && (one.line === undefined || cue.id === `l${one.line}`) && cuePlain(cue.text).trim() === one.was,
      );
      if (at < 0) lost.push(one);
      else out[at] = { ...out[at], text: cueEscape(one.words) };
    }
  const gone = new Set(base.cues.filter((_cue, n) => !lines.has(n)).map((cue) => cue.id));
  for (const cue of own) if (!stale.has(cue.id) && !gone.has(part.get(cue.id))) out.push(moved(cue));
  const to = (id) => {
    const n = /^l(\d+)$/.exec(id)?.[1];
    const b = n && lines.get(n - 1);
    return b === undefined || !n ? null : `l${b + 1}`;
  };
  const [rb, rm, rn] = [base, cut, now].map((vtt) => cssRules(vtt.styles.join('\n')));
  const before = new Map(rb.map((one) => [one.prelude, one.block]));
  const today = new Map(rn.map((one) => [one.prelude, one.block]));
  const rules = rm
    .filter(({ prelude }) => {
      const id = /::cue\(\s*#([\w-]+)\s*\)/.exec(prelude)?.[1];
      return !id || out.some((cue) => cue.id === (to(id) ?? id));
    })
    .map(({ prelude, block }) => ({
      prelude: ruleOf(prelude, to),
      block: before.get(prelude) === block ? today.get(prelude) ?? block : block,
    }));
  const pick = (what) => (same(cut[what], base[what]) ? now[what] : cut[what]);
  return {
    header: pick('header'),
    notes: pick('notes'),
    regions: pick('regions'),
    styles: rules.length ? [rules.map(({ prelude, block }) => `${prelude} {${block}}`).join('\n')] : [],
    cues: out.sort((a, b) => a.start - b.start || a.end - b.end),
  };
}

// ---------------------------------------------------------------- the film

/**
 * `made`, `now`: { film, vtt, of } ({ lines: [as written], pictures, sounds } as the scene has them); `cut`: { film, vtt }. `long(src)`: how long a
 * file is, null when nobody knows. `aside`: what was handed back before; it is put to its thing when that is there again (the line has its voice).
 * `fresh`: this time line has just been made, and `aside` comes from the scene its lines stood in before.
 * Gives { film, vtt, lost }: lost: { kind: 'words', words, was, line? }, { kind: 'clip', name, was, clip, line? }, { kind: 'own', name, clip | cue, words, by } or { kind: 'look' | 'box' | 'start', name }.
 * Null: one of them cannot be read, or what comes of it could not; then the cut stays as it is.
 */
export function join({ made, cut, now, aside: had = [], fresh = false, long = () => null }) {
  const [b, m, n] = [made.film, cut.film, now.film].map((text) => readFilmFile(text).value);
  if (!b || !m || !n) return null;
  const [vb, vm, vn] = [made.vtt, cut.vtt, now.vtt].map(readVtt);
  const lost = [];
  const plain = (vtt) => vtt.cues.map((cue) => cuePlain(cue.text).trim());
  const lines = made.of.lines && now.of.lines ? linesTo(made.of.lines, now.of.lines) : linesTo(plain(vb), plain(vn));
  const { another, name } = namesTo(made, now, lines);
  const renamed = (text) => text?.replace(TOKEN, (id) => name(id) ?? id);
  const byName = (film) => new Map(film.tracks.flatMap((track) => track.clips.map((clip) => [clip.id, clip])));
  const [B, M, N] = [b, m, n].map(byName);

  const lineOf = (id) => {
    const [, kind, n] = OURS.exec(id) ?? [];
    return kind === 'line' ? n - 1 : kind ? (made.of[kind === 'pic' ? 'pictures' : 'sounds'][n - 1]?.from ?? 1) - 1 : -1;
  };
  // how much later than the story has them somebody's cut has the pictures, the voices, the sounds and the captions
  const put = [...M.values()].filter((clip) => !B.has(clip.id) && kindOf(clip) !== 'sound');
  const later = new Map();
  const wordsBy = moves(
    vb.cues.flatMap((cue, line) => {
      const is = vm.cues.find((one) => one.id === cue.id);
      return is ? [{ id: cue.id, line, at: is.start, by: is.start - cue.start }] : [];
    }),
    lines,
    put,
  );
  for (const kind of ['pic', 'line', 'sound']) {
    const rows = [...B.values()]
      .flatMap((clip) => {
        const [, is] = OURS.exec(clip.id) ?? [];
        const cut_ = M.get(clip.id);
        return is === kind && cut_
          ? [{ id: clip.id, line: lineOf(clip.id), was: clip.at ?? 0, at: cut_.at ?? 0, by: (cut_.at ?? 0) - (clip.at ?? 0) }]
          : [];
      })
      .sort((x, y) => x.was - y.was);
    for (const [id, by] of moves(rows, lines, put)) later.set(id, by);
  }
  // how much later a moment of the cut comes today: as much as the line it stands in. What stands at the very beginning stays there
  const steps = vb.cues
    .flatMap((cue, a) => {
      const today = lines.has(a) && vn.cues[lines.get(a)];
      const is = vm.cues.find((one) => one.id === cue.id);
      return today
        ? [is ? { at: is.start, by: today.start + (wordsBy.get(cue.id) ?? 0) - is.start } : { at: cue.start, by: today.start - cue.start }]
        : [];
    })
    .sort((x, y) => x.at - y.at);
  const shift = (at) => (at < EPS ? 0 : steps.findLast((one) => one.at <= at + EPS)?.by ?? steps[0]?.by ?? 0);

  const aside = had.map((one) => {
    const line = one.line && lines.get(one.line - 1);
    const { line: _l, ...rest } = one;
    return line === undefined ? rest : { ...rest, line: line + 1 };
  });

  // what somebody has put there themselves belongs to the line it stands in: when that line is gone, and all that is left of the scene ends before it, it lies aside with it
  const end = Math.max(0, ...n.tracks.flatMap((track) => track.clips.map(endOf)), ...vn.cues.map((cue) => cue.end));
  const standsAt = (at) => {
    const all = vb.cues
      .map((cue, line) => ({ line, words: cuePlain(cue.text).trim(), at: (vm.cues.find((one) => one.id === cue.id) ?? cue).start }))
      .sort((x, y) => x.at - y.at);
    return all.findLast((one) => one.at <= at + EPS) ?? null;
  };
  const adrift = (at, to) => {
    const line = standsAt(at);
    return line && !lines.has(line.line) && to > end - 0.05
      ? { words: line.words, nth: made.of.lines?.[line.line], by: round(at - line.at) }
      : null;
  };
  const lineNow = (one) =>
    vn.cues.find((cue, line) =>
      one.nth !== undefined && now.of.lines ? now.of.lines[line] === one.nth : one.words && cuePlain(cue.text).trim() === one.words,
    );

  const mine = [];
  const known = new Set(); // the cut, said of today's clips
  for (const track of m.tracks) {
    if (track.captions) {
      mine.push(structuredClone(track));
      continue;
    }
    const clips = [];
    const row = [...track.clips].sort((x, y) => (x.at ?? 0) - (y.at ?? 0));
    let gone_ = 0; // a clip of the scene that is taken out leaves no hole
    row.forEach((clip, place) => {
      const was = B.get(clip.id);
      const before = row[place - 1];
      const close =
        before && spanOf(before) !== null && Math.abs(endOf(before) - (clip.at ?? 0)) < 0.05
          ? clips.find((one) => one.was === before.id)?.clip
          : null;
      if (!was) {
        // somebody has put it there: behind what it followed at once, else as far into its line as it was
        const at = close ? endOf(close) : (clip.at ?? 0) + shift(clip.at ?? 0);
        const off = close ? null : adrift(clip.at ?? 0, at);
        if (off) {
          lost.push({ kind: 'own', name: clip.attrs?.['data-name'] ?? clip.id, clip: structuredClone(clip), ...off });
          return;
        }
        const own = { ...structuredClone(clip), at: round(Math.max(0, at)) };
        if (own.style) own.style = renamed(own.style);
        if (own.overrides) own.overrides = JSON.parse(renamed(JSON.stringify(own.overrides)));
        clips.push({ was: clip.id, clip: own });
        return;
      }
      const to = name(clip.id);
      const today = to && N.get(to);
      const take = TAKE.test(clip.id);
      if (!today && take) gone_ += spanOf(clip) ?? 0;
      if (!today) {
        if (worked(was, clip)) {
          const line = lines.get(lineOf(clip.id));
          lost.push({
            kind: 'clip',
            name: clip.attrs?.['data-name'] ?? clip.id,
            was,
            clip: structuredClone(clip),
            ...(line === undefined ? {} : { line: line + 1 }),
          });
        }
        return;
      }
      known.add(to);
      const gone = (kind) => lost.push({ kind, name: today.attrs?.['data-name'] ?? to });
      clips.push({
        was: clip.id,
        clip: onto(was, clip, today, {
          another: another.has(to),
          by: take ? (clip.at ?? 0) - gone_ - (today.at ?? 0) : later.get(clip.id) ?? (clip.at ?? 0) - (was.at ?? 0),
          tail: M.has(`${clip.id}-b`),
          renamed,
          gone,
          whole: long,
        }),
      });
    });
    if (clips.length) mine.push({ ...structuredClone(track), clips: clips.map((one) => one.clip) });
  }
  for (const id of B.keys()) {
    const to = name(id);
    if (to && N.has(to)) known.add(to);
  } // also what somebody has taken away: it is not new
  // a clip that came to the scene since stands behind the one it follows there, and what stood there makes room; else behind all that lies there
  const until = (clip) => {
    const whole = kindOf(clip) === 'video' ? long(clip.src) : null; // one that was laid there whole does not say how long it is
    return (clip.at ?? 0) + (spanOf(clip) ?? Math.max(0, (whole ?? 0) - (clip.time?.[0] ?? 0)) / (clip.speed ?? 1));
  };
  let before = null;
  for (const [id, today] of N) {
    if (!TAKE.test(id)) continue;
    const row = mine.find((track) => !track.captions && track.clips.some((clip) => clip.id === before)) ?? mine.findLast(isSeen_);
    const lead = row?.clips.find((clip) => clip.id === before);
    if (!known.has(id)) {
      known.add(id);
      const at = round(lead ? until(lead) : Math.max(0, ...(row?.clips ?? []).map(until)));
      if (lead)
        for (const clip of row.clips)
          if ((clip.at ?? 0) > at - EPS && clip !== lead) clip.at = round((clip.at ?? 0) + (spanOf(today) ?? 0));
      const clip = { ...structuredClone(today), at };
      if (row) row.clips.push(clip);
      else mine.push({ clips: [clip] });
    }
    if (mine.some((track) => track.clips?.some((clip) => clip.id === id))) before = id;
  }
  for (const [id, today] of N) {
    // a loop that goes round once more, as the scene is longer: as loud as its other rounds, and gone or cut short as they are
    const loop = /^(music|bed-\d+)-\d+$/.exec(id)?.[1];
    if (known.has(id) || !loop) continue;
    const rounds = [...B.keys()].filter((one) => {
      const to = name(one);
      return to === loop || to?.startsWith(`${loop}-`);
    });
    if (!rounds.length) continue;
    const left = rounds.filter((one) => M.has(one));
    known.add(id);
    if (left.length < rounds.length || rounds.some((one) => !same(M.get(one).time, B.get(one).time) || M.get(one).src !== B.get(one).src))
      continue;
    const row = mine.find((track) => track.clips.some((clip) => clip.id === loop));
    const first = M.get(rounds[0]);
    const was = B.get(rounds[0]);
    if (row)
      row.clips.push({
        ...structuredClone(today),
        ...Object.fromEntries(
          ['volume', 'disabled'].flatMap((key) => (same(first[key], was[key]) || first[key] === undefined ? [] : [[key, first[key]]])),
        ),
      });
  }
  for (const one of aside)
    if (one.kind === 'clip') {
      // its thing is there again: the same file, or a voice for the line that had lost its own
      const voice = one.clip.id.startsWith('line-') && one.line !== undefined ? `line-${one.line}` : null;
      const today = [...N.values()].find(
        (clip) => (!known.has(clip.id) || fresh) && (clip.id === voice || (clip.src === one.was.src && kindOf(clip) === kindOf(one.was))),
      );
      if (!today) {
        lost.push(one);
        continue;
      }
      known.add(today.id);
      const clip = onto(one.was, one.clip, today, { by: 0, renamed, gone: () => {}, whole: long });
      const with_ = n.tracks.find((track) => track.clips.some((other) => other.id === today.id)).clips.map((other) => other.id);
      const row = mine.find((track) => track.clips.some((other) => with_.includes(other.id)));
      if (row && fresh) row.clips = row.clips.map((other) => (other.id === clip.id ? clip : other));
      else if (row) row.clips.push(clip);
      else mine.push({ clips: [clip] });
    } else if (one.kind === 'own' && one.clip) {
      const cue = lineNow(one);
      let id = one.clip.id;
      while (M.has(id) || N.has(id)) id += '-b';
      if (cue) mine.unshift({ clips: [{ ...one.clip, id, at: round(cue.start + one.by) }] });
      else lost.push(one);
    } else if (one.kind !== 'words' && one.kind !== 'own') lost.push(one);
  const base = {
    ...n,
    tracks: n.tracks
      .map((track) => (track.captions ? track : { ...track, clips: track.clips.filter((clip) => known.has(clip.id)) }))
      .filter((track) => track.captions || track.clips.length),
  };
  const [kb, km, kn] = [b, m, n].map((film) => film.keyframes ?? {});
  const frames = { ...kn };
  for (const key of new Set([...Object.keys(kb), ...Object.keys(km)]))
    if (kb[key] !== km[key]) {
      const to = renamed(`${key}`);
      if (km[key] === undefined) delete frames[to];
      else frames[to] = km[key];
    }
  const { value } = merge3(
    base,
    { ...m, stage: same(m.stage, b.stage) ? n.stage : m.stage, tracks: mine, ...(Object.keys(frames).length ? { keyframes: frames } : {}) },
    n,
  );
  seamless(value, m, name, long);
  const film = filmHtml(value, now.film);
  if (readFilmFile(film).problems.length) return null;
  const said = captions(vb, vm, vn, lines, wordsBy, shift, lost, aside);
  said.cues = said.cues.filter((cue) => {
    const was = /^l\d+$/.test(cue.id) ? null : vm.cues.find((one) => one.id === cue.id);
    const off = was && !vb.cues.some((one) => one.id === cue.id) && adrift(was.start, cue.start);
    if (off) lost.push({ kind: 'own', name: cuePlain(was.text).trim(), cue: was, ...off });
    return !off;
  });
  for (const one of aside)
    if (one.kind === 'own' && one.cue) {
      const cue = lineNow(one);
      let id = one.cue.id;
      while (said.cues.some((other) => other.id === id)) id += 'b';
      if (cue)
        said.cues.push({ ...one.cue, id, start: round(cue.start + one.by), end: round(cue.start + one.by + one.cue.end - one.cue.start) });
      else lost.push(one);
    }
  said.cues.sort((x, y) => x.start - y.start);
  return { film, vtt: writeVtt(said), lost, shift, lines };
}

/** Where one picture followed the other at once it still does: nobody has left a black moment there, and none comes of a line that is longer now. */
function seamless(film, cut, name, long) {
  const open = new Set();
  for (const track of cut.tracks) {
    const row = [...track.clips].sort((x, y) => (x.at ?? 0) - (y.at ?? 0));
    row.forEach((clip, n) => {
      const next = row[n + 1];
      if (next && spanOf(clip) !== null && Math.abs((next.at ?? 0) - endOf(clip)) > 0.05) open.add(name(clip.id) ?? clip.id);
    });
  }
  for (const track of film.tracks) {
    if (!track.clips.some((clip) => clip.id.startsWith('pic-')) || track.clips.some((clip) => kindOf(clip) === 'sound')) continue;
    track.clips.sort((x, y) => (x.at ?? 0) - (y.at ?? 0));
    track.clips.forEach((clip, n) => {
      const next = track.clips[n + 1];
      if (!next || open.has(clip.id) || spanOf(clip) === null || kindOf(clip) === 'page') return;
      const lacks = (next.at ?? 0) - endOf(clip);
      if (Math.abs(lacks) > EPS) track.clips[n] = stretched(clip, spanOf(clip) + lacks, long(clip.src));
    });
  }
}
