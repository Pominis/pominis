/**
 * An outline and the story made of it, judged from what they say alone: how big it gets, whether every path holds, and a few things of our craft a
 * program can count. No folder of the Studio, no picture, no voice: the Studio's steps (plan.mjs) and the kit (story-kit/src/write.mjs), which has a
 * story written without the Studio, both read it here. The outline is a story of our format whose scenes and endings say in `what` what happens.
 */
import * as core from './core.mjs';
import { isOpen, open } from './leave.mjs';
import { kindFindings, malformed, translated } from './kinds.mjs';
import { aside, detours } from './meeting.mjs';

const { enumerateRoutes, isSeen, linesOf, namesIn, openStory, readingSeconds, validateStory, withNames } = core;
const sentence = core.sentence ?? ((one) => one.code); // a build from before says codes only

/** JSON as an assistant may leave it: a line break or a tab typed into a text counts as one. Anything else wrong is thrown with its line. */
export function readJson(text) {
  try {
    return JSON.parse(text);
  } catch (first) {
    let inside = false;
    let out = '';
    for (let at = 0; at < text.length; at += 1) {
      const sign = text[at];
      if (inside && sign === '\\') {
        out += sign + (text[(at += 1)] ?? '');
        continue;
      }
      if (sign === '"') inside = !inside;
      out += inside && sign === '\n' ? '\\n' : inside && sign === '\t' ? '\\t' : inside && sign === '\r' ? '' : sign;
    }
    try {
      return JSON.parse(out);
    } catch {
      /* it is something else */
    }
    const at = Number(/position (\d+)/.exec(first.message)?.[1]);
    throw new Error(
      Number.isFinite(at)
        ? `line ${text.slice(0, at).split('\n').length}, near ${JSON.stringify(text.slice(Math.max(0, at - 30), at + 10))}`
        : first.message,
    );
  }
}

// ---------------------------------------------------------------- the outline as a story

export const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? Object.values(value ?? {})[0] ?? '');

/** The language of an outline: what it says, else what it is written in. */
export const tongueOf = (outline) => outline?.language ?? (/\p{Script=Han}/u.test(JSON.stringify(outline ?? '')) ? 'zh-CN' : 'en');
export function storyOf(outline) {
  const nodes = Object.fromEntries(
    Object.entries(outline.nodes && typeof outline.nodes === 'object' ? outline.nodes : {}).flatMap(([id, node]) =>
      !node || typeof node !== 'object' ? [[id, node]] : translated(id, node, open),
    ),
  );
  return {
    format: 'pominis.story',
    formatVersion: 3,
    episode: {
      title: outline.title ?? '',
      aspect: outline.aspect ?? '9:16',
      ...(outline.premise ? { synopsis: outline.premise } : {}),
      ...(typeof outline.genre === 'string' && outline.genre.trim() ? { genre: outline.genre.trim().slice(0, 40) } : {}),
    },
    ...(peopleOf(outline).length ? { people: withNames([], peopleOf(outline)) } : {}),
    languages: { default: tongueOf(outline) },
    ...(outline.variables ? { variables: outline.variables } : {}),
    ...(outline.start ? { start: outline.start } : {}),
    nodes,
    studio: { clips: {}, layout: {}, playtest: { routes: {} } },
  };
}
export const peopleOf = (outline) =>
  (Array.isArray(outline?.people) ? outline.people : []).map((one) => String(one?.name ?? '').trim()).filter(Boolean);

// ---------------------------------------------------------------- how big it gets

