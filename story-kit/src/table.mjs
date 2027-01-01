/**
 * The table a maker has filled in (../template): which clip asks what, and where each answer leads. Read out of a CSV as Excel and Numbers write it; nothing here opens
 * a file. What is wrong is { key, row, … }, `row` as the spreadsheet counts, and import-words.mjs says it.
 */
const MOST = { options: 6, label: 80, ask: 200, timer: [2, 60] }; // section 3 of the format

/** The words of a file: UTF-8, with a mark or without; else as Excel saves a CSV on a Chinese Windows. */
export function wordsOf(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gb18030').decode(bytes);
  }
}

/** Row by row, the empty ones too, so that the fourth is the fourth of the spreadsheet. */
export function cellsOf(text, sign) {
  const all = text.replace(/\r\n?/g, '\n');
  const rows = [[]];
  for (let at = 0; at < all.length; at += 1) {
    let cell = '';
    if (all[at] === '"')
      for (at += 1; at < all.length; at += 1) {
        if (all[at] !== '"') cell += all[at];
        else if (all[at + 1] === '"') cell += all[(at += 1)];
        else {
          at += 1;
          break;
        }
      }
    while (at < all.length && all[at] !== sign && all[at] !== '\n') cell += all[at++];
    rows.at(-1).push(cell.trim());
    if (all[at] === '\n') rows.push([]);
  }
  return rows;
}

/** A name of a file, whatever way its letters are written and however many spaces are in it: a Mac and a Windows do not write "é" and "（" the same. */
export const nameOf = (name) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
/** Without what people write in one way or another: large and small, wide and narrow signs, spaces, brackets, points. */
const bare = (cell) =>
  cell
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s:_()?.'’–—-]+/g, '');
const COLUMNS = {
  clip: /^(片段|视频|文件|文件名|clip|video|file|filename)$/,
  ask: /^(问什么|问题|问|question|ask)$/,
  label: /^(?:选项|选择|option|choice|answer)(\d+)$/,
  to: /^(?:去向|去哪|去|跳到|goesto|goto|leadsto|to)(\d*)$/,
  timer: /^(限时|限时秒|限时几秒|倒计时|秒|seconds|timer|timelimit)$/,
  other: /^(超时去向|不选的话|不选|没选|ifnobodypicks|nopick|withoutapick|default)$/,
  ending: /^(结局|ending)$/,
  nothing: /^(备注|说明|notes?|comments?|)$/,
};
const FACTS = {
  title: /^(片名|标题|title)$/,
  author: /^(作者|出品|author|by)$/,
  about: /^(简介|一句话|about|synopsis)$/,
  language: /^(语言|language)$/,
  source: /^(素材来源|来源|sources?)$/,
};
const kindOf = (kinds, cell) => Object.entries(kinds).find(([, form]) => form.test(bare(cell)))?.[0];

/** What each column is: { at: { clip: 0, label: { 1: 2 }, to: { 1: 3 }, … }, strange: [name] }; null for a row that is not the head of the table. */
function headOf(row) {
  const at = { label: {}, to: {} };
  const strange = [];
  let last = '';
  row.forEach((cell, n) => {
    const kind = kindOf(COLUMNS, cell);
    const number = COLUMNS[kind]?.exec(bare(cell))[1];
    if (kind === 'label') at.label[(last = String(Number(number)))] = n;
    else if (kind === 'to') at.to[number ? String(Number(number)) : last] = n;
    else if (!kind) strange.push(cell);
    else at[kind] ??= n;
  });
  return at.clip === undefined || (at.ending === undefined && !Object.keys(at.to).length) ? null : { at, strange };
}

const HAN = /\p{Script=Han}/u;
/** { language: the one it is written in, facts: [{ key, row, cells }], head, rows: [{ row, cells }], strange }; null when there is no such table in the text. */
export function readTable(text) {
  const found = [',', ';', '\t'].flatMap((sign) => {
    const rows = cellsOf(text, sign);
    const top = rows.findIndex(headOf);
    return top < 0 ? [] : [{ rows, top, ...headOf(rows[top]) }];
  });
  if (!found.length) return null;
  const { rows, top, at, strange } = found[0];
  const numbered = rows.map((cells, n) => ({ row: n + 1, cells })).filter(({ cells }) => cells.some(Boolean));
  return {
    language: rows[top].some((cell) => HAN.test(cell)) ? 'zh' : 'en',
    facts: numbered.filter(({ row, cells }) => row <= top && cells[0]).map((one) => ({ ...one, key: kindOf(FACTS, one.cells[0]) })),
    at,
    strange,
    rows: numbered.filter(({ row }) => row > top + 1),
  };
}

const TONGUES = {
  zh: 'cn chs sc 中文 简体 简中 简体中文 chinese',
  'zh-Hant': 'cht tc 繁体 繁體 繁中 繁体中文 繁體中文',
  yue: '粤语 粵語 cantonese',
  en: 'eng 英文 英语 english',
  ja: 'jp jpn 日文 日语 日本語 japanese',
  ko: 'kr kor 韩文 韩语 한국어 korean',
  es: 'spa 西班牙语 español spanish',
  fr: 'fra 法语 français french',
  de: 'ger deu 德语 deutsch german',
};
/** The language somebody means: "中文", "English", "zh-Hans", "pt-BR". Undefined where it is none. */
export function tongueOf(word) {
  const said = word.normalize('NFKC').trim().toLowerCase().replaceAll('_', '-');
  const known = Object.entries(TONGUES).find(([, names]) => names.split(' ').includes(said));
  if (known) return known[0];
  if (!/^[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2})?$/.test(said)) return undefined;
  const [tag] = Intl.getCanonicalLocales(said);
  return new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(tag.split('-')[0]) ? tag : undefined;
}

