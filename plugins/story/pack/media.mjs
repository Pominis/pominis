/**
 * Pictures, videos, voices and sounds as a player gets them (section 5 of the format), made with ffmpeg and ffprobe, which are started by
 * name as everywhere in OpenFilm. The old Studio's media.py in JavaScript: the same steps with the same arguments, so that the same file
 * becomes the same bytes (tried on a story of 232 pictures and 126 sounds). Nothing else is needed, no Studio and no service.
 *
 * What a file says about itself (camera, place, dates, program, prompt, who made it) is left out. Two things are kept, because a law or a
 * right asks for them: the mark that AI made it (tag `AIGC`, the C2PA box) and `copyright`.
 */
import { spawn } from 'node:child_process';
import { appendFile, open, stat } from 'node:fs/promises';

export const LOUDNESS = -14;
export const MUSIC_LOUDNESS = -20;
const PEAK = -1.5;
const RANGE = 20;
const MAX_GAIN = 20;
const RATE = 48000;
const LOOP_FADE = 0.01;
export const PICTURE_SIDE = 1600;
export const FACE_SIDE = 320;
export const MOVING_BYTES = 20 * 1024 * 1024;
/** Another recipe makes everything anew. */
export const RECIPE = `3 jpeg ${PICTURE_SIDE}/${FACE_SIDE}, aac ${LOUDNESS}/${MUSIC_LOUDNESS} LUFS, h264 high 4.1`;
const PROFILES = ['Constrained Baseline', 'Baseline', 'Main', 'High'];
const LEVEL = 41;
const PIXELS = 1920 * 1080;
const BLOCKS = 245_760;
const MATRICES = { bt709: 1, fcc: 4, bt470bg: 5, smpte170m: 6, smpte240m: 7, bt2020nc: 9 };
const KEPT_TAGS = ['aigc', 'copyright'];
const C2PA = 'd8fec3d61b0e483c92975828877ec481';
const EXACT = ['-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1', '-map_chapters', '-1'];
const QUIET = ['-hide_banner', '-nostats', '-nostdin'];

export class MediaError extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
}

/** One run of a program: what it printed; stopped with `signal`. */
export function run(program, args, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const [out, err] = [[], []];
    const stop = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', stop, { once: true });
    child.stdout.on('data', (data) => out.push(data));
    child.stderr.on('data', (data) => err.push(data));
    child.on('error', (error) => {
      signal?.removeEventListener('abort', stop);
      reject(new MediaError(error.code === 'ENOENT' ? 'no_ffmpeg' : 'ffmpeg', `${program}: ${error.message}`));
    });
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) return reject(signal.reason);
      const said = Buffer.concat(err).toString('utf8');
      if (code !== 0)
        return reject(
          new MediaError(
            'ffmpeg',
            said
              .split('\n')
              .filter((line) => line.trim())
              .at(-1)
              ?.slice(0, 300) ?? `exit ${code}`,
          ),
        );
      resolve({ out: Buffer.concat(out), err: said });
    });
  });
}
const number = (value) => {
  const found = Number.parseFloat(value);
  return Number.isFinite(found) ? found : null;
};
const rate = (value) => {
  const [top, bottom = 1] = String(value ?? '')
    .split('/')
    .map(Number);
  return top && bottom ? top / bottom : null;
};
/** Python's `:g` and `:.2f` for the numbers that stand in a filter. */
const two = (value) => value.toFixed(2);
const six = (value) => value.toFixed(6);

export async function probe(path, signal) {
  const { out } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path], signal);
  const said = JSON.parse(out.toString('utf8'));
  const streams = said.streams ?? [];
  const video = streams.find((one) => one.codec_type === 'video' && !one.disposition?.attached_pic);
  const audio = streams.find((one) => one.codec_type === 'audio');
  return {
    seconds: number(said.format?.duration),
    tags: said.format?.tags ?? {},
    video: video
      ? {
          codec: video.codec_name,
          width: video.width ?? 0,
          height: video.height ?? 0,
          seconds: number(video.duration),
          profile: video.profile,
          level: video.level ?? 0,
          pixels: video.pix_fmt,
          rate: rate(video.avg_frame_rate),
          matrix: video.color_space,
          transfer: video.color_transfer,
          turned: (video.side_data_list ?? []).some((one) => Number(one.rotation)),
        }
      : null,
    audio: audio
      ? {
          channels: audio.channels,
          seconds: number(audio.duration),
          codec: audio.codec_name,
          profile: audio.profile,
          rate: number(audio.sample_rate),
        }
      : null,
  };
}

