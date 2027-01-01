/**
 * More than two buttons: what a choice can be besides a question and its answers, and what of it a program can see is not going to work. The
 * kinds are the format's own (an option's `place`, `timer` with `timeout`, `if` with `lockedText`, `setback`, `remarks`, `after`). What an
 * assistant writes for two of them is shorter: an option that is `on` something in the picture, an ending with a `message`. Which of them a
 * story has, and whether it has any, is the writer's: nothing here asks for one.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readingSeconds } from './core.mjs';
import { people } from './eyes/frame.mjs';

const MESSAGE = 'std.message';
const QUICK = 3; // seconds: up to here one acts and does not read
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? Object.values(value ?? {})[0] ?? '');
const three = (n) => Math.round(n * 1000) / 1000;

// ---------------------------------------------------------------- what the outline says shorter

/** What in the picture one taps for an option, in the writer's words; '' where it stands in the list. */
export const thingOf = (option) => (typeof option?.x?.on === 'string' ? option.x.on.trim() : '');
/** A node of an outline as the story has it; an ending with a `message` brings a second one, which waits behind it. */
export function translated(id, node, open) {
  const { what, script: _script, ...rest } = node;
  if (node.kind === 'scene') return [[id, { ...rest, text: open(id) }]];
  if (node.kind === 'choice' && Array.isArray(node.options)) {
    const options = node.options.map((option) => {
      const { then: _then, on, ...one } = option ?? {};
      return typeof on === 'string' && on.trim() ? { ...one, x: { ...one.x, on: on.trim() } } : one;
    });
    if (!plain(node.timeout)) return [[id, { ...rest, options }]];
    const { then: _late, ...timeout } = node.timeout;
    return [[id, { ...rest, options, timeout }]];
  }
  if (node.kind !== 'ending') return [[id, rest]];
  const { message, ...ending } = rest;
  const card = { ...ending, ...(what ? { summary: what } : {}) }; // one that says `summary` at once is understood
  return plain(message) && !node.after
    ? [
        [id, { ...card, after: `${id}_m` }],
        [`${id}_m`, writes(message)],
      ]
    : [[id, card]];
}
/** Somebody writes after the ending: { by, text, replies: [{ label, answer? }] } as the format has it. */
function writes({ by, text, replies }) {
  const list = (Array.isArray(replies) ? replies : [])
    .slice(0, 3)
    .map((one, n) => ({ id: 'abc'[n], label: one?.label ?? '', ...(one?.answer ? { answer: one.answer } : {}) }));
  const colon = /[\u3400-\u9fff]/.test(String(by)) ? '：' : ': ';
  return {
    kind: MESSAGE,
    version: 1,
    config: { character: by ?? '', message: text ?? '', replies: list },
    outcomes: Object.fromEntries(list.map((one) => [one.id, {}])),
    fallback: { outcome: 'a', text: `${by ?? ''}${colon}${text ?? ''}` },
  };
}

// ---------------------------------------------------------------- what does not work

