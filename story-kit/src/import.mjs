/**
 * `import`: a folder of clips and one table that any maker can fill in (../template) become a package of the format. The table says what is asked and where each answer
 * leads (table.mjs), the clips stay as they were cut (film.mjs), and what is wrong is said in the maker's own words and all at once (import-words.mjs). Nothing is ever
 * written into the maker's folder.
 */
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { isPackagePath, storyStats, walkStory } from '../../plugins/story/core.mjs';
import { newId } from '../../plugins/story/leave.mjs';
import { MediaError, frameAt, picture, probe } from '../../plugins/story/pack/media.mjs';
import { hashOf, lengthOf, listed as inList, vtt, withLength } from '../../plugins/story/pack/pack.mjs';
import { check } from './check.mjs';
import { gainOf, linesOfCaptions, lookedAt, shapeOf, stageOf, written } from './film.mjs';
import { isError, listed, said } from './import-words.mjs';
import { command, typed } from './next.mjs';
import { readStory } from './read.mjs';
import { count, report, span } from './say.mjs';
import { factsOf, nameOf, readTable, scenesOf, tongueOf, wordsOf } from './table.mjs';
export { cellsOf, nameOf } from './table.mjs'; // for the Studio's list of cuts

const CLIP = /\.(mp4|mov|m4v|webm|mkv|avi|mpe?g|mts|m2ts|wmv|flv)$/i;
const CAPTION = /\.(srt|vtt)$/i;
const NOT_CAPTION = /\.(ass|ssa|sub|stl|itt|lrc)$/i;
const SHEET = /\.(xlsx?|numbers|ods)$/i;
const COVER = /^(封面|cover|poster|海报).*\.(jpe?g|png|webp)$/i;
const DEEP = 4;
const HEAVY = 16; // Mbit a second: more than a telephone has on the way
const TOGETHER = 2;
const RECIPE = 1; // another one makes every clip anew
/** What this command writes, and nothing else: a folder that holds more is somebody's and stays as it is. */
const OURS =
  /^(manifest\.json|images\/cover\.jpg|(clips|subs)\/[a-z0-9_]+-[0-9a-f]{12}-[\d.-]+[A-Za-z-]*\.(mp4|mp4\.part|vtt)|(.*\/)?\.[^/]*)$/;

/** All files of a folder, also those in folders inside it; none of a story that was made there. */
async function filesIn(folder, deep = 0) {
  const all = await readdir(folder, { withFileTypes: true });
  if (deep && all.some(({ name }) => name === 'manifest.json')) return [];
  const found = all.filter((one) => one.isFile() && !/^(\.|~\$)/.test(one.name)).map((one) => join(folder, one.name));
  for (const one of all)
    if (one.isDirectory() && !one.name.startsWith('.') && deep < DEEP) found.push(...(await filesIn(join(folder, one.name), deep + 1)));
  return found.sort();
}
const stem = (file) => basename(file, extname(file));
/** "01 夜归.mp4", "01 夜归" and "分支/01 夜归.mp4" are the same clip. */
const finder = (clips) => (cell) => {
  const name = nameOf(cell.split(/[\\/]/).at(-1));
  if (!name) return undefined;
  const same = clips.filter((one) => nameOf(basename(one)) === name);
  const near = same.length ? same : clips.filter((one) => nameOf(stem(one)) === name);
  return near[0];
};
const LINKS = new Set(['to_missing', 'to_no_row', 'which', 'no_target', 'no_label', 'twice', 'no_clip']);
async function each(list, make) {
  const waiting = [...list.entries()];
  const out = [];
  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) out[next[0]] = await make(next[1], next[0]);
  };
  await Promise.all(Array.from({ length: TOGETHER }, work));
  return out;
}

