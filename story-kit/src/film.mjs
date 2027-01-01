/** The clips of a finished film: what each is like, as an editor would want to know it, and how it comes into the format. Needs ffmpeg. */
import { MediaError, boxes, finished, isFinished, loud, probe, run } from '../../plugins/story/pack/media.mjs';

const STAGES = { '16:9': 16 / 9, '9:16': 9 / 16 };
const LOOKS = 9; // pictures of a clip that are looked at for black bars
const GRID = 180;
const BLACK = 24; // of 255: black as cameras and programs write it, with some noise
const SEEN = 48;

/** The rows, or the columns, that are black in every picture, at both ends: their share of the picture; 0 where there are none. A dark scene has no such edge. */
export function barred(most) {
  const lit = most.findIndex((value) => value > BLACK);
  const unlit = most.length - 1 - most.findLastIndex((value) => value > BLACK);
  if (lit < 4 || unlit < 4 || Math.abs(lit - unlit) > 4) return 0;
  return Math.max(most[lit], most[lit + 1]) > SEEN || Math.max(most.at(-1 - unlit), most.at(-2 - unlit)) > SEEN
    ? Math.round((50 * (lit + unlit)) / most.length)
    : 0;
}
async function barsOf(path, seconds) {
  const [rows, columns] = [new Array(GRID).fill(0), new Array(GRID).fill(0)];
  for (let n = 0; n < LOOKS; n += 1) {
    const at = ((seconds * (n + 0.5)) / LOOKS).toFixed(3);
    const how = ['-frames:v', '1', '-vf', `scale=${GRID}:${GRID}:flags=area,format=gray`, '-f', 'rawvideo', '-'];
    const { out } = await run('ffmpeg', ['-v', 'error', '-nostdin', '-ss', at, '-i', path, '-map', '0:v:0', ...how]);
    for (let y = 0; y < GRID && out.length >= GRID * GRID; y += 1)
      for (let x = 0; x < GRID; x += 1) {
        const value = out[y * GRID + x];
        if (value > rows[y]) rows[y] = value;
        if (value > columns[x]) columns[x] = value;
      }
  }
  return { top: barred(rows), side: barred(columns) };
}

/** { seconds, width, height, ready, sound: { lufs, peak } | null, bars: { top, side }, rate } of a clip; throws MediaError where it is none. */
export async function lookedAt(path, bytes) {
  const facts = await probe(path);
  const { video, audio, seconds } = facts;
  if (!video) throw new MediaError('no_video', path);
  const long = seconds ?? video.seconds;
  if (!long || !video.width) throw new MediaError('ffmpeg', path);
  const outer = (await boxes(path)).map(([name]) => name);
  const quarter = video.turned; // a phone writes an upright film lying down, and says so
  return {
    seconds: long,
    width: quarter ? video.height : video.width,
    height: quarter ? video.width : video.height,
    // as it is: every player takes it, its index stands at the front, and it says nothing of where and with what it was made
    ready:
      isFinished(facts) &&
      outer.includes('moov') &&
      outer.indexOf('moov') < outer.indexOf('mdat') &&
      Object.keys(facts.tags).every((tag) =>
        /^(major_brand|minor_version|compatible_brands|encoder|creation_time|aigc|copyright)$/i.test(tag),
      ),
    sound: audio ? await loud(path) : null,
    bars: await barsOf(path, long),
    rate: (bytes * 8) / long / 1e6,
  };
}

/** Upright or wide, as most of the film is. */
export function stageOf(clips) {
  const upright = clips.reduce((sum, { width, height, seconds }) => sum + (height > width ? seconds : -seconds), 0);
  return upright > 0 ? '9:16' : '16:9';
}
/** What a viewer does not get to see of a clip, or sees beside it: { key, … } for import-words.mjs. A player fills its screen (section 5 of the format). */
export function shapeOf({ width, height, bars }, stage) {
  const size = `${width}×${height}`;
  const shape = width / height / STAGES[stage];
  const fits = Math.min(shape, 1 / shape);
  const share = Math.round((1 - fits) * 50);
  return [
    ...(fits < 0.7 ? [{ key: 'other_way', size, stage }] : share >= 1 ? [{ key: shape > 1 ? 'wide' : 'tall', size, stage, share }] : []),
    ...(bars.top ? [{ key: 'bars_top', share: bars.top }] : []),
    ...(bars.side ? [{ key: 'bars_side', share: bars.side }] : []),
  ];
}

const TARGET = -14; // what the format asks of speech
const NEAR = 1.5; // nobody hears less
const ROOM = -1.5; // the highest peak
const HELD = 3; // so many dB of the loudest moments may be held down for it: it is somebody's mix
const MOST = 20;
/**
 * One gain for the whole film, so that its scenes stay as loud beside each other as somebody has mixed them: { gain, was, held }, 0 where it is loud enough as it is;
 * `held`: how far its loudest moment is held down.
 * `clips`: each once.
 */
export function gainOf(clips) {
  const heard = clips.filter(({ sound }) => sound && sound.lufs !== null);
  if (!heard.length) return { gain: 0 };
  const long = heard.reduce((sum, { seconds }) => sum + seconds, 0);
  const was = 10 * Math.log10(heard.reduce((sum, { seconds, sound }) => sum + seconds * 10 ** (sound.lufs / 10), 0) / long);
  const peak = Math.max(...heard.map(({ sound }) => sound.peak ?? 0));
  const gain = Math.min(TARGET - was, Math.max(0, ROOM - peak + HELD), MOST);
  if (Math.abs(gain) < NEAR) return { gain: 0 };
  return { gain: Number(gain.toFixed(1)), was: Number(was.toFixed(1)), held: Math.max(0, Math.round(peak + gain - ROOM)) };
}
/** Writes the clip as the format wants it. */
export const written = (from, to, { sound }, gain) => {
  const high = sound && (sound.peak ?? 0) + gain > ROOM;
  const hold = `,aresample=192000,alimiter=level=disabled:limit=${(10 ** ((ROOM - 0.5) / 20)).toFixed(
    4,
  )}:attack=2:release=50,aresample=48000`;
  return finished(from, to, { filters: gain && sound ? `volume=${gain}dB${high ? hold : ''}` : '' });
};

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
const secondsOf = ([h, m, s, ms]) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;
/** The lines of an .srt or .vtt, [{ start, end, text }], as plain words: how they look is up to the player. */
export function linesOfCaptions(text) {
  const blocks = text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
  const cues = blocks.flatMap((block) => {
    const rows = block.split('\n');
    const at = rows.findIndex((row) => TIME.test(row));
    if (at < 0) return [];
    const found = TIME.exec(rows[at]).slice(1);
    const words = rows
      .slice(at + 1)
      .map((row) =>
        row
          .replace(/\{\\[^}]*\}|<\/?[a-z][^>]*>/gi, '')
          .replace(/&nbsp;/g, ' ')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&')
          .trim(),
      )
      .filter(Boolean)
      .join('\n');
    const [start, end] = [secondsOf(found.slice(0, 4)), secondsOf(found.slice(4))];
    return words && end > start ? [{ start, end, text: words }] : [];
  });
  return cues.sort((a, b) => a.start - b.start);
}