// ---------------------------------------------------------------- marks that stay

/** The boxes a file of the MP4 family is made of, the outermost ones: [name, where, how long]. */
export async function boxes(path) {
  const file = await open(path, 'r');
  const found = [];
  try {
    const { size: total } = await file.stat();
    const head = Buffer.alloc(24);
    for (let at = 0; at + 8 <= total && found.length < 64; ) {
      const { bytesRead } = await file.read(head, 0, 24, at);
      let size = head.readUInt32BE(0);
      const name = head.toString('latin1', 4, 8);
      if (size === 1 && bytesRead >= 16) size = Number(head.readBigUInt64BE(8));
      else if (size === 0) size = total - at;
      if (size < 8 || !/^[\x20-\x7e\xa9]{4}$/.test(name)) break;
      found.push([name, at, size, name === 'uuid' ? head.toString('hex', 8, 24) : '']);
      at += size;
    }
  } finally {
    await file.close();
  }
  return found;
}
/** How long a file of the MP4 family (a video, an M4A sound) lasts, as its own index says it: three decimals, and no program needed. Null where it does not say it. */
export async function secondsIn(path) {
  const index = (await boxes(path)).find(([name]) => name === 'moov');
  if (!index) return null;
  const file = await open(path, 'r');
  try {
    const head = Buffer.alloc(48);
    for (let at = index[1] + 8; at + 8 < index[1] + index[2]; ) {
      await file.read(head, 0, 48, at);
      const size = head.readUInt32BE(0);
      if (head.toString('latin1', 4, 8) === 'mvhd') {
        const [scale, long] =
          head[8] === 1 ? [head.readUInt32BE(28), Number(head.readBigUInt64BE(32))] : [head.readUInt32BE(20), head.readUInt32BE(24)];
        return scale > 0 && long > 0 ? Number((long / scale).toFixed(3)) : null;
      }
      if (size < 8) return null;
      at += size;
    }
    return null;
  } finally {
    await file.close();
  }
}
export async function marksOf(path, tags) {
  const kept = Object.entries(tags).filter(
    ([name, value]) => KEPT_TAGS.includes(name.toLowerCase()) && typeof value === 'string' && value && value.length <= 2000,
  );
  const signed = (await boxes(path)).filter(([name, , size, id]) => name === 'uuid' && id === C2PA && size <= 16 * 1024 * 1024);
  const data = [];
  if (signed.length) {
    const file = await open(path, 'r');
    try {
      for (const [, at, size] of signed) {
        const box = Buffer.alloc(size);
        await file.read(box, 0, size, at);
        data.push(box);
      }
    } finally {
      await file.close();
    }
  }
  return {
    args: [
      ...EXACT,
      ...kept.flatMap(([name, value]) => ['-metadata', `${name}=${value}`]),
      '-movflags',
      kept.length ? '+faststart+use_metadata_tags' : '+faststart',
    ],
    add: async (out) => {
      if (data.length) await appendFile(out, Buffer.concat(data));
    },
  };
}

// ---------------------------------------------------------------- pictures and videos

const part = (area) =>
  area ? `crop=w=iw*${area[2].toFixed(4)}:h=ih*${area[2].toFixed(4)}:x=iw*${area[0].toFixed(4)}:y=ih*${area[1].toFixed(4)}` : '';
/** One frame as a JPEG whose long side is at most `side`; `at`: seconds, null for a picture. */
async function still(from, to, { at = null, side, first = '', colours = 'lanczos', signal }) {
  const scale = `${first}scale=w='if(gte(iw,ih),min(${side},iw),-2)':h='if(gte(iw,ih),-2,min(${side},ih))':flags=${colours},format=yuvj420p`;
  await run(
    'ffmpeg',
    [
      ...QUIET,
      '-y',
      ...(at === null ? [] : ['-ss', Math.max(at, 0).toFixed(3)]),
      '-i',
      from,
      '-frames:v',
      '1',
      '-vf',
      scale,
      '-q:v',
      '3',
      '-fflags',
      '+bitexact',
      '-flags:v',
      '+bitexact',
      '-map_metadata',
      '-1',
      '-f',
      'image2',
      '-c:v',
      'mjpeg',
      to,
    ],
    signal,
  );
  if (!(await stat(to).catch(() => null))?.size) throw new MediaError('ffmpeg', 'no picture came out');
}
export const picture = (from, to, { side = PICTURE_SIDE, area, signal } = {}) =>
  still(from, to, { side, first: area ? `${part(area)},` : '', signal });
