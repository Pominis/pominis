/**
 * Every spoken line is listened to once it is there, when OpenFilm's listener is on this computer (Settings → Services → Local services: Whisper, free
 * and without the internet; no other service is ever asked for this): a voice that says other words, or breaks off, is marked at its line, as one that is
 * too short is. One after the other, beside everything else.
 */
import local from '../../packages/openfilm/studio/server/providers/local.mjs';
import { oneScript } from '../../packages/openfilm/src/local-asr.mjs';
import { note, noted } from './level.mjs';

const LEAST = 4;
const SAME = 0.55; // shorter ones are guessed by a listener as often as heard; and it writes names and words that sound alike in its own way
const SIMPLE = '们这来说'.repeat(100); // the listener writes Chinese in either script: both are compared in the simplified one
const signs = (text) => [
  ...oneScript(SIMPLE + text)(text)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, ''),
];
/** How much of the words is what was heard, in their order: 1 all of it and nothing else. */
export function alike(words, heard) {
  const [a, b] = [signs(words), signs(heard)];
  if (!a.length || !b.length) return 0;
  let row = new Array(b.length + 1).fill(0);
  for (const one of a) {
    const next = [0];
    for (let n = 1; n <= b.length; n += 1) next[n] = one === b[n - 1] ? row[n - 1] + 1 : Math.max(row[n], next[n - 1]);
    row = next;
  }
  return (2 * row[b.length]) / (a.length + b.length);
}
export const misread = (words, heard) => signs(words).length >= LEAST && alike(words, heard) < SAME;

const hear = async (root, file) => {
  await local.refresh?.();
  return local.models.asr?.length
    ? (await local.run('asr', { src: file }, { root, signal: AbortSignal.timeout(180_000), say: () => {}, model: undefined })).receipt.text
    : null;
};
let last = Promise.resolve();
const open = new Map();
/** Whether something of a project is still to be listened to; `until`: when that is done. */
export const listening = (project) => (open.get(project) ?? 0) > 0;
export const until = () => last;
/** Listens to a line that has come in. `changed()`: it says other words. Never stops anything: where nothing can listen, nothing is said. */
export function listen({ project, root, file, words, changed }, by = hear) {
  open.set(project, (open.get(project) ?? 0) + 1);
  last = last
    .then(async () => {
      const heard = await by(root, file);
      const facts = noted(root)[file];
      if (heard === null || !facts || facts.odd) return;
      const other = misread(words, heard);
      await note(root, file, { ...facts, listened: true, ...(other ? { odd: 'other', heard: heard.slice(0, 200) } : {}) });
      if (other) changed();
    })
    .catch((error) => console.error(`listening: ${error.message}`))
    .finally(() => {
      open.set(project, open.get(project) - 1);
    });
  return last;
}
