/**
 * What a story is drawn from, read from the project's files: who and where (`story/looks.json`, the assistant's words), whom the person has
 * agreed to (`story/cast.json`, written by the program after a press), and how each scene is told in pictures (`story/pictures/<scene>.json`,
 * the assistant's plan). Checked here before anything costs money. The rules of a plan are the old Studio's (story/still_plan.py); new are
 * pictures shared between scenes, a number of pictures for the whole story, and that nobody is drawn before they are agreed to.
 *
 * A picture is kept under a name made of what it is drawn from (scene, number, words, faces), so what is there is never ordered twice, and
 * what no longer fits (another face, other words) is known without asking anybody. Money, services and the making are pominis/money's.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { clipSound, isFilm, isSeen, linesOf, namesIn, readingSeconds } from './core.mjs';
import { choiceTop, frameOf, wordsTop } from './eyes/frame.mjs';
import { known } from './eyes/known.mjs';
import { asksOf, readTaps, settleTaps, tapsWanted } from './kinds.mjs';
import { pairs, readKept, restOf, restored, stands, thereIn, withFilms } from './kept.mjs';
import { aside } from './meeting.mjs';
import { pictureOf } from './names.mjs';
import { SHOT, shotsFor } from './outline.mjs';
import { readVoice } from './voices.mjs';

export const LOOKS = 'story/looks.json';
export const CAST = 'story/cast.json';
export const planFile = (scene) => `story/pictures/${scene}.json`;

const VIEW = 2.5; // seconds one picture is seen
const SLOW = 6.5; // longer than this on one is worth a word
const MOST_LOOKS = 14;
const MOST = 40;
export const SHOWN = 4; // and of so many people and places together: each is drawn first, and what the way to this scene costs at most is said before
export const OPENING = 5; // of the first scene, which somebody sees before they decide on the rest: a few pictures, shown whole and closer
export const FILMED = 8; // the same where it is filmed: each picture is a shot, and is shown once
const PARTS = ['top', 'middle', 'bottom', 'left', 'right'];
const KINDS = ['person', 'place', 'thing', 'voice'];
const ID = /^[0-9a-z][0-9a-z_-]{0,15}$/;
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = (value, signs = 8) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, signs);
const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? Object.values(value ?? {})[0] ?? '');

// ---------------------------------------------------------------- names of files

export { pictureOf };
/** The last frame of a picture that moves, with which the next scene goes on (ends.mjs): the same picture, a moment later. */
export const isEnd = (path) => /-end-[0-9a-f]{6}\.png$/.test(path ?? '');
export const lookOut = (name) => `look-${hash(name, 6)}`;

// ---------------------------------------------------------------- who and where

