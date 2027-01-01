/**
 * A film of OpenFilm drawn and encoded in the tab somebody has open: their film.html with their own clock (timeline.mjs, told that it draws exact
 * pictures), drawn as HTML into a canvas (drawElementImage), encoded by the browser (WebCodecs), written by mediabunny. It runs in the film's own page,
 * in a frame as large as its stage (../tab/page.js), and hands the file over in pieces while it is made, so a long film needs no more memory than a short one.
 *
 * Clips that lie at the bottom of the picture and are only placed, moved or faded are decoded from their file in one go and drawn there themselves; everything
 * else stays in the page, and there each picture is waited for by OpenFilm's own code (host.mjs `drawOnce`), as its export does.
 */
import * as MB from './mediabunny.min.mjs';
import { FilmPage } from '../../../plugins/film/lib/host.mjs';
import { asHosted } from './hosted.mjs';
import { sourceAt } from '../../../plugins/film/lib/film-doc.mjs';
import { renderSelection, selectionFrame } from '../../../plugins/film/lib/render-ranges.mjs';
import { mixed } from './sound.mjs';
import { Voice } from './coders.mjs';
import { Pictures, settings } from './pictures.mjs';
import { target } from './store.mjs';

const w = globalThis;
const d = globalThis.document;
/* the film's page says its own time by every clock but this one */
const clock = () => (w.filmHost?.now ?? performance.now.bind(performance))();
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const seen = () =>
  d.visibilityState === 'visible'
    ? null
    : new Promise((r) => {
        const look = () => d.visibilityState === 'visible' && (d.removeEventListener('visibilitychange', look), r());
        d.addEventListener('visibilitychange', look);
      });
/** An address of the film's as its original file, not the small copy a preview plays. */
export const input = (src) => {
  const url = new URL(src, w.location.href);
  url.hash = '';
  url.searchParams.set('of-original', '1');
  return Object.assign(new MB.Input({ source: new MB.UrlSource(url.href), formats: MB.ALL_FORMATS }), { href: url.href });
};

/* ── clips drawn by the canvas itself ── */
const QUIET = {
  mixBlendMode: 'normal',
  filter: 'none',
  maskImage: 'none',
  backdropFilter: 'none',
  boxShadow: 'none',
  borderRadius: '0px',
  padding: '0px',
  borderWidth: '0px',
  outlineStyle: 'none',
  imageRendering: 'auto',
  perspective: 'none',
  objectViewBox: 'none',
};
const MOVES = new Set([
  'offset',
  'computedOffset',
  'easing',
  'composite',
  'transform',
  'translate',
  'scale',
  'rotate',
  'opacity',
  'transformOrigin',
]);
const plain = (css) => Object.entries(QUIET).every(([name, value]) => css[name] === undefined || css[name] === value || css[name] === '');
const flat = (css) => {
  const all = [
    ['translate', (v) => new DOMMatrix(`translate(${v.split(' ').slice(0, 2).join(',')})`)],
    ['rotate', (v) => (/^-?[\d.]+deg$/.test(v) ? new DOMMatrix(`rotate(${v})`) : null)],
    ['scale', (v) => new DOMMatrix(`scale(${v.split(' ').slice(0, 2).join(',')})`)],
    ['transform', (v) => new DOMMatrix(v)],
  ];
  let m = new DOMMatrix();
  for (const [name, read] of all) {
    if (css[name] === 'none') continue;
    const one = read(css[name]);
    if (!one?.is2D) return null;
    m = m.multiply(one);
  }
  return m;
};
/** Whether a clip can be drawn by the canvas from its own picture, from what the film says of it: a video from its file, a still as it is loaded. */
const readable = (c) =>
  (c.kind === 'video'
    ? !c.row.reverse && (c.span?.speed ?? 1) > 0
    : c.kind === 'still' && !c.anim && c.el?.complete && c.el.naturalWidth > 0) &&
  !/--(?:of|fx)-(?!a[xy])/.test(c.row.style ?? '') &&
  !/clip-path|mask|filter|blend|view-box/.test(c.row.style ?? '') &&
  c.row.fill === undefined;
