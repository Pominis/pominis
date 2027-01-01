/**
 * One picture of a story drawn again, one line said again: which one, what the service is told, the making and what came of
 * it. It is made at once, whoever wants it, as OpenFilm makes things. A video is OpenFilm's own to make (shots.mjs). The page
 * puts the result into the story, as an edit one can take back. Many pictures under one yes are story.mjs's, made here one by one.
 *
 * Nothing is paid twice: what is being made already is not ordered again; an attempt is marked on the disk before it leaves and never
 * leaves again; after a crash what was not sent yet is sent, what was sent is looked for, and what nobody can know is said so.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync } from 'node:fs';
import { readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { runGet } from '../../packages/openfilm/studio/server/get.mjs';
import {
  chooseProvider,
  chosenModel,
  listProviders,
  madeNowWith,
  providerSettings,
} from '../../packages/openfilm/studio/server/providers/index.mjs';
import { providerKey } from '../../packages/openfilm/studio/server/keys.mjs';
import { readMade } from '../../packages/openfilm/studio/server/media-made.mjs';
import { libraryVoices } from '../../packages/openfilm/studio/server/library.mjs';
import { change, markSent, newId, read, wasSent } from './ledger.mjs';
import { mediaTransfer } from '../../packages/openfilm/studio/server/media-transfer.mjs';
import { USUAL, costOf, priceOf, priced, reckon, shown, spentOf } from './prices.mjs';
import { ACCOUNT, preset, realOf, routed, SCENES, STORY } from './account.mjs';
import { listen, madeUnder } from './heard.mjs';
import { castOf } from './cast.mjs';
import { directed, speakerOf, takeIn, voicesOf as heardOf } from './sound.mjs';
import { stocked } from './stock.mjs';
import { linesOf, namesIn } from '../../plugins/story/core.mjs';
import { parse } from '../../plugins/story/plan.mjs';
import { spoken } from '../../plugins/story/voices.mjs';
import { pictureOf as planned } from '../../plugins/story/pictures.mjs';
import { CREDITS } from '../../plugins/story/coins.mjs';
import { beganAt } from '../../plugins/story/told.mjs';
import { covers, fits } from './till.mjs';
import { REFUSED, priceFirst, reason } from './words.mjs';
import { landed as atLines } from './shots.mjs';
import { argsOf, billed, comes, copies, finish, holds, place, resume, wake } from './story.mjs'; // many pictures under one yes

const DAY = 24 * 3600_000; // how long something wanted and never sent is still wanted
const DIR = { image: 'assets/image', video: 'assets/video', tts: 'assets/audio/vo', music: 'assets/audio/music', sfx: 'assets/audio/sfx' };
export const live = new Set(); // what this process is making now: `<project> <order>`
const now = () => new Date().toISOString();
const old = (at) => Date.now() - Date.parse(at) > DAY;
/** An assistant orders something that costs credits: within what the person was told, or it is said first (till.mjs). */
export function toldOf(root, credits, currency, by) {
  if (by !== 'assistant' || currency !== CREDITS || !(credits > 0)) return;
  const said = covers(root, Math.ceil(credits - 1e-6));
  if (said === 'used') throw refuse('again_most');
  if (said === 'ask') throw Object.assign(new Error(priceFirst(Math.ceil(credits - 1e-6))), { refused: 'price_first', status: 409 });
}
/** The Studio begins it by itself: only within what the person was told. */
export const within = (root, credits, currency) => currency !== CREDITS || !(credits > 0) || fits(root, Math.ceil(credits - 1e-6));
export const refuse = (code, status = 409) => Object.assign(new Error(REFUSED[code].en), { refused: code, status, said: REFUSED[code] });

// ---------------------------------------------------------------- the story and the services

export async function storyOf(root) {
  try {
    return parse(await readFile(join(root, 'story/story.json'), 'utf8'));
  } catch {
    throw refuse('story_missing');
  }
}
const isVideo = (path) => /\.(mp4|mov|webm|m4v)$/i.test(path);
const say = (value, story) => (typeof value === 'string' ? value : value?.[story.languages.default] ?? Object.values(value ?? {})[0] ?? '');
export const chinese = (story) => story.languages.default.toLowerCase().startsWith('zh');

function pictureOf(root, story, scene, number) {
  const pictures = story.nodes[scene]?.kind === 'scene' ? story.studio?.clips?.[scene]?.pictures ?? [] : [];
  const picture = Number.isInteger(number) ? pictures[number - 1] : undefined;
  if (!picture) throw refuse('picture_unknown', 404);
  if (isVideo(picture.item)) throw refuse('redraw_moves');
  if (!existsSync(join(root, picture.item))) throw refuse('picture_gone');
  return picture;
}
/**
 * Who draws the pictures of a scene, of what `serviceFor('image')` says; the service itself draws faces and places. Where nobody has chosen a model these are two:
 * the scenes go to one that asks a fifth of the price and won a blind comparison over a whole story, while the faces and places they go by stay with
 * the first of the list. Whoever has chosen a model has everything drawn by it.
 */