/** The names in a prompt, each behind an @: { shows, strange }. The longest name that fits counts, so 林夏 is not 林夏的妈妈. */
export function mentions(prompt, names) {
  const byLength = [...names].sort((a, b) => b.length - a.length);
  const shows = [];
  const strange = [];
  for (let at = prompt.indexOf('@'); at >= 0; at = prompt.indexOf('@', at + 1)) {
    const rest = prompt.slice(at + 1);
    const name = byLength.find((one) => rest.toLowerCase().startsWith(one.toLowerCase()));
    if (name) {
      if (!shows.includes(name)) shows.push(name);
    } else strange.push(/^[^\s@，,。.、；;：:!！?？（）()'"“”]{0,20}/.exec(rest)[0]);
  }
  return { shows, strange };
}
/** What stands in `looks.json`, made sound: { style, looks, wrong }. */
export function readLooks(raw, { people = [], speakers = {} } = {}) {
  const wrong = [];
  if (!plain(raw)) return { style: '', looks: [], wrong: ['It has to be one JSON object with `style` and `looks`.'] };
  const style = typeof raw.style === 'string' ? raw.style.trim() : '';
  if (!style) wrong.push('`style` is missing: one line on how the whole story looks.');
  const looks = [];
  const seen = new Set();
  for (const [n, one] of (Array.isArray(raw.looks) ? raw.looks : []).entries()) {
    const name = typeof one?.name === 'string' ? one.name.trim() : '';
    const kind = one?.kind ?? 'person';
    const look = typeof one?.look === 'string' ? one.look.trim() : '';
    if (!name || name.length > 40 || name.includes('@')) {
      wrong.push(`looks[${n}] needs a \`name\`.`);
      continue;
    }
    if (seen.has(name.toLowerCase())) {
      wrong.push(`"${name}" stands there twice.`);
      continue;
    }
    seen.add(name.toLowerCase());
    if (!KINDS.includes(kind)) wrong.push(`"${name}": \`kind\` is ${KINDS.join(', ')}.`);
    if (kind !== 'voice' && look.length < 12) wrong.push(`"${name}": \`look\` is missing: what one sees of them, as a painter needs it.`);
    const of = typeof one.of === 'string' && one.of.trim();
    looks.push({ name, kind, look, voice: readVoice(one.voice), ...(of ? { of } : {}) });
  }
  // somebody, a place or a thing as it is later: another coat, a wound, ten years on. The same one, drawn from the first look
  const firsts = looks.filter((one) => !one.of);
  for (const { name, kind, of } of looks)
    if (of && !(kind !== 'voice' && firsts.some((one) => one.name === of && one.kind === kind)))
      wrong.push(
        `"${name}": \`of\` is the name of the one it is the same as, who stands in \`looks\` with a look of their own and the same \`kind\`.`,
      );
  if (!looks.length) wrong.push('`looks` is empty: everybody and every place one sees more than once.');
  if (firsts.length > MOST_LOOKS)
    wrong.push(`${firsts.length} are too many to agree on; at most ${MOST_LOOKS}. Leave out who is seen once and named by nobody.`);
  const inStyle = looks.filter((one) => one.name.length > 1 && style.toLowerCase().includes(one.name.toLowerCase())).map((one) => one.name);
  if (inStyle.length)
    wrong.push(
      `\`style\` holds ${inStyle.join(
        ', ',
      )}: it is only lens, texture and colour, for every picture of the story; places and people have their \`look\`.`,
    );
  const has = (name) => looks.some((one) => one.name === name);
  for (const name of people)
    if (!has(name)) wrong.push(`"${name}" is in the outline and not here. Who is only heard gets \`"kind": "voice"\`.`);
  for (const [name, lines] of Object.entries(speakers))
    if (lines > 2 && !has(name) && !people.includes(name))
      wrong.push(`"${name}" speaks ${lines} lines and is not here. Who is only heard gets \`"kind": "voice"\`.`);
  if (looks.length && !looks.some((one) => one.kind === 'place'))
    wrong.push('No place is there: add the places one comes back to, so that they stay the same.');
  return {
    style,
    styled: style && raw.picked?.words === style ? String(raw.picked.name ?? '') : '',
    picked: style && raw.picked?.words === style ? String(raw.picked.id ?? '') : '',
    looks,
    wrong,
    narrator: readVoice(raw.narrator),
  }; // `picked`: from OpenFilm's window of styles, by its name there
}
export const readCast = (raw) => ({
  people: Object.fromEntries(
    Object.entries(plain(raw?.people) ? raw.people : {}).filter(([, one]) => plain(one) && typeof one.picture === 'string'),
  ),
  placed: plain(raw?.placed) ? raw.placed : {},
});
/** How the pictures of a scene stand, whatever file each is now: what was put there by the program is known again by it. */
export const standing = (list) =>
  hash(
    (list ?? []).map(({ item, items, from = 1, at = 0, area, dissolve }) => [
      pictureOf(item)?.key ?? item,
      from,
      at,
      area ?? null,
      Boolean(dissolve),
      ...(items ? [items] : []),
    ]),
  );
/** What a look is drawn from, a later one from the picture of the first, too: when that has changed since, it no longer is what they say. */
export const wordsOf = (look, style, first = look.first) => hash([look.kind, look.look, style, ...(look.of ? [first ?? null] : [])]);

// ---------------------------------------------------------------- how long, how many

/** The lines of a scene with the seconds each stands. */
export const timed = (story, id) =>
  linesOf(say(story.nodes[id]?.text, story.languages.default), namesIn(story)).map((line, at) => ({
    line: at + 1,
    who: line.name.replace(/ ?[(（].*$/, ''),
    whole: line.whole,
    seconds: Math.round(readingSeconds(line.whole) * 10) / 10,
  }));
/** How many pictures each scene may have: no more than its length needs, and the story no more than was agreed, but one for each of its lines in brackets; and about how many views it wants. `film`: as many as it has shots. */
export function shares(story, scenes, agreed, film = false) {
  const lines = Object.fromEntries(scenes.map((id) => [id, timed(story, id)]));
  if (film)
    return Object.fromEntries(
      scenes.map((id) => {
        const { least, most } = shotsFor(lines[id]);
        return [id, { seconds: Math.round(lines[id].reduce((sum, line) => sum + line.seconds, 0)), beats: most, least, most, film }];
      }),
    );
  const seen = (id) => new Set(lines[id].filter((line) => isSeen(line.whole)).map((line) => line.whole)).size;
  const seconds = Object.fromEntries(scenes.map((id) => [id, lines[id].reduce((sum, line) => sum + line.seconds, 0)]));
  const all = Object.values(seconds).reduce((sum, one) => sum + one, 0) || 1;
  const small = (id) => lines[id].length <= 3 && aside(story, id); // the short echo of a choice: told with pictures that are there
  return Object.fromEntries(
    scenes.map((id) => [
      id,
      small(id)
        ? { seconds: Math.round(seconds[id]), beats: Math.max(1, Math.round(seconds[id] / VIEW)), most: 1, echo: true }
        : {
            seconds: Math.round(seconds[id]),
            beats: Math.max(1, Math.round(seconds[id] / VIEW)),
            most: Math.max(2, seen(id), Math.min(MOST, Math.floor((agreed * seconds[id]) / all), Math.ceil((seconds[id] / VIEW) * 0.7))),
          },
    ]),
  );
}

// ---------------------------------------------------------------- the plan of a scene

const PAGE = /^story\/pages\/[\w-]+(?:\.[\w-]+)*\.html$/;
const OWN = /^assets\/[^\0]+\.(?:png|jpe?g|webp|mp4|mov|webm|m4v)$/i;
/** What a page is drawn to: another file when its words are others. Null: the page is not written. */
const drawnTo = (root, scene, id, page) => {
  try {
    return `assets/image/${scene}-p${id}-${hash(readFileSync(join(root, page), 'utf8'))}.jpg`;
  } catch {
    return null;
  }
};
/** Three numbers somebody has set by looking: the left edge, the upper edge and the width of the part, as shares of the picture. */
const isPart = (close) =>
  Array.isArray(close) &&
  close.length === 3 &&
  close.every((one) => typeof one === 'number' && one >= 0 && one <= 1) &&
  close[2] >= 0.2 &&
  close[0] + close[2] <= 1.001 &&
  close[1] + close[2] <= 1.001;
const word = (value) => (Number.isInteger(value) ? String(value) : typeof value === 'string' ? value.trim().toLowerCase() : null);
const LIGHT = (words, light) =>
  /\p{Script=Han}/u.test(words)
    ? `光线和时间：${light}\n人的脸和这张画面讲的东西，在手机上也要看得清，夜里也一样。`
    : `Light and hour: ${light}\nFaces and what this picture is about can be made out on a phone, at night as well.`; // without it whole nights came out black
/** The form of a plan, made sound. `wrong`: what keeps it from being used; `notes`: what is worth another look. `settled`: somebody has moved its pictures in the story, which is what counts from then on. */
export function readPlan(
  raw,
  {
    scene,
    lines,
    names,
    places = [],
    unseen = [],
    people = [],
    later = {},
    most,
    cast = 0,
    refs = 0,
    settled = false,
    film = false,
    taps = false,
  },
) {
  const wrong = [];
  const notes = [];
  const pictures = [];
  const views = [];
  if (!plain(raw)) return { pictures, views, wrong: ['It has to be one JSON object with `pictures` and `views`.'], notes };
  /** Who has another look in this scene: `"as": { "Rosa": "Rosa in black" }`. Whoever is named is drawn so. */
  const as = Object.entries(plain(raw.as) ? raw.as : {});
  for (const [name, look] of as)
    if (later[look] !== name)
      wrong.push(
        `\`as\`: "${look}" is no later look of "${name}".${
          Object.keys(later).length
            ? ` There ${Object.keys(later).length > 1 ? 'are' : 'is'}: ${Object.keys(later).join(', ')}.`
            : ` ${LOOKS} has none (\`of\`).`
        }`,
      );
  const now = Object.fromEntries(as);
  /* the hour, what is seen through the windows, where the light comes from: whoever draws knows nothing of the story and puts the sun into every window */
  const light = typeof raw.light === 'string' ? raw.light.trim() : '';
  if (light.length > 300) wrong.push('`light` is one line: the hour, what one sees through the windows, where the light comes from.');
  for (const [n, one] of (Array.isArray(raw.pictures) ? raw.pictures : []).entries()) {
    const id = word(one?.id);
    const prompt = typeof one?.prompt === 'string' ? one.prompt.trim() : '';
    const like = one?.like === undefined ? null : word(one.like);
    const place = `picture ${id ?? n + 1}`;
    if (!id || !ID.test(id) || pictures.some((other) => other.id === id)) {
      wrong.push(`pictures[${n}]: \`id\` is a short name used once, such as "3" or "3b".`);
      continue;
    }
    if (one?.page !== undefined) {
      // words that have to be read exactly: a web page, drawn on this computer
      const pages = [one.page, ...Object.values(plain(one.pages) ? one.pages : {})];
      if (!pages.every((page) => typeof page === 'string' && PAGE.test(page)))
        wrong.push(
          `${place}: \`page\` is a file such as "story/pages/letter.html", \`pages\` the same for other languages: { "en": "story/pages/letter.en.html" }.`,
        );
      pictures.push({ id, prompt: '', like: null, shows: [], page: String(one.page), ...(plain(one.pages) ? { pages: one.pages } : {}) });
      continue;
    }
    if (one?.own !== undefined) {
      // a picture or a clip of the person's own, shown as it is (given.mjs)
      if (typeof one.own !== 'string' || !OWN.test(one.own) || one.own.split('/').includes('..'))
        wrong.push(`${place}: \`own\` is a picture or a clip of the person's own in assets/, such as "assets/street.mp4".`);
      pictures.push({ id, prompt: '', like: null, shows: [], page: String(one.own), own: true });
      continue;
    }
    if (prompt.length < 6 || prompt.length > 1500) wrong.push(`${place}: \`prompt\` says what is seen, in 6 to 1500 signs.`);
    if (like !== null && !pictures.some((other) => other.id === like))
      wrong.push(`${place}: \`like\` is the id of a picture that stands before it.`);
    const { shows: named, strange } = mentions(prompt, names);
    const shows = [...new Set(named.map((name) => now[name] ?? name))];
    for (const name of strange) wrong.push(`${place} names @${name}, who is not in ${LOOKS}.`);
    for (const name of shows) if (unseen.includes(name)) wrong.push(`${place} shows @${name}, who is only heard.`);
    if (like === null && !shows.some((name) => places.includes(name)))
      wrong.push(
        `${place} names no place: say where it is with one of ${places
          .map((one) => `@${one}`)
          .join(', ')}, also for a hand or a thing seen close.`,
      );
    if (refs && shows.length + (like === null ? 0 : 1) > refs)
      wrong.push(
        `${place} needs ${shows.length + (like === null ? 0 : 1)} pictures to be drawn from; the service takes ${refs}. Show fewer.`,
      );
    pictures.push({ id, prompt: light && prompt ? `${prompt}\n${LIGHT(prompt, light)}` : prompt, like, shows });
  }
  const met = new Set(pictures.flatMap((one) => one.shows));
  if (cast && met.size > cast)
    wrong.push(
      `These pictures show ${met.size} people and places; at most ${cast} in this scene, one of them the place. Whoever else is there stands with their back to us or out of the picture, without an @name.`,
    );
  if (settled) return { pictures, views, wrong, notes };
  if (!light && pictures.some((one) => !one.page))
    notes.push(
      '`light` is missing beside `pictures`: the hour of this scene, what one sees through its windows, where the light comes from. Without it night becomes day.',
    );
  const own = new Map(pictures.map((one) => [one.id, one]));
  const starts = lines.map((_, n) => lines.slice(0, n).reduce((sum, line) => sum + line.seconds, 0));
  let before = -1;
  for (const [n, one] of (Array.isArray(raw.views) ? raw.views : []).entries()) {
    const show = word(one?.show);
    const line = one?.line;
    const at = one?.at ?? 0;
    const close = one?.close ?? null;
    const place = `views[${n}]`;
    if (!Number.isInteger(line) || line < 1 || line > lines.length) {
      wrong.push(`${place}: \`line\` is 1 to ${lines.length}.`);
      continue;
    }
    if (typeof at !== 'number' || at < 0) {
      wrong.push(`${place}: \`at\` is seconds after its line begins.`);
      continue;
    }
    if (at && at > lines[line - 1].seconds - 0.4)
      wrong.push(`${place}: line ${line} is over after ${lines[line - 1].seconds} s; at ${at} s nothing would be seen.`);
    const elsewhere = /^([a-z][a-z0-9_]*)\.([0-9a-z][0-9a-z_-]*)$/.exec(show ?? '');
    if (!show || (!own.has(show) && !(elsewhere && elsewhere[1] !== scene)))
      wrong.push(`${place}: \`show\` is the id of one of \`pictures\`, or another scene's as "s1.3".`);
    if (
      close !== null &&
      !isPart(close) &&
      (typeof close !== 'string' ||
        !close.trim() ||
        !close
          .trim()
          .split(/\s+/)
          .every((one) => PARTS.includes(one)))
    ) {
      wrong.push(
        `${place}: \`close\` is one or two of top, bottom, left, right, middle, or [left, top, width] in shares of the picture, such as [0.2, 0.1, 0.6], where left and width, and top and width, make at most 1.`,
      );
      continue;
    }
    const moment = starts[line - 1] + at;
    if (n === 0 && moment > 0) wrong.push('The first view stands at the beginning of line 1.');
    if (moment <= before) wrong.push(`${place}: the views stand in their order.`);
    before = moment;
    const last = views.at(-1);
    if (last && last.show === show && JSON.stringify(last.close) === JSON.stringify(close))
      wrong.push(`${place} is what stands there already.`);
    views.push({ line, at, show, close, dissolve: one?.dissolve === true, moment });
  }
  if (!views.length) wrong.push('`views` is empty: which picture stands from which line on.');
  if (pictures.length > most)
    wrong.push(
      `${pictures.length} pictures; at most ${most} for this scene. ${
        film
          ? 'Let one stand through several lines nobody says.'
          : 'Let one carry more views: come back to it, show it closer, or take one of another scene.'
      }`,
    );
  if (film && !wrong.length) wrong.push(...notShots({ pictures, views, lines, starts, people, later, taps }));
  const used = new Set(views.map((one) => one.show));
  const idle = pictures.filter((one) => !used.has(one.id) && !pictures.some((other) => other.like === one.id)).map((one) => one.id);
  if (idle.length) wrong.push(`Nothing shows ${idle.length > 1 ? 'the pictures' : 'picture'} ${idle.join(', ')}.`);
  if (!wrong.length && !film) {
    const end = lines.reduce((sum, line) => sum + line.seconds, 0);
    const slow = views.filter((one, n) => (views[n + 1]?.moment ?? end) - one.moment > SLOW);
    if (slow.length)
      notes.push(
        `One view stands longer than ${SLOW} s from line ${slow
          .map((one) => one.line)
          .join(', ')} on. A closer cut, a hand, the one who listens would keep it alive.`,
      );
    const bare = lines.filter(({ line, whole }) => isSeen(whole ?? '') && !views.some((one) => one.line === line && !one.at));
    if (bare.length)
      notes.push(
        `Line ${bare
          .map((one) => one.line)
          .join(
            ', ',
          )} stands in brackets and is only seen, but no view begins with it: what it says is never shown. Give it a picture of just that.`,
      );
    const who_ = (one) => one.shows.map((name) => later[name] ?? name); // whatever they look like by now
    const met = new Set(pictures.flatMap(who_));
    const blind = lines.filter(
      ({ who, line }) =>
        who &&
        met.has(who) &&
        !views.some(
          (one, n) =>
            one.moment < starts[line - 1] + lines[line - 1].seconds &&
            (views[n + 1]?.moment ?? end) > starts[line - 1] &&
            (own.has(one.show) ? who_(own.get(one.show)) : [who]).includes(who),
        ),
    );
    if (blind.length > Math.max(1, lines.length / 4))
      notes.push(
        `Who speaks line ${blind.map((one) => one.line).join(', ')} is not seen then. That is right only where the listener matters more.`,
      );
  }
  return { pictures, views, wrong, notes };
}

/**
 * What keeps the plan of a scene that is filmed from being a list of its shots. Each picture becomes a clip that begins with it, so none comes back, nearer or in another scene (but the one
 * in which one taps something, on which several scenes end); who says a line is seen saying it, in a shot of its own; and none is longer than a model makes one.
 */
function notShots({ pictures, views, lines, starts, people, later, taps }) {
  const wrong = [];
  const list = (all) => [...new Set(all)].join(', ');
  const own = new Map(pictures.map((one) => [one.id, one]));
  const at = (view) => views.filter((one) => one.show === view.show).map((one) => one.line);
  const back = views.filter(
    (one, n) => views.findIndex(({ show }) => show === one.show) === n && at(one).length > 1 && !own.get(one.show)?.page,
  );
  for (const one of back)
    wrong.push(
      `Picture ${one.show} stands at lines ${list(
        at(one),
      )}. In a film one picture is one shot, shown once: it goes on by itself through the lines nobody says, and what comes later has a picture of its own.`,
    );
  const near = views.filter((one) => one.close !== null);
  if (near.length) wrong.push(`\`close\` at line ${list(near.map((one) => one.line))}: a shot is shown whole, as it is drawn.`);
  const others = views.filter((one, n) => !own.has(one.show) && !(taps && n === views.length - 1));
  if (others.length)
    wrong.push(
      `Line ${list(others.map((one) => one.line))} shows a picture of another scene. In a film every shot has a picture of its own.`,
    );
  if (wrong.length) return wrong;
  const ends = starts.at(-1) + lines.at(-1).seconds;
  const shows = (id) => {
    const one = own.get(id);
    return one ? [...one.shows.map((name) => later[name] ?? name), ...(one.like ? shows(one.like) : [])] : [];
  };
  for (const { line, who, seconds } of lines) {
    if (!who) continue;
    const mine = views.filter((one) => one.line === line);
    if (!mine.length || mine[0].at || (line < lines.length && !views.some((one) => one.line === line + 1 && !one.at)))
      wrong.push(
        `${who} says line ${line}, which is a shot of its own: one picture begins with it, and another one with the line after it.`,
      );
    else if (people.includes(who) && !mine.some((one) => own.get(one.show)?.page || shows(one.show).includes(who)))
      wrong.push(`${who} says line ${line} and is not in its picture: show @${who} there, saying it.`);
  }
  views.forEach((one, n) => {
    const long = (views[n + 1]?.moment ?? ends) - one.moment;
    if (long > SHOT && !lines[one.line - 1].who && !own.get(one.show)?.page)
      wrong.push(
        `Picture ${one.show} stands for ${Math.round(long)} seconds from line ${
          one.line
        } on; a shot is ${SHOT} at most. Let another one begin in between.`,
      );
  });
  return wrong;
}

// ---------------------------------------------------------------- where everything is

const load = async (root, file) => {
  let text;
  try {
    text = await readFile(join(root, file), 'utf8');
  } catch {
    return null;
  }
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { broken: error.message };
  }
};