/** How it stands in the picture now: null when it is more than placed, moved and faded. */
function standing(c) {
  const v = c.el;
  const css = w.getComputedStyle(v);
  const up = w.getComputedStyle(v.parentElement);
  if (!plain(css) || !plain(up) || up.opacity !== '1' || !['contain', 'cover', 'fill'].includes(css.objectFit)) return null;
  if (!c.quick && css.clipPath !== 'none') return null;
  const [px, py] = css.objectPosition.split(' ').map((one) => (one.endsWith('%') ? Number.parseFloat(one) / 100 : NaN));
  if (Number.isNaN(px) || Number.isNaN(py)) return null;
  for (const a of v.getAnimations())
    if (a.effect?.getKeyframes?.().some((k) => Object.keys(k).some((name) => !MOVES.has(name)))) return null;
  const m = flat(css);
  if (!m) return null;
  const [ox, oy] = css.transformOrigin.split(' ').map(Number.parseFloat);
  return {
    x: v.offsetLeft,
    y: v.offsetTop,
    w: Number.parseFloat(css.width),
    h: Number.parseFloat(css.height),
    fit: css.objectFit,
    px,
    py,
    alpha: Number(css.opacity),
    m,
    ox,
    oy,
  };
}
/** A still as the files' pictures are: with its size, and drawn the same way. */
const stillOf = (el) => ({
  displayWidth: el.naturalWidth,
  displayHeight: el.naturalHeight,
  draw: (ctx, ...where) => ctx.drawImage(el, ...where),
  close: () => {},
});
/** One picture of a clip's file laid where the page would show it. */
function lay(ctx, sample, s) {
  const [sw, sh] = [sample.displayWidth, sample.displayHeight];
  const k = s.fit === 'fill' ? null : Math[s.fit === 'cover' ? 'max' : 'min'](s.w / sw, s.h / sh);
  const [dw, dh] = k ? [sw * k, sh * k] : [s.w, s.h];
  ctx.save();
  ctx.globalAlpha *= s.alpha;
  ctx.translate(s.x + s.ox, s.y + s.oy);
  ctx.transform(s.m.a, s.m.b, s.m.c, s.m.d, s.m.e, s.m.f);
  ctx.translate(-s.ox, -s.oy);
  /* half a point of rounding (a clip of 1920 × 1088) fills its box, as the page has it */
  if (Math.abs(dw - s.w) < 1.01 && Math.abs(dh - s.h) < 1.01) sample.draw(ctx, 0, 0, s.w, s.h);
  else {
    const [x, y] = [(s.w - dw) * s.px, (s.h - dh) * s.py];
    if (dw > s.w + 0.01 || dh > s.h + 0.01) {
      const [cw, ch] = [Math.min(dw, s.w), Math.min(dh, s.h)];
      sample.draw(
        ctx,
        (Math.max(0, -x) / dw) * sw,
        (Math.max(0, -y) / dh) * sh,
        (cw / dw) * sw,
        (ch / dh) * sh,
        Math.max(0, x),
        Math.max(0, y),
        cw,
        ch,
      );
    } else sample.draw(ctx, x, y, dw, dh);
  }
  ctx.restore();
}