export const forScenes = (service) => service?.scenes ?? service;
/** Muse asks the same for 2K and for 1K, which is 1024 x 576 with it. */
export const sizeOf = (model) => (model?.endsWith(SCENES) ? '2k' : '1k');
/**
 * The service and model for a kind of thing in a story: the person's choice, the same as in the settings and on the canvas, or its own first one (STORY in
 * account.mjs). `pick`: another one, for one thing only; `any`: a card of the canvas, where the first is OpenFilm's and a film needs no picture to begin
 * with. `own`: it is the story's first and not the canvas's, so a card has to be told.
 */
export async function serviceFor(kind, pick = null) {
  listen();
  const settings = await providerSettings();
  const provider = await chooseProvider(kind, { settings, ...(pick ? { via: pick.via } : {}) }).catch(() => null);
  if (!provider) return null;
  const fits = (model) =>
    kind === 'image'
      ? (model.spec?.refs ?? 1) > 0
      : kind === 'video'
      ? model.spec?.frames !== false
      : !model.dialogue && model.clones !== 'only';
  const models = (provider.models?.[kind] ?? []).filter(pick?.any ? () => true : fits);
  const chosen = pick?.model ?? chosenModel(settings, provider, kind);
  /* what the plan does not have is made only where a person names it at one thing, and there our server says no: a story goes on with the first one that is open */
  const open = pick?.model ? models : models.filter((one) => !one.spec?.closed);
  const first =
    !pick && STORY[kind] && routed(provider.id) && !madeNowWith(kind, settings)?.chosen && open.find((one) => one.id.endsWith(STORY[kind]));
  const model = first || (open.find((one) => one.id === chosen) ?? (pick?.model ? null : open[0]));
  if (!model) return null;
  const found = { provider, model, price: await priceOf(provider, kind, model.id), ...(first ? { own: true } : {}) };
  const other = kind === 'image' && !pick && !settings.use.image && models.find((one) => one.id.endsWith(SCENES));
  return other && other !== model
    ? { ...found, scenes: { provider, model: other, price: await priceOf(provider, kind, other.id) } }
    : found;
}
const UNIT = { image: 'picture', video: 'second', tts: 'second', music: 'piece' };
/** The price of a face, which is drawn from words alone. */
const facesOf = (price) => price && { ...price, picture: price.look ?? price.picture };
const minute = ({ second, character = 0 }) => (second + character * 14) * 60; // of speech, as many signs as English has in a second: a second costs a fraction of a cent
const priceShown = (provider, kind, price) =>
  kind === 'tts' && typeof price?.second === 'number' && !provider.ready
    ? { amount: minute(price), unit: 'minute', currency: price.currency, ...(price.maker ? { maker: minute(price.maker) } : {}) }
    : typeof price?.[UNIT[kind]] === 'number' && !provider.ready
    ? { amount: price[UNIT[kind]], unit: UNIT[kind], currency: price.currency, ...(price.maker ? { maker: price.maker[UNIT[kind]] } : {}) }
    : null;
/** What every model of the connected services costs, to stand beside its name in OpenFilm's menu: { "service|model": price or null }. */
export async function pricesOf(kind) {
  const settings = await providerSettings();
  const rows = await Promise.all(
    listProviders()
      .filter((one) => UNIT[kind] && one.verbs.includes(kind) && (one.ready || one.id === ACCOUNT || providerKey(one, settings))) // the account's also before one is signed in
      .flatMap((provider) =>
        (provider.models?.[kind] ?? []).map(async (model) => [
          `${provider.id}|${model.id}`,
          { own: Boolean(provider.ready), price: priceShown(provider, kind, await priceOf(provider, kind, model.id)) },
        ]),
      ),
  );
  return Object.fromEntries(rows);
}
/** What pictures, video, voices and music are made with now, for the panel in the message box and for an assistant that is asked about it; `story`: its own scenes. */
export async function modelsNow(story = false) {
  const settings = await providerSettings();
  return Promise.all(
    Object.keys(UNIT).map(async (kind) => {
      const provider = settings.use[kind] === '' ? null : await chooseProvider(kind, { settings }).catch(() => null);
      if (!provider) {
        /* nobody is signed in: what the account would make it with */
        const usual = settings.use[kind] === '' ? null : await preset(kind, story);
        const named = (one) =>
          listProviders()
            .find(({ id }) => id === ACCOUNT)
            ?.models?.[kind]?.find(({ id }) => id === one.model.id)?.name ?? one.model.id.split('/').pop();
        const mine = usual && forScenes(usual);
        return {
          kind,
          via: null,
          model: mine?.model.id ?? '',
          name: mine ? named(mine) : '',
          by: '',
          price: mine ? priceShown(mine.provider, kind, mine.price) : null,
          ...(usual?.scenes ? { faces: { name: named(usual), price: priceShown(usual.provider, kind, facesOf(usual.price)) } } : {}),
          own: false,
          off: settings.use[kind] === '',
        };
      }
      const both = ['image', 'video', 'tts'].includes(kind) ? await serviceFor(kind, story ? null : { any: true }) : null;
      const found = forScenes(both);
      const model =
        found?.model ??
        (provider.models?.[kind] ?? []).find((one) => one.id === chosenModel(settings, provider, kind)) ??
        provider.models?.[kind]?.[0];
      const price = found ? found.price : model ? await priceOf(provider, kind, model.id) : null;
      return {
        kind,
        via: provider.id,
        model: model?.id ?? '',
        name: model?.name ?? provider.name,
        by: provider.name,
        price: priceShown(provider, kind, price),
        /* faces and places are drawn by another one */ ...(both?.scenes
          ? { faces: { name: both.model.name, price: priceShown(provider, kind, facesOf(both.price)) } }
          : {}),
        own: Boolean(provider.ready),
        off: false,
      };
    }),
  );
}
/** What so many pictures and voices would come to with the services chosen now; `looks`: so many of them faces and places, as in a new story when left out. A guess for a decision, no offer: `sum` null is "nobody knows", `service` null is "none is connected". */
export async function estimate({ pictures, voices, looks }) {
  const [image, tts, music] = await Promise.all([serviceFor('image'), serviceFor('tts'), serviceFor('music')]);
  const one = (found, kind, count) => {
    const each = !found ? null : costOf(found.price, kind, 3.2, 14);
    /* a line, about */ const sum = kind === 'image' && found ? reckon(found, count, looks) : each === null ? null : each * count;
    return {
      count,
      service: found ? found.provider.label ?? found.provider.name ?? found.provider.id : null,
      sum: sum === null ? null : shown(sum, found?.price?.currency),
      currency: found?.price?.currency ?? 'USD',
    };
  };
  const paid = one(music, 'music', USUAL.music);
  return {
    pictures: one(image, 'image', pictures),
    voices: one(tts, 'tts', voices),
    /* music comes from the free library first (stock.mjs), and `left` counts none either: two sums for one story, 30 cents apart, stood on one page */
    music: stocked() ? { ...paid, service: 'library', sum: 0 } : paid,
  };
}
const serviceOf = (order) => {
  const provider = listProviders().find((one) => one.id === order.via);
  const model = provider?.models?.[order.kind]?.find((one) => one.id === order.model);
  return provider && model ? { provider, model } : null;
};

