/**
 * A clip that was made with OpenFilm's own node, or by an assistant with `pominis media get video`, goes to its line. Which one, OpenFilm's own record
 * says (media-made.mjs): the picture the clip began with, and the words in its prompt. Where they are the words of the picture's line, somebody says them
 * in the clip: its sound, as far as they speak, is the voice of that line then, in that language and no other. Nothing is ordered here.
 *
 * Whether somebody speaks is never read from the sound: in a real clip in which nobody speaks a program hears a voice.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { listProjects } from '../../packages/openfilm/studio/server/projects.mjs';
import { quoteGet } from '../../packages/openfilm/studio/server/get.mjs';
import { readMade } from '../../packages/openfilm/studio/server/media-made.mjs';
import { madeNowWith, providerSettings } from '../../packages/openfilm/studio/server/providers/index.mjs';
import { clipSound, enumerateRoutes, isFilm, isSeen, linesOf, namesIn, pictureSeconds, undoOps } from '../../plugins/story/core.mjs';
import { seconds } from '../../plugins/story/cut.mjs';
import { oneHand as inTurn } from '../../plugins/story/hands.mjs';
import { readKept, signs } from '../../plugins/story/kept.mjs';
import { asksOf, scenesAfter } from '../../plugins/story/kinds.mjs';
import { probe, run } from '../../plugins/story/pack/media.mjs';
import { progress } from '../../plugins/story/plan.mjs';
import { around, lay, looked, quietPlaces, shotsOf, unlaid } from '../../plugins/story/film.mjs';
import { isEnd } from '../../plugins/story/pictures.mjs';
import { speechSeconds, spoken, textsOf } from '../../plugins/story/voices.mjs';
import { level, note as measured, noted } from './level.mjs';
import { alone, lengthFor, refuse, serviceFor } from './orders.mjs';
import { costOf, shown } from './prices.mjs';
import { ACCOUNT, withAccount } from './account.mjs';
import { filmsComing } from './heard.mjs';
import { CREDITS } from '../../plugins/story/coins.mjs';
import { comes, ending, note, put } from './story.mjs';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const plain = (text) => signs(text).join('');
const quoted = (prompt) => [...prompt.matchAll(/["“「『]([^"“”「」『』]+)["”」』]/g)].map((one) => plain(one[1])).filter(Boolean);
/** Whether somebody says these words in a clip made with this prompt: they stand there in quotation marks, or, for a line of somebody, a whole sentence of them without; what nobody says but the narrator may be what happens in it. */
export function says(prompt, words, named = true) {
  const said = plain(words);
  return said !== '' && (quoted(prompt).join('').includes(said) || (named && said.length > 5 && plain(prompt).includes(said)));
}

const QUIET = ['-hide_banner', '-nostats', '-nostdin', '-y'];
const RATE = 16000;
const STEP = 0.05;
/**
 * Where somebody has finished speaking, in seconds; null: nobody can tell. The rooms of these clips go on sounding to the last frame, so silence is no
 * sign: it is the last loud stretch, in the middle of a voice's range, that ends within `most` seconds after the first one.
 */
export async function speechEnd(file, most) {
  const band = ['-af', 'highpass=f=180,lowpass=f=3400', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', 'pipe:1'];
  const sound = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-map', '0:a:0', '-vn', ...band]);
  const parts = [];
  sound.stdout.on('data', (part) => parts.push(part));
  await new Promise((done) => sound.on('close', done).on('error', done));
  const bytes = Buffer.concat(parts);
  const samples = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + (bytes.length & ~3)));
  const size = RATE * STEP;
  const rows = Array.from({ length: Math.floor(samples.length / size) }, (_, n) =>
    Math.sqrt(samples.subarray(n * size, (n + 1) * size).reduce((sum, one) => sum + one * one, 0) / size),
  );
  const sorted = [...rows].sort((a, b) => b - a);
  const loud = Math.max((sorted[2] ?? 0) / 8, (sorted[Math.floor(rows.length * 0.8)] ?? 0) * 2); // within 18 dB of the loudest moments, and twice as loud as the room: a train is no speech
  if (!(loud > 0.0005)) return null;
  const stretches = [];
  rows.forEach((one, n) => {
    if (one < loud) return;
    if (stretches.at(-1)?.[1] === n) stretches.at(-1)[1] = n + 1;
    else stretches.push([n, n + 1]);
  });
  const begins = stretches.find(([from, to]) => to - from > 1)?.[0];
  const last = stretches.findLast(([from, to]) => from >= begins && (to - begins) * STEP <= most);
  return last ? Math.min((last[1] + 3) * STEP, samples.length / RATE) : null;
}

