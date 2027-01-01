/**
 * The next episode: a project beside the one that is told, with the same people, faces, places, voices, look and pieces of music, and what the first one
 * leaves behind. All of that lies in fields of the format: `series`, `episode.number`, `episode.next`, an ending that `continues`, and variables with a
 * `carry`; the player hands them over by itself. New is one variable for each episode, how it ended (`ended1`), because two viewers come from two endings.
 *
 * The project is made as OpenFilm makes one (`createProject`), and gets the files that say who is who with the pictures and recordings they name, no more:
 * a copy of the whole project (their Duplicate) would bring the old scenes, board, time lines and versions, and all of it would have to be taken out again.
 * Which episode a project is, it knows before it has a story (`.openfilm/share.json`, leave.mjs `numbered`): it is written into the story with its first writing.
 */
import { constants, existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createProject, listProjects } from 'openfilm/kernel/server/projects';
import { forgetProject } from 'openfilm/plugin-server';
import { enumerateRoutes, fromFile, openStory, pickText, routeSteps } from './core.mjs';
import { keepNote, newId, noteOf } from './leave.mjs';
import { written } from './meeting.mjs';
import { fileName } from './pack/offline.mjs';
import { lengthOf } from './outline.mjs';
import { by } from './speak.mjs';

const STORY = 'story/story.json';
const read = async (root, file) => {
  try {
    return JSON.parse(await readFile(join(root, file), 'utf8'));
  } catch {
    return null;
  }
};
const endings = (story) => Object.entries(story.nodes).filter(([, node]) => node.kind === 'ending' && !node.setback);
const say = (story, text) => pickText(text ?? '', story.languages.default).trim();
export const numberOf = (story) => story.episode.number ?? 1;
const seriesOf = (story) => story.series?.title ?? story.episode.title;
/** How the episode ended, as the next one knows it. */
const endedOf = (story) => `ended${numberOf(story)}`;

/** The project of a story by its `storyId`: { id, root, story }; null: it is not on this computer. */
async function projectOf(storyId) {
  if (!storyId) return null;
  for (const { id, path: root, missing } of await listProjects()) {
    if (missing) continue;
    const story = await read(root, STORY);
    if (story?.storyId === storyId || (!story && (await noteOf(root)).storyId === storyId))
      return { id, root, story: story && fromFile(story) };
  }
  return null;
}
/** The episodes after this one that are on this computer and have a story, one after the other: [{ root, story }]. */
export async function followers(story) {
  const all = [];
  const met = new Set([story.storyId]);
  for (let next = story.episode.next; next && !met.has(next); ) {
    met.add(next);
    const found = await projectOf(next);
    const opened = found?.story && openStory(found.story);
    if (!opened?.ok) break;
    all.push({ root: found.root, story: opened.story });
    next = opened.story.episode.next;
  }
  return all;
}
/** What the box on the first page has to know: { title, after, number, there }: the series, the episode before, and `there`: the project of the next episode, when there is one already. Null: nothing one could go on from. */
export async function ahead(story) {
  if (!endings(story).length) return null;
  const there = await projectOf(story.episode.next);
  return {
    title: say(story, seriesOf(story)),
    after: say(story, story.episode.title),
    number: numberOf(story) + 1,
    there: there && { id: there.id },
  };
}