// ---------------------------------------------------------------- what the service is told (the old Studio's story/stills.py)

const REDRAW = {
  zh: {
    how: '照着第一张参考图重画：同样的人、同一个地方、同样的画风，没有提到的都不变。只改这一点：',
    again: '照着第一张参考图重画一张：同样的人、同一个地方、同样的画风，换一个瞬间。',
  },
  en: {
    how: 'Draw the first reference picture again: the same people, place and style; what is not named here does not change. Change only this: ',
    again: 'Draw the first reference picture again: the same people, place and style, at another moment.',
  },
};
function wordsFor(order, story) {
  const lang = chinese(story) ? 'zh' : 'en';
  return order.how ? REDRAW[lang].how + order.how : REDRAW[lang].again;
}
const outOf = (order) =>
  order.out
    ? order.out
    : planned(order.of) && order.kind === 'image'
    ? `${order.of
        .split('/')
        .pop()
        .replace(/\.\w+$/, '')
        .split('-')
        .slice(0, 3)
        .join('-')}-redrawn-${order.id.slice(0, 6)}${order.attempt > 1 ? `-${order.attempt}` : ''}`
    : `${order.scene}-${order.number}-${{ image: 'redrawn', tts: 'said' }[order.kind]}-${order.id.slice(0, 6)}${
        order.attempt > 1 ? `-${order.attempt}` : ''
      }`;
function argsFor(order, story) {
  if (order.batch) return argsOf(order);
  if (order.kind === 'tts')
    return { out: outOf(order), text: order.directed ? `[${order.directed}] ${order.how}` : order.how, voice: order.voice };
  const ratio = story.episode?.aspect === '16:9' ? '16:9' : '9:16';
  const { quality, words } = order;
  return {
    out: outOf(order),
    prompt: words?.prompt ?? wordsFor(order, story),
    ratio: words?.ratio ?? ratio,
    size: sizeOf(order.model),
    ...(words && !words.refs.length ? {} : { ref: words?.refs ?? [order.of] }),
    ...(quality ? { quality } : {}),
  };
}
/** The length a model makes that is not shorter than this. */
export function lengthFor(model, asked) {
  const { seconds, only } = model.spec ?? {};
  if (only?.length) return only.find((one) => one >= asked) ?? Math.max(...only);
  return seconds ? Math.min(seconds[1], Math.max(seconds[0], Math.ceil(asked))) : Math.ceil(asked);
}

// ---------------------------------------------------------------- wanting one

/** What nobody wants any more once another wish was said for the same picture. */
const replace = (orders, order) => {
  for (const one of orders)
    if (
      one.id !== order.id &&
      one.kind === order.kind &&
      one.scene === order.scene &&
      one.of === order.of &&
      ['failed', 'unsure'].includes(one.state)
    )
      one.state = 'dropped';
};
const made = (service, by) => ({
  state: 'agreed',
  attempt: 1,
  at: now(),
  by,
  via: service.provider.id,
  model: service.model.id,
  name: service.model.name,
  maker: service.provider.name,
  ...(service.price?.currency ? { currency: service.price.currency } : {}),
});

