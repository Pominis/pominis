/**
 * A GIF out of a film that was drawn before, as OpenFilm asks ffmpeg for it: one palette out of all of its pictures, the rest of a colour handed on to
 * the points beside it (Sierra 2-4A), and a point that has stood still since the picture before is not written again. gifenc finds the palette and packs.
 */
import * as MB from './mediabunny.min.mjs';
import { GIFEncoder, quantize } from './gifenc.min.mjs';
import { post } from './desk.mjs';

const CLEAR = 255; // the colour that means: as it was
const STILL = 3; // so many of 255 a point may differ and counts as still: less than one sees, more than an encoder trembles
const SEEN = 48; // so many pictures the palette is made from
const PIECE = 1 << 20;

/** The nearest colour of the palette for every colour that comes, found once. */
export function nearestIn(palette) {
  const known = new Int16Array(1 << 15).fill(-1);
  return (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (known[key] >= 0) return known[key];
    let best = 0;
    let far = Infinity;
    for (let n = 0; n < palette.length; n += 1) {
      const [x, y, z] = [
        palette[n][0] - ((key >> 10) * 8 + 4),
        palette[n][1] - (((key >> 5) & 31) * 8 + 4),
        palette[n][2] - ((key & 31) * 8 + 4),
      ];
      const is = 2 * x * x + 4 * y * y + 3 * z * z;
      if (is < far) [far, best] = [is, n];
    }
    return (known[key] = best);
  };
}
/** One picture in the palette's colours. `shown`: what each point showed when it was last written, changed here; null: the first picture. */
export function dithered(data, shown, w, h, palette, nearest) {
  const out = new Uint8Array(w * h);
  let [now, next] = [new Float32Array((w + 2) * 3), new Float32Array((w + 2) * 3)];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const at = (y * w + x) * 4;
      if (
        shown.length &&
        Math.abs(data[at] - shown[at]) <= STILL &&
        Math.abs(data[at + 1] - shown[at + 1]) <= STILL &&
        Math.abs(data[at + 2] - shown[at + 2]) <= STILL
      ) {
        out[y * w + x] = CLEAR;
        continue;
      }
      const e = (x + 1) * 3;
      const want = [0, 1, 2].map((c) => Math.min(255, Math.max(0, data[at + c] + now[e + c])));
      const one = nearest(want[0] | 0, want[1] | 0, want[2] | 0);
      out[y * w + x] = one;
      for (let c = 0; c < 3; c += 1) {
        const rest = (want[c] - palette[one][c]) / 4;
        now[e + 3 + c] += rest * 2;
        next[e - 3 + c] += rest;
        next[e + c] += rest;
        if (shown.length) shown[at + c] = data[at + c];
      }
    }
    [now, next] = [next, now.fill(0)];
  }
  return out;
}

export async function gif({ id }, say) {
  const file = new MB.Input({ source: new MB.UrlSource(new URL(`/-/work/${id}/file/0`, location.href).href), formats: MB.ALL_FORMATS });
  try {
    const track = await file.getPrimaryVideoTrack();
    if (!track) throw new Error('the file has no picture');
    const [w, h] = [track.displayWidth, track.displayHeight];
    const times = [];
    for await (const one of new MB.EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true }))
      times.push([one.timestamp, one.duration]);
    times.sort((a, b) => a[0] - b[0]);
    if (!times.length) throw new Error('no picture came out');
    const end = times.at(-1)[0] + times.at(-1)[1];
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    const each = async function* (moments) {
      for await (const sample of new MB.VideoSampleSink(track).samplesAtTimestamps(moments)) {
        if (!sample) continue;
        sample.draw(ctx, 0, 0, w, h);
        sample.close();
        yield ctx.getImageData(0, 0, w, h).data;
      }
    };
    /* the palette: a share of the points of pictures from all along it */
    const chosen = times.filter((_, n) => n % Math.ceil(times.length / SEEN) === 0).map(([t]) => t);
    const share = Math.max(1, Math.floor((w * h * chosen.length) / 400_000));
    const points = [];
    for await (const data of each(chosen))
      for (let n = points.length % share; n < w * h; n += share) points.push(data[n * 4], data[n * 4 + 1], data[n * 4 + 2], 255);
    const palette = quantize(new Uint8ClampedArray(points), 255, { format: 'rgb565' });
    const nearest = nearestIn([...palette]); // not what fills it up below
    while (palette.length < 256) palette.push([0, 0, 0]);
    const out = GIFEncoder({ initialCapacity: PIECE });
    let sent = 0;
    const send = async (all) => {
      const bytes = out.bytesView();
      if (!all && bytes.length - sent < PIECE) return;
      await post(`${id}/out?at=${sent}`, bytes.slice(sent));
      sent = bytes.length;
    };
    let shown = [];
    let n = 0;
    for await (const data of each(times.map(([t]) => t))) {
      const until = times[n + 1]?.[0] ?? end;
      const long = Math.max(2, Math.round((until - times[0][0]) * 100) - Math.round((times[n][0] - times[0][0]) * 100));
      const index = dithered(data, shown, w, h, palette, nearest);
      out.writeFrame(index, w, h, {
        ...(n ? { transparent: true, transparentIndex: CLEAR } : { palette, repeat: 0 }),
        delay: long * 10,
        dispose: 1,
      });
      if (!n) shown = new Uint8ClampedArray(data);
      n += 1;
      void say({ part: n / times.length });
      await send(false);
    }
    out.finish();
    await send(true);
    return { pictures: n, size: sent };
  } finally {
    file.dispose();
  }
}