export const frameAt = (from, to, at, signal) => still(from, to, { at, side: 1280, signal });

const matrixOf = (video) => (video.matrix in MATRICES ? video.matrix : video.height >= 720 ? 'bt709' : 'smpte170m');
/** Null: every player can show this video as it is. Else how it becomes one. */
function encoding(video, first = '', quality = null) {
  if (
    !first &&
    quality === null &&
    video.codec === 'h264' &&
    PROFILES.includes(video.profile) &&
    video.level <= LEVEL &&
    ['yuv420p', 'yuvj420p'].includes(video.pixels)
  )
    return ['-c:v', 'copy'];
  const shrink = Math.min(1, Math.sqrt(PIXELS / Math.max(1, video.width * video.height)));
  const blocks = Math.ceil((video.width * shrink) / 16) * Math.ceil((video.height * shrink) / 16) * (video.rate ?? 30);
  const filters = [
    ...(first ? [first] : []),
    `scale=trunc(iw*${six(shrink)}/2)*2:trunc(ih*${six(shrink)}/2)*2:flags=lanczos`,
    ...(blocks > BLOCKS ? ['fps=30'] : []),
    'format=yuv420p',
  ];
  return [
    '-vf',
    filters.join(','),
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    String(quality ?? 18),
    '-profile:v',
    'high',
    '-level:v',
    '4.1',
    '-flags:v',
    '+bitexact',
  ];
}
/** The video of a picture that moves: without its sound, its colours said as a picture's, small enough to be loaded ahead. */
export async function moving(from, to, { area, signal } = {}) {
  const { video, tags } = await probe(from, signal);
  if (!video) throw new MediaError('no_video', 'the file has no video');
  const marks = await marksOf(from, tags);
  const said = `h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=${MATRICES[matrixOf(video)]}`;
  const long = video.seconds ?? 0;
  const large = (await stat(from)).size > MOVING_BYTES;
  const steps = [...(large ? [] : [[null]]), ...(long > 25 ? [] : [[20]]), ...(long > 60 ? [] : [[26]]), [28, 1280], [32, 1280], [34, 960]];
  for (const [quality, side] of steps) {
    // a clip somebody has brought may last a minute or more: then it gets smaller, not refused
    const smaller = side ? `scale=w='if(gte(iw,ih),min(${side},iw),-2)':h='if(gte(iw,ih),-2,min(${side},ih))'` : '';
    await run(
      'ffmpeg',
      [
        ...QUIET,
        '-y',
        '-i',
        from,
        '-map',
        '0:v:0',
        '-an',
        ...encoding(video, [part(area), smaller].filter(Boolean).join(','), quality),
        '-bsf:v',
        said,
        ...marks.args,
        '-f',
        'mp4',
        to,
      ],
      signal,
    );
    await marks.add(to);
    if ((await stat(to)).size <= MOVING_BYTES) return;
  }
  throw new MediaError('video_long', 'a moving picture is short; this video is too large for one');
}
/** The picture a moving one begins with, taken from what `moving` made, in just its colours. */
export async function firstFrame(video, to, { side = PICTURE_SIDE, signal } = {}) {
  const said = matrixOf((await probe(video, signal)).video ?? {});
  const matrix = { bt470bg: 'bt470', bt2020nc: 'bt2020' }[said] ?? said; // as the filter calls it: a film made of a JPEG has the first
  await still(video, to, {
    at: 0,
    side,
    signal,
    colours: `lanczos+accurate_rnd+full_chroma_int+full_chroma_inp:in_color_matrix=${matrix}:out_color_matrix=smpte170m:out_range=pc`,
  });
}