/** So many pictures an assistant may draw again before the person has said something more: a sixth of the story's, as its button and "Let the AI finish" say. */
export const mostAgain = (pictures) => Math.max(2, Math.ceil(pictures / 6));
/**
 * A picture of a scene (from 1) drawn again: from itself, with what is to change; or, with `words` (story.mjs `anewFrom`), from the words of its scene and its
 * people, for whoever wants another one: a picture that is wrong as a whole, two in one frame, comes back as wrong when it is the reference.
 */
export async function redraw(at, { scene, picture: number, how = '', everywhere = false, pick = null, words = null }, by) {
  const story = await storyOf(at.root);
  const picture = pictureOf(at.root, story, scene, number);
  const service = forScenes(await serviceFor('image', pick));
  if (!service) throw refuse('no_image');
  const since = by === 'assistant' ? await beganAt(at.root) : null;
  const drawn = new Set(Object.values(story.studio?.clips ?? {}).flatMap((clip) => (clip.pictures ?? []).map((one) => one.item))).size;
  const costs = costOf(service.price, 'image');
  const order = await change(at.project, (orders) => {
    if (
      since !== null &&
      orders.filter((one) => one.kind === 'image' && one.by === 'assistant' && !one.batch && Date.parse(one.at) >= since).length >=
        mostAgain(drawn)
    )
      throw refuse('again_most');
    if (
      orders.some(
        (one) => one.of && one.of === picture.item && one.scene === scene && one.kind === 'image' && ['agreed', 'sent'].includes(one.state),
      )
    )
      throw refuse('busy');
    toldOf(at.root, costs, service.price?.currency, by);
    const one = {
      id: newId(),
      kind: 'image',
      scene,
      number,
      title: say(story.nodes[scene].title, story),
      of: picture.item,
      how: String(how).trim().slice(0, 600),
      all: everywhere === true,
      ...made(service, by),
      /* as the first drawing (story.mjs): left out, the service takes its lowest, and beside the others one sees which was drawn again */
      ...(service.model.spec?.qualities?.includes('medium') ? { quality: 'medium' } : {}),
      ...(pick ? { pick } : {}),
      ...(words ? { words } : {}),
    };
    one.each = costOf(priced(orders, service).price, 'image'); // counts where the service does not say what it has billed
    replace(orders, one);
    orders.push(one);
    return one;
  });
  at.changed();
  return order;
}
/** One line of a scene (from 1) said again, in this voice of the speech service. What stands in brackets is how it is said: it goes along where the service takes it, and is not spoken. */
export async function speak(at, { scene, line: number, voice }, by) {
  const story = await storyOf(at.root);
  const text = story.nodes[scene]?.kind === 'scene' ? say(story.nodes[scene].text, story) : '';
  const line = linesOf(text, namesIn(story))[number - 1];
  const { words = '', how = '' } = line ? spoken(line) : {};
  if (!words || !/[\p{L}\p{N}]/u.test(words)) throw refuse('line_unknown', 404);
  const chosen = await serviceFor('tts');
  const service = chosen && (await speakerOf({ via: chosen.provider.id, id: voice }, serviceFor));
  if (!service) throw refuse('no_tts');
  const known = (await voicesOf(at.root, service, story)).find((one) => one.id === voice);
  if (!known) throw refuse('voice_unknown', 422);
  const theirs = (await castOf(at.root)).voices[story.languages.default]?.[line.name];
  const along = directed({ via: service.provider.id, manner: theirs?.id === known.id ? theirs.manner : '' }, how);
  const order = await change(at.project, (orders) => {
    if (orders.some((one) => one.kind === 'tts' && one.of === line.whole && one.scene === scene && ['agreed', 'sent'].includes(one.state)))
      throw refuse('busy');
    toldOf(at.root, 1, service.price?.currency, by);
    const one = {
      id: newId(),
      kind: 'tts',
      scene,
      number,
      title: say(story.nodes[scene].title, story),
      of: line.whole,
      how: words,
      ...(along ? { directed: along } : {}),
      who: line.name,
      voice: known.id,
      all: false,
      ...made(service, by),
    };
    replace(orders, one);
    orders.push(one);
    return one;
  });
  at.changed();
  return order;
}
/** The voices of a speech service that OpenFilm's library knows: those of the story's language first, then the best known. Google's, which one has with a key of OpenRouter or with the account, speak every language and are not in it. */
async function voicesOf(root, service, story) {
  const provider = service.provider.id;
  if (routed(provider)) return (await heardOf(root, service)).map(({ id, name, about, gender }) => ({ id, name, about, gender }));
  const own = story.languages.default.slice(0, 2).toLowerCase();
  const mine = (one) => (one.language ?? '').toLowerCase().startsWith(own);
  return libraryVoices()
    .voices.filter((one) => one.provider === provider)
    .sort((a, b) => mine(b) - mine(a) || Boolean(b.featured) - Boolean(a.featured) || (b.uses ?? 0) - (a.uses ?? 0))
    .slice(0, 80)
    .map((one) => ({
      id: one.id,
      name: one.name,
      about: [one.gender, one.age, one.language].filter(Boolean).join(' · '),
      gender: one.gender ?? '',
    }));
}

