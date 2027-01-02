/**
 * What an assistant does with the story by command (`pominis story …`, the plugin's actions). It reads a scene, says which picture is to
 * be different, and nothing more: what it costs is asked and answered on the page, between the Studio and the person.
 */
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { OPENFILM_BIN } from 'openfilm/plugin-server';
import { agentWho, ensureStudio, post } from 'openfilm/plugin-command';
import { isSeen, linesOf } from './core.mjs';
import { hidden } from './eyes/frame.mjs';
import { cardsOf } from './again.mjs';
import { coins, paidIn } from './coins.mjs';
import { ahead, before as episodeBefore, whole } from './episode.mjs';
import { lay } from './film.mjs';
import { asksFirst, maker } from './leave.mjs';
import { heads, seenSheet, sheets } from './faces.mjs';
import { told } from './told.mjs';
import { asksOf, thingOf } from './kinds.mjs';
import { LOOKS, outlineOf, pictureOf, planFile, viewsOf } from './pictures.mjs';
import {
  LOOK,
  STORY,
  who,
  agree as agreed,
  check as checked,
  earlier,
  finished,
  isOpen,
  lackOf,
  lookNow,
  next,
  parse,
  past,
  progress,
  save,
  toLook,
  toRead,
} from './plan.mjs';
import { sheet as meetingSheet } from './meeting.mjs';
import { layOut, lineFirst, lineWritten, lookedAt, setMode } from './mode.mjs';
import { laidOut } from './seen.mjs';
import { gone, ownFace } from './hand.mjs';
import { settleFit, unfit } from './kept.mjs';
import { part, scriptOf } from './script.mjs';
import { SOUND } from './voices.mjs';
import { ANSWER, WISH, brief, distinct, taken, wayTo } from './whatif.mjs';
import { isWriting, noteWriting, readWriting } from './writing/kept.mjs';
import { castOf } from '../../pominis/money/cast.mjs';
import { by } from './speak.mjs';

const program = promisify(execFile);
/** With what the person has written in the story since the last command, first of all. */
const heard = (action) => async (input, context) => {
  const said = await action(input, context);
  const lines = context.project ? await told(context.project) : [];
  return lines.length ? { ...said, lines: [...lines, ...said.lines] } : said;
};
const no = (...lines) => ({ ok: false, lines });
const HERE = "A story belongs to a project: run this in the project's folder.";
const say = (story, value) => (typeof value === 'string' ? value : value?.[story.languages.default] ?? '');

/**
 * What the story has cost and what is still to come. Somebody says "at most 2.50 for pictures", and an assistant that cannot see either sum
 * looked for them in six commands and said at the end that it could not promise. Asked only where a Studio runs already.
 */
async function costs(project) {
  if (!process.env.OPENFILM_STUDIO_PORT) return [];
  const [sum, left] = await Promise.all(['sum', 'left'].map((what) => studio(project, undefined, what, {}).catch(() => null)));
  const paid = sum?.ok ? sum.said?.paid : null;
  const open = left?.ok ? left.said : null;
  if (!paid?.sum && !open?.amount) return [];
  return [
    `Paid so far: ${paid?.about ? 'about ' : ''}${paidIn(paid ?? { sum: 0, currency: 'USD' })}.${
      open?.pictures && open.amount
        ? ` Still to come: ${open.pictures} pictures, with voices about ${coins(
            open.amount,
            open.currency,
          )}; a scene without a plan counts with the most it may have.`
        : ''
    } Only when the person has said how much it may cost: both together stay below that, by fewer pictures and more \`close\`.`,
  ];
}

/** Where the project is and the one thing to do now; with a scene, that scene as the person sees it: its lines, and under each the pictures that come with it, by number. */
export const show = heard(shown);
async function shown({ scene: id }, { project }) {
  if (!project) return no(HERE);
  if (!id) {
    const at = await progress(project);
    const { size, story } = at;
    const lines = [
      ...(story && !story.broken
        ? [
            `The story "${story.title}": ${size.scenes} scenes (${story.scenes.join(', ')}), ${size.choices} choices, ${
              size.endings
            } endings, about ${Math.round(size.seconds / 6) / 10} minutes on the longest path.`,
          ]
        : []),
      ...(at.about ? await costs(project) : []),
      ...next(at, { others: at.outline || story ? [] : await earlier(project) }),
    ];
    return { ok: true, lines };
  }
  let story;
  try {
    story = parse(await readFile(join(project, STORY), 'utf8'));
  } catch (error) {
    return no(error.code === 'ENOENT' ? 'There is no story in this project yet.' : `${STORY} cannot be read: ${error.message}`);
  }
  const scene = id.toLowerCase();
  const node = story.nodes?.[scene];
  if (node?.kind !== 'scene')
    return no(
      `There is no scene ${id}. Scenes: ${Object.keys(story.nodes ?? {})
        .filter((name) => story.nodes[name].kind === 'scene')
        .join(', ')}.`,
    );
  if (isOpen(story, scene)) return { ok: true, lines: [`${scene} "${say(story, node.title)}" is not written yet.`] };
  const pictures = story.studio?.clips?.[scene]?.pictures ?? [];
  return {
    ok: true,
    lines: [
      `${scene} "${say(story, node.title)}"`,
      ...linesOf(say(story, node.text)).flatMap((line, at) => [
        `line ${at + 1}: ${line.whole}`,
        ...pictures.flatMap((picture, n) =>
          (picture.from ?? 1) === at + 1
            ? [`   picture ${n + 1}: ${picture.item}${picture.video ? ` (moves: ${picture.video})` : ''}`]
            : [],
        ),
      ]),
    ],
  };
}

/** The script the person has brought, with the numbers of its lines, as much of it as one answer holds. */
export async function script({ lines: said }, { project }) {
  if (!project) return no(HERE);
  const text = await scriptOf(project);
  if (text === null) return { ok: true, lines: ['The person has not brought a script. What they write in the chat is the idea.'] }; // an answer, and no failure of the step
  const range = /^(\d+)(?:-(\d+))?$/.exec(String(said ?? '1').trim());
  if (!range) return no('Say from which line on, or which lines: `pominis story script 120`, `pominis story script 120-160`.');
  const { lines, next: on, of } = part(text, Number(range[1]));
  const to = range[2] ? Number(range[2]) : null;
  const shown_ = to ? lines.filter((row) => Number(row.split('\t')[0]) <= to) : lines;
  const more = on && !(to && on > to);
  return {
    ok: true,
    lines: [
      ...shown_,
      more
        ? `This is not all: ${of} lines. Read on: \`pominis story script ${on}${to ? `-${to}` : ''}\`.`
        : to
        ? ''
        : `That was all of it, ${of} lines, the empty ones counted.`,
    ].filter(Boolean),
  };
}

/** The next episode begins where every story does, in the box on the first page (pominis/page/FirstPage.tsx): this says how to lead them there, with what they have said already. */
export async function next_({ say: wish }, { project }) {
  if (!project) return no(HERE);
  const { held, story } = await progress(project);
  const to = held && !story.unwritten.length && (await ahead(held));
  if (!to) return no('Only a story that is written and has an ending goes on in another episode.');
  const called = by(held.languages.default, {
    zh: `第 ${to.number} 集`,
    en: `Episode ${to.number}`,
    ja: `第 ${to.number} 話`,
    ko: `${to.number}화`,
    es: `Episodio ${to.number}`,
  });
  const link = `[${called}](${STORY}#next=${encodeURIComponent((wish ?? '').trim()).replace(
    /[()]/g,
    (sign) => `%${sign.charCodeAt(0).toString(16)}`,
  )})`;
  return {
    ok: true,
    lines: [
      `In the chat one sentence with this link, as it stands: ${link}. ${
        to.there
          ? 'It is there already, a project of its own, and the link leads to it.'
          : 'It opens the box in which a story begins, with their words in it; one press there, and the episode is written in a project of its own beside this one, by the same people with the same faces and voices.'
      } Write nothing of it here: this story stays as it is.`,
    ],
  };
}
/** The episode before this one, for whoever writes on. */
export async function before(_, { project }) {
  if (!project) return no(HERE);
  const there = await episodeBefore(project);
  return there ? { ok: true, lines: await whole(there) } : no('This is no next episode, or the one before it is not on this computer.');
}

