/**
 * The story of a project, for the page: `story/story.json`, a story of the open format, version 1, whose `x.studio` names pictures and
 * sounds by their files. It is checked and changed by our own core, written whole, and so an ordinary file of
 * the project to everything else: the versions, the assistant, an agent's turn taken back.
 *
 *   GET  projects/<p>/story                    { revision, story, storage, assistantTurn }   the first time made of story/episode/manifest.json
 *   POST projects/<p>/story/apply              { expectedRevision, operations }
 *   POST projects/<p>/story/put                { operations, person? }        what the program itself does to the story (pictures that were made, pominis/money): no step of a person or an assistant; `person`: a press of theirs has led to it
 *   GET  projects/<p>/story/progress           the five steps, the outline and its size, what is still to be written (plan.mjs)
 *   POST projects/<p>/story/agree              a person agrees to the outline: the story is made of it
 *   GET  projects/<p>/story/write              { writers, writing }: who of the account could write it, for how much, and how far it is (writing/)
 *   POST projects/<p>/story/write { writer?, turn? }  the Studio writes the scenes that are open by itself, or goes on; `write/stop`
 *   POST projects/<p>/story/keep               a new outline over a story is not wanted: the story stays as it is
 *   POST projects/<p>/story/mode               { mode: steps | auto, pictures? }   who decides on the way: the person at three places, or the assistant (mode.mjs)
 *   POST projects/<p>/story/onward             { over? }   everything was handed over and the assistant has ended: { step } it is told to go on for, or null
 *   POST projects/<p>/story/shape              { aspect }                     upright or wide, before anything is drawn
 *   POST projects/<p>/story/length             { length }                     shorter or longer: what the next outline is measured by
 *   GET  projects/<p>/story/next               { title, after, number, there } the episode after this one, and its project when there is one (episode.mjs); POST { say }: a project beside this one with the same people, { project, say }
 *   POST projects/<p>/story/turn               { begins, turn }               an assistant begins or has ended: what it changed is marked
 *   GET  projects/<p>/scenes/<s>/cut           { made, changed }              changed: cut there, and the scene has gone on in the story since
 *   POST projects/<p>/scenes/<s>/cut           the scene as a timeline of the project: timelines/<s>/film.html (cuts.mjs). When the scene has changed since, what
 *                                              somebody has done there is carried over to it: { joined: { lost } }; { anew }: made of the story again, the one that was cut is kept beside
 *   POST projects/<p>/scenes/<s>/cut/aside     { n, back }   what had no place on the changed scene comes back, or is not wanted any more; cut/before: the cut as it was before the scene had changed
 *   GET  projects/<p>/scenes/<s>/cut/back      { ops, same, changed }   its times back on the lines, as our operations; and what is more than times (drawn.mjs)
 *   POST projects/<p>/scenes/<s>/cut/draw      the scene as it was cut becomes a video, and that is what a viewer sees (drawn.mjs); cut/stop, cut/leave: the pictures again
 *   POST projects/<p>/scenes/<s>/cut/taken     the story has them now
 *   GET  projects/<p>/story/cutlist?scene=     { text }   the table of a scene's time line, or of every scene's: scene, take, from, to (cutlist.mjs)
 *   POST projects/<p>/story/cutlist            { text, scene? }   what somebody has pasted, scene by scene, and what is wrong with it
 *   GET  projects/<p>/story/cut-rows?scenes=   { rows: { s1: [{ path, from, to }] } }   the main tracks of those of these scenes somebody has cut; POST { rows }: laid there, when scenes were made one or many
 *   POST projects/<p>/story/cutlist/lay        { text, scene? }   laid on the time lines, scenes that are not there yet are made: { scenes, ops }; ops: those of `scene`, which its own page makes
 *   POST projects/<p>/story/cuts/keep          { scenes?, all? }   what was cut in these scenes is what a viewer sees from now on: drawn where it is not yet (takeover.mjs)
 *   GET  projects/<p>/story/cuts               { jobs }   how far each scene is that was asked for by cut/draw
 *   POST projects/<p>/story/style           { words, name }   how the whole story looks, from OpenFilm's window of styles; the assistant's proposal stood there before
 *   GET  projects/<p>/story/tongues        { own, tongues: [{ tag, lines, open, where }], job }   its languages, and what each lacks since something was changed (tongue.mjs); POST { tag }: puts that into words, { tag, leave }: without it
 *   POST projects/<p>/story/way            { route, anew?, clip? }   one way through it as a time line of its own, to be exported (way.mjs): { folder, seconds }; cut: somebody has cut in it, it stays; clip: the fifteen seconds up to the first choice
 *   POST projects/<p>/story/clip           { path }   a video of the person's own made ready for a scene: { item, name, seconds, first, sound, voiced } (clips.mjs)
 *   POST films?of=&path=                        one file of a film somebody has finished (the body), laid aside under a name of the page's own choice; films/away { of }: it is not wanted
 *   POST films/story { of, lang, title }       what lies there as a new project, a clip a scene, or by the table in it (scenes.mjs): { project, scenes, left, say }; POST projects/<p>/story/films: as the story of this one, which has none yet
 *   POST projects/<p>/story/face           { name, path }   the person's own picture for somebody who is in no looks.json yet: it is their face as soon as there is one
 *   POST projects/<p>/story/given          { style?, things: [{ kind, name, path, find? }] }   what was picked for it in the library's window, its files lie in the project: { things, lost } (material.mjs)
 *   GET  brought                                { files }                       what somebody has brought into their projects so far, for that window; projects/<p>/brought?path=: one of them, to be heard or seen
 *   POST projects/<p>/story/script         a script the person brings (the body; ?name=): kept whole as story/script.txt; script: the same as a new project (script.mjs)
 *   POST projects/<p>/story/whatif         { choice, way, say }   what somebody would have wanted at a choice, written on the page of an ending in Play: kept for the assistant (whatif.mjs)
 *   POST sample                                { language, first? }             the example, as a project; `first`: laid on the shelf once (sample.mjs)
 *   GET  subjects?project=&language=            { subjects }                    everybody of the stories, for OpenFilm's page of subjects (subjects.mjs); POST projects/<p>/subject { id }: one of them, for a picture there; POST subjects?name=&kind= (a picture)  { subject }: one of the person's own, made where no project is open
 *   …    projects/<p>/share…, import           a story leaves the Studio and comes back (share.mjs)
 */
