/**
 * Voices and music through OpenRouter. OpenFilm's own OpenRouter service makes pictures and video only, so a person with that one key had a
 * silent story; with this the same key speaks and plays, too, for a price that is published. It is added to their service while the Studio
 * runs (heard.mjs), no line of theirs is changed. The calls are the old Studio's, which has made 130 sounds with them
 * (integrations/pominis_services.py): speech comes as raw PCM, how a line is said goes along as an instruction and is never read aloud; music
 * is a chat answer that is sound. Sound effects out of words and speech written down, each word with its time, as OpenFilm's own service has them.
 */
import {
  billedBy,
  call,
  clamp,
  landing,
  modelOf,
  needed,
  number,
  round,
  serviceUrl,
  speechUpload,
  text,
  wav,
  wavSeconds,
  wordSeparator,
} from '../../packages/openfilm/studio/server/providers/service.mjs';
import { ELEVEN, GEMINI, VOICES, speaks } from './gemini-voices.mjs';

export { ELEVEN, GEMINI, VOICES, speaks };
const NAME = 'OpenRouter';
export const SOUND_MODELS = {
  tts: [
    { id: 'elevenlabs/eleven-v4', name: 'ElevenLabs v4' }, // the first is the one that speaks where nobody chooses, as in OpenFilm (its ElevenLabs plugin)
    { id: 'google/gemini-3.8-flash-tts', name: 'Gemini 3.8 Flash TTS' },
    { id: 'google/gemini-3.8-flash-lite-tts', name: 'Gemini 3.8 Flash-Lite TTS' },
  ],
  music: [
    { id: 'google/lyria-4', name: 'Lyria 4' },
    { id: 'google/lyria-3-pro-preview', name: 'Lyria 3 Pro' },
    { id: 'google/lyria-3-clip-preview', name: 'Lyria 3 Clip' },
  ],
  sfx: [{ id: 'bytedance-seed/seed-audio-1-5', name: 'Seed Audio 1.5' }],
  asr: [{ id: 'elevenlabs/scribe-v3', name: 'ElevenLabs Scribe v3' }],
};
const ask = (path, body, ctx) =>
  call(
    NAME,
    `${serviceUrl('OPENROUTER', 'https://openrouter.ai')}${path}`,
    { method: 'POST', headers: { authorization: 'Bearer {key}', 'content-type': 'application/json' }, body: JSON.stringify(body) },
    ctx,
  );
/** "[quietly] Come in." → how it is said, and the words. */
export const direction = (said) => {
  const found = /^\s*\[([^\][\n]{1,500})\]\s*(?=\S)/.exec(said);
  return found ? { how: found[1].trim(), words: said.slice(found[0].length).trim() } : { how: '', words: said.trim() };
};
const kindOf = (bytes) => {
  const head = Buffer.from(bytes.subarray(0, 4)).toString('latin1');
  return head === 'RIFF'
    ? 'wav'
    : head === 'OggS'
    ? 'ogg'
    : head === 'fLaC'
    ? 'flac'
    : head.startsWith('ID3') || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
    ? 'mp3'
    : null;
};