/** Letters, chats, tickets: pages of the plans that are not drawn yet, drawn by OpenFilm's own `film look` on this computer, one for each language. */
async function pagesDrawn(project, tell) {
  const todo = [...((await progress(project)).about?.pictures.values() ?? [])].flatMap((one) => one.todraw ?? []);
  const wrong = [];
  let left = 0;
  for (const [page, to] of todo)
    try {
      tell?.(`drawing ${page}`);
      const { stdout } = await program(process.execPath, [OPENFILM_BIN, 'film', 'look', page, '0'], { cwd: project });
      const made = /→ (\S.*\.(?:jpg|png))\s*$/m.exec(stdout)?.[1];
      await mkdir(join(project, 'assets/image'), { recursive: true });
      await copyFile(resolve(project, made), join(project, to));
    } catch (error) {
      if (/Nobody sits before the Studio/.test(`${error.stderr} ${error.stdout}`)) {
        left = todo.length - todo.findIndex(([one]) => one === page); // online a page is drawn in the person's tab (pominis/web/tab/desk.mjs)
        break;
      }
      wrong.push(
        `- ${page} could not be drawn: ${String(error.stderr || error.stdout || error.message)
          .trim()
          .split('\n')
          .slice(-3)
          .join(' ')
          .slice(0, 300)}`,
      );
    }
  return { drawn: todo.length - wrong.length - left, wrong, left };
}

/** Whether the outline or the story holds on every way through it, and what comes next. What the plans of drawn scenes say by now is seen from here on. */
export const check = heard(checks);
async function checks(_, { project, say: tell }) {
  if (!project) return no(HERE);
  await castBegins(project, tell);
  await written(project);
  const pages = await pagesDrawn(project, tell);
  const said = await checked(project);
  if (pages.wrong.length) {
    said.ok = false;
    said.lines.unshift(...pages.wrong, 'Repair the page, then `pominis story check`.');
  }
  if (pages.left)
    said.lines.push(
      `${pages.left} of its pages (letters, chats) could not be drawn yet: nobody sits before the Studio. Nothing is wrong with them; go on. They are drawn at the next \`pominis story check\`.`,
    );
  const at = await progress(project);
  const { about, held, sound } = at;
  // what the person had written with their own hands and an assistant has changed or taken away: said once
  const theirs = held ? await gone(project, held).catch(() => []) : [];
  if (theirs.length)
    said.lines.unshift(
      'These words the person had written themselves, and they no longer stand in the story:',
      ...theirs.slice(0, 30).map((one) => `- ${one}`),
      'Put them back as they were, unless the person has asked for them to be different.',
    );
  const asked =
    held && !sound?.plan.wrong.length ? (sound?.pieces ?? []).filter((one) => one.open).map((one) => `${one.kind} ${one.id}`) : [];
  if (asked.length) {
    tell?.('looking for sounds in the free library');
    const { ok, said: found } = await studio(project, tell, 'sounds', {}).catch(() => ({}));
    const came = ok ? found.pieces.filter((one) => one.offered && asked.includes(`${one.kind} ${one.id}`)) : [];
    if (came.length)
      said.lines.unshift('What the free library has for what one hears, the best first:', ...came.flatMap(soundRow), HEAR, '');
  }
  if (held && Object.values(about?.plans ?? {}).some((plan) => plan.has && !plan.settled))
    await studio(project, tell, 'arrange', {}).catch(() => {}); // without a Studio the page sees to it when it is opened
  if (said.ok && held && at.mode === 'steps') said.lines.splice(1, 0, ...unframed(await progress(project)));
  if (said.ok && held) said.lines.splice(1, 0, ...(await elsewhere(project)));
  await castBegins(project, tell); // by now all may be written: their voices
  return said;
}
/** Everything was handed over, and who and where stands there: they are drawn from now on, beside whatever is still written or thought. Nobody has to be asked, and none of it is needed for them (pominis/money/story.mjs `drawAhead`). */
async function castBegins(project, tell) {
  if (!process.env.OPENFILM_STUDIO_PORT) return; // asked only where a Studio runs already
  const { mode: who, held, about } = await progress(project);
  if (who === 'auto' && held && about?.there && !about.wrong.length && !about.agreed)
    await studio(project, tell, 'draw', { ahead: true }).catch(() => {});
}

/** Pictures and movements that stand at a line which says something else by now: said once. What the assistant leaves as it is after that is right. */
async function elsewhere(project) {
  const { held, about } = await progress(project);
  const all = unfit(about.kept, held);
  const [left, fresh] = [all.filter((one) => one.told), all.filter((one) => !one.told)];
  if (left.length) await settleFit(project, held, left);
  if (!fresh.length) return [];
  await settleFit(project, held, fresh, 'told');
  return [
    'These stay where they are, and their line says something else by now. Look whether each still shows what is said (`pominis story sheet SCENE`):',
    ...fresh
      .slice(0, 20)
      .map((one) => `- ${one.scene} view ${one.number}${one.film ? ', which moves' : ''}: made for "${one.said}", now "${one.words}"`),
    'A picture that shows the wrong thing gets another `prompt` in the plan. A movement that no longer fits costs to make anew: do not order it, name it in the chat in half a sentence. What fits stays, without a word.',
  ];
}

/** The places where ways meet again, for somebody who has not written them: the whole story once, then each place with the ways that lead there (meeting.mjs). */
export const meet = heard(met);
async function met(_, { project }) {
  if (!project) return no(HERE);
  const at = await progress(project);
  if (!at.held) return no('There is no story in this project yet.');
  if (at.story.unwritten.length) return no(`Not all scenes are written yet: ${at.story.unwritten.join(', ')}.`);
  const { open, marks } = toRead(at, { changed: true });
  const { lines, places, left } = meetingSheet(at.held, open.length ? open : Object.keys(marks));
  if (!places.length) return { ok: true, lines: ['To no scene of this story leads more than one path, so there is nothing to read.'] };
  await lookedAt(project, 'meet', Object.fromEntries(places.map((id) => [id, marks[id]])));
  return {
    ok: true,
    lines: [
      ...lines,
      '',
      ...(left ? [`These were the first ${places.length} places. Then the others: \`pominis story meet\` once more (${left} left).`] : []),
      'If somebody has asked you to read this: answer them, and change nothing. If you have written the story: put right what is really wrong, then `pominis story check`, also when nothing is: it says what comes next. No word in the chat before that.',
    ],
  };
}

/** The story that is there becomes a version in the person's list before another takes its place. */
async function keepVersion(folder, tell, message) {
  const run = await ensureStudio(tell);
  const headers = { 'x-studio-key': run.key, 'content-type': 'application/json' };
  const { projects } = await (await fetch(`${run.origin}/api/projects`, { headers })).json();
  const id = projects?.find((one) => resolve(one.path) === resolve(folder))?.id;
  if (!id) throw new Error('the Studio does not know this project');
  const res = await fetch(`${run.origin}/api/projects/${encodeURIComponent(id)}/history/save`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ message }),
  });
  if (res.ok) return;
  const why = await res.json().catch(() => null);
  if (why?.code !== 'nothing') throw new Error(why?.error ?? String(res.status));
}