/** The sound of a clip as the voice of a line: from its first moment on, so that voice and lips agree, and until the words are said. `now`: the voice the line has. Null: nothing is heard in it. */
async function voiceIn(root, file, words, now) {
  const { voice } = clipSound(file);
  if (existsSync(join(root, voice)) && noted(root)[voice]) return { voice, seconds: noted(root)[voice].seconds };
  if (!(await probe(join(root, file))).audio) return null;
  const had = (now && (await seconds(join(root, now)).catch(() => 0))) || 0;
  const said = (had && (await speechEnd(join(root, now), had))) || had;
  const spoken = await speechEnd(join(root, file), (said ? said * 1.25 : speechSeconds(words) * 1.6) + 0.5); // a breath long after the last word is none
  /* the line lasts as long as it did, so that the scene keeps its pace: many a recording ends on a second or two in which nobody speaks */
  const end = spoken && Math.max(spoken, Math.min(had, await seconds(join(root, file))));
  const wave = voice.replace(/\.m4a$/, '.wav');
  await mkdir(dirname(join(root, voice)), { recursive: true });
  try {
    const until = end ? ['-t', end.toFixed(3), '-af', `afade=t=out:st=${(end - 0.1).toFixed(3)}:d=0.1`] : [];
    const as = ['-vn', '-ar', '48000', '-c:a', 'pcm_s16le', join(root, wave)];
    await run('ffmpeg', [...QUIET, '-i', join(root, file), '-map', '0:a:0', ...until, ...as]);
    const { path, ...told } = await level(root, wave, 'tts', { whole: true });
    if (path !== voice) return null;
    await measured(root, voice, { kind: 'own', ...told });
    return { voice, seconds: told.seconds };
  } finally {
    await rm(join(root, wave), { force: true });
  }
}
/**
 * How much later than its sound a clip's pictures begin, in seconds. HeyGen's files say two frames, which is only the order their frames are stored in: taken
 * at its word the lips are late by that much, and an export is black there.
 */
async function behind(path) {
  const { out } = await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,start_time', '-of', 'json', path]);
  const begins = (kind) => Number(JSON.parse(out).streams.find((one) => one.codec_type === kind)?.start_time) || 0;
  const late = begins('video') - begins('audio');
  return late > 0.02 && late < 0.3 ? late : 0;
}
/** What a picture moves as from this moment of the clip on, with a picture from the very first frame (its name is known to core/own.ts); the clip itself, where that is the same. */
async function from(root, file, start) {
  const late = await behind(join(root, file));
  if (!start && !late) return file;
  const part = file.replace(/\.\w+$/, `-from-${Math.round(start * 1000)}.mp4`);
  if (existsSync(join(root, part))) return part;
  await comes(root, part);
  const { audio } = await probe(join(root, file));
  const parts = [`[0:v]trim=start=${(start + late).toFixed(3)},setpts=PTS-STARTPTS[v]`];
  if (audio) parts.push(`[0:a]atrim=start=${start.toFixed(3)},asetpts=PTS-STARTPTS[a]`);
  const only = ['-map', '[v]', ...(audio ? ['-map', '[a]', '-c:a', 'aac'] : [])];
  const as = ['-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4', join(root, part)];
  await run('ffmpeg', [...QUIET, '-i', join(root, file), '-filter_complex', parts.join(';'), ...only, ...as]);
  return part;
}

