/**
 * Where the faces of a picture are, found on this computer: YuNet (eyes/yunet.onnx, 230 KB, MIT, OpenCV's model zoo), run by the
 * onnxruntime-web that OpenFilm brings along for its own models. No service, no download, nothing leaves the computer; ffmpeg reads the
 * picture. OpenFilm's own face model (MediaPipe's, for retouching) runs in a page only, is fetched on first use and misses the small faces of
 * three people at a table.
 */
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const MODEL = fileURLToPath(new URL('./yunet.onnx', import.meta.url));
const SURE = 0.6;
const SAME = 0.3;
const STRIDES = [8, 16, 32];

let ready = null;
const model = () =>
  (ready ??= (async () => {
    const own = createRequire(fileURLToPath(import.meta.resolve('openfilm/package.json')));
    const ort = own('onnxruntime-web');
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = 'error';
    return {
      ort,
      session: await ort.InferenceSession.create(await readFile(MODEL), { executionProviders: ['wasm'], logSeverityLevel: 3 }),
    };
  })().catch((error) => {
    ready = null;
    throw error;
  }));

const pixels = (file, w, h) =>
  new Promise((done, fail) => {
    const run = spawn('ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-i',
      file,
      '-frames:v',
      '1',
      '-vf',
      `scale=${w}:${h}:flags=area`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'bgr24',
      'pipe:1',
    ]);
    const out = [];
    let said = '';
    run.stdout.on('data', (d) => out.push(d));
    run.stderr.on('data', (d) => {
      said += d;
    });
    run.on('error', fail);
    run.on('close', (code) => (code ? fail(new Error(said.slice(0, 200))) : done(Buffer.concat(out))));
  });
const half = (from, w, h) => {
  const [W, H] = [w >> 1, h >> 1];
  const to = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      for (let c = 0; c < 3; c += 1) {
        const at = (y * 2 * w + x * 2) * 3 + c;
        to[(y * W + x) * 3 + c] = (from[at] + from[at + 3] + from[at + w * 3] + from[at + w * 3 + 3]) >> 2;
      }
  return to;
};

async function look(image, w, h) {
  const { ort, session } = await model();
  const [W, H] = [Math.ceil(w / 32) * 32, Math.ceil(h / 32) * 32];
  const data = new Float32Array(3 * W * H);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) for (let c = 0; c < 3; c += 1) data[c * W * H + y * W + x] = image[(y * w + x) * 3 + c];
  const said = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, H, W]) });
  const found = [];
  for (const s of STRIDES) {
    const [cls, obj, box, points] = ['cls', 'obj', 'bbox', 'kps'].map((name) => said[`${name}_${s}`].data);
    const across = W / s;
    for (let n = 0; n < cls.length; n += 1) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[n])) * Math.min(1, Math.max(0, obj[n])));
      if (score < SURE) continue;
      const c = n % across;
      const r = Math.floor(n / across);
      const bw = Math.exp(box[n * 4 + 2]) * s;
      const bh = Math.exp(box[n * 4 + 3]) * s;
      const x = (c + box[n * 4]) * s - bw / 2;
      const y = (r + box[n * 4 + 1]) * s - bh / 2;
      found.push({
        score,
        x: x / w,
        y: y / h,
        w: bw / w,
        h: bh / h,
        points: [0, 1, 2, 3, 4].map((p) => [((points[n * 10 + p * 2] + c) * s) / w, ((points[n * 10 + p * 2 + 1] + r) * s) / h]),
      });
    }
  }
  return found;
}
const both = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
};
const three = (n) => Math.round(n * 1000) / 1000;

/** Where a picture is sharp, in a coarse grid of digits: what it is about stands in focus. Lace and gravel count no more than an edge. */
function sharpOf(image, w, h) {
  const [W, H] = w > h ? [32, 18] : [18, 32];
  const light = new Float32Array(w * h);
  for (let n = 0; n < w * h; n += 1) light[n] = image[n * 3] * 0.11 + image[n * 3 + 1] * 0.59 + image[n * 3 + 2] * 0.3;
  const sum = new Float32Array(W * H);
  const of = new Float32Array(W * H);
  for (let y = 1; y < h - 1; y += 1)
    for (let x = 1; x < w - 1; x += 1) {
      const n = y * w + x;
      const edge = Math.abs(4 * light[n] - light[n - 1] - light[n + 1] - light[n - w] - light[n + w]);
      const cell = Math.floor((y * H) / h) * W + Math.floor((x * W) / w);
      sum[cell] += Math.min(edge, 24);
      of[cell] += 1;
    }
  const mean = sum.map((one, n) => one / of[n]);
  const order = [...mean].sort((a, b) => a - b);
  const full = Math.max(1, order[Math.floor(order.length * 0.9)]);
  return { w: W, h: H, at: [...mean].map((one) => Math.round(Math.min(1, one / full) * 9)).join('') };
}
/** What one sees of a picture: `faces`, the largest first: { x, y, w, h (shares of its width and height, forehead to chin), eyes, mouth ([x, y]), sure }; `sharp`: where it is in focus. */
export async function lookAt(file, wide = false) {
  const [w, h] = wide ? [640, 360] : [360, 640];
  const image = await pixels(file, w, h);
  const found = []; // twice: one of three people at a table is small, and a face as high as the picture is found only when it is made small
  for (const [one, x, y] of [
    [image, w, h],
    [half(image, w, h), w >> 1, h >> 1],
  ])
    found.push(...(await look(one, x, y)));
  const kept = [];
  for (const one of found.sort((a, b) => b.score - a.score)) if (!kept.some((other) => both(one, other) > SAME)) kept.push(one);
  const faces = kept
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .map(({ x, y, w: fw, h: fh, points, score }) => ({
      x: three(x),
      y: three(y),
      w: three(fw),
      h: three(fh),
      eyes: [three((points[0][0] + points[1][0]) / 2), three((points[0][1] + points[1][1]) / 2)],
      mouth: [three((points[3][0] + points[4][0]) / 2), three((points[3][1] + points[4][1]) / 2)],
      sure: three(score),
    }));
  return { faces, sharp: sharpOf(image, w, h) };
}
