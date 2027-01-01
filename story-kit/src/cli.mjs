#!/usr/bin/env node
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './check.mjs';
import { ending, held } from './ending.mjs';
import { importFilm } from './import.mjs';
import { meet } from './meet.mjs';
import { pickText } from '../../plugins/story/core.mjs';
import { begin } from './new.mjs';
import { asCalled, command, page as told } from './next.mjs';
import { packSeries, packStory } from './pack.mjs';
import { play, show } from './play.mjs';
import { KitError, readStory } from './read.mjs';
import { report, tongue } from './say.mjs';
import { begunHere, judged, writing } from './write.mjs';

const HELP = `node kit.mjs new    <new folder>          create a small story that plays, to start from
node kit.mjs check  <story>               check that every path reaches an ending and that the files are right; says what to do next
                                      --json: output for programs; --strict: warnings count as errors; --lang zh: in Chinese
node kit.mjs meet   <story>               list the places where paths meet again, for someone other than the author to proofread
node kit.mjs play   <story> [--port n]    play it in a browser on this computer; the page reloads when you save (--quiet: only print the address)
node kit.mjs pack   <story> [out]         make out.html (text only), out.zip or a folder: opens with a double click, works on any web host
node kit.mjs pack   <episode> <episode>… --out <out>   pack the episodes of a series in one ZIP or folder, each leading to the next
node kit.mjs ending <story> <new folder>  open someone else's story to write your own ending
node kit.mjs import <folder> [--out <new folder>]   turn finished clips and a table of what leads where (template/) into a story; needs ffmpeg

<story>: a story.json, a folder with a story.json or the outline.json of a new story, or a packed story (.html, .zip). ${
  told('format') ?? 'FORMAT.md'
} describes the format.
Exit codes: 0 success, 1 a problem with the story, 2 wrong usage.`;

const player = join(dirname(fileURLToPath(import.meta.url)), 'player');
const words = process.argv.slice(2);
const port = words.includes('--port') ? Number(words.splice(words.indexOf('--port'), 2)[1]) : undefined;
const to = words.includes('--out') ? words.splice(words.indexOf('--out'), 2)[1] : undefined;
const asked = words.includes('--lang') ? words.splice(words.indexOf('--lang'), 2)[1] : undefined;
/** What a check says is in the language somebody asks for, else in that of their terminal: English or Chinese. */
const language = tongue(asked || process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG);
const [json, quiet, strict] = ['--json', '--quiet', '--strict'].map((one) => words.includes(one));
const strange = words.filter((one) => one.startsWith('-') && !/^(--(json|quiet|strict|help|version)|-h|-v)$/.test(one));
const [what, path, ...rest] = words.filter((one) => !one.startsWith('-') || one === '-');
const [out] = rest;
const print = (lines) => console.log(lines.join('\n'));

/** The story; a project of the Studio is packed first, into a folder that goes again. */
async function open() {
  const source = await readStory(path);
  if (!source.project) return source;
  const folder = await mkdtemp(join(tmpdir(), 'story-'));
  console.error('A project of the Studio: preparing its pictures and voices (ffmpeg).');
  await packStory(source, folder, player);
  return { ...(await readStory(folder)), path: folder, close: () => rm(folder, { recursive: true, force: true }) };
}