/**
 * Every place where a picture stands, with the line it comes with in each language, and the later lines it still stands at (`later`), where somebody may speak
 * as well; when it stands nowhere, the place it was taken from last while that line is there.
 */
async function places(root, story, item) {
  const names = namesIn(story);
  const said = (node, line) =>
    textsOf(story, node).flatMap(([language, text]) => {
      const one = linesOf(text, names)[line - 1];
      return one && !isSeen(one.whole) ? [{ language, whole: one.whole, words: spoken(one).words, named: Boolean(one.name) }] : [];
    });
  const all = Object.entries(story.studio.clips).flatMap(([node, { pictures = [] }]) => {
    const count = Math.max(0, ...textsOf(story, node).map(([, text]) => linesOf(text).length));
    const later = Array.from({ length: count }, (_, n) => n + 1).flatMap((line) => {
      const { item: other, area, from = 1 } = pictures.findLast((one) => (one.from ?? 1) < line || (one.from === line && !one.at)) ?? {};
      const one = { item, ...(area ? { area } : {}), from: line };
      return other === item && from < line ? [{ node, one, at: 0, lines: said(node, line), later: true }] : [];
    });
    return [
      ...pictures.flatMap((one) => (one.item === item ? [{ node, one, at: one.at ?? 0, lines: said(node, one.from ?? 1) }] : [])),
      ...later,
    ];
  });
  if (all.length) return all;
  const out = (await readKept(root)).out.findLast((one) => one.item === item && story.nodes[one.scene]?.kind === 'scene');
  const lines = out ? said(out.scene, out.from ?? 1) : [];
  const stands = lines.some(({ language, whole }) => language === story.languages.default && whole === out.words);
  const one = out && { item, from: out.from ?? 1, at: out.at ?? 0 };
  return stands ? [{ node: out.scene, one, at: one.at, lines }] : [];
}
/** The same for the last frame of a film, with which a line went on after it (film.mjs): the lines after the picture that film was made of. */
async function placesOf(root, story, item) {
  const all = await places(root, story, item);
  const name = item.replace(isEnd(item) ? /-end-[0-9a-f]{6}\.png$/ : /\.\w+$/, '');
  const pictures = Object.values(story.studio.clips).flatMap((clip) => clip.pictures ?? []);
  if (!isEnd(item)) {
    /* and the other way round: a scene that goes on from where this picture has stopped begins with the last frame of its film (story.mjs `ending`). Somebody may
       speak there: a clip of theirs, made of the picture itself, found nobody and went nowhere */
    const ends = [...new Set(pictures.map((one) => one.item).filter((one) => isEnd(one) && one.startsWith(`${name}-end-`)))];
    const after = await Promise.all(ends.map((one) => places(root, story, one)));
    return [...all, ...after.flat().map((one) => ({ ...one, after: true }))];
  }
  if (all.length) return all;
  const from = pictures.find((one) => one.item.replace(/\.\w+$/, '') === name);
  return from ? (await places(root, story, from.item)).flatMap((one) => (one.later ? [{ ...one, one: { ...one.one, item } }] : [])) : [];
}
/** The pictures of a scene with these films; one that is not among them comes to its place there. */
function withThem(pictures, films, opened) {
  const begins = ({ at: _, ...one }) => one;
  const next = pictures.map((one) => (films.has(one) ? { ...(opened.has(one) ? begins(one) : one), video: films.get(one) } : one));
  const more = [...films.keys()].filter((one) => !pictures.includes(one));
  if (!more.length) return next;
  const moment = ({ from = 1, at = 0 }) => from + at;
  for (const one of more) {
    const n = next.filter((other) => moment(other) < moment(one)).length;
    if (next[n] && moment(next[n]) === moment(one)) next[n] = { ...next[n], at: 0.5 }; // it had moved up to that place
    next.splice(n, 0, { ...one, video: films.get(one) });
  }
  return next.map(({ from = 1, at = 0, ...one }, n) => ({ ...one, ...(n && from > 1 ? { from } : {}), ...(n && at ? { at } : {}) }));
}

