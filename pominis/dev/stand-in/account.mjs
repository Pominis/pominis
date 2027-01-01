/**
 * Our own service, as far as pictures and voices need it (be: /v1/media): whoever orders gives a number, and a number is one order however often it is
 * said. What was made is fetched by it. Nothing is paid here; `orders` is what would have been.
 */
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { GEMINI } from '../../money/openrouter-sound.mjs';
import { mp3, speech } from './sounds.mjs';

const FOLDER = { image: 'assets/image', tts: 'assets/audio/vo' };
/** A picture as good as any: 90 × 160 with its number in its colour. */
const picture = (n) =>
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=c=0x${((n * 2654435) % 0xffffff).toString(16).padStart(6, '0')}:s=90x160`, '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-']).stdout; // prettier-ignore
const VOICES = Object.entries(GEMINI).map(([name, { gender, word }]) => ({
  voiceId: name,
  name,
  language: null,
  gender,
  description: word,
}));
const MODELS = {
  image: [{ id: 'openrouter/google/gemini-nano-banana-2.1', name: 'Nano Banana', spec: { refs: 3 } }],
  tts: [{ id: 'openrouter/google/gemini-3.8-flash-tts', name: 'Gemini TTS' }],
};
const PRICES = {
  image: { 'google/gemini-nano-banana-2.1': { picture: { credits: 5, usd: 0.04 } } },
  tts: { 'google/gemini-3.8-flash-tts': { second: { credits: 0.1, usd: 0.0004 } } },
};
/**
 * `how` may be changed at any time: `hold`: everything is still being made; `time`: how long each takes, in ms; `cut(n)`: so many answers about the
 * n-th order break off in the middle; `purse`: so many credits are left, null: as many as it takes; `places`: so many pictures at once by the plan, null: as
 * many as come. `free`: the plan has them without credits: one beyond the places is not refused, it begins when it is asked after again and there is one;
 * `apart`: held back, each begins so many ms after the one before it. `most`: how many there were at once, and how often it was too many.
 */
export async function accountStandIn() {
  const usual = { hold: false, time: 0, cut: () => 0, purse: null, places: null, free: false, apart: 0 };
  const how = { ...usual };
  const most = { now: 0, refused: 0 };
  let last = 0;
  const orders = [];
  const runs = new Map();
  const going = () => [...runs.values()].filter((one) => one.verb === 'image' && Date.now() < one.due).length;
  const begin = (run) => {
    last = Date.now();
    run.due = last + how.time;
    if (run.verb === 'image') most.now = Math.max(most.now, going());
  };
  /** One without credits that has not begun: it does, or what is said of it (be: interface/studio/media.ts `turn`). Null: it has. */
  const waits = (run) => {
    if (run.due) return null;
    if (how.places && going() >= how.places) return { status: 'running' };
    const before = [...runs.values()].filter((one) => !one.due && one.n < run.n).length;
    const begins = last + how.apart * (before + 1);
    if (how.apart && begins > Date.now()) return { status: 'running', queued: { begins, credits: 5 } };
    begin(run);
    return null;
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const part of req) body += part;
    const json = (status, value) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (url.pathname === '/v1/media/models') return json(200, { models: MODELS });
    if (url.pathname === '/v1/media/prices') return json(200, PRICES);
    if (url.pathname === '/v1/media/ack') return json(200, {});
    if (url.pathname === '/api/desktop/profile' && how.places)
      return json(200, {
        credits: 1000,
        atOnce: how.places,
        ...(how.free ? { plan: { family: 'starter' }, unlimited: [{ model: MODELS.image[0].id }] } : {}),
      });
    if (url.pathname !== '/v1/media/run') return json(404, {});
    const key = req.headers['idempotency-key'] ?? url.searchParams.get('key');
    if (req.method === 'POST' && !runs.has(key)) {
      const { verb, args } = JSON.parse(body);
      if (verb === 'voice') return json(200, { files: [], index: [], receipt: { provider: 'openrouter', voices: VOICES } }); // asked for nothing, and answered as our service does
      const takes = verb === 'tts' ? 1 : 5;
      const free = how.free && verb === 'image';
      if (verb === 'image' && !free && how.places && going() >= how.places) {
        most.refused += 1;
        return json(429, { error: 'too_many', message: 'Too much at once.' });
      }
      if (!free && how.purse !== null && how.purse < takes)
        return json(402, { error: { code: 'insufficient_credits', message: 'Not enough credits.' } });
      if (!free && how.purse !== null) how.purse -= takes;
      orders.push({ key, verb, words: args.text ?? args.prompt, voice: args.voice, out: args.out });
      runs.set(key, { verb, args, free, n: orders.length, due: 0, cut: how.cut(orders.length), made: null });
      if (!free) begin(runs.get(key));
    }
    const run = runs.get(key);
    if (!run) return json(404, { error: 'no such run' });
    const stands = waits(run);
    if (stands) return json(202, stands);
    if (how.hold || Date.now() < run.due) return json(202, { status: 'running' });
    run.made ??= run.verb === 'tts' ? await mp3(speech(run.args.text, run.args.voice ?? 'Kore'), run.args.text) : picture(run.n);
    const answer = JSON.stringify({
      call_id: key,
      files: [{ path: `${FOLDER[run.verb]}/${run.args.out}.${run.verb === 'tts' ? 'mp3' : 'png'}`, base64: run.made.toString('base64') }],
      receipt: { credits: run.free ? 0 : run.verb === 'tts' ? 1 : 5 },
    });
    if (run.cut > 0) {
      run.cut -= 1;
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(answer) });
      res.write(answer.slice(0, 60));
      return setTimeout(() => res.destroy(), 20);
    }
    return res.writeHead(200, { 'content-type': 'application/json' }).end(answer);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    how,
    most,
    orders,
    env: { OPENFILM_API_KEY: 'ofk_a-stand-in', POMINIS_SERVICE: `http://127.0.0.1:${server.address().port}` },
    fresh() {
      Object.assign(how, usual);
      Object.assign(most, { now: 0, refused: 0 });
      this.never();
    },
    /** What was ordered never arrived: the line was cut before. */
    never() {
      orders.length = 0;
      runs.clear();
    },
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