const choices = (nodes) => Object.entries(nodes ?? {}).filter(([, node]) => node?.kind === 'choice' && Array.isArray(node.options));
/** The form of what is said shorter: without it the story could not be made of the outline. */
export function malformed(outline) {
  const out = [];
  const add = (node, text) => out.push({ level: 'error', node, text, code: 'craft_message' });
  for (const [id, node] of Object.entries(outline?.nodes ?? {})) {
    if (node?.kind !== 'ending' || node.message === undefined) continue;
    const { message } = node;
    if (node.setback) add(id, 'A path that breaks off has no `message`: the viewer goes back to the choice.');
    else if (
      !plain(message) ||
      !String(message.by ?? '').trim() ||
      !String(message.text ?? '').trim() ||
      !Array.isArray(message.replies) ||
      !message.replies.length ||
      message.replies.length > 3 ||
      message.replies.some((one) => !String(one?.label ?? '').trim())
    )
      add(
        id,
        '`message` is { "by": NAME, "text": what they write, "replies": one to three of { "label": what one can answer, "answer": what comes back } }.',
      );
  }
  return out;
}
/** What of these kinds would not do what it is for. `names`: who is in the story, when that is known. */
export function kindFindings(story, { names = null } = {}) {
  const out = [];
  const own = story.languages?.default;
  const add = (node, code, text) => out.push({ level: 'warning', node, text, code });
  for (const [id, node] of choices(story.nodes)) {
    const label = (option) => say(option.label, own);
    const late = node.timeout?.to;
    if (node.timer <= QUICK) {
      if (node.timeout === undefined)
        add(
          id,
          'craft_late',
          `In ${node.timer} seconds one acts or does not. Not to have acted is a path of its own: \`"timeout": { "to": … }\` in place of \`default\`.`,
        );
      const words = [say(node.prompt, own), ...node.options.map(label)].join('');
      const reads = readingSeconds(words);
      if (reads > node.timer + 0.5)
        add(
          id,
          'craft_quick',
          `Nobody has read this in ${node.timer} seconds (it takes about ${
            Math.round(reads * 10) / 10
          }): one option of two or three words, no question or a very short one, and the scene before has shown what is to be done. Or more time.`,
        );
    }
    const same = late === undefined ? [] : node.options.filter((option) => option.to === late).map((option) => option.id);
    if (same.length)
      add(
        id,
        'craft_silent',
        `Who says and does nothing comes to the same place as with option ${same.join(
          ', ',
        )}. Either silence is an answer and gets a scene of its own, or that option is the \`default\` and there is no \`timeout\`.`,
      );
    for (const option of node.options)
      if (option.otherwise === 'locked' && !say(option.lockedText, own).trim())
        add(
          id,
          'craft_locked',
          `Option ${option.id} "${label(
            option,
          )}" can be locked and does not say why: \`lockedText\`, a few words of the story about what was done or missed ("You gave the letter back").`,
        );
  }
  if (names)
    for (const [id, node] of Object.entries(story.nodes)) {
      const by =
        node.kind === 'ending'
          ? (node.remarks ?? []).map((one) => say(one?.by, own))
          : node.kind === MESSAGE
          ? [say(node.config?.character, own)]
          : [];
      for (const name of new Set(by))
        if (name && !names.includes(name)) add(id, 'craft_who', `"${name}" is nobody of this story: the names are ${names.join(', ')}.`);
    }
  return out;
}

// ---------------------------------------------------------------- where in the picture

/** The choices a viewer comes to from a scene, straight or through branches, that is: what its last picture waits under. */
export function asksOf(story, scene) {
  const found = [];
  const seen = new Set();
  const todo = [story.nodes[scene]?.next];
  const own = story.languages?.default;
  while (todo.length) {
    const id = todo.shift();
    const node = id && !seen.has(id) ? story.nodes[id] : null;
    if (!node) continue;
    seen.add(id);
    if (node.kind === 'branch') todo.push(...node.cases.map((one) => one.to), node.else);
    else if (node.kind === 'choice')
      found.push({
        id,
        prompt: say(node.prompt, own),
        timer: node.timer ?? null,
        late: node.timeout !== undefined,
        /** how many stand in the list */ options: node.options.filter((one) => !one.place && !thingOf(one)).length,
        on: node.options
          .filter(thingOf)
          .map((one) => ({ key: `${id}.${one.id}`, id: one.id, label: say(one.label, own), thing: thingOf(one) })),
      });
  }
  return found;
}
/** The scenes that come right after one, whatever is picked or decided between them. */
export function scenesAfter(story, scene) {
  const found = [];
  const seen = new Set([scene]);
  const todo = [story.nodes[scene]?.next];
  while (todo.length) {
    const id = todo.shift();
    const node = id && !seen.has(id) ? story.nodes[id] : null;
    if (!node) continue;
    seen.add(id);
    if (node.kind === 'scene') found.push(id);
    else if (node.kind === 'branch') todo.push(...node.cases.map((one) => one.to), node.else);
    else if (node.kind === 'choice') todo.push(node.timeout?.to, ...node.options.map((one) => one.to));
  }
  return found;
}
const BARE = /^(?:(?:the|an?|his|her|their|its|your|my)\s+|[这那][张个只把扇件台部封本]?|[他她它你我]的)/i;
/** The thing in the words of a prompt: without its article, whose it is, and the @ of a name. */
const named = (prompt, thing) => {
  const text = prompt.replaceAll('@', '').toLowerCase();
  const word = thing.replaceAll('@', '').toLowerCase().trim();
  return text.includes(word.replace(BARE, '').trim() || word);
};
const COIN = 0.12;
const LARGE = 0.25; // of the picture's width: what one still finds with time, and what one finds at once
const APART = { tall: [0.3, 0.1], wide: [0.2, 0.14] }; // so far from middle to middle, or two buttons lie over each other
const EDGE = [0.12, 0.88];
const HEAD = 0.15;