/** The picture a clip was made of, whichever way its model takes it. */
const beganWith = (of) => ['first-frame', 'input-reference'].flatMap((as) => of(as) ?? []).find(Boolean);
const landings = new Map(); // project → what has come to its line since the Studio was started, with the way back: one step for ⌘Z
export const landed = (project) => landings.get(project) ?? [];
/** A clip of the project to its line, by OpenFilm's record of how it was made: also an older version somebody has chosen on its node. `spoken`: only one in which a line of the story is said. True: something in the story is another one. */
export const land = (at, file, spoken = false) =>
  inTurn(at.root, async () => {
    const made = Object.values(readMade(at.root)).findLast((one) => one.path === file && one.verb === 'video');
    const item = beganWith((as) => made?.refs.find((ref) => ref.as === as)?.path);
    const where = await progress(at.root);
    const { held } = where;
    if (!item || !held || !existsSync(join(at.root, file))) return false;
    await note(at, held);
    const all = await placesOf(at.root, held, item);
    const prompt = String(made.args.prompt ?? '');
    const heard = all.flatMap((one) => {
      const line = one.lines.find(({ words, named }) => says(prompt, words, named));
      return line ? [{ ...one, line }] : [];
    });
    const operations = [];
    const films = new Map(all.map(({ node }) => [node, new Map()]));
    const opened = new Set(); // pictures that begin with their line from now on
    if (heard.length)
      for (const { node, one, at: share, line } of heard) {
        const now = held.studio.clips[node]?.voices?.[line.language]?.[line.whole];
        const voice = await voiceIn(at.root, file, line.words, now);
        // nothing of the line's own stands before the one who says it: they are seen from its first word on. Another picture first is somebody's cut, and stays
        const others = (held.studio.clips[node]?.pictures ?? []).filter(
          (other) => (other.from ?? 1) === (one.from ?? 1) && (other.at ?? 0) < share,
        );
        const late = others.length > 0;
        films.get(node).set(one, await from(at.root, file, voice && share && late ? share * voice.seconds : 0));
        if (voice && share && !late) opened.add(one);
        if (voice && now !== voice.voice && !operations.some((op) => op.node === node && op.words === line.whole))
          operations.push({ op: 'setVoice', node, language: line.language, words: line.whole, item: voice.voice });
      }
    else if (!spoken && !quoted(prompt).length) {
      const picturesOf = (node) => held.studio.clips[node]?.pictures ?? [];
      const whole = await seconds(join(at.root, file)).catch(() => 0);
      for (const [node, some] of films) {
        /* a series that is filmed has no still between its clips: this one goes on wherever its picture stands and nobody says a line in it, each place with the part that follows */
        let begins = 0;
        for (const { one, seconds: stands } of await quietPlaces(where, node, item)) {
          some.set(one, await from(at.root, file, Math.max(0, Math.min(begins, whole - stands))));
          begins += stands;
        }
        if (some.size) continue;
        /* a line somebody says has a film of its own, in which they say it: a silent one goes to a silent line, where there is one. It took both spoken lines
           of a scene that comes back to one picture, because it came later, and one heard her with closed lips */
        const here = all.filter((one) => one.node === node && !one.later && !one.after);
        const silent = here.filter(({ lines }) => !lines.some(({ named }) => named));
        const mine = (silent.length ? silent : here).map(({ one }) => one);
        const long = held.nodes[node].kind === 'scene' ? pictureSeconds(held, node) : [];
        const waits = (one) => one === picturesOf(node).at(-1) && asksOf(held, node).length > 0; // under a question it stands until somebody has answered
        const stands = (one) => (waits(one) ? Number.MAX_VALUE : long[picturesOf(node).indexOf(one)] ?? 0);
        const moves = mine.filter(({ video }) => video);
        for (const one of moves.length ? moves : mine.sort((a, b) => stands(b) - stands(a)).slice(0, 1))
          some.set(one, await from(at.root, file, 0)); // seen once in a scene, where it stands longest
      }
      // a scene that begins with the last picture of the one before goes on from its last frame (story.mjs `ending`), and does not play it again
      for (const [node, some] of films)
        if (some.has(picturesOf(node).at(-1))) for (const next of scenesAfter(held, node)) films.get(next)?.delete(picturesOf(next)[0]);
    }
    // else somebody says something in it that is not the line any more: it is offered at its picture, and goes nowhere by itself
    for (const [node, some] of films) {
      const had = held.studio.clips[node]?.pictures ?? [];
      const pictures = withThem(had, some, opened);
      if (some.size && JSON.stringify(pictures) !== JSON.stringify(had)) operations.push({ op: 'setPictures', node, pictures });
    }
    const next = await put(at, held, operations);
    if (!next) return false;
    await ending(at);
    const mine = { file, at: Date.now(), scene: all[0].node, forward: operations, inverse: undoOps(held, next) };
    landings.set(at.project, [...landed(at.project), mine].slice(-60));
    at.changed();
    return true;
  });

