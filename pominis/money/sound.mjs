/**
 * Voices, music and sounds of a story: which voices the service has, whose voice is proposed, what a press would make of them, and what
 * happens to a sound when it is there. The lots, their order, stops and crashes are story.mjs's, the making of each is orders.mjs's, what a
 * story lacks is read from its files (plugins/story/voices.mjs).
 *
 * A voice whose answer was lost is asked back where the service keeps a list of what it has made (ElevenLabs): it is there and was paid, or it
 * is not and may be sent again. Where nobody can tell, it is marked at its line and waits for a press.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { runGet } from '../../packages/openfilm/studio/server/get.mjs';
import { providerKey } from '../../packages/openfilm/studio/server/keys.mjs';
import { libraryVoices } from '../../packages/openfilm/studio/server/library.mjs';
import { call, serviceUrl } from '../../packages/openfilm/studio/server/providers/common.mjs';
import { doorFor } from '../../packages/openfilm/studio/server/providers/door.mjs';
import { listProviders, providerSettings } from '../../packages/openfilm/studio/server/providers/index.mjs';
import { dropTranscripts } from '../../packages/openfilm/studio/server/transcripts.mjs';
import { wordsOf } from '../../packages/openfilm/src/library-words.mjs';
import { CREDITS } from '../../plugins/story/coins.mjs';
import { DIRECTS, NARRATOR, lineOut, speechSeconds } from '../../plugins/story/voices.mjs';
import { castOf } from './cast.mjs';
import { lastVoice } from './former.mjs';
import { level, note, noted } from './level.mjs';
import { ELEVEN, VOICES, speaks } from './openrouter-sound.mjs';
import { costOf } from './prices.mjs';
import { routed } from './account.mjs';

// ---------------------------------------------------------------- the voices there are

const kept = new Map();
const HOUR = 3600_000;
const sexOf = (value) => (/^(f|女|w)/i.test(value ?? '') ? 'f' : /^(m|男)/i.test(value ?? '') ? 'm' : '');
const ageOf = (value) =>
  /young|youth|年轻|青年/i.test(value ?? '')
    ? 'young'
    : /\bmiddle|\bmature|中年/i.test(value ?? '')
    ? 'middle'
    : /\b(old|elder|aged)|老/i.test(value ?? '')
    ? 'old'
    : '';
/** Every voice of a service, each: { id, name, gender, age, languages, about, uses, account }. OpenFilm's library first, then what the account itself has. */
export async function voicesOf(root, { provider: { id: via }, model }) {
  const name = routed(via) ? `${via} ${model.id}` : via;
  const had = kept.get(name);
  if (had && Date.now() - had.at < HOUR) return had.voices;
  const listed = libraryVoices()
    .voices.filter((one) => one.provider === via && !one.pair)
    .map((one) => ({
      id: one.id,
      name: one.name,
      gender: sexOf(one.gender),
      age: ageOf(one.age),
      languages: one.language ? [one.language.toLowerCase()] : [],
      about: [one.description, ...(one.tags ?? [])].filter(Boolean).join('. '),
      uses: one.uses ?? 0,
      account: false,
    }));
  let own = [];
  try {
    const said = JSON.parse(await runGet(root, 'voice', { limit: '100' }, { via, ...(routed(via) ? { model: model.id } : {}) }));
    own = (said.voices ?? []).map((one) => {
      const known = via === 'google' || routed(via) ? VOICES[one.voiceId] : null;
      return {
        id: one.voiceId,
        name: one.name ?? one.voiceId,
        gender: sexOf(one.gender) || known?.gender || '',
        age: known?.age ?? ageOf(one.description),
        languages: String(one.language ?? '')
          .toLowerCase()
          .split(/[\s,]+/)
          .filter(Boolean),
        about: one.description ?? '',
        uses: 0,
        account: true,
      };
    });
  } catch (error) {
    if (!listed.length) console.error(`voices of ${via}: ${error.message}`);
  }
  const by = new Map(listed.map((one) => [one.id, one]));
  for (const one of own) by.set(one.id, by.has(one.id) ? { ...by.get(one.id), account: true } : one);
  const voices = [...by.values()];
  if (voices.length) kept.set(name, { at: Date.now(), voices });
  return voices;
}
/** Whose voice it is, as one name: at one service each maker's voices are spoken by its own model. */
export const whose = (voice) => (routed(voice.via) && Object.hasOwn(ELEVEN, voice.id) ? `${voice.via} eleven` : voice.via);
/** The service with the model that speaks with this voice: the chosen one where it does. */
export async function speakerOf(voice, serviceFor) {
  const chosen = await serviceFor('tts', { via: voice.via });
  if (!chosen || !routed(voice.via) || speaks(chosen.model.id, voice.id)) return chosen;
  const model = chosen.provider.models?.tts?.find((one) => speaks(one.id, voice.id));
  return model ? serviceFor('tts', { via: voice.via, model: model.id }) : null;
}
const NEXT = { child: 0, young: 1, middle: 2, old: 3 };
const stems = (text) => new Set(wordsOf(text).filter((word) => word.length > 2));
/** How well a voice fits who somebody is: the language, a woman or a man, the age, then the words of both descriptions. */
function fits(voice, who, language, others) {
  let score = 0;
  const tongue = language.slice(0, 2).toLowerCase();
  const speaks = voice.languages.length ? voice.languages.some((one) => one.startsWith(tongue)) : null;
  score += speaks === true ? 100 : speaks === null ? 90 : 0;
  if (who.sex) score += voice.gender === who.sex ? 60 : voice.gender ? -200 : 0;
  if (who.age && voice.age) {
    const far = Math.abs(NEXT[who.age] - NEXT[voice.age]);
    score += far === 0 ? 26 : far === 1 ? 6 : -14;
  }
  const about = stems(voice.about);
  let same = 0;
  for (const word of stems(who.how ?? '')) if (about.has(word)) same += 1;
  score += Math.min(4, same) * 9;
  if (who.age === 'child' && /child|kid|girl|boy|童/i.test(`${voice.name} ${voice.about}`)) score += 30;
  if (who.narrator && /narrat|story|audiobook|旁白|讲述/i.test(voice.about)) score += 14;
  if (voice.account) score += 5;
  score += Math.min(6, Math.log10(1 + voice.uses) * 0.7);
  for (const other of others)
    if (other.gender === voice.gender) {
      if (other.age === voice.age) score -= 5;
      let alike = 0;
      for (const word of stems(other.about)) if (about.has(word)) alike += 1;
      score -= Math.min(8, alike);
    }
  return score; // whoever is there already is to be told apart
}
/** The voices for one person, the best first; those others have come last. `taken`: the other people's, by id. */
export function ranked(voices, who, language, taken = []) {
  const ids = new Set(taken);
  const others = voices.filter((one) => ids.has(one.id));
  return voices
    .map((one) => ({ one, score: fits(one, who, language, others) - (ids.has(one.id) ? 150 : 0) }))
    .sort((a, b) => b.score - a.score || a.one.name.localeCompare(b.one.name))
    .map(({ one }) => one);
}
const whoOf = (one) => ({ ...(one.voice ?? {}), narrator: one.name === NARRATOR });
const TONGUES = new Intl.DisplayNames(['en'], { type: 'language' });
const tongueOf = (language) => TONGUES.of(String(language || 'en').split('-')[0]);
const SPEAKER = {
  child: { f: "a little girl of about ten, a child's voice", m: "a little boy of about ten, a child's voice" },
  young: { f: 'a young woman', m: 'a young man' },
  middle: { f: "a woman in her forties, a woman's voice", m: 'a man in his forties' },
  old: {
    f: 'a grandmother of over seventy with a thin, cracked, breathy old voice',
    m: 'an old man of over sixty with a worn, slightly cracked voice',
  },
};
/**
 * Who speaks, in words, for the voices of OpenRouter: they have no age of their own and are what one says of the speaker. Without it a mother
 * of seventy sounds like thirty, whichever voice she has. The language stands first: without it many Chinese lines come with an English accent,
 * some half in English. It is kept with the voice from the day it is given, so that all lines of one person are asked for alike, and a story
 * that was spoken without it stays as it is.
 */
