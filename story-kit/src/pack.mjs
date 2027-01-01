/**
 * `pack`: a story with its files and the player, as one ZIP or one folder that opens by double click and works the same on any web space. A story in words
 * alone can be one page (.html): nothing to unpack.
 */
import { mkdir, readFile, writeFile, copyFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { checkShape, openStory, pickText, voicesIn } from '../../plugins/story/core.mjs';
import { offline, together, writeZip } from '../../plugins/story/pack/offline.mjs';
import { hashOf, lengthOf, listed, pack, withLength } from '../../plugins/story/pack/pack.mjs';
import { maker, newId } from '../../plugins/story/leave.mjs';
import { completed, inPage, leaving, usedFiles } from './complete.mjs';
import { KitError } from './read.mjs';

/** A story that leaves for the first time gets its `storyId`, written into its file, where it stays: the next version is the same story then. */
async function withId({ story, text, file, path }) {
  if (story.storyId) return story;
  const storyId = newId();
  const refuse = (why) => new KitError(`${path} ${why}: put "storyId": "${storyId}" into it, beside "formatVersion".`);
  const next = text.replace(/"formatVersion"\s*:\s*1(?=\s*[,}])/, (found) => `${found}, "storyId": "${storyId}"`);
  if (JSON.parse(next).storyId !== storyId) throw refuse('is written in an unusual way');
  await writeFile(file, next).catch((error) => {
    throw refuse(`cannot be written (${error.code})`);
  });
  return { ...story, storyId };
}
/** What `offline` takes, from a story whose files are ready. */
async function ready({ story: given, folder }) {
  const story = leaving(given);
  const files = await Promise.all(
    usedFiles(story)
      .sort()
      .map(async (name) => withLength({ name, file: join(folder, name), ...(await hashOf(join(folder, name))) })),
  );
  const { seconds: _before, ...plain } = { ...completed(story), files: files.map(listed) };
  const manifest = { ...plain, ...lengthOf(plain, plain.clips, voicesIn(plain)) };
  return { manifest, text: `${JSON.stringify(manifest, null, 1)}\n`, files };
}

/** The same from a project of the Studio: its pictures, voices and videos are made ready first, which needs ffmpeg. */
async function fromProject(root) {
  const opened = openStory(JSON.parse(await readFile(join(root, 'story/story.json'), 'utf8')));
  if (!opened.ok) throw new KitError(`story/story.json: ${opened.findings[0].code}`);
  return pack({
    root,
    story: opened.story,
    me: await maker(),
    keep: join(root, '.openfilm/cache/pominis-share'),
  });
}

/** The page of the packed folder with all it needs inside. */
async function onePage(entries) {
  const read = async (name) => {
    const { data, file } = entries.find((one) => (typeof name === 'string' ? one.name === name : name.test(one.name)));
    return (data ?? (await readFile(file))).toString('utf8');
  };
  const [page, story, player, licences] = await Promise.all(
    ['index.html', 'player/episode.js', /^player\/assets\/.*\.js$/, 'player/LICENSES.txt'].map(read),
  );
  const bare = page.replace(/ *<script defer src="[^"]*"><\/script>\n/g, '');
  const parts = [story, player].map((code) => `<script>${inPage(code)}</script>\n`).join('');
  const all = bare.replace('</body>', () => `${parts}<script type="text/plain">\n${inPage(licences)}</script>\n</body>`);
  if (bare.includes('<script') || !all.includes('window.pominisEpisode=')) throw new KitError("The player's page has changed.");
  return all;
}

/** The files of the player below `folder`; its page is in what `offline` gives. */
const playerIn = async (folder, player) => [
  ...(await readdir(join(player, 'assets'))).map((name) => ({
    name: `${folder}player/assets/${name}`,
    file: join(player, 'assets', name),
  })),
  { name: `${folder}player/LICENSES.txt`, file: join(player, 'LICENSES.txt') },
];
/** All of it as a ZIP, or as a folder. */
async function lay(out, whole, entries) {
  if (/\.zip$/i.test(out)) return writeZip(out, { ...whole, entries });
  for (const { name, data, file } of entries) {
    const to = join(out, name);
    await mkdir(dirname(to), { recursive: true });
    await (data ? writeFile(to, data) : copyFile(file, to));
  }
}

/**
 * The episodes of a series as one folder or ZIP, in their order: each is whole, and an ending that goes on leads to the next one. Says in `notes` what a
 * viewer would stumble over: an episode nobody gets on from, one that does not say which comes after it (then it is said in the package), a value that does not arrive.
 */
