/**
 * A second language of a story: every text a viewer meets, put in it by OpenFilm's translator, which is the person's own assistant (else the
 * service they have chosen). Line by line: what was changed since is known by its line and is the only thing asked for again, so the voices of
 * the other lines stay right. `.openfilm/tongues.json` keeps, by language, what each line was translated from, and how people are called there; of a
 * language that was taken out its words, too: when it comes back they are the same, and so its voices are.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from 'openfilm/plugin-server';
import { cloneJson, isSeen, linesOf, namesIn, undoOps } from './core.mjs';
import { published } from './pack/pack.mjs';

const NOTE = '.openfilm/tongues.json';
const A_TIME = 60;
const TEXTS = new Set(['title', 'synopsis', 'text', 'label', 'prompt', 'notice', 'summary', 'lockedText', 'by', 'message', 'answer']);
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
const ASIDE = /\s*(?:（([^（）]*)）|\(([^()]*)\))\s*$/;
const wide = (tag) => /^(zh|ja|ko)/i.test(tag);
const note = async (root) => {
  try {
    return JSON.parse(await readFile(join(root, NOTE), 'utf8'));
  } catch {
    return {};
  }
};
/** Every text a viewer meets, in the order of the story, by where it stands: { path, value }. */
export function textsIn(story) {
  const { series, episode, nodes } = published(story);
  const out = [];
  const look = (value, path) => {
    const name = path.at(-1);
    if (value === null || value === undefined || name === 'if' || name === 'do' || name === 'x') return;
    if (
      typeof name === 'string' &&
      TEXTS.has(name) &&
      (typeof value === 'string' || Object.values(value).every((one) => typeof one === 'string'))
    ) {
      out.push({ path, value });
      return;
    }
    if (typeof value === 'object')
      for (const [key, one] of Object.entries(value)) look(one, [...path, Array.isArray(value) ? Number(key) : key]);
  };
  look({ series, episode, nodes }, []);
  return out;
}
const rowsIn = (text, names) => linesOf(text ?? '', names);
const at = (thing, path) => path.reduce((one, key) => one?.[key], thing);

/** What of a language is there and what lacks: for each text its lines, each with its translation, null where there is none for these words. */
function standing(story, tag, known = {}, texts = {}) {
  const own = story.languages.default;
  return textsIn(story).flatMap(({ path, value }) => {
    const text = typeof value === 'string' ? value : value[own] ?? '';
    const rows = rowsIn(text, namesIn(story));
    if (!rows.length) return [];
    const here = rowsIn(typeof value === 'string' ? '' : value[tag]).map((row) => row.whole);
    const has = here.length ? here : texts[path.join('/')] ?? [];
    const from = known[path.join('/')];
    const by = from?.length === has.length ? new Map(has.map((one, n) => [from[n], one])) : null;
    const said = rows.map((row, n) => (by ? by.get(hash(row.whole)) ?? null : !from && has.length === rows.length ? has[n] : null)); // there before anybody kept count: as it is
    return [{ path, value, rows, said }];
  });
}
/** { own, tongues: [{ tag, lines, open, where }] }: how many lines each language still lacks, and in which scenes. */
export async function tonguesOf(root, story) {
  const kept = await note(root);
  const own = story.languages.default;
  const tags = [...new Set([...(story.languages.text ?? []), ...Object.keys(kept)])].filter(
    (tag) => tag !== own && (story.languages.text ?? []).includes(tag),
  );
  return {
    own,
    tongues: tags.map((tag) => {
      const all = standing(story, tag, kept[tag]?.from);
      const open = all.map((one) => ({ ...one, open: one.said.filter((line) => line === null).length })).filter((one) => one.open);
      return {
        tag,
        lines: all.reduce((sum, one) => sum + one.rows.length, 0),
        open: open.reduce((sum, one) => sum + one.open, 0),
        where: [...new Set(open.flatMap(({ path }) => (path[0] === 'nodes' ? [path[1]] : [])))],
      };
    }),
  };
}