import { existsSync } from 'node:fs';
import { constants } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { keepAside, writeAtomic } from 'openfilm/plugin-server';
import { applyOps, forFile, isNewer, openStory, pickText } from './core.mjs';
import { OUTLINE, agree, freed, isOpen, keep, howFar, openStep, parse, progress, resize, save, shape } from './plan.mjs';
import { ANSWER, WISH, wayTo } from './whatif.mjs';
import { fromPackage, textsOf } from './package.mjs';
import { LOOKS, pictureOf } from './pictures.mjs';
import { mergeStory } from './merge.mjs';
import { begin, forget, note } from './told.mjs';
import { mine, ownFace } from './hand.mjs';
import { emptied } from './kept.mjs';
import { noteHand, ownHand, personWrote } from './hands.mjs';
import { beginWriting, firstWriter, writes as nowWrites, stopWriting, writersNow } from './writing/run.mjs';
import { readWriting } from './writing/kept.mjs';
import { beginVideo, goesOn, handedOver, readMode, setMode } from './mode.mjs';
import { MediaError } from './pack/media.mjs';
import { ownClip, playable } from './clips.mjs';
import { broughtFiles, give, sendBrought } from './material.mjs';
import { layAside, leaveOut, storyOf as filmed } from './scenes.mjs';
import {
  aside,
  asideOf,
  cutBefore,
  cutTaken,
  cutsOf,
  hash,
  layCut,
  noteCut,
  openCut,
  sameAs,
  settleAside,
  textOf,
  touched,
} from './cuts.mjs';
import { layOps, listIn, rowsOn, scenesOps, tableOf } from './cutlist.mjs';
import { backFromCut, musicTouched, sceneToCut, seconds } from './cut.mjs';
import { readFilmFile } from '../film/lib/film-core.mjs';
import { Drawings, looked } from './drawn.mjs';
import { leaveCut, takeOver } from './takeover.mjs';
import { wayOf } from './way.mjs';
import { asksFirst, leaving, maker, textOf as fileOf } from './leave.mjs';
import { inWords, noRoom } from './room.mjs';
import { keepWords, tonguesOf, translate, without } from './tongue.mjs';
import { beforeOut, closeShares, homeOf, shareRoutes } from './share.mjs';
import { sample } from './sample.mjs';
import { see } from './eyes/known.mjs';
import { made, subject, subjects } from './subjects.mjs';
import { createProject } from 'openfilm/kernel/server/projects';
import { fileName } from './pack/offline.mjs';
import { ahead, nextEpisode } from './episode.mjs';
import { MOST, ScriptError, bring, measured, textOf as wordsOf, titleIn } from './script.mjs';
import { by } from './speak.mjs';

const FILE = 'story/story.json';
const EPISODE = 'story/episode';
const PACKAGE = `${EPISODE}/manifest.json`;
/** a project's media is what is under assets/: there the library, the assistant and Cut find it */
const MEDIA = 'assets/story/';
/** @type {Map<string, { text: string, revision: number, elsewhere: number }>} what was read last, by project: another text is another revision; `elsewhere`: the last one that neither our page nor the Studio itself has written */
const seen = new Map();
/** What we have just written, by project. */
const written = new Map();

async function read(root) {
  const file = join(root, FILE);
  if (!existsSync(file)) {
    if (!existsSync(join(root, PACKAGE))) return null;
    for (const d of ['images', 'clips', 'audio'])
      if (existsSync(join(root, EPISODE, d)))
        await cp(join(root, EPISODE, d), join(root, MEDIA, d), { recursive: true, mode: constants.COPYFILE_FICLONE });
    const manifest = JSON.parse(await readFile(join(root, PACKAGE), 'utf8'));
    const texts = await textsOf(manifest, (name) => readFile(join(root, EPISODE, name), 'utf8').catch(() => ''));
    const made = fromPackage(manifest, MEDIA, texts);
    await writeAtomic(file, await fileOf(root, made));
  }
  const text = await readFile(file, 'utf8');
  const was = seen.get(root);
  if (was?.text !== text) {
    const revision = Math.max((was?.revision ?? 0) + 1, Math.floor((await stat(file)).mtimeMs));
    seen.set(root, { text, revision, elsewhere: was && written.get(root) === text ? was.elsewhere : revision });
  }
  return seen.get(root);
}
/** A scene nobody has written yet shows what the outline says will happen in it. */
const PENDING = {
  zh: '（待编写）',
  en: '(not written yet) ',
  ja: '（まだ書かれていません）',
  ko: '(아직 쓰지 않음) ',
  es: '(aún sin escribir) ',
};
async function withPlans(root, story) {
  const still = Object.keys(story.nodes).filter((id) => isOpen(story, id) && String(story.nodes[id].text ?? '').trim());
  if (!still.length) return story;
  let outline = {};
  try {
    outline = parse(await readFile(join(root, OUTLINE), 'utf8'));
  } catch {
    /* its marks alone */
  }
  const word = by(story.languages.default, PENDING);
  return {
    ...story,
    nodes: {
      ...story.nodes,
      ...Object.fromEntries(
        still.map((id) => [
          id,
          { ...story.nodes[id], text: `${word}${typeof outline.nodes?.[id]?.what === 'string' ? outline.nodes[id].what : ''}`.trim() },
        ]),
      ),
    },
  };
}

