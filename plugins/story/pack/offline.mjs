/**
 * One ZIP that plays by double click, without a server and without the internet, and that works the same when its folder is put on any web
 * space or handed to a telephone (phone.mjs):
 *
 *     <title>/index.html          the player's own page, told that the story lies beside it
 *     <title>/README.txt          how to open it, in the story's language
 *     <title>/CREDITS.md          whose sounds and pictures are in it, with their licences
 *     <title>/player/...          the player, its licences, episode.js and sounds.js
 *     <title>/episode/...         the package of the format, exactly as pack.mjs made it
 *     <title>/episode-2/...       the same once more for each episode after it that goes along (`together`): an ending leads from one to the next
 *
 * A page opened from a disk may show pictures and play videos beside it, but a browser lets it read no file. So what the player has to read
 * (the manifest, captions, music, sounds) comes along in a script as well. Same names, words and scripts as the old Studio's offline.py.
 */
import { existsSync } from 'node:fs';
import { open, readFile, readdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipFiles } from 'openfilm/kernel/server/zip';
import { pickText } from '../core.mjs';
import { MANIFEST, PackError } from './pack.mjs';
import { by } from '../speak.mjs';
import { MORE } from './texts.mjs';

/** The player as plugins/story/build.mjs has built it. */
export const PLAYER = join(dirname(fileURLToPath(import.meta.url)), '../player/dist');
/** What it says, `<language>.json`. English and Chinese are in the player itself. */
const WORDS = join(PLAYER, '../words');

