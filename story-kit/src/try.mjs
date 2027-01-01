/**
 * try.html: a story written, checked and played in one page, which is one file: it works on any web space and from the disk, and asks nobody for anything. The check
 * is the one of `kit.mjs check` (judge.mjs), the player the one of `pack`; and what "One page" gives is what `pack` makes of a story in words alone.
 * #given (build.mjs) holds { page, stories }: a packed page, whose story is put in anew, and the stories one can begin with.
 */
import { forFile, isNewer, pickText, upgradeManifest } from '../../plugins/story/core.mjs';
import { completed, inPage, leaving, usedFiles } from './complete.mjs';
import { judge } from './judge.mjs';
import { size } from './say.mjs';
import { starter } from './starter.mjs';

const WORDS = {
  en: {
    name: 'Write a story people can play',
    begin: 'Begin with …',
    blank: 'A small new story',
    open: 'Open',
    json: 'Save story.json',
    page: 'Save as one page',
    story: 'The story, as JSON',
    player: 'The story as it plays',
    tongue: '中文',
    good: 'Every path through it reaches an ending.',
    partly: 'So far as it was looked at, every path reaches an ending. It is too large for all of it.',
    broken: 'This is not JSON yet: {why}',
    line: 'line {n}',
    files:
      'Pictures, clips and sounds are not played here: the page cannot read the files beside your story. For them: node kit.mjs play <folder>',
    zip: 'A packed story with pictures is opened by the kit: node kit.mjs play {name}',
    none: 'There is no story in {name}.',
    waits: 'The player shows the last version without a mistake.',
  },
  zh: {
    name: '写一个可以玩的故事',
    begin: '从这里开始…',
    blank: '新的小故事',
    open: '打开',
    json: '保存 story.json',
    page: '保存为单个网页',
    story: '故事（JSON）',
    player: '播放中的故事',
    tongue: 'English',
    good: '每条路线都能到达结局。',
    partly: '已检查的部分中，每条路线都能到达结局。故事过大，未能全部检查。',
    broken: '还不是有效的 JSON：{why}',
    line: '第 {n} 行',
    files: '这里不播放图片、视频和声音：网页读不到故事旁边的文件。要看到它们，请运行：node kit.mjs play <文件夹>',
    zip: '带图片的打包故事请用工具包打开：node kit.mjs play {name}',
    none: '{name} 中没有故事。',
    waits: '播放器显示的是上一个没有错误的版本。',
  },
};
const { page, stories } = JSON.parse(document.getElementById('given').textContent);
const at = (id) => document.getElementById(id);
const [story, lines, says, player, begin, tongue] = ['story', 'lines', 'says', 'player', 'begin', 'tongue'].map(at);
const KEPT = { text: 'pominis.try.text.v1', language: 'pominis.try.language.v1' };
/** What was written stays in this browser until something else is written; where the browser keeps nothing, it does not. */
const kept = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    // no storage here
  }
  return null;
};
let language = kept(KEPT.language) ?? (/^zh/i.test(navigator.language) ? 'zh' : 'en');
const t = (name, values = {}) => WORDS[language][name].replace(/\{(\w+)\}/g, (_, key) => String(values[key]));

// ---------------------------------------------------------------- the page a story becomes

const html = (text) => text.replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[sign]));
const ascii = (text) => text.replace(/[\u007f-\uffff]/g, (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, '0')}`);
/** `folder`: where its files would lie; a page inside this one has no address of its own to begin from. */
function pageOf(given, folder = 'episode/') {
  const own = given.languages.default;
  const title = pickText(given.episode.title, own);
  const episode = { folder, manifest: `${JSON.stringify(given, null, 1)}\n`, texts: {} };
  return page
    .replace(/<html lang="[^"]*">/, () => `<html lang="${html(own)}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${html(title)}</title>`)
    .replace(/window\.pominisEpisode=.*;\n/, () => `window.pominisEpisode=${inPage(ascii(JSON.stringify(episode)))};\n`);
}
/** Without what lies beside a story: none of it can be read here. */
const inWords = ({ cover, clips, pictures, music, sounds, voices, files, ...rest }) => ({ ...rest, clips: {}, files: [] });

// ---------------------------------------------------------------- reading, checking, playing

