/**
 * From one sentence to a story, read from the project's files and never from what was said: the outline a person agrees to
 * (`story/outline.json`), the story made of it (`story/story.json`), which step it is at, how big it gets, and what the assistant
 * is told to do next. The outline is a story of our format whose scenes and endings say in `what` what happens, so its ways are
 * checked before a word of it is written, and agreeing to it is no more than leaving the texts open.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from './core.mjs';
import { CAST, LOOKS, lacking, outlineOf, planFile, shownIn, survey, viewsOf } from './pictures.mjs';
import { another } from './kept.mjs';
import { before, handedOn } from './episode.mjs';
import { castOf } from '../../pominis/money/cast.mjs';
import { isOpen, open, textOf } from './leave.mjs';
import { isDeepStrictEqual } from 'node:util';
import { NARRATOR, SOUND, soundOf } from './voices.mjs';
import { lookedAt, readMode, unlook } from './mode.mjs';
import { ownScenes, readHand } from './hand.mjs';
import { allGiven, heardGiven, lookGiven, readGiven, seenGiven } from './given.mjs';
import { forgotten, marksOf, meetings } from './meeting.mjs';
import * as judge from './outline.mjs';
import { FIRST, isWriting, readWriting } from './writing/kept.mjs';
import { SCRIPT, chosen, excerpt, fate, leftOut, measured, ranges, scriptOf, spoken, unused } from './script.mjs';

const { fromFile, linesOf, namesIn, openStory, unquoted, withNames } = core;
const sentence = core.sentence ?? ((one) => one.code); // a build from before says codes only
const PICTURE = 6; // seconds one stands
const { LENGTHS, amount, lengthOf, otherKind, listed, measure, nameOf, order, peopleOf, readJson, say, sizeOf, storyOf, tongueOf, waysOf } =
  judge;

export { LENGTHS, isOpen, lengthOf, open, order, sizeOf, storyOf };
export const STORY = 'story/story.json';
export const OUTLINE = 'story/outline.json';
/** The half of the skill that is about pictures and sound: said where it lies, because the first half is all that an assistant is given at once. */
/** A page of the skill, as OpenFilm has its own read (`openfilm skill … --reference`): a file outside of the project is closed to the assistant since 0.6.1. */
export const guide = (name) => `\`pominis skill openfilm/story --reference ${name}\``;
const PEOPLE = guide('looks');
const HOW = guide('pictures');
const HEARD = guide('sound');
const FROM = guide('script');
const SCENES = guide('scenes');
const AGREED = '.openfilm/story-outline.json'; // the outline the story was written from, should another one be drawn over it and not be wanted
const ROUNDS = '.openfilm/story-rounds.json'; // Studio's own folder: no part of the story, of a turn or of a version

// ---------------------------------------------------------------- files

/** JSON as an assistant may leave it (`readJson`). A story comes as the Studio has it in memory (core/upgrade.ts). */
export const parse = (text) => fromFile(readJson(text));
async function load(root, file) {
  let text;
  try {
    text = await readFile(join(root, file), 'utf8');
  } catch {
    return null;
  }
  try {
    const value = parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? { value } : { broken: 'it is not an object' };
  } catch (error) {
    return { broken: error.message };
  }
}
export async function save(root, file, value) {
  const at = join(root, file);
  await mkdir(dirname(at), { recursive: true });
  const part = `${at}.${randomUUID().slice(0, 8)}.part`;
  await writeFile(part, file === STORY ? await textOf(root, value) : `${JSON.stringify(value, null, 1)}\n`);
  await rename(part, at);
}

/**
 * The story with what its people say freed of quotation marks: `林照：“先问他。”` is a line of hers only for somebody who knows that she is in the
 * story (core/lines.ts `unquoted`). Known are the people of the outline and of the looks, and who speaks elsewhere without marks. A line that
 * has its voice already stays as it is.
 */
