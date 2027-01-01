/** The pictures, voices and music of a story in the canvas's history of what was made: they have no card there, and OpenFilm's own record of the project knows them. */
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readMade } from '../../packages/openfilm/studio/server/media-made.mjs';

const WORDS = 400;
/** What a voice was told besides its line stands before it in brackets (openrouter-sound.mjs). */
const said = ({ prompt, text } = {}) =>
  typeof (prompt ?? text) === 'string'
    ? String(prompt ?? text)
        .replace(/^\[[^\]]*\]\s*/, '')
        .trim()
        .slice(0, WORDS)
    : '';
/** A voice came as .wav or .mp3 and lies as .m4a once it is as loud as the others (level.mjs). */
async function lies(root, path) {
  for (const one of new Set([path, path.replace(/\.(wav|mp3)$/, '.m4a')])) {
    const found = await stat(join(root, one)).catch(() => null);
    if (found?.isFile()) return one;
  }
  return null;
}
/** `[{ path, make, at, via?, model?, prompt? }]`, as the canvas notes them (../../plugins/canvas/made.mjs). */
export async function ofTheStory(root) {
  const all = await Promise.all(
    Object.values(readMade(root)).map(async ({ path, verb, at, via, model, args }) => {
      const file = typeof path === 'string' && !path.startsWith('..') ? await lies(root, path) : null;
      const prompt = said(args);
      return file && { path: file, make: verb, at, ...(via ? { via } : {}), ...(model ? { model } : {}), ...(prompt ? { prompt } : {}) };
    }),
  );
  return all.filter(Boolean);
}