/** What was made different takes its place in the story, once; a voice is put there by the page. */
async function enter(at, id) {
  const order = (await read(at.project)).find((one) => one.id === id);
  if (!order || order.batch || order.taken || order.state !== 'made' || order.kind !== 'image') return order;
  await place(at, order);
  return settle(at, id, { taken: true });
}
/** The page has put it in its place, or nobody wants it any more. */
export async function taken(at, node) {
  await change(at.project, (orders) => {
    for (const order of orders)
      if (order.file === node || order.id === node) {
        order.taken = true;
        if (['failed', 'unsure'].includes(order.state)) order.state = 'dropped';
      }
  });
  at.changed();
}

// ---------------------------------------------------------------- making it

/**
 * A 403 is not always the key. OpenRouter says a wrong one with 401; its 403 is a picture or words its moderation has flagged, a rule of the
 * account, or a key without the right to use this model (openrouter.ai/docs/api/reference/errors-and-debugging). Elsewhere it is the key,
 * unless the service speaks of what was asked.
 */
const FLAGGED = /moderat|flagged|guardrail|safety|content[ _-]?(policy|filter)|polic(y|ies)|prohibited|blocked|"(reasons|patterns)"/i;
const THE_KEY =
  /(invalid|disabled|expired|revoked|unknown|incorrect|missing)[^".]{0,24}(key|credential|token)|(key|credential|token)[^".]{0,24}(invalid|disabled|expired|revoked|not valid)/i;
const forbidden = (said, via) => (FLAGGED.test(said) ? 'refused' : THE_KEY.test(said) || via !== 'openrouter' ? 'key' : 'refused');
const outcome = (error, via) => {
  if (error.away) return 'away'; // it never left: certain, whatever the service's code makes of it
  if (via === ACCOUNT && error.answered && error.status === 424) return 'maker'; // our server says it: the maker had trouble, and nothing was paid
  if (error.code === 'balance') return error.limit ? 'limit' : 'balance';
  if (error.mediaUncertain || error.unreached || error.name === 'AbortError' || error.name === 'TimeoutError') return 'unsure';
  const status = error.status ?? 0;
  if (/paid plan/i.test(error.message)) return 'plan';
  return status === 401
    ? 'key'
    : status === 403
    ? forbidden(error.said ?? '', via)
    : status === 429
    ? 'busy'
    : status >= 400 && status < 500
    ? 'refused'
    : error.rejected
    ? 'before'
    : 'unsure'; // an answer nobody can read may have been paid
};
/** The file an attempt has left in the project, whatever its kind. */
export async function landed(root, order) {
  const names = await readdir(join(root, DIR[order.kind])).catch(() => []);
  const found = names.find((name) => name.replace(/\.[a-z0-9]+$/i, '') === outOf(order) && !name.endsWith('.vtt'));
  return found ? `${DIR[order.kind]}/${found}` : null;
}
export const settle = (at, id, result) =>
  change(at.project, (orders) => {
    const order = orders.find((one) => one.id === id);
    if (order) Object.assign(order, result);
    return order ? structuredClone(order) : null;
  }).then((order) => {
    at.changed();
    if (result.why === 'balance' && order?.via === ACCOUNT) at.poor?.();
    return order;
  });

/** A voice of a lot whose answer was lost is asked back at its service (story.mjs `finish`), also when the program ends before that. */
const askedBack = (order) => (order.batch && order.kind === 'tts' ? { asking: true } : {});

/** The Studio is told that a file of an order is about to lie there. */
const announced = async (at, order) => {
  for (const type of order.kind === 'image' ? ['png'] : ['mp3', 'wav']) await comes(at.root, `${DIR[order.kind]}/${outOf(order)}.${type}`);
};
/** Its file is there: the order is made, what it really cost is known, and a single one takes its place in the story. */
async function arrived(at, order, result) {
  const { id } = order;
  let file = await landed(at.root, order);
  const real = realOf(result?.receipt);
  const { generation } = result?.receipt ?? {};
  const more = generation ? { generation } : {};
  if (file && order.kind === 'tts' && !order.batch) {
    const { heard, ...said } = await takeIn(at.root, { ...order, file, words: order.how, redo: true });
    ({ file } = said);
    const service = await serviceFor('tts', { via: order.via, model: order.model });
    more.each = service ? costOf(service.price, 'tts', heard.given.seconds, order.how.length) : null;
  } // a lot does that itself (story.mjs `finish`)
  if (!file) return settle(at, id, { state: 'unsure', why: 'lost', ...askedBack(order) });
  const made = await settle(at, id, {
    state: 'made',
    file,
    why: undefined,
    ...(typeof real === 'number' ? { real } : {}),
    ...more,
    madeAt: now(),
  });
  if (generation && !order.batch) void billed(at, id);
  if (order.batch) return made;
  return enter(at, id).catch((error) => {
    console.error(`making: ${error.message}`);
    return made;
  }); // the next look tries again
}