/** What changes in the story that goes on: which episode it is, that each of its endings leads on and says which one it was, one that breaks off not, and that what it remembers is handed over. */
function goesOn(story, series, next) {
  const put = (field, value, at = {}) => ({ op: 'setField', ...at, field, value });
  const all = endings(story);
  const ops = [put('series', { ...story.series, ...series }), put('episode.number', numberOf(story)), put('episode.next', next)];
  for (const [node, { continues }] of all) if (!continues) ops.push(put('continues', true, { node }));
  for (const [id, one] of Object.entries(story.variables ?? {}))
    if (!['out', 'both'].includes(one.carry)) ops.push(put(`variables.${id}`, { ...one, carry: one.carry === 'in' ? 'both' : 'out' }));
  if (all.length > 31) return ops; // so many values a thing can have
  const name = endedOf(story);
  const said = (words) => by(story.languages.default, words);
  const title = say(story, story.episode.title);
  const values = Object.fromEntries(all.map(([id, node]) => [id, say(story, node.title)]));
  ops.push(
    put(`variables.${name}`, {
      ...{ type: 'enum', initial: 'none', values: ['none', ...Object.keys(values)], carry: 'out' },
      x: {
        name: said({
          zh: `《${title}》的结局`,
          en: `How “${title}” ended`,
          ja: `『${title}』のエンディング`,
          ko: `《${title}》이(가) 끝난 방식`,
          es: `Cómo acabó «${title}»`,
        }),
        values: { none: said({ zh: '未观看', en: 'not seen', ja: '見ていない', ko: '보지 않음', es: 'sin ver' }), ...values },
      },
    }),
  );
  for (const [node, one] of all)
    ops.push(put('do', [...(one.do ?? []).filter(({ set }) => set !== name), { set: name, to: node }], { node }));
  return ops;
}
/** Every file of the project that stands in there, wherever it stands. */
const filesIn = (value, found = new Set()) => {
  if (typeof value === 'string') value.startsWith('assets/') && !value.includes('..') && found.add(value);
  else if (value && typeof value === 'object') for (const one of Object.values(value)) filesIn(one, found);
  return found;
};
/** Who is who, with their files: faces, voices, the look, the pieces of music and sound. Not what belongs to scenes. */
async function sameOnes(from, to) {
  const [looks, cast, sound] = await Promise.all(
    ['story/looks.json', 'story/cast.json', 'story/sound.json'].map((file) => read(from, file)),
  );
  const { people, voices, library, heard } = cast ?? {};
  const kept = {
    'story/looks.json': looks && { ...looks, premise: undefined, truth: undefined }, // of that episode: it is told by `before`
    'story/cast.json': cast && { people, voices, ...(library ? { library } : {}), ...(heard?.own ? { heard: { own: heard.own } } : {}) },
    'story/sound.json': sound && { ...sound, scenes: {} },
  };
  await mkdir(join(to, 'story'), { recursive: true });
  for (const [file, value] of Object.entries(kept))
    if (value) await writeFile(join(to, file), `${JSON.stringify(value, null, 1)}\n`, { flag: 'wx' });
  for (const file of filesIn(Object.values(kept)))
    if (existsSync(join(from, file))) {
      await mkdir(dirname(join(to, file)), { recursive: true });
      await cp(join(from, file), join(to, file), { mode: constants.COPYFILE_FICLONE });
    }
}
/** The project of the next episode, made or found: { project: { id }, made, title, number, say }, `say`: the sentence that begins it, with what the person wishes. `put`: changes the story that goes on. */
export async function nextEpisode(root, story, wish, put) {
  const { title, number, there } = await ahead(story);
  if (there) return { project: there, made: false, title, number };
  const next = newId();
  const series = { id: story.series?.id ?? `s${newId()}`, title: seriesOf(story) };
  const project = await createProject(fileName(`${title} ${number}`));
  const { aspect, genre } = story.episode;
  const changes = goesOn(story, series, next);
  const own = Object.fromEntries(
    changes.flatMap(({ field, value, node }) => (!node && field.startsWith('variables.') ? [[field.slice(10), value]] : [])),
  );
  const variables = Object.fromEntries(Object.entries({ ...story.variables, ...own }).map(([id, one]) => [id, { ...one, carry: 'in' }]));
  try {
    await sameOnes(root, project.path);
    await keepNote(project.path, {
      storyId: next,
      episode: {
        series,
        number,
        after: story.storyId,
        begins: { episode: { aspect, ...(genre ? { genre } : {}) }, language: story.languages.default, variables },
      },
    });
    await put(changes);
    await keepNote(root, { episode: { series, number: number - 1, next } }); // so it stays when another outline takes the place of this story
  } catch (error) {
    await rm(project.path, { recursive: true, force: true });
    await forgetProject(project.id).catch(() => {});
    throw error;
  }
  const first = by(story.languages.default, {
    zh: `写《${title}》的第 ${number} 集。${wish}`,
    en: `Write episode ${number} of “${title}”. ${wish}`,
    ja: `『${title}』の第 ${number} 話を書いて。${wish}`,
    ko: `《${title}》 ${number}화를 써 줘. ${wish}`,
    es: `Escribe el episodio ${number} de «${title}». ${wish}`,
  });
  return { project: { id: project.id }, made: true, title, number, say: first.trim() };
}

// ---------------------------------------------------------------- what the assistant is told