/**
 * Everything about the pictures of a story: who is agreed, which scene is planned, and for every picture whether it is made, missing or no
 * longer what the plan says. `scenes`: in the order they are made. `agreed`: how many pictures the outline spoke of. `film`: it is a series that is filmed.
 */
export async function survey(root, story, scenes, { people = [], agreed = 0, refs = 0, opening = false, film = false } = {}) {
  const [drawn, kept, stood, ...files] = await Promise.all([
    load(root, LOOKS),
    load(root, CAST),
    readKept(root),
    ...scenes.map((id) => load(root, planFile(id))),
  ]);
  const { people: cast, placed: put } = readCast(kept?.value);
  const speakers = {};
  for (const id of scenes) for (const { who } of timed(story, id)) if (who) speakers[who] = (speakers[who] ?? 0) + 1;
  const {
    style,
    styled = '',
    picked = '',
    looks,
    wrong,
    narrator = null,
  } = drawn?.value
    ? readLooks(drawn.value, { people, speakers })
    : { style: '', looks: [], wrong: drawn ? [`It cannot be read: ${drawn.broken}.`] : [] };
  const seen = looks.filter((one) => one.kind !== 'voice');
  const faces = seen.map((one) => {
    const mine = cast[one.name];
    const there = Boolean(mine) && existsSync(join(root, mine.picture));
    const first = one.of && cast[one.of]?.picture;
    if (first && existsSync(join(root, first))) one = { ...one, first };
    return {
      ...one,
      picture: there ? mine.picture : null,
      agreed: there && mine.agreed === true,
      brought: there && mine.brought === true,
      sheet: !mine?.brought || mine.sheet === true,
      changed: there && !mine.brought && mine.words !== wordsOf(one, style),
      earlier: (mine?.earlier ?? []).filter((path) => path !== mine.picture && existsSync(join(root, path))),
    };
  });
  const faceOf = Object.fromEntries(faces.map((one) => [one.name, one]));
  const share = shares(story, scenes, Math.max(scenes.length * 2, (agreed || 60) - seen.length), film);
  if (opening) {
    const { least = 0, most } = share[scenes[0]];
    Object.assign(share[scenes[0]], { most: Math.max(least, Math.min(film ? FILMED : OPENING, most)), cast: SHOWN });
  }
  const names = looks.map((one) => one.name);
  const unseen = looks.filter((one) => one.kind === 'voice').map((one) => one.name);
  const plans = {};
  const pictures = new Map();
  const wide = story.episode?.aspect === '16:9';
  scenes.forEach((scene, n) => {
    const file = files[n];
    const lines = timed(story, scene);
    const asks = asksOf(story, scene); // its last picture waits under them
    if (!file) {
      // told with pictures nobody has planned here, the person's own or those it came with: another scene may show them again, by their number
      plans[scene] = { scene, there: false, ...share[scene], lines, asks };
      for (const [at, { item, video, alt }] of (story.studio?.clips?.[scene]?.pictures ?? []).entries())
        if (existsSync(join(root, item)))
          pictures.set(`${scene}.${at + 1}`, {
            key: `${scene}.${at + 1}`,
            scene,
            id: String(at + 1),
            prompt: '',
            came: true,
            said: say(alt, story.languages.default),
            shows: [],
            like: null,
            from: '',
            out: '',
            item,
            ...(video ? { video } : {}),
          });
      return;
    }
    const list = story.studio?.clips?.[scene]?.pictures ?? [];
    const has = list.length > 0;
    const settled = has && put[scene] !== standing(list); // a person's own pictures, or ours moved by somebody
    const most = Math.max(
      share[scene].most,
      has ? new Set(list.map(({ item }) => item)).size : 0,
      file.value?.way ? file.value.pictures?.length ?? 0 : 0,
    ); // `way`: a scene of a new way, whose pictures were counted together (whatif.mjs)
    const plan = file.value
      ? readPlan(file.value, {
          scene,
          lines,
          names,
          places: looks.filter((one) => one.kind === 'place').map((one) => one.name),
          unseen,
          people: looks.filter((one) => one.kind === 'person' && !one.of).map((one) => one.name),
          later: Object.fromEntries(looks.flatMap((one) => (one.of ? [[one.name, one.of]] : []))),
          most,
          cast: share[scene].cast,
          refs,
          settled,
          /* what is drawn already stays as it is, and its pictures move as they stand (film.mjs); a new way of somebody's own is told as whatif.mjs says */
          film: film && !has && !file.value.way,
          taps: tapsWanted(asks) !== '',
        })
      : { pictures: [], views: [], wrong: [`It cannot be read: ${file.broken}.`], notes: [] };
    plans[scene] = { scene, there: true, has, settled, ...share[scene], most, lines, asks, ...plan };
    if (plan.wrong.length) return;
    for (const one of plan.pictures) {
      if (one.own) {
        const film = isFilm(one.page);
        const item = film ? clipSound(one.page).first : one.page; // the first picture of a clip stands until it moves (clips.mjs)
        if (![one.page, item].every((path) => existsSync(join(root, path)))) {
          plan.wrong.push(`picture ${one.id}: there is no ${one.page}.`);
          continue;
        }
        pictures.set(`${scene}.${one.id}`, {
          ...{ key: `${scene}.${one.id}`, scene, id: one.id, prompt: '', page: one.page, own: true, todraw: [] },
          ...{ shows: [], like: null, from: '', out: '', item, ...(film ? { video: one.page } : {}) },
        });
        continue;
      }
      if (one.page) {
        const to = (page) => drawnTo(root, scene, one.id, page);
        const item = to(one.page);
        if (!item) {
          plan.wrong.push(`picture ${one.id}: there is no ${one.page}.`);
          continue;
        }
        const items = Object.fromEntries(
          Object.entries(one.pages ?? {})
            .map(([tag, page]) => [tag, to(page)])
            .filter(([, file]) => file && existsSync(join(root, file))),
        );
        pictures.set(`${scene}.${one.id}`, {
          key: `${scene}.${one.id}`,
          scene,
          id: one.id,
          prompt: '',
          page: one.page,
          todraw: [[one.page, item], ...Object.values(one.pages ?? {}).map((page) => [page, to(page)])].filter(
            ([, file]) => file && !existsSync(join(root, file)),
          ),
          ...(Object.keys(items).length ? { items } : {}),
          shows: [],
          like: null,
          from: pictureOf(item).from,
          out: '',
          item,
        });
        continue;
      }
      const like = one.like === null ? null : pictures.get(`${scene}.${one.like}`);
      const shows = [...new Set([...one.shows, ...(like?.shows ?? [])])];
      const drawnFrom = (prompt, coming = {}, before = like?.from) =>
        hash([prompt, style, wide, shows.map((name) => coming[name] ?? faceOf[name]?.picture ?? null), before ?? null]);
      let from = drawnFrom(one.prompt);
      const before = Object.entries(plain(kept?.value?.renamed) ? kept.value.renamed : {}).reduce(
        (text, [name, was]) => text.replaceAll(name, was),
        one.prompt,
      );
      if (before !== one.prompt && existsSync(join(root, `assets/image/${scene}-p${one.id}-${drawnFrom(before)}.png`)))
        from = drawnFrom(before); // somebody has another name since: the picture is the same
      pictures.set(`${scene}.${one.id}`, {
        key: `${scene}.${one.id}`,
        scene,
        id: one.id,
        prompt: one.prompt,
        shows,
        like: like?.key ?? null,
        from,
        out: `${scene}-p${one.id}-${from}`,
        item: `assets/image/${scene}-p${one.id}-${from}.png`,
        /** Its mark where looks that it shows are drawn in the same lot, before it (`coming`: their pictures by name): else it would be out of date as soon as they are there. */
        fromWith: (coming) => {
          const first = like?.fromWith?.(coming) ?? like?.from;
          return shows.some((name) => coming[name]) || first !== like?.from ? drawnFrom(one.prompt, coming, first) : from;
        },
      });
    }
  });
  for (const plan of Object.values(plans))
    for (const [n, view] of (plan.there && !plan.wrong.length ? plan.views : []).entries()) {
      const key = view.show.includes('.') ? view.show : `${plan.scene}.${view.show}`;
      if (!pictures.has(key))
        plan.wrong.push(
          `views[${n}]: there is no picture ${view.show}${
            plans[key.split('.')[0]]?.there === false ? '; that scene is not planned yet' : ''
          }.`,
        );
    }
  // what one taps in the last picture of a scene
  const lastOf = (plan) => {
    const show = plan.views.at(-1).show;
    return show.includes('.') ? show : `${plan.scene}.${show}`;
  };
  const words = (key) => {
    const one = pictures.get(key);
    if (!one || one.page || one.came) return null;
    const from = one.like ? words(one.like) : '';
    return from === null ? null : `${from}\n${one.prompt}`;
  }; // null: a page, whose words are its own
  scenes.forEach((scene, n) => {
    const plan = plans[scene];
    if (!plan.there || plan.settled || plan.wrong.length) return;
    const { taps, wrong, open } = readTaps(files[n].value.taps, plan.asks, {
      last: words(lastOf(plan)),
      top: askTop(plan.asks, wide),
      wide,
    });
    plan.taps = taps;
    plan.untold = open;
    plan.wrong.push(...wrong);
  });
  settleTaps(plans, lastOf);
  // what the story shows of each: the file in its place there, whatever it was drawn from
  const shown = new Map();
  for (const id of scenes)
    for (const { item, video } of story.studio?.clips?.[id]?.pictures ?? []) {
      const one = pictureOf(item);
      if (one && !isEnd(item))
        shown.set(one.key, [
          ...(shown.get(one.key) ?? []),
          { item, scene: id, from: one.from, there: existsSync(join(root, item)), ...(video ? { video } : {}) },
        ]);
    }
  for (const one of pictures.values()) {
    const places = shown.get(one.key) ?? [];
    const here = places.find((place) => place.there);
    one.now = here?.item ?? (existsSync(join(root, one.item)) ? one.item : null);
    one.places = places;
    one.state = !one.now ? 'missing' : here && here.from !== one.from ? 'old' : 'made';
    one.open = one.shows.filter((name) => !faceOf[name]?.agreed);
  }
  const there = thereIn(root);
  return {
    root,
    film,
    style,
    styled,
    picked,
    wide,
    speaks: namesIn(story),
    kept: stood,
    stands: (scene) => stands(stood, story, scene),
    restored: (scene) => restored(stood, story, scene, there),
    rest: (scene) => restOf(stood, story, scene, there),
    seen: known(root),
    looks: faces,
    known: looks,
    narrator,
    cast: kept?.value ?? {},
    voices: unseen,
    wrong,
    there: Boolean(drawn),
    plans,
    pictures,
    agreed: seen.length > 0 && !wrong.length && faces.every((one) => one.agreed),
  };
}

