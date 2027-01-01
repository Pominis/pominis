/**
 * A story as it leaves the Studio: whose it is, whether others may write an ending of their own to it, where it can be played, what it was made
 * from, and that an AI had a part in it. All of it stands in fields of the format (`credits`, `url`, `parents`), and every packer comes through here
 * (pack/pack.mjs), so no way out forgets it: the Share window, the command, the kit.
 *
 * The window asks for it once; what somebody has said there is there for their next story: `<home>/pominis/maker.json`, { name, remix }.
 *
 * `x.came` in a story is the file it was brought back from: { storyId, title, author?, url?, remix?, mark }. As long as nobody has changed it (`mark`)
 * it leaves as it came, under the name of whoever made it. Changed by somebody else, it is a story of its own, made from that one, for ever.
 *
 * `storyId` in a story says which one it is (section 2 of the format): made once, by chance, when its file is written the first time, and it stays in
 * every copy and version. Only a story made from somebody else's gets one of its own (`numbered`).
 */
import { createHash, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { clipSound, clipsIn, forFile, isFilm, pickText, reachable } from './core.mjs';

const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const words = (value, most = 80) => (typeof value === 'string' ? value.trim().slice(0, most) : '');
const without = (thing, ...names) => Object.fromEntries(Object.entries(thing).filter(([name]) => !names.includes(name)));
const filled = (thing) => Object.fromEntries(Object.entries(thing).filter(([, value]) => value !== undefined && value !== ''));
/** Whole or not at all; without OpenFilm, because the kit packs a project, too. */
async function put(file, value) {
  await mkdir(dirname(file), { recursive: true });
  const part = `${file}.${process.pid}`;
  await writeFile(part, `${JSON.stringify(value, null, 1)}\n`);
  await rename(part, file);
}
const MOST = 100; // stories in a line (section 2 of the format); of a longer one the first stays, and the last

// ---------------------------------------------------------------- who I am

/** Said in a quiet line at the end of a story made here (`credits.tool` of the format), unless whoever made it has switched that off in Share; never in a picture. */
export const TOOL = { name: 'Pominis Studio', url: 'https://pominis.com' };

const FILE = () => join(process.env.OPENFILM_HOME || join(homedir(), '.pominis-studio'), 'pominis', 'maker.json');
/** { name, remix, tool } as somebody has said it last, for a story that does not say it itself; `tool`: whether the end may say what it was made with. */
export async function maker() {
  try {
    const { name, remix, tool } = JSON.parse(await readFile(FILE(), 'utf8'));
    return { name: words(name), remix: remix !== false, tool: tool !== false };
  } catch {
    return { name: '', remix: true, tool: true };
  }
}
export async function keepMaker(change) {
  const now = {
    ...(await maker()),
    ...(typeof change.name === 'string' ? { name: words(change.name) } : {}),
    ...(typeof change.remix === 'boolean' ? { remix: change.remix } : {}),
    ...(typeof change.tool === 'boolean' ? { tool: change.tool } : {}),
  };
  await put(FILE(), now);
  return now;
}

// ---------------------------------------------------------------- which one it is

const LETTERS = 'abcdefghijklmnopqrstuvwxyz234567';
/** 32 to the power of 10 of them: nobody meets another story with the same. */
export const newId = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const NOTE = '.openfilm/share.json';
/** What the Studio keeps of a story that left: { storyId, file, of }, and which episode of a series it is: { episode }. A story from before 23 December 2026 has its `storyId` only here. */
export const noteOf = async (root) => {
  try {
    return JSON.parse(await readFile(join(root, NOTE), 'utf8'));
  } catch {
    return {};
  }
};
export async function keepNote(root, change) {
  await put(join(root, NOTE), { ...(await noteOf(root)), ...change });
}
/** Which episode of what it is, as a project knows it that was made to go on from another one (episode.mjs). What that one leaves behind lies ready for somebody who begins by hand. */
const placed = (story, { series, number, next, begins }) => {
  const { episode, variables, language } = (Object.keys(story.nodes ?? {}).length < 2 && begins) || {};
  const own = language ?? story.languages.default;
  const { title } = series; // told in languages this one may not have
  return {
    ...story,
    ...(language ? { languages: { default: language } } : {}),
    series: { ...story.series, ...series, title: typeof title === 'string' || Object.hasOwn(title, own) ? title : pickText(title, own) },
    episode: { ...story.episode, ...episode, number, ...(next ? { next } : {}) },
    ...(variables ? { variables: { ...variables, ...story.variables } } : {}),
  };
};
/** The story with its `storyId`: its own, else the one kept of it, else a new one. Never that of a story it was made from. */
export async function numbered(root, story) {
  const others = (story.parents ?? []).map((one) => one.storyId);
  const free = (id) => id && !others.includes(id);
  if (free(story.storyId)) return story;
  const { storyId: kept, episode } = await noteOf(root);
  const storyId = [kept, story.x?.came?.storyId].find(free) ?? newId();
  if (kept !== storyId) await keepNote(root, { storyId });
  const { format, formatVersion, storyId: _parent, ...rest } = story;
  return { format, formatVersion, storyId, ...(episode ? placed(rest, episode) : rest) };
}
/** A story as it stands in its file. */
export const textOf = async (root, story) => `${JSON.stringify(forFile(await numbered(root, story)), null, 1)}\n`;

// ---------------------------------------------------------------- whose it is

/** What somebody can change in a story, in few letters: its words, its ways, its pictures and sounds. Not who has signed it. */
export function markOf(story) {
  const clips = Object.entries(story.studio?.clips ?? {}).map(([id, clip]) => [
    id,
    clip.source?.item,
    (clip.pictures ?? []).map(({ item, video }) => [item, video]),
    (clip.sounds ?? []).map((one) => one.item),
    clip.voices,
    ...(clip.source?.said ? [clip.source.said] : []),
    ...(clip.source?.more?.length ? [clip.source.more] : []),
  ]);
  return createHash('sha256')
    .update(JSON.stringify([story.episode.title, story.start, story.nodes, clips]))
    .digest('hex')
    .slice(0, 16);
}
/** What is kept of the file a story came in. */
export function cameFrom(manifest, story) {
  const own = manifest.languages.default;
  const author = manifest.credits?.author;
  return filled({
    storyId: story.storyId,
    title: manifest.episode.title,
    author: author === undefined ? '' : words(pickText(author, own)),
    url: manifest.url,
    remix: manifest.credits?.remix,
    mark: markOf(story),
  });
}
const own = (story, text) => words(text === undefined ? '' : pickText(text, story.languages.default));
const cameOf = (story) => (plain(story.x?.came) ? { ...story.x.came, author: story.x.came.author ?? story.x.came.by ?? '' } : null);
const ended = (story, came) => Boolean(story.parents?.length) && story.parents.at(-1).storyId === came.storyId;
/** What one comes to by this option (`c6.d`) and by no other way: what somebody has written there. */
export function behind(story, option) {
  const [choice, id] = String(option ?? '').split('.');
  const node = story.nodes[choice];
  if (!node?.options?.some((one) => one.id === id)) return [];
  const others = reachable({
    ...story,
    nodes: { ...story.nodes, [choice]: { ...node, options: node.options.filter((one) => one.id !== id) } },
  });
  return [...reachable(story)].filter((one) => !others.has(one));
}
/**
 * The story somebody has made from the one that came: that one in its line of parents, and no name, address or `storyId` of its any more. `option`: where
 * it leaves it, one more for each part that is written. An ending which that maker had added to somebody else's story keeps their name: they are no longer the one who signs.
 */
export function childOf(given, option = undefined) {
  const came = cameOf(given);
  if (!came) return given;
  if (ended(given, came)) {
    const last = given.parents.at(-1);
    return option && !last.options?.includes(option)
      ? { ...given, parents: [...given.parents.slice(0, -1), { ...last, options: [...(last.options ?? []), option] }] }
      : given;
  }
  const mine = own(given, given.credits?.author) !== came.author;
  let story = given;
  if (came.author)
    for (const id of (given.parents?.at(-1)?.options ?? []).flatMap((one) => behind(given, one)))
      if (story.nodes[id].kind === 'ending' && !story.nodes[id].author)
        story = { ...story, nodes: { ...story.nodes, [id]: { ...story.nodes[id], author: came.author } } };
  const line = [
    ...(story.parents ?? []),
    filled({ storyId: came.storyId, title: came.title, author: came.author, url: came.url, options: option && [option] }),
  ];
  return {
    ...without(story, 'storyId', ...(story.url === came.url ? ['url'] : [])),
    credits: without(story.credits ?? {}, 'url', ...(mine ? [] : ['author'])),
    parents: line.length > MOST ? [line[0], ...line.slice(1 - MOST)] : line,
  };
}
/** Whom to ask before this story is changed: the name of a maker who does not want it, and is not `me`; null: nobody. */
export const asksFirst = (story, me = null) => {
  const came = cameOf(story);
  return came?.remix === false && came.author && came.author !== me?.name ? came.author : null;
};
/**
 * How a story stands: { story, author, own, closed }. `own`: false for a story of somebody else that nobody has changed; `closed`: its maker, by name,
 * when they do not want it changed, and it was. `me`: who sits here (`maker`), or null where nobody knows.
 */
export function signed(story, me = null) {
  const came = cameOf(story);
  const theirs = came?.author; // '': its file named nobody. Then whoever has a name and has changed it is somebody else
  let out = story;
  if (came?.mark && !ended(story, came)) {
    const said = own(story, story.credits?.author);
    const who = said && said !== theirs ? said : me?.name || theirs;
    const changed = came.mark !== markOf(story);
    if (theirs && who !== theirs && !changed)
      return { story: { ...story, credits: { ...story.credits, author: theirs } }, author: theirs, own: false, closed: null };
    if (who !== theirs && changed) out = childOf(story);
  }
  if (theirs && me?.name && ended(out, came)) {
    if (me.name === theirs) {
      const { parents, ...rest } = out;
      out = {
        ...rest,
        storyId: came.storyId,
        ...(parents.length > 1 ? { parents: parents.slice(0, -1) } : {}),
        ...(rest.url || !came.url ? {} : { url: came.url }),
      };
    } // their own story, gone on with on another day
    else if (own(out, out.credits?.author) === theirs) out = { ...out, credits: without(out.credits, 'author') }; // a story of before kept that name when somebody else had written on
  }
  const author = own(out, out.credits?.author) || me?.name || '';
  /** It leaves under the name of its maker, who has not said whether others may change it: nobody else says yes for them (section 2 of the format). */
  const unsaid = Boolean(theirs) && came.remix === undefined && author === theirs && me?.name !== theirs;
  const remix = out.credits?.remix ?? (unsaid ? undefined : me?.remix ?? true);
  return {
    story: {
      ...out,
      credits: {
        ...(me ? without(out.credits ?? {}, 'tool') : out.credits),
        ...(author ? { author: out.credits?.author || author } : {}),
        ...(remix === undefined ? {} : { remix }),
        ...(me?.tool ? { tool: TOOL } : {}),
      },
    },
    author,
    own: true,
    closed: came && ended(out, came) ? asksFirst(story, { name: author }) : null,
  };
}

// ---------------------------------------------------------------- as it leaves

/** What stands in a scene nobody has written yet: 〔s3〕. The page shows the outline's words for it instead. */
export const open = (id) => `〔${id}〕`;
const OPEN = /^\s*〔[a-z][a-z0-9_]*〕\s*$/;
export const isOpen = (story, id) => {
  const node = story.nodes[id];
  const text =
    typeof node?.text === 'string' ? node.text : node?.text?.[story.languages.default] ?? Object.values(node?.text ?? {})[0] ?? '';
  return node?.kind === 'scene' && (OPEN.test(text) || !text.trim());
};
/** Files a person has brought themselves lie in assets/ itself or in assets/images, videos, audios; what is made has the folders of its kind (assets/image, assets/video, …). */
const OWN = /^assets\/(?:(?:images|videos|audios)\/)?[^/]+$/;
/** Clips somebody has finished: brought as they are, made playable here (clips.mjs), or out of a folder with a table (scenes.mjs). */
const isBrought = (item) => isFilm(item) && (OWN.test(item) || /^assets\/(?:story\/|video\/.+-plain\.mp4$)/.test(item));
/** What is known here of AI in a story: 'generated', an assistant has written it; 'assisted', something in it was made here; null: nothing. Of clips somebody has finished nothing is asked and nothing is said. */
export function aiIn(root, story) {
  const items = Object.values(story.studio.clips).flatMap((clip) =>
    [
      ...clipsIn(clip.source),
      ...(clip.pictures ?? []).flatMap(({ item, video }) => [item, video]),
      ...Object.values(clip.voices ?? {}).flatMap((lines) => Object.values(lines)),
    ].filter(Boolean),
  );
  const brought = items.filter(isBrought);
  const theirs = new Set([...brought, ...brought.flatMap((item) => Object.values(clipSound(item)))]); // with its sound and its first picture
  const made = items.some((item) => !OWN.test(item) && !theirs.has(item));
  return existsSync(join(root, 'story/outline.json')) ? 'generated' : made ? 'assisted' : null;
}
/** Signed; a scene nobody has written yet says nothing instead of its reminder; and that AI had a part in it is said (section 2 of the format). */
export async function leaving(root, given, me = null) {
  const { story } = signed(given, me);
  let out = story;
  const still = Object.keys(story.nodes).filter((id) => isOpen(story, id) && own(story, story.nodes[id].text));
  if (still.length)
    out = { ...out, nodes: { ...out.nodes, ...Object.fromEntries(still.map((id) => [id, without(out.nodes[id], 'text')])) } };
  // a video that was laid aside is nobody else's business
  const kept = Object.entries(story.studio.clips);
  if (kept.some(([, clip]) => clip.aside))
    out = { ...out, studio: { ...out.studio, clips: Object.fromEntries(kept.map(([id, clip]) => [id, without(clip, 'aside')])) } };
  const ai = aiIn(root, story);
  if (ai && [undefined, 'none'].includes(out.credits.ai)) out = { ...out, credits: { ...out.credits, ai } };
  return out;
}