/** The person has said yes to the outline: the story is made of it, with its scenes to be written. */
export const agree = heard(agrees);
async function agrees(_, { project, say: tell }) {
  if (!project) return no(HERE);
  let said;
  try {
    said = await agreed(project, async () =>
      keepVersion(
        project,
        tell,
        by((await progress(project)).outline?.value?.language, {
          zh: '更换大纲前的故事',
          en: 'The story before the new outline',
          ja: '構成を変える前のストーリー',
          ko: '개요를 바꾸기 전의 스토리',
          es: 'La historia antes del nuevo esquema',
        }),
      ),
    );
  } catch (error) {
    return no(`The story that is there could not be saved as a version, so it was not replaced: ${error.message}`);
  }
  if (said.refused === 'no_outline') return no('There is no outline to agree to.', ...next(await progress(project)));
  if (said.refused) return no(...next(await progress(project)));
  await writeOn(project, tell);
  return { ok: true, lines: next(await progress(project)) };
}
/** The Studio writes the scenes itself, or goes on with it, where the account has a writer; without one, or without a Studio, the assistant does. */
async function writeOn(project, tell) {
  const { story } = await progress(project);
  if (!story?.unwritten.length) return null;
  try {
    const run = await ensureStudio(tell);
    const headers = { 'x-studio-key': run.key, 'content-type': 'application/json' };
    const { projects } = await (await fetch(`${run.origin}/api/projects`, { headers })).json();
    const id = projects?.find((one) => resolve(one.path) === resolve(project))?.id;
    const res = await fetch(`${run.origin}/api/plugins/story/projects/${encodeURIComponent(id)}/story/write`, {
      method: 'POST',
      headers,
      body: '{}',
    });
    return res.ok ? (await res.json()).writing : null;
  } catch {
    return null;
  }
}
export const write = heard(writesOn);
async function writesOn(_, { project, say: tell }) {
  if (!project) return no(HERE);
  const writing = await writeOn(project, tell);
  if (!writing) {
    // nobody of the account writes here any more: what is open is the assistant's
    const had = await readWriting(project);
    if (had) await noteWriting(project, { state: 'stopped', why: 'over' });
  }
  return { ok: true, lines: next(await progress(project)) };
}
/** Waits, a while at a time, until the Studio has written what it is at; nothing to wait for: at once. */
async function written(project) {
  for (let n = 0; n < 85; n += 1) {
    const at = await progress(project);
    if (!isWriting(at.writing) || !/it waits until/i.test(next(at).join(' '))) return;
    await new Promise((go) => setTimeout(go, 1000));
  }
}

/** Asks the Studio of this project for something its page or its ledger has to answer. */
async function studio(project, tell, what, body) {
  const run = await ensureStudio(tell);
  const response = await fetch(`${run.origin}/api/pominis/making/at/${what}?lang=en`, {
    method: 'POST',
    headers: { 'x-studio-key': run.key, 'content-type': 'application/json' },
    body: JSON.stringify({ folder: project, ...body }),
  });
  return { ok: response.ok, said: await response.json().catch(() => null), status: response.status };
}
/** The pictures of somebody, in the order one sees them. */
const picturesOf = (at, name) => [...(at.about?.pictures.values() ?? [])].filter((one) => one.now && one.shows.includes(name));

/** The options that stand on something in the last picture of a scene: { key, label, on, spot }. */
const spotsOf = (at, scene) =>
  asksOf(at.held, scene).flatMap((ask) =>
    at.held.nodes[ask.id].options.flatMap((option) =>
      option.place
        ? [{ key: `${ask.id}.${option.id}`, label: say(at.held, option.label), on: thingOf(option), timer: ask.timer, spot: option.place }]
        : [],
    ),
  );