/** Whom a scene shows and where it is, as its plan says; until it has one, as its words do. Whoever is drawn later is drawn from their first look, so that comes along. */
export function shownIn(about, story, scene) {
  const plan = about.plans[scene];
  const names = new Set(
    plan?.there && !plan.wrong.length
      ? [...about.pictures.values()].filter((one) => one.scene === scene).flatMap((one) => one.shows)
      : about.looks
          .map((one) => one.name)
          .filter((name) => (plan?.lines ?? []).some(({ who, whole }) => who === name || String(whole ?? '').includes(name))),
  );
  /* its place is seldom named by those who speak: the first one, until the plan says it */
  const place = about.looks.find((one) => one.kind === 'place');
  if (
    names.size &&
    place &&
    !(plan?.there && !plan.wrong.length) &&
    !about.looks.some((one) => one.kind === 'place' && names.has(one.name))
  )
    names.add(place.name);
  for (const one of about.looks) if (names.has(one.name) && one.of) names.add(one.of);
  return names.size ? about.looks.filter((one) => names.has(one.name)) : about.looks;
}

/** The views of a drawn scene as they stand in the story, whoever has put them there: { item, video?, area, line, until, top }, and the question under the last one. */
export function viewsOf(about, story, scene) {
  const plan = about.plans[scene];
  const list = story.studio?.clips?.[scene]?.pictures ?? [];
  const views = list.map((one) => ({ line: one.from ?? 1, at: one.at ?? 0 }));
  return list.map((one, n) => ({
    item: one.item,
    ...(one.video ? { video: one.video } : {}),
    area: one.area ?? null,
    line: views[n].line,
    until: Math.max(views[n].line, lastLine({ ...plan, views }, n)),
    top: topOf({ ...plan, views }, n, about),
  }));
}
const lastLine = (plan, n) => {
  const after = plan.views[n + 1];
  return !after ? plan.lines.length : after.at ? after.line : after.line - 1;
};
/** Where the words begin while a view of a plan is seen, at their highest: its lines, and the question under the last one. */
function topOf(plan, n, { wide, speaks }) {
  const view = plan.views[n];
  const after = plan.views[n + 1];
  const until = lastLine(plan, n);
  const tops = plan.lines.slice(view.line - 1, Math.max(view.line, until)).map(({ whole }) => {
    const [line] = linesOf(whole, speaks);
    return isSeen(whole) ? 1 : wordsTop(line, wide);
  });
  return Math.min(...tops, after ? 1 : askTop(plan.asks, wide));
}
/** Where the question under a scene's last picture begins, at its highest: the answers that are tapped in the picture do not stand there. */
const askTop = (asks = [], wide = false) => Math.min(1, ...asks.map((ask) => choiceTop(ask, wide)));
const framed = new Map(); // the page asks again and again
const frame = (item, close, seen, top) => {
  const key = JSON.stringify([item, close, seen?.size ?? null, top]);
  if (!framed.has(key)) {
    if (framed.size > 4000) framed.clear();
    framed.set(key, frameOf({ close, seen, top }));
  }
  return framed.get(key);
};
/**
 * The plan of a scene as its pictures in the story: which file from which line and share of the line on, whole or the part of it in which the face, or the thing it
 * is about, stands above the words. What stood in the scene goes along (kept.mjs): which of several versions of a picture somebody has chosen for a view, and its film.
 */
