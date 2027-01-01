/**
 * Sheets for an assistant that is to look: all pictures of one person beside the agreed face, each with its number, and a scene as a viewer has
 * it, view by view, cut as it is seen, with a dark band where the words stand. Small pictures in Studio's own folder, made on this computer;
 * they cost nothing. The numbers are drawn as boxes, so no font is needed.
 */
import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { people } from './eyes/frame.mjs';
const run = promisify(execFile);
const cut = (area) => (area ? `crop=w=iw*${area[2]}:h=ih*${area[3] ?? area[2]}:x=iw*${area[0]}:y=ih*${area[1]},` : '');

const [W, H, ACROSS, A_SHEET] = [270, 480, 5, 14];
const PARTS = {
  a: [0, 0, 12, 3],
  b: [12, 0, 3, 12],
  c: [12, 12, 3, 12],
  d: [0, 22, 12, 3],
  e: [0, 12, 3, 12],
  f: [0, 0, 3, 12],
  g: [0, 11, 12, 3],
};
const SIGNS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
/** A number at the top left, white on black. */
const number = (n) => {
  const signs = [...String(n)];
  return [
    `drawbox=x=6:y=6:w=${signs.length * 22 + 12}:h=39:color=black:t=fill`,
    ...signs.flatMap((sign, at) =>
      [...SIGNS[sign]].map((part) => {
        const [x, y, w, h] = PARTS[part];
        return `drawbox=x=${14 + at * 22 + x}:y=${13 + y}:w=${w}:h=${h}:color=white:t=fill`;
      }),
    ),
  ].join(',');
};