let now = null; // the last story without a mistake
let shown = '';
function numbers(marks = new Map()) {
  const count = story.value.split('\n').length;
  lines.innerHTML = Array.from({ length: count }, (_, n) => {
    const level = marks.get(n + 1);
    return level ? `<b class="${level}">${n + 1}</b>` : n + 1;
  }).join('\n');
  lines.scrollTop = story.scrollTop;
}
/** To the line of what was said, all of it marked. */
function goTo(line) {
  const before = story.value.split('\n').slice(0, line - 1);
  const from = before.join('\n').length + (line > 1 ? 1 : 0);
  const end = story.value.indexOf('\n', from);
  story.focus();
  story.setSelectionRange(from, end < 0 ? story.value.length : end);
  story.scrollTop = Math.max(0, (line - 4) * 20);
}
const element = (name, text, more = {}) => Object.assign(document.createElement(name), { textContent: text, ...more });
function tell(sentences, findings = []) {
  const list = element('ul', '');
  for (const { level, line, text } of findings) {
    const row = element('button', '', { type: 'button', className: level, onclick: () => line && goTo(line) });
    row.append(element('i', line ? t('line', { n: line }) : ''), text);
    const item = element('li', '');
    item.append(row);
    list.append(item);
  }
  says.replaceChildren(...sentences.map((one) => element('p', one)), ...(findings.length ? [list] : []));
  numbers(
    new Map(
      [...findings]
        .sort((a, b) => (a.level === 'error' ? 1 : 0) - (b.level === 'error' ? 1 : 0))
        .filter((one) => one.line)
        .map((one) => [one.line, one.level]),
    ),
  );
}
let asked = 0;
async function look() {
  const mine = ++asked;
  const text = story.value;
  kept(KEPT.text, text);
  let given;
  try {
    const raw = JSON.parse(text);
    given = isNewer(raw) ? raw : upgradeManifest(forFile(raw));
  } catch (error) {
    const place = /position (\d+)/.exec(error.message);
    const line = Number(/line (\d+)/.exec(error.message)?.[1]) || (place ? text.slice(0, Number(place[1])).split('\n').length : 0);
    now = null;
    buttons();
    return tell(shown ? [t('waits')] : [], [{ level: 'error', line, text: t('broken', { why: error.message }) }]);
  }
  const found = await judge({ story: given, text }, language);
  if (mine !== asked) return undefined;
  const wrong = found.findings.some((one) => one.level === 'error');
  now = wrong ? null : given;
  buttons();
  const whole = !found.findings.some((one) => one.code === 'not_fully_checked');
  tell(
    [
      ...(found.stats
        ? [size(pickText(given.episode.title, given.languages.default, language === 'zh' ? 'zh-Hans' : 'en'), found.stats, language)]
        : []),
      ...(wrong ? (shown ? [t('waits')] : []) : [t(whole ? 'good' : 'partly')]),
      ...(!wrong && usedFiles(given).length ? [t('files')] : []),
    ],
    found.findings,
  );
  if (wrong) return undefined;
  const next = JSON.stringify(given);
  if (next === shown) return undefined;
  shown = next;
  at('watch').className = given.episode.aspect === '16:9' ? 'wide' : '';
  player.srcdoc = pageOf(completed(inWords(leaving(given)), 'try'), new URL('episode/', document.baseURI).href);
  return undefined;
}

// ---------------------------------------------------------------- what one presses

const LETTERS = 'abcdefghijklmnopqrstuvwxyz234567';
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => LETTERS[n % 32]).join('');
function buttons() {
  at('json').disabled = !story.value.trim();
  at('page').disabled = !now;
}
function save(name, type, text) {
  const link = element('a', '', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
/** A story that leaves gets its `storyId`, here in the text as well, where it stays (pack.mjs does the same). */
function withId() {
  if (now.storyId) return;
  const next = story.value.replace(/"formatVersion"\s*:\s*1(?=\s*[,}])/, (found) => `${found}, "storyId": "${newId()}"`);
  story.value = next;
  now = JSON.parse(next);
  shown = JSON.stringify(now);
  look();
}
at('json').onclick = () => save('story.json', 'application/json', story.value);
at('page').onclick = () => {
  withId();
  const name = pickText(now.episode.title, now.languages.default)
    .replace(/[\x00-\x1f\x7f\\/:*?"<>|]/g, ' ')
    .trim();
  save(`${name || 'story'}.html`, 'text/html', pageOf(completed(inWords(leaving(now)))));
};
const put = (text) => {
  story.value = text;
  story.scrollTop = 0;
  story.setSelectionRange(0, 0);
  return look();
};
async function take(file) {
  if (!file) return;
  if (/\.zip$/i.test(file.name)) return void tell([t('zip', { name: file.name })]);
  const text = (await file.text()).replace(/^\ufeff/, '');
  if (!/\.html?$/i.test(file.name)) return void put(text);
  try {
    put(JSON.parse(/<script>window\.pominisEpisode=(\{.*\});\n/.exec(text)[1]).manifest.trimEnd());
  } catch {
    tell([t('none', { name: file.name })]);
  }
}
at('open').onchange = async ({ target }) => {
  await take(target.files[0]);
  target.value = '';
};
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.className = 'drop';
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.className = '';
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.className = '';
  take(event.dataTransfer.files[0]);
});
begin.onchange = () => {
  put(begin.value === 'blank' ? JSON.stringify(starter(language), null, 2) : stories[begin.value]);
  begin.value = '';
};
let soon;
story.oninput = () => {
  numbers();
  clearTimeout(soon);
  soon = setTimeout(look, 500);
};
story.onscroll = () => {
  lines.scrollTop = story.scrollTop;
};
function speak() {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  document.title = t('name');
  for (const one of document.querySelectorAll('[data-say]')) one.textContent = t(one.dataset.say);
  tongue.textContent = t('tongue');
  story.setAttribute('aria-label', t('story'));
  player.title = t('player');
  begin.setAttribute('aria-label', t('begin'));
  begin.replaceChildren(
    ...[['', t('begin')], ...Object.keys(stories).map((name) => [name, name]), ['blank', t('blank')]].map(([value, text]) =>
      element('option', text, { value, disabled: !value, selected: !value, hidden: !value }),
    ),
  );
}
tongue.onclick = () => {
  language = language === 'zh' ? 'en' : 'zh';
  kept(KEPT.language, language);
  speak();
  look();
};
speak();
put(kept(KEPT.text) || Object.values(stories)[0]);
