/**
 * OpenFilm's export, drawn in the tab: this stands where their `render-worker.mjs` is started (plugins/film/server/render-process.mjs) and speaks its words.
 * It is told { args, opts }, or { type: 'render', id, args, opts } with `--pool`, and says `prepare`, `progress`, `encoder`, `phase`, and `done` or `failed`.
 * The film's page and its files are served by OpenFilm's own code (host.mjs `serve`), with the text of the film as it was when somebody pressed; the tab
 * opens that page, draws it picture by picture and encodes it (../draw).
 */
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { ask } from './hands.mjs';

const { fmt, locate, outDir, parseTarget, shown } = await import('../../../plugins/film/lib/shared.mjs');
const { serve } = await import('../../../plugins/film/lib/host.mjs');
const { exactRate } = await import('../../../plugins/film/lib/rate.mjs');
const { FILM_FILE, readFilmFile, DEFAULT_STAGE } = await import('../../../plugins/film/lib/film-doc.mjs');
const { outerProject } = await import('../../../packages/openfilm/src/project-folder.mjs');
const { existsSync, mkdirSync, readFileSync, statSync } = await import('node:fs');

/** What somebody reads when it cannot be done here: one sentence, and in time. */
class Cannot extends Error {}
const HOME = 'ProRes and films with a transparent background are made only by the Studio on your own computer. Online, choose MP4.';

/** OpenFilm's ffmpeg words for the picture (exports.mjs `encoding`, `targetEncoding`, `framing`) as the tab is told them. */
export function wanted(format, { stage, scale, fps, alpha }) {
  const video = format?.video ?? [];
  const value = (name) => (video.includes(name) ? video[video.indexOf(name) + 1] : undefined);
  const codec = { libx264: 'avc', libx265: 'hevc', 'libvpx-vp9': 'vp9', h264_videotoolbox: 'avc', hevc_videotoolbox: 'hevc' }[
    value('-c:v')
  ];
  if (!codec || alpha) throw new Cannot(HOME);
  const pix = format.pix ?? '';
  const [, sw, sh] = /scale=(\d+):(\d+)/.exec(pix) ?? [];
  const [, pw, ph] = /pad=(\d+):(\d+)/.exec(pix) ?? [];
  const [, cw, ch] = /crop=(\d+):(\d+)/.exec(pix) ?? [];
  const even = (one) => one - (one % 2);
  const inner = sw ? [Number(sw), Number(sh)] : [even(Math.round(stage.w * scale)), even(Math.round(stage.h * scale))];
  const size = pw ? [Number(pw), Number(ph)] : cw ? [Number(cw), Number(ch)] : inner;
  const number = (text) => Number.parseFloat(text) * (/k$/i.test(text) ? 1e3 : /m$/i.test(text) ? 1e6 : 1);
  /* a quality as OpenFilm gives it to a graphics chip: bits for each picture's point (exports.mjs BPP) */
  const crf = Number(value('-crf') ?? 18);
  const each =
    codec === 'vp9'
      ? crf >= 34
        ? 0.05
        : crf >= 25
        ? 0.08
        : 0.15
      : codec === 'hevc'
      ? crf >= 26
        ? 0.056
        : crf >= 20
        ? 0.088
        : 0.16
      : crf >= 21
      ? 0.08
      : crf >= 16
      ? 0.12
      : 0.24;
  const asked = value('-b:v') && value('-b:v') !== '0' ? number(value('-b:v')) : null;
  return {
    codec,
    size: { w: size[0], h: size[1] },
    place: { w: inner[0], h: inner[1], x: (size[0] - inner[0]) / 2, y: (size[1] - inner[1]) / 2 },
    bits: Math.round(asked ?? Math.min(120e6, Math.max(2e6, size[0] * size[1] * fps * each))),
    ...(asked ? { exact: true, peak: number(value('-maxrate') ?? value('-b:v')) } : {}),
  };
}

