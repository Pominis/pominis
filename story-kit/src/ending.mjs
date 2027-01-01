/**
 * `ending`: somebody else's story is opened for an ending of one's own (section 9 of the format): its files, a draft that names the first one in `parents`, and all a
 * writer needs to know. Afterwards `check` holds it against the story as it came (draft/original.json): only what is new is new, and `parents` says where it begins.
 */
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isSeen, linesOf, pickText } from '../../plugins/story/core.mjs';
import { usedFiles } from './complete.mjs';
import { command, typed } from './next.mjs';
import { KitError } from './read.mjs';

const ORIGINAL = 'draft/original.json';
const without = (thing, ...names) => Object.fromEntries(Object.entries(thing).filter(([name]) => !names.includes(name)));
const text = (story) => `${JSON.stringify(story, null, 1)}\n`;

/** One's own story, made from that one, before a word of it is written. */
export function childOf(story) {
  const { storyId, url, credits } = story;
  const { author } = credits;
  const parent = { ...(storyId && { storyId }), title: story.episode.title, ...(author && { author }), ...(url && { url }) };
  return {
    ...without(story, 'storyId', 'files', 'seconds', 'url'),
    credits: { ...without(credits, 'author', 'url'), ...(credits.ai === 'none' ? { ai: 'assisted' } : {}) },
    parents: [...(story.parents ?? []), parent],
  };
}

function told(story) {
  const own = story.languages.default;
  const say = (value) => (value === undefined ? '' : pickText(value, own));
  const to = (id) => (story.nodes[id] ? `${id} "${say(story.nodes[id].title) || say(story.nodes[id].prompt)}"` : 'nothing');
  return Object.entries(story.nodes).flatMap(([id, node]) =>
    node.kind === 'scene'
      ? [`${id} "${say(node.title)}"`, ...linesOf(say(node.text)).map((line) => `  ${line.whole}`), `  → ${to(node.next)}`]
      : node.kind === 'choice'
      ? [
          `${id} asks: ${say(node.prompt)}`,
          ...node.options.map((one) => `  ${id}.${one.id} ${say(one.label)} → ${to(one.to)}`),
          ...(node.timeout ? [`  nobody picks → ${to(node.timeout.to)}`] : []),
        ]
      : node.kind === 'branch'
      ? [`${id} decides by itself: ${[...node.cases.map((one) => one.to), node.else].map(to).join(' or ')}`]
      : node.kind === 'ending'
      ? [`${id} ending "${say(node.title)}": ${say(node.summary)}`]
      : [],
  );
}