/** Outside of the request that has asked for it: what an assistant's command has drawn would else be its turn's, and Undo would take away what was paid for. */
export const alone = AsyncLocalStorage.snapshot();
export const make = (at, id) => alone(() => making(at, id));
async function making(at, id) {
  const key = `${at.project} ${id}`;
  if (live.has(key)) return null;
  live.add(key);
  let later = false;
  try {
    const order = structuredClone((await read(at.project)).find((one) => one.id === id));
    let gone = false;
    let result = null;
    let failed = null;
    try {
      if (old(order.at)) return await settle(at, id, { state: 'dropped' });
      if (!serviceOf(order)) return await settle(at, id, { state: 'failed', why: 'service' });
      const story = await storyOf(at.root);
      if (order.kind !== 'tts' && order.of && !existsSync(join(at.root, order.of)))
        return await settle(at, id, { state: 'failed', why: 'picture' });
      const hears = {
        order: id,
        came: async (value) => {
          result = value;
          await announced(at, order);
        },
        failed: (error) => {
          failed = hears.away ? Object.assign(error, { away: true }) : error;
        },
        leaves: async () => {
          if (order.batch && !(await holds(at, order))) throw Object.assign(new Error('the faces have changed'), { changed: true });
          if (!(await markSent(at.project, id, order.attempt))) throw Object.assign(new Error('sent already'), { again: true });
          gone = true;
          await change(at.project, (orders) => {
            Object.assign(
              orders.find((one) => one.id === id),
              { state: 'sent', sentAt: now() },
            );
          });
        },
      };
      const args = argsFor(order, story);
      hears.sends = order.kind === 'image' && args.ref ? await copies(at.root, args.ref) : {};
      await madeUnder(hears, () =>
        runGet(at.root, order.kind, args, {
          via: order.via,
          model: order.model,
          yes: true,
          made: at.made,
        }),
      );
      return await arrived(at, order, result);
    } catch (error) {
      if (error.again) return null; // somebody else has it
      if (error.changed) return await settle(at, id, { state: 'dropped' });
      const why = result ? 'lost' : failed ? outcome(failed, order.via) : gone ? 'unsure' : 'before';
      console.error(`making: ${order.kind} for ${order.scene}: ${error.message}`);
      later = ['unsure', 'lost'].includes(why) && Boolean(await numberOf(at, { ...order, sentAt: now() }));
      if (later) return await settle(at, id, { state: 'sent' }); // the account knows it by its number: it is still on its way
      return await settle(at, id, {
        ...(['unsure', 'lost'].includes(why) ? { state: 'unsure', ...askedBack(order) } : { state: 'failed' }),
        why,
        detail: String(failed?.said || (failed ?? error).message).slice(0, 300),
        ...(failed?.status === 403 ? { code: 403 } : {}),
        ...(typeof realOf(result?.receipt) === 'number' ? { real: realOf(result.receipt) } : {}),
      });
    }
  } catch (error) {
    console.error(`making: ${error.stack}`);
    return null;
  } finally {
    live.delete(key);
    if (later) void fetchBack(at, id);
    at.changed();
  }
}
/** The run an order of the account was sent as, while OpenFilm still keeps its number with the project (its media-runs): { verb, args, model }; null: there is none to ask after. */
async function numberOf(at, order) {
  if (order.via !== ACCOUNT || old(order.sentAt ?? order.at)) return null;
  const kept = await mediaTransfer(at.root, new AbortController().signal)
    .then((transfer) => transfer?.pending())
    .catch(() => null);
  return kept?.find(({ about }) => about.via === ACCOUNT && about.args?.out === outOf(order))?.about ?? null;
}
/**
 * Marked as sent, and yet it never left: with the account the number of a run is written down before anything goes out, and taken away only once its file
 * lies in the project (OpenFilm's media-transfer.mjs). Neither is there: this Studio ended between our mark and that number. It goes on, twice at most.
 */
const neverLeft = (order) =>
  order.via === ACCOUNT && ['agreed', 'sent'].includes(order.state) && !old(order.sentAt ?? order.at) && (order.unheard ?? 0) < 2;
const wantedAgain = (at, id) =>
  change(at.project, (orders) => {
    const one = orders.find((other) => other.id === id);
    Object.assign(one, { state: 'agreed', attempt: one.attempt + 1, unheard: (one.unheard ?? 0) + 1 });
    delete one.why;
  });
const lookedAt = new Map(); // `<project> <order>` → when its number was last asked after
const SOON = 20_000;
const LATE = 10 * 60_000; // so long one that cannot be fetched counts as on its way; then it is said to be lost, and is looked for all the same, for a day
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
/**
 * What the account has made while nobody could hear it is fetched by the number it was ordered with, again and again, whether somebody has the page
 * open or not; nothing is ordered here. One the service has never heard of was never begun and not paid (it writes the number down before it holds a
 * credit): that one was wanted and never sent, and goes on by itself, twice at most.
 */