const named = (res) => {
  const id = res.headers.get('x-generation-id');
  return id && /^[\w-]{4,120}$/.test(id) ? { generation: id } : {};
};
/** The model that was asked for, the first of its kind if none was. One we do not have is refused: another in its place would be billed, and nobody asked for it. */
function chosen(verb, ctx) {
  if (ctx.model && !(SOUND_MODELS[verb] ?? []).some(({ id }) => id === ctx.model))
    throw Object.assign(new Error(`${NAME} has no model ${ctx.model} here. Nothing was sent, nothing is billed.`), { code: 'no-model' });
  return modelOf(SOUND_MODELS, verb, ctx);
}
async function speech(args, ctx) {
  const voice = needed(args, 'voice');
  const model = chosen('tts', ctx);
  if (!Object.hasOwn(VOICES, voice) || !speaks(model, voice))
    throw Object.assign(new Error(`${NAME} has no voice ${voice}. It has: ${voicesFor(model).join(', ')}. Nothing was sent.`), {
      rejected: true,
    });
  const { how, words } = direction(needed(args, 'text'));
  const tagged = Object.hasOwn(ELEVEN, voice); // how a line is said stands before it in brackets there, and beside it with the others
  const path = landing('audio/vo', args.out, 'wav');
  const res = await ask(
    '/api/v1/audio/speech',
    {
      model,
      input: tagged && how ? `[${how}] ${words}` : words,
      voice,
      ...(how && !tagged ? { instructions: how } : {}),
      response_format: 'pcm',
    },
    ctx,
  );
  const raw = new Uint8Array(await res.arrayBuffer());
  if (raw.length < 2000) throw new Error(`${NAME} answered without sound.`);
  const bytes = kindOf(raw) === 'wav' ? raw : wav(raw, Number(/rate=(\d{4,6})/.exec(res.headers.get('content-type') ?? '')?.[1]) || 24000);
  const dur = wavSeconds(bytes);
  return {
    files: [{ path, bytes }],
    index: [
      {
        src: path,
        kind: 'audio',
        ...(dur === null ? {} : { dur }),
        text: words,
        voice,
        from: { mode: 'synth', text: words, voice, provider: 'openrouter', model },
      },
    ],
    receipt: { provider: 'openrouter', model, src: path, dur, voice, ...named(res) },
    cost: billedBy(NAME),
  }; // the answer is only sound: what it cost is asked by its number (sound.mjs `billOf`)
}
async function music(args, ctx) {
  const prompt = needed(args, 'prompt');
  const sec = number(args.sec);
  const model = chosen('music', ctx);
  const res = await ask(
    '/api/v1/chat/completions',
    {
      model,
      messages: [{ role: 'user', content: `${prompt}${sec === null ? '' : `\nAbout ${Math.round(sec)} seconds long.`}` }],
      modalities: ['text', 'audio'],
      stream: true,
      usage: { include: true },
    },
    ctx,
  );
  const pieces = [];
  let usd = null;
  let refused = '';
  for (const line of (await res.text()).split('\n')) {
    if (!line.startsWith('data:') || line.slice(5).trim() === '[DONE]') continue;
    let value;
    try {
      value = JSON.parse(line.slice(5));
    } catch {
      continue;
    }
    if (value.usage?.cost > 0) usd = value.usage.cost;
    /* it says 0 for music that its list has a price for: that is no price */ if (value.error)
      refused = String(value.error.message ?? value.error);
    for (const choice of value.choices ?? []) {
      const data = (choice.delta ?? choice.message)?.audio?.data;
      if (data) pieces.push(Buffer.from(data, 'base64'));
    }
  }
  const raw = new Uint8Array(Buffer.concat(pieces));
  if (raw.length < 2000) throw new Error(refused ? `${NAME}: ${refused.slice(0, 200)}` : `${NAME} answered without sound.`);
  const type = kindOf(raw);
  const path = landing('audio/music', args.out, type ?? 'wav');
  const bytes = type ? raw : wav(raw, 24000);
  return {
    files: [{ path, bytes }],
    index: [{ src: path, kind: 'audio', from: { mode: 'generate', prompt, provider: 'openrouter', model } }],
    receipt: { provider: 'openrouter', model, src: path, ...(usd === null ? named(res) : { usd }) },
    cost: billedBy(NAME),
  };
}