/**
 * The `taps` of a scene's plan: where in its last picture the things are that one taps, { "a": [middle from the left, from the top, width] }.
 * `last`: that picture's words, its own and those it begins from. `top`: where the words begin under the question. What is not said is in `open`.
 */
export function readTaps(raw, asks, { last, top, wide = false }) {
  const wrong = [];
  const taps = {};
  const open = [];
  const all = asks.flatMap((ask) => ask.on.map((one) => ({ ...one, ask })));
  const said = plain(raw) ? raw : {};
  if (raw !== undefined && !plain(raw))
    wrong.push(
      '`taps` is one object: { "a": [0.3, 0.4, 0.25] }, for each option that is `on` something the middle of it from the left and from the top and how wide it is, in shares of the last picture.',
    );
  const mine = (key) => all.filter((one) => one.key === key || one.id === key);
  for (const key of Object.keys(said))
    if (mine(key).length !== 1)
      wrong.push(
        all.length
          ? `\`taps\`: "${key}" is ${mine(key).length ? 'more than one option' : 'no option that is `on` something'}; there ${
              all.length === 1 ? 'is' : 'are'
            } ${all.map((one) => `"${one.key}" (${one.thing})`).join(', ')}.`
          : `\`taps\`: no option of the choice after this scene is \`on\` something; in the story it is \`"x": { "on": "the drawer" }\` at the option.`,
      );
  for (const one of all) {
    const value = said[one.key] ?? (all.filter((other) => other.id === one.id).length === 1 ? said[one.id] : undefined);
    if (value === undefined) {
      open.push(one);
      continue;
    }
    if (!Array.isArray(value) || value.length !== 3 || !value.every((n) => typeof n === 'number' && n > 0 && n <= 1)) {
      wrong.push(
        `\`taps\`: "${one.id}" is three numbers between 0 and 1: the middle of ${one.thing} from the left and from the top, and how wide it is, in shares of the picture.`,
      );
      continue;
    }
    const [x, y, width] = value;
    const quick = one.ask.timer !== null && one.ask.timer <= QUICK;
    if (last !== null && !named(last, one.thing))
      wrong.push(
        `One is to tap ${one.thing}, and the last picture does not have it: its prompt has to say it, in these words, with its place in the frame and that it is large.`,
      );
    if (width < (quick ? LARGE : COIN))
      wrong.push(
        `${one.thing} is ${width} of the picture's width${
          quick
            ? `, and there ${one.ask.timer === 1 ? 'is' : 'are'} ${
                one.ask.timer
              } seconds to find and tap it: show it closer, at least ${LARGE} wide, or give more time`
            : `, as small as a coin: show it closer, at least ${COIN} wide`
        }.`,
      );
    if (y > top - 0.02)
      wrong.push(`${one.thing} is at ${y} of the height, and from ${three(top)} on the question covers the picture: have it drawn higher.`);
    else if (y < HEAD)
      wrong.push(`${one.thing} is at ${y} of the height, under the upper edge of a telephone: have it drawn at ${HEAD} or lower.`);
    if (x < EDGE[0] || x > EDGE[1])
      wrong.push(`${one.thing} is at ${x} of the width: a telephone cuts the sides off, so have it drawn between ${EDGE.join(' and ')}.`);
    taps[one.key] = { at: [x, y], width, thing: one.thing };
  }
  const [across, down] = APART[wide ? 'wide' : 'tall'];
  const list = Object.entries(taps);
  list.forEach(([key, a], n) => {
    for (const [other, b] of list.slice(n + 1))
      if (key.split('.')[0] === other.split('.')[0] && Math.abs(a.at[0] - b.at[0]) < across && Math.abs(a.at[1] - b.at[1]) < down)
        wrong.push(
          `${a.thing} and ${b.thing} are so near each other that one button would lie on the other: have them drawn further apart.`,
        );
  });
  return { taps, wrong, open };
}

