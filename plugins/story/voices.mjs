/**
 * What a story sounds like, read from the project's files: who speaks and with which voice (`story/cast.json`, `voices`: written by the
 * program after a press), which line has its voice and which waits for one, and the music and sounds of the whole story (`story/sound.json`,
 * the assistant's plan). Nothing here costs anything; services, money and the making are pominis/money's.
 *
 * A voice belongs to a person, in each language another one, and is agreed to with their face. A sound is kept under a name made of what it
 * is made from (who says it, in which voice, the words; or the words of a piece of music), so what is there is never ordered twice, two equal
 * lines are one sound, and a line whose words were changed waits for its own while every other one stays.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SILENCE, earlierVoices, isDoubtful, isSeen, linesOf, namesIn, readingSeconds } from './core.mjs';

export const SOUND = 'story/sound.json';
export const NARRATOR = ''; // who says what nobody says
export const PIECES = 5;
const NOISES = 24;
const A_SCENE = 5;
const PLACES = 6;
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = (value, signs = 10) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, signs);
const ASIDE = /（([^（）]*)）|\(([^()]*)\)/g;
const tone = (words) => [...new Set([...words].flatMap((sign) => ({ '?': '?', '？': '?', '!': '!', '！': '!' }[sign] ?? [])))].join('');
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
/** Services that take how a line is said beside its words: as an instruction (OpenRouter), as a tag in square brackets before them (ElevenLabs). */
export const DIRECTS = new Set(['openrouter', 'openfilm' /* one's Pominis account, which speaks with the same voices */, 'elevenlabs']);

