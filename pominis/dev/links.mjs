/**
 * node pominis/dev/links.mjs [repository]   every link in our papers that leads to a file or a heading of this repository leads somewhere.
 * Addresses in the net are not asked.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
/** In our own tree the front page in other languages is OpenFilm's; ours lie in public/instead and are looked at in the copy they are made for. */
const workshop = existsSync(join(root, 'pominis/dev/public'));
const files = execFileSync('git', ['-C', root, 'ls-files', '-z', '*.md'], { encoding: 'utf8' })
  .split('\0')
  .filter(
    // (story-kit/skill/SKILL.md is read where it is built: skills/pominis-story)
    (file) =>
      file &&
      !/^(?:packages|apps|e2e|docs|\.changeset)\/|^plugins\/(?!story|play)|^pominis\/shelf\/.+\/|^pominis\/dev\/public\/instead\/|^story-kit\/skill\/SKILL\.md$/.test(
        file,
      ) &&
      !(workshop && /^README\.(?!zh-CN\.)[\w-]+\.md$/.test(file)),
  );
/** A heading as GitHub makes an anchor of it. */
const anchors = (text) =>
  new Set(
    [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^#{1,6} +(.+)$/gm)]
      .map(([, words]) => words.replace(/<!--.*?-->|<[^>]+>|[*`]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))
      .map((words) =>
        words
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s_-]/gu, '')
          .replace(/\s/g, '-'),
      )
      .concat([...text.matchAll(/<a (?:id|name)="([^"]+)"/g)].map((hit) => hit[1])),
  );
const found = [];
let links = 0;
for (const file of files) {
  const text = readFileSync(join(root, file), 'utf8')
    .replace(/^```[\s\S]*?^```/gm, '')
    .replace(/`[^`\n]*`/g, '');
  for (const [, inText, inTag] of text.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)|(?:href|src)="([^"]+)"/g)) {
    const to = inText ?? inTag;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(to) || to.includes('Pominis/pominis')) continue;
    links += 1;
    const [path, anchor] = to.split('#');
    const at = path ? normalize(join(dirname(file), decodeURIComponent(path))) : file;
    if (!existsSync(join(root, at))) found.push(`${file}: ${to}`);
    else if (anchor) {
      const page = statSync(join(root, at)).isDirectory() ? join(at, 'README.md') : at;
      if (/\.md$/.test(page) && !anchors(readFileSync(join(root, page), 'utf8')).has(decodeURIComponent(anchor)))
        found.push(`${file}: ${to}: no such heading`);
    }
  }
}
for (const one of found) console.log(`  ${one}`);
console.log(`links: ${links} in ${files.length} papers: ${found.length ? `${found.length} lead nowhere` : 'every one leads somewhere'}`);
process.exit(found.length ? 1 : 0);
