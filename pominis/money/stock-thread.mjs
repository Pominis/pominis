/**
 * The free library, searched and fetched for stock.mjs in a thread of its own: OpenFilm's search reads its 9,000 things into a table first,
 * which takes a few seconds and would hold the Studio up. What leaves is what leaves from OpenFilm's own window: the words, for its list of
 * what is meant, and the addresses of files (../web/quiet.mjs, which stands before this thread, too).
 */
import { parentPort } from 'node:worker_threads';
import { asks } from '../web/quiet.mjs';

asks();
const search = import('../../packages/openfilm/src/library-search.mjs');
const library = import('../../packages/openfilm/studio/server/library.mjs');
const terms = import('../../packages/openfilm/src/library-words.mjs');
/**
 * Only what OpenFilm has made itself, and what its maker has put there with the address where it was found as CC0. What others have sent in says
 * CC0, too, and a known singer's song from YouTube is among it (seen on 2026-12-23). Somebody can take those in OpenFilm's own window.
 */
const OWN = new Set(['openfilm', 'riverisbuilding']);
const LONG = { music: 20, bed: 8 };
const DEEP = 40;
const NAMED = /^(?:music|sound)\/[\w-]+$/;
const plain = (item, share) => ({
  cid: item.cid,
  place: item.id,
  name: { en: item.name.en, zh: item.name['zh-CN'] ?? item.name.en },
  by: item.by,
  license: item.license ?? 'CC0-1.0',
  group: item.group,
  ...(item.credit ? { credit: item.credit } : {}),
  ...(item.source?.url ? { from: item.source.url } : {}),
  seconds: Math.round((item.durationMs ?? 0) / 100) / 10,
  ...(item.energy ? { lively: item.energy } : {}),
  ...(item.bpm ? { bpm: item.bpm } : {}),
  ...(item.loop ? { loop: true } : {}),
  tags: (item.tags ?? []).slice(0, 6),
  share,
});
const SMALL = new Set(['a', 'an', 'the', 'on', 'in', 'of', 'to', 'and', 'with', 'at', 'into', 'from', 'by', 'for']);
/** How well a thing's own name says what was asked for, first by the words it has, then by how few others it has: "Applause" before "Rose drop, stage applause". */
async function named(words, name) {
  const { wordsOf } = await terms;
  const list = (text) => [...new Set(wordsOf(text).filter((one) => !SMALL.has(one)))];
  const asked = list(words);
  const has = list(name);
  const both = asked.filter((one) => has.includes(one)).length;
  return Math.round((both / Math.max(1, asked.length)) * 4) * 10 - Math.min(6, has.length - both);
}
/**
 * What has at least half of the words, those first whose name says them, else in the library's own order. `kind`: music, sfx or bed; null: the
 * library cannot be read now.
 */
async function find({ kind, words, seconds, most }) {
  const { fitOf, searchLibrary } = await search;
  const { libraryIndex, refreshCommunity } = await library;
  await refreshCommunity();
  if (!libraryIndex().items.some((one) => one.cat === 'sound')) return null;
  /* somebody has picked this very thing (plugins/story/given.mjs): nothing is searched for */
  const picked = NAMED.test(words) && libraryIndex().items.find((one) => one.cid === words);
  if (picked) return [plain(picked, 1)];
  const { found } = await searchLibrary(kind === 'music' ? 'music' : 'sound', words, {
    limit: DEEP,
    ...(kind === 'music' ? { duration: Math.min(30, seconds || 30) } : {}),
  });
  const fits = found
    .filter(({ item }) => OWN.has(item.by) && (item.durationMs ?? 0) >= (LONG[kind] ?? 0) * 1000)
    .map(({ item }) => {
      const { has, lacks } = fitOf(item, words);
      return plain(item, has.length / Math.max(1, has.length + lacks.length));
    })
    .filter((one) => one.share >= 0.5);
  const rows = await Promise.all(fits.map(async (one, n) => ({ one, n, by: await named(words, one.name.en) })));
  const seen = new Set(); // the same name again is as good as the same sound: another one is to be heard
  return rows
    .sort((a, b) => b.by - a.by || b.one.share - a.one.share || a.n - b.n)
    .map(({ one }) => one)
    .filter((one) => {
      const again = seen.has(one.name.en.toLowerCase());
      seen.add(one.name.en.toLowerCase());
      return kind === 'bed' || !again;
    })
    .slice(0, most);
}
/** Its file on this computer, or null. */
const fetched = async ({ place }) => (await library).libraryFileFetched(place);
parentPort.on('message', async ({ id, what, ...more }) => {
  try {
    parentPort.postMessage({ id, said: await { find, fetched }[what](more) });
  } catch (error) {
    parentPort.postMessage({ id, error: error.message });
  }
});
