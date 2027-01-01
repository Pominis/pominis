/** Where the kit's build and its tests find what is not in this folder: the sources it shares with the Studio, and the packages. */
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** The rules, the player and the packer: the Studio's own files. */
export const story = join(root, 'plugins/story');
/** Where core.mjs goes besides: the example of a plugin has a copy beside it, as a stranger's has. */
export const also = ['pominis/examples/story-numbers/core.mjs'];
/** The player has been built already: `pominis/build.sh story`. */
export const player = null;

const store = join(root, 'node_modules/.pnpm');
export const installed = existsSync(store);
/** A package, by its name: esbuild, typescript, ajv/dist/2020, playwright-core. pnpm keeps them all in one folder; esbuild is the one the Studio is built with. */
export const take = (name) => {
  const [pack, ...inside] = name.split('/');
  if (pack === 'esbuild') return createRequire(createRequire(join(root, 'packages/openfilm/package.json')).resolve('vite'))(name);
  const folder = readdirSync(store).find((one) => one.startsWith(`${pack}@${pack === 'ajv' ? '8' : ''}`));
  return createRequire(import.meta.url)(join(store, folder, 'node_modules', pack, ...inside));
};