/** The story is there, in `folder`; and what is to be done with it, line by line. */
export async function ending(source, path) {
  const { story, folder: from } = source;
  const own = story.languages.default;
  const say = (value) => (value === undefined ? '' : pickText(value, own));
  const title = `"${say(story.episode.title)}"${story.credits?.author ? ` by ${say(story.credits.author)}` : ''}`;
  if (story.credits?.remix !== true)
    throw new KitError(`${title}: its author has not said that others may write on in it (\`remix\`). Ask them first.`);
  const folder = resolve(path);
  if ((await readdir(folder).catch(() => [])).length) throw new KitError(`${typed(folder)} is not empty: name a new folder.`);
  await mkdir(join(folder, dirname(ORIGINAL)), { recursive: true });
  for (const name of usedFiles(story)) {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    await copyFile(join(from, name), join(folder, name));
  }
  const mine = childOf(story);
  await writeFile(join(folder, ORIGINAL), text(story));
  await writeFile(join(folder, 'story.json'), text(mine));
  const cast = story.notes?.cast ?? [];
  const languages = [...new Set([own, ...(story.languages.text ?? [])])];
  const pictures = Object.entries(story.pictures ?? {}).flatMap(([id, list]) => list.map((one) => [id, one]));
  const seen = new Map(pictures.map(([id, one]) => [say(one.file), `${say(one.file)} (${id})${one.alt ? `: ${say(one.alt)}` : ''}`]));
  const brackets = Object.values(story.nodes).some(
    (node) => node.kind === 'scene' && linesOf(say(node.text)).some((one) => isSeen(one.whole)),
  );
  return [
    `${title} lies open in ${typed(folder)}. It is another story now, made from that one, and says so.`,
    '',
    ...(story.notes?.truth
      ? [`THE TRUTH BEHIND IT, which no viewer is told: use it, and do not give it away for nothing. ${say(story.notes.truth)}`]
      : []),
    ...(cast.length
      ? [
          'WHO',
          ...cast.map(
            (one) =>
              `- ${typeof one.name === 'string' ? one.name : Object.values(one.name).join(' / ')}${
                one.you ? ', whom the viewer plays' : ''
              }: ${[one.about, one.look].filter(Boolean).map(say).join(' ')}${one.picture ? ` (${one.picture})` : ''}`,
          ),
        ]
      : []),
    '',
    'THE STORY, each part once',
    ...told(story),
    '',
    `WRITE, by small edits in ${typed(join(folder, 'story.json'))}. What stands there stays, word for word.`,
    '1. What the person wants to happen begins at one of the choices: the one they name, else the one their sentence is about. Put one more option at its end, short as the others: { "id": "d", "label": "…", "to": "n1" }. At most six.',
    '2. Behind it, among the nodes, one to three scenes and an ending: "n1": { "kind": "scene", "title": "…", "text": "…\\n…", "next": "n2" }, "n2": { "kind": "ending", "title": "…", "summary": "…" }. It really happens, at once, and it has its price: these people still want what they want. It leads where none of the paths here leads. Nobody in it knows or holds what one of the paths to that choice never gave them, and they talk as they do above.',
    `3. A line of a text is \`NAME: words\`, by somebody who is named above${
      brackets ? '; `(what one sees)`, in brackets, which stands over a picture without words' : ''
    }; or what is told, short.`,
    ...(languages.length > 1
      ? [
          `4. Every text in each of its languages, line by line the same, with names and places as they are called there: { ${languages
            .map((one) => `"${one}": "…"`)
            .join(', ')} }.`,
        ]
      : []),
    ...(seen.size
      ? [
          `${
            languages.length > 1 ? 5 : 4
          }. It is told in pictures, so your scenes show some, too: "n1": [ { "file": "…" }, { "file": "…", "from": 3 } ] in \`pictures\`, \`from\` the third line on. There are:`,
          ...[...seen.values()].map((one) => `   ${one}`),
        ]
      : []),
    `Last, the person's name, as it is to stand at this ending: \`author\` in \`credits\`. Ask them. Then: ${command('check', path)}`,
  ];
}

/** Of a story that was opened so: what is not as it was, and, once an option is new, its name in `parents`. Null for any other story. */
export async function held({ story, folder, file }, path) {
  const was = folder && (await readFile(join(folder, ORIGINAL), 'utf8').catch(() => null));
  if (!was || !file) return null;
  const { nodes } = JSON.parse(was);
  const options = [];
  const touched = Object.keys(nodes).filter((id) => {
    const [old, now] = [nodes[id], story.nodes[id]];
    if (old.kind !== 'choice' || !Array.isArray(now?.options)) return !isDeepStrictEqual(old, now);
    options.push(...now.options.slice(old.options.length).map((one) => `${id}.${one.id}`));
    return !isDeepStrictEqual(old, { ...now, options: now.options.slice(0, old.options.length) });
  });
  if (touched.length)
    return {
      wrong: true,
      lines: [
        `Not as the author has written it: ${touched.join(
          ', ',
        )}. Only a new option at the end of a choice, and what lies behind it, is yours. Put the rest back as it stands in ${typed(
          join(folder, ORIGINAL),
        )}.`,
      ],
    };
  if (!options.length) return { wrong: true, lines: [`Nothing is new yet: no choice has one more option.`] };
  const parent = story.parents?.at(-1) ?? {};
  if (!isDeepStrictEqual(parent.options, options)) {
    story.parents = [...(story.parents ?? []).slice(0, -1), { ...parent, options }];
    await writeFile(file, text(story));
  }
  const named = Boolean(story.credits?.author);
  return {
    wrong: false,
    lines: [
      `New in it: ${options.join(', ')}, and what lies behind.`,
      ...(named ? [] : ['It does not say yet by whom: ask the person for the name, and put it into `credits` as `author`.']),
      `NEXT play it, in the background, because it keeps running: ${command('play', path)}`,
      `THEN make the file: ${command('pack', path)}`,
    ],
  };
}