/** One render, as render.mjs is asked for it. */
export async function render(args, opts, { signal, say }) {
  const { film: target, at, range } = parseTarget(args);
  if (at != null) throw new Error('a render takes a range, not one time');
  if (opts.hdr || opts.clear || opts.copy || opts.format?.copy) throw new Cannot(HOME);
  const dir = resolve(target);
  const base = resolve(opts.root ?? target);
  const root = outerProject(base);
  const place =
    opts.timeline !== undefined && dir === base
      ? { root, entry: encodeURI(relative(root, join(base, FILM_FILE)).split(sep).join('/')), dir: base, isFilm: true }
      : locate(target, opts.root);
  const own = opts.root !== undefined ? base : place.isFilm && outerProject(place.dir) !== resolve(place.dir) ? place.dir : place.root;
  const main = relative(place.root, join(own, FILM_FILE)).split(sep).join('/');
  const text = place.isFilm
    ? (encodeURI(main) === place.entry ? opts.timeline : undefined) ?? readFileSync(join(place.dir, FILM_FILE), 'utf8')
    : null;
  const read = text === null ? null : readFilmFile(text);
  if (read?.problems.length) throw new Error(read.problems.join('\n'));
  const stage = read?.doc?.stage ?? DEFAULT_STAGE;
  const rate = exactRate(Number(opts.fps ?? 30));
  const out = resolve(opts.out);
  const site = await serve(place.root, {
    film: main,
    timeline: opts.timeline,
    skipMissingAudio: opts.skipMissingAudio,
    pictureOnly: Boolean(opts.silent),
  });
  try {
    const picture = wanted(opts.format, { stage, scale: opts.scale ?? 1, fps: rate.fps, alpha: opts.alpha });
    say({ type: 'prepare', k: 0.1 });
    const samples = Math.max(1, Number(opts.samples ?? 1));
    const done = await ask(
      {
        kind: 'film',
        paint: true,
        needs: [picture.codec, ...(opts.silent ? [] : ['aac'])],
        called: opts.called,
        stage,
        film: { port: Number(new URL(site.url).port), path: `/${place.entry}` },
        out,
        spec: {
          rate: { num: rate.num, den: rate.den },
          ...(range ? { range } : {}),
          ...(opts.ranges ? { ranges: opts.ranges } : {}),
          picture,
          ...(samples > 1 ? { samples, shutter: Number(opts.shutter ?? 0.5) } : {}),
          silent: Boolean(opts.silent),
          ...(opts.loudness != null ? { loudness: opts.loudness } : {}),
          container: /\.webm$/i.test(out) ? 'webm' : 'mp4',
        },
      },
      {
        signal,
        onState: (state) => state === 'taken' && say({ type: 'encoder', encoder: 'h264_webcodecs' }),
        onPart: (_part, said) => {
          if (said?.prepare) say({ type: 'prepare', k: said.prepare });
          if (said?.total) say({ type: 'progress', done: said.done, total: said.total });
          if (said?.phase) say({ type: 'phase', phase: said.phase });
        },
      },
    );
    return {
      out,
      encoder: 'h264_webcodecs',
      workerLimitUsed: 1,
      gpu: { renderer: done.renderer ?? '', switches: [] },
      ...(done.ranges ? { ranges: done.ranges } : {}),
      drawing: done.took,
      lines: [
        `→ ${out}`,
        `  ${done.pictures} frames · ${picture.size.w}×${picture.size.h} · in the tab · ${(done.ms / 1000).toFixed(1)} s · ${
          statSync(out).size
        } bytes`,
      ],
    };
  } finally {
    await site.close();
  }
}

/** The same for an assistant's `film render` (film-command.mjs), which says no format, and no name when it is to be beside the film. */
export async function asked(args, { signal, say, ...opts }) {
  const { film, range } = parseTarget(args);
  const { dir, name } = locate(film);
  const out = resolve(
    opts.out ?? (range ? join(outDir(dir, 'render'), `${name}-${fmt(range[0])}-${fmt(range[1])}.mp4`) : join(dir, `${name}.mp4`)),
  );
  if (!/\.(mp4|webm)$/i.test(out)) throw new Cannot(HOME);
  const { w } = (existsSync(join(dir, FILM_FILE)) && readFilmFile(readFileSync(join(dir, FILM_FILE), 'utf8')).doc?.stage) || DEFAULT_STAGE;
  const video = /\.webm$/i.test(out) ? ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '20'] : ['-c:v', 'libx264', '-crf', '16'];
  const how = { ...opts, out, scale: opts.scale ?? (opts['4k'] ? 3840 / w : 1), called: basename(out), format: { video } };
  say?.('The Studio page the person has open is drawing it.');
  mkdirSync(dirname(out), { recursive: true });
  const made = await render(args, how, { signal, say: () => {} });
  return { ...made, lines: [`→ ${shown(out)}`, ...made.lines.slice(1)] };
}

/** Their worker's process, as far as its parent sees it. */
export async function worker(hand, args) {
  const running = new Map();
  const pool = args.includes('--pool');
  const tell = (message) => setImmediate(() => hand.emit('message', message));
  const draw = async (id, asked, opts) => {
    const stop = new AbortController();
    running.set(id, stop);
    const say = (message) => tell({ ...message, ...(id ? { id } : {}) });
    try {
      const result = await render(asked, opts, { signal: stop.signal, say });
      say({ type: 'done', result });
      return 0;
    } catch (error) {
      const cancelled = stop.signal.aborted;
      say({ type: 'failed', error: cancelled ? 'cancelled' : error.message, code: error.code, failure: 'other' });
      return 1;
    } finally {
      running.delete(id);
    }
  };
  const over = (code) => setImmediate(() => setImmediate(() => hand.over(code)));
  hand.abort.signal.addEventListener('abort', () => {
    for (const one of running.values()) one.abort(new Error('cancelled'));
  });
  hand.send = (message, done) => {
    if (typeof done === 'function') setImmediate(done);
    if (message?.type === 'render') void draw(message.id, message.args, message.opts);
    else if (message?.type === 'close') {
      for (const one of running.values()) one.abort(new Error('cancelled'));
      over(0);
    } else if (message?.type === 'cancel' && message.id) running.get(message.id)?.abort(new Error('cancelled'));
    else if (message?.type === 'cancel' || message?.type === 'studio-shutdown')
      for (const one of running.values()) one.abort(new Error('cancelled'));
    else if (message?.args && !pool) void draw('', message.args, message.opts).then(over);
    return true;
  };
  hand.waiting?.splice(0).forEach((one) => hand.send(...one));
  return true;
}