/** What stands above the table: { title, author, about, language, sources }, each where it is said. */
export function factsOf({ facts }) {
  const out = { sources: [] };
  const wrong = [];
  for (const { row, key, cells } of facts) {
    const [name, value = '', ...more] = cells;
    if (!value) continue;
    if (!key) wrong.push({ key: 'fact_unknown', row, name });
    else if (key === 'language') {
      out.language = tongueOf(value);
      if (!out.language) wrong.push({ key: 'language_wrong', row, value });
    } else if (key === 'source') {
      const [by, url, license] = more;
      if (url && !/^https:\/\/[\x21-\x7e]+$/.test(url)) wrong.push({ key: 'address_wrong', row, value: url });
      else out.sources.push({ name: value, ...(by && { by }), ...(license && { license }), ...(url && { url }) });
    } else out[key] = value;
  }
  return { facts: out, wrong };
}

/**
 * The scenes, first to last: { id, row, name, file, ask, options: [{ label, to }], next, timer, other, ending }. `other`: what happens without a pick, { option } or
 * { to }. `find(name)`: the clip of that name in the folder, or nothing. A name with a mark behind it, "05.mp4 #2", is the same clip at another place of the story.
 */
export function scenesOf({ at, rows, strange }, find) {
  const wrong = strange.map((name) => ({ key: 'column_unknown', name }));
  const scenes = new Map();
  const called = (cell) => {
    const whole = find(cell);
    const [, name, mark = ''] = whole ? [null, cell] : /^(.*?)\s*(?:[#＃]\s*(.*))?$/s.exec(cell);
    const file = whole ?? find(name);
    return { id: `${file ?? nameOf(name)}#${nameOf(mark)}`, name: cell, clip: name, file };
  };
  for (const { row, cells } of rows) {
    const cell = (n) => (n === undefined ? '' : cells[n] ?? '');
    if (!cell(at.clip)) {
      wrong.push({ key: 'no_clip', row });
      continue;
    }
    const one = called(cell(at.clip));
    if (scenes.has(one.id)) wrong.push({ key: 'twice', row: [scenes.get(one.id).row, row], clip: one.name });
    else {
      if (!one.file) wrong.push({ key: 'clip_missing', row, clip: one.clip });
      scenes.set(one.id, { ...one, row, cell });
    }
  }
  for (const one of scenes.values()) {
    const { row, cell } = one;
    const say = (key, more) => wrong.push({ key, row, ...more });
    /** The scene a cell leads to; `what` leads there, for the message. */
    const go = (name, what) => {
      const to = called(name);
      if (scenes.has(to.id)) return to.id;
      const same = to.file ? [...scenes.values()].filter(({ file }) => file === to.file).map((other) => other.name) : [];
      say(same.length ? 'which' : to.file ? 'to_no_row' : 'to_missing', { what, clip: to.name, ...(same.length && { same }) });
      return undefined;
    };
    const line = (n) => cell(n).replace(/\s*\n\s*/g, ' '); // a button and a question are one line each
    const ask = line(at.ask);
    const numbers = [...new Set([...Object.keys(at.label), ...Object.keys(at.to)])].sort((a, b) => a - b);
    const filled = numbers.map((n) => ({ n, label: line(at.label[n]), to: cell(at.to[n]) })).filter(({ label, to }) => label || to);
    const on = !ask && filled.length === 1 && !filled[0].label; // no question and no words: the film simply goes on there
    one.options = [];
    for (const { n, label, to } of on ? [] : filled) {
      if (Number(n) > MOST.options) say('options_many', { most: MOST.options });
      else if (!label) say('no_label', { n, clip: to });
      else if (!to) say('no_target', { label });
      else {
        if (label.length > MOST.label) say('label_long', { label: `${label.slice(0, 12)}…`, most: MOST.label });
        one.options.push({ label, cell: to, to: go(to, { key: 'by_option', label }) });
      }
    }
    if (on) one.next = go(filled[0].to, { key: 'by_itself' });
    if (ask.length > MOST.ask) say('ask_long', { most: MOST.ask });
    if (ask && !filled.length) say('no_options', { ask });
    const [title, ...summary] = cell(at.ending).split('\n');
    if (title) one.ending = { title, ...(summary.length && { summary: summary.join(' ').trim() }) };
    if (title && filled.length) say('both', { title });
    if (!title && !filled.length && !ask) say('no_end', { clip: one.name });
    const [timer, other] = [cell(at.timer), cell(at.other)];
    if (ask) one.ask = ask;
    if (!filled.length || on) {
      if (timer || other) say('timer_unused');
      continue;
    }
    if (timer) {
      const seconds = Number(timer.normalize('NFKC').replace(/\s*(秒|s|sec|seconds)$/i, ''));
      if (!Number.isInteger(seconds) || seconds < MOST.timer[0] || seconds > MOST.timer[1])
        say('timer_wrong', { value: timer, least: MOST.timer[0], most: MOST.timer[1] });
      else one.timer = seconds;
      if (!other) say('no_other');
      else if (one.options.length === 1 && one.options[0].cell === other) say('only_one');
    } else if (other) say('other_unused');
    if (timer && other) {
      const said = one.options.findIndex(({ label }) => label === other);
      const to = said < 0 ? go(other, { key: 'by_nobody' }) : undefined;
      const option = said < 0 ? one.options.findIndex((each) => to && each.to === to) : said;
      one.other = option < 0 ? { to } : { option };
    }
  }
  for (const one of scenes.values()) delete one.cell;
  return { scenes: [...scenes.values()], wrong };
}
