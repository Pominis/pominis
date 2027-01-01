/**
 * A story from its first sentence, in words alone and without the Studio. What lies in its folder says how far it is, and `check` says the next step:
 *
 *   outline.json              whom one plays, what is behind it, scenes, choices, endings (plugins/story/outline.mjs judges it)
 *   scenes.md                 what is read, "## s1 The hall" and its lines under it
 *   story.json                made of both, once, and from then on the only one that counts; the two lie in draft/ then
 */
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { forFile, openStory, unquoted, withNames } from '../../plugins/story/core.mjs';
import { forgotten, meetings } from '../../plugins/story/meeting.mjs';
import { amount, findings, lengthOf, listed, nameOf, peopleOf, readJson, say, sizeOf, storyOf } from '../../plugins/story/outline.mjs';
import { command, page, playerWords, typed } from './next.mjs';
import { KitError } from './read.mjs';

const OUTLINE = 'outline.json';
const SCENES = 'scenes.md';
const STORY = 'story.json';
const DRAFT = 'draft';
const there = (path) =>
  stat(path).then(
    (one) => one.isFile(),
    () => false,
  );
const read = async (path) => ((await there(path)) ? (await readFile(path, 'utf8')).replace(/^\ufeff/, '') : null);
const outlineIn = async (path) => {
  try {
    return readJson(await read(path));
  } catch (error) {
    throw new KitError(`${typed(path)} cannot be read: ${error.message}. Repair it, then check again.`);
  }
};