const TEXTS = {
  zh: {
    episode: '第{number}集',
    unpack: '无法打开？请先完整解压压缩包，再打开其中的 index.html。',
    by: '作者 {name}',
    ai: { generated: 'AI 生成', assisted: 'AI 辅助创作' },
    from: '改编自《{title}》',
    first: '，原作 {name}',
    home: '在线观看：{url}',
    change: `你可以写自己的结局
作者已开放改编，改编后的作品可以分享，并保留原作者署名。
将此压缩包拖入 Pominis Studio 首页，即可继续创作。`,
    ask: `改编此故事
作者未开放改编，请先联系作者。`,
    again: `继续编辑
将此压缩包拖入 Pominis Studio 首页，即可继续编辑。`,
    readme: `《{series}》{rest}{by}

观看方法
1. 完整解压压缩包。在压缩包内直接打开无法播放。
2. 双击 index.html，使用浏览器观看。支持 Chrome、Edge、Safari、Firefox，无需联网。
请保持文件夹内容完整。文件夹可以重命名，但请勿单独移出 index.html。

观看进度和已解锁的结局仅保存在当前浏览器中。更换浏览器或移动文件夹后，部分浏览器会重新记录。

发布到网上
将整个文件夹上传到任意网页空间，打开对应网址即可观看。无需数据库或其他程序。
手机和平板无法直接打开此文件夹，发布到网上后即可观看。
如需嵌入网页，请添加以下代码（替换为你的网址）：
<iframe src="https://你的网址/这个文件夹/" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>

{change}

文件夹内容
index.html   由此打开
CREDITS.md   第三方声音和图片的作者与许可（未使用则无此文件）
player       网页播放器及其开源软件许可（LICENSES.txt）
episode      本集内容：故事（manifest.json，公开的 interactive-story 格式第 1 版）、视频、图片、音乐和字幕
字体使用本机字体，未另行附带。
`,
  },
  en: {
    episode: 'Episode {number}',
    unpack: 'Nothing here? Unpack the whole ZIP first, then open index.html in the unpacked folder.',
    by: 'By {name}',
    ai: { generated: 'Made with AI', assisted: 'AI-assisted' },
    from: 'Changed from “{title}”',
    first: ' by {name}',
    home: 'On the web: {url}',
    change: `You may write your own ending
The author lets others change this story and pass on the result; the author's name stays on it.
Drop this ZIP on the first page of Pominis Studio to write on.`,
    ask: `To change it
The author has not agreed to changes. Please ask first.`,
    again: `To change it
Drop this ZIP on the first page of Pominis Studio, and you can edit the story again.`,
    readme: `{series} {rest}{by}

How to watch
1. Unpack the whole ZIP first. It cannot play from inside the ZIP.
2. Double-click index.html. It opens in your browser: Chrome, Edge, Safari or Firefox, no internet needed.
Keep the files in the folder together. You can rename the folder, but do not take index.html out of it.

What you have seen, and the endings you found, are remembered only in the browser you use. In another browser, or after
moving the folder, you may have to start from the beginning.

On the web
Upload the whole folder as it is to any web space and open its address. It needs no database and no other program.
Phones and tablets cannot open the folder itself; once it is on the web, they can.
To show it inside a page of your own, add this line (with your address):
<iframe src="https://your.site/this-folder/" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>

{change}

What is in the folder
index.html   open this
CREDITS.md   whose sounds and pictures are in it, and their licences (not there when none are)
player       the web player and the licences of the open-source software in it (LICENSES.txt)
episode      this episode: the story (manifest.json, version 1 of the public interactive-story format), videos,
             pictures, music and captions
The fonts are the ones on your computer; none are included.
`,
  },
};
/** What the player says in the languages of the story, where somebody has translated it: by language. */
async function translated(folder, { default: own, text = [] }) {
  const first = (tag) => tag.toLowerCase().split('-')[0];
  const told = new Set([own, ...text].map(first));
  const tags = (await readdir(folder).catch(() => [])).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
  const found = {};
  for (const tag of tags.sort())
    if (tag !== 'en' && tag !== 'zh' && told.has(first(tag)))
      try {
        found[tag] = JSON.parse(await readFile(join(folder, `${tag}.json`), 'utf8'));
      } catch (error) {
        throw new PackError('words_wrong', `words/${tag}.json: ${error.message}`);
      }
  return found;
}
const words = (language) => by(language, { ...TEXTS, ...MORE });
const html = (text) => text.replace(/[&<>"']/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }[sign]));
/** Only ASCII: it reads the same whatever encoding a server claims for it. */
const script = (name, value) =>
  Buffer.from(
    `window.${name}=${JSON.stringify(value).replace(
      /[\u007f-\uffff]/g,
      (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, '0')}`,
    )};\n`,
    'latin1',
  );

/** [the series, "Episode 1", the episode's own title], each empty when there is none or it would say the same twice. */
export function titles(manifest) {
  const own = manifest.languages.default;
  const title = pickText(manifest.episode.title, own).trim();
  const series = pickText(manifest.series?.title, own).trim() || title;
  const { number } = manifest.episode;
  return [series, number === undefined ? '' : words(own).episode.replace('{number}', number), title === series ? '' : title];
}
/** Whose it is and what one may do with it, for the read-me: { by, change }. */
function whose({ credits = {}, parents: [first] = [], url, languages: { default: own } }) {
  const t = words(own);
  const say = (text) => (text === undefined ? '' : pickText(text, own).trim());
  const put = (text, value) => (value.name || value.title || value.url ? text.replace(/\{\w+\}/, () => Object.values(value)[0]) : '');
  const rows = [
    [put(t.by, { name: say(credits.author) }), t.ai[credits.ai]].filter(Boolean).join(' · '),
    first ? put(t.from, { title: say(first.title) }) + put(t.first, { name: say(first.author) }) : '',
    url ? put(t.home, { url }) : '',
  ].filter(Boolean);
  return { by: rows.map((row) => `\n${row}`).join(''), change: credits.remix === undefined ? t.again : credits.remix ? t.change : t.ask };
}
/** `name` as Windows, a Mac and a web space take it for a file. */
export const fileName = (name) =>
  name
    .replace(/[\x00-\x1f\x7f\\/:*?"<>|\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[ .]+|[ .]+$/g, '')
    .slice(0, 80)
    .replace(/[ .]+$/, '') || 'episode';

function page(built, title, language) {
  const changes = [
    ['<html lang="zh-CN">', `<html lang="${html(language)}">`],
    [
      '<title></title>',
      `<title>${html(
        title,
      )}</title>\n    <style>body{background:#000;color:#ddd;font:16px/1.6 sans-serif}#unpack{margin:20vh auto 0;max-width:26em;padding:0 24px;opacity:0;animation:unpack .3s 2s forwards}@keyframes unpack{to{opacity:1}}</style>`,
    ],
    ['<script defer src="./assets/', '<script defer src="./player/episode.js"></script>\n    <script defer src="./player/assets/'],
    ['<!-- data-packages: where episode packages live, relative to this page or absolute (another origin needs CORS). -->\n    ', ''],
    // gone as soon as the player runs; what is left of this page when somebody opens it inside the ZIP
    ['<div id="root" data-packages="../p/"></div>', `<div id="root" data-offline><p id="unpack">${html(words(language).unpack)}</p></div>`],
  ];
  for (const [from, to] of changes) {
    if (built.split(from).length !== 2) throw new PackError('player_missing', `the player's page has changed: ${from.trim()}`);
    built = built.replace(from, () => to);
  }
  return built;
}
async function player(folder) {
  if (!existsSync(join(folder, 'index.html'))) throw new PackError('player_missing', 'the player is not built (pominis/build.sh story)');
  return (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((one) => one.isFile())
    .map((one) =>
      join(one.parentPath, one.name)
        .slice(folder.length + 1)
        .split('\\')
        .join('/'),
    )
    .sort();
}

/** What a story's file is called: as the story, and when somebody else has written on in it, with their name, so that it lies beside the first one. */
function called(manifest) {
  const [series, part, title] = titles(manifest);
  const { parents = [], credits, languages } = manifest;
  const by = parents.length && credits?.author ? pickText(credits.author, languages.default).trim() : '';
  return fileName(
    [series, part || title]
      .filter(Boolean)
      .join('-')
      .slice(0, by ? Math.max(20, 76 - by.length) : 80) + (by ? ` (${by})` : ''),
  );
}
/** Everything the ZIP holds, from what `pack` gave, and the names it owes (`credits`, a text): { folder, entries: [{ name, data } or { name, file }] }, names below the folder. `beside`: where the pages of other episodes lie, by `storyId`; `spoken`: where the player's words lie. */
export async function offline({ manifest, text, files, credits = null, beside = {} }, from = PLAYER, spoken = WORDS) {
  const own = manifest.languages.default;
  const [series, part, title] = titles(manifest);
  const { by, change } = whose(manifest);
  const folder = called(manifest);
  const built = await player(from);
  const says = await translated(spoken, manifest.languages);
  const read = async (name) => {
    const one = files.find((file) => file.name === name);
    return one.data ?? readFile(one.file);
  };
  const ahead = [
    ...new Set([...Object.values(manifest.music ?? {}), ...Object.values(manifest.sounds ?? {}).flat()].map((one) => one.file)),
  ].sort();
  const texts = {};
  for (const { name } of files) if (name.startsWith('subs/')) texts[name] = (await read(name)).toString('utf8');
  const sounds = {};
  for (const name of ahead) sounds[name] = (await read(name)).toString('base64');
  return {
    folder,
    entries: [
      {
        name: 'index.html',
        data: Buffer.from(page(await readFile(join(from, 'index.html'), 'utf8'), [title || part, series].filter(Boolean).join(' · '), own)),
      },
      {
        name: 'README.txt',
        data: Buffer.from(
          `\ufeff${words(own)
            .readme.replace('{series}', () => series)
            .replace('{rest}', () => [part, title].filter(Boolean).join(' '))
            .replace('{by}', () => by)
            .replace('{change}', () => change)}`.replace(/\n/g, '\r\n'),
        ),
      }, // so that the oldest editors show it right
      ...(credits ? [{ name: 'CREDITS.md', data: Buffer.from(credits) }] : []),
      {
        name: 'player/episode.js',
        data: script('pominisEpisode', {
          folder: 'episode/',
          manifest: text,
          texts,
          ...(Object.keys(says).length ? { words: says } : {}),
          ...(ahead.length ? { soundsIn: 'player/sounds.js' } : {}),
          ...(Object.keys(beside).length ? { beside } : {}),
        }),
      },
      ...(ahead.length ? [{ name: 'player/sounds.js', data: script('pominisSounds', sounds) }] : []),
      ...built.filter((name) => name !== 'index.html').map((name) => ({ name: `player/${name}`, file: join(from, name) })),
      ...files.map(({ name, file, data }) => ({ name: `episode/${name}`, ...(data ? { data } : { file }) })),
      { name: `episode/${MANIFEST}`, data: Buffer.from(text) },
    ],
  };
}

/** Episodes of a series in one folder, from what `pack` gave of each: its page is the first one's, the others lie below it, each whole (`folders`). */
export async function together(list, from = PLAYER, spoken = WORDS) {
  const at = list.map(({ manifest }, n) => (n ? `episode-${manifest.episode.number ?? n + 1}/` : ''));
  const all = await Promise.all(
    list.map((one, n) => {
      const others = list.flatMap(({ manifest }, m) => (m === n ? [] : [[manifest.storyId, `${n ? '../' : ''}${at[m]}index.html`]]));
      return offline({ ...one, beside: Object.fromEntries(others) }, from, spoken);
    }),
  );
  return {
    folder: all[0].folder,
    folders: at,
    entries: all.flatMap(({ entries }, n) =>
      n ? entries.filter(({ name }) => name !== 'README.txt').map((one) => ({ ...one, name: at[n] + one.name })) : entries,
    ),
  };
}

/**
 * The ZIP itself, by OpenFilm's writer; whole or not there at all. Its list of files then says that it was made on a Unix system: with names
 * in Chinese, `unzip` and other programs guess wrong without that (Finder does not), and leave nothing unpacked.
 */
export async function writeZip(path, { folder, entries }, signal) {
  const part = join(dirname(path), `.${basename(path)}.${process.pid}.part`);
  try {
    await zipFiles(
      part,
      entries.map((one) => ({ ...one, name: `${folder}/${one.name}` })),
      signal,
    );
    const file = await open(part, 'r+');
    try {
      const { size } = await file.stat();
      const end = Buffer.alloc(22);
      await file.read(end, 0, 22, size - 22);
      const [bytes, from] = [end.readUInt32LE(12), end.readUInt32LE(16)];
      if (from !== 0xffffffff) {
        const list = Buffer.alloc(bytes);
        await file.read(list, 0, bytes, from);
        for (let at = 0; at < bytes; at += 46 + list.readUInt16LE(at + 28) + list.readUInt16LE(at + 30) + list.readUInt16LE(at + 32)) {
          list[at + 5] = 3;
          list.writeUInt32LE((0o100644 << 16) >>> 0, at + 38);
        }
        await file.write(list, 0, bytes, from);
      }
    } finally {
      await file.close();
    }
    await rename(part, path);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}
