/**
 * What a writer is asked when the Studio has a story written, and what is read of its answer. The outline that was agreed to is the story already, with its
 * scenes open (../plan.mjs `agree`); a writer gives the words of the scenes, one after the other, and what comes is put into the story as soon as it is whole.
 * Then an editor who has not written it reads each way through the story as one text and mends what is wrong. Pure: it asks nobody.
 *
 * What makes a story worth playing and how a scene is written stands in the skill (../skills/story), the only place for it: the same words for the assistant
 * that writes by itself and for this one.
 */
import { readFileSync } from 'node:fs';
import { amount, readJson, say, sizeOf, tongueOf } from '../outline.mjs';

/**
 * Who can write one, the first is the one that does unless somebody chooses. What a story of ten scenes takes, in tokens: `fresh` read for the first time,
 * `out` written, the reading at the end in it; `first`: the first scene alone, with what a writer thinks before it. Reckoned from the stories of
 * 26 December 2026 (runs of real models), not measured in this form.
 */
export const WRITERS = [
  {
    id: 'fine',
    model: 'deepseek/deepseek-v4.1-flash-1214',
    name: 'DeepSeek V4.1 Flash',
    effort: 'high', // most of what it writes is thought (8,500 tokens for nine scenes and four endings, 6,800 of them thought)
    fresh: 16_000,
    out: 24_000,
    first: { fresh: 7_000, out: 6_000 },
    minutes: 2,
  },
  {
    id: 'quick',
    model: 'google/gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    fresh: 16_000,
    out: 7_000,
    first: { fresh: 7_000, out: 2_500 },
    minutes: 1,
  },
];
/** To what a button shows: small sums as they are, others in fives. */
export const upTo = (credits) => (credits <= 10 ? Math.max(1, Math.ceil(credits - 1e-6)) : Math.ceil(credits / 5 - 1e-6) * 5);
const ROOM = 1.25; // a model writes a little more one time than another
const TEN = 10; // the scenes of the story these numbers are of
/** The most it takes, in credits, from the service's list of prices, for a story of so many scenes; null: it does not offer this writer. It is said before, and no answer goes beyond it (run.mjs). */
export function priceOf(writer, words, { fresh, out } = writer, scenes = TEN) {
  const one = words?.[writer.model];
  const [read, write] = [one?.input?.credits, one?.output?.credits];
  if (!(read >= 0) || !(write >= 0)) return null;
  const size = Math.max(0.5, scenes / TEN);
  return upTo((ROOM * size * (fresh * read + out * write)) / 1e6);
}

const skill = (name) => readFileSync(new URL(`../skills/story/${name}`, import.meta.url), 'utf8');
const between = (text, from, to) => {
  const [begin, end] = [text.indexOf(from), text.indexOf(to)];
  if (begin < 0 || end < begin) throw new Error(`the skill has no part from "${from}" to "${to}"`);
  return text.slice(begin, end).trim();
};
/** What of a good story is in the words of its scenes; its choices and its ways stand in the outline already. */
const worth = () => between(skill('SKILL.md'), '- Somebody wants something now', '- An option is an action');
/** Nobody tells in a film: what that page says of it is not said to who writes one. With it a real writer had a bare line in the first scene, and it was read aloud. */
const untold = (page) =>
  page
    .replace('What is seen, what is said and what is told are three things', 'What is seen and what is said are two things')
    .replace(/\n- \*\*Told\*\*[^\n]*/, '')
    .replace(/\n {4}It is the third time he has asked\./, '');
/** How a scene is written, without what only somebody with a keyboard can do. */
const scenes = (film) => (film ? untold : String)(howWritten(film));
const howWritten = (film) =>
  between(skill('references/scenes.md'), 'What is seen, what is said', film ? 'Then `pominis story check`' : '**When it is to be filmed**')
    .split('\n')
    .map((line) =>
      line
        .replace(
          / `people` in `story\/story\.json` is the list of who speaks:.*?nobody is heard to say the line\./,
          ' Nobody speaks who is not in the outline’s `people`.',
        )
        .replace(', or part them with a branch', '')
        .replace(/ Then `check` asks for a second reader of these places:.*$/, ''),
    )
    .join('\n');

/** What the writer is given of the outline: all of it but what the Studio keeps for itself. */
const outlineFor = ({ title, genre, premise, truth, people, variables, start, nodes }) => ({
  title,
  genre,
  premise,
  truth,
  people,
  variables,
  start,
  nodes,
});