let open;
const doors = new Promise((done) => {
  open = done;
});
/** The Studio's own server, as each request to us has it: the first one opens the way for what is heard without a page. */
export const arrive = (studio) => open(studio);
/** What is being made of a project is another thing now: its pages look again. */
export const changed = async (root) => (await doors).tell(root, { making: true });
/** A clip has come from a service (heard.mjs). OpenFilm writes it, and how it was made, after that. */
export const came = (root, result, since) =>
  alone(async () => {
    const file = result?.files?.find(({ path }) => isFilm(path))?.path;
    const project = file && (await listProjects()).find((one) => resolve(one.path) === resolve(root));
    if (!project) return false;
    const { own, tell, made } = await doors;
    const there = () => Object.values(readMade(project.path)).some((one) => one.path === file && one.at >= since);
    for (let tries = 0; !there() && tries < 1500; tries += 1) await pause(200);
    const at = { project: project.id, root: project.path, own, made, changed: () => tell(project.path, { making: true }) };
    return land(at, file);
  });

/**
 * What makes the shots in which somebody is seen speaking, where nobody has chosen a model: one that speaks with the recording it is given, so that a person
 * keeps their voice (tried with one scene three ways: the same man, the calmest acting; Omni had another man's voice). Whoever has chosen a model gets
 * that one, and it gets the recording when it takes one.
 */
const SPEAKS = 'heygen/heygen-video-1';
const speaks = async () =>
  (await serviceFor('video', { via: 'openrouter', model: SPEAKS })) ?? serviceFor('video', { via: ACCOUNT, model: withAccount(SPEAKS) });
async function speakerFor(usual) {
  const own = madeNowWith('video', await providerSettings())?.chosen;
  // one that begins with a higher plan than theirs is nobody a story may take by itself: then the usual one films it, without the voice (film.mjs)
  const found = [own ? null : await speaks(), usual].find((one) => one?.model.spec?.voice && !one.model.spec.closed);
  return found && { ...found, via: found.provider.id, id: found.model.id, least: found.model.spec.seconds?.[0] ?? 1 };
}
/** What film.mjs has to know to lay the shots; `films`: who makes those without a recording, said only where it is not the one a card has by itself. */
const told = (one, usual) =>
  one || usual?.own
    ? {
        ...(one ? { via: one.via, model: one.id, least: one.least } : {}),
        ...(usual?.own ? { films: { via: usual.provider.id, model: usual.model.id } } : {}),
      }
    : null;