/** The taps of all plans together: a scene that ends on the picture of another has them from there; one button has one place, whichever scene one comes from. Writes them, and what is wrong, into the plans. */
export function settleTaps(plans, lastOf) {
  const all = Object.values(plans).filter((plan) => plan.taps);
  const first = {};
  for (const plan of all)
    for (const one of plan.untold.splice(0)) {
      const from = all.find((other) => other !== plan && other.taps[one.key] && lastOf(other) === lastOf(plan));
      if (from) {
        plan.taps[one.key] = from.taps[one.key];
        continue;
      }
      plan.wrong.push(
        `After it one taps ${one.thing} (option ${one.id}, "${one.label}"). Say in \`taps\` where that is in the last picture: \`"taps": { "${one.id}": [0.3, 0.4, 0.25] }\`, its middle from the left and from the top and how wide it is, as its prompt has it.`,
      );
    }
  for (const plan of all)
    for (const [key, tap] of Object.entries(plan.taps)) {
      const was = (first[key] ??= { scene: plan.scene, ...tap });
      if (Math.abs(was.at[0] - tap.at[0]) < 0.06 && Math.abs(was.at[1] - tap.at[1]) < 0.06) continue;
      plan.wrong.push(
        `${tap.thing} is at [${tap.at.join(', ')}] here and at [${was.at.join(', ')}] in ${
          was.scene
        }, and the button has one place: end both scenes on the same picture ("${lastOf(
          plans[was.scene],
        )}"), or have it drawn at the same place.`,
      );
    }
}

const HALF = { tall: [0.17, 0.05], wide: [0.1, 0.07] }; // half a button of a few words, in shares of the frame
/** Where the button stands in the view: on its thing and on nobody's face; for a person under their chin. `area`: the part of the picture that is seen. */
export function spotIn({ at, area = null, faces = [], person = false, top = 1, wide = false }) {
  const [left, up, size] = area ?? [0, 0, 1];
  const [w, h] = HALF[wide ? 'wide' : 'tall'];
  const x = (at[0] - left) / size;
  const y = (at[1] - up) / size;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  const low = Math.max(HEAD, Math.min(top, 0.8) - h);
  const boxes = people(faces).map((one) => ({
    x: (one.x + one.w / 2 - left) / size,
    half: one.w / 2 / size,
    brow: (one.y - up) / size,
    chin: (one.y + one.h - up) / size,
  }));
  const inside = (n) => Math.min(low, Math.max(HEAD, n));
  const over = (face, u, v) => Math.abs(face.x - u) < face.half * 0.8 + w * 0.8 && v + h > face.brow && v - h < face.chin;
  const free = (u, v) => !boxes.some((face) => over(face, u, v));
  const near = [...boxes].sort((a, b) => Math.hypot(a.x - x, a.brow - y) - Math.hypot(b.x - x, b.brow - y))[0];
  const under = (face, u) => [u, inside(face.chin + h + 0.02)];
  const above = (face, u) => [u, inside(face.brow - h - 0.05)];
  const tries =
    person && near
      ? [under(near, near.x), above(near, near.x)]
      : [
          [x, inside(y)],
          ...boxes
            .filter((face) => over(face, x, inside(y)))
            .flatMap((face) => [under(face, x), above(face, x)])
            .sort((a, b) => Math.abs(a[1] - y) - Math.abs(b[1] - y)),
        ];
  return (tries.find(([u, v]) => free(u, v)) ?? tries[0]).map(three);
}