/** By project: the language that is being put into words now, or was last. */
const tongues = new Map();
/** Projects an assistant works in now: what a person writes there meanwhile, it is told (told.mjs). */
const working = new Set();
/** What an assistant's turn did to the story: the text before it and after it, by project. The first writing of a story is no change of it. */
const turns = new Map();
const cards = (text) => {
  try {
    const one = parse(text);
    return Object.fromEntries(Object.entries(one.nodes).map(([id, node]) => [id, { node, clip: one.studio?.clips?.[id] ?? null }]));
  } catch {
    return null;
  }
};
function turnOf(root, now) {
  const turn = turns.get(root);
  if (!turn?.after) return null;
  const [before, after, here] = [turn.before, turn.after, now].map(cards);
  if (!before || !after || !here) return null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const without = cards(mergeStory(...[turn.after, now, turn.before].map((text) => JSON.stringify(parse(text))))?.text ?? now) ?? here; // as it would be with the turn taken back: where that changes nothing, nothing of it is left
  const placed = (id) =>
    same(before[id]?.node, after[id]?.node) &&
    !before[id]?.clip?.pictures?.length &&
    Boolean(after[id]?.clip?.pictures?.every(({ item }) => pictureOf(item))); // pictures the program has put there meanwhile are nobody's change
  const changed = Object.keys(after).filter(
    (id) => here[id] && !placed(id) && !same(before[id], after[id]) && !same(without[id], here[id]),
  );
  if (!changed.length) return null;
  return { turn: turn.id, was: Object.fromEntries(changed.map((id) => [id, before[id]?.node ?? null])) };
}

async function report(root) {
  const now = await read(root);
  if (!now) return { revision: 0, savedAt: null, savedBy: null, story: null, storage: { status: 'none' }, clips: 'known' };
  let raw;
  try {
    raw = parse(now.text);
  } catch (e) {
    return { revision: now.revision, story: null, storage: { status: 'corrupt', reason: e.message }, clips: 'known' };
  }
  const opened = openStory(await freed(root, raw)); // `NAME: "words"` of somebody of the story is their line
  return {
    revision: now.revision,
    elsewhere: now.elsewhere,
    savedAt: null,
    savedBy: 'ui',
    story: opened.ok ? forFile(await withPlans(root, opened.story)) : null,
    storage: opened.ok ? { status: 'ok' } : { status: 'invalid', issues: opened.findings, newer: isNewer(raw) },
    clips: 'known',
    assistantTurn: turnOf(root, now.text),
  };
}
/** Where a card lies and that a way was played: nothing somebody has written. */
const UNSAID = new Set(['moveNodes', 'markRouteTested']);
const inside = (root, path) => resolve(root, path).startsWith(resolve(root) + sep);
/** The largest picture somebody makes a character or a place of. */
const PICTURE = 30 * 2 ** 20;
const refused = (status, code, message, details) => ({ refused: { status, code, message, details } });
/** One after another in a project: two windows that save in the same moment had read the same story, both were taken, and the first one's words were gone. */
const queues = new Map();
const inTurn = (work) => async (given) => {
  const key = given.params.project;
  const before = queues.get(key) ?? Promise.resolve();
  const mine = before.then(() => work(given));
  const over = mine.catch(() => {});
  queues.set(key, over);
  try {
    return await mine;
  } finally {
    if (queues.get(key) === over) queues.delete(key);
  }
};

export const history = {
  merge: Object.fromEntries(
    [FILE, OUTLINE, LOOKS, 'story/sound.json', 'story/cast.json', 'story/pictures/*.json'].map((one) => [one, mergeStory]),
  ),
  /* what a version changed, in the story's words */
  summary: async ({ before, after }) => {
    const [a, b] = await Promise.all(
      [before, after].map(async (read) => {
        try {
          const t = typeof read === 'function' ? await read(FILE) : read?.[FILE];
          return t ? parse(String(t)) : null;
        } catch {
          return null;
        }
      }),
    );
    if (!a || !b) return null;
    const changed = Object.keys({ ...a.nodes, ...b.nodes }).filter(
      (id) => JSON.stringify([a.nodes[id], a.studio?.clips?.[id]]) !== JSON.stringify([b.nodes[id], b.studio?.clips?.[id]]),
    );
    return { changed: changed.length > 0, lines: changed.map((id) => `${!a.nodes[id] ? '+' : !b.nodes[id] ? '−' : '~'} ${id}`) };
  },
};

/** The body of a request, as it came. */
async function bytesOf(req, most) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > most) throw new ScriptError('too_large');
    parts.push(part);
  }
  return Buffer.concat(parts);
}
/** A script that was brought: into this project, or a new one that is called like it. What it answers holds the sentence that goes to the assistant. */
async function brought(req, root) {
  const asked = new URL(req.url, 'http://studio').searchParams;
  const name = asked.get('name') ?? '';
  try {
    const text = await wordsOf(await bytesOf(req, MOST), name);
    const lang = asked.get('lang') ?? (/[\u4e00-\u9fff]/.test(text) ? 'zh' : 'en');
    const named = titleIn(text, name);
    const title =
      named ??
      by(lang, { zh: '未命名的故事', en: 'Untitled story', ja: '無題のストーリー', ko: '제목 없는 스토리', es: 'Historia sin título' });
    const { rows } = measured(text);
    const project = root ? null : await createProject(fileName(title));
    await bring(root ?? project.path, text);
    const say = by(lang, {
      zh: `将我的剧本${named ? `《${named}》` : ''}改编为互动故事。全文 ${rows} 行，已导入。`,
      en: `Turn my script${named ? ` “${named}”` : ''} into an interactive story. All ${rows} lines of it are here.`,
      ja: `私の脚本${named ? `『${named}』` : ''}をインタラクティブストーリーにして。全 ${rows} 行を入れてあります。`,
      ko: `내 대본${named ? ` 《${named}》` : ''}을 인터랙티브 스토리로 만들어 줘. ${rows}줄 모두 넣어 두었어.`,
      es: `Convierte mi guion${named ? ` «${named}»` : ''} en una historia interactiva. Aquí están sus ${rows} líneas.`,
    });
    return { ...(project ? { project: { id: project.id } } : {}), title, rows, say };
  } catch (error) {
    if (error instanceof ScriptError) return refused(422, error.code, 'This file cannot be read as a script.');
    throw error;
  }
}

