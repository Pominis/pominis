/**
 * A STAND-IN for OpenRouter and for ElevenLabs, for trying things and for tests: no model, no network, no money. It answers what OpenFilm's OpenRouter
 * service asks (prices, a picture, a video) and writes down everything it would have billed.
 *
 *   node pominis/dev/stand-in/openrouter.mjs <port> [folder]     bills in <folder>/bills.jsonl
 *   POST /control { "next": ["401", "402", "429", "400", "403", "500", "cut", "hang", "empty", "slow:4000"], "price": 0.06 }     how it answers the next ones ("403": flagged by moderation, "403-key": a disabled key, "403-no": forbidden and no word why; "full": a 402 for what is under way, with money there)
 *
 *   And for a whole story, as a real service behaves: "time": [6000, 20000] a picture takes so long; "limit": 5 at once, more are 429; "rates":
 *   { "400": 0.04, "500": 0.02, "wrong": 0.05 } so often it refuses, breaks down after billing, or draws somebody else; "seed": the same luck again.
 *   "over": 0.08  what it says it has billed for one, whatever its list says
 *   "never": "words"  a picture whose prompt has these words is refused each time, with "no": "403" in that way
 *   "plain": true  every picture is the same small one, for tests that are about something else
 *   "film": "path"  every video is this file; else one with words in quotation marks in its prompt has somebody hum them from 0.6 s on
 *   "writer": { "slow": 2000 }  how long that model thinks about each answer (writer.mjs)
 *   "poor": true  the account has no credit for the model that writes; GET /written: what that model was asked
 *   For voices, music and sounds the same, apart from the pictures: "voices": { "next": ["500", "cut", "429", "401", "402", "plan", "silent", "short", "slow", "late"],
 *   "time": [300, 900], "limit": 5, "rates": { "cut": 0.03 } }; "history": false  ElevenLabs does not say what it has made; "voices": { "zero": true }  music says it has cost 0, as Lyria did
 *
 * A new picture is drawn from its words and its references (painter.mjs). One drawn again comes back as the first reference, darker when the wish says so, else a little brighter; a video as a slow move into its first frame.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { paint } from './painter.mjs';
import { answer, writes } from './writer.mjs';
import { lasts, mp3, music, noise, speech, twice } from './sounds.mjs';

export function standIn({
  port = 0,
  folder = null,
  key = 'stand-in-key',
  bills = [],
  said: said_ = [] /* what it has made of voices, as it says itself */,
} = {}) {
  const jobs = new Map();
  let next = [];
  let price = 0.03;
  let prices = {}; // by model, where one asks something else
  let own = false; // behind OpenRouter stands the person's own key of the maker: it asks 0 and says what the maker bills
  const usageOf = (cost) => (own ? { cost: 0, is_byok: true, cost_details: { upstream_inference_cost: cost } } : { cost });
  let like = { time: null, limit: 0, rates: {}, never: '', jpeg: false };
  let luck = 7;
  let drawing = 0;
  let most = 0;
  let asked = 0;
  let heard = { next: [], time: null, limit: 0, rates: {} };
  let speaking = 0;
  let loudest = 0;
  let history = true;
  let plain = null;
  const written = [];
  let poor = false;
  const chance = () => {
    luck = (luck * 48271) % 2147483647;
    return luck / 2147483647;
  }; // the same each time
  const set = (value) => {
    if (value.next) next = value.next;
    if (value.price) price = value.price;
    if (value.prices) prices = value.prices;
    if (value.own !== undefined) own = value.own;
    if (value.seed) luck = value.seed;
    for (const name of ['time', 'limit', 'rates', 'never', 'no', 'over', 'plain', 'film', 'jpeg'])
      if (name in value) like = { ...like, [name]: value[name] };
    if (value.most === 0) most = 0;
    if (value.voices) heard = { ...heard, ...value.voices, next: value.voices.next ?? heard.next };
    if ('history' in value) history = value.history;
    if ('poor' in value) poor = value.poor;
    if (value.writer) writes(value.writer);
    if (value.loudest === 0) loudest = 0;
  };
  const bill = (row) => {
    bills.push(row);
    if (folder) {
      mkdirSync(folder, { recursive: true });
      appendFileSync(join(folder, 'bills.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`);
    }
  };
  const ffmpeg = (args) =>
    new Promise((done, fail) => {
      const run = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
      let said = '';
      run.stderr.on('data', (d) => {
        said += d;
      });
      run.on('error', fail);
      run.on('close', (code) => (code ? fail(new Error(said)) : done()));
    });
  /** `said`: a sound that begins 0.6 s after the picture, and silence after it. */
  const drawn = async (reference, filter, out, more = [], said = null) => {
    const dir = mkdtempSync(join(tmpdir(), 'stand-in-'));
    const from = join(dir, 'in');
    const to = join(dir, out);
    try {
      writeFileSync(from, Buffer.from(reference.split(',')[1], 'base64'));
      if (said) writeFileSync(join(dir, 'said.pcm'), said);
      await ffmpeg([
        ...more,
        '-i',
        from,
        ...(said ? ['-f', 's16le', '-ar', '24000', '-ac', '1', '-i', join(dir, 'said.pcm'), '-af', 'adelay=600,apad'] : []),
        '-vf',
        filter,
        ...(out.endsWith('.mp4')
          ? ['-t', String(filter.match(/d=(\d+)/)?.[1] / 24), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast']
          : ['-frames:v', '1']),
        to,
      ]);
      return readFileSync(to);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://stand-in');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const reply = (status, value) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    try {
      if (url.pathname === '/control') {
        set(body);
        return reply(200, { bills: bills.length, next, price, ...like, most });
      }
      if (url.pathname === '/bills') return reply(200, bills);
      if (url.pathname === '/written') return reply(200, written);
      // a key that is tried, and a model that writes for OpenFilm's own assistant (writer.mjs)
      if (url.pathname === '/api/v1/key')
        return req.headers.authorization === `Bearer ${key}`
          ? reply(200, { data: { label: 'stand-in', limit: null, limit_remaining: null, usage: 0 } })
          : reply(401, { error: { message: 'No auth credentials found' } });
      if (url.pathname === '/api/v1/chat/completions' && /^(anthropic|google\/gemini|deepseek)\b/.test(body.model ?? '')) {
        if (req.headers.authorization !== `Bearer ${key}`) return reply(401, { error: { message: 'No auth credentials found' } });
        if (poor) return reply(402, { error: { message: 'Insufficient credits. Add more using https://openrouter.ai/settings/credits' } });
        written.push({
          model: body.model,
          tools: body.tools?.length ?? 0,
          messages: body.messages.length,
          cached: JSON.stringify(body).includes('"cache_control"'),
        });
        return void (await answer(body, res));
      }
      const listed = /^\/api\/v1\/images\/models\/(.+)\/endpoints$/.exec(url.pathname);
      if (listed)
        return reply(200, {
          data: {
            id: decodeURIComponent(listed[1]),
            endpoints: /nano-banana/.test(listed[1])
              ? [{ pricing: [{ billable: 'output_image', unit: 'token', cost_usd: String(price / 1120) }] }]
              : [{ pricing: [] }],
          },
        });
      if (url.pathname === '/api/v1/videos/models')
        return reply(200, {
          data: [
            { id: 'bytedance/seedance-2.0-fast', pricing_skus: { duration_seconds_with_audio_720p: '0.121' } },
            { id: 'google/gemini-omni-1.2-flash', pricing_skus: { duration_seconds_with_audio_720p: '0.0695' } },
            { id: 'heygen/heygen-video-1', pricing_skus: { duration_seconds_768p: '0.035', reference_duration_seconds_768p: '0.05' } },
          ],
        });
      // voices, music and sounds, of both services
      const said = /^\/v1\/text-to-speech\/([^/]+)\/with-timestamps$/.exec(url.pathname);
      const eleven = url.pathname.startsWith('/v1/') || url.pathname.startsWith('/v2/');
      const chat = url.pathname === '/api/v1/chat/completions';
      if (eleven && req.headers['xi-api-key'] !== key) return reply(401, { detail: { message: 'Invalid API key' } });
      if (url.pathname === '/v2/voices')
        return reply(200, {
          voices: [
            {
              voice_id: 'EXAVITQu4vr4xnSDxMaL',
              name: 'Sarah',
              labels: { gender: 'female', age: 'young', language: 'en' },
              description: 'Mature, reassuring, confident',
            },
          ],
          has_more: false,
        });
      const kept = /^\/v1\/history(?:\/([^/]+)\/audio)?$/.exec(url.pathname);
      if (kept) {
        if (!history) return reply(401, { detail: { message: 'missing permission speech_history_read' } });
        if (!kept[1])
          return reply(200, {
            history: said_
              .filter((one) => one.voice_id === url.searchParams.get('voice_id'))
              .map(({ bytes: _, ...one }) => one)
              .reverse(),
          });
        const one = said_.find((other) => other.history_item_id === kept[1]);
        res.writeHead(200, { 'content-type': 'audio/mpeg' });
        return res.end(one.bytes);
      }
      if (said || chat || ['/api/v1/audio/speech', '/v1/sound-generation', '/v1/music'].includes(url.pathname)) {
        if (!eleven && req.headers.authorization !== `Bearer ${key}`)
          return reply(401, { error: { message: 'No auth credentials found' } });
        const effect = /seed-audio/.test(body.model ?? ''); // it is told in its prompt how long it is to be, and makes a second more
        const kind = effect
          ? 'sound'
          : said || url.pathname.endsWith('/speech')
          ? 'voice'
          : url.pathname === '/v1/sound-generation'
          ? 'sound'
          : 'music';
        const no = (status, message, more = {}) =>
          reply(status, eleven ? { detail: { message, ...more } } : { error: { message, ...more } });
        let how = heard.next.shift() ?? 'ok';
        if (how === 'ok') {
          let at = chance();
          for (const [one, rate] of Object.entries(heard.rates ?? {})) {
            at -= rate;
            if (at < 0) {
              how = one;
              break;
            }
          }
          if (heard.limit && speaking >= heard.limit) how = '429';
        }
        if (how === 'plan') return no(402, 'Free users cannot use library voices via the API.', { status: 'paid_plan_required' });
        if (/^4\d\d$/.test(how))
          return no(
            Number(how),
            { 401: 'Invalid API key', 402: 'Insufficient credits', 429: 'Rate limit exceeded: too many concurrent requests' }[how] ??
              'Refused',
          );
        const words = kind === 'voice' ? body.text ?? body.input : body.prompt ?? body.text ?? body.input ?? body.messages?.[0]?.content;
        const voice = said?.[1] ?? body.voice;
        const spoken = String(words).replace(/^\s*\[[^\]]*\]\s*/, '');
        const seconds =
          kind === 'music'
            ? (body.music_length_ms ?? 30000) / 1000
            : effect
            ? Number(/Total duration: ([\d.]+)/.exec(body.input)?.[1] ?? 9) + 1
            : body.duration_seconds ?? 2;
        const cost = eleven ? 0.0001 * (kind === 'voice' ? words.length : seconds * 10) : kind === 'music' ? 0.04 : null;
        speaking += 1;
        loudest = Math.max(loudest, speaking);
        try {
          const raw =
            kind === 'voice'
              ? speech(spoken, voice, how)
              : how === 'silent'
              ? Buffer.alloc(48000 * seconds)
              : (kind === 'music' ? music : noise)(words, seconds);
          const row = {
            kind,
            model: body.model_id ?? body.model,
            prompt: words,
            ...(voice ? { voice } : {}),
            ...(body.instructions ? { how_: body.instructions } : {}),
            cost: cost ?? (raw.length / 48000) * (effect ? 0.0025 : 0.000225),
            how,
            ...(eleven ? {} : { id: `gen-${bills.length + 1}-${kind}` }),
          };
          if (how !== 'lost') bill(row); // lost: the service was never reached by it, and nobody knows
          const bytes = eleven && how !== 'lost' ? await mp3(raw, voice ? `${voice}|${words}` : words) : null;
          if (eleven && kind === 'voice' && how !== 'lost')
            said_.push({
              history_item_id: `item-${said_.length + 1}`,
              voice_id: voice,
              text: words,
              date_unix: Math.floor(Date.now() / 1000),
              source: 'TTS',
              bytes,
            });
          if (heard.time)
            await new Promise((done) =>
              setTimeout(done, (heard.time[0] + chance() * (heard.time[1] - heard.time[0])) * (kind === 'music' ? 4 : 1)),
            );
          if (how === '500') return no(500, 'Internal error');
          if (how === 'cut' || how === 'lost') return void res.destroy();
          if (said) return reply(200, { audio_base64: bytes.toString('base64') });
          if (kind === 'voice' || effect) {
            res.writeHead(200, { 'content-type': `audio/pcm;rate=24000${effect ? ';channels=2' : ''}`, 'x-generation-id': row.id });
            return res.end(effect ? twice(raw) : raw);
          }
          if (!chat) {
            res.writeHead(200, { 'content-type': 'audio/mpeg' });
            return res.end(bytes);
          }
          const sound = (await mp3(raw, words)).toString('base64');
          res.writeHead(200, { 'content-type': 'text/event-stream', 'x-generation-id': row.id });
          for (let at = 0; at < sound.length; at += 40000)
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { audio: { data: sound.slice(at, at + 40000) } } }] })}\n\n`);
          return res.end(`data: ${JSON.stringify({ choices: [], usage: { cost: heard.zero ? 0 : cost } })}\n\ndata: [DONE]\n\n`);
        } finally {
          speaking -= 1;
        }
      }
      // what is said in a recording: it understands nothing, and hears a word of this sentence every half second
      if (url.pathname === '/api/v1/audio/transcriptions') {
        if (req.headers.authorization !== `Bearer ${key}`) return reply(401, { error: { message: 'No auth credentials found' } });
        const how = heard.next.shift();
        if (/^[45]\d\d$/.test(how ?? '')) return reply(Number(how), { error: { message: 'Refused' } });
        const seconds = await lasts(Buffer.from(body.input_audio?.data ?? '', 'base64')).catch(() => 0);
        if (!seconds) return reply(400, { error: { message: 'The audio could not be read' } });
        const sentence = 'The door was open when she came home , and nobody had lit the lamp .'.split(' ');
        const words = Array.from({ length: Math.max(0, Math.floor((seconds - 1.2) * 2)) }, (_, n) => ({
          word: sentence[n % sentence.length],
          start: n / 2 + 0.2,
          end: n / 2 + 0.6,
        })).filter(() => how !== 'silent');
        const cost = (seconds * 0.2) / 3600;
        bill({ kind: 'heard', model: body.model, seconds, format: body.input_audio.format, provider: body.provider, cost });
        return reply(200, {
          text: words
            .map(({ word }) => word)
            .join(' ')
            .replace(/ (?=[,.])/g, ''),
          language: 'en',
          duration: seconds,
          ...(body.timestamp_granularities ? { words } : {}),
          usage: { seconds, cost },
        });
      }
      if (url.pathname === '/api/v1/generation') {
        const one = bills.find((other) => other.id === url.searchParams.get('id'));
        return one
          ? reply(200, { data: { id: one.id, total_cost: heard.zero && one.kind === 'music' ? 0 : one.cost } })
          : reply(404, { error: { message: 'Generation not found' } });
      }
      const priced = /^\/api\/v1\/models\/(.+)\/endpoints$/.exec(url.pathname);
      if (priced)
        return reply(200, {
          data: {
            id: decodeURIComponent(priced[1]),
            endpoints: [
              {
                pricing: /tts/.test(priced[1])
                  ? { prompt: '0.0000005', completion: '0.000009', request: '0' }
                  : { prompt: '0', completion: '0', request: '0.04' },
              },
            ],
          },
        });
      if (req.headers.authorization !== `Bearer ${key}`) return reply(401, { error: { message: 'No auth credentials found' } });
      if (req.method === 'POST' && ['/api/v1/images', '/api/v1/videos'].includes(url.pathname)) {
        const kind = url.pathname.endsWith('images') ? 'image' : 'video';
        const refused = kind === 'image' && Boolean(like.never) && body.prompt.includes(like.never);
        asked += 1;
        let how = refused ? like.no ?? '400' : next.shift() ?? 'ok';
        let wrong = how === 'wrong'; // what is refused each time catches no break-down that is meant for another
        if (kind === 'image' && how === 'ok') {
          let at = chance();
          for (const [one, rate] of Object.entries(like.rates)) {
            at -= rate;
            if (at < 0) {
              if (one === 'wrong') wrong = true;
              else how = one;
              break;
            }
          }
          if (like.limit && drawing >= like.limit) how = '429';
        }
        if (how.startsWith('403'))
          return reply(403, {
            error: {
              code: 403,
              ...(how === '403'
                ? {
                    message: 'Your input was flagged by moderation',
                    metadata: { reasons: ['violence'], flagged_input: String(body.prompt).slice(0, 40), provider_name: 'OpenAI' },
                  }
                : { message: how === '403-key' ? 'This API key has been disabled' : 'Forbidden' }),
            },
          });
        if (how === 'full') {
          res.setHeader('retry-after', '1');
          return reply(402, {
            error: {
              code: 402,
              message: 'This request would exceed your available credits given your current in-flight requests.',
              metadata: { reason: 'in_flight_budget_exhausted', limit_source: 'openrouter_in_flight_budget' },
            },
          });
        }
        if (/^4\d\d$/.test(how))
          return reply(Number(how), {
            error: {
              message: { 402: 'Insufficient credits', 429: 'Rate limit exceeded', 400: 'The prompt was refused' }[how] ?? 'Refused',
            },
          });
        const cost = kind === 'image' ? prices[body.model] ?? price : 0.05 * body.duration;
        const row = {
          kind,
          model: body.model,
          prompt: body.prompt,
          cost,
          how,
          ...(body.quality ? { quality: body.quality } : {}),
          references: (body.input_references ?? body.frame_images ?? []).length,
          bytes: chunks.reduce((sum, one) => sum + one.length, 0),
          drawnFrom: (body.input_references ?? []).flatMap(({ image_url: one }) =>
            one ? createHash('sha256').update(one.url.split(',')[1]).digest('hex').slice(0, 12) : [],
          ),
          ...(wrong ? { wrong } : {}),
        };
        bill(row);
        if (how === '500') return reply(500, { error: { message: 'Internal error' } });
        if (how === 'cut') return void res.destroy();
        if (how === 'hang') return; // taken and paid, and never an answer
        if (how.startsWith('slow:')) await new Promise((done) => setTimeout(done, Number(how.slice(5))));
        if (kind === 'image') {
          if (how === 'empty') return reply(200, { data: [], usage: { cost } });
          drawing += 1;
          most = Math.max(most, drawing);
          try {
            if (like.time) await new Promise((done) => setTimeout(done, like.time[0] + chance() * (like.time[1] - like.time[0])));
            if (like.plain)
              return reply(200, {
                data: [
                  {
                    b64_json: (plain ??= readFileSync(join(import.meta.dirname, 'art/place-street.png'))).toString('base64'),
                    media_type: 'image/png',
                  },
                ],
                usage: usageOf(like.over || cost),
              });
            if (!/^(照着第一张参考图重画|Draw the first reference picture again)/.test(body.prompt)) {
              const png = await paint({
                prompt: body.prompt,
                references: (body.input_references ?? []).map((one) => one.image_url.url),
                ratio: body.aspect_ratio,
                wrong,
              });
              const jpeg = like.jpeg && (await drawn(`,${png.toString('base64')}`, 'scale=1440:-2', 'out.jpg')); // as some makers send it
              return reply(200, {
                data: [{ b64_json: (jpeg || png).toString('base64'), media_type: jpeg ? 'image/jpeg' : 'image/png' }],
                usage: usageOf(like.over || cost),
              });
            }
          } finally {
            drawing -= 1;
          }
          const png = await drawn(
            body.input_references[0].image_url.url,
            /暗|dark/i.test(body.prompt.split(/只改这一点：|only this: /)[1] ?? '')
              ? 'eq=brightness=-0.16:saturation=0.8'
              : 'eq=brightness=0.1:saturation=1.1',
            'out.png',
          );
          return reply(200, { data: [{ b64_json: png.toString('base64'), media_type: 'image/png' }], usage: usageOf(cost) });
        }
        const id = `job-${jobs.size + 1}`;
        jobs.set(id, { asked: 0, body, cost });
        return reply(202, { id, polling_url: `http://127.0.0.1:${server.address().port}/api/v1/videos/${id}`, status: 'pending' });
      }
      const job = /^\/api\/v1\/videos\/([\w-]+)(\/content)?$/.exec(url.pathname);
      const mine = job && jobs.get(job[1]);
      if (mine && job[2]) {
        const { prompt, duration, frame_images: frames = [], input_references: references = [] } = mine.body;
        const words = /["“「]([^"”」]+)/.exec(prompt)?.[1];
        const mp4 = like.film
          ? readFileSync(like.film)
          : await drawn(
              /* made from words alone: a street */ (frames[0] ?? references.find((one) => one.image_url))?.image_url.url ??
                `data:image/png;base64,${readFileSync(join(import.meta.dirname, 'art/place-street.png')).toString('base64')}`,
              `zoompan=z='1+${(0.0011 + 0.0001 * (Number(job[1].slice(4)) % 7)).toFixed(4)}*on':d=${duration * 24}:s=540x960:fps=24`,
              'out.mp4',
              [],
              words && speech(words, 'Zephyr'),
            );
        res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': mp4.length });
        return res.end(mp4);
      }
      if (mine) {
        mine.asked += 1;
        return reply(200, {
          id: job[1],
          status: mine.asked > 1 ? 'completed' : 'in_progress',
          unsigned_urls: [`http://127.0.0.1:${server.address().port}/api/v1/videos/${job[1]}/content?index=0`],
          usage: { cost: mine.cost },
        });
      }
      reply(404, { error: { message: `no such address: ${url.pathname}` } });
    } catch (error) {
      reply(500, { error: { message: String(error.message) } });
    }
  });
  return new Promise((done) =>
    server.listen(port, '127.0.0.1', () =>
      done({
        port: server.address().port,
        bills,
        said: said_,
        control: set,
        most: () => most,
        asked: () => asked,
        loudest: () => loudest,
        close: () => {
          server.closeAllConnections();
          server.close();
        },
      }),
    ),
  );
}
if (process.argv[1]?.endsWith('stand-in/openrouter.mjs')) {
  const one = await standIn({ port: Number(process.argv[2]), folder: process.argv[3] });
  one.control({
    price: 0.0336,
    prices: { 'meta/muse-image-2': 0.01 } /* as ../../money/prices.mjs has measured it: what the demo takes is what it said */,
    time: [1500, 4000],
    voices: { time: [300, 1200] },
  });
  console.log(`stand-in for OpenRouter: http://127.0.0.1:${one.port}`);
  const { libraryAt } = await import('./library.mjs');
  await libraryAt(one.port + 1);
}