const equal = (a, b) => Array.isArray(a) && Array.isArray(b) && a.every((n, at) => Math.abs(n - b[at]) < 0.0005);
/**
 * What the program changes in the story so that the options stand on their things: { operations, marks }. Only once the picture is there, and
 * only what it has put itself: an option somebody has dragged elsewhere, or back into the list, stays. `views`: a scene's views as they are placed.
 */
export function tapOps(about, story, views) {
  const had = about.cast.taps ?? {};
  const operations = [];
  const marks = {};
  const put = (key, value) => {
    const [node, option] = key.split('.');
    operations.push({ op: 'setField', node, option, field: 'place', value });
  };
  const optionOf = (key) => {
    const [node, id] = key.split('.');
    return story.nodes[node]?.options?.find((one) => one.id === id);
  };
  for (const plan of Object.values(about.plans)) {
    if (!plan.taps || plan.wrong.length || plan.settled) continue;
    const last = views(plan.scene).at(-1);
    if (!last || !existsSync(join(about.root, last.item))) continue;
    for (const [key, tap] of Object.entries(plan.taps)) {
      const option = optionOf(key);
      if (!option || marks[key]) continue;
      const was = had[key];
      if (option.place ? !equal(option.place, was?.at) : was?.on === tap.thing) {
        if (was) marks[key] = was;
        continue;
      }
      const person = about.looks.some((one) => one.kind === 'person' && tap.thing.includes(one.name));
      const spot = spotIn({ at: tap.at, area: last.area, faces: about.seen[last.item]?.faces, person, top: last.top, wide: about.wide });
      if (!spot) continue;
      marks[key] = { on: tap.thing, at: spot };
      if (!equal(option.place, spot)) put(key, spot);
    }
  }
  for (const [key, was] of Object.entries(had)) {
    const option = optionOf(key);
    if (option?.place && !thingOf(option) && equal(option.place, was.at)) put(key, null);
  } // it is no longer on anything
  return { operations, marks };
}

/** The face of who writes after an ending: the largest one of theirs in a picture that shows nobody else. Only where none is there yet. */
export function faceOps(about, story) {
  return Object.entries(story.nodes).flatMap(([node, one]) => {
    const name = one.kind === MESSAGE ? say(one.config?.character, story.languages?.default) : '';
    if (!name || story.studio?.clips?.[node]?.pictures?.length) return [];
    const persons = new Set(about.looks.filter((look) => look.kind === 'person').map((look) => look.name));
    let best = null;
    for (const picture of about.pictures.values()) {
      if (!picture.now || picture.shows.filter((who) => persons.has(who)).join() !== name) continue;
      const [face] = people(about.seen[picture.now]?.faces).sort((a, b) => b.h - a.h);
      if (face && (!best || face.h > best.face.h)) best = { face, item: picture.now };
    }
    if (!best) return [];
    const { face } = best;
    const size = three(Math.min(1, Math.max(0.2, face.h * 2.4)));
    const put = (middle, share) => three(Math.max(0, Math.min(1 - size, middle - size * share)));
    return [
      {
        op: 'setPictures',
        node,
        pictures: [
          { item: best.item, ...(size < 1 ? { area: [put(face.x + face.w / 2, 0.5), put(face.y + face.h / 2, 0.38), size] } : {}) },
        ],
      },
    ];
  });
}

/** What stands under the last picture of a scene, for whoever plans it; '' when that is a question with its answers and nothing else. */
export const tapsWanted = (asks) =>
  asks
    .filter((ask) => ask.on.length)
    .map(
      (ask) =>
        `Then one taps in its last picture${ask.timer !== null && ask.timer <= QUICK ? `, within ${ask.timer} seconds` : ''}: ${ask.on
          .map((one) => `${asks.filter((other) => other.on.length).length > 1 ? one.key : one.id}: ${one.thing}`)
          .join(' | ')}`,
    )
    .join('. ');