export function plain(story, outline, looks) {
  const texts = (node) =>
    typeof node?.text === 'string' ? [[null, node.text]] : Object.entries(node?.text ?? {}).filter(([, text]) => typeof text === 'string');
  const scenes = Object.entries(story?.nodes ?? {}).filter(([, node]) => node?.kind === 'scene');
  if (!scenes.some(([, node]) => texts(node).some(([, text]) => /[:\uff1a]\s*["\u201c\u300c\u300e]/.test(text)))) return story;
  const names = new Set(
    [
      ...(Array.isArray(story.people) ? namesIn(story) : []),
      ...peopleOf(outline),
      ...(Array.isArray(looks?.looks) ? looks.looks : [])
        .filter((one) => ['person', 'voice', undefined].includes(one?.kind))
        .map((one) => String(one?.name ?? '').trim()),
      ...scenes.flatMap(([, node]) =>
        texts(node).flatMap(([, text]) => linesOf(text, namesIn(story)).map((line) => line.name.replace(/ ?[(\uff08].*$/, ''))),
      ),
    ].filter(Boolean),
  );
  const own = story.languages?.default;
  const nodes = { ...story.nodes };
  for (const [id, node] of scenes) {
    const free = (language, text) => {
      const said = story.studio?.clips?.[id]?.voices?.[language ?? own] ?? {};
      return text
        .split('\n')
        .map((line) => (Object.hasOwn(said, line.trim()) ? line : unquoted(line, names)))
        .join('\n');
    };
    nodes[id] = {
      ...node,
      text:
        typeof node.text === 'string'
          ? free(null, node.text)
          : Object.fromEntries(
              Object.entries(node.text ?? {}).map(([language, text]) => [language, typeof text === 'string' ? free(language, text) : text]),
            ),
    };
  }
  return isDeepStrictEqual(nodes, story.nodes) ? story : { ...story, nodes };
}
/** Whoever has a face or a voice in this story may speak in it: its list of who speaks (`people`) has them, too. One without such a list is read by its form, for ever. */
function known(story, looks) {
  if (!Array.isArray(story?.people)) return story;
  const people = withNames(
    story.people,
    (Array.isArray(looks?.looks) ? looks.looks : [])
      .filter((one) => ['person', 'voice', undefined].includes(one?.kind) && !one?.of)
      .map((one) => String(one?.name ?? '').trim()),
  );
  return people === story.people ? story : { ...story, people };
}
/** The same for the story of a project, with everybody it knows. */
export async function freed(root, story) {
  const [outline, looks] = await Promise.all([load(root, OUTLINE), load(root, LOOKS)]);
  return plain(known(story, looks?.value), outline?.value, looks?.value);
}
/** And written so, when nobody else is writing: for the player, the packer and Cut, which read the file. */
async function free(root) {
  const file = join(root, STORY);
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    return;
  }
  let story;
  try {
    story = parse(text);
  } catch {
    return;
  }
  const said = await freed(root, story);
  if (said !== story && (await readFile(file, 'utf8')) === text) await save(root, STORY, said);
}

// ---------------------------------------------------------------- an outline from a script

export const findings = (story, { script, ...more } = {}) =>
  judge.findings(story, {
    ...more,
    ...(script ? { script: { chosen: chosen(script), judge: (outline, add) => scripted(outline, script, add) } } : {}),
  });
/** An outline that is made from a script: every scene says on which of its lines it stands, and none of them is lost without a word. */
function scripted(outline, script, add) {
  for (const [id, node] of Object.entries(outline.nodes))
    if (node.kind === 'ending' && node.script)
      add(
        'error',
        id,
        'An ending is only a card with its words, so what stands in these lines would not be played: give them to the scene that leads to it.',
        'craft_script',
      );
    else if (node.kind === 'scene' && ranges(node.script) === null)
      add('error', id, '`script` is the lines of the script this scene stands on: "12-40", or "12-40, 55-60".', 'craft_script');
  if (!Object.values(outline.nodes).some((node) => ranges(node.script)?.length))
    return add(
      'error',
      undefined,
      `Say of every scene that comes from the script on which of its lines it stands: \`"script": "12-40"\`. A scene you add has none.`,
      'craft_script',
    );
  const left = unused(script, outline);
  const count = left.reduce((sum, [from, to]) => sum + excerpt(script, [[from, to]]).length, 0);
  if (left.length)
    add(
      'warning',
      undefined,
      `${count} lines of the script are in no scene: ${left
        .slice(0, 12)
        .map(
          ([from, to]) =>
            `${from === to ? from : `${from}-${to}`} (${excerpt(script, [[from, from]])[0]
              ?.replace(/^\d+\t/, '')
              .slice(0, 28)}…)`,
        )
        .join(', ')}${
        left.length > 12 ? ', …' : ''
      }. Give each to the scene it belongs to. What is no part of the story (a title page, a list of people, a remark to the reader) you name in \`"leftOut": "1-6"\` beside \`nodes\`.`,
      'craft_unread',
    );
}

// ---------------------------------------------------------------- the five steps

const STEPS = ['outline', 'story', 'looks', 'sample', 'all'];

/** Something is laid on the time line of the project's own film. */
function hasFilm(root) {
  try {
    return /<(?:video|audio|img|iframe)\s/.test(readFileSync(join(root, 'film.html'), 'utf8'));
  } catch {
    return false;
  }
}
/** Where the project is: for the page, the status line and the assistant. Ticks come from the files alone. */
export async function progress(root) {
  const [drawn, kept, how, hand, script, writing, given] = await Promise.all([
    load(root, OUTLINE),
    load(root, STORY),
    readMode(root),
    readHand(root),
    scriptOf(root),
    readWriting(root),
    readGiven(root),
  ]);
  const outline = drawn?.value ?? null;
  const length = lengthOf(outline);
  const opened = kept?.value ? openStory(await freed(root, kept.value)) : null;
  /* a board with nothing on it is no story yet: nothing of it is done, and an outline replaces nothing */ const story =
    opened?.ok && Object.keys(opened.story.nodes).length ? opened.story : null;
  const draft = outline ? storyOf(outline) : null;
  const good = draft ? openStory(draft) : null;
  const inOutline = outline && good ? findings(draft, { outline, length, script }) : [];
  const agreed = Boolean(outline?.agreed);
  const waiting = Boolean(drawn) && !agreed;
  const scenes = story ? order(story) : [];
  const unwritten = scenes.filter((id) => isOpen(story, id) && !story.studio.clips[id]?.source); // a scene of somebody's own film has nothing to be written
  const wrong = story
    ? findings(story, {
        length,
        people: peopleOf(outline),
        own: story.x?.came ? Object.keys(story.nodes).filter((id) => !existsSync(join(root, planFile(id)))) : ownScenes(hand, story),
        /* somebody else's story: only what was added to it is mended (whatif.mjs) */ script,
        planned: Boolean(outline),
      })
    : [];
  const shown = scenes.filter((id) => story.studio.clips[id]?.source || story.studio.clips[id]?.pictures?.length);
  const written = Boolean(story) && !unwritten.length && !wrong.some((one) => one.level === 'error');
  const lacks = story ? lacking(root, story, scenes) : [];
  /* once another scene is made the first one was seen, and what it lacks since is like anywhere else */ const past = scenes.some(
    (id, n) => n > 0 && shown.includes(id) && !lacks.includes(id),
  );
  /* The first scene comes before everything else, with those alone whom it shows: somebody sees what it becomes before the rest is written, drawn and paid.
     Not where all is written at once (an assistant of one's own does so) or was handed over, nor in a story that somebody builds or has brought. */
  const opening =
    Boolean(story && agreed && !story.x?.came && !script) &&
    how.mode !== 'auto' &&
    unwritten.length > 0 &&
    !past &&
    lacks.includes(scenes[0]);
  const waits = Boolean(unwritten.length) && writing?.state === 'stopped' && writing.why === FIRST && how.mode !== 'auto'; // the Studio has written the first scene, the others when they are asked for
  const part = opening ? 'first' : waits ? 'rest' : null;
  /* the first scene can be seen, whatever comes before it is open again for the others */ const seenFirst =
    scenes.length > 0 && !opening && !story.x?.came && !lacks.includes(scenes[0]);
  // the pictures: who is agreed, what is planned, what is there. A story that came with its pictures has no looks and needs none
  const about = story
    ? await survey(root, story, scenes, {
        people: peopleOf(outline),
        agreed: agreedPictures(outline, story, length),
        opening,
        film: length === 'film',
      })
    : null;
  if (about) {
    const first = scenes.length ? shownIn(about, story, scenes[0]) : [];
    about.due = new Set((opening ? first : about.looks).map((one) => one.name));
    /* the first scene can be drawn */ about.begun =
      about.agreed || (about.there && !about.wrong.length && first.length > 0 && first.every((one) => one.agreed));
    if (opening) about.agreed = about.begun;
  }
  const sound = story
    ? await soundOf(
        root,
        story,
        /* the mark of a scene that is still open is nobody's line */ part ? scenes.filter((id) => !unwritten.includes(id)) : scenes,
        {
          looks: about.known,
          narrator: about.narrator,
          voices: about.cast.voices ?? {},
          brought: about.cast.heard?.own ?? {},
          library: about.cast.library ?? {},
          takes: about.kept.takes,
        },
      )
    : null;
  const silent = new Set(
    sound?.lines
      .filter((line) => !line.now && line.out && sound.people.find((one) => one.name === line.who).voices[line.language].agreed)
      .map((line) => line.scene),
  ); // a voice that was agreed to is part of a scene that is done
  const came = Boolean(about) && shown.length === scenes.length && (!about.there || Boolean(story.x?.came && !sound.there)); // the second: brought back with who is who (again.mjs)
  const done = {
    outline: !waiting && (agreed || Boolean(story)),
    story: written || (opening && waits),
    looks: came || Boolean(about?.agreed),
    sample: past || (scenes.length > 0 && !lacks.includes(scenes[0]) && !silent.has(scenes[0])),
    all: scenes.length > 0 && !lacks.length && !silent.size,
  };
  const now = STEPS.find((id) => !done[id]) ?? null;
  const at = now ? STEPS.indexOf(now) : STEPS.length;
  const drawn_ = (of) => {
    const list = [...(about?.pictures.values() ?? [])].filter(of);
    return { made: list.filter((one) => one.now).length, of: list.length };
  };
  const planned = about && !scenes.some((id) => unplanned(about, story, id));
  const count = {
    story: { made: scenes.length - unwritten.length, of: scenes.length },
    looks: { made: about?.looks.filter((one) => one.picture).length ?? 0, of: about?.looks.length ?? 0 },
    sample: drawn_((one) => one.scene === scenes[0]),
    all: planned && about.pictures.size ? drawn_(() => true) : { made: scenes.length - lacks.length, of: scenes.length },
  };
  const steps = STEPS.map((id, n) => ({
    id,
    state: n < at || (id === 'sample' && seenFirst && done.sample) ? 'done' : n === at ? 'now' : 'next',
    ...(count[id]?.of ? count[id] : {}),
  }));
  const spoken = outline?.agreed
    ? story && outline.pictures > 0
      ? agreedPictures(outline, story, length)
      : outline.pictures
    : how.mode === 'auto'
    ? how.pictures
    : null; // no more are drawn than were spoken of, so no other number is shown
  const counted =
    waiting && good?.ok ? sizeOf(good.story, length) : story ? sizeOf(story, length) : good?.ok ? sizeOf(good.story, length) : null;
  const size = counted && spoken > 0 ? { ...counted, pictures: Math.min(counted.pictures, spoken) } : counted;
  const result = {
    now,
    steps,
    /** What of the steps is done for itself, whatever stands before it (src/status.tsx); the story once every scene is written. */ done: {
      ...done,
      story: Boolean(story) && !unwritten.length,
    },
    /** An ordinary video (../../pominis/page/video.ts): begun as one, or it has a film, and neither a story nor an outline. */ film:
      !drawn && !kept && !script && (how.video === true || hasFilm(root)),
    size: size && { ...size, other: otherKind(size.length) },
    mode: how.mode,
    /** What stands apart now: the `first` scene, before anything else is made; or the `rest`, which is written when somebody asks for it. */ part,
    /** How far the Studio is with writing it by itself (writing/run.mjs); null: it does not. */ writing: story ? writing : null,
    /** What they have picked for it out of the library (given.mjs). */ given,
    /** Own pictures of people nobody has described yet, by their names. */ brought: about && !about.there ? broughtOf(about, root) : {},
    pictures: about
      ? {
          looks: about.there && !about.wrong.length,
          planned: scenes.filter((id) => !unplanned(about, story, id)).length,
          scenes: scenes.length,
        }
      : null,
    outline: drawn
      ? {
          /** What of the person's script is in no scene, on purpose. */ left: script && outline ? leftOut(script, outline) : [],
          value: outline,
          broken: drawn.broken ?? null,
          agreed,
          ready: Boolean(good?.ok) && !inOutline.some((one) => one.level === 'error'),
          findings: inOutline,
          story: good?.ok ? good.story : null,
          /* one empty scene is where a blank canvas begins, nothing anybody would miss */ replaces:
            waiting && Boolean(story) && !(Object.keys(story.nodes).length === 1 && unwritten.length === 1),
        }
      : null,
    story:
      kept && (story || !opened?.ok)
        ? {
            broken: kept.broken ?? (opened?.ok ? null : 'its form is wrong'),
            title: story ? say(story.episode.title, story.languages.default) : '',
            scenes,
            unwritten,
            findings: story
              ? wrong
              : (opened?.findings ?? []).map((one) => ({ level: 'error', node: one.node, name: '', text: sentence(one), code: one.code })),
          }
        : null,
  };
  return Object.defineProperties(result, {
    about: { value: about },
    sound: { value: sound },
    held: { value: story },
    came: { value: came },
    past: { value: past },
    opened: { value: seenFirst },
    looked: { value: how.looked },
    laid: { value: how.laid },
    went: { value: how.went },
    before: { value: story || drawn ? null : await before(root) },
    script: { value: script },
    byHand: { value: Boolean(story) && !outline },
    theirs: { value: story ? ownScenes(hand, story) : [] },
  }); // for the program, no part of the answer to a page
}
const broughtOf = (about, root) =>
  Object.fromEntries(
    Object.entries(about.cast.people ?? {})
      .filter(([, one]) => one?.brought && typeof one.picture === 'string' && existsSync(join(root, one.picture)))
      .map(([name, one]) => [name, one.picture]),
  );
/** How many pictures were spoken of when the person said yes to the outline; without one, what a story of this length has. */
export function agreedPictures(outline, story, length = lengthOf(outline)) {
  const size = sizeOf(story, length);
  if (!(Number.isInteger(outline?.pictures) && outline.pictures > 0)) return size.pictures;
  const known = plainNodes(outline.nodes);
  const added = Object.entries(size.of)
    .filter(([id]) => known && !Object.hasOwn(known, id) && !size.echoes.includes(id))
    .reduce((sum, [, seconds]) => sum + Math.max(2, Math.round(seconds / PICTURE)), 0); // a scene that came later brings its own and takes none from the others
  return outline.pictures + added;
}
const plainNodes = (nodes) => (nodes && typeof nodes === 'object' && !Array.isArray(nodes) && Object.keys(nodes).length ? nodes : null);
/** A scene that has pictures of its own or a film needs no plan; every other one does, and a sound one. */
const unplanned = (about, story, id) => {
  const plan = about.plans[id];
  const clip = story.studio.clips[id];
  return plan.there ? plan.wrong.length > 0 : !clip?.source && !clip?.pictures?.length;
};

/** The person agrees: the story is there from now on, with its scenes open. The old story, where there was one, is handed to `aside` first. */
export async function agree(root, aside) {
  const now = await progress(root);
  if (!now.outline) return { refused: 'no_outline' };
  if (now.outline.agreed) return { already: true };
  if (!now.outline.ready) return { refused: 'not_ready' };
  if (existsSync(join(root, STORY))) await replacing(root, aside);
  await save(root, STORY, storyOf(now.outline.value));
  await unlook(root);
  const spoken = (await readMode(root)).pictures;
  const agreed = { ...now.outline.value, agreed: new Date().toISOString(), pictures: Math.min(now.size.pictures, spoken ?? Infinity) }; // no more of them are drawn than stood there, or on the button that handed everything over
  await save(root, OUTLINE, agreed);
  await save(root, AGREED, agreed);
  return { ok: true };
}

/**
 * Another story takes the place of the one that is there. What tells its scenes in pictures and sounds belongs to its lines and is handed to
 * `aside` with it: else the new scenes would show the old ones' pictures. People with their faces and voices stay, and so do the pieces of
 * music and sounds, which the new scenes may play; every file is still in the project.
 */
async function replacing(root, aside) {
  const old = { 'story.json': await readFile(join(root, STORY), 'utf8') };
  const plans = (await readdir(join(root, dirname(planFile('x')))).catch(() => [])).filter((name) => name.endsWith('.json'));
  const sound = await load(root, SOUND);
  for (const name of plans) old[`pictures ${name}`] = await readFile(join(root, planFile(name.slice(0, -5))), 'utf8');
  if (sound) old['sound.json'] = await readFile(join(root, SOUND), 'utf8');
  await aside?.(old);
  for (const name of plans) await rm(join(root, planFile(name.slice(0, -5))), { force: true });
  if (sound?.value) await save(root, SOUND, { ...sound.value, scenes: {} });
  await another(root);
  if (existsSync(join(root, CAST)))
    await castOf(root, (cast) => {
      cast.placed = {};
      delete cast.taps;
      cast.unlike = {};
      if (cast.heard) {
        delete cast.heard.sounds;
        delete cast.heard.music;
      }
    });
}

/** The person keeps the story they have: the new outline goes, and the one the story was written from is back in its place. */
export async function keep(root) {
  const now = await progress(root);
  if (!now.outline?.replaces) return false;
  const had = await load(root, AGREED);
  if (had?.value?.agreed) await save(root, OUTLINE, had.value);
  else await rm(join(root, OUTLINE), { force: true });
  return true;
}

/** A word that asks for more or less of it: kept with the outline, so that the next one is measured by it. */
export async function resize(root, length) {
  const drawn = await load(root, OUTLINE);
  if (!drawn?.value || !Object.hasOwn(LENGTHS, length)) return false;
  await save(root, OUTLINE, { ...drawn.value, length });
  return true;
}

/** Upright or wide, chosen before there is a picture: the story takes it from its outline. */
export async function shape(root, aspect) {
  const drawn = await load(root, OUTLINE);
  if (!drawn?.value || !['9:16', '16:9'].includes(aspect)) return false;
  await save(root, OUTLINE, { ...drawn.value, aspect });
  return true;
}

// ---------------------------------------------------------------- what the assistant is told

/** Where somebody is building the story themselves: what stands there is theirs, and what lacks is done only when they ask for it. Null: nothing lacks. */
function building(at) {
  const { story, held } = at;
  if (!at.byHand || !held) return null;
  const must = story.findings.filter((one) => one.level === 'error' && one.code !== 'craft_open');
  if (!story.unwritten.length && !must.length && Object.values(held.nodes).some((node) => node.kind === 'ending')) return null;
  const language = held.languages.default;
  const name = (id) => nameOf(held, id) || id;
  const written = story.scenes.filter((id) => !story.unwritten.includes(id));
  const each = written.length ? Math.max(18, Math.round(written.reduce((sum, id) => sum + at.size.of[id], 0) / written.length)) : 30;
  const before = (id) =>
    Object.entries(held.nodes).flatMap(([from, node]) =>
      node.kind === 'choice'
        ? node.options.filter((one) => one.to === id).map((one) => `after "${say(one.label, language)}" of ${from}`)
        : waysOf(node).includes(id)
        ? [`after ${from} "${name(from)}"`]
        : [],
    );
  return [
    `The person is building this story themselves (${SCENES}, "A story they are building"). What stands in it is theirs: every line, name and option stays word for word, also where you would write it better, unless they ask for that very thing to be different.`,
    `Not done yet${story.unwritten.length ? ', scenes without a text' : ''}:`,
    ...story.unwritten.map(
      (id) =>
        `- ${id} "${name(id)}"${before(id).length ? `, ${before(id).join(', ')}` : ', nothing leads to it'}${
          held.nodes[id].next ? `; goes on to ${held.nodes[id].next} "${name(held.nodes[id].next)}"` : ''
        }`,
    ),
    ...must.slice(0, 12).map((one) => `- ${one.node ? `${one.node} "${one.name || one.node}": ` : ''}${one.text}`),
    ...(Object.values(held.nodes).some((node) => node.kind === 'ending') ? [] : ['- there is no ending']),
    `NOW, when they have asked you to finish it: read ${STORY}, then small edits, one after the other. Fill the scenes without a text (\`text\`, a scene about ${amount(
      each,
      language,
    )} as theirs are, in the voice of what they have written); where a path leads nowhere let it lead on: to a card that is there, or to a new scene or ending of yours (${guide(
      'format',
    )}; ids not used yet; leave \`x.studio\` alone, the page gives new cards their place), as few of them as what they have set up needs. Read what they wrote on every path first, and what they have noted on the board (\`pominis canvas read\`), so that yours fits it. Then \`pominis story check\`.`,
    'When they asked for something else (a picture, one line, one scene), do only that. What lacks they know: the page says it.',
  ];
}

/** How long, and which of the two kinds: a series is filmed, unless somebody wants one that is read; `was`: that of the episode before, which this one follows. */
const lengthsNow = (was = 'film') =>
  was === 'film'
    ? [measure('film'), `Only when they want a visual novel, something to read, or no video: \`"length": "normal"\`. ${measure('normal')}`]
    : [
        `The episode before is a visual novel, and so is this one: \`"length": "${was}"\`. ${measure(was)}`,
        `Only when they want this one filmed: \`"length": "film"\`. ${measure('film')}`,
      ];
/** The one thing to do now, for the assistant. The program says it, from the files. `pictures`: they have asked for pictures, whatever else is still open. */
export function next(at, { pictures = false, others = [] } = {}) {
  const { outline, story } = at;
  const auto = at.mode === 'auto';
  if (outline?.broken) return [`${OUTLINE} cannot be read: ${outline.broken}. Repair it, then run \`pominis story check\`.`];
  if (auto && outline && !outline.agreed && outline.ready)
    return ['NOW: the person has left everything to you and waits for nothing. Say nothing and go on: `pominis story agree`.'];
  if (outline && !outline.agreed)
    return outline.ready
      ? [
          `NOW: stop and leave the word to the person, who has the whole outline in front of them. In the chat two sentences about the story itself: ${
            at.script
              ? 'whom one plays and at which moments of their script one now decides; and, when something in it does not fit together, or you left out what they would look for, that'
              : 'whom one plays, and the choice you like best'
          }${
            outline.replaces ? '; and that a yes replaces the story they have, which stays among its versions' : ''
          }. Nothing about an outline, a page, a yes, a length or a check, and no question at the end. When their answer is a yes in any words: \`pominis story agree\`. When it is a wish: change ${OUTLINE}, then \`pominis story check\`.`,
          ...(at.script ? [] : [measure(lengthOf(outline.value))]),
        ]
      : ['NOW: repair the outline, then run `pominis story check` again:', ...listed(outline.findings)];
  if (!story && at.script) {
    const of = measured(at.script);
    return [
      `NOW: the person has brought a script: ${of.rows} lines with words, about ${Math.max(
        1,
        Math.round(of.seconds / 60),
      )} minutes read aloud. Read ${FROM} first, then all of the script, with the numbers of its lines: \`pominis story script\`, and on where it says so. Then write the outline from it to ${OUTLINE} with \`"length": "${
        /* as long as an episode: it is made to be filmed, as every series; a longer one would be a hundred shots, and becomes video when they press for it */ of.length ===
        'short'
          ? 'film'
          : of.length
      }"\`, then \`pominis story check\`.`,
    ];
  }
  if (!story && at.film)
    return [
      'This project is an ordinary video: `openfilm/film` is for it. Only when the person asks for a story one plays, write its outline to story/outline.json.',
    ];
  if (!story)
    return [
      `NOW: there is no story yet. Write the outline to ${OUTLINE}: the person looks at an empty page until its title stands there.`,
      ...(others.length ? ['These stories the person has already. Yours is another one:', ...others] : []),
      ...allGiven(at.given),
      `Then run \`pominis story check\`.`,
      ...(at.before ? handedOn(at.before) : []),
      ...lengthsNow(at.before?.length),
    ];
  if (story.broken)
    return [`${STORY} cannot be read: ${story.broken}. Repair it, then run \`pominis story check\`.`, ...listed(story.findings)];
  if (!pictures) {
    const open = building(at);
    if (open) return open;
  }
  if (isWriting(at.writing)) return meanwhile(at);
  if (story.unwritten.length && at.part === 'first' && at.writing?.why === FIRST) return pictured(at, pictures);
  if (at.part === 'rest')
    return [
      'NOW: stop. The first scene is there, and the card above the message box offers to write the other scenes, with its price. When they ask for it in the chat: `pominis story write`. Wishes for the first scene are yours: words, `pominis story redraw`. In the chat one sentence about the scene itself.',
    ];
  if (story.unwritten.length && at.writing?.state === 'stopped' && at.writing.why !== 'over')
    return [
      'NOW: the Studio was writing this story itself and has stopped in the middle: `pominis story write` lets it go on where it was.',
    ];
  if (story.unwritten.length && !at.byHand) {
    const nodes = outline?.value?.nodes ?? {};
    const language = tongueOf(outline?.value);
    return [
      `NOW: write ${
        story.unwritten.length === story.scenes.length ? 'the scenes' : 'the scenes that are still open'
      }, in this order, without asking. ${
        story.unwritten.length === story.scenes.length ? `Read ${SCENES} first. ` : ''
      }Read ${STORY} once, then one small edit for each scene: replace its mark (${open(
        story.unwritten[0],
      )}) with its text. The person reads and plays each as soon as it is there. ${
        at.script
          ? `A scene is as long as its lines; one the script does not have about ${amount(30, language)}`
          : `Write each out, about ${amount(at.size.each, language)}; the lines below only say what happens in it`
      }.`,
      ...(at.script
        ? [
            "They come from the person's script, whose lines stand below each. What people say there you take over word for word, in its order, with its names; what is described becomes what one sees, in brackets, and what is thought or remembered is told in short lines, both in its words. New words are only for the paths the script does not have, and for what one sees where it says nothing of it.",
          ]
        : []),
      ...fromScript(
        at,
        story.unwritten,
        (id) =>
          `- ${open(id)} "${say(nodes[id]?.title, language)}"${
            at.size.echoes.includes(id) ? ' (one to three lines, for those only who come this way)' : ''
          }: ${say(nodes[id]?.what, language).replace(/\s+/g, ' ')}`,
      ),
      'When all are written: `pominis story check`.',
    ];
  }
  return pictured(at, pictures);
}

/** The Studio writes the scenes itself (writing/run.mjs): what of the next steps can be done beside it, so that the person sees its people soon. */
function meanwhile(at) {
  const { about, held, story } = at;
  const first = story.scenes[0];
  const itself =
    'The Studio writes the scenes itself, one after the other, and each stands in the story as soon as it is there: write none of them, and leave their words alone.';
  if (!about?.there || about.wrong.length) return [itself, ...who(at), 'Then `pominis story check`. No word in the chat before that.'];
  if (!story.unwritten.includes(first) && unplanned(about, held, first))
    return [
      itself,
      `NOW, meanwhile: tell the first scene in pictures (${HOW}). Its lines, with the seconds each stands:`,
      ...outlineOf(about.plans[first], nameOf(held, first)),
      'Then `pominis story check`.',
    ];
  return [itself, 'NOW: `pominis story check` once more. It waits until they are written. No word in the chat before that.'];
}

/** Each scene with the lines of the script it stands on, as many as one answer holds; the others by their numbers. */
function fromScript(at, ids, line) {
  let room = 14000;
  return ids.flatMap((id) => {
    const list = at.script ? ranges(at.outline?.value?.nodes?.[id]?.script) ?? [] : [];
    if (!list.length) return [`${line(id)}${at.script ? ' (not in the script)' : ''}`];
    const rows = excerpt(at.script, list).map((row) => `    ${row}`);
    const size = rows.join('\n').length;
    if (size > room) return [`${line(id)} Script: ${list.map(([from, to]) => `\`pominis story script ${from}-${to}\``).join(', ')}`];
    room -= size;
    return [line(id), ...rows];
  });
}

/** A story that is filmed (`"length": "film"`) whose storyboard is finished and of which nothing moves yet: the card above the message box turns it into video, with a price of its own, and only the person presses that. */
const isBoard = ({ outline, held }) =>
  lengthOf(outline?.value) === 'film' &&
  !Object.values(held?.studio.clips ?? {}).some(({ pictures = [] }) => pictures.some((one) => one.video));
/** The end of the way without the person: what they are told. */
export const finished = (at) => {
  const board = isBoard(at);
  return [
    `NOW: ${board ? 'the storyboard is finished' : 'it is finished'}. In the chat ${board ? 'four' : 'three'} sentences: that ${
      board ? 'the storyboard is there and can be played' : 'it is there'
    }, [Play it](${STORY}#scene=${at.story.scenes[0]}) in their language; what it cost in all;${
      board ? ' that the card above the message box turns it into video, which has a price of its own (lay and make none yourself);' : ''
    } what you are not sure about, by the names of scenes and people (what you saw and could not repair, what could not be drawn${
      unseen(at).length
        ? `, and what you have not seen as it is now: ${unseen(at)
            .map((id) => `"${nameOf(at.held, id)}"`)
            .join(', ')}`
        : ''
    }). Nothing about files, checks or how you did it.`,
  ];
};
/** The two looks in place of the person's, once each: what is a fault, and what to do about it. */
export const LOOK = {
  looks:
    'Is each as their words say, the age, the hair, the one outfit? Can two people be told apart at a glance? Is every place empty, and is there no writing that does not belong? What is wrong you draw once more: `pominis story look "NAME" --how "one sentence: what is different"`. One round, then go on: `pominis story draw --faces`. What is still not right you remember for the end.',
  /* a scene as it is seen; `again`: how one of it is drawn once more */
  scene: [
    'Look at it as a viewer does, who has each view for two seconds and hears its line. The dark band is where the words stand. Go through the views one by one and ask of each:',
    '1. Whom or what does the line speak of, and is that seen, above the band? 2. Who speaks? Everybody else who is seen has the mouth closed. 3. Is somebody missing: guests, the one who is spoken to? Is a place empty that should not be, also behind a face? Is somebody there who should not be? 4. Is it the right place, seen from the right side: what would really be behind them, from where they stand? 5. Does somebody hold, wear or show what they hide or do not have yet? Whose hand is it? 6. Same face, hair and clothes as agreed, and do the words on things fit?',
    'Compare each picture with what it was to show, written above: a painter leaves out half a sentence. Decide by what you see, not by what you have planned.',
  ],
  same: 'Ask the same of each view: whom or what the line speaks of, above the band; who has the mouth open; who is missing or too many; the right place, from the right side; what somebody holds or hides; faces, and words on things. Compare with what each picture was to show.',
  /* what is written about each scene before the next one is laid out: who only looks sees what was planned */
  line: 'write what you see, `pominis story sheet --saw "what is on the pictures: who, where, what they hold, what lies there" --lacks "what the scene says and they do not show, or who is not themselves; or none"`',
  lacks: (scene, what) =>
    `NOW: ${scene} lacks, as you have written: “${what}” Draw that picture once more, once: \`pominis story redraw ${scene} NUMBER --everywhere --how "one sentence: what is there instead"\`, with the number of the view; only what no viewer would notice stays. Then \`pominis story sheet\`.`,
  /* one that moves goes wrong in ways a picture does not */
  moves: (scene) =>
    `A view that moves stands there three times, one beside the other. Hold the three against each other: does a mouth move of somebody who does not say this line, or of anybody where nobody speaks? Does a hand, an arm, a finger or a face come out of nowhere, jump, melt or change? Is somebody or something there at the end that was not there at the beginning, also in a mirror or a door? Does it end as its line says, and the question after it, and not as it began? What is wrong stands still again: \`pominis story still ${scene} NUMBER\`, which costs nothing, and a picture that stands is better than a movement that is wrong. Another one costs, so say in the chat what was wrong and leave that to the person.`,
  repair: (scene, most) =>
    `What a viewer would notice you repair once. The picture itself is wrong: \`pominis story redraw ${scene} NUMBER --everywhere --how "one sentence: what is there instead"\` with the number of a view; every view of that picture changes with it. Wrong as a whole (two pictures in one frame, another place): with \`--anew\`, else it comes back as it was. One picture stands for two different moments: show another one there, or add one to the scene's plan. Only the wrong part of it is seen: \`close\` of that view in the plan, in words or as [left, top, width], which costs nothing. In the whole story no more than ${most} pictures are drawn once more or anew, those that hurt most. A picture drawn again is not judged a second time. What is still not right you remember for the end.`,
};
/** What nobody has looked at yet of a story whose pictures are there: scenes as they are seen, then people. `marks`: how each stands now; with them also what has changed since. */
export function toLook(at, { changed = false } = {}) {
  const { about, held, looked = {}, laid = {} } = at;
  if (!about?.there || !held) return { scenes: [], people: [], marks: { scenes: {}, faces: {} } };
  const marks = { scenes: {}, faces: {} };
  for (const id of at.story.scenes) {
    const views = viewsOf(about, held, id).filter(({ item }) => existsSync(join(about.root, item)));
    if (views.length && !held.studio.clips[id]?.source) marks.scenes[id] = markOf(views);
  } // also one of which a picture could not be made
  for (const one of about.looks)
    if (one.kind === 'person' && one.picture) {
      const list = [...about.pictures.values()].filter((other) => other.now && other.shows.includes(one.name)).map((other) => other.now);
      if (list.length) marks.faces[one.name] = markOf([one.picture, ...list]);
    }
  const open = (what) =>
    Object.keys(marks[what]).filter((id) => {
      const was = looked[what]?.[id];
      const out = laid[`${what} ${id}`];
      return (was === undefined || (changed && was !== marks[what][id])) && !(out?.last && out.mark === marks[what][id]);
    });
  return { scenes: open('scenes'), people: open('faces'), marks };
}
/** The scenes no assistant has had before it as they stand now, whatever it was told to do: for the page, and so that nobody says otherwise. */
export function unseen(at) {
  const { scenes } = toLook(at).marks;
  return Object.keys(scenes).filter((id) => at.looked.scenes?.[id] !== scenes[id]);
}
/** The one look at everybody (`looks`), or at the first scene (`sample`), is behind it: looked at, or laid out as often as that is done. */
export const past = (at, what) => Boolean(at.looked[what] || at.laid[what === 'sample' ? `scenes ${at.story?.scenes[0]}` : what]?.last);
const markOf = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 10);
const unheard = ({ sound }) => [
  ...sound.lines.filter((one) => one.state === 'missing').map((one) => one.out),
  ...sound.pieces.filter((one) => one.state === 'missing' && one.kind !== 'bed').map((one) => one.out),
];
/** What is not there, as a mark: when `draw` has said that nobody can make it (`looked.over`), a check does not send back to `draw` for the same. */
export const lackOf = (at) =>
  markOf([[...at.about.pictures].filter(([, one]) => one.state !== 'made').map(([key, one]) => [key, one.from]), unheard(at)]);
/** For somebody who was handed everything: one look at all that is there before it is called finished. Null: it was looked at. */
export function lookNow(at) {
  const { scenes, people } = toLook(at);
  const name = (id) => nameOf(at.held, id);
  if (scenes.length)
    return `NOW: look at the next scene yourself, in place of the person: \`pominis story sheet\` (${
      scenes.length === 1 ? `"${name(scenes[0])}" is left` : `${scenes.length} are left`
    }).`;
  return people.length
    ? `NOW: look yourself whether everybody stays the same person: \`pominis story faces\` shows the next one (${people.join(', ')}).`
    : null;
}
const DRAWING = new Set(['looks', 'sample', 'all']);
const MOST_TIMES = 8;
/** What there is by now of all that is planned, drawn and told in sounds. */
export const howFar = (at) =>
  JSON.stringify([
    ...at.steps.map(({ made = 0 }) => made),
    at.pictures?.planned ?? 0,
    at.sound?.there ?? false,
    at.sound?.plan?.bare?.length ?? 0,
  ]);
/**
 * Everything was handed over, and the assistant's turn has ended: the step that is open all the same and its own to do, for which the Studio says "go on"
 * (src/auto.tsx), once each (mode.mjs `went`): the five of the way, then one look at the scenes and one at the people, whatever is seen in them. Null: nothing.
 * While something is drawn it is said again as long as more has come since (`howFar`), some times at most: one such step holds several things to do, most of all
 * in a second episode, whose people are there from the start, and an assistant that stops after each would leave the person with "paused".
 * `over`: nothing is left that could be made (money/story.mjs).
 */
export function openStep(at, { over = false } = {}) {
  if (at.mode !== 'auto' || at.came || (!at.outline && !at.story)) return null; // before the first word of an outline it may have asked for the idea
  if (at.now && !over) {
    const was = at.went[at.now];
    const more = DRAWING.has(at.now) && was?.far !== undefined && was.far !== howFar(at) && was.times < MOST_TIMES;
    return !was || more ? at.now : null;
  }
  const { scenes, people } = toLook(at);
  if (scenes.length && !at.went.scenes) return 'scenes';
  return people.length && !at.went.faces ? 'faces' : null;
}
/** The places where ways meet again that nobody has read since they were written: { open, marks }. `changed`: with those that are another by now. */
export function toRead(at, { changed = false } = {}) {
  if (!at.held || at.story.unwritten.length) return { open: [], marks: {} };
  const marks = marksOf(at.held);
  const was = at.looked?.meet ?? {};
  return { open: Object.keys(marks).filter((id) => was[id] === undefined || (changed && was[id] !== marks[id])), marks };
}
/** Once the words stand and before anything is drawn or spoken: a second reader. Not for what somebody builds alone. Null: nothing to read. */
function readNow(at) {
  if (at.byHand && !(at.theirs.length && at.theirs.length < at.story.scenes.length)) return null;
  const { open } = toRead(at);
  if (!open.length) return null;
  const own = at.byHand || at.script;
  return [
    `NOW: paths meet again in this story, and there somebody easily knows or holds what one of the paths never gave them. Before anything is drawn or spoken these places are read once by somebody who has not written them. If you can give work to a helper (a subagent), give it this sentence and nothing of the story: "Run \`pominis story meet\` in ${at.about.root} and answer as it says." If not, run it yourself and read as a stranger: only what stands there, nothing you remember.`,
    `Then look up each fault yourself. What is really one you put right with the fewest words, only there: the line says what is true on every path; or somebody says it on the path that lacks it; or a branch parts them.${
      own ? ` Words ${at.script ? 'of the script' : 'the person has written'} stay, and what is wrong with them you say in the chat.` : ''
    } Then \`pominis story check\`.`,
  ];
}
const LEAVE =
  'In the chat one or two sentences about the story itself; nothing about checking, files or numbers, and of prices only what a command has told you to say.';
/** It came with its pictures and sounds: what is silent in it was meant so. */
const cameWhole = (story) => Boolean(story.x?.came) && Object.keys(story.studio.clips).length > 0;
const first_ = (at) => at.held.start ?? at.story.scenes[0];
/** After the story: who and where, the first scene, then a yes on the page, then the other scenes. All of it is planning and costs nothing. */
function pictured(at, wanted = false) {
  const { about, held: story, came, sound, looked } = at;
  const auto = at.mode === 'auto';
  const opening = at.part === 'first'; // the others are not written yet: it alone is told in pictures, and music comes with the others, unless the person has picked some
  const scenes = opening
    ? at.story.scenes.slice(0, 1)
    : at.byHand
    ? at.story.scenes.filter((id) => !at.story.unwritten.includes(id))
    : at.story.scenes;
  const name = (id) => nameOf(story, id);
  if (came) return [`NOW: nothing is open; the story has its pictures. ${LEAVE}`];
  if (!about.there && !wanted) {
    const read = readNow(at);
    if (read) return read;
  }
  if (at.byHand && !about.there && !wanted && !auto)
    return [
      `NOW: stop, the story is whole. In the chat one or two sentences: what you have added, by the names of the scenes, that every word of theirs is as it was, and [Play it](${STORY}#scene=${first_(
        at,
      )}) in their language. Pictures, voices and music when they ask for them: \`pominis story draw\`.`,
    ];
  if (!about.there)
    return [
      ...who(at),
      'Then `pominis story check`. No word in the chat before that: the story is written, and what the person waits for now are its people.',
    ];
  const { music, sounds, beds, bare = [] } = sound.plan;
  const mute = sound.there ? bare : opening && !(at.given.music.length + at.given.sounds.length) ? [] : scenes;
  const used = new Set([music, sounds, beds].flatMap((all) => Object.values(all).map((one) => one.file ?? one.find)));
  const heard =
    !mute.length || cameWhole(story)
      ? []
      : [
          opening
            ? `What one hears of it goes to ${SOUND} (${HEARD}), for this scene alone: its music, the quiet bed of its place, and the sounds of what one sees happen.`
            : `What one hears of the whole story goes to ${SOUND} (${HEARD}): two or three pieces of music, which scene has which, which has silence, one quiet bed for every place, and the sounds of what one sees happen. ${
                sound.there ? 'What stands there stays. ' : ''
              }Scenes: ${mute.map((id) => `${id} "${name(id)}"`).join(', ')}.`,
          ...heardGiven(at.given, { used, first: opening }),
        ];
  const open = scenes.filter((id) => unplanned(about, story, id));
  const first = scenes[0];
  const theirs = seenGiven(at.given, new Set([...about.pictures.values()].map((one) => one.page)));
  const plan = (ids) => [...ids.flatMap((id) => outlineOf(about.plans[id], name(id))), ...theirs, 'Then `pominis story check`.'];
  if (open.includes(first))
    return [
      `NOW: tell the first scene in pictures (${HOW}). Its lines, with the seconds each stands:`,
      ...plan([first]).slice(0, -1),
      ...heard,
      'Then `pominis story check`.',
    ];
  if (heard.length) return [`NOW: ${heard[0]}`, ...heard.slice(1), 'Then `pominis story check`.'];
  if (auto && !about.agreed)
    return about.looks.some((one) => !one.picture)
      ? ['NOW: draw everybody: `pominis story draw`.']
      : !past(at, 'looks')
      ? ['NOW: look at everybody yourself, in place of the person: `pominis story faces`.']
      : [`NOW: ${looked.looks ? 'you have looked. Go' : 'go'} on with the first scene: \`pominis story draw --faces\`.`];
  if (!about.agreed)
    return [
      `NOW: stop and leave the word to the person. The card above the message box has everybody, with a price on its button. When they say in the chat that it may be drawn: \`pominis story draw\`; when they say that these are the people: \`pominis story draw --faces\`. ${
        opening ? 'Only the first scene is written, and it' : 'The story'
      } can be played as text already: [Play it](${STORY}#scene=${first}) in their language. ${LEAVE}`,
    ];
  if (open.length)
    return [
      `NOW: tell the other scenes in pictures (${HOW}), in this order, one file each, without asking.${
        about.film ? '' : ' A picture of an earlier scene can be shown again ("s1.3").'
      } Their lines, with the seconds each stands:`,
      ...plan(open),
    ];
  const left = [...about.pictures.values()].filter((one) => one.state !== 'made');
  const drawn = [...about.pictures.values()].filter((one) => one.scene === first && one.now).length > 0;
  if (auto && !past(at, 'sample') && !left.some((one) => one.scene === first) && drawn)
    return [`NOW: look at the first scene yourself, in place of the person: \`pominis story sheet ${first}\`.`];
  const silent = unheard(at).length > 0; // whether a service is there for them, the command knows
  if (auto && (left.length || silent) && !looked.over?.[lackOf(at)]) return ['NOW: make the rest: `pominis story draw`.'];
  if (auto) {
    const look = lookNow(at);
    return look
      ? [look]
      : [
          `NOW: everything is there${
            unseen(at).length ? '' : ' and was looked at'
          }. What you have marked is drawn once more, and what it cost in all is said, by \`pominis story draw\`.`,
        ];
  }
  if (!left.length && !silent && isBoard(at))
    return [
      `NOW: stop. The storyboard is finished and can be played. The card above the message box turns it into video, one path or all of it, with its price. When they ask for that in the chat: \`pominis story film way\`, which lays the shots and makes nothing. ${LEAVE}`,
    ];
  return [
    `NOW: nothing is open${
      left.length ? `; ${left.length} pictures are planned and not drawn yet` : ''
    }. What is still to be drawn has a button with its price above the message box, and when they ask you to: \`pominis story draw\`. The story can be played at any time, what is not drawn yet is read. ${LEAVE}`,
  ];
}

/** Who is in the story and where it plays, before anything can be drawn: what to write, with the person's own pictures and what is wrong so far. */
export function who(at) {
  const own = Object.entries(at.brought ?? {});
  return [
    ...(own.length
      ? [
          'The person has brought their own pictures of people, places or things. Look at each (read the file), and let the `look` say what one sees there; these are their faces, or the place itself, nothing is drawn for them:',
          ...own.map(([name, path]) => `- ${name}: ${path}`),
        ]
      : []),
    ...(at.about?.there ? [] : lookGiven(at.given)),
    `NOW: who and where. ${at.about?.there ? 'Repair' : 'Write'} ${LOOKS} as ${PEOPLE} says: \`style\`, a \`look\` for everybody of the ${
      at.byHand ? 'story, by the names they have there,' : 'outline'
    } and every place one comes back to, and how everybody who speaks sounds.`,
    ...(at.about?.wrong ?? []).map((one) => `- must: ${one}`),
  ];
}

/** What keeps the plans from being drawn, each with its file. */
const picturesWrong = ({ about, sound, held }) =>
  about?.there || about?.wrong.length
    ? [
        ...about.wrong.map((one) => `${LOOKS}: ${one}`),
        ...sound.people
          .filter((one) => !one.voice && !cameWhole(held))
          .map((one) =>
            one.name === NARRATOR
              ? `${LOOKS}: somebody tells what nobody says: add \`"narrator": { "sex": "f", "age": "middle", "how": "…" }\` beside \`style\`.`
              : `${LOOKS}: "${one.name}" speaks ${one.lines} ${one.lines === 1 ? 'line' : 'lines'}: ${
                  about.known.some((look) => look.name === one.name) ? 'give them' : 'add them with `"kind": "voice"` and'
                } \`"voice": { "sex": "f", "age": "middle", "how": "…" }\`.`,
          ),
        ...(sound.plan.bare?.length && !cameWhole(held) ? [] : sound.plan.wrong).map((one) => `${SOUND}: ${one}`), // one that has not come to all scenes yet goes on first (`pictured`)
        ...Object.values(about.plans).flatMap((plan) => (plan.wrong ?? []).map((one) => `${planFile(plan.scene)}: ${one}`)),
      ]
    : [];

/** What became of the words of the script, while the story is only text: what is changed, and what stands nowhere. */
function becameOf(at) {
  if (!at.script || !at.held || at.about?.there) return [];
  const all = spoken(at.script);
  if (!all.length) return [];
  const { held } = at;
  const own = held.languages.default;
  const texts = Object.values(held.nodes)
    .flatMap((node) =>
      node.kind === 'scene'
        ? linesOf(say(node.text, own), namesIn(held)).map((line) => line.words)
        : node.kind === 'choice'
        ? [say(node.prompt, own), ...node.options.map((one) => say(one.label, own))]
        : [say(node.title, own), say(node.summary, own)],
    )
    .filter(Boolean);
  const now = fate(all, texts);
  const of = (state) => now.filter((one) => one.state === state);
  const row = (one) => `- line ${one.line}${one.who ? `, ${one.who}` : ''}: ${one.words}`;
  const [lost, changed] = [of('lost'), of('changed')];
  if (!lost.length && !changed.length) return [`All ${all.length} things people say in the script stand in the story, word for word.`];
  return [
    `Of ${all.length} things people say in the script ${of('kept').length} stand in the story word for word${
      changed.length ? `, ${changed.length} changed` : ''
    }${lost.length ? `, ${lost.length} nowhere` : ''}.`,
    ...(lost.length ? ['Nowhere:', ...lost.slice(0, 30).map(row)] : []),
    ...(changed.length ? ['Changed:', ...changed.slice(0, 20).map(row)] : []),
    'Put back what belongs where it was, and the words that need not be different. What you leave out on purpose you name in the chat, in one sentence, by what it was.',
  ];
}

/** What this person's other stories were about, a line each, from their projects beside this one: read once a new one is chosen and before it is written. */
export async function earlier(root) {
  const beside = dirname(root);
  const own = join(root, OUTLINE);
  let folders = [];
  try {
    folders = await readdir(beside, { withFileTypes: true });
  } catch {
    return [];
  }
  const all = await Promise.all(
    folders
      .filter((one) => one.isDirectory())
      .slice(0, 200)
      .map(async (one) => {
        const at = join(beside, one.name, OUTLINE);
        if (at === own) return null;
        const { value } = (await load(join(beside, one.name), OUTLINE)) ?? {};
        const about = say(value?.truth ?? value?.premise, value?.language);
        return value?.agreed && about
          ? { at: String(value.agreed), line: `- "${say(value.title, value.language)}": ${about.replace(/\s+/g, ' ').slice(0, 220)}` }
          : null;
      }),
  );
  return all
    .filter(Boolean)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 8)
    .map((one) => one.line);
}
/** What is worth a thought once the outline or the story holds, each thing once: no fault, and nothing has to change. Null: nothing new. */
async function thoughts(root, at) {
  const open = at.outline && !at.outline.agreed;
  const story = open ? at.outline.story : at.held;
  if (!story || at.byHand || (!open && at.about?.there)) return null;
  const said = at.looked.said ?? {};
  const theirs = Boolean(at.script) && chosen(at.script); // a script that came with its choices
  const marks = {};
  const lines = [];
  for (const { node, at: where, same } of forgotten(story)) {
    const key = `${node} ${markOf([story.nodes[node].prompt, story.nodes[node].options.map((one) => one.label)])}`;
    if (said[key]) continue;
    marks[key] = 1;
    lines.push(
      same
        ? `- ${node} "${nameOf(
            story,
            node,
          )}": whatever is picked there, the same comes, and nothing asks for it later. Let the answer come back, the skill (2, "Where paths meet again") has three ways${
            theirs ? "; the choice is the author's and stays" : ', or take the choice out'
          }.`
        : `- ${node} "${nameOf(story, node)}": once its paths have met${
            where ? ` at ${where} "${nameOf(story, where)}"` : ''
          } nothing asks any more what was picked there. If a viewer should feel later that it counted, the skill (2, "Where paths meet again") has three ways to let it; if the moment itself is enough, leave it.`,
    );
  }
  if (!lines.length) return null;
  await lookedAt(root, 'said', marks);
  return [
    'It holds. Before you go on, once, and nothing of it is an order:',
    ...lines,
    'NOW: change what you would do otherwise, or nothing, then `pominis story check` once more: it says what comes next. No word in the chat before that.',
  ];
}
/** What a check says. It counts its rounds: after the second the assistant stops repairing and says what is left. */
export async function check(root) {
  await free(root);
  const at = await progress(root);
  const about = at.outline && !at.outline.agreed ? at.outline : at.story ?? at.outline;
  const found = about?.findings ?? [];
  const file = join(root, ROUNDS);
  if (about === at.story && (isWriting(at.writing) || (at.part && about.unwritten.length))) {
    /* the first scene stands alone: that somebody tells in it is said before it is drawn */ const told =
      at.part === 'first' && !isWriting(at.writing) ? found.filter(({ code }) => code === judge.NARRATED) : [];
    const wrong = [...told.map(({ node, text }) => `${STORY}: ${node}: ${text}`), ...picturesWrong(at)];
    return {
      ok: !wrong.length,
      lines: wrong.length
        ? ['Repair these yourself, without telling the person:', ...wrong.slice(0, 30).map((one) => `- must: ${one}`)]
        : next(at),
    };
  }
  if (at.story && about === at.story && !about.broken && !found.length && !about.unwritten.length) {
    const wrong = picturesWrong(at);
    if (wrong.length) {
      let had = { round: 0 };
      try {
        had = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        /* the first */
      }
      const round = had.of === 'pictures' && Date.now() - Date.parse(had.at ?? 0) < 20 * 60_000 ? had.round + 1 : 1;
      await save(root, ROUNDS, { of: 'pictures', round: round > 4 ? 0 : round, at: new Date().toISOString() });
      return round <= 4
        ? {
            ok: false,
            lines: [
              'Repair these yourself, without telling the person, then run `pominis story check` again:',
              ...wrong.slice(0, 30).map((one) => `- must: ${one}`),
            ],
          }
        : {
            ok: false,
            lines: [
              'That was enough repairing. Tell the person in plain words which scenes have no plan for their pictures yet, and that you try again when they say so:',
              ...wrong.slice(0, 12).map((one) => `- ${one}`),
            ],
          };
    }
    const notes = [
      ...(at.sound?.plan.notes ?? []).map((one) => `- ${SOUND}: ${one}`),
      ...Object.values(at.about?.plans ?? {})
        .filter((plan) => !plan.has)
        .flatMap((plan) => (plan.notes ?? []).map((one) => `- ${plan.scene}: ${one}`)),
    ];
    if (existsSync(file)) await save(root, ROUNDS, { round: 0 }).catch(() => {});
    const more = await thoughts(root, at);
    if (more) return { ok: true, lines: more };
    return {
      ok: true,
      lines: ['It holds.', ...becameOf(at), ...(notes.length ? ['Worth a look, no order:', ...notes.slice(0, 8)] : []), ...next(at)],
    };
  }
  if (!about || about.broken || !found.length) {
    if (existsSync(file)) await save(root, ROUNDS, { round: 0 }).catch(() => {});
    const more = about && !about.broken && about === at.outline ? await thoughts(root, at) : null;
    if (more) return { ok: true, lines: more };
    const others = about ? [] : await earlier(root);
    return { ok: Boolean(about) && !about.broken, lines: [...(about && !about.broken ? ['It holds.'] : []), ...next(at, { others })] };
  }
  if (about === at.story && (at.story.unwritten.length || building(at))) {
    const wrong = at.byHand ? picturesWrong(at) : [];
    return {
      ok: !wrong.length,
      lines: wrong.length
        ? ['Repair these yourself, without telling the person:', ...wrong.slice(0, 30).map((one) => `- must: ${one}`)]
        : next(at),
    };
  }
  let had = { round: 0 };
  try {
    had = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    /* the first */
  }
  const of = about === at.outline ? 'outline' : 'story';
  const must = found.some((one) => one.level === 'error');
  const round = had.of === of && Date.now() - Date.parse(had.at ?? 0) < 20 * 60_000 ? had.round + 1 : 1;
  await save(root, ROUNDS, { of, round: round > 2 ? 0 : round, at: new Date().toISOString() });
  if (round <= 2)
    return {
      ok: !must,
      lines: [
        `Round ${round} of 2. Repair these yourself, without telling the person, then run \`pominis story check\` again:`,
        ...listed(found),
      ],
    };
  return {
    ok: !must,
    lines: [
      'That was enough repairing. Leave the rest and tell the person in plain words, a sentence each, where the story does not hold yet or what you would still change:',
      ...listed(found),
      ...(must ? [] : next(at)),
    ],
  };
}
