/** Their page as they build it, with our rules (rules.mjs). `node_modules/.bin/vite build --config pominis/page/vite.config.ts`, from apps/desktop. */
import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import theirs from '../../apps/desktop/shell/vite.config.ts';
import { inCode, says } from '../app/names.mjs';
import { forPage, licences } from '../app/licences.mjs';
import { CODE, NAME, OURS, RULES, SITE, TEXTS, holds, named, placed, ruled, unsaid } from './rules.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const at = (id: string) =>
  relative(ROOT, id.replace(/[?#].*$/, ''))
    .split('\\')
    .join('/');
function ours(): Plugin {
  const used = new Set<number>();
  return {
    name: 'pominis',
    enforce: 'pre',
    load(id) {
      const file = OURS[at(id) as keyof typeof OURS];
      return file ? readFileSync(resolve(ROOT, 'pominis/page', file), 'utf8') : null;
    },
    transform(code, id) {
      const file = at(id);
      let text = code;
      RULES.forEach((rule, n) => {
        if (rule.file !== file) return;
        if (!holds(text, rule))
          this.error(
            `pominis/page/rules.mjs: not found in ${file} any more (node pominis/dev/update.mjs says where it may be now): ${rule.from.slice(
              0,
              80,
            )}`,
          );
        text = ruled(text, rule);
        used.add(n);
      });
      if (TEXTS.test(file)) text = named(text, file);
      else if (CODE.test(file) || (says(file) && /\.m?js$/.test(file))) text = inCode(text, file);
      if (SITE.test(file)) text = placed(text);
      return text === code ? null : { code: text, map: null };
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html
          .replace(/<title>[^<]*<\/title>/, `<title>${NAME}</title>`)
          .replace(
            /<link rel="icon"[^>]*>/,
            `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(
              readFileSync(resolve(ROOT, 'pominis/page/mark.svg'), 'utf8'),
            )}">`,
          ),
    },
    /* whose software the page is built of, beside what the app brings (About.tsx) */
    generateBundle() {
      const bundled = new Set(
        [...this.getModuleIds()].flatMap((id) => /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/@.][^/]*)\//.exec(id)?.[1] ?? []),
      );
      this.emitFile({ type: 'asset', fileName: 'assets/licences.json', source: JSON.stringify(forPage(licences(bundled))) });
    },
    buildEnd(error) {
      if (!error)
        RULES.forEach((rule, n) => {
          if (!used.has(n)) this.error(`pominis/page/rules.mjs: ${rule.file} is not in the page any more`);
        });
      if (!error && unsaid.size) this.error(`pominis/page/rules.mjs: no such word of theirs any more: ${[...unsaid].join(', ')}`);
    },
  };
}
/** `pominis/build.sh light`, for trying things on a small computer: without the libraries for diagrams, coloured code and Word files, and not made small. */
const LIGHT = process.env.POMINIS_LIGHT === '1';
const light = (): Plugin => ({
  name: 'pominis-light',
  enforce: 'pre',
  resolveId: (id) => (/^(mermaid|shiki|mammoth)(\/|$)/.test(id) ? '\0pominis-none' : null),
  load: (id) => (id === '\0pominis-none' ? { code: 'export default {};', syntheticNamedExports: true } : null),
});
export default {
  ...theirs,
  /* their list of notices is checked against all that is in the page: the light one has not all of it */
  plugins: [
    ...(LIGHT ? [light()] : []),
    ours(),
    ...(theirs.plugins ?? []).filter((one) => !LIGHT || (one as Plugin | null)?.name !== 'openfilm-third-party-notices'),
  ],
  logLevel: 'warn',
  ...(LIGHT ? { build: { ...theirs.build, minify: false, reportCompressedSize: false } } : {}),
};