const fetchBack = (at, id) => alone(() => fetching(at, id));
async function fetching(at, id) {
  const key = `${at.project} ${id}`;
  if (live.has(key)) return;
  live.add(key);
  let unsent = null;
  try {
    for (let turn = 0; ; turn += 1) {
      const order = structuredClone((await read(at.project)).find((one) => one.id === id));
      if (!['sent', 'unsure'].includes(order?.state)) return;
      const run = await numberOf(at, order);
      if (!run && neverLeft(order) && !(await landed(at.root, order))) {
        await wantedAgain(at, id);
        unsent = order;
        return;
      }
      if (!run) return void (order.state === 'sent' && (await settle(at, id, { state: 'unsure', why: 'unsure' })));
      lookedAt.set(key, Date.now());
      const why = await fetched(at, order, run);
      if (why === null) return;
      if (why === 'before' && (order.unheard ?? 0) < 2) {
        await wantedAgain(at, id);
        unsent = order;
        return;
      }
      if (!['unsure', 'lost'].includes(why)) return void (await settle(at, id, { state: 'failed', why }));
      if (Date.now() - Date.parse(order.sentAt ?? order.at) > LATE) return void (await settle(at, id, { state: 'unsure', why }));
      if (order.state !== 'sent') await settle(at, id, { state: 'sent', why: undefined });
      await sleep(Math.min(60_000, 2000 * 2 ** turn));
    }
  } catch (error) {
    console.error(`fetching: ${error.stack}`);
  } finally {
    live.delete(key);
    lookedAt.set(key, Date.now());
    if (unsent?.batch) void wake(at, unsent.batch);
    else if (unsent) void make(at, id);
    at.changed();
  }
}
/** Once: null, it is there and in its place; else what came of it. */
async function fetched(at, order, { verb, args, model }) {
  let failed = null;
  let result = null;
  const hears = {
    order: order.id,
    came: async (value) => {
      result = value;
      await announced(at, order);
    },
    failed: (error) => {
      failed = error;
    },
    leaves: async () => {},
    sends: order.kind === 'image' && args.ref ? await copies(at.root, [args.ref].flat()) : {},
  };
  try {
    await madeUnder(hears, () => runGet(at.root, verb, args, { via: ACCOUNT, model, yes: true, recoverOnly: true, made: at.made }));
    const { state } = await arrived(at, order, result);
    if (order.batch) await finish(at, order.id);
    return state === 'made' ? null : 'lost';
  } catch (error) {
    console.error(`fetching: ${order.kind} for ${order.scene}: ${error.message}`);
    if (/never had this run/.test(error.message)) return (await numberOf(at, order)) ? 'unsure' : 'before'; // its number is still there: another one was asked after
    return result ? 'lost' : failed ? outcome(failed, order.via) : 'unsure';
  }
}
/**
 * OpenFilm locks the note of a run while it is asked for, and a Studio that ended in that moment has left its lock: one that nobody finished writing, which
 * counts as held for ever, or one with the number of a program that is this one now, as it is in a container that starts again. Both are older than we are.
 */
const STARTED = Date.now() - process.uptime() * 1000;
const unlocked = new Set();
async function leftLocks(root) {
  if (unlocked.has(root)) return;
  unlocked.add(root);
  const dir = join(root, '.openfilm/media-runs');
  for (const name of await readdir(dir).catch(() => [])) {
    if (!name.endsWith('.lock')) continue;
    const lock = join(dir, name);
    const held = await readFile(lock, 'utf8')
      .then(JSON.parse)
      .catch(() => null);
    const since = held?.created ?? (await stat(lock).catch(() => null))?.mtimeMs;
    if (since < STARTED && (!held || held.pid === process.pid)) await rm(lock, { force: true });
  }
}
/** After a crash: what was agreed to and never sent goes on; what was sent is looked for, and never sent again. */
export async function pickUp(at) {
  await leftLocks(at.root);
  for (const order of await read(at.project)) {
    const key = `${at.project} ${order.id}`;
    if (order.state === 'made' && !order.batch && !order.taken && !live.has(key)) {
      await enter(at, order.id).catch((error) => console.error(`making: ${error.message}`));
      continue;
    }
    if (order.state === 'unsure' && ['unsure', 'lost'].includes(order.why) && Date.now() - (lookedAt.get(key) ?? 0) > SOON) {
      if (!live.has(key) && (await numberOf(at, order))) void fetchBack(at, order.id);
      continue;
    }
    if (['batch', 'video'].includes(order.kind) || !['agreed', 'sent'].includes(order.state) || live.has(`${at.project} ${order.id}`))
      continue;
    if (order.batch && order.state === 'agreed' && !wasSent(at.project, order.id, order.attempt)) continue; // its run goes on by itself (resume)
    if (order.state === 'agreed' && !wasSent(at.project, order.id, order.attempt)) {
      void make(at, order.id);
      continue;
    }
    const file = await landed(at.root, order);
    if (!file && (await numberOf(at, order))) {
      void fetchBack(at, order.id);
      continue;
    }
    if (!file && neverLeft(order)) {
      await wantedAgain(at, order.id);
      if (!order.batch) void make(at, order.id); // else its run goes on with it (resume)
      continue;
    }
    if (file) {
      await settle(at, order.id, { state: 'made', file, madeAt: now() });
      if (!order.batch) await enter(at, order.id);
    } else await settle(at, order.id, { state: 'unsure', why: 'unsure', ...askedBack(order) });
    if (order.batch && order.kind === 'tts') void finish(at, order.id).catch((error) => console.error(`making: ${error.message}`));
    else if (order.batch) await finish(at, order.id); // a voice may be asked back, which takes seconds: nobody waits for it here
  }
  await resume(at);
}

// ---------------------------------------------------------------- how it stands, in the shape our page reads (model/make.ts)

const NONE = { picture: 0, voice: 0, music: 0, video: 0 };
const kindOf = (order) =>
  ({ image: 'picture', video: 'video', tts: 'voice', music: 'music', sfx: 'sound' }[order.verb ?? order.kind] ?? 'other');

