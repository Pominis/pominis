/**
 * Who answers to the name ffmpeg online. OpenFilm and we ask it for small copies, single pictures, strips of a clip, wave forms, loudness; its words are read
 * here (`read`), and what the tab can do (../draw/media.mjs has the same list) goes there and comes back as the program would have given it: files at their
 * place, the rest through its pipes, its measures in its own words. A question about the program is answered here. What is left is the program's own, where
 * there is one; but a film is not encoded on this machine, whoever asks.
 */
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ask } from './hands.mjs';

/** What it says of itself, as far as somebody reads it: an MP4 from the tab, AAC, pictures. (A WebM is asked for where a film is to be seen through, which is not drawn here.) No graphics chip, no other codec, so nobody offers them. */
const SAYS = {
  '-version': 'ffmpeg version 8.0 Copyright (c) 2000-2026 the FFmpeg developers\n',
  '-hwaccels': 'Hardware acceleration methods:\n',
  '-encoders': `Encoders:\n ------\n${['V....D libx264', 'V....D mjpeg', 'V....D png', 'A....D aac', 'A....D libopus', 'A....D pcm_s16le']
    .map((one) => ` ${one}  in the tab`)
    .join('\n')}\n`,
  '-filters': ' .. scale V->V in the tab\n',
};
const NOTHING_AFTER = new Set([
  '-hide_banner',
  '-nostdin',
  '-nostats',
  '-stats',
  '-y',
  '-n',
  '-an',
  '-vn',
  '-sn',
  '-dn',
  '-noautorotate',
  '-copyts',
  '-shortest',
  '-re',
  '-xerror',
]);
const FILMS = /^(libx26[45]|h264|hevc|h264_|hevc_|libvpx|vp[89]|prores|libaom|libsvtav1|av1|mpeg4|gif)/;

/** Its line as what it means: { ins, out }, each with its options by name; `out.vf`, `out.af`: filters one after the other. Null: more than one file is wanted. */
export function read(args) {
  const ins = [];
  const outs = [];
  let now = new Map();
  let maps = [];
  const flags = new Set();
  for (let n = 0; n < args.length; n++) {
    const one = args[n];
    if (one === '-i') {
      ins.push({ path: args[++n], ...Object.fromEntries(now) });
      now = new Map();
    } else if (one === '-map') maps.push(args[++n]);
    else if (NOTHING_AFTER.has(one)) {
      if (/^-(an|vn|sn|dn|noautorotate|copyts)$/.test(one)) now.set(one.slice(1), true);
      flags.add(one);
    } else if (one === '-metadata') now.set('metadata', [...(now.get('metadata') ?? []), args[++n]]);
    else if (/^-[a-z]/i.test(one)) now.set(one.slice(1), args[++n]);
    else {
      outs.push({ path: one, maps, ...Object.fromEntries(now) });
      now = new Map();
      maps = [];
    }
  }
  if (outs.length !== 1 || !ins.length) return null;
  const out = outs[0];
  const chain = (text) =>
    text ? cut(text, ',').map((part) => ({ name: part.split('=')[0].trim(), args: named(part.slice(part.split('=')[0].length + 1)) })) : [];
  return { ins, out: { ...out, vf: chain(out.vf ?? out['filter:v']), af: chain(out.af ?? out['filter:a']) } };
}
/** Parted at a sign that stands outside quotes, unescaped. */
function cut(text, sign) {
  const all = [''];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && i + 1 < text.length) {
      all[all.length - 1] += text[i + 1];
      i += 1;
    } else if (text[i] === "'") quoted = !quoted;
    else if (text[i] === sign && !quoted) all.push('');
    else all[all.length - 1] += text[i];
  }
  return all;
}
const NAMES = ['0', '1', '2', '3', '4', '5'];
function named(text) {
  let n = 0;
  return Object.fromEntries(
    (text ? cut(text, ':') : []).map((one) => {
      const [, name, value] = /^(\w+)=([\s\S]*)$/.exec(one) ?? [];
      return name ? [name, value] : [NAMES[n++], one];
    }),
  );
}
const PICTURE = new Set(['scale', 'crop', 'format', 'null', 'select', 'showinfo', 'tile', 'setsar', 'fps', 'trim', 'setpts']);
const SOUND = new Set([
  'aresample',
  'volume',
  'afade',
  'atrim',
  'asetpts',
  'apad',
  'ebur128',
  'loudnorm',
  'alimiter',
  'highpass',
  'lowpass',
  'aformat',
  'anull',
]);