export const close = closeShares;
/** What stands on the last picture of the fifteen seconds beside the title: whose it is, that an AI had a part in it, where it can be played. */
async function invites(root, story) {
  const { credits, url = await homeOf(root), languages } = await leaving(root, story, await maker());
  const say = (words) => by(languages.default, words);
  const author = pickText(credits.author ?? '', languages.default).trim();
  return {
    by: [
      author && say({ zh: `作者 ${author}`, en: `By ${author}`, ja: `作：${author}`, ko: `${author} 지음`, es: `De ${author}` }),
      {
        generated: say({ zh: 'AI 生成', en: 'Made with AI', ja: 'AI による制作', ko: 'AI로 제작', es: 'Hecho con IA' }),
        assisted: say({ zh: 'AI 辅助创作', en: 'AI-assisted', ja: 'AI を一部使用', ko: 'AI의 도움을 받음', es: 'Con ayuda de IA' }),
      }[credits.ai],
    ]
      .filter(Boolean)
      .join(' · '),
    address: url.replace(/^https:\/\/(?:www\.)?/, '').replace(/\/$/, ''),
  };
}
const storyNow = async (root) => {
  const now = await read(root);
  if (!now) return null;
  try {
    const opened = openStory(parse(now.text));
    return opened.ok ? opened.story : null;
  } catch {
    return null;
  }
};