const named = (name, tag) =>
  (wide(tag)
    ? name.trim()
    : name
        .replace(/[.,;:!?"“”()]/g, '')
        .replace(/(^|[\s-])(\p{Ll})/gu, (_all, before, sign) => before + sign.toUpperCase())
        .trim()
  ).slice(0, 24); // a name with a small word in it would be read as the beginning of a sentence (lines.ts)
/** A line as it is written in that language: who says it, how, the words; what is only seen in its brackets; and nothing that only looks like somebody speaking. */
function written(row, words, tag, who, how) {
  const clean = words.replace(/\s*\n\s*/g, ' ').trim();
  const comma = wide(tag) ? '，' : ', ';
  if (isSeen(row.whole)) {
    const seen = clean
      .replace(/^[（(]|[）)]$/g, '')
      .replace(/\s*[（(]([^（）()]*)[）)]/g, `${comma}$1`)
      .replace(/[（）()]/g, '');
    return wide(tag) ? `（${seen}）` : `(${seen})`;
  }
  if (!row.name) {
    const said = /^["“「]/.test(row.words) ? clean : clean.replace(/^["“「](.*)["”」]$/, '$1');
    return linesOf(said)[0]?.name ? said.replace(/\s*[:：]\s*/, comma) : said;
  }
  return wide(tag)
    ? `${who}${how ? `（${how}）` : ''}：${clean.replace(/^["“「](.*)["”」]$/, '$1')}`
    : `${who}${how ? ` (${how})` : ''}: ${clean.replace(/^["“](.*)["”]$/, '$1')}`;
}
/** Puts what lacks of a language into words. `ask(lines, tag)`: OpenFilm's translator. `storyNow()`: read again at the end, somebody may have written meanwhile. Gives the operations. */
export async function translate(root, storyNow, tag, { ask, signal, progress = () => {} }) {
  const story = await storyNow();
  const kept = (await note(root))[tag] ?? {};
  const names = { ...kept.names };
  const own = story.languages.default;
  const all = standing(story, tag, kept.from, kept.texts);
  const parts = (row) => {
    const how = ASIDE.exec(row.name);
    return { who: row.name.replace(ASIDE, '').trim(), how: how ? how[1] ?? how[2] : '' };
  };
  const open = all.flatMap(({ rows, said }) => rows.filter((_row, n) => said[n] === null));
  const hows = [...new Set(open.map((row) => parts(row).how).filter(Boolean))];
  const fresh = [...new Set(open.map((row) => parts(row).who).filter((who) => who && !names[who]))];
  const words = new Map();
  const lines = [...new Set(open.map((row) => row.words))];
  const count = fresh.length + hows.length + lines.length;
  let done = 0;
  const step = async (list) => {
    signal?.throwIfAborted();
    const said = await ask(list, tag);
    if (said.length !== list.length) throw new Error('The translation came back with other lines.');
    done += list.length;
    progress(done / count);
    return said;
  };
  if (fresh.length)
    (await step(fresh)).forEach((name, n) => {
      names[fresh[n]] = named(name, tag) || fresh[n];
    });
  if (hows.length) (await step(hows)).forEach((how, n) => words.set(`how ${hows[n]}`, how.replace(/[（）()]/g, '')));
  const people = Object.keys(names)
    .filter((name) => Array.from(name).length > 1)
    .sort((a, b) => b.length - a.length);
  const called = (text) => people.reduce((sum, name) => sum.replaceAll(name, names[name]), text); // the translator keeps names as they are: so each is called the same all through
  for (let n = 0; n < lines.length; n += A_TIME) {
    const part = lines.slice(n, n + A_TIME);
    (await step(part.map(called))).forEach((said, k) => words.set(part[k], said));
  }
  const now = await storyNow();
  const next = cloneJson(now);
  const from = {};
  const others = [...new Set([own, ...(now.languages.text ?? []), tag])];
  next.languages = { ...next.languages, text: others };
  // who speaks is called otherwise there, and is known by that name, too
  if (now.people)
    next.people = now.people.map((one) => {
      const called = typeof one.name === 'string' ? one.name : one.name[own];
      return names[called]
        ? { ...one, name: { ...(typeof one.name === 'string' ? { [own]: called } : one.name), [tag]: names[called] } }
        : one;
    });
  for (const { path, value, rows, said } of standing(now, tag, kept.from, kept.texts)) {
    const lines_ = rows.map((row, n) => {
      if (said[n] !== null) return said[n];
      const found = words.get(row.words);
      if (!found) return null;
      const { who, how } = parts(row);
      return path.at(-1) === 'text' && path.length === 3
        ? written(row, found, tag, names[who], how ? words.get(`how ${how}`) ?? '' : '')
        : found.trim();
    });
    if (lines_.includes(null)) {
      if (kept.from?.[path.join('/')]) from[path.join('/')] = kept.from[path.join('/')];
      continue;
    } // written meanwhile: the next time
    at(next, path.slice(0, -1))[path.at(-1)] = { ...(typeof value === 'string' ? { [own]: value } : value), [tag]: lines_.join('\n') };
    from[path.join('/')] = rows.map((row) => hash(row.whole));
  }
  await mkdir(join(root, '.openfilm'), { recursive: true });
  await writeAtomic(join(root, NOTE), `${JSON.stringify({ ...(await note(root)), [tag]: { from, names } }, null, 1)}\n`);
  return undoOps(next, now);
}
/** Before a language is taken out: its words are kept beside what they were made of. */
export async function keepWords(root, story, tag) {
  const all = await note(root);
  const texts = Object.fromEntries(
    textsIn(story).flatMap(({ path, value }) =>
      typeof value === 'object' && value[tag] ? [[path.join('/'), rowsIn(value[tag]).map((row) => row.whole)]] : [],
    ),
  );
  if (!Object.keys(texts).length) return;
  const from =
    all[tag]?.from ??
    Object.fromEntries(
      textsIn(story).flatMap(({ path, value }) => {
        const own = typeof value === 'object' ? rowsIn(value[story.languages.default]) : [];
        const key = path.join('/');
        return own.length && own.length === texts[key]?.length ? [[key, own.map((row) => hash(row.whole))]] : [];
      }),
    );
  await mkdir(join(root, '.openfilm'), { recursive: true });
  await writeAtomic(join(root, NOTE), `${JSON.stringify({ ...all, [tag]: { names: {}, ...all[tag], from, texts } }, null, 1)}\n`);
}
/** The story without a language: its texts, and which lines were spoken in it; the sound files stay where they are. */
export function without(story, tag) {
  const next = cloneJson(story);
  next.languages.text = (next.languages.text ?? []).filter((one) => one !== tag);
  if (next.languages.text.length < 2) delete next.languages.text;
  for (const { path, value } of textsIn(story))
    if (typeof value === 'object') {
      const { [tag]: _gone, ...rest } = value;
      at(next, path.slice(0, -1))[path.at(-1)] = rest;
    }
  for (const one of next.people ?? [])
    if (typeof one.name === 'object') {
      delete one.name[tag];
      const [only, ...more] = Object.values(one.name);
      if (!more.length) one.name = only;
    }
  for (const clip of Object.values(next.studio.clips))
    if (clip.voices?.[tag]) {
      delete clip.voices[tag];
      if (!Object.keys(clip.voices).length) delete clip.voices;
    }
  return undoOps(next, story);
}
