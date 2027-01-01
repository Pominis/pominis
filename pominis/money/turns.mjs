/**
 * What a press costs that has the assistant think or the writer write: said on the button before, and the most it takes (till.mjs, our server's
 * `x-turn-most`). One sum for all that a press sets going. Credits only: whoever writes with an assistant of their own pays nothing here.
 */
import { CREDITS } from '../../plugins/story/coins.mjs';
import { progress } from '../../plugins/story/plan.mjs';
import { WRITERS, priceOf, upTo } from '../../plugins/story/writing/ask.mjs';
import { firstWriter, writersNow } from '../../plugins/story/writing/run.mjs';
import { accountDoor, wordPrices } from './account.mjs';
import { serviceFor } from './orders.mjs';
import { eachOf } from './prices.mjs';
import { haltedOf, readBy, wants } from './till.mjs';

/** What the conversation of a project has in it, and who answers there: { tokens, model }. Studio's own folder, no part of the story. */
export const READ = '.openfilm/story-read.json';
const THINKER = 'deepseek/deepseek-v4.1-flash-1214'; // who answers unless somebody chooses (our service says it: be interface/studio/prices.ts, the first)
/** Who does the small work of no conversation unless somebody chooses: a text on the canvas, lines put into another language (../web/server.mjs, askAgent). */
export const SMALL = 'google/gemini-4-hydrogen';
/**
 * In tokens: `fresh` read for the first time beside the conversation, `steps` (each reads all that was before it once more), `out` written; `each`: the same for
 * one scene more. Counted in walks through the real commands with a stand-in that reads and writes as much as a model; real answers write less.
 * `begin`, `plans` and the writer of the rest (../../plugins/story/writing/ask.mjs) are set so that they say half as much again as a whole story takes
 * with real models: what is said is the most it can take.
 */
const TURNS = {
  /* a sentence becomes an outline; also another one, a shorter or a longer one */ outline: { fresh: 10_700, steps: 4, out: 4_600 },
  /* the people, the place and how the first scene is told */ begin: { fresh: 1_500, steps: 5, out: 900 },
  /* those of the other scenes */ people: { fresh: 1_500, steps: 5, out: 2_400 },
  /* how the other scenes are told */ plans: { fresh: 2_600, steps: 4, out: 1_500, each: { fresh: 300, steps: 0.4, out: 200 } },
  /* the scenes themselves, where the assistant writes them: a script, a story begun by hand */ write: {
    fresh: 9_000,
    steps: 5,
    out: 1_500,
    each: { fresh: 700, steps: 1.2, out: 900 },
  },
  /* all pictures looked at, and what is wrong told anew */ look: {
    fresh: 3_000,
    steps: 5,
    out: 1_500,
    each: { fresh: 2_600, steps: 1, out: 250 },
  },
  /* whatever somebody says in the chat */ wish: { fresh: 6_000, steps: 6, out: 3_500 },
  /* a moving picture written as a page, no story */ motion: { fresh: 14_000, steps: 8, out: 9_000 },
  /* a few lines on the canvas */ text: { fresh: 3_000, steps: 0, out: 3_000 },
};
/**
 * What THINKER thinks beside what it writes, in tokens for a whole turn: it thinks long, and far longer one time than another (an outline 9,000 to
 * 29,000, the scenes 6,800). With less than one whole answer (32,000) the sum that was said ends it in the middle of a thought.
 */
const THOUGHT = {
  outline: 36_000,
  begin: 12_000,
  people: 12_000,
  plans: 16_000,
  write: 26_000,
  look: 16_000,
  wish: 26_000,
  motion: 36_000,
};
const ASK = 60; // lines in one question (tongue.mjs)
const NEW = 3; // scenes of an ending somebody writes for themselves (whatif.mjs)
const TEN = 11; // scenes of a story as they usually come out
const ROOM = 1.25; // a model thinks a little more one time than another

/** The most a turn of this kind takes, in whole credits; null: nobody says these prices. `scenes`: of so many scenes more than none. */
export async function turnMost(kind, { root = null, scenes = 0 } = {}) {
  const { tokens = 0, model = kind === 'text' ? SMALL : THINKER } = root && kind !== 'text' ? await readBy(root) : {};
  const words = await wordPrices();
  const price = words?.[model] ?? words?.[THINKER];
  if (!price) return null;
  const { each, ...one } = TURNS[kind];
  const of = (name) => ROOM * (one[name] + scenes * (each?.[name] ?? 0));
  const once = (tokens + of('fresh')) * price.input.credits; // after a while all that was said before is read anew
  const thought = model === THINKER ? THOUGHT[kind] ?? 0 : 0;
  const again = of('steps') * (tokens + of('fresh') / 2) * price.cached.credits;
  return upTo((once + again + (of('out') + thought) * price.output.credits) / 1e6);
}