/** Everything the page has to know, without a key and without a path of this computer. `lang`: of the one sentence about a failure. */
export async function state(at, lang) {
  await pickUp(at);
  const every = await read(at.project);
  const orders = every.filter((order) => !order.batch && ['image', 'tts'].includes(order.kind));
  const [image_, video, tts] = await Promise.all([serviceFor('image'), serviceFor('video'), serviceFor('tts')]);
  const image = priced(every, forScenes(image_));
  const story = tts ? await storyOf(at.root).catch(() => null) : null;
  const listed = (service) =>
    service
      ? [
          {
            id: `${service.provider.id}:${service.model.id}`,
            name: `${service.model.name} · ${service.provider.name}`,
            codex: false,
            own: Boolean(service.provider.ready),
            price: service.price,
            ...(service.model.spec?.only
              ? { only: service.model.spec.only }
              : service.model.spec?.seconds
              ? { seconds: service.model.spec.seconds }
              : {}),
          },
        ]
      : [];
  const services = { image: listed(image), voice: listed(tts), music: [], video: listed(video) };
  const drawnFor = new Set(every.flatMap((order) => (order.batch && order.file ? [order.file] : []))); // drawn from a face, not from another picture
  const redraws = {};
  const lines = {};
  const cast = {};
  if (tts && story)
    for (const [name, voice] of Object.entries((await castOf(at.root)).voices[story.languages.default] ?? {}))
      if (voice.via === tts.provider.id) cast[name] = voice.id; // who speaks is offered first
  for (const made of Object.values(readMade(at.root)).sort((a, b) => a.at - b.at)) {
    // what was drawn from what, as OpenFilm keeps it with the project
    const from = made.verb === 'image' && !drawnFor.has(made.path) ? made.refs.find((ref) => ref.as === 'ref')?.path : null;
    if (from) redraws[made.path] = { of: from, scene: '', all: false, how: '', taken: true, state: 'made', failed: false, open: null };
  }
  for (const order of orders) {
    if (order.state === 'dropped') continue;
    const making = ['agreed', 'sent'].includes(order.state);
    const failed = ['failed', 'unsure'].includes(order.state);
    const service = order.pick ? await serviceFor(order.kind, order.pick) : { image, tts }[order.kind];
    const amount = service ? shown(costOf(service.price, order.kind), service.price?.currency) : null;
    const open =
      order.state === 'made'
        ? null
        : {
            nodes: [order.id],
            count: { ...NONE, [kindOf(order)]: 1 },
            seconds: 0,
            minutes: 1,
            amount,
            currency: service?.price?.currency ?? 'USD',
            free: amount === 0,
            again: 0,
            coming: making,
          };
    const row = {
      of: order.of,
      scene: order.scene,
      number: order.number,
      all: order.all,
      how: order.how,
      by: order.by,
      attempt: order.attempt,
      taken: Boolean(order.taken),
      state: making ? 'making' : failed ? 'failed' : order.state === 'made' ? 'made' : 'empty',
      failed,
      said: failed ? reason(order.why)[lang] : '',
      paid: order.why === 'unsure' || order.why === 'lost',
      open,
    };
    if (order.kind === 'tts') {
      cast[order.who] ??= order.voice;
      row.voice = order.voice;
    }
    ({ image: redraws, tts: lines })[order.kind][order.file ?? order.id] = row;
  }
  const last = orders.findLast((order) => order.state !== 'dropped');
  const going = orders.some((order) => ['agreed', 'sent'].includes(order.state));
  const count = {};
  for (const order of every) if (order.state === 'made' || order.why === 'lost') count[kindOf(order)] = (count[kindOf(order)] ?? 0) + 1;
  delete count.other; // everything of this project, OpenFilm's own runs among it
  const { sum, more = [], unknown, currency } = spentOf(every);
  const paid = Object.fromEntries([{ sum, currency }, ...more].filter((one) => one.sum).map((one) => [one.currency, one.sum]));
  const nothing = { money: {}, count: {}, unknown: 0 };
  return {
    story: true,
    mode: null,
    limit: null,
    services,
    codex: 'missing',
    openrouterKey: services.image.some((one) => one.id.startsWith('openrouter:')),
    voices: story ? await voicesOf(at.root, tts, story) : [],
    choice: {
      image: services.image[0]?.id ?? null,
      voice: services.voice[0]?.id ?? null,
      music: null,
      video: services.video[0]?.id ?? null,
      style: '',
      narration: true,
      withMusic: true,
    },
    run: last
      ? {
          id: last.id,
          at: last.at,
          state: going ? 'running' : 'done',
          why: null,
          said: ['failed', 'unsure'].includes(last.state) ? reason(last.why)[lang] : '',
        }
      : null,
    scenes: {},
    films: {},
    redraws,
    lines,
    /** Clips that have gone to their lines by themselves, each with the way back. */ landed: atLines(at.project),
    said: cast,
    sheets: [],
    cast: [],
    missing: 0,
    again: 0,
    unplanned: [],
    spent: { money: paid, count, unknown },
    ordered: nothing,
    since: nothing,
    agreed: null,
    offer: null,
  };
}
