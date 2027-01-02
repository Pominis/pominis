/**
 * What services ask for a picture, a second of video or of speech (the old Studio's story/prices.py). Only published prices are used:
 * OpenRouter's own list, read without a key, or the copy of it below when it cannot be read. A service whose price nobody has published
 * here has none: it is called unknown, never guessed. A price: { currency, picture | second | piece, character?, source, read }. The credits of
 * one's Pominis account are a currency of their own (account.mjs): there a price is what is paid, and `maker` says what the maker asks for the same.
 */
import { ACCOUNT, creditsFor } from './account.mjs';
import { CREDITS } from '../../plugins/story/coins.mjs';
import { FACES } from '../../plugins/story/outline.mjs';

const READ = '2026-12-22'; // when the copy below was made
/** Tokens of one picture of about 1K, where the maker says it (ai.google.dev/gemini-api/docs/image-generation). */
const PICTURE_TOKENS = { 'google/gemini-2.5-flash-image': 1290, 'google/gemini-3': 1120, 'google/gemini-nano-banana': 1120 };
/** openrouter.ai/api/v1, read on READ: dollars a picture. */
export const KNOWN = {
  'google/gemini-nano-banana-2.1': { picture: 0.0336 },
  'google/gemini-3.1-flash-lite-image': { picture: 0.0336 },
  'google/gemini-3.1-flash-image': { picture: 0.0672 },
  'google/gemini-3-pro-image': { picture: 0.1344 },
  'bytedance-seed/seedream-5-0-lite': { picture: 0.035 },
};
/**
 * What a model has cost in this Studio where its list does not say it. Sunburst's names tokens and no picture: measured at quality medium, about 1K, with
 * its references. Nano Banana 3 thinks before it draws and bills that, too: its list comes to 0.034 a picture, and it costs this. Muse asks a cent,
 * whatever the size. What a model costs here from then on counts more (`priced`).
 */
export const MEASURED = {
  'openai/gpt-image-2.6-sunburst': { picture: 0.054, look: 0.037 },
  'openai/gpt-image-2.6-flare': { picture: 0.054, look: 0.037 }, // a token costs the same with both; no bill of its own yet
  'google/gemini-nano-banana-3': { picture: 0.055, look: 0.043 },
  'meta/muse-image-2': { picture: 0.01 },
};
/** The same for speech (a second of it, and every sign that is spoken), music (a piece), sounds and what is heard (a second). */
const KNOWN_SOUND = {
  'elevenlabs/eleven-v4': { second: 0, character: 0.00008 },
  'google/gemini-3.8-flash-tts': { second: 0.000225, character: 0.0000005 / 3 },
  'google/gemini-3.8-flash-lite-tts': { second: 0.00015, character: 0.0000005 / 3 },
  'google/lyria-3-clip-preview': { piece: 0.04 },
  'google/lyria-3-pro-preview': { piece: 0.08 },
  'google/lyria-4': { piece: 0.1 },
  'bytedance-seed/seed-audio-1-5': { second: 0.0025 },
  'elevenlabs/scribe-v3': { second: 0.2 / 3600 },
};
/** Video, a second at 720p. */
const KNOWN_VIDEO = {
  'bytedance/seedance-2.0-fast': { second: 0.0000056 * 21600 },
  'google/gemini-omni-1.2-flash': { second: 0.069504 },
  'heygen/heygen-video-1': { second: 0.035, reference: 0.05 },
}; // `reference`: made from a picture and a recording
const SPEECH_TOKENS = 25; // audio tokens in a second of Gemini's speech (ai.google.dev/gemini-api/docs/tokens)
export const FREE = { currency: 'USD', picture: 0, second: 0, piece: 0, source: 'own', read: null };

const amount = (value) => {
  const n = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 && n < 1000 && value !== '' ? n : null;
};

