/**
 * One key for everything: a key of OpenRouter writes (OpenFilm's own assistant with a model there, its "own key"), draws, speaks and makes music
 * (OpenFilm's service for it, and openrouter-sound.mjs). This is which model writes when somebody brings only that key, and what a story costs to
 * write with it: said before the key is taken, and to be changed in Settings, Agents, like any own model.
 */
import { serviceUrl } from '../../packages/openfilm/studio/server/providers/service.mjs';

/** A strong one, because everything hangs on the outline and the lines. Dollars for a million tokens as OpenRouter's list had them on 2026-12-23; its long context is what a story with all its pictures looked through needs. */
export const WRITER = {
  id: 'anthropic/claude-opus-5.6',
  name: 'Claude Opus 5.6',
  context: 400_000,
  price: { input: 4, cached: 0.2, kept: 5, output: 20 },
};
/**
 * What a story takes, in tokens: counted with the stand-in, which runs the real commands and is given their real answers, from the sentence to the
 * finished story step by step, and handed over with every scene looked at. How long a real model thinks is a guess, and none has been measured.
 */
const TAKES = [
  { read: 1_450_000, fresh: 65_000, written: 30_000 },
  { read: 4_000_000, fresh: 80_000, written: 70_000 },
];
/** About so many dollars, from and to, in whole ones. */
export const aStory = (price = WRITER.price) =>
  TAKES.map((one) => Math.max(1, Math.round((one.read * price.cached + one.fresh * price.kept + one.written * price.output) / 1e6)));

/** Where the key belongs, for the page: the address a model is asked at, where one gets a key, who writes and what that costs. */
export const oneKey = () => ({
  address: `${serviceUrl('OPENROUTER', 'https://openrouter.ai')}/api/v1`,
  keys: 'https://openrouter.ai/settings/keys',
  model: WRITER.id,
  name: WRITER.name,
  context: WRITER.context,
  story: aStory(),
});