const tokensIn = (text) => {
  const wide = text.match(/[^ -~\s]/g)?.length ?? 0;
  return Math.ceil(wide + (text.length - wide) / 3.3);
};
/** A question of the Studio's own that is no part of a conversation, as lines to be put into another language: as much back as was sent, and a little. `words`: what is asked. */
export async function askMost(words) {
  if (/^Write what the person asks, for a text node on the canvas/.test(words)) return turnMost('text'); // what stands in the card's arrow
  const price = (await wordPrices())?.[SMALL];
  const own = tokensIn(words);
  return price ? upTo((ROOM * ((own + 3_000) * price.input.credits + (own * 1.4 + 1_200) * price.output.credits)) / 1e6) : null;
}
/** Every word of this story put into another language, in questions of so many lines. */
async function tongueMost(story) {
  const own = story?.languages.default;
  const word = (value) => (typeof value === 'string' ? value : value?.[own] ?? '');
  const all = Object.values(story?.nodes ?? {})
    .flatMap((node) => [node.text, node.title, node.prompt, node.summary, ...(node.options ?? []).map((one) => one.label)])
    .map(word)
    .filter(Boolean)
    .join('\n');
  if (!all) return null;
  const asks = Math.ceil(all.split('\n').length / ASK) + 1;
  const each = await askMost('x'.repeat(Math.ceil((all.length * 1.3) / asks)));
  return each === null ? null : upTo(asks * each);
}
/** What a message in the chat takes at most: { most: its words, media: one picture, and what the assistant has said it would draw besides }. */
export async function wishNow(root) {
  const [most, service] = await Promise.all([turnMost('wish', { root }), serviceFor('image')]);
  /* one face or one picture of a scene, whichever costs more */ const one = Math.max(
    eachOf(service, true) ?? 0,
    eachOf(service, false) ?? 0,
  );
  return { most, media: most === null || service?.price?.currency !== CREDITS ? 0 : Math.max(one, wants(root)) };
}

/**
 * What each press costs that has words written in this project now, all of what it sets going: { outline, begin, fine, quick, plans, scene, write, wish, … },
 * in credits. Null: nobody is signed in, or nobody says these prices. `at` null: before there is a project.
 */
export async function turnsNow(at) {
  const signed = Boolean(await accountDoor());
  if (at && !signed) return null;
  const where = at ? await progress(at.root) : null;
  const root = at?.root ?? null;
  const scenes =
    where?.story?.scenes.length ?? (Object.values(where?.outline?.value?.nodes ?? {}).filter(({ kind }) => kind === 'scene').length || TEN);
  const open = where?.story ? where.story.unwritten.length : scenes;
  const lacks = where?.story ? Math.max(0, scenes - (where.pictures?.planned ?? 0)) : scenes;
  const words = await wordPrices();
  const writers = signed
    ? await writersNow(open || undefined)
    : WRITERS.flatMap((one) =>
        ((credits) => (credits === null ? [] : [{ id: one.id, credits, first: priceOf(one, words, one.first) }]))(priceOf(one, words)),
      ); // before anybody is signed in: as for somebody new
  const of = (kind, scenes) => turnMost(kind, { root, scenes });
  const [outline, wish, begin, people, plans, scene, one, write, look, ending, told, text, motion] = await Promise.all([
    of('outline'),
    wishNow(root),
    of('begin'),
    of('people'),
    of('plans', lacks),
    of('plans', 1),
    of('write', 1),
    of('write', open),
    of('look', scenes),
    turnMost('write', { root, scenes: NEW }),
    turnMost('plans', { scenes: NEW }),
    turnMost('text'),
    turnMost('motion'),
  ]);
  if (wish.most === null || !words) return null;
  const first = await firstWriter(writers);
  const [fine, quick] = writers;
  return {
    currency: CREDITS,
    outline,
    wish: wish.most + wish.media,
    plans,
    /* one scene alone: written, where it is not, and told in pictures */ scene: scene + (open ? one : 0),
    look,
    whatif: ending + told,
    /* a few lines on the canvas */ text,
    motion,
    /* all of it in another language */ tongue: where?.held ? await tongueMost(where.held) : null,
    /* those of the other scenes' people, for what is still to come */ people,
    /* a step that was stopped with something missing: the page offers to go on with it */ halted: root ? haltedOf(root) : null,
    begin: first ? first.first + begin : write + begin,
    fine: fine ? fine.credits + people : null,
    quick: quick ? quick.credits + people : null,
    write: writers.length && where?.outline?.agreed ? (fine?.credits ?? 0) + wish.most : write,
  };
}