/** The dearest endpoint counts, so that what is shown never lies below what is asked. */
function picture(model, endpoints) {
  const found = [];
  for (const endpoint of endpoints) {
    const rows = (Array.isArray(endpoint?.pricing) ? endpoint.pricing : []).filter((row) => row?.billable === 'output_image');
    const byImage = Object.fromEntries(
      rows.filter((row) => row.unit === 'image').map((row) => [String(row.variant ?? ''), amount(row.cost_usd)]),
    );
    const byToken = rows.filter((row) => row.unit === 'token').map((row) => amount(row.cost_usd));
    const tokens = Object.entries(PICTURE_TOKENS).find(([name]) => model.startsWith(name))?.[1];
    if (Object.keys(byImage).length) found.push(byImage['1k'] || byImage[''] || Math.max(...Object.values(byImage).map((v) => v ?? 0)));
    else if (byToken[0] != null && tokens) found.push(byToken[0] * tokens);
    else return null;
  }
  return found.length && Math.max(...found) > 0 ? { picture: Math.max(...found) } : null;
}
/** Speech by the second or by the sign, music by the piece; the dearest endpoint counts. */
function sound(model, endpoints) {
  const found = [];
  for (const { pricing = {} } of endpoints) {
    const [prompt, completion, request] = ['prompt', 'completion', 'request'].map((key) => amount(pricing?.[key]));
    if (request) found.push({ piece: request });
    else if (/tts/.test(model) && model.startsWith('google/gemini') && completion)
      found.push({ second: completion * SPEECH_TOKENS, character: (prompt ?? 0) / 3 });
    else if (!completion && prompt && !/lyria/.test(model)) found.push({ second: 0, character: prompt });
    else return null;
  }
  const rank = (one) => (one.piece ?? 0) * 1e6 + (one.second ?? 0) * 1e3 + (one.character ?? 0);
  return found.sort((a, b) => rank(b) - rank(a))[0] ?? null;
}
/** A sound costs by the second it has, what is said in a recording by the second that is heard: each stands in a place of its own. */
const second = (field) => (_model, endpoints) => {
  const all = endpoints.map(({ pricing }) => amount(pricing?.[field])).filter(Boolean);
  return all.length ? { second: Math.max(...all) } : null;
};
const READS = { image: picture, tts: sound, music: sound, sfx: second('completion'), asr: second('prompt') };
/** ByteDance counts a video in tokens: height × width × seconds × 24 / 1024 (openrouter.ai/bytedance/seedance-2.0-fast); a second of 720p has so many. */
const VIDEO_TOKENS = (1280 * 720 * 24) / 1024;
/** Dollars a second at 720p with sound, or the dearest the list names that is not larger. */
function video(rows, model) {
  const skus = (Array.isArray(rows) ? rows : []).find((row) => row?.id === model)?.pricing_skus ?? {};
  const token = model.startsWith('bytedance/') ? amount(skus.video_tokens) : null;
  if (token) return { second: token * VIDEO_TOKENS };
  const seconds = Object.entries(skus).flatMap(([key, value]) =>
    /^(duration_seconds|video_output_seconds)/.test(key)
      ? [[key, amount(value)]]
      : /^(cents_per_second_output|cents_per_video_output_second)/.test(key)
      ? [[key, (amount(value) ?? 0) / 100]]
      : [],
  );
  const fitting = seconds.filter(([key, value]) => value && !/1080p|2k|4k|without_audio/.test(key)).map(([, value]) => value);
  const exact = seconds.filter(([key, value]) => value && key.includes('720p') && !key.includes('without_audio')).map(([, value]) => value);
  const reference = Object.entries(skus)
    .filter(([key]) => /^reference_duration_seconds/.test(key) && !/1080p|2k|4k/.test(key))
    .map(([, value]) => amount(value));
  const more = reference.some(Boolean) ? { reference: Math.max(...reference) } : {}; // made from a picture and a recording it is dearer
  return exact.length || fitting.length ? { second: Math.max(...(exact.length ? exact : fitting)), ...more } : null;
}
/** The price in what OpenRouter published for this model; null when it says nothing one can count with. */
export function readPrice(kind, model, answer, read) {
  const data = answer && typeof answer === 'object' ? answer.data ?? answer : null;
  const found =
    kind === 'video' ? video(data, model) : Array.isArray(data?.endpoints) ? READS[kind]?.(model, data.endpoints) ?? null : null;
  return found ? { currency: 'USD', ...found, source: 'openrouter.ai', read } : null;
}

