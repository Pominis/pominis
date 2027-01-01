/**
 * One's Pominis account as the one who pays (`service` in ../brand.mjs): OpenFilm's own paid service, asked at our server. It makes with OpenRouter's
 * models, so what holds for those (their voices, how a line is directed, which model comes first) holds for it. Its prices are credits, exact ones:
 * our server says them (GET /v1/media/prices), and what it says is what it takes.
 */
import { serviceUrl } from '../../packages/openfilm/studio/server/providers/service.mjs';
import { CREDITS } from '../../plugins/story/coins.mjs';

export const ACCOUNT = 'openfilm';
const AT = 'openrouter/';
/** Whether a service speaks and draws as OpenRouter's does: with a key of one's own there, or with the account. */
export const routed = (via) => via === 'openrouter' || via === ACCOUNT;
/** The same model with the account. */
export const withAccount = (model) => AT + model;
/** What was really paid for something: credits, or the dollars its service says it has billed. */
export const realOf = (receipt) => receipt?.credits ?? receipt?.usd;

const FRESH = 10 * 60_000;
let kept = { at: 0, asked: null, list: null };
/** The list, asked for at most every ten minutes; what was read last stays when nobody answers. */
function list(now = Date.now()) {
  if (!kept.asked || now - kept.at > (kept.list ? FRESH : 5000)) {
    const asked = fetch(`${serviceUrl('API', 'http://127.0.0.1:9')}/v1/media/prices`, { signal: AbortSignal.timeout(6000) })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((said) => {
        if (said) kept.list = said;
        return kept.list;
      });
    kept = { ...kept, at: now, asked };
  }
  return kept.list ? Promise.resolve(kept.list) : kept.asked;
}
export const forgetAccountPrices = () => {
  kept = { at: 0, asked: null, list: null };
};
/** Pictures with this model take no credits: the plan has them without. */
export const covered = (model) => unlimited.some((one) => one.model === AT + String(model).replace(AT, '') && !one.quality);
const USUAL = ['720p', '768p']; // what a film is made in when nobody has said a size (orders of the canvas and shots.mjs)
/** The price of a model with the account, in the shape of prices.mjs; `maker`: what its maker asks for the same, in dollars. Null: nobody has said one. */
export async function creditsFor(kind, model) {
  const row = (await list())?.[kind]?.[String(model).replace(AT, '')];
  if (!row) return null;
  // `low`: a price of its own, said with a quote; a story is drawn in medium
  let { low: _low, ...said } = row;
  // without credits by the plan (queue.mjs): nothing is paid for this one
  if (kind === 'image' && covered(model))
    said = Object.fromEntries(Object.entries(said).map(([name, one]) => [name, { ...one, credits: 0 }]));
  const both = (from, to) => {
    const names = Object.entries(to).filter(([, one]) => one);
    return {
      currency: CREDITS,
      ...Object.fromEntries(names.map(([name, one]) => [name, one.credits])),
      maker: Object.fromEntries(names.map(([name, one]) => [name, one.usd])),
      source: from,
      read: null,
    };
  };
  if (kind !== 'video') return both('account', said);
  const size = said.sizes[USUAL.find((one) => said.sizes[one])] ?? Object.values(said.sizes).at(-1);
  return both('account', { second: size.second, reference: size.referred, beside: said.reference });
}
/** Who draws the scenes of a story where nobody has chosen (orders.mjs `serviceFor`). */
export const SCENES = 'meta/muse-image-2';
/**
 * What a story begins with where it is not the first of OpenFilm's list. Its pictures show people who look real, whom every Seedance refuses and Omni
 * films. Its people speak the story's language as their own when Gemini is told so; ElevenLabs' voices at OpenRouter are those of English speakers.
 * In a video and on a canvas the first of the list begins, as in OpenFilm.
 */
export const STORY = { video: 'google/gemini-omni-1.2-flash', tts: 'google/gemini-3.8-flash-tts' };
/** The model the account makes this with unless somebody chooses, with its price, also before anybody is signed in; `story`: in a story. */
export async function preset(kind, story = true) {
  const first = story ? STORY[kind] : null;
  const models = Object.keys((await list())?.[kind] ?? {}).sort((a, b) => (b === first) - (a === first));
  const provider = { id: ACCOUNT, name: 'Pominis' };
  const with_ = async (model) => {
    const price = model && (await creditsFor(kind, model));
    return price ? { provider, model: { id: withAccount(model) }, price } : null;
  };
  const [usual, scenes] = await Promise.all([
    with_(models[0]),
    kind === 'image' ? with_(models.find((one) => one.endsWith(SCENES))) : null,
  ]);
  return usual && scenes ? { ...usual, scenes } : usual;
}
/** What the account's models that write cost, by their names, in credits for a million tokens; null: nobody has said it. */
export const wordPrices = async () => (await list())?.words ?? null;
/** The way to our service with the account's key, which stays with OpenFilm's door: `Bearer {key}` in the header. Null: nobody is signed in. */
export async function accountDoor() {
  const [{ listProviders, providerSettings }, { providerKey }, { doorFor }] = await Promise.all([
    import('../../packages/openfilm/studio/server/providers/index.mjs'),
    import('../../packages/openfilm/studio/server/keys.mjs'),
    import('../../packages/openfilm/studio/server/providers/door.mjs'),
  ]);
  const provider = listProviders().find((one) => one.id === ACCOUNT);
  const key = provider && providerKey(provider, await providerSettings())?.key;
  return key ? doorFor(provider, key) : null;
}
export const serviceAt = (path) => `${serviceUrl('API', 'http://127.0.0.1:9')}${path}`;
/** Asked of our server with the account's key where somebody is signed in, else as anybody asks. */
export async function asked(address, init) {
  const door = await accountDoor().catch(() => null);
  return door
    ? door.fetch(address, { ...init, headers: { ...init?.headers, authorization: 'Bearer {key}' }, redirect: 'error' })
    : fetch(address, init);
}
const CAREFUL = 8;
let allowed = null;
/** Said with the profile, too: the models whose pictures take no credits with the plan, `quality` where only in that one, and the name of the plan. */
let unlimited = [];
let plan = null;
/** What the plan opens is read anew as soon as it is another one: which models have a lock, and which quality of one comes first. */
async function planIs(now) {
  if (now === plan) return;
  const first = plan === null;
  plan = now;
  if (first) return;
  const { listProviders } = await import('../../packages/openfilm/studio/server/providers/index.mjs');
  await listProviders()
    .find((one) => one.id === ACCOUNT)
    ?.refresh?.({ force: true });
}
/** How many things may be made at once for this account, of all kinds together: our server says it with the profile (`atOnce`, by the plan). Until it has: a careful number. */
export const atOnce = () => allowed ?? CAREFUL;
/** What the account has now: { credits, balance (the website's other money, in cents), plan (its family) }; null: nobody is signed in, or nobody answers. */
export async function purse() {
  const door = await accountDoor();
  if (!door) {
    unlimited = [];
    plan = null;
    return null;
  }
  const said = await door
    .fetch(serviceAt('/api/desktop/profile'), {
      headers: { authorization: 'Bearer {key}' },
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  if (Number.isInteger(said?.atOnce) && said.atOnce > 0) allowed = said.atOnce;
  if (said) {
    unlimited = Array.isArray(said.unlimited) ? said.unlimited : [];
    await planIs(said.plan?.family ?? '').catch(() => {});
  }
  if (typeof said?.credits !== 'number') return null;
  return { credits: said.credits, balance: said.balance ?? null, plan: said.plan?.family ?? null };
}
/** The credits alone. */
export const balance = async () => (await purse())?.credits ?? null;