/** The episode before this one, as it stands now: { story, root, begins, number, length }. Null: this is no next episode, or that one is gone. */
export async function before(root) {
  const { episode } = await noteOf(root);
  if (!episode?.after) return null;
  const found = await projectOf(episode.after);
  const opened = found?.story && openStory(found.story);
  if (!opened?.ok) return null;
  const { story } = opened;
  const outline = await read(found.root, 'story/outline.json');
  /* a visual novel goes on as one; what was filmed, or made by hand, goes on as every series */ const moves = Object.values(
    story.studio.clips,
  ).some(({ pictures = [] }) => pictures.some((one) => one.video));
  return {
    ...{ story, root: found.root, begins: episode.begins, number: episode.number },
    ...(outline && !moves ? { length: lengthOf(outline) } : {}),
  };
}
/** How one comes to each ending: { id: [["c1.b", "c3.a"], …] }. */
function waysTo(story) {
  const ways = {};
  for (const { key, endingId } of enumerateRoutes(story).routes)
    (ways[endingId] ??= []).push(
      (routeSteps(story, key) ?? []).flatMap(({ node, option, only }) =>
        option !== undefined && !only && story.nodes[node].kind === 'choice' ? [`${node}.${option}`] : [],
      ),
    );
  return ways;
}
const MOST = 6;
/** What an outline of the next episode has to know: what stands here already, how the one before ended and on which path, and what is known of it at the beginning. */
export function handedOn({ story, begins, number }) {
  const ways = waysTo(story);
  const name = endedOf(story);
  return [
    `This is episode ${number} of "${say(story, seriesOf(story))}", and "${say(
      story,
      story.episode.title,
    )}" came before it. Read that one whole first: \`pominis story before\`. Its people, places, voices, look and music are here already (story/looks.json, story/sound.json): the same names, described nowhere again; who is new is added there later.`,
    'How that one ended, and by which picks:',
    ...endings(story).map(([id, node]) => {
      const list = ways[id] ?? [];
      return `- ${id} "${say(story, node.title)}"${say(story, node.summary) ? `: ${say(story, node.summary)}` : ''} (${list
        .slice(0, MOST)
        .map((way) => way.join(' > ') || 'straight on')
        .join('; or ')}${list.length > MOST ? `; and ${list.length - MOST} more` : ''})${
        node.do?.some(({ set }) => set === name) ? '' : `. \`${name}\` does not know this one.`
      }`;
    }),
    `A viewer comes from one of these endings and remembers it. So this episode begins with what is true after every one of them, or a branch parts them at once and they meet again later: \`"start": "b1"\`, \`"b1": { "kind": "branch", "cases": [{ "if": { "var": "${name}", "is": "==", "value": "${
      endings(story)[0]?.[0]
    }" }, "to": "s1" }], "else": "s2" }\`. Who begins with this episode has seen none (\`none\`) and has to understand it, too. What they did there counts here at least once.`,
    `What is known at the beginning. Take into \`variables\` of the outline what you ask for, word for word as it stands here, and no more: ${JSON.stringify(
      begins.variables,
    )}`,
    `Keep \`"language": "${begins.language}"\`, \`"aspect": "${begins.episode.aspect}"\`${
      begins.episode.genre ? ` and \`"genre": ${JSON.stringify(say(story, begins.episode.genre))}\`` : ''
    }. \`title\` is this episode's own.`,
  ];
}
/** The episode before, each part once, as its viewers have it, and what is behind it. */
export async function whole({ story, root }) {
  const [looks, outline] = await Promise.all([read(root, 'story/looks.json'), read(root, 'story/outline.json')]);
  const [truth, premise] = ['truth', 'premise'].map((what) => outline?.[what] ?? looks?.[what]);
  const order = [...new Set([...enumerateRoutes(story).routes.flatMap((route) => route.nodes), ...Object.keys(story.nodes)])].filter((id) =>
    ['scene', 'choice', 'ending'].includes(story.nodes[id].kind),
  );
  const leads = (node) =>
    node.kind === 'choice'
      ? [...node.options.map((one) => `${one.id} to ${one.to}`), ...(node.timeout ? [`nobody picks: ${node.timeout.to}`] : [])]
      : node.next
      ? [`to ${node.next}`]
      : [];
  return [
    `"${say(story, story.episode.title)}", episode ${numberOf(story)}.${premise ? ` ${say(story, premise)}` : ''}${
      truth ? ` Behind it: ${say(story, truth)}` : ''
    }`,
    ...order.flatMap((id) => [...written(story, id), `  (${leads(story.nodes[id]).join(', ') || 'the end'})`]),
    ...Object.entries(story.nodes)
      .filter(([, node]) => node.kind === 'branch')
      .map(
        ([id, node]) =>
          `${id} branch: ${[...node.cases.map((one) => `${JSON.stringify(one.if)} to ${one.to}`), `else to ${node.else}`].join('; ')}`,
      ),
  ];
}