/** What is wanted of the tab: { kind, needs, first, spec }; null: it cannot do it. */
export function plan(asked) {
  const { ins, out } = asked;
  /* a GIF out of a film that was drawn for it (exports.mjs `exportGif`): in the tab as well */
  if (/palettegen/.test(out['filter_complex'] ?? '') && ins.length === 1 && /\.gif$/i.test(out.path))
    return { kind: 'gif', needs: [], spec: {} };
  if (out['filter_complex']) {
    /* a clip from one of its moments on (money/shots.mjs `from`) */
    const v = /^\[0:v\]trim=start=([\d.]+),setpts=PTS-STARTPTS\[v\](?:;\[0:a\]atrim=start=([\d.]+),asetpts=PTS-STARTPTS\[a\])?$/.exec(
      out.filter_complex,
    );
    if (!v || ins.length !== 1) return null;
    return {
      kind: 'clip',
      needs: ['avc', 'aac'],
      spec: {
        from: Number(v[1]),
        soundFrom: v[2] === undefined ? null : Number(v[2]),
        crf: Number(out.crf ?? 18),
        vf: [],
        af: [],
        audio: v[2] !== undefined,
      },
    };
  }
  if (out.vf.some((one) => !PICTURE.has(one.name)) || out.af.some((one) => !SOUND.has(one.name))) return null;
  const silent = ins.findIndex((one) => /^anullsrc/.test(one.path));
  const files = ins.filter((_, n) => n !== silent);
  if (files.length !== 1 || ins.length > 2) return null;
  const from = files[0];
  const pipe = /^(-|pipe:\d?)$/.test(out.path);
  const format = out.f ?? '';
  const video = out['c:v'] ?? out.vcodec;
  const audio = out['c:a'] ?? out.acodec;
  const raw = /^(f32le|s16le)$/.test(from.f ?? '')
    ? { format: from.f, rate: Number(from.ar ?? 48000), channels: Number(from.ac ?? 1) }
    : null;
  if (from.f && !raw && !/^(png|mjpeg|jpeg|webp)_pipe$/.test(from.f)) return null; // a picture that comes through a pipe says what it is itself
  const input = { ss: number(from.ss), t: number(from.t), sseof: number(from.sseof), raw, upright: !from.noautorotate };
  const some = (name) => out.vf.find((one) => one.name === name);
  const sound = {
    af: out.af,
    rate: number(out.ar),
    channels: number(out.ac),
    ss: number(out.ss),
    t: number(out.t),
    track: /^\d+:a:(\d+)/.exec(out.maps.find((one) => /:a/.test(one)) ?? '')?.[1] ?? '0',
  };
  /* a grid of pictures of one clip, with the moment of each */
  if (some('tile')) {
    const { args } = some('tile');
    return {
      kind: 'strip',
      needs: [],
      spec: {
        input,
        select: some('select')?.args['0'] ?? '',
        keys: from.skip_frame === 'nokey' || out.skip_frame === 'nokey' || from['discard:v'] === 'nokey',
        size: some('scale')?.args ?? {},
        grid: args['0'],
        quality: number(out['q:v']) ?? 5,
      },
    };
  }
  /* sound alone */
  const onlySound = out.vn || format === 'null' || /^(f32le|s16le|wav)$/.test(format) || /\.(wav|m4a)$/i.test(out.path);
  if (onlySound && !out['frames:v'] && !(video && video !== 'copy')) {
    if (audio === 'copy') return format === 'mp4' ? { kind: 'soundcopy', needs: [], spec: { input } } : null;
    const as =
      format === 'null'
        ? 'null'
        : /^(f32le|s16le)$/.test(format)
        ? format
        : audio === 'pcm_s16le' || /\.wav$/i.test(out.path)
        ? 'wav'
        : audio === 'aac'
        ? 'aac'
        : null;
    if (!as) return null;
    return {
      kind: 'sound',
      needs: as === 'aac' ? ['aac'] : [],
      spec: { input, ...sound, as, bitrate: bits(out['b:a']), metadata: out.metadata ?? [] },
    };
  }
  /* one picture */
  if ((out['frames:v'] === '1' || out.update === '1') && !(video && FILMS.test(video))) {
    const kind =
      format === 'rawvideo'
        ? out.pix_fmt
        : /webp/.test(video ?? '')
        ? 'webp'
        : /png/.test(video ?? '') || /\.png$/i.test(out.path)
        ? 'png'
        : 'jpeg';
    if (!['jpeg', 'png', 'webp', 'rgb24', 'bgr24', 'rgba', 'gray'].includes(kind)) return null;
    return {
      kind: 'picture',
      needs: [],
      first: pipe,
      spec: {
        input,
        last: out.update === '1' && !out['frames:v'],
        vf: out.vf,
        as: kind,
        quality: number(out['q:v']) ?? number(out.quality) ?? NaN,
      },
    };
  }
  /* a clip with another sound, or encoded anew */
  if (
    /^(mp4|)$/.test(format) &&
    /\.(mp4|m4v|part[\w.-]*|out[\w.-]*)$|\/\.?[\w.-]+$/i.test(out.path) &&
    (video === 'copy' || /^libx264$/.test(video ?? ''))
  ) {
    const name = /transfer_characteristics=13/.test(out['bsf:v'] ?? '');
    return {
      kind: 'clip',
      needs: [...(video === 'copy' ? [] : ['avc']), ...(out.an || audio === 'copy' ? [] : ['aac'])],
      spec: {
        input,
        copy: video === 'copy',
        vf: out.vf,
        crf: number(out.crf) ?? 23,
        most: bits(out.maxrate),
        gop: number(out.g),
        srgb: name,
        audio: !out.an,
        audioCopy: audio === 'copy',
        silent: silent >= 0 ? number(ins[silent].t) : null,
        ...sound,
        bitrate: bits(out['b:a']) ?? 160000,
        metadata: out.metadata ?? [],
      },
    };
  }
  return null;
}
const number = (text) => (text === undefined || text === true || Number.isNaN(Number.parseFloat(text)) ? null : Number.parseFloat(text));
const bits = (text) => (text === undefined ? null : Number.parseFloat(text) * (/k$/i.test(text) ? 1000 : /m$/i.test(text) ? 1e6 : 1));