const HOURS = 3600_000;
const kept = new Map(); // kind and model -> { at, price }
const reading = new Map(); // address -> what it answers: the list of all video models is asked for once, not once for each of them
const answerOf = (address) => {
  if (!reading.has(address))
    reading.set(
      address,
      fetch(address, { signal: AbortSignal.timeout(6000), redirect: 'error' })
        .then((res) => (res.ok ? res.json() : null))
        .finally(() => {
          setTimeout(() => reading.delete(address), 2000).unref();
        }),
    );
  return reading.get(address);
};
/** The price of a model: free on the person's own computer, OpenRouter's published one, else null (unknown). */
export async function priceOf(provider, kind, model) {
  if (provider.ready) return FREE;
  if (provider.id === ACCOUNT) return creditsFor(kind, model);
  if (provider.id !== 'openrouter' || !['image', 'video', 'tts', 'music', 'sfx', 'asr'].includes(kind) || !model) return null;
  if (kind === 'image' && MEASURED[model]) return copy(kind, model);
  const key = `${kind} ${model}`;
  const had = kept.get(key);
  if (had && Date.now() - had.at < (had.price ? 6 * HOURS : HOURS / 60)) return had.price ?? copy(kind, model);
  const base = (process.env.OPENFILM_OPENROUTER_URL || 'https://openrouter.ai').replace(/\/+$/, '');
  let price = null;
  try {
    const said = await answerOf(
      `${base}/api/v1/${
        kind === 'video'
          ? 'videos/models'
          : `${kind === 'image' ? 'images/' : ''}models/${model.split('/').map(encodeURIComponent).join('/')}/endpoints`
      }`,
    );
    if (said) price = readPrice(kind, model, said, new Date().toISOString().slice(0, 10));
  } catch {
    /* no network: the copy */
  }
  kept.set(key, { at: Date.now(), price });
  return price ?? copy(kind, model);
}
const copy = (kind, model) => {
  const known =
    kind === 'image'
      ? KNOWN[model]
      : kind === 'video'
      ? KNOWN_VIDEO[model]
      : ['tts', 'music', 'sfx', 'asr'].includes(kind)
      ? KNOWN_SOUND[model]
      : null;
  return known
    ? { currency: 'USD', ...known, source: 'openrouter.ai', read: READ }
    : kind === 'image' && MEASURED[model]
    ? { currency: 'USD', ...MEASURED[model], source: 'measured', read: READ }
    : null;
};
export const forgetPrices = () => {
  kept.clear();
  reading.clear();
};

/** The money for one of these; null: no price is known. `signs`: how many are spoken; `once` of a film: what the picture beside a recording costs, however long it is. */
export function costOf(price, kind, seconds = 0, signs = 0) {
  if (!price) return null;
  if (price.source === 'own') return 0;
  const one =
    kind === 'image'
      ? price.picture
      : kind === 'music'
      ? price.piece
      : ['video', 'tts', 'sfx', 'asr'].includes(kind) && price.second !== undefined
      ? price.second * seconds + (price.character ?? 0) * signs + (price.once ?? 0)
      : undefined;
  return one ?? null;
}
const mean = (list) => (list.length ? list.reduce((sum, one) => sum + one, 0) / list.length : undefined);
/** The service for pictures with a price one can say: the published one; where there is none, what its model has cost in this project so far. A face is drawn from words alone and costs less than a scene, which takes its faces along. */
export function priced(orders, service) {
  if (service?.scenes) {
    const { scenes, ...own } = service;
    return { ...priced(orders, own), scenes: priced(orders, scenes) };
  } // two models at once (orders.mjs)
  if (!service || (service.price && service.price.source !== 'measured')) return service;
  const cost = (looks) =>
    mean(
      orders
        .filter(
          (one) => one.kind === 'image' && one.model === service.model.id && typeof one.real === 'number' && Boolean(one.look) === looks,
        )
        .slice(-40)
        .map((one) => one.real),
    );
  const [look, picture] = [cost(true) ?? service.price?.look, cost(false) ?? service.price?.picture];
  return look === undefined && picture === undefined
    ? service
    : { ...service, price: { currency: 'USD', source: 'measured', read: null, picture: picture ?? look, look: look ?? picture } };
}
/** One picture of this service, a face or one of a scene; null: nobody knows. */
export const eachOf = (service, looks) =>
  looks ? service?.price?.look ?? costOf(service?.price, 'image') : costOf((service?.scenes ?? service)?.price, 'image');
