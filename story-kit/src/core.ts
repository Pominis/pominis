/** The checker and the engine as the Studio has them, and what a player needs besides: going back, and going on another day. No DOM, no Node. */
export * from '../../plugins/story/src/core.ts';
export { lastChoice, leadsTo, placeOf } from '../../plugins/story/studio/features/story/core/playback.ts';
export { nearest, toldIn } from '../../plugins/story/studio/features/story/player/languages.ts';
/** What a check found in a sentence, in English or Chinese; and the lines of a file. */
export { sentence } from './say.mjs';
export { readPlaces } from './lines.mjs';