export function placed(at, scene) {
  const plan = at.plans[scene];
  const had = at.stands?.(scene) ?? [];
  const there = thereIn(at.root);
  const views = plan.views.map((view, n) => {
    const one = at.pictures.get(view.show.includes('.') ? view.show : `${scene}.${view.show}`);
    const share = view.at ? Math.round((view.at / plan.lines[view.line - 1].seconds) * 1000) / 1000 : 0;
    return {
      one,
      view,
      item: one.places?.find((place) => place.scene === scene && place.there && place.from === one.from)?.item ?? one.now ?? one.item,
      /* a picture of another scene that was drawn again for this one alone stays here as it is */ from: n ? view.line : 1,
      at: share,
      words: plan.lines[view.line - 1].whole ?? '',
    };
  });
  const { of } = pairs(views, had);
  views.forEach((view, n) => {
    const was = of.get(n)?.item;
    if (was && was !== view.item && (!isEnd(was) || !n) && pictureOf(was)?.from === view.one.from && there(was)) view.item = was;
  });
  const list = views.map(({ one, view, item, from, at: share, words }, n) => {
    const area = frame(item, view.close, at.seen[item], topOf(plan, n, at));
    return {
      item,
      ...(one.items ? { items: one.items } : {}),
      ...(from > 1 ? { from } : {}),
      ...(share ? { at: share } : {}),
      ...(view.dissolve ? { dissolve: true } : {}),
      ...(area ? { area } : {}),
      words,
    };
  });
  const all = withFilms(list, scene, { had, films: at.kept?.films, there });
  const moves = new Set(all.flatMap((one) => one.video ?? []));
  views.forEach(({ one, view, item }, n) => {
    // new here, and it moves where it came from: here, too, once
    const video =
      of.has(n) || all[n].video || (!one.own && !view.show.includes('.'))
        ? null
        : one.video ?? one.places?.find((place) => place.item === item && place.video)?.video;
    if (video && !moves.has(video)) {
      moves.add(video);
      all[n] = { ...all[n], video };
    }
  });
  return all.map(({ words: _w, ...one }) => one);
}
/** The pictures the plans show whose faces nobody has looked for yet. */
export const unlooked = (at) =>
  [
    ...new Set(
      Object.values(at.plans)
        .filter((plan) => plan.there && !plan.settled && !plan.wrong.length)
        .flatMap((plan) =>
          plan.views.map((view) => at.pictures.get(view.show.includes('.') ? view.show : `${plan.scene}.${view.show}`)?.now),
        ),
    ),
  ].filter((path) => path && !at.seen[path]);
