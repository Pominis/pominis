/**
 * A scene told in pictures as a film of OpenFilm, and its times back. With us the words lead and pictures hang on them (line, share of
 * the line); there everything stands at a second. Each line's place is written beside the film (lines.vtt), so the way back needs no guess.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import * as core from './core.mjs'; // whole: a Studio that runs while its files are renewed still has the core built before
import { clipSound, isFilm, isSeen, linesOf, namesIn, readingSeconds } from './core.mjs';
import { lastFrame } from './ends.mjs';
import { asCss, dressed as dressed_ } from './dress.mjs';
import { names } from './names.mjs';
import { SOUND } from './voices.mjs';
import { noted } from '../../pominis/money/level.mjs';
import { by } from './speak.mjs';
const run = promisify(execFile);
const round = (n) => Math.round(n * 1000) / 1000;
/** What ffprobe says of a file is asked for once, until the file is another one: a scene of twenty clips opens at once the second time. */
const measured = new Map();
async function once(what, file, ask) {
  const { size, mtimeMs } = await stat(file);
  const key = `${what} ${file}`;
  const known = measured.get(key);
  if (known?.of === `${size} ${mtimeMs}`) return known.said;
  const said = ask();
  measured.set(key, { of: `${size} ${mtimeMs}`, said });
  said.catch(() => measured.delete(key));
  return said;
}
export const seconds = (file) =>
  once('long', file, async () =>
    Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).stdout),
  );
/** How many pictures a second a clip has. */
export const rateOf = (file) =>
  once('rate', file, async () => {
    const ask = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'csv=p=0', file];
    const [all, by = 1] = (await run('ffprobe', ask)).stdout.trim().split('/').map(Number);
    return all / by || 0;
  });
const attr = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const UP = '../../';
const ownText = (story, id) => {
  const text = story.nodes[id].text;
  return (typeof text === 'string' ? text : text?.[story.languages.default]) ?? '';
};

/** The clips somebody has brought that are this scene (the format's `clips`), each where it begins, and how long all of them are; null: the scene is told in pictures or words. */
async function takeOf(root, story, id) {
  const all = await Promise.all(
    core
      .clipsIn(story.studio.clips[id]?.source)
      .map(async (item) => ({ item, long: round(await seconds(join(root, item)).catch(() => 0)) })),
  );
  const clips = [];
  let at = 0;
  for (const one of all)
    if (one.long) {
      clips.push({ ...one, at });
      at = round(at + one.long);
    }
  return clips.length ? { clips, long: at } : null;
}
/** What is said in a clip that came with captions: { language, cues, look }, in the language that is spoken; null: it came with none. */
export function broughtWords(story, id) {
  const { said, language, look } = story.studio.clips[id]?.source ?? {};
  if (!said) return null;
  const tag = [language, story.languages.default].find((one) => said[one]) ?? Object.keys(said)[0] ?? story.languages.default;
  return { language: tag, cues: said[tag] ?? [], look };
}
/** Where each line stands: as long as its voice and half a second, else its reading time (format, section 4); under a clip that is brought as the player spreads them over it (core/said.ts). */
async function timed(root, story, id, take = null) {
  const language = story.languages.default;
  const text = story.nodes[id].text;
  const brought = take && broughtWords(story, id);
  if (brought) {
    const rows = brought.cues.map(({ start, end, text: whole, look }) => {
      const length = round(end - start);
      return { whole, name: '', words: whole, from: start, length, stands: length, heard: null, look };
    });
    return { rows, end: take.long };
  }
  const lines = linesOf((typeof text === 'string' ? text : text?.[language]) ?? '', namesIn(story));
  if (take) {
    const all = lines.reduce((sum, { whole }) => sum + readingSeconds(whole), 0);
    let at = 0;
    const rows = lines.map(({ whole, name, words }) => {
      const length = round((take.long * readingSeconds(whole)) / all);
      const row = { whole, name, words, from: round(at), length, stands: length, heard: null };
      at += length;
      return row;
    });
    return { rows, end: take.long };
  }
  const spoken = story.studio.clips[id]?.voices?.[language] ?? {};
  const stays = new Map();
  for (const { item, from = 1, at: late = 0 } of story.studio.clips[id]?.pictures ?? [])
    if (isFilm(item)) {
      const own = await seconds(join(root, item)).catch(() => 0);
      const { name = '', words = '' } = lines[from - 1] ?? {};
      if (own) stays.set(from, Math.max(stays.get(from) ?? 0, own + late * readingSeconds(name + words)));
    } // a clip of their own is seen to its end
  let at = 0;
  const rows = [];
  const long = new Map(
    await Promise.all(lines.flatMap(({ whole }) => (spoken[whole] ? [seconds(join(root, spoken[whole])).then((n) => [whole, n])] : []))),
  );
  for (const [n, { whole, name, words }] of lines.entries()) {
    const voice = spoken[whole];
    const heard = voice ? long.get(whole) : null;
    const reading = readingSeconds(name + words);
    const length = heard ?? reading;
    const all = Math.max(length + (heard === null ? 0 : 0.5), stays.get(n + 1) ?? 0);
    rows.push({ whole, name, words, voice, from: round(at), length: round(length), stands: round(heard === null ? all : length), heard });
    at = round(at + all);
  }
  return { rows, end: at };
}
const place = (rows, { from = 1, at = 0 }) => round(rows[from - 1].from + rows[from - 1].length * at);