/** What stands in scenes.md: { texts: { id: [line] }, titles: { id: words }, strange: headings that name nothing of this story }. */
export function scenesOf(text, nodes) {
  const texts = {};
  const titles = {};
  const strange = [];
  let at = null;
  for (const line of text.split(/\r?\n/)) {
    const [, heading] = /^#{1,6}\s*(.*?)\s*#*$/.exec(line) ?? [];
    if (heading === undefined) {
      if (at && line.trim()) texts[at].push(line.trim());
      continue;
    }
    const [, id = '', title = ''] = /^([a-z][a-z0-9_]*)(?:\s*[:：.–—-])?\s*(.*)$/u.exec(heading) ?? [];
    at = ['scene', 'ending'].includes(nodes[id]?.kind) ? id : null;
    if (at) {
      texts[at] ??= [];
      if (title) titles[at] = title;
    } else if (Object.keys(texts).length || !/^# /.test(line)) strange.push(line.trim()); // a title above all of it is none
  }
  return { texts, titles, strange };
}

/** The story as it stands in its file: `texts` and `titles` out of scenes.md, and in `notes` what only somebody who writes on is told (section 9 of the format). */
export function told(outline, { texts, titles }) {
  const { x: _studio, nodes, format, formatVersion, episode, languages, people = [], ...rest } = forFile(storyOf(outline));
  const names = new Set(peopleOf(outline));
  for (const [id, lines] of Object.entries(texts)) {
    if (!lines.length) continue;
    if (nodes[id].kind === 'scene') nodes[id].text = lines.map((line) => unquoted(line, names)).join('\n');
    else nodes[id].summary = lines.join(' ');
  }
  for (const [id, title] of Object.entries(titles)) nodes[id].title = title;
  const cast = (outline.people ?? []).map(({ name, you, about }) => ({
    name: String(name).trim(),
    ...(you === true ? { you } : {}),
    ...(typeof about === 'string' && about.trim() ? { about } : {}),
  }));
  const notes = { ...(typeof outline.truth === 'string' ? { truth: outline.truth } : {}), cast };
  return {
    format,
    formatVersion,
    episode,
    languages,
    credits: { ai: 'generated' },
    people: withNames(people, peopleOf(outline)),
    notes,
    ...rest,
    nodes,
  };
}

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** One line for each choice of which nothing is left once its paths have met. */
const faded = (story) =>
  forgotten(story).map(({ node, at, same }) =>
    same
      ? `- ${node} "${nameOf(
          story,
          node,
        )}": whatever is picked there, the same comes, and nothing asks for it later. Let the answer come back, "Where paths meet again" has three ways, or take the choice out.`
      : `- ${node} "${nameOf(story, node)}": once its paths have met${
          at ? ` at ${at} "${nameOf(story, at)}"` : ''
        } nothing asks any more what was picked there. "Where paths meet again" has three ways to let it count; if the moment itself is enough, leave it.`,
  );

/**
 * The folder of a story that is being written: null when nobody has begun one there, or it is a story already. Else { lines, wrong } while something of it is
 * missing, or { made } once story.json has come of the two.
 */
export async function writing(path) {
  const folder = resolve(path);
  const [text, scenes, story] = await Promise.all([OUTLINE, SCENES, STORY].map((name) => read(join(folder, name))));
  if (text === null) return null;
  if (story !== null)
    throw new KitError(
      `${typed(
        folder,
      )} has a ${STORY} already, and ${OUTLINE} is not read any more: change ${STORY}, or write another story in a folder of its own.`,
    );
  const outline = await outlineIn(join(folder, OUTLINE));
  const again = `Then: ${command('check', path)}`;
  const draft = storyOf(outline);
  const length = lengthOf(outline);
  const found = findings(draft, { outline, length, read: true });
  if (found.some((one) => one.level === 'error'))
    return { wrong: true, lines: [`Repair ${typed(join(folder, OUTLINE))}:`, ...listed(found), again] };
  const { story: whole } = openStory(draft);
  const size = sizeOf(whole, length, true);
  const todo = Object.keys(whole.nodes).filter((id) => whole.nodes[id].kind === 'scene'); // as they were thought of, which is as they are easiest to write
  if (scenes === null) {
    const how = page('scenes');
    const thoughts = faded(whole);
    return {
      wrong: false,
      lines: [
        `The outline holds: ${count(size.full, 'scene')}${size.echoes.length ? ` and ${count(size.echoes.length, 'short one')}` : ''}, ${
          size.onOneWay
        } on the longest path, ${count(size.choices, 'choice')}, ${count(size.endings, 'ending')}, ${count(size.routes, 'path')}.`,
        ...(found.length ? ['Better changed, where you agree:', ...listed(found)] : []),
        ...(thoughts.length ? ['Worth a thought, no order:', ...thoughts] : []),
        `NOW ${how ? `read ${how} and ` : ''}write ${typed(join(folder, SCENES))} in one go: every scene in this order, about ${amount(
          size.each,
          whole.languages.default,
          true,
        )} each, under its heading. What stands below only says what happens in it:`,
        ...todo.flatMap((id) => [
          `## ${id} ${nameOf(whole, id)}`,
          `   ${size.echoes.includes(id) ? '(one to three lines, seen only by those who come this way) ' : ''}${say(
            outline.nodes[id].what,
            whole.languages.default,
          ).replace(/\s+/g, ' ')}`,
        ]),
        again,
      ],
    };
  }
  const written = scenesOf(scenes, draft.nodes);
  const open = todo.filter((id) => !written.texts[id]?.length);
  if (open.length || written.strange.length)
    return {
      wrong: true,
      lines: [
        ...(open.length ? [`${typed(join(folder, SCENES))} lacks ${open.map((id) => `## ${id} ${nameOf(whole, id)}`).join(', ')}.`] : []),
        ...written.strange.map(
          (one) => `"${one}" is no scene or ending of the outline: a heading is ## and its id, such as ## ${todo[0]}.`,
        ),
        again,
      ],
    };
  await mkdir(join(folder, DRAFT), { recursive: true });
  await writeFile(join(folder, STORY), `${JSON.stringify(told(outline, written), null, 1)}\n`, { flag: 'wx' });
  for (const name of [OUTLINE, SCENES]) await rename(join(folder, name), join(folder, DRAFT, name));
  return {
    made: `${typed(
      join(folder, STORY),
    )} is made of both, and the only one that counts now: what you change, you change there. The two lie in ${DRAFT}/.`,
  };
}

/** The outline a story was made of here; null for any other story. */
export const begunHere = async ({ file, folder }) =>
  file && (await there(join(folder, DRAFT, OUTLINE))) ? outlineIn(join(folder, DRAFT, OUTLINE)) : null;
/** What is to be said of such a story, beside what every one is checked for, and what comes next. */
export function judged(path, { story }, outline) {
  const better = findings(story, { length: lengthOf(outline), people: peopleOf(outline), read: true }).filter((one) =>
    one.code.startsWith('craft_'),
  );
  const places = meetings(story).length;
  const buttons = playerWords(story.languages.default);
  return [
    ...(better.length ? ['Better changed, where you agree:', ...listed(better)] : []),
    ...(places
      ? [
          `NEXT, once the words stand: ${count(
            places,
            'place',
          )} in it can be reached on more than one path, and there somebody easily knows or holds what one of the paths never gave them. Have that read once by somebody who has not written it. A helper (a subagent), if you can have one, gets this sentence and nothing of the story: "In ${process
            .cwd()
            .split('\\')
            .join('/')} run \`${command('meet', path)}\` and answer as it says." If not, run it yourself and read as a stranger.`,
        ]
      : []),
    ...(buttons.there
      ? []
      : [
          `The player's own buttons are still in English in this language: translate ${buttons.from} into ${buttons.to}, once for all stories.`,
        ]),
    `${places ? 'THEN' : 'NEXT'} play it, in the background, because it keeps running: ${command('play', path)}`,
  ];
}
