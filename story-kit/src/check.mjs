/** `check`: section 7 of the format, by the checker the Studio uses, and the files beside the story. */
import { existsSync } from 'node:fs';
import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isPackagePath } from '../../plugins/story/core.mjs';
import { boxes } from '../../plugins/story/pack/media.mjs';
import { hashOf } from '../../plugins/story/pack/pack.mjs';
import { usedFiles } from './complete.mjs';
import { judge } from './judge.mjs';

const MOVIE = (head) => head.toString('latin1', 4, 8) === 'ftyp';
const KINDS = {
  jpg: (head) => head.readUInt16BE(0) === 0xffd8,
  png: (head) => head.readUInt32BE(0) === 0x89504e47,
  webp: (head) => head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP',
  mp4: MOVIE,
  m4a: MOVIE,
  vtt: (head) => /^(\ufeff)?WEBVTT/.test(head.toString('utf8')),
};
/** What is wrong with a file, seen by its first bytes and not by its name, as `params` of a finding; null: it is what the name says. */
async function wrongKind(path, ending) {
  const file = await open(path, 'r');
  const head = Buffer.alloc(16);
  try {
    await file.read(head, 0, 16, 0);
  } finally {
    await file.close();
  }
  if (!KINDS[ending]?.(head)) return { wrong: 'kind', what: ending };
  if (ending !== 'mp4') return null;
  const names = (await boxes(path)).map(([name]) => name);
  return names.indexOf('moov') > names.indexOf('mdat') ? { wrong: 'late' } : null; // its index stands at the end
}

/** The files a story names: there, of the right kind, and in a package as large and with the hash that is written down. */
async function filesOf({ story, folder }) {
  const found = [];
  const listed = new Map((story.files ?? []).map((one) => [one.path, one]));
  const say = (level, path, params) => found.push({ code: 'file', level, place: '/files', params: { path, ...params } });
  for (const path of new Set([...usedFiles(story), ...listed.keys()])) {
    if (!isPackagePath(path)) continue; // said already
    const at = join(folder, path);
    const facts = await stat(at).catch(() => null);
    if (!facts?.isFile()) {
      say('error', path, { wrong: 'missing' });
      continue;
    }
    const wrong = await wrongKind(at, path.split('.').at(-1));
    if (wrong) say(wrong.wrong === 'late' ? 'warning' : 'error', path, wrong);
    const one = listed.get(path);
    if (one && (one.bytes !== facts.size || one.sha256 !== (await hashOf(at)).sha256)) say('error', path, { wrong: 'changed' });
  }
  return found;
}

/** What judge.mjs says of the story, and what is wrong with its files. `language`: of `text`, English or Chinese. */
export async function check(source, language = 'en') {
  const { story, text, draft, file, folder } = source;
  const found = await judge({ story, text, draft, lines: Boolean(file) && !/\.html?$/i.test(file) }, language, () => filesOf(source));
  if (file && existsSync(join(folder, 'draft/outline.json')) && story.credits?.remix === undefined)
    found.findings = found.findings.filter((one) => one.code !== 'notes_closed'); // written here (write.mjs), and nobody was asked yet: `pack` does
  return found;
}