/** What these shots come to with the models that make them now: { count, seconds, amount, … }. */
function sumOf(shots, speaker, usual) {
  const by = shots.map((one) => (one.voice ? speaker : usual));
  const long = shots.map((one, n) => (by[n] ? lengthFor(by[n].model, one.seconds) : one.seconds));
  const costs = shots.map((one, n) => {
    const sum = costOf(asked(by[n]?.price, one.voice), 'video', long[n]);
    return by[n]?.price?.currency === CREDITS ? shown(sum, CREDITS) : sum; // our server takes whole credits for each: the button on the board says the same sum
  });
  const currency = by.find((one) => one?.price)?.price.currency ?? 'USD';
  const names = (what) => [...new Set((shots.length ? by : [usual]).map((one) => (one ? what(one) : '')))].filter(Boolean).join(', ');
  return {
    count: shots.length,
    seconds: long.reduce((all, one) => all + one, 0),
    amount: costs.includes(null)
      ? null
      : shown(
          costs.reduce((all, one) => all + one, 0),
          currency,
        ),
    currency,
    by: names((one) => one.provider.name),
    model: names((one) => one.model.name),
  };
}
/** Made from a picture and a recording a second may be dearer, and the picture costs something, too: a film of 58 credits was called 50. */
export const asked = (price, voice) => (voice && price?.reference ? { ...price, second: price.reference, once: price.beside } : price);
/** These shots are not on their way (heard.mjs `filmsComing`). */
function unmade(root, shots) {
  const coming = filmsComing(root).map(({ args }) => ({ item: beganWith((as) => args[as]), prompt: String(args.prompt ?? '') }));
  return shots.filter(
    ({ item, begins = item, speaks }) =>
      !coming.some((one) => one.item === begins && (speaks ? says(one.prompt, speaks) : !quoted(one.prompt).length)),
  );
}
const toBoard = (at) => (body) =>
  at.own(`/api/plugins/canvas/agent?project=${encodeURIComponent(at.root)}`, { folder: at.root, board: 'main', ...body });

/** What it is to make a scene a film: the sum (sumOf) of the shots it still has; `laid`: they lie on the canvas after this (film.mjs), and where. `maker`: what film.mjs has to know to lay them. `only`: one picture of it, { picture, how }. */
export async function filming(at, scene, laid = false, only = null) {
  const usual = await serviceFor('video');
  const speaker = await speakerFor(usual);
  const done = laid ? await lay(at.root, scene, toBoard(at), told(speaker, usual), only) : null;
  const where = done ? null : await progress(at.root);
  if (!done && where.held?.nodes[scene]?.kind !== 'scene') throw refuse('scene_unknown', 404);
  if (where) await looked(where, scene);
  const board = done || only ? null : await toBoard(at)({});
  const open = done?.shots ?? (await shotsOf(where, scene, told(speaker, usual), only));
  const shots = board?.ok ? unlaid(board.canvas, scene, open) : open; // what lies there already is not offered again
  return { ...sumOf(shots, speaker, usual), maker: told(speaker, usual), ...(done ? { box: done.box, ids: done.ids } : {}) };
}
/**
 * What there is to film, the dearest last: `scene`, one whole `way` through the story (the one that was played last in Play, else the one with the fewest
 * shots left), and `all`. Each: { scenes, … (sumOf) }, and the way { ending, played }. What lies on the board and is not made yet counts, too.
 * `one` of the scene: one shot of it alone, the first in which somebody speaks, { picture (from 1), … (sumOf) }, for whom the whole scene costs too much.
 * `whole`: one way through the story is video from its beginning to its end. What is being made now is in none of the sums, nor what `waits`, scenes whose shots
 * stand in line in the page: `making` says how many.
 */