/** The same in words, for whoever looks at the sheet: a frame that stands beside its thing is moved without drawing anything. */
function tapped(at, scene, views) {
  const spots = spotsOf(at, scene);
  if (!spots.length) return [];
  return [
    `In view ${views.length} a white frame stands where one taps: ${spots
      .map(
        (one) =>
          `"${one.label}"${one.on ? ` on ${one.on}` : ''}${
            one.timer !== null && one.timer <= 3 ? `, within ${one.timer} seconds` : ''
          }, [${one.spot.join(', ')}]`,
      )
      .join(
        '; ',
      )}. Does it stand on that thing, does one know the thing at once, and is it large enough? A frame that stands beside it: its place in \`taps\` of ${planFile(
      scene,
    )}, the middle of the thing from the left and from the top and its width; that costs nothing. The thing is not there, or as small as a coin: the picture once more.`,
  ];
}
/** Step by step nobody looks at the scenes by themselves, but where one taps something its button has to stand on it: the scenes with such a picture that nobody has looked at. */
function unframed(at) {
  const ids = toLook(at).scenes.filter(
    (id) =>
      spotsOf(at, id).some((one) => one.on) &&
      at.held.studio.clips[id]?.pictures?.every((one) => existsSync(join(at.about.root, one.item))),
  );
  return ids.length
    ? [
        `First look whether the buttons stand on their things in ${ids
          .map((id) => `${id} "${say(at.held, at.held.nodes[id].title)}"`)
          .join(', ')}, without a word to the person: ${ids
          .map((id) => `\`pominis story sheet ${id}\``)
          .join(
            ', ',
          )}. Only for that: a frame that stands beside its thing gets other numbers in \`taps\`, then \`pominis story check\`; it costs nothing. If the thing is not in the picture at all, say so in the chat.`,
      ]
    : [];
}
const WHO = 'Who and where, as agreed:';
/** What each view of a scene shows and says, for whoever looks at its sheet. */
function legend(at, scene, views) {
  const lines = at.about.plans[scene].lines;
  const prompts = new Map();
  const by = new Map();
  views.forEach((view) => {
    const key = pictureOf(view.item)?.key ?? view.item;
    by.set(key, [...(by.get(key) ?? []), view.n]);
    const plan = at.about.pictures.get(key);
    if (plan) prompts.set(key, plan);
  });
  const words = views.map((view, n) => {
    const under = hidden(at.about.seen[view.item], view.area, view.top).some((one) => one.mouth > view.top)
      ? ' (a face is under the words)'
      : '';
    return `- ${view.n}${view.area ? ', closer' : ''}${
      view.video ? ', moves: three pictures, how it begins, its middle, how it ends' : ''
    }: ${lines
      .slice(view.line - 1, view.until)
      .map((line) => `line ${line.line}, ${isSeen(line.whole) ? 'only seen' : 'heard'}: ${line.whole}`)
      .join(' | ')}${
      n === views.length - 1 && at.about.plans[scene].asks?.[0]?.prompt
        ? ` | and it waits under the question "${at.about.plans[scene].asks[0].prompt}"`
        : ''
    }${under}`;
  });
  const names = new Set([...prompts.values()].flatMap((one) => one.shows));
  const people = at.about.looks.filter((one) => names.has(one.name)).map((one) => `- ${one.name}: ${one.look}`);
  return [
    ...words,
    ...tapped(at, scene, views),
    'What each picture was to show:',
    ...[...by].map(
      ([key, numbers]) =>
        `- ${numbers.join(', ')}: ${
          prompts.get(key)?.page
            ? `the page ${prompts.get(key).page}`
            : prompts.get(key)?.prompt.replaceAll('@', '') ??
              ([...at.about.pictures.values()].find((one) => one.came && one.item === key)?.said || "a picture of the person's own")
        }`,
    ),
    ...(people.length ? ['Who and where, as agreed:', ...people] : []),
  ];
}
/** A scene as a viewer sees it, all its views in order on one sheet; without a scene, the next one nobody has looked at, then those that have changed since. */
export const sheet = heard(sheeted);
async function sheeted({ scene: id, saw, lacks }, { project, say: tell }) {
  if (!project) return no(HERE);
  const on = saw ? await lineWritten(project) : null;
  if (on && lacks && !/^(none|nothing|no|无|没有)[\s.。]*$/i.test(lacks)) return { ok: true, lines: [LOOK.lacks(on, lacks.trim())] };
  let at = await progress(project);
  const auto = at.mode === 'auto';
  if (!at.held || !at.about) return no('There is no story in this project yet.');
  let open = toLook(at, { changed: !auto });
  if (auto && !id && !saw && !open.scenes.length) open = toLook(at, { changed: true });
  /* asked for once more: what has changed since */ const scene = id?.toLowerCase() ?? open.scenes[0];
  if (!scene)
    return {
      ok: true,
      lines: [
        ...(saw
          ? []
          : [
              Object.keys(open.marks.scenes).length
                ? `Every scene was looked at, and none has changed since. To look at one again: \`pominis story sheet ${at.story.scenes[0]}\`.`
                : 'No scene has its pictures yet.',
            ]),
        ...(auto
          ? next(at, { pictures: true })
          : open.people.length
          ? [`Then the faces: \`pominis story faces "${open.people[0]}"\`.`]
          : []),
      ],
    };
  if (!at.held.studio.clips[scene]?.pictures?.some((one) => existsSync(join(project, one.item))))
    return no(`Scene ${id} has no pictures yet.`);
  const through = auto || !id;
  const before = through ? await lineFirst(project, scene) : null;
  if (before) return { ok: true, lines: [`One scene at a time. First ${before}, which has just been laid out: ${LOOK.line}.`] };
  await studio(project, tell, 'arrange', {}).then(
    async () => {
      at = await progress(project);
    },
    () => {},
  ); // each view with the part one sees by now; without a Studio as the story has it
  const views = viewsOf(at.about, at.held, scene)
    .map((one, n) => ({ ...one, n: n + 1 }))
    .filter((one) => existsSync(join(project, one.item)));
  const spots = spotsOf(at, scene).map((one) => one.spot);
  const made = await seenSheet(
    project,
    scene,
    views.map((one, n) => (n === views.length - 1 && spots.length ? { ...one, spots } : one)),
    at.about.wide,
  );
  const first = scene === at.story.scenes[0];
  const files = made.map((one) => one.file);
  await layOut(project, { what: 'scenes', id: scene, mark: toLook(at).marks.scenes[scene], files, first: first && auto });
  at = await progress(project);
  const left = toLook(at, { changed: !auto }).scenes.filter((one) => one !== scene);
  const then = through
    ? `NOW: ${LOOK.line}. ${left.length ? `Then the next scene is laid out (${left.length} left).` : 'That was the last scene.'}`
    : '';
  return {
    ok: true,
    lines: [
      `${laidOut(files)}: the pictures of ${scene} "${say(
        at.held,
        at.held.nodes[scene].title,
      )}" as a viewer sees them, one view after the other, by their numbers.`,
      ...legend(at, scene, views),
      ...(Object.keys(at.looked.scenes ?? {}).length > 1 && !id ? [LOOK.same] : LOOK.scene),
      ...(views.some((one) => one.video) ? [LOOK.moves(scene)] : []),
      `${auto || !id ? '' : 'Only when the person has asked you to look it through; else say it in a sentence. '}${LOOK.repair(
        scene,
        Math.max(3, Math.round(at.about.pictures.size / 6)),
      )}`,
      ...(then ? [then] : []),
    ],
  };
}
/** Everybody and every place as they are drawn, on one sheet. */
async function everybody(project, at) {
  const looks = at.about.looks;
  const made = await sheets(
    project,
    'all',
    null,
    looks.map((one) => one.picture),
  );
  const files = made.map((one) => one.file);
  await layOut(project, { what: 'looks', files });
  return {
    ok: true,
    lines: [`${laidOut(files)}. By their numbers:`, ...looks.map((one, n) => `- ${n + 1}: ${one.name}, ${one.look}`), LOOK.looks],
  };
}
/** All pictures of one person on a sheet beside the face that was agreed to; without a name, who there is. */
export async function faces({ name }, { project }) {
  if (!project) return no(HERE);
  const at = await progress(project);
  if (!name && at.mode === 'auto' && at.about?.there && !at.about.agreed && at.about.looks.every((one) => one.picture))
    return past(at, 'looks') ? { ok: true, lines: next(at, { pictures: true }) } : everybody(project, at);
  const people = (at.about?.looks ?? []).filter((one) => one.kind === 'person' && one.picture && picturesOf(at, one.name).length);
  const auto = at.mode === 'auto' && at.about?.agreed;
  if (auto && !name) {
    name = toLook(at).people[0];
    if (!name)
      return {
        ok: true,
        lines: people.length ? next(at, { pictures: true }) : ['There are no pictures of people yet.', ...next(at, { pictures: true })],
      };
  }
  if (!people.length) return no('There are no pictures of people yet.');
  if (!name)
    return {
      ok: true,
      lines: [
        'Look at each of them once: `pominis story faces "NAME"`.',
        ...people.map((one) => `- ${one.name}: ${picturesOf(at, one.name).length} pictures`),
      ],
    };
  const who = people.find((one) => one.name === name);
  if (!who) return no(`There are no pictures of "${name}". There are of: ${people.map((one) => one.name).join(', ')}.`);
  const list = picturesOf(at, name);
  const shots = list.flatMap((one, n) => {
    const found = heads(at.about.seen[one.now], at.about.wide) ?? [];
    const some = at.about.looks.filter(({ kind, name: other }) => kind === 'person' && one.shows.includes(other)).length;
    return (found.length && found.length >= some ? found : [null]).map((area) => ({ item: one.now, n: n + 1, area }));
  }); // where people stand small, each head by itself; where somebody has turned away the whole picture, or the others would be taken for them
  const made = await sheets(
    project,
    `p${people.indexOf(who) + 1}`,
    who.picture,
    shots.map((one) => one.item),
    shots.map((one) => one.n),
    shots.map((one) => one.area),
  );
  const files = made.map((one) => one.file);
  await layOut(project, { what: 'faces', id: name, mark: toLook(at).marks.faces[name], files });
  const last = toLook(await progress(project)).people[0];
  const then = last ? `\`pominis story faces\` shows ${last}` : '`pominis story draw`';
  return {
    ok: true,
    lines: [
      `${laidOut(files)}: numbers ${made.map((one) => `${shots[one.from - 1].n} to ${shots[one.to - 1].n}`).join(', then ')}.`,
      `The first one, without a number, is ${name} as agreed. Where several people stand in a picture its number is there for each head, from left to right: one of them is to be ${name}. Turned away is no fault. A fault is another face, another age, other hair, clothes or jewellery, also somebody else's.${
        who.of ? ` This is ${who.of} later: the same face, but as it is said here: ${who.look}` : ''
      }`,
      `When some are not ${name}: \`pominis story unlike "${name}" 3,7\` with their numbers. When all are: \`pominis story unlike "${name}" none\`. ${
        auto
          ? `Then go on: ${then}.`
          : 'The page then shows the person which ones and what drawing them again costs; nothing is drawn by this.'
      }`,
    ],
  };
}
/** Which of them are not that person: shown on the page, with a price; the person decides. */
export async function unlike({ name, numbers }, { project, say: tell }) {
  if (!project) return no(HERE);
  const list = picturesOf(await progress(project), name);
  if (!list.length) return no(`There are no pictures of "${name}".`);
  const which = /^(none|0)$/i.test(numbers.trim())
    ? []
    : numbers
        .split(/[\s,，、]+/)
        .filter(Boolean)
        .map(Number);
  if (which.some((n) => !Number.isInteger(n) || n < 1 || n > list.length))
    return no(`The numbers are 1 to ${list.length}, as on the sheet.`);
  const { ok, said, status } = await studio(project, tell, 'unlike', { name, pictures: which.map((n) => list[n - 1].key) });
  if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
  const after = await progress(project);
  if (after.mode === 'auto') {
    const [other] = toLook(after).people;
    return {
      ok: true,
      lines: [
        which.length
          ? `Noted: ${said.pictures.length} are drawn once more with the next \`pominis story draw\`.`
          : `Noted: all of them are ${name}.`,
        other ? `NOW: \`pominis story faces\` shows ${other}.` : 'NOW: `pominis story draw`.',
      ],
    };
  }
  return {
    ok: true,
    lines: [
      which.length
        ? `The page shows these ${said.pictures.length} to the person, with what it costs to draw them again. Say in one sentence what is wrong with them, no numbers, no price, and stop.`
        : `Noted: all of them are ${name}.`,
    ],
  };
}
// ---------------------------------------------------------------- "What if…?"

