/** A GIF and a PDF as the maker's tab and the Studio make them online. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { dithered, nearestIn } from '../draw/gif.mjs';
import { plan, read } from '../tab/tools.mjs';
import { pdfOf } from '../tab/browser.mjs';

const root = mkdtempSync(join(tmpdir(), 'gif-'));
after(() => rmSync(root, { recursive: true, force: true }));
const palette = [[0, 0, 0], [255, 255, 255], [255, 0, 0], [0, 0, 255]]; // prettier-ignore
const picture = (w, h, colour) => Uint8ClampedArray.from({ length: w * h * 4 }, (_, n) => [...colour(((n / 4) | 0) % w, (n / 4 / w) | 0), 255][n % 4]); // prettier-ignore

test('what stands still is not written again, what moves is, and a tremble of the encoder is no movement', () => {
  const nearest = nearestIn(palette);
  const first = picture(8, 4, () => [255, 0, 0]);
  assert.deepEqual([...new Set(dithered(first, [], 8, 4, palette, nearest))], [2]);
  const shown = new Uint8ClampedArray(first);
  const next = picture(8, 4, (x) => (x < 3 ? [0, 0, 255] : [253, 2, 1]));
  const out = dithered(next, shown, 8, 4, palette, nearest);
  for (let n = 0; n < out.length; n += 1) assert.equal(out[n], n % 8 < 3 ? 3 : 255);
  assert.deepEqual([...shown.slice(0, 3)], [0, 0, 255], 'what was written is what is shown now');
  assert.deepEqual([...shown.slice(12, 15)], [255, 0, 0], 'what was not written is still the old one');
});
test('a grey between two colours comes out as a mixture of both', () => {
  const out = dithered(
    picture(40, 40, () => [128, 128, 128]),
    [],
    40,
    40,
    palette.slice(0, 2),
    nearestIn(palette.slice(0, 2)),
  );
  const white = out.filter((one) => one === 1).length / out.length;
  assert.ok(white > 0.4 && white < 0.6, `${white}`);
});
test("OpenFilm's words for a GIF are the tab's work, and a format nobody makes here is none", () => {
  const words = ['-i', 'gif.mp4', '-filter_complex', '[0:v]split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle', '-loop', '0', '.x.partial.gif']; // prettier-ignore
  assert.equal(plan(read(words)).kind, 'gif');
  assert.equal(plan(read(['-i', 'a.mov', '-c:v', 'prores_ks', 'b.mov'])), null);
});
test('a PDF has a page for each picture, each whole on its page', () => {
  const pictures = ['960x540', '540x960'].map((size, n) => {
    const at = join(root, `${n}.jpg`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=s=${size}:d=0.1`, '-frames:v', '1', at]);
    return readFileSync(at);
  });
  const pdf = pdfOf(pictures, 1920, 1080);
  writeFileSync(join(root, 'two.pdf'), pdf);
  const text = pdf.toString('latin1');
  assert.match(text, /^%PDF-1\.4/);
  assert.equal(text.match(/\/Type \/Page /g).length, 2);
  assert.match(text, /\/MediaBox \[0 0 1440 810\]/);
  const index = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(index, index + 4), 'xref');
  for (const [, at] of text.slice(index).matchAll(/(\d{10}) 00000 n/g)) assert.match(text.slice(Number(at), Number(at) + 12), /^\d+ 0 obj/);
  for (const one of pictures) assert.ok(pdf.includes(one), 'the picture is in it as it is');
});
