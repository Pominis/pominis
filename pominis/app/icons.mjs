// POMINIS_ALSO=<the folder of the headless browser> pominis/dev/sandbox.sh run node pominis/app/icons.mjs   the app's signs, from mark/app.svg and mark/small.svg (for 32 px and less): .icns for the
// Mac (Apple's grid: 824 of 1024, with a little shadow), .ico and .png for Windows and Linux (edge to edge), and the plain mark in black and white for Windows' notification area.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const mark = join(root, 'pominis/app/mark');
const work = join(root, '.dev/box/tmp/icons');
const set = join(work, 'app.iconset');
rmSync(work, { recursive: true, force: true });
mkdirSync(set, { recursive: true });
const inside = (name) =>
  readFileSync(join(mark, `${name}.svg`), 'utf8')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
const whole = inside('app');
const small = inside('small');
const plain = (color) => whole.replace(/<rect[^>]*>/, '').replace(/fill="[^"]+"/g, `fill="${color}"`);
const svg = (size, body, box = '0 0 1024 1024') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}">${body}</svg>`;
const tile = (size, body, round) =>
  svg(size, `<defs><clipPath id="c"><rect width="1024" height="1024" rx="${round}"/></clipPath></defs><g clip-path="url(#c)">${body}</g>`);
const mac = (size) =>
  svg(
    size,
    `<defs><clipPath id="c"><rect width="1024" height="1024" rx="230"/></clipPath><filter id="s" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="12" stdDeviation="12" flood-color="#000" flood-opacity=".3"/></filter></defs><g filter="url(#s)"><g transform="translate(100 100) scale(.8047)"><g clip-path="url(#c)">${
      size <= 32 ? small : whole
    }</g></g></g>`,
  );
const { chromium } = createRequire(join(root, 'apps/desktop/package.json'))('playwright-core');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage();
const drawn = async (size, picture) => {
  await page.setViewportSize({ width: Math.max(size, 16), height: Math.max(size, 16) });
  await page.setContent(`<body style="margin:0">${picture}</body>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
};
for (const size of [16, 32, 128, 256, 512]) {
  writeFileSync(join(set, `icon_${size}x${size}.png`), await drawn(size, mac(size)));
  writeFileSync(join(set, `icon_${size}x${size}@2x.png`), await drawn(size * 2, mac(size * 2)));
}
execFileSync('/usr/bin/iconutil', ['-c', 'icns', '-o', join(mark, 'icon.icns'), set]);
const sizes = [16, 24, 32, 48, 64, 256];
const images = [];
for (const size of sizes) images.push(await drawn(size, tile(size, size <= 32 ? small : whole, 200)));
const head = Buffer.alloc(6 + 16 * images.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(images.length, 4);
let at = head.length;
images.forEach((png, i) => {
  const to = 6 + 16 * i;
  head.writeUInt8(sizes[i] % 256, to);
  head.writeUInt8(sizes[i] % 256, to + 1);
  head.writeUInt16LE(1, to + 4);
  head.writeUInt16LE(32, to + 6);
  head.writeUInt32LE(png.length, to + 8);
  head.writeUInt32LE(at, to + 12);
  at += png.length;
});
writeFileSync(join(mark, 'icon.ico'), Buffer.concat([head, ...images]));
writeFileSync(join(mark, 'icon.png'), images.at(-1));
for (const [name, color] of [
  ['tray-black', '#000'],
  ['tray-white', '#fff'],
])
  writeFileSync(join(mark, `${name}.png`), await drawn(32, svg(32, plain(color), '250 230 572 564')));
await browser.close();
rmSync(work, { recursive: true, force: true });
console.log('drawn');