export const mannerOf = (via, who, language) =>
  routed(via) && who?.sex
    ? `Speak in native ${tongueOf(language)}, as people there speak at home. Speaker: ${SPEAKER[who.age ?? 'middle'][who.sex]}${
        who.how ? `; ${who.how.replace(/[[\]\s]+/g, ' ').trim()}` : ''
      }.`
    : '';
const asVoice = (service, one, who, language) => {
  const manner = Object.hasOwn(ELEVEN, one.id) ? '' : mannerOf(service.provider.id, who, language); // these have a speaker of their own
  return {
    via: service.provider.id,
    id: one.id,
    name: one.name.split(/\s+[|–—-]\s+/)[0],
    gender: one.gender,
    age: one.age,
    ...(manner ? { manner } : {}),
    agreed: false,
  };
};

/** Scenes are spoken in this language and leave what nobody says to be read: that story has no narrator, and is not given one unasked. */
const untold = ({ lines }, language) => {
  const mine = lines.filter((one) => one.language === language);
  const [told, others] = [mine.filter((one) => one.who === NARRATOR), mine.filter((one) => one.who !== NARRATOR && one.now)];
  return !told.some((one) => one.now) && told.some((one) => others.some((other) => other.scene === one.scene));
};
/** A voice for everybody who speaks and has none: a proposal, to be heard and agreed to. Who has one keeps it, whatever service is chosen now. */
export async function propose(at, sound, service) {
  const lacking = sound.people.flatMap((one) =>
    Object.entries(one.voices)
      .filter(([language, voice]) => !voice && !(one.name === NARRATOR && untold(sound, language)))
      .map(([language]) => ({ one, language })),
  );
  if (!lacking.length || !service) return false;
  const voices = await voicesOf(at.root, service);
  if (!voices.length) return false;
  await castOf(at.root, (cast) => {
    for (const { one, language } of lacking) {
      const mine = (cast.voices[language] ??= {});
      if (mine[one.name]) continue;
      const best = ranked(
        voices,
        whoOf(one),
        language,
        Object.values(mine).map((other) => other.id),
      )[0];
      if (best) mine[one.name] = asVoice(service, best, whoOf(one), language);
    }
  });
  return true;
}
/** Another voice for somebody: this one, or the next that fits. */
export async function another(at, sound, name, { id = null, language = sound.own } = {}, service) {
  const one = sound.people.find((other) => other.name === name);
  if (!one || !service) return null;
  const voices = await voicesOf(at.root, service);
  return castOf(at.root, (cast) => {
    const mine = (cast.voices[language] ??= {});
    const had = mine[name];
    const tried = [...new Set([...(had?.tried ?? []), ...(had ? [had.id] : [])])];
    const taken = Object.entries(mine)
      .filter(([other]) => other !== name)
      .map(([, voice]) => voice.id);
    const list = ranked(voices, whoOf(one), language, taken);
    const next = id ? voices.find((voice) => voice.id === id) : list.find((voice) => !tried.includes(voice.id)) ?? list[0];
    if (!next) return null;
    mine[name] = {
      ...asVoice(service, next, whoOf(one), language),
      tried: tried.filter((other) => other !== next.id).slice(-12),
      last: lastVoice(had),
    };
    return mine[name];
  });
}
export const agreeVoices = (at, names = null, language = null) =>
  castOf(at.root, (cast) => {
    for (const mine of language ? [cast.voices[language] ?? {}] : Object.values(cast.voices))
      for (const [name, voice] of Object.entries(mine)) if (!names || names.includes(name)) mine[name] = { ...voice, agreed: true };
  });