/** No longer than it was asked for: the silence before it goes first, then what comes too late, and there it fades out. */
function fitted(raw, rate, channels, sec) {
  const all = new Int16Array(raw.buffer, raw.byteOffset, raw.length >> 1);
  const long = Math.floor(all.length / channels);
  const most = Math.round(sec * rate);
  if (long <= most) return new Uint8Array(raw.buffer, raw.byteOffset, long * channels * 2);
  const begins = Math.floor(all.findIndex((one) => Math.abs(one) > 160) / channels);
  const from = clamp(begins - Math.round(rate / 50), 0, long - most);
  const cut = all.slice(from * channels, (from + most) * channels);
  const fade = Math.round(Math.min(most, rate / 20)) * channels;
  for (let n = 0; n < fade; n += 1) cut[cut.length - 1 - n] *= Math.floor(n / channels) / (fade / channels);
  return new Uint8Array(cut.buffer);
}
/** OpenFilm's `wav` is of one channel; the head of one of two says so. */
function wavOf(pcm, rate, channels) {
  const bytes = wav(pcm, rate);
  const head = new DataView(bytes.buffer, bytes.byteOffset);
  head.setUint16(22, channels, true);
  head.setUint32(28, rate * channels * 2, true);
  head.setUint16(32, channels * 2, true);
  return bytes;
}
/**
 * A sound out of words. Seed Audio takes all it is told from its prompt, its length, too (docs.byteplus.com/docs/en/modelark/seed-audio-1-5), and bills
 * each second it makes, up to six minutes: `made`, where that was more than was asked for.
 */
async function effect(args, ctx) {
  const prompt = needed(args, 'prompt');
  const sec = clamp(number(args.sec) ?? 5, 0.5, 30);
  const model = chosen('sfx', ctx);
  const path = landing('audio/sfx', args.out, 'wav');
  const res = await ask(
    '/api/v1/audio/speech',
    {
      model,
      input: `Sound effect: ${prompt}\nTotal duration: ${sec} seconds. Only this sound: nobody reads these words aloud, and no music is added to it.`,
      response_format: 'pcm',
    },
    ctx,
  );
  const raw = new Uint8Array(await res.arrayBuffer());
  if (raw.length < 2000) throw new Error(`${NAME} answered without sound.`);
  const says = res.headers.get('content-type') ?? ''; // audio/pcm;rate=24000;channels=2
  const rate = Number(/rate=(\d{4,6})/.exec(says)?.[1]) || 24000;
  const channels = Number(/channels=([12])/.exec(says)?.[1]) || 1;
  const bytes = wavOf(fitted(raw, rate, channels, sec), rate, channels);
  const [made, dur] = [round(raw.length / 2 / channels / rate), wavSeconds(bytes)];
  return {
    files: [{ path, bytes }],
    index: [{ src: path, kind: 'audio', dur, from: { mode: 'generate', prompt, sec, provider: 'openrouter', model } }],
    receipt: { provider: 'openrouter', model, src: path, dur, ...(made > dur ? { made } : {}), ...named(res) },
    cost: billedBy(NAME),
  };
}

const KBPS = [
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
];
/** The frames of an MP3: where each begins, where the last one ends, how long one is; null: it is none. */
function framesOf(bytes) {
  const tag = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  let end = tag ? 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]) : 0;
  const starts = [];
  let rate = 0;
  let samples = 0;
  for (;;) {
    const [sync, kind, how] = bytes.subarray(end, end + 3);
    const version = (kind >> 3) & 3; // 3: MPEG 1, 2: MPEG 2, 0: MPEG 2.5
    const kbps = KBPS[version === 3 ? 1 : 0][how >> 4];
    const hertz = [44100, 48000, 32000][(how >> 2) & 3] / { 3: 1, 2: 2, 0: 4 }[version];
    if (sync !== 0xff || (kind & 0xe6) !== 0xe2 || !kbps || !hertz || (rate && hertz !== rate)) break;
    rate = hertz;
    samples = version === 3 ? 1152 : 576;
    const size = Math.floor((samples * kbps * 125) / rate) + ((how >> 1) & 1);
    if (end + size > bytes.length) break;
    starts.push(end);
    end += size;
  }
  return starts.length > 1 ? { starts, end, rate, each: samples / rate } : null;
}
/** How long an MP3 is, in seconds; null: it is none. */
export const heardSeconds = (bytes) => {
  const frames = framesOf(bytes);
  return frames && round(frames.starts.length * frames.each);
};