/** A picture fills the frame as in the player, from the first moment on: with its box written out no page has to measure it first. */
const filling = (story) => {
  const [w, h] = frameOf(story);
  return `left: 0px; top: 0px; width: ${w}px; height: ${h}px; object-fit: cover`;
};
/** The clips a scene is, by the names they have on its time line: film, film-2, film-3. */
export const TAKE = /^film(?:-\d+)?$/;
export const takeName = (n) => `film${n ? `-${n + 1}` : ''}`;
export const frameOf = (story) => (story.episode.aspect === '16:9' ? [1920, 1080] : [1080, 1920]);
/**
 * What a viewer sees of a picture that has a part of its own (the player's area.ts): laid so large and so far that this part fills the frame, which
 * is how somebody would do it here by hand, and what other editors understand. And how one that does not move goes slowly nearer, along, or away
 * (its story-player.css), about the middle of the frame: one after the other, a dissolve goes on with the same.
 */
/** How wide and how high a picture is. */
export const sizeOf = (file) =>
  once('size', file, async () => {
    const [w, h] = (
      await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file])
    ).stdout
      .trim()
      .split('x')
      .map(Number);
    return [w, h];
  });
async function placed(root, story, { item, video, area }) {
  if (!area) return filling(story);
  const [W, H] = frameOf(story);
  const [iw, ih] = await sizeOf(join(root, video ?? item)).catch(() => []);
  if (!iw || !ih) return filling(story);
  const [l, t, part] = area;
  const by = Math.max(W / (part * iw), H / (part * ih));
  const [w, h] = [iw * by, ih * by];
  const px = (n) => `${Math.round(n * 10) / 10}px`;
  const [x, y] = [W / 2 - (l + part / 2) * w, H / 2 - (t + part / 2) * h];
  return `left: ${px(x)}; top: ${px(y)}; width: ${px(w)}; height: ${px(h)}; object-fit: cover${
    video || isFilm(item) ? '' : `; --fx-ax: ${px(W / 2 - x - w / 2)}; --fx-ay: ${px(H / 2 - y - h / 2)}`
  }`;
}
const MOVES = [
  ['nearer', 18],
  ['along', 12],
  ['away', 12],
];
export const SLOWLY = `<style>
@keyframes nearer { from { scale: 1; animation-timing-function: linear } 33.3% { scale: 1.12; animation-timing-function: cubic-bezier(.1, .6, .4, 1) } to { scale: 1.16 } }
@keyframes along { from { translate: -5vw 0; scale: 1.12; animation-timing-function: linear } 37.5% { translate: 4vw 0; scale: 1.12; animation-timing-function: cubic-bezier(.1, .6, .5, 1) } to { translate: 5.5vw 0; scale: 1.12 } }
@keyframes away { from { scale: 1.12; animation-timing-function: linear } 37.5% { scale: 1.03; animation-timing-function: cubic-bezier(.1, .5, .5, 1) } to { scale: 1 } }
</style>
`;
function slow(pictures) {
  let turn = -1;
  let since = 0;
  return pictures.map((p) => {
    if (turn < 0 || !p.dissolve) {
      turn += 1;
      since = p.start;
    }
    const [name, long] = MOVES[turn % 3];
    return p.video || isFilm(p.item) ? '' : `; animation: ${name} ${long}s ${since < p.start ? `${round(since - p.start)}s ` : ''}both`;
  });
}
/** A time line made before that was so. */
export const filled = (film, story) =>
  film.replace(/(<(?:img|video) id="pic-\d+"[^>]* style=")object-fit: cover"/g, (_all, before) => `${before}${filling(story)}"`);

/**
 * The words on the picture as Play shows them: as large as there against the picture, in an upright one at the same height, with 8 % free at both sides, without
 * the name of who says it, and what nobody says in the letters of a book. As WebVTT says it (plugins/film/SPEC.md, Captions).
 */
const LOOK = { upright: { size: 5.28, foot: 74.3, width: 84 }, wide: { size: 3.54, foot: 90, width: 61 } }; // a wide film has them at its foot: nothing of a telephone lies there, and in the middle they stood on somebody's chest
const escaped = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wordsOf = ({ whole, name, words }) =>
  isSeen(whole) ? '\u00a0' : name ? escaped(core.shownLine?.({ name, words }).words ?? words) : `<c.told>${escaped(words)}</c>`;
/** A line of a scene in words alone: nobody is seen, so who says it stands before it, and what one would see is read. */
const toldOf = ({ whole, name }) => (name ? escaped(whole) : `<c.told>${escaped(core.asRead(whole))}</c>`);
/** What such a scene stands on: the quiet colour its story has in the player (player.css), as a page that is as long as its words. */
export const GROUND = 'ground.html';
const groundOf = (story) => {
  const hue = core.hueOf(core.pickText(story.episode.title, story.languages.default));
  return `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<style>html, body { margin: 0; height: 100%; } body { background: radial-gradient(130% 75% at 50% 28%, hsl(${hue} 38% 19%), hsl(${hue} 32% 7%) 82%); }</style>\n</head>\n<body>\n<script>window.film = { frame() {} };</script>\n</body>\n</html>\n`;
};
const lineLook = (story) => LOOK[story.episode.aspect === '16:9' ? 'wide' : 'upright'];
/** A look a caption brings with it, for the captions of a time line of this story. */
export const cssOf = (story, look) => asCss(look, lineLook(story).size);
/** A caption file as the lines of this story look, with nothing said: what another look is measured by. */
export const plainOf = (story) => `${headOf(story)}l1\n00:00:00.000 --> 00:00:01.000 ${SPOT}\n-\n`;
export function headOf(story, more = '') {
  const look = lineLook(story);
  const side = (100 - look.width) / 2;
  return `WEBVTT\n\nREGION\nid:words\nwidth:${look.width}%\nlines:4\nregionanchor:0%,100%\nviewportanchor:${side}%,${
    look.foot
  }%\n\nSTYLE\n::cue { font: 400 ${
    look.size
  }cqmin/1.6 -apple-system, "PingFang SC", "Helvetica Neue", sans-serif; color: #fff; background: none; text-shadow: 0 .06em .47em rgba(0, 0, 0, .75); word-break: keep-all; overflow-wrap: anywhere; text-wrap: balance;${
    more && ` ${more}`
  } }\n::cue(.told) { font-family: "Songti SC", "STSong", Georgia, serif; }\n\n`;
}
const SPOT = 'region:words align:left';
/** The captions of a time line made before that: their look, and names no longer before the words. Words somebody has changed in Cut stay theirs. */
export function dressed(vtt, story, id) {
  if (!/^WEBVTT/.test(vtt) || /^STYLE$/m.test(vtt)) return vtt;
  const text = story.nodes[id].text;
  const said = new Map(
    linesOf((typeof text === 'string' ? text : text?.[story.languages.default]) ?? '', namesIn(story)).map((line) => [line.whole, line]),
  );
  return (
    headOf(story) +
    vtt
      .replace(/^WEBVTT[^\n]*\n+/, '')
      .replace(
        /^([\d:.]+ --> [\d:.]+)[^\n]*\n([^\n]+)/gm,
        (_all, time, line) => `${time} ${SPOT}\n${said.has(line) ? wordsOf(said.get(line)) : line}`,
      )
  );
}

/** The clips of their own in a scene that are heard, each with the file its sound is in (core/own.ts): as the voice of its line, or as a noise at it. */
export function ownSounds(story, id) {
  const clip = story.studio.clips[id] ?? {};
  const lines = linesOf(ownText(story, id));
  const voices = clip.voices?.[story.languages.default] ?? {};
  return new Map(
    (clip.pictures ?? []).flatMap(({ item, video, from = 1 }) => {
      if (video || !isFilm(item)) return [];
      const { voice, noise } = clipSound(item);
      if (voices[lines[from - 1]?.whole] === voice) return [[item, voice]];
      return (clip.sounds ?? []).some((one) => one.item === noise && (one.from ?? 1) === from) ? [[item, noise]] : [];
    }),
  );
}
/** As loud as its sound was made when it came in. */
const volumeOf = (known) => {
  const by =
    known?.given?.lufs == null || known.lufs == null ? 1 : Math.min(4, Math.max(0.05, 10 ** ((known.lufs - known.given.lufs) / 20)));
  return Math.abs(by - 1) < 0.03 ? '' : ` volume="${Math.round(by * 100) / 100}"`;
};

/** What the plan calls its music and sounds. */
const pieces = async (root) => {
  try {
    const { music = {}, sounds = {}, beds = {} } = JSON.parse(await readFile(join(root, SOUND), 'utf8'));
    return Object.fromEntries(
      Object.entries({ music, sfx: sounds, bed: beds }).flatMap(([kind, all]) =>
        Object.entries(all).flatMap(([id, one]) => (typeof one?.name === 'string' ? [[`${kind}-${id}`, one.name]] : [])),
      ),
    );
  } catch {
    return {};
  }
};
export async function sceneToCut(root, story, id) {
  const clip = story.studio.clips[id] ?? {};
  const take = await takeOf(root, story, id);
  const { rows, end } = await timed(root, story, id, take);
  const pictures = (take ? [] : clip.pictures ?? []).map((p, i) => ({ ...p, n: i + 1, start: place(rows, p) }));
  const track = (title, body) => (body.length ? `<section title="${title}">\n${body.join('\n')}\n</section>` : '');
  const spoken = story.languages.default;
  const said = (words) => by(spoken, words);
  const called = names(story, spoken, await pieces(root));
  const name = (words) => ` data-name="${attr(words)}"`; // Cut shows it on the clip, in place of its file's name
  const speaks = ownSounds(story, id);
  const loud = noted(root); // a clip of their own has its sound in it there, as anywhere: who cuts it cuts both
  const goes = slow(pictures);
  const bare = !take && !pictures.length && end > 0;
  const seen = await Promise.all(
    pictures.map(async (p, i) => {
      const length = round((pictures[i + 1]?.start ?? end) - p.start);
      const fade = p.dissolve ? ` overrides='[{"fade":[0.4,0]}]'` : '';
      const box = await placed(root, story, p);
      const own_ = name(
        !p.video && isFilm(p.item)
          ? basename(p.item).replace(/(-plain)?\.\w+$/, '')
          : said({ zh: `第 ${p.n} 张图`, en: `Picture ${p.n}`, ja: `画像 ${p.n}`, ko: `그림 ${p.n}`, es: `Imagen ${p.n}` }),
      ); // a clip of their own by its file's name
      const film = p.video ?? (isFilm(p.item) ? p.item : null);
      if (!film)
        return `  <img id="pic-${p.n}"${own_} src="${attr(UP + p.item)}#t=0,${length}" at="${p.start}" style="${box}${goes[i]}"${fade}>`;
      if (!p.video || rows[(p.from ?? 1) - 1].voice === clipSound(p.video).voice) {
        // their own clip, and one in which somebody says the line, plays as it is, and then stands on its last picture, as in the player
        const own = Math.min(await seconds(join(root, film)), length);
        const rest = round(length - own);
        const end = rest > 0.04 ? await lastFrame(root, film) : null;
        return `  <video id="pic-${p.n}"${own_} src="${attr(UP + film)}#t=0,${round(own)}" at="${p.start}"${
          speaks.has(p.item) ? volumeOf(loud[speaks.get(p.item)]) : ' volume="0"'
        } style="${box}"${fade}></video>${
          end ? `\n  <img id="pic-${p.n}-end"${own_} src="${attr(UP + end)}#t=0,${rest}" at="${round(p.start + own)}" style="${box}">` : ''
        }`;
      }
      const long = Math.min(await seconds(join(root, film)), length); // shorter than its place: slowed, as nothing there holds a last frame
      return `  <video id="pic-${p.n}"${own_} src="${attr(UP + film)}#t=0,${round(long)}" at="${p.start}"${
        long < length ? ` speed="${round(long / length)}"` : ''
      } volume="0" style="${box}"${fade}></video>`;
    }),
  );
  const music = story.nodes[id].music && story.studio.music?.[story.nodes[id].music]?.item;
  const roundsOf = async (item, from) => {
    const long = await seconds(join(root, item)).catch(() => 0);
    return long > 1 && end - from > long + 0.5
      ? Array.from({ length: Math.ceil((end - from) / long) }, (_, n) => [
          round(from + n * long),
          Math.min(long, round(end - from - n * long)),
        ])
      : [[from, round(end - from)]];
  }; // a loop, as in the player
  const rounds = music ? await roundsOf(music, 0) : [];
  const beds = await Promise.all(
    (clip.sounds ?? []).flatMap((s, i) => (s.loop ? [roundsOf(s.item, place(rows, s)).then((all) => [s, i + 1, all])] : [])),
  );
  const parts = [
    `<section title="Lines">\n  <track kind="captions" src="lines.vtt" srclang="${story.languages.default}" label="Lines">\n</section>`,
    track(
      'Picture',
      take
        ? take.clips.map(
            ({ item, long, at }, n) =>
              `  <video id="${takeName(n)}"${name(basename(item))} src="${attr(UP + item)}#t=0,${long}" at="${at}" style="${filling(
                story,
              )}"></video>`,
          )
        : bare
        ? [
            `  <iframe id="ground"${name(
              said({ zh: '底色', en: 'Ground', ja: '背景色', ko: '바탕색', es: 'Fondo' }),
            )} src="${GROUND}#t=0,${end}" at="0"></iframe>`,
          ]
        : seen,
    ) || '<section title="Picture">\n</section>', // empty, but there: the first clip that is let go goes into it, and nothing moves
    track(
      'Voice',
      rows.flatMap((r, i) =>
        r.voice && ![...speaks.values()].includes(r.voice)
          ? [`  <audio id="line-${i + 1}"${name(r.whole)} src="${attr(UP + r.voice)}" at="${r.from}"></audio>`]
          : [],
      ),
    ),
    ...(clip.sounds ?? []).flatMap((s, i) =>
      s.loop || [...speaks.values()].includes(s.item)
        ? []
        : [
            track(`Sound ${i + 1}`, [
              `  <audio id="sound-${i + 1}"${name(
                called(
                  s.item,
                  said({ zh: `音效 ${i + 1}`, en: `Sound ${i + 1}`, ja: `効果音 ${i + 1}`, ko: `효과음 ${i + 1}`, es: `Sonido ${i + 1}` }),
                ),
              )} src="${attr(UP + s.item)}" at="${place(rows, s)}" volume="0.8"></audio>`,
            ]),
          ],
    ),
    ...beds.map(([s, n, all]) =>
      track(
        said({ zh: '环境', en: 'Ambience', ja: '環境', ko: '환경', es: 'Ambiente' }),
        all.map(
          ([at, length], m) =>
            `  <audio id="bed-${n}${m ? `-${m + 1}` : ''}"${name(
              called(s.item, said({ zh: '环境声', en: 'Ambience', ja: '環境音', ko: '환경음', es: 'Ambiente' })),
            )} src="${attr(UP + s.item)}#t=0,${length}"${at ? ` at="${at}"` : ''}></audio>`,
        ),
      ),
    ),
    music
      ? track(
          'Music',
          rounds.map(
            ([at, length], n) =>
              `  <audio id="music${n ? `-${n + 1}` : ''}"${name(
                called(music, said({ zh: '音乐', en: 'Music', ja: '音楽', ko: '음악', es: 'Música' })),
              )} src="${attr(UP + music)}#t=0,${length}"${at ? ` at="${at}"` : ''} volume="0.25"></audio>`,
          ),
        )
      : '',
  ].filter(Boolean);
  const [w, h] = frameOf(story);
  const clock = (s) => new Date(s * 1000).toISOString().slice(11, 23);
  const brought = take && broughtWords(story, id);
  const own_ = brought ? rows.flatMap((r, i) => (r.look ? [`::cue(#l${i + 1}) { ${cssOf(story, r.look).rule} }\n`] : [])) : [];
  const top = headOf(story, brought ? cssOf(story, brought.look).rule : '').replace(/\n\n$/, `\n${own_.join('')}\n`);
  const spot = (r) => (brought && cssOf(story, { ...brought.look, ...r.look }).settings) || SPOT;
  return {
    seconds: end,
    of: {
      lines: rows.map(({ whole }) => whole),
      pictures: pictures.map(({ item, video, from = 1, at = 0 }) => ({ item, ...(video ? { video } : {}), from, at })),
      sounds: (clip.sounds ?? []).map(({ item, loop, from = 1, at = 0 }) => ({ item, ...(loop ? { loop } : {}), from, at })),
      ...(take ? { films: take.clips.map(({ item }) => item) } : {}),
    }, // by what they are, for join.mjs
    film: `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=${w}, height=${h}">\n${
      goes.some(Boolean) ? SLOWLY : ''
    }</head>\n<body>\n${parts.join('\n')}\n</body>\n</html>\n`,
    captions: `${top}${rows
      .map(
        (r, i) =>
          `l${i + 1}\n${clock(r.from)} --> ${clock(round(r.from + r.stands))} ${spot(r)}\n${
            brought ? escaped(r.words) : take && !r.name ? '\u00a0' : (bare ? toldOf : wordsOf)(r)
          }\n`,
      )
      .join('\n')}`,
    ...(bare ? { ground: groundOf(story) } : {}),
  };
}

const secondsOf = (s) => s.split(':').reduce((a, b) => a * 60 + Number(b), 0);
/** Where each line of a film stands, and its words, by its captions. */
export const rowsOf = (vtt) =>
  [...vtt.matchAll(/([\d:.]+) --> ([\d:.]+)[^\n]*\n([^\n]+(?:\n[^\n]+)*)/g)].map((m) => ({
    from: secondsOf(m[1]),
    to: secondsOf(m[2]),
    words: m[3]
      .replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim(),
  }));
/**
 * From when to when each line of the scene stands, by the names of its captions: one that was divided goes on to the end of its last part, one that
 * was taken away stands between its neighbours, and one somebody has added is no line.
 */
export function lineRows(vtt, count) {
  const cues = [...vtt.matchAll(/(?:^|\n)([^\n]*)\n([\d:.]+) --> ([\d:.]+)/g)].map(([, id, from, to]) => ({
    id: id.trim(),
    from: secondsOf(from),
    to: secondsOf(to),
  }));
  if (!cues.some((one) => /^l\d+$/.test(one.id))) return rowsOf(vtt);
  const by = new Map(cues.map((one) => [one.id, one]));
  const found = Array.from({ length: count }, (_, n) => by.get(`l${n + 1}`) ?? null);
  const others = cues.filter((one) => !/^l\d+$/.test(one.id));
  const rows = found.map((one, n) => {
    if (!one) return null;
    const next = found.slice(n + 1).find(Boolean)?.from ?? Infinity;
    let to = one.to;
    for (const part of others) if (Math.abs(part.from - to) < 0.02 && part.to <= next + 0.02) to = part.to;
    return { from: one.from, to };
  });
  return rows.map((one, n) => {
    if (one) return one;
    const before = rows.slice(0, n).findLast(Boolean)?.to ?? 0;
    const next = rows.slice(n + 1).find(Boolean)?.from ?? before + 1;
    const gone = [];
    for (let m = n; m >= 0 && !rows[m]; m -= 1) gone.unshift(m);
    for (let m = n + 1; m < rows.length && !rows[m]; m += 1) gone.push(m);
    const each = Math.max(0.1, next - before) / gone.length;
    const at = before + each * gone.indexOf(n);
    return { from: round(at), to: round(at + each) };
  });
}
const GLANCE = 0.5; // seconds a picture is seen at least that has to share the end of a line with others
/**
 * The pictures of a scene one after the other. What lies in a pause there begins with the end of the line before it in the story, which knows no pauses;
 * when several do (a picture was taken out, and the others moved up), only one of them can have that moment: the others come shortly before it. Two at
 * one moment are no scene, and the whole cut was refused.
 */
function apart(pictures, long) {
  const [line, share] = [(one) => one.from ?? 1, (one) => one.at ?? 0];
  const list = [...pictures];
  const set = (n, at) => {
    const { at: _was, ...one } = list[n];
    list[n] = { ...one, ...(at > 0 ? { at: round(at) } : {}) };
  };
  const step = (one) => Math.min(GLANCE / long(line(one)), 1 / (list.filter((other) => line(other) === line(one)).length + 1));
  const close = (a, b) => line(a) === line(b) && share(a) > share(b) - 0.001;
  for (let n = list.length - 2; n >= 0; n -= 1) if (close(list[n], list[n + 1])) set(n, Math.max(0, share(list[n + 1]) - step(list[n])));
  for (let n = 1; n < list.length; n += 1) if (close(list[n - 1], list[n])) set(n, share(list[n - 1]) + step(list[n]));
  return list;
}
const field = (tag, name) =>
  new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`)
    .exec(tag)
    ?.slice(1)
    .find((v) => v !== undefined);
export function backFromCut(story, id, film, vtt) {
  if (story.studio.clips[id]?.source) return { ops: [], same: true }; // a clip that was brought: what was done to it is seen when it is drawn, and the story has no picture to move
  const rows = lineRows(vtt, linesOf(ownText(story, id)).length).map(({ from, to }) => ({ from, length: to - from }));
  const clip = story.studio.clips[id] ?? {};
  const moment = (at) => {
    let i = rows.findIndex((r, n) => at < (rows[n + 1]?.from ?? Infinity) - 0.0015);
    if (i < 0) i = rows.length - 1;
    const share = Math.min(1, Math.max(0, round((at - rows[i].from) / rows[i].length)));
    return { ...(i ? { from: i + 1 } : {}), ...(share > 0.004 ? { at: share } : {}) };
  };
  const near = (a, b) => (a.from ?? 1) === (b.from ?? 1) && Math.abs((a.at ?? 0) - (b.at ?? 0)) < 0.004;
  const clips = [...film.matchAll(/<(img|video|audio|iframe)\b[^>]*>/g)].map(([tag]) => ({
    tag,
    name: field(tag, 'id') ?? '?',
    at: Number(field(tag, 'at') ?? 0),
  }));
  /** The pictures or sounds that are still there, in their order there, each with the number it had. */
  const taken = (kind, list = []) =>
    clips
      .filter((c) => c.name.startsWith(`${kind}-`))
      .sort((a, b) => a.at - b.at)
      .flatMap((c) => {
        const n = Number(c.name.slice(kind.length + 1));
        const was = list[n - 1];
        if (!was) return [];
        const { from: _f, at: _a, dissolve: _d, ...rest } = was;
        const now = moment(c.at);
        const fades = kind === 'pic' && /"fade":\s*\[\s*0*\.?[1-9]/.test(field(c.tag, 'overrides') ?? '');
        if (near(was, now) && fades === Boolean(was.dissolve)) return [{ n, one: was }]; // nobody has moved it
        return [
          {
            n,
            one: {
              ...rest,
              ...(near(was, now)
                ? { ...(was.from !== undefined ? { from: was.from } : {}), ...(was.at !== undefined ? { at: was.at } : {}) }
                : now),
              ...(fades ? { dissolve: true } : {}),
            },
          },
        ];
      });
  const seen = taken('pic', clip.pictures);
  const pictures = apart(
    seen.map(({ one }) => one),
    (line) => rows[line - 1]?.length || 1,
  );
  const all = clip.sounds ?? [];
  const with_ = new Set(ownSounds(story, id).values());
  const has = (item) => pictures.some((one) => isFilm(one.item) && clipSound(one.item).noise === item);
  const heard = [
    ...all.flatMap((one, n) =>
      with_.has(one.item) && !clips.some((c) => c.name === `sound-${n + 1}`)
        ? has(one.item)
          ? [{ n: n + 1, one }]
          : []
        : one.loop && clips.some((c) => c.name === `bed-${n + 1}` || c.name.startsWith(`bed-${n + 1}-`))
        ? [{ n: n + 1, one }]
        : [],
    ),
    ...taken('sound', all),
  ] // the place goes on under all of it: it is there, or taken away
    .sort(({ n: a, one: x }, { n: b, one: y }) =>
      x === all[a - 1] && y === all[b - 1] ? a - b : (x.from ?? 1) - (y.from ?? 1) || (x.at ?? 0) - (y.at ?? 0),
    );
  const sounds = heard.map(({ one }) => one);
  if (pictures[0] && pictures[0] !== clip.pictures?.[0]) {
    const { from: _f, at: _a, ...first } = pictures[0];
    pictures[0] = first;
  } // the first one stands from the beginning (section 5)
  const ops = [
    ...(JSON.stringify(pictures) !== JSON.stringify(clip.pictures ?? [])
      ? [{ op: 'setPictures', node: id, pictures: pictures.length ? pictures : null }]
      : []),
    ...(JSON.stringify(sounds) !== JSON.stringify(all) ? [{ op: 'setSounds', node: id, sounds: sounds.length ? sounds : null }] : []),
  ];
  const order = { pic: seen.map(({ n }) => n), sound: heard.map(({ n }) => n) };
  const moved = [order.pic, order.sound].some((list) => list.some((n, at) => n !== at + 1));
  return { ops: core.withClipSounds?.(story, ops) ?? ops, same: ops.length === 0, ...(moved ? { order } : {}) }; // a clip of their own takes its sound along
}
/** The clips of a time line called by the places their pictures and sounds have in the story now. `order`: the old numbers in their new order. */
export function renumbered(film, { pic, sound }) {
  const to = new Map([
    ...pic.map((n, at) => [`pic-${n}`, `pic-${at + 1}`]),
    ...sound.flatMap((n, at) => [
      [`sound-${n}`, `sound-${at + 1}`],
      [`bed-${n}`, `bed-${at + 1}`],
    ]),
  ]);
  return film
    .replace(/(\sid=")((?:pic|sound|bed)-\d+)(?=["-])/g, (_all, head, one) => head + (to.get(one) ?? one))
    .replace(/\b(?:pic|sound|bed)-\d+(?=--)/g, (one) => to.get(one) ?? one);
}

const unquote = (text) =>
  text
    ?.replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
const HEARD = /^(?:line|sound|music|bed)(?:-\d+)*$/;
/** A film as its clips, by name: what each says of itself, and the flags of the track it is on. */
function read(film) {
  const clips = new Map();
  let track = '';
  for (const [tag, kind] of film.matchAll(/<(section|img|video|audio|iframe)\b[^>]*>/g)) {
    if (kind === 'section') {
      track = /\s(hidden|muted)(?=[\s>=])/.exec(tag)?.[1] ?? '';
      continue;
    }
    const says = Object.fromEntries(
      [...tag.matchAll(/\s([a-z-]+)(?:=(?:"([^"]*)"|'([^']*)'))?(?=[\s>])/g)].map(([, name, a, b]) => [name, unquote(a ?? b) ?? true]),
    );
    const [src, part = ''] = String(says.src ?? '').split('#');
    const [from = 0, to] = (/t=([\d.,]+)/.exec(part)?.[1] ?? '').split(',').map(Number);
    clips.set(says.id ?? src, {
      kind,
      src,
      from: from || 0,
      to,
      at: Number(says.at ?? 0),
      speed: Number(says.speed ?? 1),
      track,
      says,
      style: Object.fromEntries(
        (says.style ?? '')
          .split(/;(?![^(]*\))/)
          .map((one) => [
            one.slice(0, one.indexOf(':')).trim(),
            one
              .slice(one.indexOf(':') + 1)
              .trim()
              .replace(/\b0px\b/g, '0'),
          ])
          .filter(([name]) => name),
      ),
    });
  }
  return clips;
}
const LOOKS = [
  ['crop', /^(object-|clip-path|mask)/],
  ['box', /^(left|top|width|height|rotate|border-radius)$/],
  ['motion', /^animation/],
  ['look', /./],
];
/**
 * What somebody has done in Cut beyond moving times, in a word for each kind (src/cutting.tsx has them in the person's language): a viewer sees and
 * hears it only when the scene is drawn as a video. `made`, `madeVtt`: the time line as it was made of the story.
 */
export function beyond(made, madeVtt, film, vtt) {
  const [was, now] = [read(made), read(film)];
  const found = new Set();
  const [rows, before] = [rowsOf(vtt), rowsOf(madeVtt)];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [name, one] of now) {
    const old = was.get(name);
    if (!old) {
      found.add({ iframe: 'text', audio: 'audio' }[one.kind] ?? 'clip');
      continue;
    }
    if (one.src !== old.src) found.add('swap');
    if (one.says.disabled !== old.says.disabled || one.track !== old.track) found.add('off');
    if (one.speed !== old.speed || one.says.reverse) found.add('speed');
    const [a, b] = [one, old].map(({ says }) => {
      try {
        return Object.assign({}, ...JSON.parse(says.overrides ?? '[]'));
      } catch {
        return {};
      }
    });
    if (one.says.volume !== old.says.volume || one.says.muted || !same(a.volume, b.volume)) found.add('volume');
    if (!same(a.fade ?? [0, 0], b.fade ?? [0, 0]) && !(/^pic-/.test(name) && same([0.4, 0], a.fade)) && !(b.fade && !a.fade))
      found.add('fade'); // a dissolve is the story's, too
    const heard = HEARD.test(name);
    if (
      (one.kind !== 'img' && Math.abs(one.from - old.from) > 0.02) ||
      ((heard || TAKE.test(name)) && one.to !== undefined && old.to !== undefined && Math.abs(one.to - old.to) > (heard ? 0.05 : 0.02))
    )
      found.add('start');
    if (heard && !/^(sound|bed)/.test(name) && Math.abs(one.at - old.at) > 0.05) found.add(name.startsWith('line') ? 'place' : 'music');
    if (TAKE.test(name) && Math.abs(one.at - old.at) > 0.05) found.add('start');
    for (const key of new Set([...Object.keys(one.style), ...Object.keys(old.style)]))
      if (one.style[key] !== old.style[key]) found.add(LOOKS.find(([, which]) => which.test(key))[0]);
  }
  for (const name of was.keys())
    if (!now.has(name) && !/^(pic|sound|bed)-/.test(name))
      found.add(TAKE.test(name) ? 'swap' : name.startsWith('line') ? 'voice' : 'music');
  if (
    !same(
      rows.map((one) => one.words),
      before.map((one) => one.words),
    )
  )
    found.add('words');
  const [worn, wore] = [vtt, madeVtt].map((one) => dressed_(one, madeVtt, /width=1920/.test(made)));
  const lookAt = new Map(wore.captions.map((one) => [one.text, one.look]));
  if (
    wore.changed // single ones came with a look of their own
      ? !same(worn.look, wore.look) || worn.captions.some((one) => lookAt.has(one.text) && !same(one.look, lookAt.get(one.text)))
      : worn.changed
  )
    found.add('dress');
  if (
    rows.length === before.length &&
    rows.some((one, at) => Math.abs(one.from - before[at].from) > 0.05 || Math.abs(one.to - before[at].to) > 0.05)
  )
    found.add('place');
  if ([...film.matchAll(/<track\b/g)].length > [...made.matchAll(/<track\b/g)].length) found.add('tongue');
  const end = (all) => Math.max(0, ...[...all.values()].map((one) => one.at + ((one.to ?? one.from) - one.from) / one.speed));
  if (end(now) - end(was) > 1 || end(was) - end(now) > 0.3) found.add('length');
  // the last picture stands to the end in the story: one that was cut shorter there is seen so only in a video
  const [last, once] = [now, was].map(
    (all) =>
      [...all]
        .filter(([name]) => name.startsWith('pic-'))
        .map(([name, one]) => ({
          name,
          end: one.at + ((one.to ?? one.from) - one.from) / one.speed,
          long: (one.to ?? one.from) - one.from,
        }))
        .sort((x, y) => y.end - x.end)[0],
  );
  if (last && last.name === once?.name && Math.abs(last.end - once.end) > 0.3 && Math.abs(last.long - once.long) > 0.3) found.add('length');
  return [...found];
}
/** The music is as the story has it: it need not be in the video, and goes on from the scene before. */
export const musicTouched = (made, film) => {
  const [was, now] = [made, film].map((text) =>
    JSON.stringify(
      [...read(text)]
        .filter(([name]) => /^music/.test(name))
        .map(([name, one]) => [
          name,
          one.src,
          one.from,
          one.to,
          one.at,
          one.track,
          one.says.volume,
          one.says.muted,
          one.says.disabled,
          one.says.overrides,
          one.speed,
        ]),
    ),
  );
  return was !== now;
};
/** The film to be drawn: without its captions, which the player shows (`captions`: with them), and without the story's own music. */
export const toDraw = (film, music, captions = false) =>
  film.replace(/<section\b[^>]*>[\s\S]*?<\/section>\n?/g, (one) => {
    const rest = (captions ? one : one.replace(/\s*<track\b[^>]*>/g, '')).replace(
      /\s*<audio\b[^>]*\bid="music(?:-\d+)?"[^>]*><\/audio>/g,
      (tag) => (music ? tag : ''),
    );
    return /<(img|video|audio|iframe|track)\b/.test(rest) ? rest : '';
  });
