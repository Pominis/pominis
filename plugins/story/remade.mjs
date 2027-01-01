/** A story that came says how its pictures were made (made.mjs). Kept as OpenFilm keeps it, its own window for a file shows the words and the model, and makes it again. */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fingerprint } from '../../packages/openfilm/src/media-fingerprint.mjs';
import { noteMade, readMade } from '../../packages/openfilm/studio/server/media-made.mjs';
import { RECORDS, recordOf } from './made.mjs';

const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const MOST = 5000;
/** `base`: where the files of the package lie in the project. Nothing that is there is written over. */
export async function remade(root, manifest, base) {
  const told = manifest.notes?.x?.made;
  if (!plain(told)) return;
  const there = new Set((manifest.files ?? []).map(({ path }) => path));
  const made = {};
  const now = Date.now();
  for (const [file, one] of Object.entries(told).slice(0, MOST)) {
    const record = there.has(file) ? recordOf(one, (name) => (there.has(name) ? name : null)) : null;
    if (!record) continue;
    const print = await fingerprint(join(root, base, file)).catch(() => null);
    if (!print) continue;
    const { kind, prompt, model, via = 'openfilm', settings = {}, from = [] } = record;
    made[print] = {
      path: base + file,
      verb: kind,
      at: now,
      via,
      by: '',
      ...(model ? { model } : {}),
      args: { prompt, ...settings },
      refs: from.map((name) => ({ as: 'ref', path: base + name })),
      ask: createHash('sha1')
        .update(JSON.stringify([kind, model, prompt, from]))
        .digest('hex')
        .slice(0, 16),
    };
  }
  if (!Object.keys(made).length) return;
  await mkdir(dirname(join(root, RECORDS)), { recursive: true });
  await writeFile(join(root, RECORDS), `${JSON.stringify({ version: 1, made }, null, 1)}\n`, { flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
}

/** A picture kept in another form than it came in (WebP made into PNG) is another file to OpenFilm, which would know nothing of it: what it was made with is noted for that one, too. */
export async function stillKnown(root, was, now) {
  const one = Object.values(readMade(root))
    .filter(({ path }) => path === was)
    .toSorted((a, b) => a.at - b.at)
    .at(-1);
  if (!one) return;
  const { verb, args, refs, via, by, model, at } = one;
  const names = [...new Set(refs.map((ref) => ref.as))];
  const given = Object.fromEntries(names.map((name) => [name, refs.filter((ref) => ref.as === name).map((ref) => ref.path)]));
  await noteMade(root, { verb, args: { ...args, ...given }, paths: names, via, by, model, files: [now], now: at });
}
