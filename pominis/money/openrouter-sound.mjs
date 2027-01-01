/**
 * Voices and music through OpenRouter. OpenFilm's own OpenRouter service makes pictures and video only, so a person with that one key had a
 * silent story; with this the same key speaks and plays, too, for a price that is published. It is added to their service while the Studio
 * runs (heard.mjs), no line of theirs is changed. The calls are the old Studio's, which has made 130 sounds with them
 * (integrations/pominis_services.py): speech comes as raw PCM, how a line is said goes along as an instruction and is never read aloud; music
 * is a chat answer that is sound.
 */
import {
  billedBy,
  call,
  landing,
  modelOf,
  needed,
  number,
  round,
  serviceUrl,
  text,
  wav,
  wavSeconds,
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
const RUNS = { voice: voices, tts: speech, music };

const added = new WeakSet();
/** Gives OpenFilm's OpenRouter service what it lacks; one that has it itself some day is left as it is. */
export function withSound(provider) {
  if (provider.id !== 'openrouter' || added.has(provider)) return;
  added.add(provider);
  const verbs = Object.keys(RUNS).filter((verb) => !provider.verbs.includes(verb));
  if (!verbs.length) return;
  provider.verbs = [...provider.verbs, ...verbs];
  provider.models = { ...provider.models, ...Object.fromEntries(Object.entries(SOUND_MODELS).filter(([verb]) => verbs.includes(verb))) };
  const { run } = provider;
  provider.run = function withSounds(verb, args, ctx) {
    return verbs.includes(verb) ? RUNS[verb](args, ctx) : run.call(this, verb, args, ctx);
  };
}