export default (studio) => {
  const ids = new Map(); // what OpenFilm calls the project in a folder
  /* a scene's time line is a project of its own to OpenFilm, in the folder of the story it is of: who asks there for the story means that one */
  const rootOf = async (params) => {
    const { path } = await studio.project(params.project);
    const outer = /^(.+)[\\/]timelines[\\/][^\\/]+[\\/]?$/.exec(path)?.[1];
    if (outer && !existsSync(join(path, FILE)) && (existsSync(join(outer, FILE)) || existsSync(join(outer, PACKAGE)))) return outer;
    ids.set(path, params.project);
    return path;
  };
  /** What the Studio puts into the story. `own`: it does so by itself, as a picture takes its place; that is no step of a person, and the assistant's turn that runs has it (hands.mjs). */
  const putOps = async (root, operations, own = false) => {
    const file = join(root, FILE);
    const put = async (text) => {
      const opened = openStory(parse(text));
      const next = opened.ok ? applyOps(opened.story, operations) : opened;
      return next.ok ? fileOf(root, next.story) : null;
    };
    await read(root); // a story that came as a package is made ours first
    for (let tries = 0; tries < 5; tries += 1) {
      const text = await readFile(file, 'utf8');
      const next = await put(text);
      if (next === null) return refused(422, 'story_invalid', 'The story cannot take this.');
      if ((await readFile(file, 'utf8')) !== text) continue; // somebody has written meanwhile
      if (next !== text && own) await noteHand(root, text, next);
      written.set(root, next);
      if (next !== text) await (own ? ownHand : writeAtomic)(file, next);
      if (next !== text && !own) await personWrote(root, FILE, text, next);
      const turn = turns.get(root);
      if (turn)
        turns.set(root, {
          ...turn,
          before: (await put(turn.before)) ?? turn.before,
          ...(turn.after ? { after: (await put(turn.after)) ?? turn.after } : {}),
        }); // so that it counts as nobody's change
      return report(root);
    }
    return refused(409, 'revision_conflict', 'The story was changed elsewhere.');
  };
  /** What a time line is called in OpenFilm's own lists. */
  const called = async (root, id, name_) => {
    const index = join(root, '.openfilm/timelines.json');
    let kept = { names: {}, order: [] };
    try {
      kept = JSON.parse(await readFile(index, 'utf8'));
    } catch {
      /* the first one */
    }
    await writeAtomic(
      index,
      `${JSON.stringify(
        {
          ...kept,
          names: {
            ...Object.fromEntries(
              Object.entries(kept.names).map(([key, name]) => [/^[a-z][a-z0-9_]*$/.test(key) ? `timelines/${key}` : key, name]),
            ),
            [`timelines/${id}`]: name_,
          },
        },
        null,
        2,
      )}\n`,
    );
  };
  /** The time line of a scene, made of the story, or as somebody has cut it, on the scene as it is today (cuts.mjs). */
  const cutMade = async (root, story, id, title, anew = false) => {
    const said = await openCut(root, story, id, anew);
    await called(root, id, `${id.toUpperCase()} ${title ?? ''}`.trim());
    return said;
  };
  const storyIn = async (root) => parse((await read(root)).text);
  /** For the writer of the account: what it brings is put in as the Studio's own. */
  const writes = {
    put: (root, operations) => putOps(root, operations, true),
    storyOf: storyNow,
    changed: (root) => studio.emit(root, { progress: true }),
  };
  const drawings = new Drawings({
    studio,
    storyOf: storyNow,
    noteOf: async (root, id) => (await cutsOf(root))[id],
    put: putOps,
    taken: async (root, id, order) => cutTaken(root, await storyNow(root), id, order),
  });
  const over = takeOver({
    drawings,
    storyOf: storyNow,
    put: putOps,
    opened: (root, story, id) => cutMade(root, story, id, pickText(story.nodes[id].title, story.languages.default)),
  });
  /** Before it goes out: the story with every cut in it drawn. */
  beforeOut.now = (root, story, job) =>
    ids.has(root)
      ? over.whole(ids.get(root), root, {
          signal: job.stop.signal,
          tell: (part) => Object.assign(job, { done: Math.round(part * 100), of: 100 }),
        })
      : story;
  return {
    ...shareRoutes(studio, storyNow),
    'POST /script': async ({ req }) => brought(req, null),
    'POST /films': async ({ req }) => {
      const asked = new URL(req.url, 'http://studio').searchParams;
      return layAside(asked.get('of') ?? '', asked.get('path') ?? '', req);
    },
    'POST /films/away': async ({ req }) => (await leaveOut(String((await studio.readJson(req, 1024)).of)), {}),
    'POST /films/story': async ({ req }) => {
      const { of, lang, title, each } = await studio.readJson(req, 4096);
      return filmed(String(of), { lang: String(lang ?? 'en'), title: String(title ?? ''), each: each === true });
    },
    'POST /projects/:project/story/films': inTurn(async ({ req, params }) => {
      const root = await rootOf(params);
      const { of, lang, title } = await studio.readJson(req, 4096);
      if (await read(root)) return refused(409, 'story_there', 'There is a story already.');
      return filmed(String(of), { root, lang: String(lang ?? 'en'), title: String(title ?? '') });
    }),
    'POST /sample': async ({ req }) => {
      const { language, first } = await studio.readJson(req, 1024);
      return (
        (await sample(String(language ?? ''), first === true)) ?? refused(404, 'no_sample', 'The example did not come with this Studio.')
      );
    },
    'GET /subjects': async ({ req }) => {
      const asked = new URL(req.url, 'http://studio').searchParams;
      return { subjects: await subjects(asked.get('project') ?? '', asked.get('language') ?? '') };
    },
    'POST /subjects': async ({ req }) => {
      const asked = new URL(req.url, 'http://studio').searchParams;
      const said = Object.fromEntries(['name', 'kind', 'about'].map((one) => [one, asked.get(one) ?? '']));
      try {
        return (
          (await made(await bytesOf(req, PICTURE), { ...said, type: req.headers['content-type'] ?? '' })) ??
          refused(422, 'no_picture', 'This is not a picture that can be used.')
        );
      } catch (error) {
        if (error instanceof ScriptError) return refused(413, error.code, 'This picture is too large.');
        throw error;
      }
    },
    'POST /projects/:project/subject': async ({ req, params }) => {
      const { id } = await studio.readJson(req, 1024);
      return (await subject(await rootOf(params), String(id ?? ''))) ?? refused(404, 'gone', 'Nobody of that name is there any more.');
    },
    'POST /projects/:project/story/script': async ({ req, params }) => brought(req, await rootOf(params)),
    'GET /projects/:project/story': async ({ params }) => report(await rootOf(params)),
    'POST /projects/:project/story/apply': inTurn(async ({ req, params }) => {
      const { expectedRevision, operations } = await studio.readJson(req, 8 << 20);
      const root = await rootOf(params);
      const now = await read(root);
      if ((now?.revision ?? 0) !== expectedRevision) return refused(409, 'revision_conflict', 'The story was changed elsewhere.');
      const had = now ? openStory(parse(now.text)).story : null;
      const next = applyOps(had, operations);
      if (!next.ok) return refused(422, next.error.code, next.error.message ?? next.error.code, next.error);
      await mine(root, had, next.story).catch(() => {});
      const none = Object.keys(next.story?.nodes ?? {}).filter(
        (id) =>
          [had?.studio.clips[id], next.story.studio.clips[id]].map((clip) => Boolean(clip?.pictures?.length || clip?.source)).join() ===
          'true,false',
      );
      if (none.length) await emptied(root, none); // taken out by hand: the program does not bring them back
      if (next.story === null) {
        await rm(join(root, FILE), { force: true });
        return report(root);
      } // the first card of a story made by hand was taken back: there is none again
      await mkdir(join(root, 'story'), { recursive: true });
      const text = await fileOf(root, await freed(root, next.story));
      if (now && operations.every(({ op }) => UNSAID.has(op))) await noteHand(root, now.text, text);
      written.set(root, text);
      await writeAtomic(join(root, FILE), text);
      if (now) await personWrote(root, FILE, now.text, text);
      if (working.has(root)) await note(root, had, next.story).catch(() => {});
      if (Object.values(next.story.studio.clips).some((clip) => clip.source?.more?.length)) over.soon(params.project, root);
      return report(root);
    }),
    'POST /projects/:project/story/put': inTurn(async ({ req, params }) => {
      const { operations, person } = await studio.readJson(req, 8 << 20);
      return putOps(await rootOf(params), operations, person !== true);
    }),
    'POST /projects/:project/story/clip': async ({ req, params }) => {
      const root = await rootOf(params);
      const { path, whole } = await studio.readJson(req, 4096); // `whole`: it is a scene, or part of one, and its sound stays in it
      if (typeof path !== 'string' || !inside(root, path) || !existsSync(join(root, path)))
        return refused(422, 'clip_gone', 'There is no such video in the project.');
      try {
        if (whole) {
          const { item, seconds: long } = await playable(root, path);
          return { item, seconds: long };
        }
        return await ownClip(root, path);
      } catch (error) {
        if (error instanceof MediaError) return refused(422, error.code, 'This video cannot be used.');
        throw error;
      }
    },
    'POST /projects/:project/story/face': async ({ req, params }) => {
      const root = await rootOf(params);
      const { name, path, sheet } = await studio.readJson(req, 4096);
      if (sheet === true) await see(root, [String(path ?? '')], true); // where the face is on it, before anybody looks at their card
      return (await ownFace(root, String(name ?? ''), String(path ?? ''), sheet === true))
        ? progress(root)
        : refused(422, 'picture_gone', 'There is no such picture in the project.');
    },
    'POST /projects/:project/story/given': async ({ req, params }) => give(await rootOf(params), await studio.readJson(req, 65_536)),
    'GET /brought': async () => ({ files: await broughtFiles() }),
    'GET /projects/:project/brought': async ({ req, res, params }) => {
      const path = new URL(req.url, 'http://studio').searchParams.get('path') ?? '';
      if (!(await sendBrought(await rootOf(params), path, res))) throw new studio.HttpError(404, 'no such file');
    },
    'GET /projects/:project/story/progress': async ({ params }) => {
      const root = await rootOf(params);
      await read(root);
      return progress(root);
    },
    'POST /projects/:project/story/agree': async ({ params }) => {
      const root = await rootOf(params);
      const said = await agree(root, (files) => keepAside(root, files, 'the story before a new outline'));
      return said.refused ? refused(409, said.refused, 'The outline cannot be agreed to yet.') : progress(root);
    },
    'GET /writing': async () => ({ writes: nowWrites() }), // for the online Studio's server: nobody is put to sleep over it (pominis/web/out.mjs)
    'GET /projects/:project/story/write': async ({ params }) => {
      const root = await rootOf(params);
      const writers = await writersNow((await progress(root)).story?.unwritten.length || undefined);
      return { writers, first: await firstWriter(writers), writing: await readWriting(root) };
    },
    'POST /projects/:project/story/write': async ({ req, params }) => {
      const { writer, turn } = await studio.readJson(req, 1024);
      const press = /^[\w-]{8,64}$/.test(turn?.id ?? '') && turn.most > 0 ? { id: turn.id, most: Math.round(turn.most) } : undefined;
      const writing = await beginWriting(await rootOf(params), writes, {
        writer: typeof writer === 'string' ? writer : undefined,
        turn: press,
      });
      return { writing };
    },
    'POST /projects/:project/story/write/stop': async ({ params }) => ({ writing: await stopWriting(await rootOf(params)) }),
    'POST /projects/:project/story/keep': async ({ params }) => {
      const root = await rootOf(params);
      return (await keep(root)) ? progress(root) : refused(409, 'nothing', 'There is no new outline over a story.');
    },
    'GET /projects/:project/story/next': async ({ params }) => {
      const story = await storyNow(await rootOf(params));
      return (story && (await ahead(story))) ?? refused(409, 'no_ending', 'There is no story that ends.');
    },
    'POST /projects/:project/story/next': inTurn(async ({ req, params }) => {
      const root = await rootOf(params);
      const { say } = await studio.readJson(req, 64 << 10);
      const story = await storyNow(root);
      if (!story || !(await ahead(story))) return refused(409, 'no_ending', 'There is no story that ends.');
      const who = asksFirst(story, await maker());
      if (who) return refused(409, 'closed', who);
      return nextEpisode(root, story, String(say ?? '').trim(), async (operations) => {
        const { refused: no } = await putOps(root, operations);
        if (no) throw new Error(no.message);
      });
    }),
    'POST /projects/:project/story/video': async ({ params }) => {
      const root = await rootOf(params);
      await beginVideo(root);
      return progress(root);
    },
    'POST /projects/:project/story/mode': async ({ req, params }) => {
      const root = await rootOf(params);
      const { mode, pictures } = await studio.readJson(req, 1024);
      const was = (await readMode(root)).mode;
      if (!(await setMode(root, mode, { pictures }))) return refused(422, 'mode', 'There is no such way.');
      if (mode === 'auto' && was !== 'auto') await handedOver(root);
      return progress(root);
    },
    'POST /projects/:project/story/onward': async ({ req, params }) => {
      const root = await rootOf(params);
      const { over } = await studio.readJson(req, 1024);
      const now = await progress(root);
      const step = openStep(now, { over: over === true });
      /* all of it is there and has been looked at: what was handed over is done, and the person decides again. Else what they add later (a language, a scene) stood there as "paused", with the sum of a whole story */
      if (!step && now.mode === 'auto' && now.now === null && now.story) await setMode(root, 'steps');
      return { step: step && (await goesOn(root, step, howFar(now))) ? step : null };
    },
    'POST /projects/:project/story/length': async ({ req, params }) => {
      const root = await rootOf(params);
      const { length } = await studio.readJson(req, 1024);
      return (await resize(root, length)) ? progress(root) : refused(409, 'no_outline', 'There is no outline to measure.');
    },
    'POST /projects/:project/story/shape': async ({ req, params }) => {
      const root = await rootOf(params);
      const { aspect } = await studio.readJson(req, 1024);
      return (await shape(root, aspect)) ? progress(root) : refused(409, 'no_outline', 'There is no outline to shape.');
    },
    'POST /projects/:project/story/turn': async ({ req, params }) => {
      const root = await rootOf(params);
      const { begins, turn } = await studio.readJson(req, 1024);
      const now = await read(root);
      if (begins) {
        if (!working.has(root)) {
          await forget(root);
          await begin(root);
        }
        working.add(root);
      } else working.delete(root);
      if (begins) {
        if (now && !Object.values(cards(now.text) ?? {}).some(({ node }) => /^\s*〔/.test(typeof node.text === 'string' ? node.text : '')))
          turns.set(root, {
            id: String(turn),
            before: now.text,
            after: null,
            had: turns.get(root) && { ...turns.get(root), had: undefined },
          });
        else turns.delete(root);
        return {};
      }
      const had = turns.get(root);
      if (had && !had.after) {
        if (now && now.text !== had.before) turns.set(root, { id: had.id, before: had.before, after: now.text });
        else if (had.had) turns.set(root, had.had);
        else turns.delete(root);
      }
      return {};
    },
    'GET /projects/:project/scenes/:scene/cut': async ({ params }) => {
      const root = await rootOf(params);
      const made = existsSync(join(root, 'timelines', params.scene, 'film.html'));
      const was = (await cutsOf(root))[params.scene];
      if (!made) return { made, changed: false };
      const [film, vtt] = await Promise.all(['film.html', 'lines.vtt'].map((name) => textOf(join(root, 'timelines', params.scene, name))));
      return { made, changed: touched(was, film ?? '', vtt) !== false && !sameAs(was, await storyIn(root), params.scene) }; // somebody has cut there, and the story has gone on meanwhile
    },
    'POST /projects/:project/scenes/:scene/cut': async ({ req, params }) => {
      const root = await rootOf(params);
      const { title, anew } = await studio.readJson(req);
      return cutMade(root, await storyIn(root), params.scene, title, anew);
    },
    'POST /projects/:project/scenes/:scene/cut/aside': async ({ req, params }) => {
      const { n, back } = await studio.readJson(req, 256);
      return (await settleAside(await rootOf(params), params.scene, n, back === true))
        ? {}
        : refused(409, 'no_place', 'There is no place for it on this time line.');
    },
    'POST /projects/:project/scenes/:scene/cut/before': async ({ params }) => {
      const root = await rootOf(params);
      return (await cutBefore(root, await storyIn(root), params.scene)) ? {} : refused(409, 'nothing', 'There is no cut to go back to.');
    },
    'GET /projects/:project/story/cuts': async ({ params }) => ({ jobs: drawings.all(await rootOf(params)) }),
    'GET /projects/:project/story/cutlist': async ({ req, params }) => {
      const root = await rootOf(params);
      const story = await storyIn(root);
      const one = new URL(req.url, 'http://studio').searchParams.get('scene');
      const rows = [];
      for (const [id, node] of Object.entries(story.nodes)) {
        if (node.kind !== 'scene' || (one && one !== id)) continue;
        const film = (await textOf(join(root, 'timelines', id, 'film.html'))) ?? (await sceneToCut(root, story, id)).film;
        const table = await tableOf(readFilmFile(film).value, (src) => seconds(join(root, 'timelines', id, src)));
        rows.push(...table.map((row) => (one ? row : [`${id.toUpperCase()} ${pickText(node.title, story.languages.default)}`, ...row])));
      }
      return { text: rows.map((row) => row.join('\t')).join('\n') };
    },
    'POST /projects/:project/story/cutlist': async ({ req, params }) => {
      const root = await rootOf(params);
      const { text, scene } = await studio.readJson(req, 1 << 20);
      return listIn(root, await storyIn(root), String(text ?? ''), scene ?? null);
    },
    'GET /projects/:project/story/cut-rows': async ({ req, params }) => {
      const root = await rootOf(params);
      const asked = (new URL(req.url, 'http://studio').searchParams.get('scenes') ?? '').split(',');
      const cuts = await cutsOf(root);
      const rows = {};
      for (const id of asked) {
        if (!/^\w+$/.test(id) || !cuts[id]) continue;
        const [film, vtt] = await Promise.all(['film.html', 'lines.vtt'].map((name) => textOf(join(root, 'timelines', id, name))));
        const found =
          film !== null && touched(cuts[id], film, vtt) !== false
            ? await rowsOn(readFilmFile(film).value, (path) => seconds(join(root, path)))
            : null;
        if (found) rows[id] = found;
      }
      return { rows };
    },
    'POST /projects/:project/story/cut-rows': async ({ req, params }) => {
      const root = await rootOf(params);
      const { rows } = await studio.readJson(req, 1 << 20);
      const story = await storyIn(root);
      const scenes = Object.keys(rows ?? {}).filter((id) => story.nodes[id]?.kind === 'scene');
      for (const id of scenes) {
        const all = rows[id].filter(({ path, from, to }) => inside(root, path) && Number.isFinite(from) && to > from);
        await layCut(root, story, id, (film) => layOps(film, all));
        await called(root, id, `${id.toUpperCase()} ${pickText(story.nodes[id].title, story.languages.default)}`);
      }
      await over.now(ids.get(root) ?? params.project, root, { scenes });
      return {};
    },
    'POST /projects/:project/story/cutlist/lay': async ({ req, params }) => {
      const root = await rootOf(params);
      const { text, scene } = await studio.readJson(req, 1 << 20);
      const { scenes, wrong } = await listIn(root, await storyIn(root), String(text ?? ''), scene ?? null);
      if (wrong || !scenes.length) return refused(422, 'cut_list', 'There is something to change in the list.');
      const made = scenesOps(await storyIn(root), scenes);
      if (made.length) {
        const said = await putOps(root, made);
        if (said.refused) return said;
      }
      const story = await storyIn(root);
      let ops = null;
      for (const { id, rows } of scenes) {
        const open = id === scene;
        const laid = await layCut(root, story, id, (film) => layOps(film, rows), open);
        if (open) ops = laid;
        await called(root, id, `${id.toUpperCase()} ${pickText(story.nodes[id].title, story.languages.default)}`);
      }
      return { scenes: scenes.map(({ id }) => id), ops };
    },
    'POST /projects/:project/story/way': async ({ req, params }) => {
      const root = await rootOf(params);
      const { route, anew, lang, clip } = await studio.readJson(req, 4096);
      const story = await storyNow(root);
      const say = (text) => (typeof text === 'string' ? text : text?.[story.languages.default] ?? '');
      const way = await wayOf(
        root,
        story,
        String(route ?? ''),
        async (id) => {
          await cutMade(root, story, id, say(story.nodes[id].title));
          const [film, vtt] = await Promise.all(
            ['film.html', 'lines.vtt'].map((name) => readFile(join(root, 'timelines', id, name), 'utf8')),
          );
          const { made } = (await cutsOf(root))[id] ?? {};
          const { music } = story.nodes[id];
          return {
            film,
            vtt,
            music: made && musicTouched(made, film) ? null : music === undefined ? undefined : story.studio.music?.[music]?.item ?? '',
          };
        },
        clip ? await invites(root, story) : null,
      );
      if (!way) return refused(422, 'no_way', 'This way does not lead to an ending any more.');
      const full = await noRoom(root, {
        seconds: way.seconds,
        files: [...way.files['film.html'].matchAll(/src="\.\.\/\.\.\/([^"#]+)/g)].map((one) => one[1]),
      });
      if (full) return refused(507, 'no_room', inWords(full, lang));
      const last = way.ending;
      const id = `way-${last ?? 'to-choice'}`;
      const at = join(root, 'timelines', id);
      const was = (await cutsOf(root))[id];
      const [film, lines] = await Promise.all(['film.html', 'lines.vtt'].map((name) => textOf(join(at, name))));
      if (film !== null && touched(was, film, lines) && !anew)
        return { folder: `timelines/${id}`, cut: true, changed: was?.story !== hash(way.files) }; // somebody has cut in it: theirs, until they say otherwise
      if (film !== null) await aside(root, [`timelines/${id}/film.html`, `timelines/${id}/lines.vtt`], 'the film before it was made anew');
      await mkdir(at, { recursive: true });
      for (const [name, text] of Object.entries(way.files)) await writeAtomic(join(at, name), text);
      await noteCut(root, id, { story: hash(way.files), film: hash(way.files['film.html']), lines: way.files['lines.vtt'] });
      await called(root, id, last ? `→ ${say(story.nodes[last].title)}` : `${say(story.episode.title)} 15 s`);
      return { folder: `timelines/${id}`, seconds: way.seconds };
    },
    'POST /projects/:project/story/whatif': async ({ req, params }) => {
      const root = await rootOf(params);
      const { choice, way, say } = await studio.readJson(req, 4096);
      const story = await storyNow(root);
      if (story?.nodes[choice]?.kind !== 'choice' || typeof say !== 'string' || !say.trim() || !wayTo(story, choice))
        return refused(422, 'no_wish', 'There is no such choice.');
      if (asksFirst(story, await maker())) return refused(409, 'closed', 'Its author has not agreed to changes.');
      await rm(join(root, ANSWER), { force: true });
      await save(root, WISH, {
        choice,
        way: typeof way === 'string' ? way : null,
        say: say.trim().slice(0, 300),
        at: new Date().toISOString(),
      });
      return {};
    },
    'POST /projects/:project/story/style': async ({ req, params }) => {
      const root = await rootOf(params);
      const { words, name, id } = await studio.readJson(req, 4096);
      const file = join(root, LOOKS);
      let looks;
      try {
        looks = parse(await readFile(file, 'utf8'));
      } catch {
        return refused(409, 'no_looks', 'Nobody has been described yet.');
      }
      if (typeof words !== 'string' || !words.trim() || words.length > 600) return refused(422, 'no_style', 'A style is one sentence.');
      await writeAtomic(
        file,
        `${JSON.stringify(
          {
            ...looks,
            style: words.trim(),
            picked: { id: String(id ?? '').slice(0, 40), name: String(name ?? '').slice(0, 60), words: words.trim() },
          },
          null,
          1,
        )}\n`,
      );
      return {};
    },
    'GET /projects/:project/story/tongues': async ({ params }) => {
      const root = await rootOf(params);
      const story = await storyNow(root);
      const job = tongues.get(root);
      return {
        ...(story ? await tonguesOf(root, story) : { own: null, tongues: [] }),
        job: job ? { tag: job.tag, state: job.state, part: job.part, said: job.said } : null,
      };
    },
    'POST /projects/:project/story/tongues': async ({ req, params }) => {
      const root = await rootOf(params);
      const { tag, leave, stop } = await studio.readJson(req, 1024);
      const had = tongues.get(root);
      if (stop) {
        had?.stop.abort(new Error('stopped'));
        return {};
      }
      if (had?.state === 'making') return refused(409, 'busy', 'One language after the other.');
      if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag ?? '')) return refused(422, 'no_language', 'There is no such language.');
      if (leave) {
        const story = await storyNow(root);
        await keepWords(root, story, tag);
        return putOps(root, without(story, tag));
      }
      const job = { tag, state: 'making', part: 0, said: '', stop: new AbortController() };
      tongues.set(root, job);
      const ask = await studio.translator(root); // OpenFilm's: the person's own assistant, else the service they have chosen for it
      job.done = translate(root, () => storyNow(root), tag, {
        ask: (lines, language) => ask({ lines, language, kind: 'subtitles' }),
        signal: job.stop.signal,
        progress: (part) => {
          job.part = part;
        },
      })
        .then((ops) => putOps(root, ops))
        .then((said) => {
          if (said.refused) throw new Error(said.refused.message);
          job.state = 'made';
        })
        .catch((error) => {
          job.state = job.stop.signal.aborted ? 'stopped' : 'failed';
          job.said = String(error.message ?? error).slice(0, 300);
        });
      return { job: { tag, state: 'making', part: 0 } };
    },
    'GET /projects/:project/scenes/:scene/cut/back': async ({ params }) => {
      const root = await rootOf(params);
      const story = parse((await read(root)).text);
      const at = join(root, 'timelines', params.scene);
      const was = (await cutsOf(root))[params.scene];
      return {
        ...backFromCut(story, params.scene, await readFile(join(at, 'film.html'), 'utf8'), await readFile(join(at, 'lines.vtt'), 'utf8')),
        changed: !sameAs(was, story, params.scene),
        ...(await looked(root, story, params.scene, was)),
        ...(await asideOf(root, params.scene)),
        job: drawings.told(root, params.scene),
      };
    },
    'POST /projects/:project/scenes/:scene/cut/draw': async ({ req, params }) => {
      const root = await rootOf(params);
      const { lang, burnt } = await studio.readJson(req, 256);
      const full = await noRoom(root);
      if (full) return refused(507, 'no_room', inWords(full, lang));
      await openCut(root, await storyIn(root), params.scene);
      return drawings.draw(params.project, root, params.scene, { burnt: burnt === true });
    },
    'POST /projects/:project/story/cuts/keep': async ({ req, params }) => {
      const root = await rootOf(params);
      const { scenes, all } = await studio.readJson(req, 1 << 16);
      await over.now(ids.get(root) ?? params.project, root, { scenes: Array.isArray(scenes) ? scenes : [], all: all === true });
      return { jobs: drawings.all(root) };
    },
    'POST /projects/:project/scenes/:scene/cut/stop': async ({ params }) => drawings.stop(await rootOf(params), params.scene),
    'POST /projects/:project/scenes/:scene/cut/leave': async ({ params }) => {
      const root = await rootOf(params);
      await leaveCut(root, params.scene);
      return putOps(root, [{ op: 'setCut', node: params.scene, cut: null }]);
    },
    'POST /projects/:project/scenes/:scene/cut/taken': async ({ req, params }) => {
      const root = await rootOf(params);
      const { order } = await studio.readJson(req, 1 << 16);
      await cutTaken(root, await storyIn(root), params.scene, order);
      return { ok: true };
    },
  };
};
