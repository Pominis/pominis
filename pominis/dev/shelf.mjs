/**
 * What the makers of OpenFilm's community have given that is ours to pass on, as it lies in ../shelf and stands in ../plugins.json: made here from the files
 * as they were shared, so that what we have changed in somebody's work is said line by line and nowhere else.
 *
 *   node pominis/dev/shelf.mjs <folder>    <folder>/<maker>/<name>: the files of each, as OpenFilm's list names them (with their checksums compared before)
 *
 * What may stand here: a licence that lets us (whoever shares a skill there gives it under the licence its files say, and MIT when they say none), code we
 * have read, nobody's film, face or brand in it who has not given it. What is not here, and why, is in ../shelf/README.md.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostedCommit } from '../../packages/openfilm/studio/server/skill-catalog.mjs';

const from = process.argv[2];
const ours = fileURLToPath(new URL('../shelf', import.meta.url));
const root = fileURLToPath(new URL('../..', import.meta.url));

/** A skill for a terminal calls OpenFilm's program from the net; here it is there already. */
const COMMAND = [/npx (?:-y )?openfilm(?:@latest)?(?= |`)/g, 'openfilm'];
/**
 * `kind`: a workbench stands among the plugins. `who`: the line of copyright. `out`: what of it stays behind; `edits`: [file, from, to]. `desktop`: it needs
 * a program of one's own computer. `cover`: false, the one it came with is not theirs to give.
 */
const SHELF = [
  {
    maker: 'jasperliu',
    name: 'motion-kit',
    who: 'jasperliu',
    out: [/^MAINTAINING\.md$/, /^demo\//, /^presets\/(music|sfx)\.json$/, /^scripts\/(music-index|sync-demo)\.mjs$/], // a film with music of no known origin; lists of files on its maker's own computer
    edits: [
      ['SKILL.md', /^ {4}(presets\/(music|sfx)\.json|scripts\/(music-index|sync-demo)\.mjs|demo\/film\/).*\n/gm, ''],
      ['SKILL.md', /^曲库（15 首实测.*\n/m, ''],
      ['README.md', /^.*(music-index\.mjs|sync-demo\.mjs|demo\/film\/).*\n/gm, ''],
    ],
  },
  {
    maker: 'openfilm',
    name: 'video-remake',
    who: 'OpenFilm contributors',
    out: [/^media\/(cover|preview)/], // half of both is another maker's advertisement
    cover: false,
    edits: [
      [
        'SKILL.md',
        "Outside OpenFilm's own app, where there\nis no `openfilm` command, run `npx -y openfilm@latest` first and follow what it prints: how to work with the person,\nhow its commands run there, and OpenFilm's skills, so nothing else has to be installed with this one.\n",
        '\n',
      ],
      ['README.md', /^The video above: .*\n/m, ''],
      ['README.zh-CN.md', /^上方的视频：.*\n/m, ''],
      [
        'openfilm.json',
        /"(en|zh-CN|ja|ko|es)": "(?:The video at the top|顶部的视频|上の動画|위 영상|El vídeo de arriba)[^\\]*\\n/g,
        '"$1": "',
      ],
      ['openfilm.json', /^ {2}"(cover|preview)": .*\n/gm, ''],
    ],
  },
  { maker: 'webgrs', name: 'beat-cut', who: 'webgrs' },
  { maker: 'joshua_kens', name: 'multicam-edit', who: 'joshua_kens' },
  { maker: 'ganda', name: 'abstract-script-film', who: 'ganda' },
  {
    maker: 'user_0ba0bmqz',
    name: 'cartoon-3d-short',
    who: 'user_0ba0bmqz',
    desktop: true, // Python with numpy and scipy, a graphics card, a pack of models one fetches
    cover: false,
    out: [/^reference\/reports\/CONTEXT\.md$/],
    edits: [['openfilm.json', /,\n {2}"cover": [^\n]*/, '']],
  },
  {
    maker: 'user_2d83781f',
    name: 'code-to-video',
    kind: 'workbench',
    who: 'user_2d83781f',
    desktop: true, // it starts a Chrome of its own and encodes films
    out: [/^tests\//, /^shared\/upstream\/README/], // the read-mes of what it is built on: their links lead to files that are not here
    edits: [
      ['README.md', '18 种风格和 38 份参考', '18 种风格和 36 份参考'],
      ['README.md', '列出 38 份文档，含 `shared/upstream/` 下的 4 份原件', '列出 36 份文档，含 `shared/upstream/` 下的 2 份原件'],
      ['shared/render-pipeline.md', '；上游 README 原件在 `shared/upstream/README.zh-CN.md`。', '。'],
      [
        'skills/code-to-video/scripts/README.md',
        '`template.md`、`rubric.md`、`README.md`、`README.zh-CN.md` 原件',
        '`template.md`、`rubric.md` 原件',
      ],
    ],
  },
];

const filesOf = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true }).flatMap((one) =>
    one.isFile() ? [relative(dir, join(one.parentPath, one.name)).split('\\').join('/')] : [],
  );
const TEXT = /\.(md|json|mjs|js|txt|yaml|tsx?|css|html|py|glsl)$/;
const mit = (who) => readFileSync(join(root, 'LICENSES/MIT.txt'), 'utf8').replace(/^Copyright .*$/m, `Copyright (c) 2026 ${who}`);

const listed = [];
for (const { maker, name, kind = 'skill', who, out = [], edits = [], cover, desktop } of SHELF) {
  const source = join(from, maker, name);
  const to = join(ours, maker, name);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const file of filesOf(source)) {
    if (out.some((one) => one.test(file)) || (cover === false && /^openfilm-cover-/.test(file)) || file === '.source.json') continue;
    mkdirSync(join(to, file, '..'), { recursive: true });
    if (/^openfilm-cover-.*\.png$/.test(file)) {
      execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-Z', '1200', join(source, file), '--out', join(to, 'cover.jpg')], {
        stdio: 'ignore',
      }); // a megabyte and more, for a card
      continue;
    }
    if (!TEXT.test(file)) {
      cpSync(join(source, file), join(to, file));
      continue;
    }
    let text = readFileSync(join(source, file), 'utf8');
    for (const [which, was, now] of edits) {
      if (which !== file) continue;
      const next = text.replace(was, now);
      if (next === text) throw new Error(`${maker}/${name}/${file}: not found any more: ${was}`);
      text = next;
    }
    writeFileSync(join(to, file), text.replace(...COMMAND).replace(/openfilm-cover-[\w-]+\.png/g, 'cover.jpg'));
  }
  if (!existsSync(join(to, 'LICENSE'))) writeFileSync(join(to, 'LICENSE'), mit(who));
  const files = filesOf(to)
    .sort()
    .map((path) => {
      const bytes = readFileSync(join(to, path));
      return { path, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    });
  const manifest = JSON.parse(readFileSync(join(to, existsSync(join(to, 'plugin.json')) ? 'plugin.json' : 'openfilm.json'), 'utf8'));
  const { version } = manifest;
  const commit = hostedCommit(files);
  writeFileSync(join(to, '.source.json'), `${JSON.stringify({ via: 'openfilm', owner: maker, commit, version }, null, 2)}\n`);
  listed.push({ name, kind, owner: maker, via: 'openfilm', version, license: 'MIT', ...(desktop ? { desktop: true } : {}), files });
  console.log(`${maker}/${name} ${version}: ${files.length} files, ${Math.round(files.reduce((sum, one) => sum + one.size, 0) / 1024)} KB`);
}
/* who may run code of their own from the start: the list as OpenFilm has signed it (../../packages/openfilm/src/trust.mjs), word for word */
const { trustedSigned } = JSON.parse(readFileSync(join(from, '..', 'index.json'), 'utf8'));
const list = fileURLToPath(new URL('../plugins.json', import.meta.url));
const before = JSON.parse(readFileSync(list, 'utf8'));
writeFileSync(list, `${JSON.stringify({ ...before, version: 1, skills: listed, trustedSigned }, null, 1)}\n`);