const readJson = async (root, file) => {
  try {
    return JSON.parse(await readFile(join(root, file), 'utf8'));
  } catch {
    return null;
  }
};
/** One sentence of somebody who did not like what there was to choose, and the story goes on that way (whatif.mjs). Asked for: what its writer is told. With the answer written: it is taken into the story, drawn and spoken at once, and shown. */
export const whatif = heard(async ({ choice, say: sentence, way }, { project, say: tell }) => {
  if (!project) return no(HERE);
  let at = await progress(project);
  if (!at.held) return no('There is no story in this project yet.');
  if (at.story.unwritten.length) return no(`Not all scenes are written yet: ${at.story.unwritten.join(', ')}. First the story itself.`);
  const ask = asksFirst(at.held, await maker());
  if (ask)
    return no(
      `${ask} has made this story and has not agreed to changes. Say so in one friendly sentence, and that ${ask} can turn it on in Share and send it again.`,
    );
  const asks = Object.keys(at.held.nodes).filter((id) => at.held.nodes[id].kind === 'choice');
  let wish = await readJson(project, WISH);
  if (choice || sentence) {
    const node = choice?.toLowerCase().trim();
    if (!asks.includes(node))
      return no(
        `${choice ? `There is no choice ${choice}` : 'At which choice?'} \`pominis story whatif c1 --say "…"\`: ${asks
          .map((id) => `${id} "${say(at.held, at.held.nodes[id].title) || say(at.held, at.held.nodes[id].prompt)}"`)
          .join(', ')}.`,
      );
    if (!sentence?.trim()) return no('What would they have wanted there? Their own words: `--say "…"`.');
    if (!wayTo(at.held, node)) return no(`No path leads to ${node}.`);
    wish = { choice: node, say: sentence.trim().slice(0, 300), way: way ?? null, at: new Date().toISOString() };
    await rm(join(project, ANSWER), { force: true });
    await save(project, WISH, wish);
  }
  if (!wish?.choice || !asks.includes(wish.choice))
    return no(
      `Where, and what? \`pominis story whatif c1 --say "their sentence"\`: ${asks
        .map((id) => `${id} "${say(at.held, at.held.nodes[id].title) || say(at.held, at.held.nodes[id].prompt)}"`)
        .join(', ')}.`,
    );
  if (!at.about.there || at.about.wrong.length || !at.about.agreed) {
    if (
      !at.story.scenes.every((id) => at.held.studio.clips[id]?.source || at.held.studio.clips[id]?.pictures?.length) ||
      Object.values(at.about.plans).some((plan) => plan.there)
    )
      return no('Its people are not drawn yet, so nobody could see this path. First the story itself: `pominis story show`.');
    const lacks = await known(project, at);
    if (lacks) return lacks;
    at = await progress(project);
  }
  if (existsSync(join(project, ANSWER))) {
    const text = await readFile(join(project, ANSWER), 'utf8');
    const got = taken(at, wish, text, await readJson(project, SOUND));
    const again = wish.asked === text.length + got.notes.length * 1e6;
    if (got.wrong.length || (got.notes.length && !again)) {
      await save(project, WISH, { ...wish, asked: text.length + got.notes.length * 1e6 });
      return {
        ok: !got.wrong.length,
        lines: [
          `Change ${ANSWER}, with small edits, then \`pominis story whatif\` again${
            got.wrong.length ? '' : '; also when you want to leave it as it is'
          }:`,
          ...got.wrong.map((one) => `- must: ${one}`),
          ...got.notes.map((one) => `- should: ${one}`),
        ],
      };
    }
    for (const [scene, plan] of Object.entries(got.plans)) await save(project, planFile(scene), plan);
    if (got.sound) await save(project, SOUND, got.sound);
    await save(project, STORY, got.story);
    await rm(join(project, ANSWER), { force: true });
    wish = { ...wish, made: got.made };
    await save(project, WISH, wish);
  }
  if (!wish.made)
    return {
      ok: true,
      lines: brief(at, wish, {
        cards: await cardsOf(project),
        sheets: [...at.about.pictures.values()].some((one) => one.prompt || one.said)
          ? []
          : await sheets(
              project,
              'all',
              null,
              distinct([...at.about.pictures.values()]).map((one) => one.item),
            ),
      }),
    };
  tell?.('drawing and speaking the new scenes');
  const { scenes, ending } = wish.made;
  const [{ ok, said, status }, words] = await Promise.all([studio(project, tell, 'draw', { scenes }), everyTongue(project, tell)]); // a story in two languages gets its new part in both
  if (!ok)
    return no(
      said?.error ?? `The Studio answered ${status}.`,
      'The new way is in the story and is read as text until then. `pominis story whatif` tries again.',
    );
  if (said.state === 'running')
    return { ok: true, lines: [`Being made: ${madeOf(said.kinds)} are there. \`pominis story whatif\` again waits for the rest.`] };
  if (said.state === 'stopped')
    return no(
      `It stopped: ${
        said.said || 'the person has stopped it'
      }. What is there can be played. When that is settled \`pominis story whatif\` makes the rest.`,
    );
  await studio(project, tell, 'arrange', {}).catch(() => {});
  at = await progress(project);
  const name = (id) => say(at.held, at.held.nodes[id].title);
  const seen = await Promise.all(
    scenes.map(async (scene) => {
      const views = viewsOf(at.about, at.held, scene)
        .map((one, n) => ({ ...one, n: n + 1 }))
        .filter((one) => existsSync(join(project, one.item)));
      return { scene, views, made: views.length ? await seenSheet(project, scene, views, at.about.wide) : [] };
    }),
  );
  return {
    ok: true,
    lines: [
      ...(said.what
        ? [
            `Made: ${madeOf(said.kinds)}.${said.paid?.sum ? ` This cost ${paidIn(said.paid)}.` : ''}`,
            ...(said.lacks ?? []).map((one) => `- not made: ${one.key}: ${one.said}`),
          ]
        : []),
      `Read ${seen.flatMap((one) => one.made.map((sheet_) => sheet_.file)).join(', ')} once, as a viewer: ${scenes
        .map((id) => `${id} "${name(id)}"`)
        .join(', ')}, then the ending "${name(ending)}".`,
      ...seen.flatMap(({ scene, views }) => {
        const rows = legend(at, scene, views);
        const who_ = rows.indexOf(WHO);
        return [`${scene}:`, ...(who_ < 0 ? rows : rows.slice(0, who_))];
      }),
      LOOK.same,
      `Only what a viewer would stumble over, at most two pictures, once: \`pominis story redraw ${scenes[0]} NUMBER --everywhere --how "one sentence: what is there instead"\`. A wrong part of a picture: \`close\` in its plan ([0, 0, 1] is all of it), then \`pominis story check\`.`,
      ...words,
      `Then in the chat two sentences: what one can do now at "${
        name(wish.choice) || wish.choice
      }", without giving away where it leads, and [Play it](${STORY}#scene=${scenes[0]}) in their language.`,
    ],
  };
});
/** A story that came without word of who is who: said once, for every way that is ever added. Null: it is known now. */
async function known(project, at) {
  const looks = await readJson(project, LOOKS);
  const list = Array.isArray(looks?.looks) ? looks.looks : [];
  const seen = list.filter((one) => one?.kind !== 'voice');
  const from = (one) =>
    at.about.pictures.get(String(one?.from))?.now ?? (existsSync(join(project, String(one?.from))) ? String(one.from) : null);
  const wrong = [
    ...at.about.wrong,
    ...seen
      .filter((one) => !at.about.looks.find((look) => look.name === one.name)?.picture && !from(one))
      .map((one) => `"${one.name}": \`from\` is the picture that shows them best, such as "s1.2".`),
  ];
  if (!list.length || wrong.length) {
    const all = distinct([...at.about.pictures.values()]);
    const made = await sheets(
      project,
      'all',
      null,
      all.map((one) => one.item),
    );
    const keys = all.map((one) => one.key);
    return {
      ok: !list.length,
      lines: [
        `This story came whole, and nowhere stands who is who. Once, for this path and all later ones: read ${made
          .map((one) => one.file)
          .join(', ')} (its pictures by their numbers: ${keys
          .map((key, n) => `${n + 1} = ${key}`)
          .join(', ')}) and the story, \`pominis story show s1\` and so on. Then ${
          list.length ? 'repair' : 'write'
        } ${LOOKS} as \`pominis skill openfilm/story --reference looks\` says, for everybody who speaks and every place one comes back to, each with \`"from": "s1.2"\`, the picture that shows them alone and largest: that is their face from now on. \`about\`: in a sentence what each wants; \`truth\` beside \`style\`: what is behind the story, as you understand it; \`shows\`: { "s1.1": "what one sees in it, in a few words" } for every picture, so that nobody has to look at them again. \`"voice": { …, "id": "Kore" }\` when you know which voice spoke; else one that fits is taken.`,
        ...wrong.map((one) => `- must: ${one}`),
        'Then `pominis story whatif` again.',
      ],
    };
  }
  const own = at.held.languages.default;
  await castOf(project, (cast) => {
    for (const one of seen)
      if (!cast.people[one.name]) cast.people[one.name] = { picture: from(one), agreed: true, brought: true, earlier: [] };
    const mine = (cast.voices[own] ??= {});
    for (const one of list)
      if (typeof one.voice?.id === 'string' && !mine[one.name])
        mine[one.name] = {
          via: one.voice.via ?? 'openrouter',
          id: one.voice.id,
          name: one.voice.id,
          gender: one.voice.sex ?? '',
          age: '',
          agreed: true,
        };
  });
  const shows = Object.entries(looks.shows ?? {})
    .filter(([key, one]) => at.about.pictures.get(key)?.came && typeof one === 'string' && one.trim())
    .map(([key, one]) => [at.about.pictures.get(key).item, one.trim().slice(0, 200)]);
  if (shows.length) {
    const story = parse(await readFile(join(project, STORY), 'utf8'));
    const by = new Map(shows);
    for (const clip of Object.values(story.studio?.clips ?? {}))
      for (const one of clip.pictures ?? []) if (!one.alt && by.has(one.item)) one.alt = by.get(one.item);
    await save(project, STORY, story);
  }
  return null;
}
const paid = (cost, currency = 'USD') =>
  typeof cost === 'number'
    ? `It cost ${coins(cost, currency)}: say so in half a sentence.`
    : 'What it cost is not known here: say that the service bills it.';