// ---------------------------------------------------------------- what there is to be made

/** With the account somebody pays what was said or less, and how long a line becomes is known when it is spoken: with room for a slow one. */
const SLOW = 1.4;
const price = (service, item) =>
  service
    ? costOf(service.price, item.kind, item.seconds * (item.kind === 'tts' && service.price?.currency === CREDITS ? SLOW : 1), item.signs)
    : null;
/** What goes along beside the words: who speaks, and how this line is said. */
export const directed = (voice, how) => (DIRECTS.has(voice?.via) ? [voice.manner, how].filter(Boolean).join(' ') : '');
const spokenItem = (line, voice) => ({
  key: line.out,
  kind: 'tts',
  scene: line.scene,
  out: line.out,
  text: directed(voice, line.how) ? `[${directed(voice, line.how)}] ${line.words}` : line.words,
  words: line.words,
  voice: voice.id,
  via: voice.via,
  lane: whose(voice),
  who: line.who,
  language: line.language,
  seconds: line.seconds,
  signs: line.words.length,
});
const pieceItem = (piece) => ({
  key: piece.out,
  kind: piece.kind,
  scene: piece.scenes[0] ?? '',
  out: piece.out,
  prompt:
    piece.kind === 'music'
      ? `${piece.prompt}\nInstrumental only, no voice and no singing. It lies quietly under people who talk, and is played in a loop.`
      : piece.prompt,
  piece: piece.id,
  sec: piece.seconds,
  seconds: piece.seconds,
});
const once = (list) => [...new Map(list.map((one) => [one.key, one])).values()];
/** What a press of this kind makes of voices, music and sounds. People without a voice are there with a guess of its price, and get theirs when it is pressed. */
/** `agree`: the press itself says that these are the voices, so its price has their lines, too. That of all the rest does for the story's own language: who first speaks after the first scene was heard by nobody, and their lines were left out while the storyboard was called complete. */
export function wantedSounds(sound, what, { keys = [], names = [], scene = '', first, services, agree = false }) {
  if (!sound) return [];
  const voiceOf = (line) => sound.people.find((one) => one.name === line.who)?.voices[line.language];
  const agreed = (line) => voiceOf(line)?.agreed === true;
  const samples = () =>
    sound.people
      .filter((one) => !names.length || names.includes(one.name))
      .flatMap((one) =>
        Object.values(one.samples)
          .filter((line) => !line.file && (!line.out || line.state !== 'made'))
          .map((line) =>
            line.out
              ? spokenItem(line, voiceOf(line))
              : {
                  key: `hear:${line.language}:${one.name}`,
                  kind: 'tts',
                  scene: line.scene,
                  seconds: line.seconds,
                  signs: line.words.length,
                  guess: true,
                },
          ),
      );
  if (what === 'again')
    return once([
      ...sound.lines
        .filter((line) => line.out && keys.includes(line.out))
        .map((line) => ({ ...spokenItem(line, voiceOf(line)), redo: true })),
      ...sound.pieces
        .filter((piece) => keys.includes(piece.out) && services[piece.kind])
        .map((piece) => ({ ...pieceItem(piece), redo: true })),
    ]); // what is there once more, because it is not right
  const speech =
    services.tts === null && !sound.lines.some((line) => voiceOf(line))
      ? []
      : ['looks', 'hear', 'voice'].includes(what)
      ? samples()
      : sound.lines
          .filter(
            (line) =>
              (what === 'old' ? line.state === 'old' && !line.file : line.state === 'missing') &&
              (agree || agreed(line) || (what === 'all' && line.language === sound.own)) &&
              (what !== 'sample' || line.scene === first) &&
              (what !== 'scene' || [scene].flat().includes(line.scene)) &&
              ['sample', 'scene', 'all', 'old'].includes(what),
          )
          .map((line) =>
            voiceOf(line)
              ? spokenItem(line, voiceOf(line))
              : { key: line.out, kind: 'tts', scene: line.scene, seconds: line.seconds, signs: line.words.length, guess: true },
          );
  const pieces = sound.pieces
    .filter(
      (piece) =>
        (what === 'old' ? piece.state === 'old' : piece.state === 'missing') &&
        services[piece.kind] &&
        (what === 'all' ||
          what === 'old' ||
          (what === 'sample' && piece.scenes.includes(first)) ||
          (what === 'scene' && piece.scenes.some((id) => [scene].flat().includes(id)))),
    )
    .map(pieceItem);
  const list = once([...speech, ...pieces]);
  return keys.length ? list.filter((one) => keys.includes(one.key)) : list;
}
/** What it costs, each with its service; `unknown`: whose prices nobody has published, and who is not paid in this `currency`. */
export function sumOf(items, services, currency = null) {
  let sum = 0;
  let known = false;
  const unknown = new Set();
  for (const item of items) {
    const service = item.kind === 'tts' && item.via ? services.of?.[item.lane] ?? services.tts : services[item.kind];
    const one = price(service, item);
    if (one === null || (currency && one > 0 && service.price.currency !== currency)) {
      if (service) unknown.add(service.provider.name);
    } else {
      sum += one;
      known = true;
    }
  }
  return { sum, known, unknown: [...unknown] };
}
/** An order for each. `via`: the voice's own service, which stays that of the person. */
export function ordersFor(items, services, more) {
  return items.flatMap((item) => {
    const service = item.kind === 'tts' ? services.of?.[item.lane] ?? null : services[item.kind];
    if (!service || item.guess) return [];
    const each = price(service, item);
    return [
      {
        ...more(),
        ...item,
        via: service.provider.id,
        model: service.model.id,
        name: service.model.name,
        maker: service.provider.name,
        ...(service.price?.currency ? { currency: service.price.currency } : {}),
        each,
      },
    ];
  });
}
export const soundArgs = (order) =>
  order.kind === 'tts'
    ? { out: order.out, text: order.text, voice: order.voice }
    : { out: order.out, prompt: order.prompt, sec: String(Math.round(order.sec * 10) / 10), fresh: true }; // fresh: OpenFilm keeps a request of its own for these; that none is sent twice is the ledger's here

