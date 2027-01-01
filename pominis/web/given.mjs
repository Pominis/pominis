/**
 * OpenFilm's own assistant gets the pictures a command lays out together with the answer: a hook among its own (apps/desktop pi-agent.mjs, put there by ../app/names.mjs),
 * as Studio's notes come to it. No other assistant takes a picture from a command. What counts as seen: ../../plugins/story/seen.mjs.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GIVEN, LOST, givenIn } from '../../plugins/story/seen.mjs';

process.env[GIVEN] = '1'; // for the commands it runs

export const withPictures = (root) => async (event) => {
  if (!['bash', 'powershell'].includes(event.toolName) || !Array.isArray(event.content)) return undefined;
  const files = givenIn(event.content.map((one) => one.text ?? '').join('\n'));
  const pictures = await Promise.all(files.map((one) => readFile(join(root, one)).catch(() => null)));
  if (!files.length) return undefined;
  return {
    content: [
      ...event.content,
      ...pictures.map((bytes, n) =>
        bytes ? { type: 'image', data: bytes.toString('base64'), mimeType: 'image/jpeg' } : { type: 'text', text: `${files[n]}${LOST}` },
      ),
    ],
  };
};
