/**
 * bench.mjs with what it needs as one file for the maker's tab: node pominis/web/draw/build.mjs
 * OpenFilm's own files are used as they are. Where one of them also works with the disk or with programs (host.mjs, media-tools.mjs), what it takes from there
 * is nothing here, and only what is called in the page counts; ../test/draw.test.mjs holds that to what is used.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const need = createRequire(join(here, '../../../packages/openfilm/package.json'));
const esbuild = createRequire(need.resolve('vite'))('esbuild');
/** From a file of theirs that knows the disk: everything it imports is a thing that can be called, read and asked for anything, and does nothing. */
const ANY =
  'const any = new Proxy(function () {}, { get: (_at, name) => (name === Symbol.toPrimitive ? () => "" : name === Symbol.iterator ? undefined : any), apply: () => any, construct: () => any });';
const nothing = {
  name: 'nothing',
  setup(build) {
    build.onResolve({ filter: /.*/ }, (one) => {
      if (one.kind !== 'import-statement' || !/\/(?:host|media-tools)\.mjs$/.test(one.importer)) return null;
      if (/^\.\/(?:rate|film-doc|sound-engine)\.mjs$/.test(one.path) || one.path === 'openfilm/kernel/sound-engine') return null;
      const names = [...readFileSync(one.importer, 'utf8').matchAll(/(?:import|export)\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)]
        .filter((found) => found[2] === one.path)
        .flatMap((found) => found[1].split(','))
        .map((name) => name.trim().split(/\s+as\s+/)[0])
        .filter(Boolean);
      return { path: `${one.path}?${[...new Set(names)].join(',')}`, namespace: 'nothing' };
    });
    build.onLoad({ filter: /.*/, namespace: 'nothing' }, ({ path }) => ({
      contents: `${ANY}\n${path
        .split('?')[1]
        .split(',')
        .filter(Boolean)
        .map((name) => `export const ${name} = any;`)
        .join('\n')}\nexport default any;`,
      loader: 'js',
    }));
  },
};
await esbuild.build({
  entryPoints: [join(here, 'bench.mjs')],
  outfile: join(here, 'made.js'),
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  define: { 'process.platform': '"linux"', 'process.arch': '"x64"', 'import.meta.resolve': 'nowhere' },
  plugins: [nothing],
  inject: [join(here, 'nothing.mjs')],
  legalComments: 'inline',
  logLevel: 'warning',
});