/** How long a story is to be, by its kind. An interactive series is `film` when nobody says otherwise, an episode of about two minutes; a visual novel is one of the three others, `normal`: 3 to 5 minutes on its longest way, 40 to 80 pictures. */
export const LENGTHS = {
  short: { seconds: 120, minutes: '1 to 2', onOneWay: [2, 4], scenes: [3, 7], pictures: 40 },
  normal: { seconds: 240, minutes: '3 to 5', onOneWay: [5, 7], scenes: [8, 13], pictures: 80 },
  long: { seconds: 480, minutes: '7 to 9', onOneWay: [8, 14], scenes: [15, 26], pictures: 160 },
  /* a film one plays: everybody is seen speaking, and each line somebody says is a shot that is paid for, so it is short ("One Light Goes Off": 25 shots, $6.62). A picture is a shot, and stands four seconds */
  film: { seconds: 120, minutes: 'about 2', onOneWay: [3, 5], scenes: [6, 9], pictures: 51, stands: 4, said: [20, 30] },
};
/** What a story of the other kind usually comes to, for the page that offers it beside this one: a storyboard one plays, or a film. */
const USUALLY = { film: { pictures: 49, voices: 25, said: 25, shots: 40 }, normal: { pictures: 60, voices: 90, said: 0, shots: 0 } };
export const otherKind = (length) => {
  const other = length === 'film' ? 'normal' : 'film';
  return { length: other, ...USUALLY[other] };
};
export const lengthOf = (outline) => (Object.hasOwn(LENGTHS, outline?.length) ? outline.length : 'normal');
/** A picture stands about this long, and so does a line; one voice and one picture take about so many seconds to make. */
const ECHO = 10;
/* seconds of a scene of one to three lines that only those see who have done something */ const PICTURE = 6;
const LINE = 4.2;
const CHOOSING = 6;
/** So many people, places and things a first story has, each drawn alone before its scenes, as they came out so far. */
export const FACES = 9;
export const SHOT = 8; // seconds one is at most: every model makes as many, and a face begins to drift after that
/**
 * The shots of a scene that is filmed. Each line somebody says is one; what is only seen between two of them is one more, or some of three seconds and more, for no model makes a
 * shorter one. `lines`: { who, seconds }. { least, most }
 */
export function shotsFor(lines) {
  const quiet = [];
  lines.forEach(({ who, seconds }, n) => {
    if (who) return;
    if (n && !lines[n - 1].who) quiet.push(quiet.pop() + seconds);
    else quiet.push(seconds);
  });
  const all = (each) => lines.filter(({ who }) => who).length + quiet.reduce((sum, one) => sum + each(one), 0);
  return { least: all((one) => Math.ceil(one / SHOT)), most: all((one) => Math.max(1, Math.round(one / 3))) };
}
/** So many signs of Chinese, or half as many words, somebody reads in a second who is told nothing aloud. */
const EYES = 5;
const MAKING = { picture: [4, 8], voice: [0.5, 1] }; // several at a time, and voices beside the pictures (measured in the first trial: 22 s a picture, 4 to 5 at once)
const within = (n, low, high) => Math.min(high, Math.max(low, n));
const secondsOf = (story, id, read) => {
  const text = say(story.nodes[id].text, story.languages.default);
  return read ? width(text) / EYES : linesOf(text).reduce((sum, line) => sum + readingSeconds(line.whole), 0);
};

/** Length, scenes, pictures and voices: counted where a scene is written, and planned where it is not. Estimates, all of them. `read`: it is told in words alone. */
export function sizeOf(story, length = 'normal', read = false) {
  const kinds = (kind) => Object.keys(story.nodes).filter((id) => story.nodes[id]?.kind === kind);
  const { routes, loops } = enumerateRoutes(story);
  const isScene = (id) => story.nodes[id].kind === 'scene';
  const small = detours(story);
  const whole = (ids) => ids.filter((id) => isScene(id) && !Object.hasOwn(small, id));
  const most = Math.max(1, ...routes.map((route) => whole(route.nodes).length));
  const full = Math.max(1, whole(Object.keys(story.nodes)).length);
  const plan = LENGTHS[length];
  const each = Math.round(within(Math.min(plan.seconds / most, read ? 55 : (plan.pictures * (plan.stands ?? PICTURE)) / full), 20, 55));
  const planned = (id) => (Object.hasOwn(small, id) ? ECHO : each);
  const seconds = Object.fromEntries(kinds('scene').map((id) => [id, isOpen(story, id) ? planned(id) : secondsOf(story, id, read)]));
  const all = Object.values(seconds).reduce((sum, one) => sum + one, 0);
  const lines = kinds('scene').reduce(
    (sum, id) => sum + (isOpen(story, id) ? planned(id) / LINE : linesOf(say(story.nodes[id].text, story.languages.default)).length),
    0,
  );
  const way = (route) => route.nodes.reduce((sum, id) => sum + (seconds[id] ?? (story.nodes[id].kind === 'choice' ? CHOOSING : 0)), 0);
  const film = Boolean(plan.said);
  const linesIn = (id) =>
    linesOf(say(story.nodes[id].text, story.languages.default), namesIn(story)).map(({ name, whole }) => ({
      who: name,
      seconds: readingSeconds(whole),
    }));
  /* three or four lines of a filmed scene are said */ const saidIn = (id) =>
    isOpen(story, id) ? Math.min((0.6 * planned(id)) / LINE, film ? 4 : Infinity) : linesIn(id).filter(({ who }) => who).length;
  /* where nothing is written yet two of three lines that are only seen begin a shot */ const shotsIn = (id) =>
    isOpen(story, id) ? saidIn(id) + ((planned(id) / LINE - saidIn(id)) * 2) / 3 : shotsFor(linesIn(id)).most;
  const sum = (of) => Math.round(kinds('scene').reduce((all, id) => all + of(id), 0));
  const said = film ? sum(saidIn) : 0;
  const shots = film ? Math.max(full, sum(shotsIn)) : 0;
  /* a picture is a shot */ const pictures = film
    ? shots + FACES
    : Math.max(full, Math.round((all - Object.keys(small).reduce((sum, id) => sum + Math.min(ECHO, seconds[id]), 0)) / PICTURE));
  /* such a scene shows what is there; and in a film nobody tells */ const voices = film ? said : Math.round(lines);
  const minutes = [0, 1].map((n) => Math.max(5, Math.round(Math.max(pictures * MAKING.picture[n], voices * MAKING.voice[n]) / 300) * 5));
  return {
    length,
    each,
    seconds: Math.round(Math.max(0, ...routes.map(way))),
    onOneWay: most,
    scenes: kinds('scene').length,
    full,
    echoes: Object.keys(small),
    choices: kinds('choice').length,
    endings: kinds('ending').length,
    routes: routes.length,
    loops,
    pictures,
    voices,
    said,
    shots,
    minutes,
    of: seconds,
  };
}