export async function filmWays(at, scene, waits = []) {
  const usual = await serviceFor('video');
  const speaker = await speakerFor(usual);
  const where = await progress(at.root);
  const { held: story } = where;
  if (!story) throw refuse('scene_unknown', 404);
  const { scenes } = where.story;
  const lacks = new Map();
  for (const id of scenes) {
    await looked(where, id);
    lacks.set(id, await shotsOf(where, id, told(speaker, usual)));
  }
  const shots = new Map([...lacks].map(([id, some]) => [id, waits.includes(id) ? [] : unmade(at.root, some)]));
  const sum = (ids) => {
    const some = ids.filter((id) => shots.get(id)?.length);
    return {
      scenes: some,
      ...sumOf(
        some.flatMap((id) => shots.get(id)),
        speaker,
        usual,
      ),
    };
  };
  const { routes } = enumerateRoutes(story);
  const when = ({ key }) => Date.parse(story.studio.playtest?.routes?.[key] ?? '') || 0;
  const long = ({ nodes }) => nodes.reduce((all, id) => all + (shots.get(id)?.length ?? 0), 0);
  const ends = routes.filter(({ endingId }) => !story.nodes[endingId].setback);
  const way = [...ends].sort((a, b) => when(b) - when(a) || long(a) - long(b))[0];
  const pictures = story.studio.clips[scene]?.pictures ?? [];
  const single = (shots.get(scene) ?? [])
    .map((one) => ({ one, picture: pictures.findIndex(({ item, from = 1 }) => item === one.item && from === one.line) + 1 }))
    .filter(({ picture }) => picture > 0);
  const first = single.find(({ one }) => one.speaks) ?? single[0];
  const moves = Object.values(story.studio.clips).some((clip) => clip.pictures?.some(({ video }) => video));
  return {
    scene: shots.has(scene)
      ? { id: scene, ...sum([scene]), one: first ? { picture: first.picture, ...sumOf([first.one], speaker, usual) } : null }
      : null,
    whole: moves && ends.some(({ nodes }) => nodes.every((id) => !lacks.get(id)?.length)),
    making: filmsComing(at.root).length + waits.reduce((all, id) => all + (lacks.get(id)?.length ?? 0), 0),
    way: way ? { ending: way.endingId, played: when(way) > 0, ...sum([...new Set(way.nodes)]) } : null,
    all: sum(scenes),
  };
}
const QUIET_SECONDS = 3.5; // a shot in which nobody speaks: one line of two seconds is made in three, two lines in four, three in six
/**
 * What a story of so many `shots` costs as a film, all of it, before there is one of them (../../plugins/story/outline.mjs `sizeOf`): in so many of them somebody says a line (`said`),
 * which is shorter than the shortest clip the model makes. As `estimate` in orders.mjs says it of pictures.
 */
export async function filmFor(said, shots = said) {
  const usual = await serviceFor('video');
  const by = (await speakerFor(usual)) ?? usual;
  const each = by && costOf(asked(by.price, true), 'video', lengthFor(by.model, 5));
  const silent = usual
    ? Math.max(0, shots - said) * costOf(usual.price, 'video', Math.max(QUIET_SECONDS, usual.model.spec?.seconds?.[0] ?? 0))
    : 0;
  return {
    count: shots,
    service: by?.provider.name ?? null,
    sum: by && each !== null ? shown(each * said + silent, by.price.currency) : null,
    currency: by?.price?.currency ?? 'USD',
  };
}
/**
 * The shots of several scenes on the canvas, a group for each: { box, ids }, all of them, to be made with one press there. `box`: where to look, and that is all of
 * them: "Make all" stands over the middle of what is chosen, and of five groups with three in sight it lay beyond the edge. What is made already is not looked at.
 */