/** The one table of the folder, read: { file, table }, or what is wrong. */
async function tableIn(files, folder) {
  const sheets = files.filter((one) => /\.csv$/i.test(one));
  if (!sheets.length) {
    const other = files.find((one) => SHEET.test(one));
    return { wrong: other ? { key: 'not_csv', file: basename(other) } : { key: 'no_table', path: typed(folder) } };
  }
  const read = await Promise.all(sheets.map(async (file) => ({ file, table: readTable(wordsOf(await readFile(file))) })));
  const good = read.filter(({ table }) => table);
  if (!good.length) return { wrong: { key: 'no_head', file: basename(sheets[0]) } };
  return good.length > 1 ? { wrong: { key: 'tables_many', files: good.map(({ file }) => basename(file)) } } : good[0];
}

const HAN = /\p{Script=Han}/u;
const languageOf = (words) => (/[\u3040-\u30ff]/.test(words) ? 'ja' : /[\uac00-\ud7af]/.test(words) ? 'ko' : HAN.test(words) ? 'zh' : 'en');
/** "01 夜归" is the scene 夜归: the number is for the maker. */
export const titleOf = (file) =>
  stem(file)
    .replace(/^\d+[a-z]?[\s._、）)-]+|^\d+(?=\p{Script=Han})/iu, '')
    .replaceAll('_', ' ')
    .trim() || stem(file);
/** Letters and digits of a name, as ids and files of the format are written. */
const plainName = (name) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20);

