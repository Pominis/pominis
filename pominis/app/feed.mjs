/**
 * What an app that is out there looks for: the folder that lies at `BRAND.app.updates` (brand.mjs), laid out as OpenFilm's updater reads it:
 * `<mac|win|linux>/<arm64|x64>/latest-mac.yml | latest.yml | latest-linux.yml` and beside it the files that one names. Nothing is sent anywhere: somebody
 * puts the folder there (UPDATES.md).
 */
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** What a feed's file names, in its order: the first is what an app takes. */
export const named = (yml) => [
  ...new Set([...yml.matchAll(/^\s*(?:- )?(?:url|path): ['"]?([^'"\r\n]+)['"]?\s*$/gm)].map(([, name]) => name)),
];
/** From what electron-builder has made in `made` to `<to>/<platform>/<arch>`; the feed's own file last, so that whoever copies in this order never names what is not there yet. */
export function layFeed(made, to, platform, arch) {
  const feeds = readdirSync(made).filter((one) => /^(?:latest|beta)(?:-mac|-linux(?:-arm64)?)?\.yml$/.test(one));
  if (!feeds.length) throw new Error(`${made}: no feed was written, though the app looks for updates`);
  const folder = join(to, platform, arch);
  mkdirSync(folder, { recursive: true });
  const files = [...new Set(feeds.flatMap((one) => named(readFileSync(join(made, one), 'utf8'))))];
  const lacks = files.filter((one) => !existsSync(join(made, one)));
  if (lacks.length) throw new Error(`the feed names what was not made: ${lacks.join(', ')}`);
  const all = [...files, ...files.map((one) => `${one}.blockmap`).filter((one) => existsSync(join(made, one))), ...feeds];
  for (const one of all) copyFileSync(join(made, one), join(folder, one), constants.COPYFILE_FICLONE); // a second name for the same bytes, no more of the disk
  return all.map((one) => join(folder, one));
}