/** High dynamic range, as a telephone films it, in the colours of an ordinary screen. */
const HDR = /^(?:arib-std-b67|smpte2084)$/;
const TONED = 'zscale=t=linear:npl=203,tonemap=hable:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv';
/** Whether every browser plays this video as it is. */
export const isPlain = ({ video }) => Boolean(video) && !video.turned && !HDR.test(video.transfer ?? '') && encoding(video)?.[1] === 'copy';
/** How the picture of any video becomes one that every browser plays, the right way up. */
async function plainly(video, signal) {
  if (isPlain({ video })) return ['-c:v', 'copy'];
  const toned =
    HDR.test(video.transfer ?? '') && (await run('ffmpeg', ['-hide_banner', '-filters'], signal)).out.toString().includes(' zscale ');
  return encoding(video.turned ? { ...video, width: video.height, height: video.width } : video, toned ? TONED : '', 18).map((one) =>
    one === 'medium' ? 'veryfast' : one,
  );
}
/** Any video as one that every browser plays, with its sound, the right way up. */
export async function plain(from, to, { signal } = {}) {
  const { video, audio, tags } = await probe(from, signal);
  if (!video) throw new MediaError('no_video', 'the file has no video');
  const marks = await marksOf(from, tags);
  const how = await plainly(video, signal);
  await run(
    'ffmpeg',
    [
      ...QUIET,
      '-y',
      '-i',
      from,
      '-map',
      '0:v:0',
      ...(audio ? ['-map', '0:a:0', '-ar', String(RATE), '-c:a', 'aac', '-b:a', '160k'] : []),
      ...how,
      ...marks.args,
      '-f',
      'mp4',
      to,
    ],
    signal,
  );
  await marks.add(to);
}

const isAac = ({ codec, profile, rate: hertz, channels }) => codec === 'aac' && profile === 'LC' && hertz === RATE && channels <= 2;
/** Whether a clip of a finished film can stay as it is, picture and sound. */
export const isFinished = ({ video, audio }) => isPlain({ video }) && Boolean(audio) && isAac(audio);
/** A clip of a finished film: picture and sound stay, each for itself, where every player takes them. `filters`: what the sound goes through; a silent clip gets a silent track. */
export async function finished(from, to, { filters = '', signal } = {}) {
  const { video, audio, seconds, tags } = await probe(from, signal);
  if (!video) throw new MediaError('no_video', 'the file has no video');
  const marks = await marksOf(from, tags);
  const silence = `anullsrc=channel_layout=stereo:sample_rate=${RATE}`;
  const track = !audio
    ? ['-c:a', 'aac', '-b:a', '64k']
    : isAac(audio) && !filters
    ? ['-c:a', 'copy']
    : [
        ...(filters ? ['-af', filters] : []),
        ...(audio.channels > 2 ? ['-ac', '2'] : []),
        '-ar',
        String(RATE),
        '-c:a',
        'aac',
        '-b:a',
        '192k',
      ];
  await run(
    'ffmpeg',
    [
      ...QUIET,
      '-y',
      '-i',
      from,
      ...(audio ? [] : ['-f', 'lavfi', '-t', Math.max(video.seconds ?? seconds ?? 0, 0.04).toFixed(3), '-i', silence]),
      '-map',
      '0:v:0',
      '-map',
      audio ? '0:a:0' : '1:a:0',
      ...(await plainly(video, signal)),
      ...track,
      ...marks.args,
      '-f',
      'mp4',
      to,
    ],
    signal,
  );
  await marks.add(to);
}

// ---------------------------------------------------------------- how loud

const loudnorm = (target, measured = '', peak = PEAK) => `loudnorm=I=${target}:TP=${two(peak)}:LRA=${RANGE}${measured}:print_format=json`;
const lastJson = (text) => {
  const [from, to] = [text.lastIndexOf('{'), text.lastIndexOf('}')];
  if (from < 0 || to < from) throw new MediaError('ffmpeg', 'no measurement of the loudness');
  return JSON.parse(text.slice(from, to + 1));
};
const measure = async (path, target, signal) =>
  lastJson((await run('ffmpeg', [...QUIET, '-i', path, '-map', '0:a:0', '-af', loudnorm(target), '-f', 'null', '-'], signal)).err);