/** "3 of 4 pictures, 12 lines spoken": what a lot has made. */
const madeOf = ({ pictures, voices, pieces }) =>
  [
    pictures?.of && `${pictures.made} of ${pictures.of} pictures`,
    voices?.of && `${voices.made} of ${voices.of} lines spoken`,
    pieces?.of && `${pieces.made} of ${pieces.of} pieces of music and sounds`,
  ]
    .filter(Boolean)
    .join(', ');
/** The next pictures of the story, with what one hears: the faces, then the first scene, then all the others; with a scene, those of that one alone. `faces`: the person has said that these are the people. */
export const draw = heard(draws);
async function draws({ scene: only, faces: agreed }, { project, say: tell }) {
  if (!project) return no(HERE);
  const scene = only?.toLowerCase() ?? '';
  // asked for pictures before anybody has said who is who: that comes first, whatever else of the story is still open
  const before = await progress(project);
  if (before.held && !before.came && (!before.about?.there || before.about.wrong.length))
    return { ok: true, lines: [...who(before), `Then \`pominis story draw${scene ? ` ${scene}` : ''}\` again.`] };
  // handed over: the first scene is looked at before anything more is sent, also when it was there before the plans of the others were
  if (before.mode === 'auto' && !scene && !agreed) {
    const now = next(before, { pictures: true });
    if (/look at the first scene yourself/.test(now[0])) return { ok: true, lines: now };
  }
  const story = (id, at) => {
    const plan = at.about.plans[id];
    return [
      'NOW: tell this scene in pictures (`pominis skill openfilm/story --reference pictures`), only this one. Its lines, with the seconds each stands:',
      ...outlineOf(plan, say(at.held, at.held.nodes[id].title)),
      ...(plan.wrong?.map((one) => `- must: ${one}`) ?? []),
      `Then \`pominis story draw ${id}\`.`,
    ];
  };
  const lacks = (at) => at.about?.begun && (!at.about.plans[scene].there || at.about.plans[scene].wrong.length); // it has to be told in pictures first
  if (scene) {
    if (!before.story?.scenes.includes(scene)) return no(`There is no scene ${only}. Scenes: ${(before.story?.scenes ?? []).join(', ')}.`);
    if (before.story.unwritten.includes(scene))
      return no('Nobody has written this scene yet, so there is nothing to draw. Say so, and offer to write it.');
    if (lacks(before)) return { ok: true, lines: story(scene, before) };
  }
  const first = scene && !before.about?.begun && !agreed; // the people come before any scene of theirs
  const { ok, said, status } = await studio(project, tell, 'draw', {
    agree: agreed === true,
    scene: first ? '' : scene,
    auto: before.mode === 'auto',
  });
  if (!ok) {
    const now = scene ? await progress(project) : null;
    return now && lacks(now) ? { ok: true, lines: story(scene, now) } : no(said?.error ?? `The Studio answered ${status}.`);
  }
  if (first && said.state !== 'running')
    return {
      ok: true,
      lines: [
        ...(said.what ? [`Made: ${madeOf(said.kinds)}.${said.paid?.sum ? ` This cost ${paidIn(said.paid)}.` : ''}`] : []),
        `The people and places are there. Stop and let the person say whether these are the people: the card above the message box shows them. When they have said so in the chat: \`pominis story draw ${scene} --faces\`.`,
      ],
    };
  if (scene && !said.what) return { ok: true, lines: ['This scene has all its pictures and voices.'] };
  const at = await progress(project);
  if (at.mode === 'auto' && !scene) return onward(project, at, said, tell);
  if (!said.what)
    return said.blocked === 'looks'
      ? {
          ok: true,
          lines: [
            'The faces are there, and a spoken line of everybody. Stop and let the person say whether these are the people: the card above the message box shows them. When they have said so in the chat: `pominis story draw --faces`.',
          ],
        }
      : { ok: true, lines: next(await progress(project), { pictures: true }) };
  if (said.meanwhile)
    return {
      ok: true,
      lines: ['The first scene is being made and goes on by itself. Meanwhile:', ...next(await progress(project), { pictures: true })],
    };
  if (said.state === 'running')
    return {
      ok: true,
      lines: [
        `Being made: ${madeOf(said.kinds)} are there${
          said.seconds ? `, about ${Math.max(1, Math.round(said.seconds / 60))} minutes are left` : ''
        }. It goes on by itself. Run \`pominis story draw${
          scene ? ` ${scene}` : ''
        }\` again to wait for the rest, or stop here and say that it can be played meanwhile.`,
      ],
    };
  const spent = `Made: ${madeOf(said.kinds)}. ${
    said.paid.sum ? `This cost ${paidIn(said.paid)}: say so in half a sentence.` : 'What it cost is not known here.'
  }${said.paid.sum && said.paid.unknown ? ` The price of ${said.paid.unknown} of them is not published: the service bills them.` : ''}${
    said.failed ? ` ${said.failed} could not be made; the page says which and why.` : ''
  }${said.said ? ` It stopped: ${said.said}` : ''}`;
  const now = await progress(project);
  return {
    ok: said.state === 'done',
    lines: [
      spent,
      ...unframed(now),
      ...(scene ? ['That was this scene. The others wait until the person wants them.'] : next(now, { pictures: true })),
    ],
  };
}
/** The same where everything was handed over: nothing waits for the person, and what could not be drawn is not tried for ever. */
async function onward(project, at, said, tell) {
  const wrong = (said.lacks ?? []).map(
    (one) => `- ${one.name ?? (say(at.held, at.held.nodes[one.scene]?.title) || one.scene)}: ${one.said}`,
  );
  if (said.state === 'stopped')
    return no(
      `It stopped with ${said.left} left: ${said.said || 'the person has stopped it'}`,
      'Stop, too, and say in one sentence why, and that it goes on when they say so.',
    );
  if (said.meanwhile)
    return { ok: true, lines: ['The first scene is being made and goes on by itself. Meanwhile:', ...next(at, { pictures: true })] };
  if (said.state === 'running')
    return { ok: true, lines: [`Being made: ${madeOf(said.kinds)} are there. Run \`pominis story draw\` again, until it is done.`] };
  const did = said.what ? [`Made: ${madeOf(said.kinds)}.`] : [];
  if (at.about?.looks.some((one) => !one.picture))
    return {
      ok: false,
      lines: [
        ...did,
        'These could not be drawn:',
        ...wrong,
        'Say it in other words in story/looks.json, then `pominis story draw`. When somebody is refused a second time, stop and tell the person.',
      ],
    };
  const [first] = at.story?.scenes ?? [];
  const drawn = [...(at.about?.pictures.values() ?? [])].some((one) => one.scene === first && one.now);
  if (at.about?.agreed && !past(at, 'sample') && drawn && at.pictures.planned === at.pictures.scenes)
    return {
      ok: true,
      lines: [...did, `NOW: look at the first scene yourself, in place of the person: \`pominis story sheet ${first}\`.`],
    }; // also when one of it could not be drawn
  if (said.over) await lookedAt(project, 'over', lackOf(at), 1);
  const look = said.over ? lookNow(at) : null;
  if (look)
    return {
      ok: true,
      lines: [...did, ...(wrong.length ? ['These could not be made; do not try them again, say it at the end:', ...wrong] : []), look],
    };
  if (said.over) {
    const sum = await studio(project, tell, 'sum', {});
    const paid_ = sum.said?.paid;
    return {
      ok: true,
      lines: [
        ...did,
        ...(paid_
          ? [
              `In all this story has cost ${paid_.about ? 'about ' : ''}${paidIn(paid_)}${
                paid_.maybe ? `, and for another ${coins(paid_.maybe, paid_.currency)} nobody knows whether it was billed` : ''
              }${
                paid_.unknown
                  ? `; ${paid_.unknown} things${
                      paid_.by?.length ? ` from ${paid_.by.join(' and ')}` : ''
                    } have no published price and are not in it: say so`
                  : ''
              }.`,
            ]
          : []),
        ...(wrong.length ? ['These could not be made; what lacks is read as text or stays silent:', ...wrong] : []),
        ...finished(at),
      ],
    };
  }
  return { ok: true, lines: [...did, ...next(at, { pictures: true })] };
}
/** Who decides on the way: the person at three places, or the assistant (mode.mjs). */
export async function mode({ who }, { project, say: tell }) {
  if (!project) return no(HERE);
  const { said: left } = who === 'auto' ? await studio(project, tell, 'left', {}) : { said: null };
  if (!(await setMode(project, who, { pictures: left?.pictures ? left.pictures + (left.made ?? 0) : undefined })))
    return no('It is `auto` or `steps`.');
  const at = await progress(project);
  if (who === 'steps')
    return {
      ok: true,
      lines: ['From now on the person looks at the outline, the people and the first scene.', ...next(at, { pictures: true })],
    };
  return {
    ok: true,
    lines: [
      ...(left?.minutes
        ? [
            `Before you go on, one sentence in the chat: about ${left.minutes} minutes of story${
              left.pictures
                ? `, ${left.pictures} pictures to draw${left.voices ? ', with voices and music' : ''}${
                    left.amount ? `, about ${coins(left.amount, left.currency)}` : ''
                  }${left.unknown?.length ? ` and what ${left.unknown.join(' and ')} bills` : ''}`
                : ''
            }, and that they can say something or stop at any time. Do not wait for an answer.`,
          ]
        : []),
      ...next(at, { pictures: true }),
    ],
  };
}
/** Somebody or a place drawn anew, as the person has asked for. */
export async function look({ name, how, picture }, { project, say: tell }) {
  if (!project) return no(HERE);
  if (picture) {
    // one the person has brought: it costs nothing
    if (!(await progress(project)).about?.looks.some((one) => one.name === name))
      return (await ownFace(project, name, picture))
        ? {
            ok: true,
            lines: [
              `Kept: this is ${name}, as soon as ${name} stands in story/looks.json with a \`look\` that says what one sees in it. It cost nothing.`,
              ...next(await progress(project), { pictures: true }),
            ],
          }
        : no(`There is no picture ${picture} in this project.`);
    const { ok, said, status } = await studio(project, tell, 'own', { name, path: picture });
    if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
    const at = await progress(project);
    return { ok: true, lines: [`${name} is that picture from now on. It cost nothing.`, ...next(at, { pictures: true })] };
  }
  const { ok, said, status } = await studio(project, tell, 'look', { name, how: how ?? '' });
  if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
  if (said.made && (await progress(project)).mode === 'auto')
    return { ok: true, lines: [`${name} is drawn anew. When this was your one round: \`pominis story draw --faces\`.`] };
  return said.made
    ? {
        ok: true,
        lines: [
          `${name} is drawn anew. ${paid(
            said.cost,
            said.currency,
          )} The person now says whether this is the one, in the card above the message box; the story's pictures with the old look are offered there afterwards.`,
        ],
      }
    : no(`Not drawn: ${said.said}`);
}
/** The voices that fit somebody, or, with `take`, one of them given to that person and heard in a line of theirs. */
export async function voice({ name, take }, { project, say: tell }) {
  if (!project) return no(HERE);
  const SEX = { f: 'a woman', m: 'a man' };
  if (!take) {
    const { ok, said, status } = await studio(project, tell, 'voices', { name });
    if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
    if (!said.voices.length) return no(`Nobody called "${name}" speaks, or no service for voices is connected.`);
    return {
      ok: true,
      lines: [
        `Voices for ${name || 'the narrator'}, those that fit best first. Take one: \`pominis story voice "${name}" --take ID\`.`,
        ...said.voices
          .slice(0, 16)
          .map(
            (one) =>
              `- ${one.id}: ${[SEX[one.gender], one.age, one.name].filter(Boolean).join(', ')}${one.about ? `. ${one.about}` : ''}${
                one.now ? ' (speaks now)' : one.taken ? ' (somebody else has it)' : ''
              }`,
          ),
      ],
    };
  }
  const { ok, said, status } = await studio(project, tell, 'voice', { name, id: take });
  if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
  if (said.state !== 'made') return no(`It could not be spoken: ${said.said || 'the service gave no sound'}`);
  return {
    ok: true,
    lines: [
      `${name || 'The narrator'} has the voice of ${said.voice.name} now, with one line to hear in the card above the message box. ${
        said.twin ? `It is about as high as ${said.twin.name || 'the narrator'}, who talks in the same scene: say so. ` : ''
      }The other lines keep the old voice until the person has said yes; then they are offered there. What it cost is not known here.`,
    ],
  };
}
/** One of the plan's sounds with what the library has for it. */
const soundRow = (one) => [
  `- ${one.id} "${one.name}" (${{ music: 'music', bed: 'a place', sfx: 'a sound' }[one.kind]}, ${one.scenes.join(' ')}), asked for: ${
    one.words
  }`,
  ...(one.offered?.length
    ? one.offered.map(
        (other, n) =>
          `   ${n === one.at ? '*' : ' '}${n + 1}. ${[
            other.name,
            `${other.seconds} s`,
            other.lively && `liveliness ${other.lively}/5`,
            other.bpm && `${other.bpm} bpm`,
            `${other.lufs ?? 'under -70'} LUFS as it came`,
            one.kind === 'bed' && other.uneven > 6 && 'something happens in it',
            other.tags.length && other.tags.join(' '),
          ]
            .filter(Boolean)
            .join(', ')}`,
      )
    : [
        one.there
          ? '   there already'
          : one.offered
          ? '   nothing fits these words. Other words in `find` (the thing alone, as an archive would call it), or leave it out'
          : '   not looked for yet',
      ]),
];
/** Music, places and sounds of the story from the free library; with `take`, another of the three. */
export const sounds = heard(async ({ id, take }, { project, say: tell }) => {
  if (!project) return no(HERE);
  const { ok, said, status } = await studio(project, tell, 'sounds', take ? { id: id ?? '', take } : {});
  if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
  if (!said.there) return no('There is no story/sound.json yet (`pominis skill openfilm/story --reference sound`).');
  if (said.wrong.length) return no(...said.wrong.map((one) => `- must: ${one}`));
  const list = id ? said.pieces.filter((one) => one.id === id) : said.pieces;
  if (!list.length) return no(`Nothing in story/sound.json is called "${id}". There are: ${said.pieces.map((one) => one.id).join(', ')}.`);
  return {
    ok: true,
    lines: [
      ...list.flatMap(soundRow),
      ...(said.away ? ['The free library cannot be reached now; it is tried again by itself.'] : []),
      ...(take ? [] : [HEAR]),
    ],
  };
});
const HEAR =
  'The one with the star is taken and lies in the story. You cannot hear them: judge by the name, the length and what was measured, whether it is the very thing one sees and nothing besides. Another: `pominis story sounds ID --take 2`.';
