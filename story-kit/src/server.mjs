/**
 * What a server needs that takes in stories by people it does not know: open a ZIP and believe nothing in it, check the story and its files, and
 * say in English or Chinese what is wrong. `openPackage` tells what a story lists before a single file of it is written, and says by a code why
 * it refuses one. For Node and Bun, beside core.mjs; nothing else is needed.
 */
export { OpenError, openPackage } from '../../plugins/story/pack/open.mjs';
export { check } from './check.mjs';
export { sentence } from './say.mjs';
