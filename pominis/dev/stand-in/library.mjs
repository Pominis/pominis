/**
 * A stand-in for OpenFilm's free library: a few things under the names of real ones, with sounds that are made here, served as openfilm.dev serves
 * its own. With a song somebody else has sent in, a room in which something happens, and a file that is no sound.
 */
import { createServer, request } from 'node:http';
import { names, published, serveCommunity, thing } from '../../../packages/openfilm/studio/fake-community.mjs';
import { mp3, music, noise } from './sounds.mjs';

const THINGS = [
  // pack, name, 中文, seconds, how lively, tags, more
  ['sounds-foley', 'Door knock', '敲门', 2, 3, ['door']],
  ['sounds-foley', 'Soft door knock', '轻轻敲门', 1.6, 1, ['door']],
  ['sounds-foley', 'Heavy door knock', '重重敲门', 2.4, 5, ['door'], { late: 0.7 }],
  ['sounds-foley', 'Door bell', '门铃', 2, 4, ['door']],
  ['sounds-foley', 'Tyres on gravel', '轮胎压过碎石', 3, 3, []],
  ['sounds-foley', 'Phone buzz', '手机震动', 1.2, 4, ['phone']],
  ['sounds-foley', 'Broken file', '坏的文件', 2, 3, [], { broken: true }],
  ['sounds-nature', 'Quiet room tone, footsteps', '安静的房间，有脚步', 12, 1, ['room'], { uneven: true }],
  ['sounds-nature', 'Quiet room tone', '安静的房间', 12, 1, ['room'], { loop: true }],
  ['sounds-nature', 'Quiet kitchen room tone', '安静的厨房', 2, 1, ['room']],
  ['sounds-nature', 'Distant street', '远处的街', 14, 2, ['street'], { loop: true }],
  ['music-film', 'Slow piano', '慢钢琴', 32, 1, ['piano', 'calm']],
  ['music-film', 'Slow uneasy piano', '不安的慢钢琴', 40, 2, ['piano']],
  ['music-film', 'Uneasy strings', '不安的弦乐', 30, 3, ['strings']],
  ['music-film', 'Piano sting', '钢琴一声', 4, 3, ['piano']],
];
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
async function bytesOf([, name, , seconds, , , more = {}], kind) {
  if (more.broken) return Buffer.from('#EXTM3U\nhttp://127.0.0.1:9/elsewhere.mp3\n');
  if (kind === 'music') return mp3(music(name, seconds), name);
  const raw = noise(name, seconds);
  const loud = more.loop || more.uneven ? 0.02 : 0.5;
  for (let at = 0; at + 1 < raw.length; at += 2) {
    const t = at / 48000;
    const step = more.uneven && t % 4 < 0.4 ? 20 : 1;
    raw.writeInt16LE(Math.round(Math.max(-32000, Math.min(32000, raw.readInt16LE(at) * loud * step * (t < (more.late ?? 0) ? 0 : 1)))), at);
  }
  return mp3(raw, name);
}
/** { url (as OPENFILM_COMMUNITY_LIBRARY_URL takes it), state (`down`: it does not answer), close }. */
export async function serveLibrary() {
  const packs = new Map();
  const add = (pack, by, name, zh, record, kind, bytes) => {
    const id = `${by}/${pack}`;
    if (!packs.has(id)) packs.set(id, { id, items: [] });
    packs
      .get(id)
      .items.push(
        thing(
          `${kind}/${slug(name)}`,
          { name: names(name, zh), about: `${name}, for the tests.`, by, ...record },
          { [`community-${kind}-${slug(name)}.mp3`]: bytes, [`waves/community-${kind}-${slug(name)}.png`]: `wave ${name}` },
        ),
      );
  };
  for (const one of THINGS) {
    const [pack, name, zh, seconds, energy, tags, more = {}] = one;
    const kind = pack.startsWith('music') ? 'music' : 'sound';
    add(
      pack,
      'openfilm',
      name,
      zh,
      { durationMs: seconds * 1000, energy, tags, ...(more.loop ? { loop: true } : {}) },
      kind,
      await bytesOf(one, kind),
    );
  }
  add(
    'songs',
    'somebody',
    'Slow piano door knock',
    '某人的歌',
    { durationMs: 31000, energy: 3, tags: ['piano'] },
    'music',
    await mp3(music('x', 4), 'x'),
  );
  add(
    'noises',
    'somebody',
    'Door knock again',
    '某人的敲门',
    { durationMs: 2000, energy: 3, tags: ['door'] },
    'sound',
    await mp3(noise('y', 2), 'y'),
  );
  const state = { pub: published([...packs.values()]), down: false };
  const { url, close } = await serveCommunity(state);
  return { url, state, close };
}
/** The same at a port one asks for: beside the stand-in for OpenRouter, for the demo and the walk. */
export async function libraryAt(port) {
  const { url } = await serveLibrary();
  const at = new URL(url);
  createServer((req, res) => {
    req.pipe(
      request({ host: at.hostname, port: at.port, path: req.url, method: req.method, headers: req.headers }, (from) => {
        res.writeHead(from.statusCode, from.headers);
        from.pipe(res);
      }),
    );
  }).listen(port, '127.0.0.1', () => console.log(`stand-in for the free library: http://127.0.0.1:${port}/v1`));
}