/** No peak comes out higher than this, whatever a phone does with it (dB, true peak): writing AAC lifts some by one or two. */
export const CEILING = -1;
const SQUEEZE = 9; // so many dB of a voice's peaks may be held down: a shout in a quiet line, not the line
export const loud = async (path, signal) => {
  const said = (
    await run('ffmpeg', [...QUIET, '-i', path, '-map', '0:a:0', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], signal)
  ).err;
  const end = said.slice(said.lastIndexOf('Summary:'));
  const lufs = number(/\bI:\s+(-?[\d.]+) LUFS/.exec(end)?.[1]);
  return { lufs: lufs !== null && lufs > -69 ? lufs : null, peak: number(/\bPeak:\s+(-?[\d.]+) dBFS/.exec(end)?.[1]) };
};
/**
 * A sound written as loud as it is to be, and never with a peak above CEILING. A voice whose peaks stand in the way is not left quiet for them: they are
 * held (`squeeze`), so that all who speak in a story are about as loud as each other. Everything else keeps its shape: one gain from beginning to end.
 * `write(filters)`: writes the file with these filters; `peak`: of what comes in. Gives { lufs, peak, gain } of what came out.
 */
export async function evened(to, write, { lufs, peak, target, most = MAX_GAIN, squeeze = false, signal }) {
  let ceiling = squeeze ? PEAK - 1 : PEAK;
  let gain = lufs === null ? Math.min(0, ceiling - (peak ?? 0)) : Math.min(target - lufs, most);
  let is = null;
  if (squeeze)
    gain = Math.min(
      gain + 0.3 * Math.max(0, Math.min(gain, ceiling - (peak ?? 0) + SQUEEZE) - (ceiling - (peak ?? 0))),
      Math.max(gain, most),
    ); // what is held down makes it a little quieter: said beforehand it is written once
  for (let round = 0; round < 7; round += 1) {
    const room = ceiling - (peak ?? 0);
    gain = Math.min(gain, room + (squeeze ? SQUEEZE : 0));
    const held = squeeze && gain > room + 0.05;
    await write([
      `volume=${two(gain)}dB`,
      ...(held
        ? [
            `aresample=192000`,
            `alimiter=level=disabled:limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=2:release=50`,
            `aresample=${RATE}`,
          ]
        : []),
    ]);
    is = await loud(to, signal);
    if (is.peak !== null && is.peak > CEILING) {
      ceiling -= is.peak - CEILING + 0.3;
      continue;
    }
    const lacks = held && is.lufs !== null ? target - is.lufs : 0;
    if (round > 2 || lacks < 0.7 || gain >= room + SQUEEZE - 0.1 || gain >= most) break;
    gain += lacks;
  }
  return { ...is, gain };
}

async function ends(path, signal) {
  const read = async (...where) => {
    const { out } = await run(
      'ffmpeg',
      ['-v', 'error', '-nostdin', ...where, '-i', path, '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'],
      signal,
    );
    return Array.from({ length: out.length >> 1 }, (_, at) => out.readInt16LE(at * 2) / 32768);
  };
  return [(await read('-t', '0.2')).slice(0, 480), (await read('-sseof', '-0.2')).slice(-480)];
}
/** The end of a loop runs on into its beginning: the step between them is not much larger than its other steps. */
function loops(head, tail) {
  if (head.length < 2 || tail.length < 2) return false;
  let most = 0;
  for (const list of [tail, head]) for (let at = 1; at < list.length; at += 1) most = Math.max(most, Math.abs(list[at] - list[at - 1]));
  return Math.abs(head[0] - tail.at(-1)) <= Math.max(0.002, 1.5 * most);
}
/** A `voice`, a `sound` or `music`, as loud as its kind is to be; it keeps its length. A `quiet` one is never lifted. Gives its length. */
export async function sound(from, to, { kind, quiet = false, signal }) {
  const music = kind === 'music';
  const target = music ? MUSIC_LOUDNESS : LOUDNESS;
  const { audio, seconds: whole, tags } = await probe(from, signal);
  if (!audio) throw new MediaError('no_sound', 'the file has no sound');
  const seconds = audio.seconds ?? whole;
  if (!seconds) throw new MediaError('no_sound', 'the file has no length');
  const measured = await measure(from, target, signal);
  const [before, peak] = [number(measured.input_i), number(measured.input_tp)];
  const fades =
    music && !loops(...(await ends(from, signal)))
      ? [`afade=t=in:d=${LOOP_FADE}`, `afade=t=out:st=${six(Math.max(0, seconds - LOOP_FADE))}:d=${LOOP_FADE}`]
      : [];
  const marks = await marksOf(from, tags);
  const write = (filters) =>
    run(
      'ffmpeg',
      [
        ...QUIET,
        '-y',
        '-i',
        from,
        '-map',
        '0:a:0',
        '-vn',
        '-af',
        [...filters, ...fades].join(','),
        '-ar',
        String(RATE),
        '-c:a',
        'aac',
        '-b:a',
        kind === 'voice' ? '96k' : '128k',
        ...(kind === 'voice' ? ['-ac', '1'] : []),
        '-movie_timescale',
        String(RATE),
        ...marks.args,
        '-f',
        'mp4',
        to,
      ],
      signal,
    );
  await evened(to, write, {
    lufs: before === null || before <= -70 ? null : before,
    peak,
    target,
    most: quiet ? 0 : MAX_GAIN,
    squeeze: kind === 'voice' && !quiet,
    signal,
  });
  await marks.add(to);
  return music
    ? { seconds: Number(((await probe(to, signal)).audio?.seconds ?? seconds).toFixed(6)) }
    : kind === 'voice'
    ? { seconds: Number(seconds.toFixed(6)) }
    : {};
}