/** `open`: the scenes to be written, in the order a viewer meets them. `there`: what stands already, when it goes on after a stop. `alone`: these and no ending, somebody wants to see the first scene before the rest is written. */
export function askForScenes(outline, story, open, there = {}, { alone = false } = {}) {
  const language = tongueOf(outline);
  const film = outline.length === 'film';
  const size = sizeOf(story, outline.length);
  const system = `You write interactive stories that one plays: scenes, choices, several endings. Somebody has agreed to an outline; you write the words of its scenes, true to it, in the language ${language}. You are a writer of films: a scene is what happens in it, not what it means.

# What makes it worth playing

${worth()}

# How a scene is written

${scenes(film)}

# How you answer

JSON objects only, one after the other, nothing before, between or after them, each \`{"id": "s1", "text": "…"}\` with \\n for a new line, in the order you are given: whoever is playing already waits for the next one. Then each ending, \`{"id": "e1", "text": "…"}\`: one or two sentences that say what happened then, as somebody sees it; never what it means, never what one has learned. No other fields, no new scenes.`;
  const rows = open.map(
    (id) =>
      `- ${id} "${say(story.nodes[id]?.title, language)}": about ${amount(
        size.echoes.includes(id) ? 10 : size.of[id] ?? size.each,
        language,
      )}${size.echoes.includes(id) ? ', one to three lines, for those only who come this way' : ''}`,
  );
  const ends = alone ? [] : Object.keys(story.nodes).filter((id) => story.nodes[id].kind === 'ending' && !Object.hasOwn(there, id));
  const had = Object.entries(there);
  const user = `The outline that was agreed to:

${JSON.stringify(outlineFor(outline), null, 1)}
${
  had.length
    ? `\nThis stands already, word for word, and has been seen: go on from it, leave it out:\n\n${had
        .map(([id, text]) => JSON.stringify({ id, text }))
        .join('\n')}\n`
    : ''
}
Write ${alone ? 'this scene alone; the others come later, true to the same outline' : 'these scenes, in this order'}:

${rows.join('\n')}${ends.length ? `\n\nThen the endings: ${ends.join(', ')}.` : ''}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const READING = `You did not write this story. You are the editor who signs it, and you have never signed a first draft: there are always three faults. Punctuation and wording are none.

First your reading, short, in this order, with the story's own words:

1. **The ways.** Read each way as one text, from its first word through its ending, the ones where nobody picks too, and write one line for it: what the person holds, knows and has done after each scene. Then take every scene and ending that more than one way reaches, and hold each sentence of it against each of these lines. A thing nobody has on this way; somebody who knows what nobody told them; a line that denies what was heard a moment ago; something seen that could not be seen from there.
2. **The promise.** The thing in the title and in the first scene: letters that are found, a call that comes, a door. In which scene does the viewer read, hear or see it itself, not somebody who tells of it?
3. **The answers.** What does each one cost whoever takes it? Where one is plainly right, what could it cost?
4. **The meaning said aloud.** A last line or an ending that explains what was just seen, or what it all means. It is struck; what happened is enough.
5. **The three gravest faults**, each with the sentence that is wrong and what will be said or done instead.

Then a line that holds nothing but \`===\`, and after it one JSON list that mends the three faults and strikes what point 4 has found, with something that happens or is said, never with an explanation:

[{ "id": "s4", "was": "the words as they stand there, exactly, a line or a part of one that stands there only once", "now": "the words instead" }]

\`now\` empty strikes the line. A line stays what it is: seen \`(…)\`, said \`NAME: …\`, or told. The words of a choice are changed the same way, \`"id": "c1"\`. Every other word stays, and nothing new is added that needs another scene. An empty list is no answer.`;
export function askForReading(story) {
  const own = story.languages.default;
  const word = (value) => say(value, own);
  const nodes = Object.fromEntries(
    Object.entries(story.nodes).map(([id, node]) => [
      id,
      node.kind === 'scene'
        ? { kind: 'scene', title: word(node.title), text: word(node.text), next: node.next }
        : node.kind === 'ending'
        ? { kind: 'ending', title: word(node.title), text: word(node.summary) }
        : node.kind === 'choice'
        ? {
            kind: 'choice',
            prompt: word(node.prompt),
            options: node.options.map((one) => ({ ...one, label: word(one.label), id: one.id })),
            ...(node.timeout ? { timeout: node.timeout } : {}),
          }
        : node,
    ]),
  );
  return [
    { role: 'system', content: READING },
    {
      role: 'user',
      content: JSON.stringify({ title: word(story.episode.title), language: own, start: story.start, variables: story.variables, nodes }),
    },
  ];
}

// ---------------------------------------------------------------- what comes

/** JSON as a model may leave it; null: it is none. */
function parsed(text) {
  try {
    return readJson(text);
  } catch {
    return null;
  }
}
/** A new line that was written twice over is a new line; no line of a story ends in blanks. */
const lines = (text) =>
  String(text)
    .replaceAll('\\r', '')
    .replaceAll('\\n', '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
/** The end of the JSON value that begins at `at`; -1: it is not whole yet. */
function endOf(text, at) {
  let deep = 0;
  let inside = false;
  for (let n = at; n < text.length; n += 1) {
    const sign = text[n];
    if (inside) {
      if (sign === '\\') n += 1;
      else if (sign === '"') inside = false;
    } else if (sign === '"') inside = true;
    else if (sign === '{' || sign === '[') deep += 1;
    else if (sign === '}' || sign === ']') {
      deep -= 1;
      if (!deep) return n + 1;
    }
  }
  return -1;
}
/** The objects of an answer, each as soon as its last sign has come: `take(more)` gives those that are whole now. What stands between them is passed over. */
export function pieces() {
  let text = '';
  let at = 0;
  return {
    take(more) {
      text += more;
      const out = [];
      for (;;) {
        const from = text.indexOf('{', at);
        if (from < 0) return out;
        const to = endOf(text, from);
        if (to < 0) return out;
        at = to;
        const one = parsed(text.slice(from, to));
        if (typeof one?.id === 'string' && typeof one.text === 'string' && lines(one.text))
          out.push({ id: one.id.trim().toLowerCase(), text: lines(one.text) });
      }
    },
  };
}
/** The list at the end of the editor's answer. */
export function mendsIn(answer) {
  const tail = answer.slice(answer.lastIndexOf('\n===') + 1);
  for (let at = tail.indexOf('['); at >= 0; at = tail.indexOf('[', at + 1)) {
    const to = endOf(tail, at);
    const list = to < 0 ? null : parsed(tail.slice(at, to));
    if (Array.isArray(list) && list.every((one) => one && typeof one === 'object' && typeof one.was === 'string'))
      return list.map((one) => ({ id: String(one.id).trim().toLowerCase(), was: lines(one.was), now: lines(one.now ?? '') }));
  }
  return [];
}
/**
 * The mends as changes of the story: a mend whose words do not stand there, or stand there twice, is left out, and so is one that takes the last line of a
 * scene away. `fixed`: scenes whose number of lines has to stay, because their pictures are planned by it.
 */
export function mended(story, mends, fixed = []) {
  const own = story.languages.default;
  /** Where words of a card stand: its place for an operation, and what is there now. */
  const placesOf = (id, node) =>
    node.kind === 'scene'
      ? [[{ node: id, field: 'text' }, node.text]]
      : node.kind === 'ending'
      ? [[{ node: id, field: 'summary' }, node.summary]]
      : node.kind === 'choice'
      ? [
          [{ node: id, field: 'prompt' }, node.prompt],
          ...node.options.map((one) => [{ node: id, option: one.id, field: 'label' }, one.label]),
        ]
      : [];
  const now = new Map(); // by place: { place, value, text }
  const done = [];
  for (const { id, was, now: next } of mends) {
    const node = story.nodes[id];
    if (!node || !was || was === next) continue;
    const found = placesOf(id, node)
      .map(([place, value]) => ({ key: JSON.stringify(place), place, value }))
      .map((one) => ({ ...one, text: now.get(one.key)?.text ?? say(one.value, own) }))
      .filter((one) => one.text.split(was).length === 2);
    if (found.length !== 1) continue;
    const [{ key, place, value, text }] = found;
    const after = lines(text.replace(was, () => next));
    if (!after || (fixed.includes(id) && after.split('\n').length !== text.split('\n').length)) continue;
    now.set(key, { place, value, text: after });
    done.push({ id, was, now: next });
  }
  return {
    done,
    operations: [...now.values()].map(({ place, value, text }) => ({
      op: 'setField',
      ...place,
      value: typeof value === 'string' ? text : { ...value, [own]: text },
    })),
  };
}