const COMMANDS = {
  async new() {
    print(await begin(path, language));
  },
  async check() {
    if (json) {
      const found = await open().then(
        (source) => check(source, language).finally(source.close),
        (error) => {
          if (!(error instanceof KitError)) throw error;
          return {
            findings: [{ code: 'unreadable', level: 'error', place: '', text: error.message }],
            stats: null,
            speaks: [],
            choices: [],
            sameLast: [],
          };
        },
      );
      console.log(JSON.stringify(found, null, 1));
      process.exitCode = found.findings.some((one) => strict || one.level === 'error') ? 1 : 0;
      return;
    }
    const begun = await writing(path);
    if (begun?.lines) {
      print(begun.lines);
      process.exitCode = begun.wrong ? 1 : 0;
      return;
    }
    const source = await open();
    const found = await check(source, language);
    await source.close();
    const wrong = found.findings.some((one) => one.level === 'error');
    const theirs = wrong ? null : await held(source, path);
    const outline = await begunHere(source);
    print([
      ...(begun?.made ? [begun.made] : []),
      report({ ...source, path }, found, language),
      ...(wrong ? [`Then: ${command('check', path)}`] : theirs ? theirs.lines : outline ? judged(path, source, outline) : []),
    ]);
    process.exitCode = wrong || theirs?.wrong || (strict && found.findings.length) ? 1 : 0;
  },
  async meet() {
    const source = await open();
    print(meet(source, path, rest));
    await source.close();
  },
  async play() {
    const source = await open();
    const end = async () => {
      await running.close();
      await source.close();
      process.exit(0);
    };
    const running = await play(source.path, { player, port, language, log: (text) => console.log(`\n${text}`), left: end });
    console.log(
      `\n→ ${running.address}   (process ${
        process.pid
      }; Ctrl-C ends it, and it ends by itself when the page has been closed for an hour)\nIt follows the file: what is saved in the story is there at once. A file to send: ${command(
        'pack',
        path,
      )}`,
    );
    if (!quiet) show(running.address);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, end);
  },
  async pack() {
    /** A story that can be packed: what is wrong with it is said first. */
    const good = async (path) => {
      const source = await readStory(path);
      if (source.project) return source;
      const found = await check(source, language);
      if (found.findings.length) console.error(report(source, found, language));
      if (found.findings.some((one) => one.level === 'error')) throw new KitError('Nothing was packed.');
      return source;
    };
    if (to && rest.length) {
      const sources = [];
      for (const one of [path, ...rest]) sources.push(await good(one));
      const made = await packSeries(sources, to, player);
      for (const one of sources) await one.close?.();
      return print([
        `${made.out}: ${made.files} files, ${made.episodes.length} episodes, ${made.episodes.join(' → ')}. ${
          /\.zip$/i.test(made.out) ? 'Unpack it, then open' : 'Open'
        } index.html in it with a double click, or put the folder on any web space.`,
        ...made.notes,
      ]);
    }
    const source = await good(path);
    const { out: file, files, left, manifest } = await packStory(source, out ?? to, player);
    await source.close?.();
    for (const one of left) console.error(`not made yet: ${one.what} in ${one.scene ?? 'the music'}`);
    const { credits: { author, remix } = {}, parents = [], languages } = manifest;
    const say = (value) => pickText(value ?? '', languages.default);
    const unsaid = [
      !author && 'who made it (`author`)',
      remix === undefined && 'whether others may write their own ending (`remix`)',
    ].filter(Boolean);
    const { size } = await stat(file);
    const page = /\.html?$/i.test(file);
    print([
      `${out ? file : resolve(file)}: ${page ? 'the whole story in one page' : `${files} files`}${
        page || /\.zip$/i.test(file) ? `, ${(size / 1e6).toFixed(1)} MB` : ''
      }. ${
        source.story && !source.story.storyId
          ? `The story now has a storyId, ${manifest.storyId}. Leave it in: every later version keeps it.`
          : `Its storyId is ${manifest.storyId}.`
      }`,
    ]);
    print([
      page
        ? 'It opens with a double click, offline. Uploaded to any web space, it can be opened on a phone, too.'
        : `${
            /\.zip$/i.test(file) ? 'Unpack it, then open index.html' : 'Open index.html in it'
          } with a double click, offline. Uploaded to any web space as a folder, it can be opened on a phone, too.`,
      ...(unsaid.length
        ? [
            `It does not say ${unsaid.join(
              ' and ',
            )}. Put it into the story, { "credits": { "author": "Ada", "remix": true } }, and pack it again; if the story is somebody else's, ask them first.`,
          ]
        : []),
      ...(parents.at(-1)?.options
        ? [
            `Send it to ${
              say(parents.at(-1).author) || 'the author of the first story'
            }, too: their Studio takes your ending into the story, under your name; without the Studio their assistant can copy what lies behind ${parents
              .at(-1)
              .options.join(' and ')}.`,
          ]
        : []),
    ]);
  },
  async ending() {
    const source = await open();
    print(await ending(source, out));
    await source.close();
  },
  async import() {
    const { lines, wrong } = await importFilm(path, to, (name, n, of) => console.error(`${n}/${of}  ${name}`));
    print(lines);
    process.exitCode = wrong ? 1 : 0;
  },
};
const needs = { ending: 2 };
/** The kit's own number, and the version of the format it reads. */
const VERSION = 'KIT_VERSION';

try {
  if (words.some((one) => one === '--version' || one === '-v')) console.log(VERSION);
  else if (strange.length) {
    console.error(asCalled(`There is no ${strange.join(', ')}. \`node kit.mjs --help\` says what there is.`));
    process.exitCode = 2;
  } else if (Object.hasOwn(COMMANDS, what ?? '') && [path, ...rest].filter(Boolean).length >= (needs[what] ?? 1)) await COMMANDS[what]();
  else {
    console.log(asCalled(HELP));
    process.exitCode = (what && what !== 'help') || (!what && !words.length) ? 2 : 0;
  }
} catch (error) {
  if (error instanceof KitError) console.error(error.message);
  else if (error.code === 'words_wrong') console.error(error.message);
  else if (error.code === 'no_ffmpeg') console.error('This needs ffmpeg: https://ffmpeg.org');
  else throw error;
  process.exitCode = 1;
}