/** A maker has sixty seconds for its answer, and what is long is to be parted (openrouter.ai/docs/guides/overview/multimodal/stt); Scribe writes down an hour in about fifty. */
const PIECE = 20 * 60;
const SHARED = 10; // so many seconds of its neighbour each piece has, to be joined in a pause between two words
/** A second in which nothing is said, in the MP3 OpenFilm makes of speech: Scribe drops the last words of a recording that ends right after them (plugins/elevenlabs, `withSilence`). */
const SILENCE = new Uint8Array(28 * 144).map((_, n) => [0xff, 0xf3, 0x48, 0xc0][n % 144] ?? 0);
const ended = (bytes, { starts, rate }) =>
  rate === 16000 && bytes[starts[0] + 3] >> 6 === 3 ? new Uint8Array(Buffer.concat([bytes, SILENCE])) : bytes;
/** What is sent, piece by piece, `from` so many seconds on. Of an MP3 only what was counted, whatever else lies in the file. */
function piecesOf(bytes) {
  const frames = framesOf(bytes);
  if (!frames) return [{ bytes, from: 0 }];
  const { starts, end, rate, each } = frames;
  const count = Math.ceil((starts.length * each) / PIECE);
  if (count === 1) return [{ bytes: ended(bytes.subarray(0, end), frames), from: 0 }];
  /* the first frame may only say how long all of it is, and that its coder came late by so much: without it a piece begins so much later than it says */
  const says = /Info|Xing/.test(Buffer.from(bytes.subarray(starts[0], starts[0] + 48)).toString('latin1')) ? 1 : 0;
  const late = says * (1105 / rate);
  const per = (starts.length - says) / count;
  const more = Math.round(SHARED / each);
  return Array.from({ length: count }, (_, n) => {
    const [seam, next] = [Math.round(per * n), Math.round(per * (n + 1))];
    const first = Math.max(0, seam - more);
    const piece = bytes.subarray(starts[first + says], starts[next + more + says] ?? end);
    return { bytes: ended(piece, { starts: [0], rate }), from: first * each - late, seam: seam * each - late };
  });
}
/** Two pieces as one: parted in the longest pause between two words near the seam, so that no word is there twice or not at all. */
function joined(one, two) {
  let at = two.seam;
  let longest = -1;
  one.words.slice(1).forEach(({ start }, n) => {
    const { end } = one.words[n];
    const middle = (start + end) / 2;
    if (Math.abs(middle - two.seam) > SHARED / 2 || start - end <= longest) return;
    longest = start - end;
    at = middle;
  });
  const before = one.words.filter(({ start, end }) => (start + end) / 2 < at);
  const after = two.words.filter(({ start, end }) => (start + end) / 2 >= at);
  const [left, right] = [
    one.text.slice(0, placeOf(one, before.length)).trim(),
    (two.words.length ? two.text.slice(placeOf(two, two.words.length - after.length)) : two.text).trim(),
  ];
  return { ...one, text: `${left}${wordSeparator(left, right)}${right}`, words: [...before, ...after] };
}
/** Where a word of a text begins in it. */
function placeOf({ text: said, words }, number) {
  if (number >= words.length) return said.length;
  let at = 0;
  for (const { token } of words.slice(0, number)) at = Math.max(at, said.indexOf(token, at) + token.length);
  return Math.max(at, said.indexOf(words[number].token, at));
}
async function hear({ bytes, from, seam }, format, model, ctx) {
  const answer = await ask(
    '/api/v1/audio/transcriptions',
    {
      model,
      input_audio: { data: Buffer.from(bytes).toString('base64'), format },
      temperature: 0,
      response_format: 'verbose_json',
      timestamp_granularities: ['word'],
      ...(model.startsWith('elevenlabs/') ? { provider: { options: { elevenlabs: { tag_audio_events: false } } } } : {}),
    },
    ctx,
  );
  const said = await answer.json();
  if (typeof said?.text !== 'string') throw new Error(`${NAME} answered without words.`);
  const later = (seconds) => round(Math.max(0, seconds + from));
  return {
    seam,
    text: said.text.trim(),
    words: (Array.isArray(said.words) ? said.words : [])
      .filter((one) => one?.type !== 'audio_event' && text(one?.word) && Number.isFinite(one.start))
      .map((one) => ({ token: text(one.word), start: later(one.start), end: later(Math.max(one.start, number(one.end) ?? 0)) })),
    language: text(said.language),
    seconds: number(said.duration) ?? number(said.usage?.seconds),
    usd: number(said.usage?.cost),
  };
}
/** What is said in a recording, and when each word is. */
async function speechIn(args, ctx) {
  const src = needed(args, 'src');
  const model = chosen('asr', ctx);
  const { blob, name } = await speechUpload(src, ctx);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const format = name.split('.').pop();
  const parts = await Promise.all(piecesOf(bytes).map((piece) => hear(piece, format === 'mp4' ? 'm4a' : format, model, ctx)));
  const { text: said, words, language, seconds } = parts.reduce(joined);
  const dur = heardSeconds(bytes) ?? seconds;
  const usd = parts.every((one) => one.usd > 0) ? parts.reduce((sum, one) => sum + one.usd, 0) : null;
  return {
    files: [],
    index: [{ src, ...(dur === null ? {} : { dur }), text: said, words, transcribed: true }],
    receipt: {
      provider: 'openrouter',
      model,
      src,
      ...(dur === null ? {} : { dur }),
      text: said,
      words: words.length,
      ...(language ? { language } : {}),
      ...(usd === null ? {} : { usd }),
    },
    cost: billedBy(NAME),
  };
}
const voicesFor = (model) => Object.keys(VOICES).filter((voice) => speaks(model, voice));
function voices(args, ctx) {
  const wish = text(args.gender).toLowerCase().slice(0, 1);
  const words = text(args.prompt).toLowerCase();
  const limit = Math.min(30, Math.max(1, Math.round(number(args.limit) ?? 5)));
  const model = chosen('tts', ctx);
  const list = Object.entries(VOICES)
    .filter(([name, one]) => speaks(model, name) && (!wish || one.gender === wish))
    .sort((a, b) => Number(words.includes(b[1].word)) - Number(words.includes(a[1].word)));
  return {
    files: [],
    index: [],
    receipt: {
      provider: 'openrouter',
      voices: list
        .slice(0, limit)
        .map(([name, one]) => ({ voiceId: name, name, language: null, gender: one.gender, description: one.word })),
    },
  };
}
const RUNS = { voice: voices, tts: speech, sfx: effect, music, asr: speechIn };

const added = new WeakSet();
/** Gives OpenFilm's OpenRouter service what it lacks; one that has it itself some day is left as it is. */
export function withSound(provider) {
  if (provider.id !== 'openrouter' || added.has(provider)) return;
  added.add(provider);
  const verbs = Object.keys(RUNS).filter((verb) => !provider.verbs.includes(verb));
  if (!verbs.length) return;
  provider.verbs = [...provider.verbs, ...verbs];
  provider.models = { ...provider.models, ...Object.fromEntries(Object.entries(SOUND_MODELS).filter(([verb]) => verbs.includes(verb))) };
  provider.speechFormat ??= 'mp3'; // what is to be heard comes small, and its length can be read in it
  const { run } = provider;
  provider.run = function withSounds(verb, args, ctx) {
    return verbs.includes(verb) ? RUNS[verb](args, ctx) : run.call(this, verb, args, ctx);
  };
}