/** The whole film as the work says it (../tab/films.mjs). `say({ part, said })`: how far it is. */
export async function film({ id, spec, stage }, say) {
  const began = clock();
  const took = { ready: 0, page: 0, paint: 0, clips: 0, encode: 0, sound: 0 };
  while (!w.film?.frame) await tick(20);
  /* whatever a page in the background still waits for comes when somebody looks at it, and that is said */
  let stood = false;
  const telling = setInterval(() => {
    const stands = d.visibilityState !== 'visible' && clock() - began > 20_000;
    if (stands !== stood) say({ part: undefined, said: { hidden: stands } });
    stood = stands;
    if (!stands)
      say({
        part: 0,
        said: { prepare: Math.min(0.9, 0.1 + (w.__filmProgress?.() ?? 0) / Math.max(1, d.querySelectorAll('section > *').length)) },
      });
  }, 700);
  try {
    await (typeof w.film.ready === 'function' ? w.film.ready() : w.film.ready);
  } finally {
    clearInterval(telling);
  }
  await d.fonts.ready;
  took.ready = clock() - began;
  const fps = spec.rate.num / spec.rate.den;
  const [W, H] = [stage.w, stage.h];
  const end = w.film.duration;
  if (!Number.isFinite(end)) throw new Error('this page has no end: give a range');
  const chosen = spec.ranges ?? (spec.range ? [spec.range] : [[0, end]]);
  const { spans, count: N } = renderSelection(chosen, fps, end);
  const { size, place } = spec.picture;

  /* the canvas takes the film's sections in as they are, documents and clocks and all */
  const canvas = d.createElement('canvas');
  Object.assign(canvas, { width: size.w, height: size.h });
  canvas.setAttribute('content', 'drawable');
  canvas.setAttribute('layoutsubtree', '');
  canvas.style.cssText = `position:absolute;inset:0;display:block;margin:0;padding:0;border:none;width:${W}px;height:${H}px`;
  const root = d.createElement('div');
  root.setAttribute('drawable', '');
  root.dataset.filmSurface = '';
  root.style.cssText = `position:relative;overflow:hidden;width:${W}px;height:${H}px`;
  const ground = w.getComputedStyle(d.body).backgroundColor;
  canvas.append(root);
  const sections = [...d.body.children].filter((e) => e.localName === 'section');
  d.body.append(canvas);
  for (const e of sections) root.moveBefore(e, null);
  /* a browser begins a clip's own movement anew when its section is moved: it is held at the clip's time again (timeline.mjs `hold`) */
  for (const c of w.__filmEditor.stage.clips()) {
    const moves = c.el?.getAnimations() ?? [];
    if (!moves.length) continue;
    for (const one of moves) one.pause();
    c.anims = new Set(moves);
    c.moves = true;
  }
  d.head.append(Object.assign(d.createElement('style'), { textContent: '[data-pominis-quick]{clip-path:inset(100%)!important}' }));
  const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
  ctx.imageSmoothingQuality = 'high';
  const paint = async () => {
    for (;;) {
      if (d.visibilityState !== 'visible') {
        say({ part: undefined, said: { hidden: true } });
        await seen();
        say({ part: undefined, said: { hidden: false } });
      }
      const painted = await new Promise((ok) => {
        const late = setTimeout(() => ok(false), 5000);
        canvas.addEventListener('paint', () => (clearTimeout(late), ok(true)), { once: true });
        canvas.requestPaint();
      });
      if (painted) return;
      if (d.visibilityState === 'visible' && (paint.late = (paint.late ?? 0) + 1) > 6) throw new Error('this tab is not painted');
    }
  };
  if (d.visibilityState === 'visible') await paint();

  const out = target(id, spec.container === 'webm' ? 'webm' : 'mp4');
  const picture = new MB.EncodedVideoPacketSource(spec.picture.codec);
  out.output.addVideoTrack(picture, { frameRate: fps, maximumPacketCount: N + 8 });
  const sounds = spec.silent ? [] : w.__filmSounds?.() ?? [];
  let voice = null;
  if (sounds.length) {
    const codec = spec.container === 'webm' ? 'opus' : 'aac';
    const source = new MB.EncodedAudioPacketSource(codec);
    voice = await new Voice(source, { codec, bitrate: 192000, seconds: N / fps }).open();
    out.output.addAudioTrack(source, {
      maximumPacketCount: Math.ceil(((N / fps) * 48000) / (spec.container === 'webm' ? 480 : 1024)) + 64,
    });
  }
  const config = await settings(spec.picture, fps);
  await out.output.start();
  const coder = new Pictures({ config, source: picture, fps, each: Math.max(1, Math.round(2 * fps)) });
  const heard = voice
    ? mixed({ sounds, spans, seconds: N / fps, loudness: spec.loudness, input, say: (phase) => say({ said: { phase } }) })
    : null;
  let laid = 0;
  /** The sound goes along with the picture, a second at a time: neither waits in memory for the other. */
  const sound = async (until) => {
    const s = clock();
    while (heard && laid < until) {
      const next = await heard.next();
      if (next.done) break;
      await voice.add(next.value.at, next.value.left, next.value.right);
      laid = (next.value.at + next.value.left.length) / 48000;
    }
    took.sound += clock() - s;
  };

  /* their page as their host knows it, in the very window it speaks of */
  const page = asHosted(FilmPage, { evaluate: async (fn, given) => fn(given), url: () => w.location.href });
  const E = w.__filmEditor;
  const pictures = () => E.stage.clips().filter((c) => c.kind !== 'sound');
  const never = new Set();
  const glass = new Map();
  const quick = new Set();
  let painted = false; // since this moment of the film was drawn
  const surface = {
    supplies: (v) => v.dataset.pominisQuick !== undefined,
    canPaint: () => true,
    paint: async () => {
      await paint();
      painted = true;
    },
  };
  const mark = (c, on) => {
    if (on === quick.has(c)) return;
    c.surfaceBackground = on;
    c.quick = on;
    if (on) c.el.dataset.pominisQuick = '';
    else delete c.el.dataset.pominisQuick;
    quick[on ? 'add' : 'delete'](c);
  };
  /** Something over a clip that looks through itself needs the clip in the page. */
  const looksThrough = (c) => {
    if (glass.get(c) !== undefined) return glass.get(c);
    const css = w.getComputedStyle(c.el);
    let is = css.mixBlendMode !== 'normal' || css.backdropFilter !== 'none';
    if (c.kind === 'page') {
      if (!c.win?.document) return false;
      is ||= /backdrop-filter|mix-blend-mode/.test(c.win.document.documentElement.outerHTML);
    }
    glass.set(c, is);
    return is;
  };
  /* ── pages that stand still: a page over the clips is painted anew only when something in it has changed ── */
  const watched = new Map();
  /** How often a page has changed; null: it moves by itself, or holds what nobody can watch, and is painted for every picture. */
  const changes = (c) => {
    const at = c.kind === 'page' && !c.moves && c.win?.document;
    if (!at) return null;
    let one = watched.get(at);
    if (!one) {
      one = {
        n: 0,
        odd:
          Boolean(at.querySelector('canvas,video,audio,iframe,object,embed,animate,animateTransform,animateMotion')) ||
          /insertRule|adoptedStyleSheets|attachShadow/.test(at.documentElement.innerHTML),
      };
      new c.win.MutationObserver(() => (one.n += 1)).observe(at, { subtree: true, attributes: true, childList: true, characterData: true });
      watched.set(at, one);
    }
    return one.odd || c.win.filmHost?.frameRequested || at.getAnimations().length ? null : one.n;
  };
  const readers = new Map();
  const shut = async (c) => {
    const r = readers.get(c);
    readers.delete(c);
    await r?.it.return?.();
    r?.file.dispose();
  };
  const during = (c, t) => t >= (c.pictureAt ?? c.at) && t < (c.pictureEnd ?? c.end);
  const momentOf = (c, t) => sourceAt(c.span, Math.max(0, t - c.at), c.row) + 0.001;
  /** The picture of a clip at picture `n` of the film: its file is read forwards, and the moments that follow are said to the decoder in advance. */
  async function read(c, n) {
    let r = readers.get(c);
    if (r && r.next !== n) {
      await shut(c);
      r = null;
    }
    if (!r) {
      const file = input(c.row.src);
      const track = await file.getPrimaryVideoTrack();
      const moments = (function* () {
        for (let k = n, before = -1; k < N; k++) {
          const t = selectionFrame(spans, k) / fps;
          if (!during(c, t) || t < before) return;
          before = t;
          yield momentOf(c, t);
        }
      })();
      r = { file, it: track ? new MB.VideoSampleSink(track).samplesAtTimestamps(moments) : null };
      readers.set(c, r);
      while (readers.size > 4)
        await shut([...readers.keys()].find((one) => one !== c && !quick.has(one)) ?? [...readers.keys()].find((one) => one !== c));
    }
    r.next = n + 1;
    return r.it ? (await r.it.next()).value ?? null : null;
  }

  let lastRoot = null;
  let lastCast = null;
  let quicks = 0;
  let spared = 0;
  let lastSaid = 0;
  const samples = spec.samples ?? 1;
  for (let n = 0; n <= N; ) {
    if (n === N) {
      n = await coder.end(N);
      if (n === N) break;
      continue;
    }
    const t = selectionFrame(spans, n) / fps;
    for (let j = 0; j < samples; j++) {
      const at = samples > 1 ? Math.max(0, Math.min(end - 1e-6, t + ((j + 0.5) / samples - 0.5) * (spec.shutter / fps))) : t;
      let s = clock();
      const now = pictures()
        .filter((c) => !c.hidden && !c.disabled && !c.missing && during(c, at))
        .sort((a, b) => b.ti - a.ti);
      let below = 0;
      while (below < now.length && readable(now[below]) && !never.has(now[below])) below += 1;
      if (samples > 1 || now.slice(below).some(looksThrough)) below = 0;
      for (const c of pictures()) mark(c, now.indexOf(c) >= 0 && now.indexOf(c) < below);
      const rest = now.length - below;
      painted = false;
      /* who is in the picture, in which order: when it is as it was, nothing new has to load */
      const cast = now.map((c) => c.id).join(' ');
      const calm = cast === lastCast && now.slice(below).every((c) => changes(c) !== null);
      lastCast = cast;
      await (calm || !rest ? alone(at) : page.seek(at, { sample: j, samples, surface }));
      let stands = now.slice(0, below).map((c) => [c, standing(c)]);
      const odd = stands.findIndex(([, one]) => !one);
      if (odd >= 0) {
        never.add(stands[odd][0]);
        for (const [c] of stands.slice(odd)) mark(c, false);
        stands = stands.slice(0, odd);
        painted = false;
        await page.seek(at, { sample: j, samples, surface });
      }
      took.page += clock() - s;
      s = clock();
      /* what stands over the clips, in words: when it is as it was, the canvas still has it */
      const over = [...now.slice(stands.length).map((c) => ({ c, n: changes(c) })), ...E.stage.captions()].reduce(
        (all, one) =>
          all === null || ('c' in one && one.n === null)
            ? null
            : `${all}\n${'c' in one ? `${one.c.id} ${one.n} ${one.c.el.style.cssText}` : `${one.track}/${one.id}/${one.el.textContent}`}`,
        '',
      );
      /* with nothing over the clips the page has no part in this picture: that goes on also in a tab nobody looks at */
      const bare = over === '';
      if (!bare && (over === null || over !== lastRoot)) await (painted ? null : paint());
      else spared += 1;
      if (!bare) lastRoot = over;
      took.paint += clock() - s;
      s = clock();
      if (j === 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, size.w, size.h);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(place.x, place.y, place.w, place.h);
      ctx.clip();
      ctx.globalAlpha = 1 / (j + 1);
      if (ground !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = ground;
        ctx.fillRect(place.x, place.y, place.w, place.h);
      }
      ctx.setTransform(place.w / W, 0, 0, place.h / H, place.x, place.y);
      for (const [c, one] of stands) {
        const got = c.kind === 'still' ? stillOf(c.el) : await read(c, n);
        if (!got) continue;
        lay(ctx, got, one);
        got.close();
        quicks += 1;
      }
      took.clips += clock() - s;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (!bare) ctx.drawElementImage(root, place.x, place.y, place.w, place.h);
      ctx.restore();
    }
    const s = clock();
    n = await coder.take(canvas, n);
    took.encode += clock() - s;
    if (n % 6 === 0) await sound(n / fps);
    if (clock() - lastSaid > 500) {
      lastSaid = clock();
      say({ part: n / N, said: { done: Math.min(n, N - 1), total: N } });
    }
  }
  for (const c of [...readers.keys()]) await shut(c);
  await sound(Infinity);
  await voice?.end();
  say({ part: 0.99, said: { phase: 'finishing' } });
  await out.finish();
  return {
    pictures: N,
    quick: quicks,
    spared,
    lost: coder.lost ?? 0,
    ms: Math.round(clock() - began),
    took: Object.fromEntries(Object.entries(took).map(([k, v]) => [k, Math.round(v)])),
    ...(spec.ranges ? { ranges: spans.map((one) => [one.from, one.to]) } : {}),
    renderer: '',
    size: out.size(),
  };
  /** A moment with nothing in the page but captions: no video to wait for, no page. */
  async function alone(t) {
    w.filmHost?.time?.(t, 0);
    await w.film.frame(t, { sample: 0, samples: 1, preview: false });
    w.filmHost?.settle?.(t);
  }
}
