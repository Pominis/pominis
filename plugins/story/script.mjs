/**
 * A script the person brings: pasted, or a file (.txt, .md, .docx, .fountain, .fdx; with choices of its own .twee, .ink,
 * .yarn, .rpy and what Twine publishes as .html). The whole of it is kept in the project as plain text,
 * `story/script.txt`, with its line numbers; the assistant reads it from there (`pominis story script`), so it is as long as it is. What
 * people say in it is counted, and what of that stands nowhere in the story is named (plan.mjs): it is the person who decides what goes.
 */
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeAtomic } from 'openfilm/plugin-server';
import { linesOf, readingSeconds } from './core.mjs';

export const SCRIPT = 'story/script.txt';
export const MOST = 4 << 20;
export class ScriptError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// ---------------------------------------------------------------- reading a file

/** UTF-8, UTF-16 with its mark, and the Chinese encodings of older files. */
function decoded(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gb18030').decode(bytes);
  }
}
const entity = (text) =>
  text.replace(/&(?:lt|gt|quot|apos|amp|#(\d{1,6})|#x([0-9a-f]{1,5}));/gi, (all, dec, hex) =>
    dec || hex
      ? String.fromCodePoint(Number.parseInt(dec ?? hex, dec ? 10 : 16))
      : { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' }[all.toLowerCase()],
  );
/** Final Draft: its paragraphs as a screenplay in plain text. */
const finalDraft = (xml) =>
  [...xml.replace(/<TitlePage[\s\S]*?<\/TitlePage>/g, '').matchAll(/<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph>/g)]
    .map(([, head, body]) => {
      const type = /Type="([^"]*)"/.exec(head)?.[1] ?? '';
      const words = entity([...body.matchAll(/<Text\b[^>]*>([\s\S]*?)<\/Text>/g)].map((one) => one[1]).join('')).trim();
      if (!words) return '';
      return type === 'Character'
        ? `\n${words.toUpperCase()}`
        : type === 'Dialogue' || type === 'Parenthetical'
        ? words
        : `\n${type === 'Scene Heading' ? words.toUpperCase() : words}`;
    })
    .join('\n');