export async function packSeries(sources, given, player) {
  const made = [];
  for (const source of sources) {
    const one = source.project ? await fromProject(source.project) : await ready({ ...source, story: await withId(source) });
    made.push({ ...one, credits: source.credits });
  }
  const name = ({ manifest }) => `“${pickText(manifest.episode.title, manifest.languages.default)}”`;
  const [first] = made;
  const id = first.manifest.series?.id;
  for (const one of made)
    if (!id || one.manifest.series?.id !== id)
      throw new KitError(
        `${name(one)} has ${one.manifest.series ? 'another `series`' : 'no `series`'}. Episodes have the same one: "series": { "id": "${
          id ?? newId()
        }", "title": "…" }`,
      );
  const numbers = made.map(({ manifest }, n) => manifest.episode.number ?? n + 1);
  if (new Set(numbers).size < made.length)
    throw new KitError(`Two of these episodes have the same number (${numbers.join(', ')}): \`episode.number\`.`);
  const notes = [];
  for (const [n, one] of made.slice(0, -1).entries()) {
    const { manifest } = one;
    const after = made[n + 1].manifest;
    const goOn = Object.values(manifest.nodes).filter((node) => node.kind === 'ending' && node.continues);
    if (!goOn.length) notes.push(`Nobody gets on from ${name(one)}: no ending of it has "continues": true.`);
    if (!manifest.episode.next && !goOn.some((node) => node.next)) {
      manifest.episode = { ...manifest.episode, next: after.storyId };
      one.text = `${JSON.stringify(manifest, null, 1)}\n`;
      notes.push(
        `${name(one)} does not say which episode comes after it. Here it leads to ${name(made[n + 1])}; put "next": "${
          after.storyId
        }" into its \`episode\`.`,
      );
    }
    for (const [key, { type, carry, values }] of Object.entries(after.variables ?? {})) {
      const before = manifest.variables?.[key];
      const says = (one_, ...ways) => ways.includes(one_);
      if (!says(carry, 'in', 'both')) continue;
      if (!before || !says(before.carry, 'out', 'both'))
        notes.push(`${name(made[n + 1])} takes \`${key}\` from the episode before, and ${name(one)} does not hand it on ("carry": "out").`);
      else if (before.type !== type || (type === 'enum' && before.values.some((value) => !values.includes(value))))
        notes.push(
          `\`${key}\` is not the same in ${name(one)} and ${name(
            made[n + 1],
          )}: where it does not fit, the later one begins with \`initial\`.`,
        );
    }
  }
  for (const one of made) {
    const [bad] = checkShape(one.manifest, { published: true }).filter((found) => found.level === 'error');
    if (bad) throw new KitError(`${name(one)}: ${bad.code} ${bad.place}`);
  }
  const whole = await together(made, join(player, 'offline'), join(player, 'words'));
  const entries = [...whole.entries, ...(await Promise.all(whole.folders.map((folder) => playerIn(folder, player)))).flat()];
  const out = given ?? `${whole.folder}.zip`;
  if (/\.html?$/i.test(out)) throw new KitError('Several episodes are a folder or a .zip, no single page.');
  await mkdir(dirname(out), { recursive: true });
  await lay(out, whole, entries);
  return { out, files: entries.length, episodes: made.map(({ manifest }) => manifest.storyId), notes };
}

/**
 * `player`: the kit's folder of that name. Writes `given` and says what is in it: { out, manifest, files, left }. Without `given` a file named after the story, here:
 * a page where words are all it has, else a ZIP, and a ZIP, too, for what goes home to somebody else's story.
 */
export async function packStory(source, given, player) {
  const made = source.project ? await fromProject(source.project) : await ready({ ...source, story: await withId(source) });
  const whole = await offline({ ...made, credits: source.credits }, join(player, 'offline'), join(player, 'words')); // the page a packed story begins with
  const entries = [...whole.entries, ...(await playerIn('', player))];
  const alone = !made.manifest.files.length;
  const out = given ?? `${whole.folder}.${alone && !made.manifest.parents?.length ? 'html' : 'zip'}`;
  await mkdir(dirname(out), { recursive: true });
  if (/\.html?$/i.test(out)) {
    if (!alone) throw new KitError('Only a story in words alone is one page. This one has files: pack it as a .zip or into a folder.');
    await writeFile(out, await onePage(entries));
  } else await lay(out, whole, entries);
  return { out, manifest: made.manifest, files: entries.length, left: made.left ?? [] };
}
