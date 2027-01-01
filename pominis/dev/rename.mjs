/**
 * node pominis/dev/rename.mjs "Your Studio" ["Who makes it"] [https://your.site]
 * For whoever publishes a version of their own (../../TRADEMARK.md): puts that name in place of ours wherever the Studio speaks of itself, and a plain sign
 * in place of our mark. Nothing else: comments, folders, the command `pominis` and the names of things in code stay, so our next version can still be
 * merged; and who has written what stays, because the licence asks for it (licences, NOTICE.md, authors in manifests). What it did is in `git diff`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [name, maker = name, page = ''] = process.argv.slice(2);
if (!name || !/^[\p{L}\p{N}][\p{L}\p{N} .-]{1,40}$/u.test(name) || /pominis|openfilm/i.test(name + maker)) {
  console.log(
    'node pominis/dev/rename.mjs "Your Studio" ["Who makes it"] [https://your.site]   a name of your own: letters, digits and spaces',
  );
  process.exit(1);
}
const root = fileURLToPath(new URL('../..', import.meta.url));
const short =
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'my-studio';
const changed = [];
const change = (file, how) => {
  const old = readFileSync(join(root, file), 'utf8');
  const text = how(old);
  if (text === old) return;
  writeFileSync(join(root, file), text);
  changed.push(file);
};

/* 1. Whose it is, for a program */
change('pominis/brand.mjs', (text) =>
  Object.entries({
    name,
    maker,
    id: `${/^https?:\/\/([\w.-]+)/.exec(page)?.[1].split('.').reverse().join('.') ?? 'local'}.${short}`,
    link: short,
    home: `.${short}`,
    folder: name,
    page,
    repository: '',
    docs: '',
    feedback: '',
    discussions: '',
  }).reduce(
    (now, [key, value]) => now.replace(new RegExp(`(\\n +${key}: )'[^']*'`), (_, before) => `${before}${JSON.stringify(value)}`),
    // our service, our community and our website are not theirs: without an address of their own there is none
    text.replace(/(tried\('POMINIS_\w+'), '[^']*'\)/g, '$1)'),
  ),
);
change('plugins/story/leave.mjs', (text) =>
  text.replace(/(export const TOOL = \{ name: '[^']*'), url: '[^']*'/, (_, before) =>
    page ? `${before}, url: ${JSON.stringify(page)}` : before,
  ),
);

/* 2. What is said to somebody */
const COMMENT = /^\s*(?:\*|\/\/|\/\*)|^\s*#(?!!)/;
const said = (line) =>
  COMMENT.test(line)
    ? line
    : line
        .replace(/Pominis Studio/g, name)
        .replace(/Pominis-Studio/g, name.replace(' ', '-'))
        .replace(/PominisStudio(?:-next)?(?=["/])/g, name.replace(/[^\p{L}\p{N}]/gu, ''))
        .replace(/(?<![\w./@-])Pominis(?![A-Za-z-])/g, maker);
const files = execFileSync('git', ['-C', root, 'ls-files', '-z', 'pominis', 'plugins/story', 'plugins/play'], { encoding: 'utf8' })
  .split('\0')
  .filter(
    (file) =>
      /\.(?:mjs|js|ts|tsx|html|sh)$/.test(file) &&
      !/^pominis\/(?:shelf|dev|examples)\/|\/test\/|\.min\.|(?:^|\/)licences\.mjs$|^pominis\/brand\.mjs$/.test(file),
  );
for (const file of files) change(file, (text) => text.split('\n').map(said).join('\n'));

/* 3. The sign: a triangle over a line, in the box of ours (507 by 530) */
const TOP = 'M95 40L430 233L95 426Z';
const FOOT = 'M95 462H430V500H95Z';
const COLOUR = '#8E8E99';
const brand = JSON.parse(readFileSync(join(root, 'pominis/page/home/brand.json'), 'utf8'));
for (const file of files)
  change(file, (text) =>
    text.includes(brand.mark.top)
      ? text
          .replaceAll(brand.mark.top, TOP)
          .replaceAll(brand.mark.foot, FOOT)
          .replace(/#FF2D55/gi, COLOUR)
      : text,
  );
const { box } = brand.mark;
writeFileSync(
  join(root, 'pominis/page/home/brand.json'),
  `${JSON.stringify(
    {
      about: `The sign and the name of ${name}. With a drawing of the name (\`d\` and its \`box\`) in place of \`text\` that is shown.`,
      red: COLOUR,
      mark: { box, top: TOP, foot: FOOT },
      name: { text: maker },
      studio: { text: name },
    },
    null,
    2,
  )}\n`,
);
const sign = (size, scale, ground) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${ground}"/><g transform="translate(${
    (size - 507 * scale) / 2
  } ${(size - 530 * scale) / 2}) scale(${scale})"><path d="${TOP}" fill="${COLOUR}"/><path d="${FOOT}" fill="#fff"/></g></svg>\n`;
writeFileSync(join(root, 'pominis/page/mark.svg'), sign(100, 0.12, '#1e1c23').replace('<rect ', '<rect rx="22" '));
for (const one of ['app', 'small']) writeFileSync(join(root, `pominis/app/mark/${one}.svg`), sign(1024, 1.1, '#0B0A0D'));
changed.push('pominis/page/home/brand.json', 'pominis/page/mark.svg', 'pominis/app/mark/app.svg', 'pominis/app/mark/small.svg');

console.log(`${name}: ${new Set(changed).size} files changed (git diff). What is left:
- draw a sign of your own in place of the plain one (pominis/page/home/brand.json, pominis/page/mark.svg, pominis/app/mark/*.svg);
- for the app: POMINIS_ALSO=<folder with a headless browser> pominis/dev/sandbox.sh run node pominis/app/icons.mjs draws its icons from them;
- pominis/build.sh builds the page; README.md, SECURITY.md and CODE_OF_CONDUCT.md say our name and address, too, and are yours to write.`);