/** `pictures`: files of the project, numbered from 1 or by `numbers`; `face`: one before them without a number, or none. Answers with the sheets: [{ file, from, to }]. */
export async function sheets(root, name, face, pictures, numbers = pictures.map((_, n) => n + 1), areas = []) {
  await mkdir(join(root, '.openfilm/faces'), { recursive: true });
  const made = [];
  for (let from = 0; from < pictures.length; from += A_SHEET) {
    const some = pictures.slice(from, from + A_SHEET);
    const first = face ? 1 : 0;
    const files = [...(face ? [face] : []), ...some];
    const file = `.openfilm/faces/${name}-${made.length + 1}.jpg`;
    const cells = files.map(
      (_, n) =>
        `[${n}:v]${
          n >= first ? cut(areas[from + n - first]) : ''
        }scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x202024,setsar=1,format=yuv444p${
          n >= first ? `,${number(numbers[from + n - first])}` : ''
        }[c${n}]`,
    );
    const layout = files.map((_, n) => `${(n % ACROSS) * W}_${Math.floor(n / ACROSS) * H}`).join('|');
    const graph =
      files.length > 1
        ? `${cells.join(';')};${files.map((_, n) => `[c${n}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=0x202024[out]`
        : `${cells[0].replace(/\[c0\]$/, '[out]')}`;
    await run('ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-y',
      ...files.flatMap((one) => ['-i', join(root, one)]),
      '-filter_complex',
      graph,
      '-map',
      '[out]',
      '-frames:v',
      '1',
      '-q:v',
      '4',
      join(root, file),
    ]);
    made.push({ file, from: from + 1, to: from + some.length });
  }
  return made;
}

/**
 * The faces of a picture large enough to be compared: null where they are already (then the whole picture is shown), else a part for each of the people who
 * count, from left to right, with their hair and shoulders. [left, top, width, height]
 */
export function heads(seen, wide = false) {
  const some = people(seen?.faces, 0.33);
  /* also who stands behind the other */ if (!some.length || (some.length === 1 && some[0].w * (wide ? 1.78 : 1) > 0.25) || some.length > 4)
    return null;
  const shape = wide ? 1 / 3.16 : 1; // the cell is upright, whatever the picture is
  return [...some]
    .sort((a, b) => a.x - b.x)
    .map((one) => {
      const h = Math.min(1, one.h * 2.6);
      const w = Math.min(1, h * shape);
      const at = (middle, size) => Math.round(Math.min(1 - size, Math.max(0, middle - size / 2)) * 1000) / 1000;
      return [at(one.x + one.w / 2, w), at(one.y + one.h * 0.62, h), w, h];
    });
}

const TALL = [
  [10, 5, 300],
  [18, 6, 256],
  [28, 7, 224],
];
const FLAT = [
  [12, 3, 512],
  [20, 4, 384],
  [30, 5, 306],
]; // so many views, so many beside each other, so wide each: never wider than what an assistant sees sharp
/** Where one taps in a view: a white frame, black around it, about as large as the button. */
const framed = (spots, w, h) =>
  spots.flatMap(([x, y]) => {
    const [bw, bh] = w > h ? [0.2, 0.14] : [0.34, 0.1];
    const at = (grow) =>
      `x=${Math.round((x - bw / 2) * w) - grow}:y=${Math.round((y - bh / 2) * h) - grow}:w=${Math.round(bw * w) + 2 * grow}:h=${
        Math.round(bh * h) + 2 * grow
      }`;
    return [`drawbox=${at(2)}:color=black:t=2`, `drawbox=${at(0)}:color=white:t=3`];
  });
/** One that moves is there three times, side by side: its first moment, its middle, its end. */
const moments = ({ item, video, ...view }) =>
  video
    ? [
        ['-ss', '0', '-i', video],
        ['middle', '-i', video],
        ['-sseof', '-0.15', '-i', video],
      ].map((from, n) => ({ ...view, from, spots: n === 2 ? view.spots : undefined }))
    : [{ ...view, from: ['-i', item] }];
const inputOf = async (root, from) => {
  const file = join(root, from.at(-1));
  if (from[0] !== 'middle') return [...from.slice(0, -1), file];
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return ['-ss', String(Math.round(Number(stdout) * 500) / 1000 || 0), '-i', file];
};
/** A scene as it is seen: `views`: [{ n, item, video?, area?, top, spots? }], `n` its number in the scene, `top` where its words begin (1: none), `spots` where one taps. One sheet; a very long scene has two. Answers with [{ file, from, to }]. */
export async function seenSheet(root, name, scene, wide = false) {
  const views = scene.flatMap(moments);
  await mkdir(join(root, '.openfilm/faces'), { recursive: true });
  const sizes = wide ? FLAT : TALL;
  const made = [];
  const most = sizes.at(-1)[0];
  for (let from = 0; from < views.length; from += most) {
    const some = views.slice(from, from + most);
    const [, across, w] = sizes.find(([count]) => some.length <= count);
    const h = Math.round((wide ? (w * 9) / 16 : (w * 16) / 9) / 2) * 2;
    const gap = 6;
    const file = `.openfilm/faces/${name}-seen${from ? `-${made.length + 1}` : ''}.jpg`;
    const cells = some.map(
      ({ area, top, n: called, spots }, n) =>
        `[${n}:v]${cut(area)}scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=yuv444p${
          top < 1 ? `,drawbox=x=0:y=${Math.round(top * h)}:w=${w}:h=${h - Math.round(top * h)}:color=black@0.62:t=fill` : ''
        }${spots?.length ? `,${framed(spots, w, h).join(',')}` : ''},${number(called)},pad=${w + gap}:${h + gap}:0:0:color=0x707070[c${n}]`,
    );
    const graph =
      some.length > 1
        ? `${cells.join(';')};${some.map((_, n) => `[c${n}]`).join('')}xstack=inputs=${some.length}:layout=${some
            .map((_, n) => `${(n % across) * (w + gap)}_${Math.floor(n / across) * (h + gap)}`)
            .join('|')}:fill=0x707070[out]`
        : cells[0].replace(/\[c0\]$/, '[out]');
    await run('ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-y',
      ...(await Promise.all(some.map(({ from: of }) => inputOf(root, of)))).flat(),
      '-filter_complex',
      graph,
      '-map',
      '[out]',
      '-frames:v',
      '1',
      '-q:v',
      '3',
      join(root, file),
    ]);
    made.push({ file, from: from + 1, to: from + some.length });
  }
  return made;
}