export async function ffmpeg(hand, args, options = {}) {
  const question = args.find((one) => one in SAYS);
  if (question && !args.includes('-i')) {
    hand.stdout?.write(SAYS[question]);
    hand.over(0);
    return true;
  }
  const asked = read(args);
  const work = asked && plan(asked);
  const film = args.some((one, n) => (/^-(c:v|vcodec|codec:v)$/.test(one) && FILMS.test(args[n + 1] ?? '')) || /\.gif$/i.test(one));
  if (!work) {
    if (!film) return null;
    throw new Error('This format is made only by the Studio on your own computer. Online, choose MP4.');
  }
  const at = (path) => resolve(options.cwd ?? process.cwd(), path.replace(/^file:/, ''));
  const from = asked.ins.find((one) => !/^anullsrc/.test(one.path));
  const pipe = /^(-|pipe:\d?)$/.test(asked.out.path);
  const scratch = [];
  const own = () => {
    const path = join(tmpdir(), `pominis-${randomUUID()}`);
    scratch.push(path);
    return path;
  };
  let input;
  if (/^(-|pipe:0?)$/.test(from.path)) {
    input = own();
    await pipeline(hand.stdin, createWriteStream(input));
  } else input = at(from.path);
  const nothing = work.spec.as === 'null';
  const out = nothing ? undefined : pipe ? own() : at(asked.out.path);
  try {
    await stat(input).catch(() => {
      throw new Error(`${from.path}: No such file or directory`);
    });
    const progress = asked.out.progress === 'pipe:1';
    const done = await ask(
      { kind: work.kind, needs: work.needs, first: work.first, small: true, files: [input], out, spec: work.spec },
      {
        signal: hand.abort.signal,
        onPart: (_part, said) =>
          progress &&
          said?.seconds !== undefined &&
          hand.stdout?.write(`out_time_us=${Math.round(said.seconds * 1e6)}\nprogress=continue\n`),
      },
    );
    if (done.words) hand.stderr?.write(done.words);
    if (pipe && !done.nothing) hand.stdout?.write(await readFile(out));
    hand.over(0);
    return true;
  } catch (error) {
    if (hand.exitCode !== null || hand.signalCode !== null) return true;
    /* nobody is there: a sound or a single picture may be made here, a film never */
    if (error.code === 'nobody' && !film) return null;
    throw error;
  } finally {
    for (const path of scratch) await rm(path, { force: true });
  }
}