/** What is spoken of a line: its words without what stands in brackets, and how, which is what stands in them. */
export function spoken(line) {
  const how =
    [...line.name.matchAll(ASIDE), ...line.words.matchAll(ASIDE)].map((one) => (one[1] ?? one[2] ?? '').trim()).filter(Boolean)[0] ?? '';
  return {
    name: line.name.replace(ASIDE, '').trim(),
    words: line.words.replace(ASIDE, ' ').replace(/\s+/g, ' ').trim(),
    how: how.slice(0, 160),
  };
}
/** About how long words take to say. */
export function speechSeconds(words) {
  const wide = words.match(WIDE)?.length ?? 0;
  const others = words.replace(WIDE, ' ').match(/[\p{L}\p{N}'’-]+/gu)?.length ?? 0;
  const stops = words.match(/[，。！？、；：,.!?;:…—]+/gu)?.length ?? 0;
  return Math.round((0.25 + wide * 0.21 + others * 0.34 + Math.max(0, stops - 1) * 0.2) * 10) / 10;
}

// ---------------------------------------------------------------- names of files

const LINE = /^assets\/audio\/vo\/(line-[0-9a-f]{10})\.\w+$/;
const PIECE = /^assets\/audio\/(music|sfx|bed)\/\1-([a-z][a-z0-9_]*)-([0-9a-f]{8})\.\w+$/;
/** Which sound of the story's plan a file is; null: somebody else's. */
export const lineOf = (path) => LINE.exec(path ?? '')?.[1] ?? null;
export const pieceOf = (path) => {
  const found = PIECE.exec(path ?? '');
  return found ? { kind: found[1], id: found[2], from: found[3] } : null;
};
export const OF = { line: 'assets/audio/vo', music: 'assets/audio/music', sfx: 'assets/audio/sfx', bed: 'assets/audio/bed' };
export const lineOut = ({ language, voice, words, how }) =>
  `line-${hash([
    language.slice(0, 2).toLowerCase(),
    voice.via,
    voice.id,
    words,
    DIRECTS.has(voice.via) ? how : '',
    ...(voice.manner ? [voice.manner] : []),
  ])}`;

// ---------------------------------------------------------------- how somebody sounds

const AGES = ['child', 'young', 'middle', 'old'];
/** `voice` of a look: { sex: f | m, age, how }. Null when it does not say enough to choose by. */
export function readVoice(raw) {
  if (!plain(raw)) return null;
  const sex = /^f/i.test(raw.sex ?? '') ? 'f' : /^m/i.test(raw.sex ?? '') ? 'm' : null;
  if (!sex) return null;
  return { sex, age: AGES.includes(raw.age) ? raw.age : 'middle', how: typeof raw.how === 'string' ? raw.how.trim().slice(0, 160) : '' };
}

// ---------------------------------------------------------------- the plan of music and sounds

const entry = (one) =>
  typeof one === 'string'
    ? { name: '', find: '', prompt: one.trim(), seconds: null, gain: 0 }
    : plain(one)
    ? {
        name: String(one.name ?? '')
          .trim()
          .slice(0, 40),
        find: String(one.find ?? '').trim(),
        prompt: String(one.prompt ?? one.find ?? '').trim(),
        seconds: typeof one.seconds === 'number' && one.seconds > 0 ? one.seconds : null,
        gain: typeof one.gain === 'number' ? Math.max(-20, Math.min(12, Math.round(one.gain))) : 0,
        /* one of their own, as it is */ ...(typeof one.file === 'string' ? { file: one.file.trim() } : {}),
      }
    : null;
/** What the free library is asked for: its own words, else the beginning of what a service would be told. */
export const wordsFor = (one) =>
  one.find ||
  one.prompt
    .split(/[,.;:，。；：]/)[0]
    .split(/\s+/)
    .slice(0, 8)
    .join(' ');
const OWN_SOUND = /^assets\/(?!(?:.*\/)?\.\.(?:\/|$))[^\0]+\.(?:m4a|mp3|wav|ogg|flac|aac)$/i;
/** `story/sound.json`, made sound. `lines`: the timed lines of each scene; `later`: scenes that are not written yet, whose part is read then. */
export function readSound(raw, { scenes, lines, later = [] }) {
  const wrong = [];
  const notes = [];
  const empty = { music: {}, sounds: {}, beds: {}, scenes: {} };
  if (!plain(raw)) return { ...empty, wrong: ['It has to be one JSON object with `music`, `sounds` and `scenes`.'], notes };
  const read = (what, most, seconds) => {
    const all = {};
    const list = Object.entries(plain(raw[what]) ? raw[what] : {});
    for (const [id, value] of list) {
      const one = entry(value);
      if (!/^[a-z][a-z0-9_]{0,23}$/.test(id) || id === SILENCE) {
        wrong.push(`${what}: "${id}" is no name; a short word in small letters, not "${SILENCE}".`);
        continue;
      }
      if (one?.file !== undefined && !OWN_SOUND.test(one.file)) {
        wrong.push(`${what}.${id}: \`file\` is a recording of the person's own in assets/, such as "assets/rain.m4a".`);
        continue;
      }
      if (!one || (!one.file && !one.find && one.prompt.length < 8) || one.prompt.length > 600) {
        wrong.push(`${what}.${id}: \`find\` is missing: one to three plain English words for what is heard.`);
        continue;
      }
      if (one.find.length > 60 || one.find.split(/\s+/).length > 6)
        notes.push(`${what}.${id}: \`find\` is a sentence. One to three words find more: the thing, and what it does.`);
      if (!one.name) wrong.push(`${what}.${id}: \`name\` is missing: two or three words in the language of the story.`);
      all[id] = { ...one, seconds: Math.min(seconds[1], Math.max(seconds[0], one.seconds ?? seconds[2])) };
    }
    if (list.length > most)
      wrong.push(
        `${list.length} ${{ music: 'pieces of music', beds: 'beds' }[what] ?? 'sounds'} are too many; at most ${most} for the whole story.`,
      );
    return all;
  };
  const music = read('music', PIECES, [15, 120, 60]);
  const sounds = read('sounds', NOISES, [1, 20, 3]);
  const beds = read('beds', PLACES, [8, 60, 12]);
  for (const id of Object.keys(beds))
    if (Object.hasOwn(music, id) || Object.hasOwn(sounds, id)) wrong.push(`beds.${id}: something else has that name already.`);
  const of = {};
  const known = plain(raw.scenes) ? raw.scenes : {};
  const used = new Set();
  for (const [id, one] of Object.entries(known))
    if (later.includes(id))
      for (const mark of [one?.music, `_${one?.bed}`, ...(Array.isArray(one?.sounds) ? one.sounds : []).map((sound) => `~${sound?.play}`)])
        used.add(mark);
    else if (!scenes.includes(id)) wrong.push(`scenes.${id}: there is no such scene.`);
  for (const id of scenes) {
    const one = plain(known[id]) ? known[id] : null;
    const plays = one?.music;
    if (!one || (plays !== SILENCE && !Object.hasOwn(music, plays ?? ''))) {
      wrong.push(`scenes.${id}: \`music\` is one of ${[...Object.keys(music), SILENCE].map((name) => `"${name}"`).join(', ')}.`);
      continue;
    }
    used.add(plays);
    const bed = one.bed ?? null;
    if (bed !== null && bed !== SILENCE && !Object.hasOwn(beds, bed)) {
      wrong.push(`scenes.${id}: \`bed\` is one of ${[...Object.keys(beds), SILENCE].map((name) => `"${name}"`).join(', ')}.`);
      continue;
    }
    if (bed) used.add(`_${bed}`);
    const list = [];
    const timed = lines[id] ?? [];
    if ((one.sounds?.length ?? 0) > A_SCENE)
      wrong.push(`scenes.${id}: at most ${A_SCENE} sounds, what one sees happen and expects to hear.`);
    for (const [n, sound] of (Array.isArray(one.sounds) ? one.sounds : []).entries()) {
      const place = `scenes.${id}.sounds[${n}]`;
      const at = sound?.at ?? 0;
      const line = timed[sound?.line - 1];
      if (!Object.hasOwn(sounds, sound?.play ?? '')) {
        wrong.push(`${place}: \`play\` is one of \`sounds\`.`);
        continue;
      }
      used.add(`~${sound.play}`);
      if (!line) {
        wrong.push(`${place}: \`line\` is 1 to ${timed.length}.`);
        continue;
      }
      if (typeof at !== 'number' || at < 0 || at > line.seconds) {
        wrong.push(`${place}: \`at\` is seconds after line ${sound.line} begins, at most ${line.seconds}.`);
        continue;
      }
      list.push({ play: sound.play, line: sound.line, share: Math.round((at / line.seconds) * 1000) / 1000 });
    }
    of[id] = { music: plays, bed: bed === SILENCE ? null : bed, sounds: list };
  }
  for (const id of Object.keys(music)) if (!used.has(id)) wrong.push(`No scene plays music.${id}.`);
  for (const id of Object.keys(sounds)) if (!used.has(`~${id}`)) wrong.push(`No scene plays sounds.${id}.`);
  for (const id of Object.keys(beds)) if (!used.has(`_${id}`)) wrong.push(`No scene has beds.${id}.`);
  if (scenes.length > 4 && !wrong.length && !used.has(SILENCE))
    notes.push('Every scene has music under it. The one that matters most is stronger in silence.');
  if (!wrong.length && scenes.length && !scenes.some((id) => known[id]?.bed))
    notes.push(
      'No place has a bed: where the music is silent, nothing at all is heard between two lines. Give each place one (`beds`, and `bed` in its scenes).',
    );
  return {
    music,
    sounds,
    beds,
    scenes: of,
    wrong,
    notes,
    /** Scenes nobody has said anything of yet: the plan goes on with them. */ bare: scenes.filter((id) => !plain(known[id])),
  };
}

/** The name of a piece's own file, by what it is made from: one of the library's things, else the words of the plan. */
const madeFrom = (one, chosen) =>
  chosen ? hash([chosen.cid, one.gain], 8) : hash([one.prompt, one.seconds, ...(one.gain ? [one.gain] : [])], 8);
export const outOf = (one, chosen) => `${one.kind}-${one.id}-${madeFrom(one, chosen)}`;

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
/** The text of a scene in each language it is told in: [[tag, text]]. */
export const textsOf = (story, id) => {
  const text = story.nodes[id]?.text;
  return plain(text)
    ? Object.entries(text).filter(([, one]) => typeof one === 'string' && one.trim())
    : typeof text === 'string'
    ? [[story.languages.default, text]]
    : [];
};
const made = (root, dir, out) =>
  ['m4a', 'mp3', 'wav', 'ogg', 'flac'].map((type) => `${dir}/${out}.${type}`).find((path) => existsSync(join(root, path))) ?? null;

/**
 * Everything one hears of a story. `looks`: as pictures.mjs has read them, with `voice`; `voices`: of cast.json, by language and person;
 * `brought`: a person's own files for pieces of the plan, by id; `library`: what the free library had for them, by kind and id (cast.json: the
 * three that fit best, `at` the one that is taken; null: none of them, a service is to make it); `takes`: voices of lines that no name leads back to (kept.mjs).
 * A line is `made`, `missing`, `old` (its person has another voice now, or it is to be said otherwise), or `open` (its person has none yet).
 */
export async function soundOf(
  root,
  story,
  scenes,
  { looks = [], narrator = null, voices = {}, brought = {}, library = {}, takes = {} } = {},
) {
  const drawn = await load(root, SOUND);
  const lines = [];
  const people = new Map();
  const own = story.languages.default;
  const names = new Map(looks.map((one) => [one.name.toLowerCase(), one]));
  const known = namesIn(story);
  for (const scene of scenes)
    for (const [language, text] of textsOf(story, scene)) {
      const told = linesOf(textsOf(story, scene).find(([tag]) => tag === own)?.[1] ?? '', known);
      const same = language !== own && told.length === linesOf(text).length; // in another language somebody is called otherwise: the line says who it is
      const has = story.studio?.clips?.[scene]?.source ? null : story.studio?.clips?.[scene]?.voices?.[language] ?? {};
      if (!has) continue;
      const before = Object.keys(has).length ? earlierVoices(story, scene, language) : {};
      linesOf(text, known).forEach((line, at) => {
        if (isSeen(line.whole)) return;
        const { name, words, how } = spoken(line);
        if (!/[\p{L}\p{N}]/u.test(words)) return;
        const called = same && name ? spoken(told[at]).name || name : name;
        const look = names.get(called.toLowerCase());
        const who = !name || (!look && isDoubtful(story, scene, language, line.name)) ? NARRATOR : look?.name ?? called;
        const said = who === NARRATOR && name ? `${name}。${words}` : words;
        const one = people.get(who) ?? {
          name: who,
          kind: who === NARRATOR ? 'narrator' : look?.kind ?? 'voice',
          voice: who === NARRATOR ? narrator : look?.voice ?? null,
          lines: 0,
          voices: {},
          samples: {},
        };
        people.set(who, one);
        if (language === own) one.lines += 1;
        const kept = voices[language]?.[who] ?? voices[language]?.[name];
        const voice = plain(kept) ? kept : null;
        const there = (path) => (path && existsSync(join(root, path)) ? path : null);
        const mine = there(has[line.whole]);
        const now = mine ?? there(has[before[line.whole]]);
        const out = voice ? lineOut({ language, voice, words: said, how }) : null;
        const take = mine ? null : there(takes[language]?.[line.whole]?.file);
        const file = take ?? (out && made(root, OF.line, out));
        const directed = now && !mine && voice && DIRECTS.has(voice.via) && spoken(linesOf(before[line.whole], known)[0]).how !== how; // it is to be said otherwise: the old voice goes on until its own is there
        const state = directed
          ? file
            ? 'ready'
            : 'old'
          : now && !mine
          ? tone(before[line.whole]) === tone(line.whole)
            ? 'made'
            : file
            ? 'ready'
            : out
            ? 'missing'
            : 'made' // only its signs were changed: the words in the actor's mouth are still right
          : now && (!lineOf(now) || !out || lineOf(now) === out)
          ? 'made'
          : file
          ? now
            ? 'old'
            : 'ready'
          : now
          ? 'old'
          : out
          ? 'missing'
          : 'open';
        lines.push({
          scene,
          line: at + 1,
          language,
          who,
          whole: line.whole,
          words: said,
          how,
          out,
          now,
          file,
          state,
          seconds: speechSeconds(said),
        });
        one.voices[language] = voice;
      });
    }
  // the line by which somebody is known: of the first scene they speak in the longest that is no speech
  for (const one of people.values())
    for (const language of Object.keys(one.voices)) {
      const theirs = lines.filter((line) => line.who === one.name && line.language === language);
      const first = theirs.filter((line) => line.scene === theirs[0].scene);
      const short = (list) => list.filter((line) => line.seconds >= 1.2 && line.seconds <= 7).sort((a, b) => b.seconds - a.seconds)[0];
      one.samples[language] = short(first) ?? short(theirs) ?? theirs.sort((a, b) => a.seconds - b.seconds)[0];
    }
  const timed = Object.fromEntries(
    scenes.map((id) => [
      id,
      linesOf(textsOf(story, id).find(([language]) => language === own)?.[1] ?? '').map((line) => ({
        seconds: Math.round(readingSeconds(line.whole) * 10) / 10,
      })),
    ]),
  );
  const plan = drawn?.value
    ? readSound(drawn.value, {
        scenes,
        lines: timed,
        later: Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene' && !scenes.includes(id)),
      })
    : { music: {}, sounds: {}, beds: {}, scenes: {}, wrong: drawn ? [`It cannot be read: ${drawn.broken}.`] : [], notes: [] };
  const pieces = plan.wrong.length
    ? []
    : [
        ['music', plan.music],
        ['sfx', plan.sounds],
        ['bed', plan.beds],
      ].flatMap(([kind, all]) =>
        Object.entries(all).map(([id, one]) => {
          const asked = hash([wordsFor(one), one.seconds], 8);
          const kept = library[`${kind}-${id}`];
          const pick = kept?.asked === asked ? kept : null;
          const chosen = pick?.list[pick.at] ?? null;
          const from = madeFrom(one, chosen);
          const out = `${kind}-${id}-${from}`;
          const where = scenes.filter((scene) =>
            kind === 'music'
              ? plan.scenes[scene].music === id
              : kind === 'bed'
              ? plan.scenes[scene].bed === id
              : plan.scenes[scene].sounds.some((sound) => sound.play === id),
          );
          const item =
            kind === 'music'
              ? story.studio?.music?.[id]?.item
              : scenes
                  .flatMap((scene) => story.studio?.clips?.[scene]?.sounds ?? [])
                  .find((sound) => pieceOf(sound.item)?.kind === kind && pieceOf(sound.item).id === id)?.item;
          const own =
            brought[`${kind}-${id}`] ?? (typeof brought[id] === 'string' && brought[id].startsWith(`${OF[kind]}/`) ? brought[id] : null);
          /* by its name alone: before places had one, too */ const now =
            [item, own].find((path) => path && existsSync(join(root, path))) ?? null;
          const file = one.file && existsSync(join(root, one.file)) ? one.file : made(root, OF[kind], out);
          const state = now ? (pieceOf(now) && pieceOf(now).from !== from ? 'old' : 'made') : file ? 'ready' : 'missing';
          return {
            kind,
            id,
            ...one,
            words: wordsFor(one),
            asked,
            pick,
            chosen,
            out,
            scenes: where,
            now: now ?? file,
            file,
            state,
            /* the free library has not been asked yet, or what it gave is not here */ open:
              !file && ['missing', 'old'].includes(state) && (!pick || chosen !== null),
          };
        }),
      );
  return {
    own,
    there: Boolean(drawn),
    plan,
    pieces,
    lines,
    people: [...people.values()].sort((a, b) => Number(a.name === NARRATOR) - Number(b.name === NARRATOR) || b.lines - a.lines),
  };
}

/**
 * What puts the sounds that are there into the story, as its own operations, and what the program has put there. A person's own sound, one
 * they have moved or taken away, and music they have chosen for a scene stay as they are. A scene never names a sound that is not there.
 */
export function placing(root, story, sound, heard = {}) {
  const operations = [];
  const marks = { ...heard, music: { ...heard.music }, sounds: { ...heard.sounds } };
  for (const line of sound.lines) {
    const voice = sound.people.find((one) => one.name === line.who)?.voices[line.language];
    const known = story.studio?.clips?.[line.scene]?.voices?.[line.language]?.[line.whole];
    if (
      line.file &&
      known !== line.file &&
      (!known || !existsSync(join(root, known)) || (lineOf(known) && voice?.agreed)) &&
      !operations.some((one) => one.node === line.scene && one.language === line.language && one.words === line.whole)
    )
      operations.push({ op: 'setVoice', node: line.scene, language: line.language, words: line.whole, item: line.file });
  }
  const quiet = new Set();
  const has = new Set();
  for (const piece of sound.pieces) {
    const now = story.studio?.music?.[piece.id]?.item;
    if (piece.kind !== 'music') continue;
    const mine = now && pieceOf(now) && existsSync(join(root, now)) ? now : null;
    if (piece.file && now !== piece.file && (!now || mine || !existsSync(join(root, now))))
      operations.push({ op: 'setMusic', music: piece.id, item: piece.file });
    if (piece.file || piece.now) has.add(piece.id);
  }
  for (const [scene, one] of Object.entries(sound.plan.scenes ?? {})) {
    if (sound.plan.wrong.length) break;
    const now = story.nodes[scene]?.music;
    if (has.size && (one.music === SILENCE || has.has(one.music)) && now !== one.music && (now === undefined || now === marks.music[scene]))
      operations.push({ op: 'setField', node: scene, field: 'music', value: one.music });
    if (has.size && (now === undefined || now === marks.music[scene]) && (one.music === SILENCE || has.has(one.music)))
      marks.music[scene] = one.music;
    const list = story.studio?.clips?.[scene]?.sounds ?? [];
    const put = new Set(marks.sounds[scene] ?? []);
    const marked = () => {
      const seen = {};
      return (mark) => {
        seen[mark] = (seen[mark] ?? 0) + 1;
        return seen[mark] > 1 ? `${mark} ${seen[mark]}` : mark;
      };
    };
    /* the same twice in one line is two */ let nth = marked();
    const wants = new Map([
      ...(one.bed ? [[`bed ${one.bed}`, { play: one.bed, line: 1, share: 0, bed: true }]] : []),
      ...one.sounds.map((sound) => [nth(`${sound.line} ${sound.play}`), sound]),
    ]);
    const dropped = new Set([...put].filter((mark) => !wants.has(mark)));
    for (const mark of dropped) put.delete(mark); // the plan has it no longer, and nobody has moved it: it goes
    nth = marked();
    const next = list.flatMap((other) => {
      const mine = pieceOf(other.item);
      if (!mine) return [other];
      if (dropped.has(mine.kind === 'bed' ? `bed ${mine.id}` : nth(`${other.from ?? 1} ${mine.id}`))) return [];
      const piece = sound.pieces.find((p) => p.kind === mine.kind && p.id === mine.id);
      if (!piece?.file || piece.file === other.item) return [other];
      quiet.add(piece.file);
      return [{ ...other, item: piece.file }];
    });
    for (const [mark, { play, line, share, bed }] of wants) {
      const piece = sound.pieces.find((p) => p.kind === (bed ? 'bed' : 'sfx') && p.id === play);
      if (!piece?.file || put.has(mark)) continue;
      put.add(mark);
      quiet.add(piece.file);
      next.push({ item: piece.file, ...(line > 1 ? { from: line } : {}), ...(share ? { at: share } : {}), ...(bed ? { loop: true } : {}) });
    }
    if (put.size || dropped.size) marks.sounds[scene] = [...put];
    if (JSON.stringify(next) !== JSON.stringify(list))
      operations.push({
        op: 'setSounds',
        node: scene,
        sounds: next.sort(
          (a, b) => (a.from ?? 1) - (b.from ?? 1) || Number(Boolean(b.loop)) - Number(Boolean(a.loop)) || (a.at ?? 0) - (b.at ?? 0),
        ),
      });
  }
  const had = story.studio?.quiet ?? [];
  if ([...quiet].some((one) => !had.includes(one))) operations.push({ op: 'setQuiet', items: [...new Set([...had, ...quiet])] }); // as loud as they came in: a package does not lift rain to the voices
  return { operations, heard: marks };
}
