// Our page (studio/), its core and this folder's adapter (src/) -> ui.js and core.mjs beside the manifest, and the same for ../play.
// pominis/build.sh story
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OURS, inPlace } from './places.mjs';
import { light } from './light.mjs';
import { buildPlayer } from './player/build.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const out = here;
const play = join(here, '../play');
const root = join(here, '../..');
const need = createRequire(join(root, 'packages/openfilm/package.json'));
const vite = createRequire(need.resolve('vite'));
const esbuild = vite('esbuild');
const postcss = vite('postcss');
const WEB = join(here, 'studio');
const S = join(WEB, 'features/story');
const src = (f) => join(here, 'src', f);
const EXTERNAL = /^(react|react-dom|react-dom\/client|react\/jsx-runtime|openfilm\/.+)$/;
let css = '';
const adapter = {
  name: 'adapter',
  setup(b) {
    b.onResolve({ filter: /^ours:/ }, ({ path }) =>
      OURS[path.slice(5)] ? { path: OURS[path.slice(5)] } : { path: path.slice(5), namespace: 'made' },
    );
    b.onLoad({ filter: /.*/, namespace: 'made' }, ({ path }) =>
      path === 'empty' ? { contents: '', loader: 'css' } : path === 'css' ? { contents: 'export default "@@CSS@@";', loader: 'js' } : null,
    );
    b.onResolve({ filter: /\.ts$|^@xyflow\/react$/ }, ({ path, importer }) => {
      const place = inPlace(path, importer);
      return place ? { path: place } : null;
    });
    b.onResolve({ filter: /^\.\/core\.mjs$/ }, () => ({ path: src('core.ts') })); // what a file of the server's takes from the built core, from its source
    b.onResolve({ filter: /^@xyflow\/react\/dist\/style\.css$/ }, () => ({ path: 'empty', namespace: 'made' }));
    b.onResolve({ filter: EXTERNAL }, ({ path, kind }) =>
      kind === 'require-call' ? { path, namespace: 'cjs' } : { path, external: true },
    );
    b.onLoad({ filter: /.*/, namespace: 'cjs' }, ({ path }) => ({
      contents: `import * as m from ${JSON.stringify(path)}; module.exports = m;`,
      loader: 'js',
    }));
  },
};
const common = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
  logLevel: 'warning',
  metafile: true,
  nodePaths: [join(root, 'packages/openfilm/node_modules'), join(root, 'apps/desktop/node_modules')],
  loader: { '.gif': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' },
};
const page = await esbuild.build({
  ...common,
  entryPoints: [src('bench.tsx')],
  jsx: 'automatic',
  plugins: [adapter],
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' },
  write: false,
  outfile: join(out, 'ui.js'),
});
await esbuild.build({ ...common, entryPoints: [src('core.ts')], platform: 'node', outfile: join(out, 'core.mjs') });
await esbuild.build({ ...common, entryPoints: [src('theirs.ts')], platform: 'node', outfile: join(out, 'theirs.mjs') });
/* the kit's `import`, for a folder with a table that is let go on the Studio (scenes.mjs): what it takes from this folder it takes from here */
await esbuild.build({
  ...common,
  entryPoints: [join(root, 'story-kit/src/import.mjs')],
  platform: 'node',
  outfile: join(out, 'table.mjs'),
  plugins: [
    {
      name: 'here',
      setup(b) {
        b.onResolve({ filter: /plugins\/story\// }, ({ path }) => ({ path: `./${path.split('plugins/story/')[1]}`, external: true }));
        b.onResolve({ filter: /^openfilm\// }, ({ path }) => ({ path, external: true }));
      },
    },
  ],
});
await esbuild.build({
  ...common,
  entryPoints: [src('parts.ts')],
  jsx: 'automatic',
  plugins: [adapter],
  define: { 'import.meta.env.DEV': 'false' },
  outfile: join(here, 'test/parts.mjs'),
});
/* the canvas's own classes our page is built of, and its colours: for `.pominis` only, and weaker than any class */
const frame = [
  'styles/base.css',
  'features/canvas/themes.css',
  'features/canvas/control-theme.css',
  'features/canvas/nodes.css',
  'features/canvas/workspace.css',
]
  .map((f) => readFileSync(join(WEB, f), 'utf8'))
  .join('\n');
const scoped = (text) => {
  const root = postcss.parse(text);
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes/.test(rule.parent.name)) return;
    rule.selectors = rule.selectors
      .flatMap((s) =>
        /data-theme=.?light/.test(s)
          ? []
          : /^(:root|html|body)$/.test(s)
          ? ['.pominis']
          : /^\.(cw-workspace|ps-story)\s+(?!\.react-flow)/.test(s)
          ? [`.pominis ${s.replace(/^\S+\s+/, '')}`]
          : [`:where(.pominis) ${s.replace(/^:root(\[[^\]]*\])?\s+/, '')}`],
      )
      .concat([]);
    if (!rule.selectors[0]) rule.remove();
  });
  return root.toString();
};
const sheet = page.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
css = [
  scoped(frame),
  scoped(sheet),
  readFileSync(src('bench.css'), 'utf8'),
  readFileSync(src('board.css'), 'utf8'),
  readFileSync(src('making.css'), 'utf8'),
  readFileSync(src('share.css'), 'utf8'),
].join('\n');
css += `\n${light(postcss, css)}`;
writeFileSync(
  join(out, 'ui.js'),
  page.outputFiles.find((f) => f.path.endsWith('.js')).text.replace('"@@CSS@@"', () => JSON.stringify(css)),
);
{
  const built = await esbuild.build({
    ...common,
    entryPoints: [src('play.tsx')],
    jsx: 'automatic',
    plugins: [adapter],
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' },
    write: false,
    outfile: join(play, 'ui.js'),
  });
  const own = [
    scoped(frame),
    scoped(built.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? ''),
    readFileSync(src('bench.css'), 'utf8'),
  ].join('\n');
  writeFileSync(
    join(play, 'ui.js'),
    built.outputFiles.find((f) => f.path.endsWith('.js')).text.replace('"@@CSS@@"', () => JSON.stringify(own)),
  );
}
await buildPlayer({ esbuild, beside: join(root, 'apps/desktop/package.json') }); // what a story takes along when it leaves
console.log(
  `story: ui.js ${readFileSync(join(out, 'ui.js')).length >> 10} KB, play: ui.js ${readFileSync(join(play, 'ui.js')).length >> 10} KB`,
);