/** The scenes as nodes of a story: { start, nodes, rowOf: { id: row }, idOf: Map }. */
function nodesOf(scenes) {
  const idOf = new Map();
  const taken = new Set();
  for (const { id, row, file, name } of scenes) {
    const [, mark = ''] = /[#＃]\s*(.*)$/.exec(file ? name : '') ?? [];
    const plain = plainName(`${file ? stem(file) : ''} ${mark}`);
    const own = !plain ? `s${row}` : /^\d/.test(plain) ? `s${plain}` : plain;
    const is = taken.has(own) ? `${own}_${row}` : own;
    idOf.set(id, is);
    for (const one of [is, `${is}_q`, `${is}_end`]) taken.add(one);
  }
  const nodes = {};
  const rowOf = {};
  const ends = new Map(); // two clips that end in the same words are two ways to one ending
  for (const one of scenes) {
    if (one.ending && !ends.has(one.ending.title)) ends.set(one.ending.title, `${idOf.get(one.id)}_end`);
    const id = idOf.get(one.id);
    const to = (scene) => idOf.get(scene) ?? 'nowhere';
    const next = one.options.length ? `${id}_q` : one.ending ? ends.get(one.ending.title) : to(one.next);
    nodes[id] = { kind: 'scene', title: titleOf(one.file ?? one.clip), next, ...(one.options.length ? { choiceAt: 'end' } : {}) };
    rowOf[id] = rowOf[`${id}_q`] = rowOf[`${id}_end`] = one;
    if (one.options.length)
      nodes[next] = {
        kind: 'choice',
        ...(one.ask ? { prompt: one.ask } : {}),
        ...(one.timer ? { timer: one.timer } : {}),
        ...(one.timer && one.other?.option !== undefined ? { default: 'abcdef'[one.other.option] } : {}),
        ...(one.timer && one.other && one.other.option === undefined ? { timeout: { to: to(one.other.to) } } : {}),
        options: one.options.map(({ label, to: scene }, n) => ({ id: 'abcdef'[n], label, to: to(scene) })),
      };
    else if (one.ending) nodes[next] = { kind: 'ending', ...one.ending, ...nodes[next] };
  }
  return { start: scenes.length ? idOf.get(scenes[0].id) : undefined, nodes, rowOf };
}
/** What the format's own checker finds on the ways through it, said of the rows. */
function walked(story, rowOf) {
  const lost = new Set();
  const wrong = walkStory(story).findings.flatMap(({ code, place }) => {
    const [, , id, , at] = place.split('/');
    const one = rowOf[id] ?? rowOf[story.start];
    if (code === 'dead_end') {
      const label = one.options[at]?.label;
      return [{ row: one.row, ...(label ? { key: 'dead_option', label } : { key: 'dead_end' }) }];
    }
    if (code === 'never_ends') return [{ key: 'never_ends', row: one.row }];
    if (code === 'never_shown' || code === 'ending_unreachable') lost.add(id);
    if (code !== 'never_shown' || story.nodes[id].kind !== 'scene') return [];
    return [{ key: 'unreached', row: one.row, clip: one.name }];
  });
  return { wrong, lost };
}

/** Captions beside the clips: { clip file: { language: file } }, and what is wrong with them. */
function captionsOf(files, clips, own) {
  const wrong = [];
  const found = new Map();
  const alone = [];
  for (const file of files.filter((one) => CAPTION.test(one))) {
    const [name, words] = [nameOf(stem(file)), stem(file).normalize('NFKC')];
    const same = clips.find((clip) => nameOf(stem(clip)) === name);
    const [, last] = /[\s._(-]([^\s._()-]+(?:-[A-Za-z]{2,4})?)\)?$/u.exec(words) ?? [];
    const tag = same ? own : last && tongueOf(last);
    const clip =
      same ?? (tag && clips.find((one) => nameOf(stem(one)) === nameOf(words.slice(0, words.lastIndexOf(last)).replace(/[\s._(-]+$/, ''))));
    if (clip) found.set(clip, { ...found.get(clip), [tag]: file });
    else alone.push(basename(file));
  }
  if (alone.length) wrong.push({ key: 'caption_alone', files: alone });
  const others = files.filter((one) => NOT_CAPTION.test(one)).map((one) => basename(one));
  if (others.length) wrong.push({ key: 'caption_kind', files: others });
  return { found, wrong };
}

/** Everything that is wrong, before a single file is written: { wrong, … what `made` needs }. */
async function looked(folder, files, table) {
  const clips = files.filter((one) => CLIP.test(one));
  const { facts, wrong: above } = factsOf(table);
  const { scenes, wrong: inTable } = scenesOf(table, finder(clips));
  const wrong = [...above, ...inTable];
  if (!scenes.length) return { wrong: [...wrong, { key: 'no_rows' }] };
  const { start, nodes, rowOf } = nodesOf(scenes);
  const words = [facts.title, ...scenes.flatMap(({ ask, options, ending }) => [ask, ending?.title, ...options.map(({ label }) => label)])];
  const language = facts.language ?? languageOf(words.join(' '));
  const story = {
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title: facts.title ?? basename(folder), aspect: '16:9', ...(facts.about ? { synopsis: facts.about } : {}) },
    languages: { default: language },
    people: [],
    credits: {
      ...(facts.author ? { author: facts.author } : {}),
      ...(facts.sources.length ? { sources: facts.sources } : {}),
    },
    start,
    nodes,
  };
  const ways = walked(story, rowOf);
  const open = inTable.some(({ key }) => LINKS.has(key)); // while a way leads nowhere, what lies behind it only seems to be out of reach
  wrong.push(...ways.wrong.filter(({ key }) => !open || key !== 'unreached'));
  for (const id of ways.lost) delete nodes[id];

  const used = new Map(); // each clip once, with the rows it stands in
  for (const { file, row } of scenes) if (file) used.set(file, [...(used.get(file) ?? []), row]);
  const seen = new Map();
  await each([...used], async ([file, row]) => {
    const clip = basename(file);
    try {
      const { size } = await stat(file);
      const one = await lookedAt(file, size);
      seen.set(file, one);
      if (!one.sound) wrong.push({ key: 'no_sound', row, clip });
      if (one.rate > HEAVY) wrong.push({ key: 'heavy', row, clip, rate: Math.round(one.rate) });
    } catch (error) {
      if (!(error instanceof MediaError) || error.code === 'no_ffmpeg') throw error;
      wrong.push({ key: error.code === 'no_video' ? 'no_picture' : 'unreadable', row, clip });
    }
  });
  story.episode.aspect = stageOf([...seen.values()]);
  for (const [file, one] of seen) for (const what of shapeOf(one, story.episode.aspect)) wrong.push({ ...what, row: used.get(file) });

  const captions = captionsOf(files, clips, language);
  wrong.push(...captions.wrong);
  const said_ = new Map(); // clip → { language: cues }
  for (const [clip, tongues] of captions.found)
    for (const [tag, file] of Object.entries(seen.has(clip) ? tongues : {})) {
      const cues = linesOfCaptions(wordsOf(await readFile(file)));
      const { seconds } = seen.get(clip);
      if (!cues.length) wrong.push({ key: 'caption_empty', file: basename(file) });
      else if (cues[0].start >= seconds)
        wrong.push({ key: 'caption_late', file: basename(file), at: Math.round(cues[0].start), seconds: Math.round(seconds) });
      else said_.set(clip, { ...said_.get(clip), [tag]: cues });
    }

  const covers = files.filter((one) => COVER.test(basename(one))).sort((a, b) => stem(a).length - stem(b).length);
  if (covers.length > 1) wrong.push({ key: 'cover_many', file: basename(covers[0]) });
  if (!covers.length) wrong.push({ key: 'cover_none' });
  else if (!(await probe(covers[0]).catch(() => null))?.video?.width) wrong.push({ key: 'cover_unreadable', file: basename(covers[0]) });
  const left = clips.filter((one) => !used.has(one)).map((one) => basename(one));
  if (left.length) wrong.push({ key: 'not_in_table', files: left });
  if (!facts.title) wrong.push({ key: 'no_title', name: basename(folder) });
  if (!facts.author) wrong.push({ key: 'no_author' });
  return { wrong, story, rowOf, seen, captions: said_, cover: covers[0] };
}

/** The package, written into `out`. What was made of the same clip before is taken again. */
async function made(out, { story, rowOf, seen, captions, cover }, tell) {
  const before = await readFile(join(out, 'manifest.json'), 'utf8').then(JSON.parse, () => null);
  for (const name of ['clips', 'images', ...(captions.size ? ['subs'] : [])]) await mkdir(join(out, name), { recursive: true });
  const shown = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'scene');
  const wanted = [...new Set(shown.map((id) => rowOf[id].file))];
  const sound = gainOf(wanted.map((file) => seen.get(file)));
  const { gain } = sound;
  const clips = new Map();
  await each(wanted, async (file, n) => {
    const { sha256 } = await hashOf(file);
    const asIs = seen.get(file).ready && !gain;
    const name = `clips/${plainName(stem(file)) || `clip${n + 1}`}-${sha256.slice(0, 12)}-${
      asIs ? 0 : `${RECIPE}${gain ? `.${Math.round(gain * 10)}` : ''}`
    }.mp4`;
    const to = join(out, name);
    if (!(await stat(to).catch(() => null))?.size) {
      tell(basename(file), n + 1, wanted.length);
      const part = `${to}.part`;
      await (asIs ? copyFile(file, part) : written(file, part, seen.get(file), gain));
      await rename(part, to);
    }
    const { seconds } = await withLength({ name, file: to });
    const subs = {};
    for (const [tag, cues] of Object.entries(captions.get(file) ?? {})) {
      subs[tag] = name.replace(/^clips\/(.*)\.mp4$/, `subs/$1.${tag}.vtt`);
      await writeFile(join(out, subs[tag]), vtt(cues));
    }
    clips.set(file, { file: name, seconds, ...(Object.keys(subs).length ? { captions: subs } : {}) });
  });
  const front = 'images/cover.jpg';
  if (cover) await picture(cover, join(out, front));
  else await frameAt(rowOf[story.start].file, join(out, front), seen.get(rowOf[story.start].file).seconds / 3);
  const whole = { ...story, cover: front, clips: Object.fromEntries(shown.map((id) => [id, clips.get(rowOf[id].file)])) };
  const names = [front, ...[...clips.values()].flatMap(({ file, captions: subs = {} }) => [file, ...Object.values(subs)])];
  const files = await Promise.all(
    [...new Set(names)].sort().map(async (name) => withLength({ name, file: join(out, name), ...(await hashOf(join(out, name))) })),
  );
  const { format, formatVersion, ...rest } = whole;
  const manifest = {
    format,
    formatVersion,
    storyId: before?.storyId ?? newId(), // a table that was changed is the same story
    ...rest,
    ...lengthOf(whole, whole.clips, {}),
    files: files.map(inList),
  };
  await writeFile(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  for (const { path } of before?.files ?? [])
    if (isPackagePath(path) && !files.some(({ name }) => name === path)) await rm(join(out, path), { force: true });
  return { manifest, sound };
}

/** What `kit.mjs import <folder> [--out <folder>]` does and says: { lines, wrong }. */
export async function importFilm(path, given, tell = () => {}) {
  const folder = resolve(path);
  const both = (one) => ({ lines: ['zh', 'en'].map((language) => said(one, language)), wrong: true }); // before there is a table nobody knows which of the two
  if (!(await stat(folder).catch(() => null))?.isDirectory()) return both({ key: 'no_folder', path });
  const files = await filesIn(folder);
  const { table, wrong: none } = await tableIn(files, folder);
  if (none) return both(none);
  const { language } = table;
  const out = resolve(given ?? join(dirname(folder), `${basename(folder)}-story`));
  const there = (await readdir(out, { recursive: true, withFileTypes: true }).catch(() => []))
    .filter((one) => !one.isDirectory())
    .map((one) => relative(out, join(one.parentPath, one.name)).split(sep).join('/'));
  const found = await looked(folder, files, table);
  if (out === folder || there.some((name) => !OURS.test(name))) found.wrong.push({ key: 'out_taken', path: typed(out) });
  if (found.wrong.some(isError)) return { lines: listed(found.wrong, language), wrong: true };

  const { manifest, sound } = await made(out, found, tell);
  const { gain, was, held } = sound;
  if (gain) found.wrong.push({ key: gain > 0 ? 'sound_up' : 'sound_down', gain: Math.abs(gain), was: String(was).replace('-', '−') });
  if (held) found.wrong.push({ key: 'sound_held', held });
  const source = await readStory(out);
  const checked = await check(source);
  if (checked.findings.some((one) => one.level === 'error')) return { lines: [report(source, checked)], wrong: true }; // the last word is the format's own checker's
  const { scenes, choices, endings, routes, routesCapped } = storyStats(manifest, manifest.clips);
  const zh = language === 'zh';
  const { title } = manifest.episode;
  const [play, pack] = [command('play', out), command('pack', out)];
  return {
    wrong: false,
    lines: [
      zh
        ? `《${title}》已生成：${scenes} 个片段，${choices} 处选择，${endings} 个结局${
            manifest.seconds ? `，时长 ${span(...manifest.seconds, 'zh')}` : ''
          }。${routesCapped ? '超过 ' : ''}${routes} 条路线，均可到达结局。`
        : `“${title}” is ready: ${count(scenes, 'clip')}, ${count(choices, 'choice')}, ${count(endings, 'ending')}${
            manifest.seconds ? `, ${span(...manifest.seconds)} to watch once` : ''
          }. ${routesCapped ? 'More than ' : ''}${routes} paths, and every one reaches an ending.`,
      ...listed(found.wrong, language),
      zh ? `本机试玩：${play}` : `Play it on this computer: ${play}`,
      zh ? `打包为可上传的文件：${pack}` : `Make it one file to upload: ${pack}`,
    ],
  };
}