// ---------------------------------------------------------------- when one is there, or lost

/** Too short or too long for its words, or nothing to hear: said at its line, so that somebody listens. */
const oddOf = (order, facts) => {
  if (facts.silent) return 'silent';
  if (order.kind !== 'tts') return null;
  const said = facts.seconds - facts.head - facts.tail;
  const wanted = speechSeconds(order.words);
  return said < wanted * 0.4 - 0.1 ? 'short' : said > wanted * 2.6 + 1.5 ? 'long' : null;
};
/** Measured and made as loud as it is to be, once, when it comes in. */
export async function takeIn(root, order) {
  const levelled = order.file.replace(/\.\w+$/, '.m4a');
  const had = noted(root)[levelled];
  if (had && there(root, levelled) && (levelled === order.file ? !order.redo : !there(root, order.file)))
    return { file: levelled, heard: { given: { seconds: had.seconds }, ...had }, odd: had.odd ?? null }; // the program ended between this and its note
  const facts = await level(root, order.file, order.kind);
  const { path, ...rest } = facts;
  if (order.kind === 'tts' && rest.given.head > 0.35) await dropTranscripts(root, path).catch(() => {}); // its times are no longer those of the file
  const odd = oddOf(order, rest);
  await note(root, path, {
    kind: order.kind,
    ...rest,
    ...(odd ? { odd } : {}),
    ...(order.kind === 'tts' ? { words: order.words, voice: `${order.via}:${order.voice}` } : {}),
  });
  return { file: path, heard: rest, odd };
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const HISTORY = {
  elevenlabs: async (order, ask) => {
    const since = Math.floor(Date.parse(order.sentAt) / 1000) - 5;
    const words = order.text;
    const { history = [] } = await (
      await ask(
        `/v1/history?${new URLSearchParams({ page_size: '100', voice_id: order.voice, date_after_unix: String(since), source: 'TTS' })}`,
      )
    ).json();
    const mine = history.find((one) => one.text === words && one.voice_id === order.voice && one.date_unix >= since);
    if (!mine) return null;
    return {
      bytes: new Uint8Array(await (await ask(`/v1/history/${encodeURIComponent(mine.history_item_id)}/audio`)).arrayBuffer()),
      type: 'mp3',
    };
  },
};
const ADDRESS = { elevenlabs: ['ELEVENLABS', 'https://api.elevenlabs.io', { 'xi-api-key': '{key}' }] };
export const patience = { ms: 6000, bills: 1, away: 120_000 }; // how long after a lost answer the service's list is asked a second time; how long it is tried when it cannot be reached: what cut the answer off is often still there
/** What became of a voice whose answer was lost: `found` (it is in the project now), `none` (the service has made nothing, so it may be sent again), or null: nobody can tell. */
export async function recall(root, order) {
  const provider = listProviders().find((one) => one.id === order.via);
  if (!provider || order.kind !== 'tts') return null;
  if (provider.ready) return 'none';
  const look = HISTORY[order.via];
  if (!look || !order.sentAt) return null;
  try {
    const [name, base, headers] = ADDRESS[order.via];
    const door = doorFor(provider, providerKey(provider, await providerSettings())?.key ?? '');
    const ask = (path) =>
      call(
        provider.name,
        `${serviceUrl(name, base)}${path}`,
        { headers },
        {
          door,
          signal: AbortSignal.timeout(patience.away + 20_000),
          networkTimeoutMs: 20_000,
          root,
          say() {},
          read: async () => new Uint8Array(),
        },
        { patience: patience.away },
      );
    const long = Date.now() - Date.parse(order.sentAt) > 60_000;
    for (let twice = long ? 1 : 0; twice < 2; twice += 1) {
      if (!long) await sleep(patience.ms * (twice ? 1 : 0.4));
      const found = await look(order, ask);
      if (found) {
        const file = `assets/audio/vo/${order.out}.${found.type}`;
        await mkdir(dirname(join(root, file)), { recursive: true });
        await writeFile(join(root, file), found.bytes);
        return 'found';
      }
    }
    return 'none';
  } catch (error) {
    console.error(`asked ${order.via} for a lost voice: ${error.message}`);
    return null;
  }
}

/** What OpenRouter has billed for one of its answers, by the number that came with it (openrouter.ai/docs, `GET /api/v1/generation`); null: it does not say, or says 0. It costs nothing to ask. */
export async function billOf(root, order) {
  const provider = listProviders().find((one) => one.id === order.via);
  if (order.via !== 'openrouter' || !order.generation || !provider) return null;
  const door = doorFor(provider, providerKey(provider, await providerSettings())?.key ?? '');
  try {
    const { data } = await (
      await call(
        provider.name,
        `${serviceUrl('OPENROUTER', 'https://openrouter.ai')}/api/v1/generation?id=${encodeURIComponent(order.generation)}`,
        { headers: { authorization: 'Bearer {key}' } },
        { door, signal: AbortSignal.timeout(20_000), root, say() {}, read: async () => new Uint8Array() },
      )
    ).json();
    return data?.total_cost > 0 ? Number(data.total_cost) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- how it stands, for the page

/**
 * People who are heard in the same scene and sound alike: by how high they speak, over every line there is in the voice they have now (also one
 * that was only tried), never in one they had before; else the very same voice. One line says little: a question is higher than an answer. So as
 * long as one of them has fewer than three, they have to be nearly the same.
 */
function twins(sound, facts) {
  const high = {};
  const lines = {};
  const heard = Object.values(facts).filter((one) => one.kind === 'tts' && one.pitch);
  for (const one of sound.people) {
    const voice = one.voices[sound.own];
    const own = voice
      ? heard
          .filter((fact) => fact.voice === `${voice.via}:${voice.id}`)
          .map((fact) => fact.pitch)
          .sort((a, b) => a - b)
      : [];
    high[one.name] = own.length ? own[own.length >> 1] : null;
    lines[one.name] = own.length;
  }
  const found = {};
  const scenes = new Map();
  for (const line of sound.lines)
    if (line.language === sound.own) scenes.set(line.scene, (scenes.get(line.scene) ?? new Set()).add(line.who));
  for (const together of scenes.values())
    for (const a of together)
      for (const b of together)
        if (a !== b && !found[a]) {
          const [x, y] = [a, b].map((name) => sound.people.find((one) => one.name === name).voices[sound.own]);
          if (!x || !y) continue;
          const same = x.via === y.via && x.id === y.id;
          const near = high[a] && high[b] && Math.abs(12 * Math.log2(high[a] / high[b])) < (Math.min(lines[a], lines[b]) < 3 ? 0.6 : 1.5);
          if (same || near) found[a] = { name: b, same };
        }
  return { found, high };
}
/** Voices, lines and pieces as the page shows them. `last`: the last order for a key; `said`: why one was not made. */
export function soundState(at, sound, { last, said, coming = new Set(), lang = 'en' }) {
  const facts = noted(at.root);
  const { found, high } = twins(sound, facts);
  const stateOf = (key) => {
    const order = key ? last(key) : null;
    return {
      making: Boolean(order && (order.asking || ['agreed', 'sent'].includes(order.state))),
      drawing: order?.state === 'sent' || Boolean(order?.asking),
      ...(said(order) ?? {}),
    };
  };
  const speakers = sound.people.map((one) => ({
    name: one.name,
    kind: one.kind,
    lines: one.lines,
    silent: sound.lines.filter((line) => line.who === one.name && line.state === 'missing').length,
    wants: one.voice,
    twin: found[one.name] ?? null,
    pitch: high[one.name] ?? null,
    voices: Object.entries(one.voices).map(([language, voice]) => {
      const line = one.samples[language];
      const file = line.file ?? (line.state === 'made' || !voice ? line.now : null);
      const state = stateOf(line.out);
      return {
        language,
        id: voice?.id ?? null,
        via: voice?.via ?? null,
        name: voice?.name ?? '',
        gender: voice?.gender ?? '',
        age: voice?.age ?? '',
        agreed: voice?.agreed === true,
        path: file,
        words: line.words,
        scene: line.scene,
        line: line.line,
        state: state.making ? 'making' : file ? 'made' : state.said ? 'failed' : 'empty',
        said: file ? '' : state.said ?? '',
        paid: Boolean(state.paid),
      };
    }),
  }));
  const lines = sound.lines.flatMap((line) => {
    const state = stateOf(line.out);
    const odd = facts[line.now]?.odd ?? null;
    if (line.state === 'made' && !odd) return [];
    return [
      {
        key: line.out ?? '',
        scene: line.scene,
        line: line.line,
        language: line.language,
        whole: line.whole,
        who: line.who,
        state: state.drawing
          ? 'making'
          : state.making
          ? 'waiting'
          : line.state === 'made'
          ? 'odd'
          : state.said && line.state === 'missing'
          ? 'failed'
          : line.state,
        odd,
        said: state.said ?? (odd === 'other' ? facts[line.now].heard : ''),
        paid: Boolean(state.paid),
      },
    ];
  });
  const pieces = sound.pieces.map((piece) => {
    const state = stateOf(piece.out);
    const order = last(piece.out);
    return {
      key: piece.out,
      kind: piece.kind,
      id: piece.id,
      name: piece.name || piece.id,
      prompt: piece.prompt,
      scenes: piece.scenes,
      path: piece.now,
      state: state.making
        ? 'making'
        : coming.has(piece.out)
        ? 'looking'
        : piece.now
        ? piece.state === 'old'
          ? 'old'
          : 'made'
        : state.said
        ? 'failed'
        : 'missing',
      /* from the free library: which of how many, and whose */ ...(piece.pick
        ? { at: piece.pick.at, offered: piece.pick.list.length }
        : {}),
      ...(piece.chosen
        ? { from: { name: piece.chosen.name[lang] ?? piece.chosen.name.en, by: piece.chosen.by, license: piece.chosen.license } }
        : {}),
      seconds: facts[piece.now]?.seconds ?? null,
      silent: facts[piece.now]?.odd === 'silent',
      said: piece.now ? '' : state.said ?? '',
      paid: Boolean(state.paid),
      brought: Boolean(piece.now && !order && !/\/(music|sfx|bed)-/.test(piece.now)),
    };
  });
  return { speakers, lines, pieces, wrong: sound.plan.wrong.length > 0, planned: sound.there };
}
/** Lines whose voice says other words (listen.mjs), by the name of their sound. */
export const misreadLines = (at, sound) => {
  const facts = noted(at.root);
  return sound.lines.filter((line) => line.out && facts[line.now]?.odd === 'other').map((line) => line.out);
};
export const heardAll = (sound) =>
  sound.people.length > 0 && sound.people.every((one) => Object.values(one.voices).every((voice) => voice?.agreed));
export const there = (root, path) => existsSync(join(root, path));