/** Which scenes still wait for a picture: nothing planned or placed, or a file that is not there. */
export const lacking = (root, story, scenes) =>
  scenes.filter((id) => {
    const clip = story.studio?.clips?.[id];
    return !clip?.source && (!clip?.pictures?.length || clip.pictures.some(({ item }) => !existsSync(join(root, item))));
  });

// ---------------------------------------------------------------- what the assistant is told

const short = (text, most = 26) => ([...text].length > most ? `${[...text].slice(0, most).join('')}…` : text);
/** The lines of a scene as its plan counts them. */
export const outlineOf = ({ scene, most, cast, beats, lines, asks = [], echo = false, film = false }, title) => [
  `- ${scene} "${title}": ${
    film
      ? `a list of its shots, at most ${most} pictures, each shown once,`
      : `${echo ? 'pictures of other scenes ("s1.3"), a new one only if none fits,' : `at most ${most} pictures,`} about ${beats} views,`
  } to ${planFile(scene)}${cast ? `; in all its pictures together at most ${cast - 1} people and one place` : ''}`,
  `  ${lines.map((line) => `${line.line} (${line.seconds} s) ${short(line.whole)}`).join(' | ')}`,
  ...(tapsWanted(asks) ? [`  ${tapsWanted(asks)}`] : []),
];