export async function layScenes(at, scenes) {
  const usual = await serviceFor('video');
  const speaker = told(await speakerFor(usual), usual);
  const laid = [];
  for (const id of scenes) laid.push(await lay(at.root, id, toBoard(at), speaker));
  const open = laid.filter((one) => one?.box && one.shots.length);
  const found = open.length ? open : laid.filter((one) => one?.box);
  return { box: around(found.map((one) => one.box)), ids: found.flatMap((one) => one.ids) };
}
/** OpenFilm's styles that are drawings (plugins/canvas/src/lib/canvas-library.ts, "illustration", without oil, which can look like a photograph). */
const DRAWN = new Set([
  'watercolor',
  'sketch',
  'flat',
  'anime',
  'comic',
  'ink',
  'ukiyoe',
  'picturebook',
  'pixel',
  'crayon',
  'manga',
  'chalk',
]);
/** The pictures of a story whose maker has chosen a drawn style; null: another style, or one in words of its own, of which nobody can say. */
async function drawnStyle(root) {
  const { about } = await progress(root).catch(() => ({}));
  if (!DRAWN.has(about?.picked)) return null;
  return new Set([...[...about.pictures.values()].map((one) => one.now), ...about.looks.map((one) => one.picture)].filter(Boolean));
}
/**
 * What these runs would cost now, all together: `runs`: { verb, args, via, model, count } as a card or "Make all" on the canvas would send them. With the
 * account our server says it, by the way that makes them, and takes that or less; with a key of one's own it is reckoned from the published price. Null:
 * nobody has said a price for one of them. `free`: nothing is paid, by the plan (queue.mjs). `closed`: { plan, name, what }, the first of these that begins
 * with a higher plan than theirs: our server makes it only then. `drawn`: the story has a drawn
 * style. `instead`: { name, instead: { model, name, credits } }, the first of these would be refused with a real-looking person in its picture, and that
 * model takes it; not said of a picture that the story itself has drawn in such a style.
 */
export async function sumOfRuns(runs, root = null) {
  const paid = new Set();
  let free = false;
  let refused = null;
  let closed = null;
  const style = root && runs.some((run) => run.verb === 'video') ? await drawnStyle(root) : null;
  const asked_ = new Map(); // so many alike are asked for once: only of speech the words change the price
  const priceOne = async ({ verb, args = {}, via, model }) => {
    const service =
      ['image', 'video', 'tts', 'music', 'sfx'].includes(verb) && (await serviceFor(verb, { any: true, ...(via ? { via, model } : {}) }));
    if (!service) return null;
    paid.add(service.price?.currency ?? 'USD');
    if (service.provider.id === ACCOUNT) {
      const said = await quoteGet(verb, args, { via: ACCOUNT, model: service.model.id });
      if (said.unlimited) free = true;
      if (said.closed) closed ??= said.closed;
      const pictures = [args['first-frame'], args['last-frame'], args['input-reference']].flat().filter(Boolean);
      if (said.instead && !refused && !(style && pictures.every((one) => style.has(one))))
        refused = { name: service.model.name, instead: said.instead };
      return said.credits ?? null;
    }
    const refs = [args.voice, args['input-reference']].flat().filter(Boolean).length > 0;
    return costOf(
      asked(service.price, refs),
      verb,
      verb === 'video'
        ? lengthFor(service.model, Number(args.duration ?? args.sec) || 5)
        : verb === 'sfx'
        ? Number(args.sec) || 5
        : speechSeconds(String(args.text ?? '')),
      String(args.text ?? '').length,
    );
  };
  const costs = await Promise.all(
    runs.map(async (run) => {
      const { prompt: _p, out: _o, ...rest } = run.args ?? {};
      const key = JSON.stringify([run.verb, run.via, run.model, rest]);
      if (!asked_.has(key)) asked_.set(key, priceOne(run));
      const one = await asked_.get(key);
      return one === null ? null : one * (run.count || 1);
    }),
  );
  const [currency = 'USD'] = paid;
  return {
    amount:
      costs.includes(null) || paid.size > 1
        ? null
        : shown(
            costs.reduce((all, one) => all + one, 0),
            currency,
          ),
    currency,
    ...(free ? { free } : {}),
    ...(style ? { drawn: true } : {}),
    ...(refused ?? {}),
    ...(closed ? { closed } : {}),
  }; // some with the account and some with a key of one's own is no one sum
}