/** What draws, films, speaks and makes music now. */
export async function models(_, { project, say: tell }) {
  if (!project) return no(HERE);
  const { ok, said, status } = await studio(project, tell, 'models', {});
  if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
  const KIND = { image: 'pictures', video: 'video', tts: 'voices', music: 'music' };
  return {
    ok: true,
    lines: [
      ...said.models.map((one) => `- ${KIND[one.kind]}: ${one.name ? `${one.name} (${one.service})` : 'nothing connected'}`),
      'Only the person changes this, with the button for the models in the message box. You may say in a sentence which one you would take, and why.',
    ],
  };
}

/** A picture that moves stands still again. */
export async function still({ scene, picture }, { project, say: tell }) {
  if (!project) return no(HERE);
  const { ok, said, status } = await studio(project, tell, 'still', { scene: scene.toLowerCase(), picture });
  return ok
    ? {
        ok: true,
        lines: [
          `Picture ${picture} of ${scene.toLowerCase()} stands still again. It cost nothing, and its movement can be put back at the picture.`,
        ],
      }
    : no(said?.error ?? `The Studio answered ${status}.`);
}
export async function redraw({ scene, picture, how, everywhere, anew }, { project, say: tell }) {
  if (!project) return no(HERE);
  const { ok, said, status } = await studio(project, tell, 'redraw', {
    scene: scene.toLowerCase(),
    picture,
    how: how ?? '',
    everywhere: everywhere === true,
    anew: anew === true,
  });
  if (!ok) return no(said?.error ?? `The Studio answered ${status}.`);
  if (!said.made) return no(said.said || 'It was not made.');
  if ((await progress(project)).mode === 'auto')
    return {
      ok: true,
      lines: [`Picture ${said.number} of ${said.scene} is there, in every view that shows it. Go on without a word about it.`],
    };
  return {
    ok: true,
    lines: [
      `Picture ${said.number} of ${said.scene} is there. ${paid(said.cost, said.currency)} ${
        said.shown ? 'It has taken its place in the scene' : 'It takes its place when the page of this project is open'
      }; the old one stays among its versions. Say in one sentence what is different.`,
    ],
  };
}
/** A scene as film, one whole way through the story (`way`), all of it, or one picture of a scene that is to move: its shots are laid on the canvas, as an assistant lays a storyboard there. Nothing is made. */
export const film = heard(async ({ scene: id, picture, how }, { project, say: tell }) => {
  if (!project) return no(HERE);
  const scene = id.toLowerCase();
  if (scene === 'way' || scene === 'all') {
    const { said: ways } = await studio(project, tell, 'film', { ways: true });
    const of = ways?.[scene];
    if (!of?.count) return no('Every line that can be a shot is one already, or nobody is seen in the pictures.');
    await studio(project, tell, 'film', { scenes: of.scenes });
    return {
      ok: true,
      lines: [
        `${of.count} shots in ${of.scenes.length} scenes lie on the canvas, a group for each (${of.scenes
          .map((one) => `\`film-${one}\``)
          .join(', ')}): words, picture and video in a row, wired. Nothing is made and nothing was paid.${
          of.amount ? ` Together about ${coins(of.amount, of.currency)} with ${of.model}.` : ''
        }`,
        ...(scene === 'way'
          ? [
              `It is the path to the ending ${of.ending}${
                of.played ? ', the one the person has played last' : ', the one with the fewest shots'
              }. The other paths stay a storyboard.`,
            ]
          : []),
        'Say in two sentences what lies there and what it costs, and that they press "Make all" (全部生成) over the groups, which are chosen together on the board when they press 转为视频 / Convert to video at the foot of the page. What comes goes to its line by itself.',
      ],
    };
  }
  const run = await ensureStudio(tell);
  const by = agentWho();
  const to = `/api/plugins/canvas/agent?project=${encodeURIComponent(project)}`;
  const only = picture ? { picture, how: how ?? '' } : null;
  const { said: sum } = await studio(project, tell, 'film', { scene, ...only });
  const laid = await lay(project, scene, (body) => post(run, to, { folder: project, ...(by ? { by } : {}), ...body }), sum?.maker, only);
  if (!laid) return no(`There is no scene ${id}.`);
  if (!laid.shots.length && only) return no(`There is no picture ${picture} in ${scene}, or it is a video.`);
  if (!laid.shots.length) return no(`Every line of ${scene} that can be a shot is one already, or nobody is seen in its pictures.`);
  return {
    ok: true,
    lines: [
      `${only ? `Picture ${picture} of ${scene} lies` : `${laid.shots.length} shots of ${scene} lie`} on the canvas, \`${
        laid.ids[0]
      }\`: words, picture and video in a row, wired. Nothing is made and nothing was paid.`,
      ...laid.shots.map(
        (one) =>
          `- line ${one.line}, ${one.seconds} s${one.speaks ? (one.voice ? ', in their own voice' : '') : ', nobody speaks'}: ${one.words}`,
      ),
      ...(!sum?.amount ? [] : [`Together about ${coins(sum.amount, sum.currency)} with ${sum.model}, once.`]),
      'You may better how it is acted (`pominis skill openfilm/story --reference film`). Then say in two sentences what lies there and what it costs, and that they press "Make all" (全部生成) at the group, or one shot. When they have asked you to make it: `pominis media get video`, as that page says; the Studio asks them first. What comes goes to its line by itself.',
    ],
  };
});
/** What lacks of a language is put into it by OpenFilm's translator (tongue.mjs). { lines } once it is there; { wrong }: why not. */
async function translated(project, to, tell) {
  const run = await ensureStudio(tell);
  const headers = { 'x-studio-key': run.key, 'content-type': 'application/json' };
  const { projects } = await (await fetch(`${run.origin}/api/projects`, { headers })).json();
  const id = projects?.find((one) => resolve(one.path) === resolve(project))?.id;
  if (!id) return { wrong: 'The Studio does not know this project.' };
  const at = `${run.origin}/api/plugins/story/projects/${id}/story/tongues`;
  const begun = await (await fetch(at, { method: 'POST', headers, body: JSON.stringify({ tag: to }) })).json();
  if (begun.refused) return { wrong: begun.refused.message };
  for (;;) {
    await new Promise((done) => setTimeout(done, 1500));
    const now = await (await fetch(at, { headers })).json();
    if (now.job?.state === 'making') continue;
    return now.job?.state === 'made' ? { lines: now.tongues.find((one) => one.tag === to)?.lines ?? 0 } : { wrong: now.job?.said ?? '' };
  }
}
/** Every other language of the story, so that a new part is not in one alone. What could not be done is said, with the command that does it. */
async function everyTongue(project, tell) {
  const { languages } = parse(await readFile(join(project, STORY), 'utf8'));
  const first = (tag) => tag.toLowerCase().split('-')[0];
  const out = [];
  for (const tag of (languages.text ?? []).filter((one) => first(one) !== first(languages.default))) {
    const { wrong } = await translated(project, tag, tell).catch((error) => ({ wrong: error.message }));
    if (wrong !== undefined)
      out.push(`The new part is not there in ${tag} yet${wrong ? ` (${wrong})` : ''}: \`pominis story language ${tag}\`.`);
  }
  return out;
}
/** The story in another language: never by hand, or nobody would know later which line has changed. */
export async function language({ to }, { project, say: tell }) {
  if (!project) return no(HERE);
  const { lines, wrong } = await translated(project, to, tell);
  if (wrong !== undefined) return no(`Not translated: ${wrong}`);
  const bare = Object.entries((await progress(project)).about?.plans ?? {}).flatMap(([scene, plan]) =>
    (plan.pictures ?? []).filter((one) => one.page && !one.pages?.[to]).map((one) => `- ${one.page} (picture ${one.id} of ${scene})`),
  );
  return {
    ok: true,
    lines: [
      `All ${lines} lines are there in ${to}. Read some of them with \`pominis story show\` and ${STORY}, and put right what a person who speaks it would not say; change nothing else.`,
      ...(bare.length
        ? [
            `These pages have words in the picture: write each once more in ${to}, name it under \`pages\` in the scene's plan, then \`pominis story check\`.`,
            ...bare,
          ]
        : []),
      'Then say in one sentence that it can be played in that language, with the switch in Play. Voices in it are offered in the card above the message box, with their price: order none.',
    ],
  };
}