/** The clip of a filmed scene: every player shows it, as loud as the others, with a sound track in any case. Gives its length. */
export async function clip(from, to, { quiet = false, signal } = {}) {
  const { video, audio, seconds: whole, tags } = await probe(from, signal);
  if (!video) throw new MediaError('no_video', 'the file has no video');
  const marks = await marksOf(from, tags);
  const end = [...marks.args, '-f', 'mp4', to];
  const start = [...QUIET, '-y', '-i', from];
  const bits = audio?.channels === 1 ? '96k' : '160k';
  if (!audio)
    await run(
      'ffmpeg',
      [
        ...start,
        '-f',
        'lavfi',
        '-t',
        Math.max(video.seconds ?? whole ?? 0, 0.04).toFixed(3),
        '-i',
        `anullsrc=channel_layout=stereo:sample_rate=${RATE}`,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        ...encoding(video),
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        ...end,
      ],
      signal,
    );
  else {
    let measured = await measure(from, LOUDNESS, signal);
    const before = number(measured.input_i);
    if (before === null || before <= -70)
      await run(
        'ffmpeg',
        [...start, '-map', '0:v:0', '-map', '0:a:0', ...encoding(video), '-ar', String(RATE), '-c:a', 'aac', '-b:a', bits, ...end],
        signal,
      );
    else {
      let target = LOUDNESS;
      if (quiet && before < target) target = Number(two(before));
      else if (target - before > MAX_GAIN) target = Number(two(before + MAX_GAIN));
      if (target !== LOUDNESS) measured = await measure(from, target, signal);
      const value = (key) => {
        const found = number(measured[key]);
        if (found === null) throw new MediaError('ffmpeg', `the loudness was not measured (${key})`);
        return two(found);
      };
      const told = `:measured_I=${value('input_i')}:measured_TP=${value('input_tp')}:measured_LRA=${value(
        'input_lra',
      )}:measured_thresh=${value('input_thresh')}:offset=${value('target_offset')}:linear=true`;
      const whole_ =
        audio.seconds > 0 ? `,aresample=${RATE},apad=whole_dur=${six(audio.seconds)},atrim=duration=${six(audio.seconds)}` : '';
      const how = encoding(video);
      for (let top = PEAK, round = 0; round < 3; round += 1) {
        // AAC lifts a peak now and then: once more, a little lower, where the picture is only copied
        await run(
          'ffmpeg',
          [
            ...start,
            '-map',
            '0:v:0',
            '-map',
            '0:a:0',
            ...how,
            '-af',
            loudnorm(target, told, top) + whole_,
            '-ar',
            String(RATE),
            '-c:a',
            'aac',
            '-b:a',
            bits,
            ...end,
          ],
          signal,
        );
        const { peak } = how[1] === 'copy' ? await loud(to, signal) : {};
        if (!(peak > CEILING)) break;
        top -= peak - CEILING + 0.3;
      }
    }
  }
  await marks.add(to);
  const made = await probe(to, signal);
  return { seconds: Number((made.seconds ?? whole ?? 0).toFixed(3)) };
}