/** Word files with the reader OpenFilm has for them. */
async function word(bytes) {
  try {
    const mammoth = createRequire(createRequire(import.meta.url).resolve('openfilm/package.json'))('mammoth');
    return (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value.replace(/\n\n/g, '\n');
  } catch {
    throw new ScriptError('word');
  }
}
/** A story Twine has published: its passages as Twee, without the program around them. */
function twine(html) {
  const data = /<tw-storydata\b([^>]*)>([\s\S]*?)<\/tw-storydata>/i.exec(html);
  if (!data) throw new ScriptError('kind');
  const of = (head, name) => entity(new RegExp(`\\b${name}="([^"]*)"`).exec(head)?.[1] ?? '');
  const all = [...data[2].matchAll(/<tw-passagedata\b([^>]*)>([\s\S]*?)<\/tw-passagedata>/gi)].map(([, head, body]) => ({
    pid: of(head, 'pid'),
    name: of(head, 'name'),
    text: entity(body).trim(),
  }));
  const first = all.find((one) => one.pid === of(data[1], 'startnode')) ?? all[0];
  return [
    `:: StoryTitle\n${of(data[1], 'name')}`,
    ...[first, ...all.filter((one) => one !== first)].filter(Boolean).map((one) => `:: ${one.name}\n${one.text}`),
  ].join('\n\n');
}
/** The words of a file, its lines as they are. */
export async function textOf(bytes, name = '') {
  const kind = /\.([a-z]+)$/i.exec(name)?.[1].toLowerCase() ?? 'txt';
  let text;
  if (kind === 'docx') text = await word(bytes);
  else if (kind === 'fdx') text = finalDraft(decoded(bytes));
  else if (['html', 'htm'].includes(kind)) text = twine(decoded(bytes));
  else if (['txt', 'text', 'md', 'markdown', 'fountain', 'spmd', 'twee', 'tw', 'ink', 'yarn', 'rpy'].includes(kind)) text = decoded(bytes);
  else throw new ScriptError('kind');
  text = text
    .replace(/^\ufeff/, '')
    .replace(/\r\n?|\u2028|\u2029/g, '\n')
    .replace(/[ \t\u00a0]+$/gm, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .replace(/^\n+|\s+$/g, '');
  if (!text.trim()) throw new ScriptError('empty');
  return `${text}\n`;
}
/** What it is called: as it says itself, else as its file is, else by a short first line. */
export function titleIn(text, name = '') {
  const rows = text
    .split('\n')
    .map((row) => row.trim())
    .filter(Boolean);
  const head = rows.slice(0, 4);
  const told = /^:: *StoryTitle\b[^\n]*\n+(.{1,60})$/m.exec(text)?.[1];
  if (told) return told.trim();
  for (const row of head) {
    const said =
      /《([^》]{1,40})》/.exec(row)?.[1] ??
      /^(?:title|剧名|片名|标题)\s*[:：]\s*[_*]*(.{1,60}?)[_*]*$/i.exec(row)?.[1] ??
      /^#\s+(.{1,60})$/.exec(row)?.[1];
    if (said) return said.trim();
  }
  const chapter = /^(?:第.{1,6}[章回节部卷]|chapter\s+\w+)[\s:：.、]+(\S.{0,40})$/i.exec(head[0] ?? '')?.[1];
  if (chapter) return chapter.trim();
  const file = name.replace(/\.[a-z]+$/i, '').trim();
  const han = (one) => /[\u4e00-\u9fff]/.test(one);
  if (file && (han(file) || !han(text))) return file; // "c-loose" is no name for a Chinese story
  const first = head.find((row) => !/^[（(\[【]/.test(row));
  return first && [...first].length <= 24 && !/[：:。！？.!?，,]/.test(first) ? first : null; // what stands in brackets is a remark
}
export async function bring(root, text) {
  await mkdir(dirname(join(root, SCRIPT)), { recursive: true });
  await writeAtomic(join(root, SCRIPT), text);
}

// ---------------------------------------------------------------- what is in it

/** Words before a colon that are no person: the heads of a script. */
const HEAD =
  /^(?:时间|地点|人物|角色|场景|场次|内景|外景|剧名|片名|标题|编剧|作者|备注|注|梗概|简介|title|author|credit|source|contact|draft date|copyright|time|place|setting|characters?|cast|scene|note|synopsis|logline|cut to|fade in|fade out|dissolve to)$/i;
const PLACE = /^(?:\.(?!\.)|INT\b|EXT\b|EST\b|I\/E\b|INT\.?\/EXT|第.{1,6}[场幕章集]|[场景]\s*\d|scene\s+\d|chapter\b|act\s)/i;
/** Whether it was written with choices, for Twine, ink, Yarn or Ren'Py: then where they lead is the author's. */
export const chosen = (text) =>
  /\[\[[^\]\n]+\]\]|^\s*menu\b.*:\s*$|^\s*(?:[*+]\s*(?:\{[^}]*\}\s*)?[["\w]|-> ?\S)/m.test(text) &&
  /^:: |^\s*label \w+.*:|^={2,}\s*\w+|^title:/m.test(text);
/** A line for a program and not for a reader, in a story that was written for one. */
const CODE = /^(?:(?:define|default|image|init|transform)\s.*[=:]|[$~]\s|VAR\s|CONST\s|<<|\/\/|#\s|\{.*\}$)/;
/** Everything somebody says in it: { line, who, words }, `line` as the file counts them. A play, a screenplay, loose dialogue, or a novel with its marks. A line without a word in it ("……") is a silence. */
export const spoken = (text) => said(text).filter((one) => /[\p{L}\p{N}]/u.test(one.words));
function said(text) {
  const rows = text.split('\n');
  const found = [];
  const alone = (n) => {
    const row = rows[n].trim();
    return row && !rows[n - 1]?.trim() && rows[n + 1]?.trim() && !PLACE.test(row) && !/[：:。！？.!?,，；;]$/.test(row)
      ? row
          .replace(/^@/, '')
          .replace(/\s*[（(].*?[）)]\s*/g, '')
          .replace(/\s*\^$/, '')
          .trim()
      : '';
  };
  const names = new Map();
  rows.forEach((_, n) => {
    const who = alone(n);
    if (who && ([...who].length <= 6 || (/[A-Z]/.test(who) && who === who.toUpperCase() && who.length <= 38)))
      names.set(who, (names.get(who) ?? 0) + 1);
  });
  const caps = (who) => /[A-Z]/.test(who) && who === who.toUpperCase();
  for (let n = 0; n < rows.length; n += 1) {
    const row = rows[n].trim();
    if (!row || CODE.test(row)) continue;
    const who = alone(n);
    if (who && names.has(who) && (caps(who) || names.get(who) > 1)) {
      const words = [];
      let at = n + 1;
      for (; rows[at]?.trim(); at += 1) if (!/^[（(].*[）)]$/.test(rows[at].trim())) words.push(rows[at].trim());
      if (words.length) {
        found.push({ line: n + 2, who, words: words.join(' ').replace(/^[（(][^）)]*[）)]\s*/, '') });
        n = at - 1;
        continue;
      }
    }
    const [first] = linesOf(row.replace(/^[-*•—\s]+/, '').replace(/\*\*/g, ''));
    const name = first?.name.replace(/\s*[（(].*$/, '') ?? '';
    if (name && first.words.trim() && !HEAD.test(name)) {
      found.push({ line: n + 1, who: name, words: first.words.trim().replace(/^[（(][^）)]*[）)]\s*(?=\S)/, '') });
      continue;
    }
    for (const quote of row.matchAll(/“([^”]+)”|「([^」]+)」|『([^』]+)』|"([^"]+)"/g)) {
      const words = (quote[1] ?? quote[2] ?? quote[3] ?? quote[4]).trim();
      if ([...words].length > 1) found.push({ line: n + 1, who: '', words });
    }
  }
  return found;
}
/** How long it takes read aloud, and by that how long a story of it is to be. */
export function measured(text) {
  const rows = text.split('\n').filter((row) => row.trim());
  const seconds = rows.reduce((sum, row) => sum + readingSeconds(row.trim()), 0);
  return {
    rows: rows.length,
    seconds: Math.round(seconds),
    length: seconds <= 130 ? 'short' : seconds <= 330 ? 'normal' : 'long',
    parts: Math.ceil(seconds / 600),
  };
}

const bare = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const pairs = (text) => {
  const out = new Map();
  for (let n = 0; n < text.length - 1; n += 1) {
    const two = text.slice(n, n + 2);
    out.set(two, (out.get(two) ?? 0) + 1);
  }
  return out;
};
const like = (a, b) => {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const [x, y] = [pairs(a), pairs(b)];
  let same = 0;
  for (const [two, n] of x) same += Math.min(n, y.get(two) ?? 0);
  return (2 * same) / (a.length + b.length - 2);
};
/** What became of each: `kept` word for word (its marks and line breaks aside), `changed`, `lost`. `texts`: the lines of the story. */
export function fate(speeches, texts) {
  const lines = texts.map(bare).filter(Boolean);
  const whole = lines.join('\u0000');
  const joined = lines.join('');
  return speeches.map((one) => {
    const parts = one.words
      .split(/(?<=[。！？!?…；;.])\s*/)
      .map(bare)
      .filter(Boolean);
    const all = bare(one.words);
    if (!all) return { ...one, state: 'kept' };
    if (whole.includes(all) || joined.includes(all)) return { ...one, state: 'kept' };
    const here = parts.filter((part) => joined.includes(part)).reduce((sum, part) => sum + part.length, 0) / all.length;
    if (here > 0.99) return { ...one, state: 'kept' };
    const near = Math.max(0, ...lines.map((line) => like(all, line)));
    return { ...one, state: here >= 0.5 || near >= 0.5 ? 'changed' : 'lost' };
  });
}

/** "12-40, 55": the lines of the script a scene of the outline stands on. Null: it cannot be read. */
export function ranges(said) {
  if (said === undefined || said === null || said === '') return [];
  const parts = String(said)
    .split(/[,，、\s]+/)
    .filter(Boolean)
    .map((part) => /^(\d+)(?:[-–~](\d+))?$/.exec(part));
  if (parts.some((part) => !part)) return null;
  return parts.map(([, from, to]) => [Number(from), Number(to ?? from)]).map(([a, b]) => [Math.min(a, b), Math.max(a, b)]);
}
/** The lines with words that no scene of the outline stands on, as "41-48". */
export function unused(text, outline) {
  const taken = new Set(
    [
      ...Object.values(outline?.nodes ?? {})
        .filter((node) => node?.kind === 'scene')
        .map((node) => node.script),
      outline?.leftOut,
    ].flatMap((said) =>
      (ranges(said) ?? []).flatMap(([from, to]) => Array.from({ length: Math.min(20000, to - from + 1) }, (_, n) => from + n)),
    ),
  );
  const out = [];
  const rows = text.split('\n');
  rows.forEach((row, n) => {
    if (!row.trim() || taken.has(n + 1)) return;
    const last = out.at(-1);
    if (last && rows.slice(last[1], n).every((one, k) => !one.trim() || last[1] + k + 1 > n)) last[1] = n + 1;
    else out.push([n + 1, n + 1]);
  });
  return out;
}
/** The words of these lines, with their numbers, as the assistant is given them. */
export const excerpt = (text, list) => {
  const rows = text.split('\n');
  return list.flatMap(([from, to]) => rows.slice(from - 1, to).flatMap((row, n) => (row.trim() ? [`${from + n}\t${row.trim()}`] : [])));
};

/** What an outline leaves out on purpose, for the person: { from, to, words }. */
export const leftOut = (text, outline) =>
  (ranges(outline?.leftOut) ?? [])
    .map(([from, to]) => ({
      from,
      to,
      words: excerpt(text, [[from, to]])
        .map((row) => row.replace(/^\d+\t/, ''))
        .join(' ')
        .slice(0, 160),
    }))
    .filter((one) => one.words);

export async function scriptOf(root) {
  try {
    return await readFile(join(root, SCRIPT), 'utf8');
  } catch {
    return null;
  }
}
/** One part of it, small enough for a command to print: { lines, next }, from line `from` on. */
export function part(text, from = 1, most = 9000) {
  const rows = text.split('\n');
  if (rows.at(-1) === '') rows.pop();
  const lines = [];
  let size = 0;
  let at = Math.max(1, from);
  for (; at <= rows.length && (size < most || !lines.length); at += 1) {
    const row = `${at}\t${rows[at - 1]}`;
    lines.push(row);
    size += row.length + 1;
  }
  return { lines, next: at <= rows.length ? at : null, of: rows.length };
}
