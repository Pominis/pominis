/**
 * What a picture goes by is sent to our service once: the same faces go with every picture of a scene, five of which leave in one moment. Our server
 * keeps a file by what is in it (be: interface/studio/media.ts, `uploads`), says `there` when it has it, and gives no address then; here those that are on
 * their way are waited for instead of being sent again beside each other.
 */

const on = new Map(); // on its way, by what is in it: a promise of what our service calls it
/** What is in it, where that is known of the very bytes that are sent (a recording is sent as something else). */
const shaOf = ({ version }) => /^([0-9a-f]{64})(?::original)?$/.exec(version ?? '')?.[1];
/** One file, as our service is asked for its address; OpenFilm's own hears its name and size, as ever. */
export const told = (file) => ({
  path: file.path,
  bytes: file.size,
  ...(process.env.POMINIS_SERVICE && shaOf(file) ? { sha: shaOf(file) } : {}),
});
/** `send(files)`: sends them, and says of each { path, … } what it is called there. The answer is the same, in the order of all of them. */
export async function once(files, send) {
  const others = new Map(files.flatMap((file) => (on.has(shaOf(file)) ? [[file, on.get(shaOf(file))]] : [])));
  const mine = files.filter((file) => !others.has(file));
  const sending = mine.length ? send(mine) : Promise.resolve([]);
  const ofMine = async (file) => (await sending).find(({ path }) => path === file.path);
  for (const file of mine) {
    const sha = shaOf(file);
    if (!sha) continue;
    const one = ofMine(file);
    on.set(sha, one);
    one.catch(() => {}).finally(() => on.delete(sha));
  }
  return Promise.all(
    files.map(async (file) => {
      if (!others.has(file)) return ofMine(file);
      const said = await others.get(file).catch(() => null);
      /* whoever was sending it was stopped, or it lies there for that one alone and goes with it (an older service): then it is sent for this one */
      return said?.upload?.includes(shaOf(file)) ? { ...said, path: file.path } : (await send([file]))[0];
    }),
  );
}