/** A person or a place drawn from a picture, the one it changes or the same person at another age: billed as a picture, and not as a face; by the model for faces, not by that for scenes. */
export const redrawOf = (service) => costOf(service?.price, 'image');
/** A first story has about so many people and places, and so many pieces of music (as they came out so far). */
export const USUAL = { looks: FACES, music: 3 };
/** So many pictures of a story, its people and places among them: reckoned here for the first page, the outline and every button, so that one story has one price. Null: nobody knows. */
export function reckon(service, pictures, looks = USUAL.looks) {
  const each = eachOf(service, false);
  const faces = Math.min(looks, pictures);
  return each === null ? null : faces * eachOf(service, true) + (pictures - faces) * each;
}
/** What stands on a button: to the cent, a single thing up to the next one; credits whole. */
export function shown(sum, currency = 'USD') {
  if (currency === CREDITS && sum !== null) return Math.ceil(sum - 1e-6);
  return sum === null ? null : sum <= 0 ? 0 : (sum < 0.1 ? Math.ceil(sum * 100 - 1e-9) : Math.round(sum * 100)) / 100;
}
/**
 * What this project has cost so far, everything in it: every picture, one drawn again, a voice tried, a piece of music, and what was made on the
 * canvas or in Cut without the story's buttons. What a service has said it billed counts, the account's 0 too (a picture without credits by the plan); where another one
 * says nothing, or 0 for something that has a price, the price of its list (`about`); where nobody has published one it is counted in `unknown`, with whose it is in `by`, and never as 0. `maybe`: nobody
 * knows whether it was billed. `rows`: some of the orders, `orders`: all, for the price their lot was agreed to with.
 * Credits and dollars are never added up: `sum` is in what the last lot was paid in, `more` holds the other.
 */
export function spentOf(rows, orders = rows) {
  const lots = new Map(orders.filter((one) => one.kind === 'batch').map((one) => [one.id, one]));
  const currency = [...lots.values()].at(-1)?.currency ?? rows.findLast((one) => one.currency)?.currency ?? 'USD';
  const sums = new Map([[currency, 0]]);
  let maybe = 0;
  let unknown = 0;
  let about = false;
  const by = new Set();
  for (const one of rows) {
    if (one.kind === 'batch') continue;
    const paid = one.state === 'made' || ['lost', 'silent'].includes(one.why);
    const perhaps = !paid && (one.state === 'unsure' || one.was === 'unsure');
    if (!paid && !perhaps) continue;
    const listed = one.each ?? (one.kind === 'image' ? lots.get(one.batch)?.each : null) ?? null;
    const said = one.real > 0 || (one.real === 0 && one.currency === CREDITS);
    const cost = said ? one.real : listed;
    if (cost === null) {
      unknown += 1;
      if (one.maker) by.add(one.maker);
      continue;
    }
    const of = one.currency ?? 'USD';
    if (paid) {
      sums.set(of, (sums.get(of) ?? 0) + cost);
      if (!said && cost > 0) about = true;
    } else if (of === currency) maybe += cost;
  }
  const exact = (sum) => Math.round(sum * 1e4) / 1e4;
  const more = [...sums].filter(([of, sum]) => of !== currency && sum > 0).map(([of, sum]) => ({ sum: exact(sum), currency: of }));
  return {
    sum: exact(sums.get(currency)),
    ...(more.length ? { more } : {}),
    maybe: Math.round(maybe * 1e4) / 1e4,
    unknown,
    by: [...by],
    about,
    currency,
  };
}