// ---------------------------------------------------------------- what is wrong

/** A line in a film that nobody says and that is not in brackets. */
export const NARRATED = 'craft_narrator';

const LATER = new Set([
  'same_either_way', // a thought and no fault: `forgotten` in meeting.mjs, said once
  'route_untested',
  'scene_no_clip',
  'scene_stale',
  'clip_aspect',
  'picture_missing',
  'picture_long',
  'picture_unused',
  'sound_missing',
  'sound_unused',
  'text_gap',
  'voice_missing',
  'voice_none',
  'music_missing',
  'caption_none',
  'caption_gap',
]);
export const nameOf = (story, id) =>
  say(story.nodes[id]?.title, story.languages.default) || say(story.nodes[id]?.prompt, story.languages.default);
const asked = (value, found = new Set()) => {
  if (value && typeof value === 'object')
    for (const [key, one] of Object.entries(value)) {
      if ((key === 'var' || key === 'other') && typeof one === 'string') found.add(one);
      else asked(one, found);
    }
  return found;
};

/** How long a line is to a listener: a sign of Chinese, Japanese or Korean counts as one, a word of another script as two. */
const width = (text) =>
  (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0) +
  2 * (text.match(/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}'’-]+/gu)?.length ?? 0);

/** Whose name differs from this one in a single sign. */
const besides = (name, names) =>
  [...names].find(
    (one) =>
      one !== name &&
      [...one].length === [...name].length &&
      [...one].length > 1 &&
      [...one].filter((sign, n) => sign !== [...name][n]).length === 1,
  );
/** How many lines begin with this name, whether anybody of that name speaks or not. */
const timesOf = (story, name) =>
  Object.values(story.nodes)
    .filter((node) => node.kind === 'scene')
    .flatMap((node) => linesOf(say(node.text, story.languages.default), namesIn({ people: [{ name }] })))
    .filter((line) => line.name === name).length;

/**
 * The rules of the format, walked through every state (the same rules as the checker of the old Studio), and a few of our craft a program can count.
 * `script`: what it is made from, { chosen: whether that has its choices already, judge(outline, add) }; `read`: it is told in words alone, so nothing is said of brackets.
 */
export function findings(
  story,
  { outline = null, length = 'normal', people = [], own = [], script = null, planned = true, read = false } = {},
) {
  const out = [];
  const add = (level, node, text, code) => out.push({ level, node, name: node ? nameOf(story, node) : '', text, code });
  if (outline) {
    for (const one of malformed(outline)) add(one.level, one.node, one.text, one.code);
    if (out.length) return out;
  }
  const opened = openStory(story);
  const said = opened.ok ? validateStory(opened.story) : opened.findings;
  // who is heard by nobody's name: one letter beside somebody who speaks, and only once, is a slip of the pen and no new person
  const strange = said.filter((one) => one.code === 'speaker_unknown' && !own.includes(one.node));
  const slip = (name) => (strange.length && timesOf(opened.story, name) === 1 ? besides(name, namesIn(opened.story) ?? people) : undefined);
  for (const { node, params } of strange)
    if (slip(params.name))
      add(
        'warning',
        node,
        `"${params.name}" speaks here: is that ${slip(
          params.name,
        )}, written wrong? Only if it is somebody else does the name go into \`people\` of the story.`,
        'craft_name',
      );
  const unknown = strange.map((one) => one.params.name).filter((name) => !slip(name));
  if (unknown.length)
    add(
      'warning',
      undefined,
      `${unknown
        .map((name) => `"${name}"`)
        .join(
          ', ',
        )}: lines begin as if they spoke, and nobody of that name does, so they are not heard. Whoever speaks goes into \`people\` of the story: ${unknown
        .map((name) => `{ "name": "${name}" }`)
        .join(', ')}. Where nobody does, a full stop stands in place of the colon.`,
      'speaker_unknown',
    );
  for (const one of said)
    if (!LATER.has(one.code) && one.code !== 'speaker_unknown')
      add(one.level, one.node, `${one.option ? `option ${one.option}: ` : ''}${sentence(one)}`, one.code);
  if (!opened.ok || out.some((one) => one.level === 'error')) return out;
  const size = sizeOf(opened.story, length, read);
  const plan = LENGTHS[length];
  const used = asked(story.nodes);
  for (const name of Object.keys(story.variables ?? {}))
    if (!used.has(name))
      add(
        'warning',
        undefined,
        `Nothing ever asks for "${name}": let it decide something the viewer sees, or take it out.`,
        'craft_unused',
      );
  for (const one of kindFindings(opened.story, { names: outline ? peopleOf(outline) : null }))
    if (!own.includes(one.node)) add(one.level, one.node, one.text, one.code);
  if (outline) {
    if (!outline.title || !outline.premise || !Array.isArray(outline.people) || !outline.people.length)
      add('error', undefined, 'The outline needs title, premise and people.', 'craft_head');
    if (script) script.judge(outline, add);
    else if (!read && (!Array.isArray(outline.other) || outline.other.length < 2))
      add('warning', undefined, '`other` needs two real other directions for this very story.', 'craft_other');
    if (!script && !read && !Object.hasOwn(LENGTHS, outline.length))
      add('warning', undefined, '`length` is missing: `film`, or `normal` where they want a visual novel.', 'craft_length');
    for (const { name } of Array.isArray(outline.people) ? outline.people : [])
      if (typeof name === 'string' && linesOf(`${name}: x`, namesIn({ people: [{ name }] }))[0]?.name !== name)
        add(
          'warning',
          undefined,
          `"${name}" cannot stand before a line: write a name without a colon and without blanks at its ends.`,
          'craft_people',
        );
    for (const [id, node] of Object.entries(outline.nodes)) {
      if ((node.kind === 'scene' || node.kind === 'ending') && !say(node.what ?? node.summary, story.languages.default).trim())
        add('error', id, '`what` is missing: what happens here.', 'craft_what');
      if (
        node.kind === 'scene' &&
        (linesOf(say(node.what, story.languages.default)).some((line) => line.name) ||
          say(node.what, story.languages.default).trim().includes('\n'))
      )
        add(
          'warning',
          id,
          '`what` is the text of the scene already. Say in one or two sentences what happens and what it changes; it is written later, at length.',
          'craft_sketch',
        );
      if (node.kind !== 'choice' || script?.chosen) continue; // the author's own choices lead where they lead
      const to = node.options.map((option) => option.to);
      if (new Set(to).size < to.length)
        add(
          'warning',
          id,
          'Two options lead to the same place: what was picked has to show at once, so give each its own next scene. The paths may meet after it.',
          'craft_same',
        );
      const told = node.options.filter((option) => outline.nodes[option.to]?.kind === 'ending' && !outline.nodes[option.to].setback);
      if (told.length)
        add(
          'warning',
          id,
          `${told.length > 1 ? 'Options' : 'Option'} ${told
            .map((option) => option.id)
            .join(', ')}: straight to an ending. It has to be played, not told: put a scene between, in which it happens.`,
          'craft_played',
        );
      const late = outline.nodes[node.timeout?.to];
      if (late?.kind === 'ending' && !late.setback)
        add(
          'warning',
          id,
          'Who does nothing goes straight to an ending. It has to be played, not told: put a scene between, in which it happens.',
          'craft_played',
        );
    }
    if (size.choices < 1 || size.endings < 2) add('error', undefined, 'It needs at least one choice and two endings.', 'craft_choices');
    const has = `${size.onOneWay} scenes on the longest path and ${size.full} in all${
      size.echoes.length ? ', the short ones not counted' : ''
    }`;
    if (script) return out; // as long as what they have written
    if (plan.said && (size.choices > 3 || size.endings > 4))
      add(
        'warning',
        undefined,
        `${size.choices} choices and ${size.endings} endings: a film has 2 or 3 choices and 3 endings, every scene of it is filmed.`,
        'craft_big',
      );
    if (size.onOneWay > plan.onOneWay[1] || size.full > plan.scenes[1])
      add(
        'warning',
        undefined,
        `It is too big for ${plan.minutes} minutes: ${has}; at most ${plan.onOneWay[1]} and ${plan.scenes[1]}. Join scenes or drop some.`,
        'craft_big',
      );
    else if (size.onOneWay < plan.onOneWay[0] || size.full < plan.scenes[0])
      add(
        'warning',
        undefined,
        `It is too small for ${plan.minutes} minutes: ${has}; at least ${plan.onOneWay[0]} and ${plan.scenes[0]}. Give what a pick does a scene of its own, and the last choice its price.`,
        'craft_small',
      );
    return out;
  }
  if (plan.said && planned && !script && size.said > plan.said[1] + 4)
    add(
      'warning',
      undefined,
      `${size.said} lines are spoken, and in a film each of them is a shot: at most ${plan.said[1]}. Let a look or a hand say it, and drop what one understands anyway.`,
      'craft_long',
    );
  const heard = {};
  for (const id of Object.keys(size.of))
    for (const line of linesOf(say(story.nodes[id].text, story.languages.default), namesIn(story)))
      heard[line.name] = (heard[line.name] ?? 0) + 1;
  const almost = (name) => (heard[name] === 1 ? besides(name, people) : undefined);
  const bracketed =
    !read &&
    (!Object.keys(story.studio?.clips ?? {}).length ||
      Object.keys(size.of).some((id) => linesOf(say(story.nodes[id].text, story.languages.default)).some((line) => isSeen(line.whole))));
  for (const [id, seconds] of Object.entries(size.of)) {
    if (isOpen(opened.story, id)) {
      add('error', id, 'This scene is not written yet.', 'craft_open');
      continue;
    }
    if (own.includes(id)) continue; // the person's own words: nobody mends them unasked
    const lines = linesOf(say(story.nodes[id].text, story.languages.default), namesIn(story));
    for (const name of new Set(lines.map((line) => line.name.replace(/ ?[(（].*$/, '')).filter((one) => one && !people.includes(one))))
      if (almost(name)) add('warning', id, `"${name}" speaks here: is that ${almost(name)}, written wrong?`, 'craft_name');
    // what is seen stands in brackets and is drawn; stories from before that, with their pictures and voices, are left in peace
    const told = lines.filter((line) => !line.name && !isSeen(line.whole));
    const wordy = told.filter((line) => width(line.whole) > 24);
    const filmed = plan.said && !script;
    if (!bracketed) {
      if (lines.length > 2 && lines.slice(0, 2).every((line) => line.name))
        add('warning', id, 'It begins with talk. Begin with a line nobody says: where this is and what one sees.', 'craft_place');
    } else {
      if (lines.length > 2 && !isSeen(lines[0].whole))
        add(
          'warning',
          id,
          'Its first line is not what one sees. Begin with a line that is only a bracket: where this is and what somebody does.',
          'craft_place',
        );
      if (filmed && told.length)
        add(
          'warning',
          id,
          `Nobody tells in a film, and line ${told
            .map((line) => lines.indexOf(line) + 1)
            .join(', ')} would be read aloud: what one sees goes into brackets, what has to be heard somebody says, the rest goes.`,
          NARRATED,
        );
      else if (wordy.length && !script)
        add(
          'warning',
          id,
          `The narrator says too much in line ${wordy
            .map((line) => lines.indexOf(line) + 1)
            .join(
              ', ',
            )}: what one sees goes into brackets on a line of its own; outside them at most 20 characters or 10 words that no picture can show.`,
          'craft_told',
        );
      else if (told.length > 2 && !script)
        add(
          'warning',
          id,
          `${told.length} lines of narration; at most two in a scene. Put what one sees into brackets, leave out what one understands anyway.`,
          'craft_told',
        );
    }
    if (script || !planned) continue; // as long as the script, or the person who builds it, has it
    if (lines.length <= 3 && aside(story, id)) continue; // seen only by those who have done something: two lines are enough
    if (seconds < size.each * 0.4)
      add(
        'warning',
        id,
        `This is a sketch, no scene yet: about ${Math.round(seconds)} s, planned are ${size.each}. Write it out to about ${amount(
          size.each,
          story.languages.default,
          read,
        )}: what each wants from the other, what gets in the way, a thing one can see, what is said and what is not.`,
        'craft_thin',
      );
    else if (seconds > Math.max(75, size.each * 1.9))
      add(
        'warning',
        id,
        `It takes about ${Math.round(seconds)} s, planned were about ${size.each}: shorten it to about ${Math.round(
          (100 * size.each * 1.3) / seconds,
        )} % of its words, narration first.`,
        'craft_long',
      );
  }
  return out;
}

export const waysOf = (node) =>
  (node.kind === 'scene'
    ? [node.next]
    : node.kind === 'choice'
    ? [node.timeout?.to, ...node.options.map((one) => one.to)]
    : node.kind === 'branch'
    ? [...node.cases.map((one) => one.to), node.else]
    : []
  ).filter(Boolean);
/** Scenes in the order they are worth writing: the way a viewer who does nothing goes, then the others. */
export function order(story) {
  const idle = (id) => story.nodes[id].default ?? (story.nodes[id].timeout ? 'timeout' : story.nodes[id].options[0].id);
  const quiet = enumerateRoutes(story).routes.find((route) => {
    const picks = route.key.split('-');
    return route.nodes.filter((id) => story.nodes[id].kind === 'choice').every((id, at) => picks[at] === idle(id));
  });
  const seen = [...(quiet?.nodes ?? [])];
  const todo = seen.length ? seen.flatMap((id) => waysOf(story.nodes[id])) : [story.start];
  while (todo.length) {
    const id = todo.shift();
    const node = story.nodes[id];
    if (!node || seen.includes(id)) continue;
    seen.push(id);
    const next = waysOf(node);
    if (next.length) {
      todo.unshift(next[0]);
      todo.push(...next.slice(1));
    }
  }
  return [...seen, ...Object.keys(story.nodes).filter((id) => !seen.includes(id))].filter((id) => story.nodes[id]?.kind === 'scene');
}

// ---------------------------------------------------------------- said to a writer

export const listed = (list) =>
  list
    .slice(0, 24)
    .map(
      (one) =>
        `- ${one.level === 'error' ? 'must' : 'should'}: ${one.node ? `${one.node}${one.name ? ` "${one.name}"` : ''}: ` : ''}${one.text}`,
    );
/** The size in numbers a writer can use. */
export const measure = (length) =>
  `Length: ${LENGTHS[length].minutes} minutes on the longest path, so ${LENGTHS[length].onOneWay.join(' to ')} scenes on it and ${LENGTHS[
    length
  ].scenes.join(' to ')} in all.${
    LENGTHS[length].said
      ? ` It becomes a film in which one sees everybody speak: 2 or 3 choices, 3 endings, ${LENGTHS[length].said.join(
          ' to ',
        )} lines somebody says in the whole story, each one breath long.`
      : ''
  }`;
/** Lines and signs for about so many seconds. */
export const amount = (seconds, language, read = false) =>
  read
    ? /^(zh|ja|ko)/i.test(language)
      ? `${Math.round((seconds * EYES) / 10) * 10} characters`
      : `${Math.round((seconds * EYES) / 20) * 10} words`
    : /^(zh|ja|ko)/i.test(language)
    ? `${Math.round(seconds / LINE)} lines, ${Math.round((seconds / LINE) * 15)} characters`
    : `${Math.round(seconds / LINE)} lines, ${Math.round((seconds / LINE) * 8)} words`;
