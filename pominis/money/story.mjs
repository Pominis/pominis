/**
 * All pictures of a story and all it sounds like: the faces and a line of everybody first, then one scene, then the rest, several at a time,
 * voices in a lane of their own. Which picture is wanted and what it is drawn
 * from comes from the plans (plugins/story/pictures.mjs), so what is there is never ordered again; what was sent and what it cost is the
 * ledger's (ledger.mjs); the making of each is orders.mjs's, with everything it knows of crashes and refusals.
 *
 * A lot (`kind: 'batch'`): { id, what, state: running | stopped | done, why?, at, each, currency, via, model, count, by }. It goes on after a
 * crash and when the page is closed. A picture that was refused, and so not paid, is tried once more in softer words; one of which nobody
 * knows whether it was paid is not sent again by itself. Nobody is drawn in a scene before the person has said that this is their face:
 * not for the money, but so that nothing has to be drawn twice.
 */
import { existsSync } from 'node:fs';
import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { basename, dirname, extname, join } from 'node:path';
import { toldWrite } from '../../packages/openfilm/studio/server/atomic.mjs';
import { castOf } from './cast.mjs';
import { changing, exchange, former, lastFace } from './former.mjs';
import { change, newId, read, sentWhen } from './ledger.mjs';
import { MUSIC, level, measure, noted } from './level.mjs';
import { USUAL, costOf, eachOf, priced, reckon, redrawOf, shown, spentOf } from './prices.mjs';
import { filmsComing } from './heard.mjs';
import { alone, chinese, forScenes, live, make, mostAgain, refuse, serviceFor, settle, sizeOf, toldOf, within } from './orders.mjs';
import { listen, listening, until } from './listen.mjs';
import {
  agreeVoices,
  another,
  billOf,
  heardAll,
  misreadLines,
  ordersFor,
  patience,
  propose,
  ranked,
  recall,
  soundArgs,
  soundState,
  speakerOf,
  sumOf,
  takeIn,
  voicesOf,
  wantedSounds,
  whose,
} from './sound.mjs';
import { bring, credited, offered, sourceOf, stocked } from './stock.mjs';
import { both, reason } from './words.mjs';
import { fromFile } from '../../plugins/story/core.mjs';
import { ACCOUNT, atOnce, covered, preset } from './account.mjs';
import { beginsAt, rests } from './queue.mjs';
import { isWriting, readWriting } from '../../plugins/story/writing/kept.mjs';
import { readBy } from './till.mjs';
import { turnsNow } from './turns.mjs';
import { CREDITS } from '../../plugins/story/coins.mjs';
import { upTo } from '../../plugins/story/writing/ask.mjs';
import { oneHand as inTurn, personal } from '../../plugins/story/hands.mjs';
import { isOpen, lengthOf, progress, unseen } from '../../plugins/story/plan.mjs';
import { lastFrame } from '../../plugins/story/ends.mjs';
import { readKept, remember, setAside, settleFit, unfit, withFilms } from '../../plugins/story/kept.mjs';
import { readMade } from '../../packages/openfilm/studio/server/media-made.mjs';
import {
  FILMED,
  OPENING,
  SHOWN,
  isEnd,
  lookOut,
  pictureOf,
  placed,
  standing,
  unlooked,
  viewsOf,
  wordsOf,
} from '../../plugins/story/pictures.mjs';
import { madeWith, recordOf } from '../../plugins/story/made.mjs';
import { stillKnown } from '../../plugins/story/remade.mjs';
import { faceOps, scenesAfter, tapOps } from '../../plugins/story/kinds.mjs';
import { see } from '../../plugins/story/eyes/known.mjs';
import { faceIn } from '../../plugins/story/subjects.mjs';
import { outOf as pieceOut, placing as soundsIn } from '../../plugins/story/voices.mjs';
import { distinct } from '../../plugins/story/whatif.mjs';

const now = () => new Date().toISOString();
const LANES = { first: OPENING, most: 8 }; // at once at one service; fewer when it says it is too busy, more when it goes well. With the account as many as our server allows it (account.mjs `atOnce`), all kinds together
const TRIES = 6; // how often one picture is asked for again when the service was only busy
const SHUT = 3; // so many pictures forbidden, in softer words too, and none made: it is not the pictures
const LOST = 3; // so many in a row without an answer, and the lot stops: something is wrong, and each may have been paid

// ---------------------------------------------------------------- the files

/** What the program puts into the story, through the story's own server. How it stood before is noted first, and how it stands now afterwards (plugins/story/kept.mjs). */
export async function put(at, held, operations) {
  if (!operations.length) return null;
  await note(at, held);
  const said = await at.own(`/api/plugins/story/projects/${encodeURIComponent(at.project)}/story/put`, {
    operations,
    ...(personal() ? { person: true } : {}),
  });
  if (said?.refused || said?.error) throw new Error(`the story did not take it: ${said.refused?.message ?? said.error}`);
  const now = fromFile(said.story);
  await note(at, now, true);
  return now;
}
/** How every scene stands, so that nothing that was paid for is lost by a change of the story. */
export async function note(at, story, program = false) {
  if (!story) return;
  const made = new Map(
    (await read(at.project)).flatMap((one) => (one.kind === 'video' && one.file && one.line ? [[one.file, one.line]] : [])),
  );
  await remember(at.root, story, { placed: (await castOf(at.root)).placed, made, program });
}
/** The scenes' pictures as their plans have them, each under the name it will have; a scene somebody has changed by hand keeps its places. */
const arrange = (at, scenes) =>
  inTurn(at.root, async () => {
    const operations = [];
    const marks = {};
    const where = await progress(at.root);
    if (!where.held) return;
    for (const scene of scenes) {
      if (!where.held.studio.clips[scene]?.pictures?.length) {
        const back = where.about.restored(scene);
        operations.push(...where.about.rest(scene));
        if (back) {
          operations.push({ op: 'setPictures', node: scene, pictures: back });
          continue;
        }
      } // somebody has arranged it by hand, and it was lost: as it stood
      const plan = where.about.plans[scene];
      if (!plan?.there || plan.wrong.length) continue;
      const had = where.held.studio.clips[scene]?.pictures ?? [];
      const list = !plan.settled
        ? placed(where.about, scene)
        : had.map((one) => {
            const mine = where.about.pictures.get(pictureOf(one.item)?.key);
            return mine && !existsSync(join(at.root, one.item)) ? { ...one, item: mine.now ?? mine.item } : one;
          });
      if (!plan.settled) marks[scene] = standing(list);
      if (JSON.stringify(list) !== JSON.stringify(had)) operations.push({ op: 'setPictures', node: scene, pictures: list });
    }
    await put(at, where.held, operations);
    if (Object.keys(marks).length)
      await castOf(at.root, (cast) => {
        Object.assign(cast.placed, marks);
      });
    await ending(at);
  });
/** A picture that was made, wherever the story shows this one. What moved was of the old one and stays with that; one that comes back moves as it did. */
const swap = (at, key, file) =>
  inTurn(at.root, async () => {
    const { held, about } = await progress(at.root);
    if (!held) return;
    const there = (path) => existsSync(join(at.root, path));
    const operations = [];
    for (const [node, clip] of Object.entries(held.studio.clips)) {
      const had = about.stands(node);
      if (!clip.pictures?.some((one) => pictureOf(one.item)?.key === key && one.item !== file)) continue;
      const list = had.map((one) => {
        if (pictureOf(one.item)?.key !== key || one.item === file) return one;
        const { video: _was, ...still } = one;
        return { ...still, item: file };
      });
      operations.push({
        op: 'setPictures',
        node,
        pictures: withFilms(list, node, { films: about.kept.films, there }).map(({ words: _w, said: _s, ...one }) => one),
      });
    }
    await put(at, held, operations);
    if (operations.length) await ending(at);
  });

/** One picture made different, or made to move, takes its place in the story from here, whatever tab the person looks at. */
export async function place(at, order) {
  await inTurn(at.root, () => replaced(at, order));
  if (order.kind === 'image') void look(at); // another picture has the face somewhere else
}
/** A scene that ends on a picture which moves, and the next one begins with that very picture: it goes on from the last frame, not from the first again; and when it no longer moves there, from the picture. Costs nothing. */
export async function ending(at) {
  const { held } = await progress(at.root);
  if (!held) return false;
  const { clips } = held.studio;
  const begins = new Map();
  for (const [id, clip] of Object.entries(clips)) {
    const last = clip.pictures?.at(-1);
    if (!last?.video || clip.source || !existsSync(join(at.root, last.video))) continue;
    for (const next of scenesAfter(held, id)) if (!begins.has(next)) begins.set(next, last);
  }
  const operations = [];
  for (const [id, clip] of Object.entries(clips)) {
    const [first, ...others] = clip.pictures ?? [];
    if (!first || first.video) continue;
    const from = begins.get(id);
    const joins =
      from && (first.item === from.item || (pictureOf(from.item) !== null && pictureOf(first.item)?.key === pictureOf(from.item).key));
    const item = joins
      ? await lastFrame(at.root, from.video, { of: from.item, comes: (path) => comes(at.root, path) })
      : isEnd(first.item)
      ? ['png', 'jpg', 'jpeg', 'webp']
          .map((type) => first.item.replace(/-end-[0-9a-f]{6}\.png$/, `.${type}`))
          .find((path) => existsSync(join(at.root, path)))
      : null;
    if (item && item !== first.item) operations.push({ op: 'setPictures', node: id, pictures: [{ ...first, item }, ...others] });
  }
  await put(at, held, operations);
  return operations.length > 0;
}
async function replaced(at, order) {
  const { held } = await progress(at.root);
  if (!held) return;
  const here = (node) => order.all || node === order.scene;
  await put(
    at,
    held,
    Object.entries(held.studio.clips).flatMap(([node, { pictures = [] }]) =>
      here(node) && pictures.some((one) => one.item === order.of)
        ? [
            {
              op: 'setPictures',
              node,
              // what moved was of the old one
              pictures: pictures.map((one) => {
                if (one.item !== order.of) return one;
                const { video: _, ...still } = one;
                return { ...still, item: order.file };
              }),
            },
          ]
        : [],
    ),
  );
  await ending(at);
}
const looking = new Map(); // project → { again }: one look at a time, and one more for what came meanwhile
/** Finds where the faces are in pictures nobody has looked at yet, beside everything else, and then the views of their scenes follow. It resolves when that is done; true: some view may be another one now. */
export function look(at) {
  const had = looking.get(at.root);
  if (had) {
    had.again = true;
    return had.done;
  }
  const mine = { again: false, done: null };
  looking.set(at.root, mine);
  mine.done = (async () => {
    let any = false;
    do {
      mine.again = false;
      const { about } = await progress(at.root);
      const files = about?.there ? unlooked(about) : [];
      if (files.length && (await see(at.root, files, about.wide))) {
        any = true;
        await follow(at, await progress(at.root), { looks: false });
        at.changed();
      }
    } while (mine.again);
    return any;
  })()
    .catch((error) => {
      console.error(`eyes: ${error.message}`);
      return false;
    })
    .finally(() => looking.delete(at.root));
  return mine.done;
}
/** The options that are tapped in a picture stand on their things there, once the picture is drawn, and who writes after an ending has their face; what somebody has put elsewhere stays there. True: something was put. */
const tapping = (at) =>
  inTurn(at.root, async () => {
    const { about, held } = await progress(at.root);
    if (!about?.there || !held) return false;
    const { operations, marks } = tapOps(about, held, (scene) => viewsOf(about, held, scene));
    operations.push(...faceOps(about, held));
    await put(at, held, operations);
    if (JSON.stringify(marks) !== JSON.stringify(about.cast.taps ?? {}))
      await castOf(at.root, (cast) => {
        cast.taps = { ...cast.taps, ...marks };
      });
    return operations.length > 0;
  });
/** Somebody has another name now and the same look: their face, which was paid for, and their voices go along. True: somebody has. */
async function renamed(at, about) {
  const names = new Set(about.known.map((one) => one.name));
  const { people } = about.cast;
  const moves = about.looks.flatMap((look) => {
    const was = people?.[look.name]
      ? null
      : Object.keys(people ?? {}).find((name) => !names.has(name) && people[name].words === wordsOf(look, about.style));
    return was ? [[was, look.name]] : [];
  });
  if (moves.length)
    await castOf(at.root, (cast) => {
      for (const [was, name] of moves) {
        cast.people[name] = cast.people[was];
        delete cast.people[was];
        for (const voices of Object.values(cast.voices))
          if (voices[was] && !voices[name]) {
            voices[name] = voices[was];
            delete voices[was];
          }
        cast.renamed = { ...cast.renamed, [name]: cast.renamed?.[was] ?? was };
        delete cast.renamed[was];
      }
    });
  return moves.length > 0;
}
/** What the plans say now about scenes that have their pictures: another view, another part of one, a face one went back to cost nothing, so they are seen at once. Nobody's own cut is touched, and nothing is shown that is still to be drawn. True: something was put. */
export async function follow(at, where, { looks = true } = {}) {
  const { about, held } = where;
  if (!held) return false;
  await note(at, held);
  const has = (item) => existsSync(join(at.root, item));
  // a scene without pictures that are all here, because somebody has written it anew, or has made two of one: they are put in their places; one a person has taken them out of stays as it is (kept.mjs `emptied`)
  const lost = Object.keys(held.nodes).filter((id) => {
    const clip = held.studio.clips[id];
    if (held.nodes[id].kind !== 'scene' || clip?.pictures?.length || clip?.source || isOpen(held, id) || about.kept.emptied.includes(id))
      return false;
    const plan = about.plans[id];
    return (
      about.restored(id) ||
      about.kept.scenes[id]?.more?.source ||
      (about.begun && plan?.there && !plan.wrong.length && placed(about, id).every(({ item }) => has(item)))
    );
  });
  if (lost.length) {
    await arrange(at, lost);
    return true;
  }
  if (!about?.there) return false;
  if (await renamed(at, about)) return true;
  const blind = new Set(looks ? unlooked(about) : []); // what is to be looked at in a moment keeps its views until then: a guess in between would be seen as a jump
  const other = Object.values(about.plans)
    .filter((plan) => {
      if (!plan.has || plan.settled || plan.wrong.length) return false;
      const had = held.studio.clips[plan.scene].pictures;
      const list = placed(about, plan.scene);
      return (
        !list.some(({ item }) => blind.has(item)) &&
        standing(list) !== standing(had) &&
        list.every(({ item }) => has(item) || had.some((one) => one.item === item))
      );
    })
    .map((plan) => plan.scene);
  const back = about.begun ? [...about.pictures.values()].filter((one) => one.state === 'old' && has(one.item)) : [];
  if (other.length) await arrange(at, other);
  for (const one of back) await swap(at, one.key, one.item);
  if (looks && unlooked(about).length) void look(at);
  const heard = where.sound ? soundsIn(at.root, held, where.sound, (await castOf(at.root)).heard).operations.length : 0;
  if (heard) await sounding(at); // music for another scene, a voice one went back to: they are there
  const taps = await tapping(at);
  const ends =
    Object.values(held.studio.clips).some((clip) => isEnd(clip.pictures?.[0]?.item)) && (await inTurn(at.root, () => ending(at)));
  return other.length + back.length + heard > 0 || taps || ends;
}
/** Every sound that is there and agreed to, in its place in the story: a voice at its line, music at its scenes. What a person has moved, chosen or taken away stays so. */
const sounding = (at) =>
  inTurn(at.root, async () => {
    const { held, sound } = await progress(at.root);
    if (!held) return;
    const { heard } = await castOf(at.root);
    const { operations, heard: marks } = soundsIn(at.root, held, sound, heard);
    await put(at, held, operations);
    if (JSON.stringify(marks) !== JSON.stringify(heard))
      await castOf(at.root, (cast) => {
        cast.heard = marks;
      });
    const cast = await castOf(at.root);
    if (cast.sources) await credited(at.root, (await progress(at.root)).held, cast);
  });

// ---------------------------------------------------------------- sounds from the free library

const stocking = new Map();
const away = new Map();
const AGAIN = 5 * 60_000; // the library could not be reached: tried again after that long, and until then a service may make them
/** What the plan names and the free library has not been asked for yet. */
export const unasked = (at, sound) =>
  stocked() && Date.now() - (away.get(at.root) ?? 0) > AGAIN ? sound?.pieces.filter((one) => one.open) ?? [] : [];
/** Looks for them there, beside everything else: the best of three is taken, and is heard in the story when this resolves. It costs nothing. True: something came. */
export function stock(at) {
  const had = stocking.get(at.root);
  if (had) return had;
  const mine = (async () => {
    let any = false;
    for (let rounds = 0; rounds < 3; rounds += 1) {
      // what was changed meanwhile is looked for, too
      const { sound } = await progress(at.root);
      const todo = unasked(at, sound);
      if (!todo.length) break;
      const came = await Promise.all(
        todo.map(async (piece) => {
          const list = piece.chosen ? piece.pick.list : await offered(piece);
          if (list) await choose(at, piece, list, piece.chosen ? piece.pick.at : 0);
          return list;
        }),
      );
      if (came.some((list) => list === null)) {
        away.set(at.root, Date.now());
        break;
      }
      any = true;
    }
    if (any) await sounding(at);
    at.changed();
    return any;
  })()
    .catch((error) => {
      console.error(`library: ${error.message}`);
      away.set(at.root, Date.now());
      at.changed();
      return false;
    })
    .finally(() => stocking.delete(at.root));
  stocking.set(at.root, mine);
  return mine;
}
/** `list[number]` is what this piece is from now on; `number` null: none of them. */
async function choose(at, piece, list, number) {
  const kept = { asked: piece.asked, words: piece.words, list, at: list.length ? number : null };
  const out = { ...piece, out: pieceOut(piece, list[kept.at]) };
  const path = list[kept.at] ? await bring(at.root, out, list[kept.at]) : null;
  if (list[kept.at] && !path) throw new Error(`${list[kept.at].cid} could not be fetched`);
  await castOf(at.root, (cast) => {
    cast.library = { ...cast.library, [`${piece.kind}-${piece.id}`]: kept };
    if (path) cast.sources = { ...cast.sources, [path]: sourceOf(list[kept.at]) };
  });
}
/** Another of the three (`next`), one by its number (from 1), or none of them (`none`): then a service may make it, when somebody presses. */
export async function anotherSound(at, { kind, id, take }) {
  await stocking.get(at.root);
  const { sound } = await progress(at.root);
  const all = (sound?.pieces ?? []).filter((one) => one.id === id && (!kind || one.kind === kind));
  const piece = all.find((one) => one.pick) ?? all[0];
  if (!piece) throw refuse('nothing_open');
  if (!piece.pick?.list.length) {
    const found = take === 'none' ? [] : await offered(piece);
    if (!found) throw refuse('library_away');
    if (!found.length) throw refuse('library_none');
    await choose(at, piece, found, 0);
    await sounding(at);
    at.changed();
    return;
  } // one a service has made, or their own: the library is asked now
  const { list } = piece.pick;
  const number =
    take === 'none' ? null : take === 'next' ? (piece.pick.at === null ? 0 : (piece.pick.at + 1) % list.length) : Number(take) - 1;
  if (number !== null && !list[number]) throw refuse('nothing_open');
  await castOf(at.root, (cast) => {
    for (const key of [id, `${piece.kind}-${id}`]) if (cast.heard.own?.[key]) delete cast.heard.own[key];
  });
  await choose(at, piece, list, number);
  await sounding(at);
  at.changed();
}

// ---------------------------------------------------------------- what the service is told

const SAYS = {
  zh: {
    person: (one) =>
      `一张人物设定图，横幅。左半边：${one.name}的脸部近景，正对镜头，表情平静。右半边：同一个人的全身像，站着，正对镜头，整套衣服和鞋都看得见。两边是同一张脸、同样的头发和衣服。纯浅灰背景，柔和均匀的光，细节清楚。没有文字。\n${one.name}：${one.look}`,
    place: (one) => `一个空的地方，没有人，广角，看得清整个布局。没有文字。\n${one.name}：${one.look}`,
    thing: (one) => `一件东西，单独放在纯浅灰背景前，看得清细节。没有多余的文字。\n${one.name}：${one.look}`,
    other: '请画成另一个人：脸和以前完全不同，其他要求不变。',
    later: (one) =>
      one.kind === 'person'
        ? `参考图是${one.of}。${one.name}是同一个人，在后来：同一张脸，一眼认得出来。头发、年纪、衣服、伤都照下面写的，和参考图不一样。`
        : `参考图是${one.of}。${one.name}是同一个${one.kind === 'place' ? '地方' : '东西'}，在后来：${
            one.kind === 'place' ? '布局不变' : '一眼认得出来'
          }，变了的只有下面写的。`,
    change: (how) => `照着参考图重画，同样的排法，还是同一个，只改这一点：${how}`,
    texture: (style) => `画风（只管质感和颜色）：${style}`,
    like: (n) => `参考图 ${n} 是前一张画面：地方、机位、光线都照它。`,
    is: (n, one) => `参考图 ${n} 是${one.name}${one.kind === 'person' && one.sheet !== false ? '（脸和全身都在上面，是同一个人）' : ''}。`,
    only: (names) =>
      `${
        names.length ? `画面里认得出的人只有：${names.join('、')}。` : '画面里没有这个故事的主要人物。'
      }上面写到的其他人（宾客、路人）照着画；没有写到，就没有别人。`,
    same: '脸、头发、衣服和参考图一模一样。参考图只用来认人和认地方，不要画成设定图，不要分格。',
    frame: (wide) => `只拍一张：一个瞬间、一个机位、一张完整的${wide ? '横幅' : '竖幅'}电影画面。不分格，不拼图，没有字幕，没有边框。`,
    soft: '含蓄、克制，不直接画出伤害、血和裸露：用表情、手和东西来说这一刻。',
    and: '、',
  },
  en: {
    person: (one) =>
      `A character sheet, wide. Left half: a close-up of ${one.name}'s face, facing the camera, calm. Right half: the same person, full body, standing and facing the camera, the whole outfit and shoes visible. The same face, hair and clothes in both halves. Plain light grey background, soft even light, sharp detail, no text.\n${one.name}: ${one.look}`,
    place: (one) => `An empty place, nobody in it, wide angle, its whole layout clear. No text.\n${one.name}: ${one.look}`,
    thing: (one) =>
      `One thing, alone before a plain light grey background, its details clear. No text that does not belong to it.\n${one.name}: ${one.look}`,
    other: 'Make it another person: a face quite unlike the one before, everything else as asked.',
    later: (one) =>
      one.kind === 'person'
        ? `The reference picture is ${one.of}. ${one.name} is the same person, later: the same face, known again at a glance. Hair, age, clothes and wounds are as it is said below, not as in the reference picture.`
        : `The reference picture is ${one.of}. ${one.name} is the same ${one.kind}, later: ${
            one.kind === 'place' ? 'its layout is as it was' : 'known again at a glance'
          }, and only what is said below has changed.`,
    change: (how) => `Draw the reference picture again, laid out the same, still the same one; change only this: ${how}`,
    texture: (style) => `Look (texture and colour only): ${style}`,
    like: (n) => `Reference picture ${n} is the picture before: take its place, camera and light.`,
    is: (n, one) =>
      `Reference picture ${n} is ${one.name}${
        one.kind === 'person' && one.sheet !== false ? ' (the face and the whole figure of the same person)' : ''
      }.`,
    only: (names) =>
      `${
        names.length ? `The only people one can recognise in it: ${names.join(', ')}.` : 'Nobody of the main people of this story is in it.'
      } Others (guests, passers-by) are there as it is said above; where none are named, nobody else is.`,
    same: 'Faces, hair and clothes exactly as in the reference pictures. They only show who and where: do not draw a sheet, no panels.',
    frame: (wide) =>
      `One single picture: one moment, one camera, one whole ${
        wide ? 'wide' : 'upright'
      } film frame. No panels, no strip, no split screen, no subtitles, no border.`,
    soft: 'Restrained: no injury, blood or nudity is shown; tell this moment by faces, hands and things.',
    and: ', ',
  },
};
const ratioOf = (story) => (story.episode?.aspect === '16:9' ? '16:9' : '9:16');
/** One picture of a scene: its words with the names in them, which reference is who, and who alone is to be recognised. `most`: references the service takes; `ahead`: the files of the pictures that are being made, by their key. */
function told(story, about, one, most, ahead) {
  const say = SAYS[chinese(story) ? 'zh' : 'en'];
  const like = one.like ? about.pictures.get(one.like) : null;
  const faces = one.shows
    .map((name) => about.looks.find((look) => look.name === name))
    .map((look) => (look.picture ? look : { ...look, picture: ahead.get(lookKey(look.name)), coming: true })); // drawn in the same lot, before it (`lately`)
  const order = { person: 0, place: 1, thing: 2 };
  const refs = [
    ...(like ? [{ path: ahead.get(like.key) ?? (like.state === 'made' ? like.now : like.item), says: say.like }] : []),
    ...[...faces].sort((a, b) => order[a.kind] - order[b.kind]).map((look) => ({ path: look.picture, says: (n) => say.is(n, look) })),
  ].slice(0, Math.max(1, most));
  const people = faces.filter((look) => look.kind === 'person').map((look) => look.name);
  let prompt = one.prompt;
  const called = faces.flatMap(({ name, of }) => [[name, name], ...(of ? [[of, name]] : [])]); // whoever has another look in this scene is called by it
  for (const [name, now_] of called.sort(([a], [b]) => b.length - a.length)) prompt = prompt.replaceAll(`@${name}`, now_);
  prompt = prompt.replace(/@(?=\p{L})/gu, ''); // somebody who is named and not shown: whoever draws would write the sign
  return {
    prompt: [
      prompt,
      refs.map((ref, n) => ref.says(n + 1)).join(''),
      refs.length ? say.same : '',
      say.only(people),
      say.texture(about.style),
      say.frame(ratioOf(story) === '16:9'),
    ]
      .filter(Boolean)
      .join('\n'),
    refs: refs.map((ref) => ref.path),
    ratio: ratioOf(story),
    faces: Object.fromEntries(faces.map((look) => [look.name, look.picture])),
    base: [
      ...(like && (ahead.has(like.key) || like.state !== 'made') ? [like.key] : []),
      ...faces.filter((look) => look.coming).map((look) => lookKey(look.name)),
    ],
  };
}
/** A picture that came with somebody's story, asked for once more as they have asked for it (plugins/story/made.mjs), by what of theirs is there. */
async function asTheyDid(root, item, wish, most) {
  const made = item && recordOf((await madeWith(root))[item], (path) => (existsSync(join(root, path)) ? path : null));
  if (made?.kind !== 'image') return null;
  const ratio = /^\d{1,2}:\d{1,2}$/.test(made.settings?.ratio ?? '') ? made.settings.ratio : undefined;
  return { prompt: wish ? `${made.prompt}\n${wish}` : made.prompt, refs: (made.from ?? []).slice(0, most), ...(ratio ? { ratio } : {}) };
}
/** A picture of a scene (from 1) as its plan has it, for whoever wants another one and not this one changed. Null: nobody has planned it here, or what it goes by is not there. */
export async function anewFrom(at, { scene, picture: number, how = '', pick = null }) {
  const { about, held } = await progress(at.root);
  const item = held?.studio?.clips?.[scene]?.pictures?.[number - 1]?.item;
  const one = item && [...(about?.pictures.values() ?? [])].find((one) => one.now === item && !one.came);
  const most = forScenes(await serviceFor('image', pick))?.model.spec?.refs ?? 1;
  const wish = String(how).trim().slice(0, 600);
  if (!one) return asTheyDid(at.root, item, wish, most);
  if (!one.prompt || one.open?.length) return null;
  const { prompt, refs, ratio } = told(held, about, one, most, new Map());
  return refs.every((path) => path && existsSync(join(at.root, path)))
    ? { prompt: wish ? `${prompt}\n${wish}` : prompt, refs, ratio }
    : null;
}
/** `ahead`: the files of the looks that are being made, by their key: somebody as they are later waits for the first look. */
function toldLook(story, about, look, how, again, ahead) {
  const say = SAYS[chinese(story) ? 'zh' : 'en'];
  const from = how && look.picture;
  const first = look.of && (ahead.get(lookKey(look.of)) ?? look.first);
  return {
    prompt: [
      from ? say.change(how) : first ? say.later(look) : '',
      say[look.kind](look),
      !from && again && !first ? (look.kind === 'person' ? say.other : '') : '',
      !from && how ? how : '',
      say.texture(about.style),
    ]
      .filter(Boolean)
      .join('\n'),
    refs: from ? [look.picture] : first ? [first] : [],
    ratio: '4:3',
    faces: {},
    base: first && ahead.has(lookKey(look.of)) ? lookKey(look.of) : null,
  };
}
export const argsOf = (order) =>
  order.kind !== 'image'
    ? soundArgs(order)
    : {
        out: order.out,
        prompt: order.soft ? `${order.prompt}\n${SAYS[order.zh ? 'zh' : 'en'].soft}` : order.prompt,
        ratio: order.ratio,
        size: sizeOf(order.model),
        ...(order.quality ? { quality: order.quality } : {}),
        ...(order.refs.length ? { ref: order.refs } : {}),
      };

/** A picture or a sound that comes while an assistant works here is not the assistant's: taking its turn back leaves what was paid for. */
export const comes = async (root, path) => {
  for (let twice = 0; twice < 2; twice += 1) await toldWrite(join(root, path), null, { follows: false });
}; // the folder's watch may see one file two times, as it begins and as it is whole

const ffmpeg = (args) =>
  new Promise((done, fail) => {
    const run = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
    let said = '';
    run.stderr.on('data', (d) => {
      said += d;
    });
    run.on('error', fail);
    run.on('close', (code) => (code ? fail(new Error(said.slice(0, 200))) : done()));
  });
const copying = new Map(); // by the name of the copy: the pictures of a scene leave together and go by the same faces
/** References go along with every picture: large ones as a small copy in Studio's own folder, else a story sends hundreds of megabytes. What is sent for each, by its path. */
export const copies = async (root, refs) =>
  Object.fromEntries(
    (await Promise.all(refs.map(async (path) => [path, await small(root, path)]))).filter(([path, copy]) => copy !== path),
  );
async function small(root, path) {
  const from = join(root, path);
  const { size, mtimeMs } = await stat(from);
  if (size < 600_000) return path;
  const copy = `.openfilm/refs/${createHash('sha256').update(`${path} ${size} ${mtimeMs}`).digest('hex').slice(0, 16)}.jpg`;
  if (existsSync(join(root, copy))) return copy;
  const to = join(root, copy);
  if (!copying.has(to))
    copying.set(
      to,
      copied(root, from, copy).finally(() => copying.delete(to)),
    );
  return (await copying.get(to)) ? copy : path;
}
/** False: it could not be made. */
async function copied(root, from, copy) {
  await mkdir(join(root, '.openfilm/refs'), { recursive: true });
  const part = `${join(root, copy)}.${randomUUID().slice(0, 6)}.jpg`;
  try {
    await ffmpeg([
      '-i',
      from,
      '-vf',
      "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease",
      '-frames:v',
      '1',
      '-q:v',
      '3',
      part,
    ]);
    await rename(part, join(root, copy));
    return true;
  } catch {
    await rm(part, { force: true });
    return false;
  }
}

// ---------------------------------------------------------------- what there is to be made, and its price

const busyKeys = (orders) => {
  const going = new Set(orders.filter((one) => one.kind === 'batch' && one.state === 'running').map((one) => one.id));
  return new Set(
    orders.filter((one) => one.batch && (one.state === 'sent' || (one.state === 'agreed' && going.has(one.batch)))).map((one) => one.key),
  );
};
const lookKey = (name) => `look:${name}`;
/** One scene, or the several of a new way (`whatif`). */
const scenesOf = (scene) => (Array.isArray(scene) ? scene : [scene]);
/** What a press of this kind would make now. `keys`: only these; `how`: a wish for a face. */
function wanted(where, orders, what, { keys = [], names = [], scene = '' } = {}) {
  const { about } = where;
  if (!about?.there || about.wrong.length) return [];
  const busy = busyKeys(orders);
  const list = [...about.pictures.values()].filter((one) => !one.page && !busy.has(one.key)); // a page is drawn here, no service is asked for it
  /* what one of them begins from and is not there, or no longer right, comes along and is made first: else it would be drawn from the old one */
  const whole = (some) => {
    const all = new Set();
    const take = (one) => {
      if (!one || all.has(one) || busy.has(one.key)) return;
      const like = one.like && about.pictures.get(one.like);
      if (like && like.state !== 'made') take(like);
      all.add(one);
    };
    some.forEach(take);
    return [...all];
  };
  if (what === 'looks' || what === 'face') {
    const open =
      what === 'looks'
        ? about.looks.filter((one) => !one.picture && about.due.has(one.name))
        : about.looks.filter((one) => names.includes(one.name));
    const firsts = about.looks.filter((one) => !one.picture && open.some(({ of }) => of === one.name)); // who is drawn later is drawn from them
    return [...new Set([...firsts, ...open])].filter((one) => !busy.has(lookKey(one.name)));
  }
  if (what === 'sample') return whole(list.filter((one) => one.state === 'missing' && one.scene === where.story.scenes[0]));
  if (what === 'scene') {
    const seen = new Set(
      scenesOf(scene).flatMap((id) =>
        (about.plans[id]?.views ?? []).map((view) => (view.show.includes('.') ? view.show : `${id}.${view.show}`)),
      ),
    );
    return whole(list.filter((one) => one.state !== 'made' && (scenesOf(scene).includes(one.scene) || seen.has(one.key))));
  }
  if (what === 'all') return whole(list.filter((one) => one.state === 'missing' && (!keys.length || keys.includes(one.key))));
  if (what === 'old') return whole(list.filter((one) => one.state === 'old' && (!keys.length || keys.includes(one.key))));
  return what === 'again' ? whole(list.filter((one) => one.now && keys.includes(one.key))) : [];
}
/** Things and places that only the plan of the first scene has named, when everybody was drawn already: they are made with its pictures, by the same press. Not where one of them was tried before. */
function lately(where, orders) {
  const { about, mode } = where;
  if (mode === 'auto' || !about?.there || !wanted(where, orders, 'sample').length) return [];
  const due = about.looks.filter((one) => about.due.has(one.name));
  const lacks = due.filter((one) => !one.picture);
  const tried = (name) => orders.some((one) => one.key === lookKey(name) && one.state !== 'dropped');
  return due.some((one) => one.kind === 'person' && one.picture) &&
    lacks.every((one) => one.kind !== 'person' && !one.of && !tried(one.name))
    ? lacks
    : [];
}
/** What an order waits for: the picture it begins from, and what it shows that is drawn in the same lot. */
const basesOf = (one) => [one.base ?? []].flat();
const WHAT = new Set(['looks', 'face', 'hear', 'voice', 'sample', 'scene', 'all', 'old', 'again']);
/** The services that speak and make music now: the chosen ones, and by `of` those the voices of this story belong to. */
async function services(sound, usual = () => null) {
  const [tts, music, sfx] = await Promise.all(['tts', 'music', 'sfx'].map(async (kind) => (await serviceFor(kind)) ?? usual(kind)));
  const of = {};
  for (const one of sound?.people ?? [])
    for (const voice of Object.values(one.voices))
      if (voice && !Object.hasOwn(of, whose(voice))) of[whose(voice)] = await speakerOf(voice, serviceFor);
  return { tts, music, sfx, of };
}
const sounds = (at, where, orders, what, more) => {
  const busy = busyKeys(orders);
  const waits = new Set(unasked(at, where.sound).map((one) => one.out));
  /* the free library first */ return wantedSounds(where.sound, what, { ...more, first: where.story?.scenes[0] }).filter(
    (one) => !busy.has(one.key) && !waits.has(one.key),
  );
};
const amountOf = (each, count, currency) => (each === null ? null : shown(each * count, currency));
/** What a press is paid in: as its pictures are, or as what is heard is where there are none. Whatever is billed in something else is named beside it (sound.mjs `sumOf`). */
const paidWith = (service, speak) => (service ?? speak?.tts ?? speak?.music)?.price?.currency ?? 'USD';
/** Seconds one picture took with this model, as measured in this project; null: nothing was measured yet. */
function measured(orders, model) {
  const took = orders
    .filter((one) => one.batch && one.state === 'made' && one.sentAt && one.model === model)
    .slice(-40)
    .map((one) => (Date.parse(one.madeAt) - Date.parse(one.sentAt)) / 1000)
    .filter((seconds) => seconds < 300); // what took longer was held back before it began (queue.mjs)
  return took.length ? took.reduce((sum, one) => sum + one, 0) / took.length : null;
}
const lane = new Map();
const laneOf = ({ via, kind }) => {
  const name = `${via} ${kind}`;
  const own = via === ACCOUNT;
  if (!lane.has(name)) lane.set(name, { most: kind === 'music' ? 2 : own ? Infinity : LANES.first, now: 0, calm: 0, until: 0 });
  const one = lane.get(name);
  one.top = own ? atOnce() : LANES.most;
  one.most = Math.min(one.most, one.top);
  return one;
}; // pictures take a minute and voices seconds: neither waits for the other
/** The account has room for one more, whatever it is; a line that is spoken takes a second and no picture's place. */
const room = ({ via, kind }) =>
  via !== ACCOUNT ||
  kind === 'tts' ||
  [...lane].reduce((sum, [name, one]) => sum + (name.startsWith(`${ACCOUNT} `) && !name.endsWith(' tts') ? one.now : 0), 0) < atOnce();
const lasts = (count, each, on) => (each === null || !count ? null : Math.ceil(Math.ceil(count / Math.min(count, laneOf(on).most)) * each));
const GUESS = { tts: 4, music: 35, sfx: 12 }; // seconds, until one was measured
/** Without credits by the plan as it is now: also one that was ordered while it still had a price. */
const ofPlan = (one) => one.kind === 'image' && one.via === ACCOUNT && covered(one.model);
/** Seconds until the last of these begins where our server holds them back, each behind the one before it (queue.mjs): it says when for those it knows, and the others follow as far apart. 0: it does not. */
function heldBack(items) {
  const line = items.flatMap((one) => beginsAt(one.id) ?? []).sort((a, b) => a - b);
  if (!line.length) return 0;
  const apart = (line.at(-1) - line[0]) / Math.max(1, line.length - 1);
  const behind = items.filter((one) => one.state === 'agreed').length;
  return Math.ceil((line.at(-1) - Date.now() + apart * behind) / 1000);
}
/** Seconds until these are made: the lanes run beside each other, the longest counts. */
function lastAll(orders, items) {
  const lanes = new Map();
  for (const one of items) {
    const name = `${one.via} ${one.kind}`;
    lanes.set(name, [...(lanes.get(name) ?? []), one]);
  }
  let most = null;
  for (const list of lanes.values()) {
    const [one] = list;
    const usual = lasts(list.length, measured(orders, one.model) ?? GUESS[one.kind] ?? null, one);
    const held = heldBack(list);
    if (usual === null && !held) return null;
    most = Math.max(most ?? 0, usual ?? 0, held);
  }
  return most;
}

// ---------------------------------------------------------------- a person's press

/** Makes what is missing of this kind, pictures and sounds; `agree`: with it the faces and voices that are there are said to be right; `mute`: the pictures alone; `itself`: the Studio begins it before anybody has asked. Null: there is nothing to make, or `itself` would go beyond what the person was told. What is on its way is not ordered again. */
export async function draw(
  at,
  { what, keys = [], names = [], scene = '', how = '', agree = false, mute = false, itself = false, by = 'person', as = what },
) {
  if (!WHAT.has(what)) throw refuse('nothing_open');
  if (agree) await agreed(at);
  let where = await progress(at.root);
  if (!where.held || !where.about.there) throw refuse('nothing_open');
  let speak = await services(where.sound);
  if (!mute && ['looks', 'hear', 'sample', 'scene', 'all'].includes(what) && (await propose(at, where.sound, speak.tts))) {
    where = await progress(at.root);
    speak = await services(where.sound);
  }
  if (what === 'all' && !mute && where.sound.lines.some((line) => line.language === where.sound.own && line.state === 'missing')) {
    await agreeVoices(at, null, where.sound.own);
    where = await progress(at.root);
  }
  const before = await read(at.project);
  const service = priced(before, await serviceFor('image'));
  const { about, held } = where;
  const wish = String(how).trim().slice(0, 600);
  if (
    what === 'scene' &&
    scenesOf(scene).some((id) => where.story.scenes.includes(id) && !(about.plans[id]?.there && !about.plans[id].wrong.length))
  )
    throw refuse('plans_open');
  const list = service || !keys.length ? wanted(where, before, what, { keys, names, scene }) : [];
  const heard = mute ? [] : sounds(at, where, before, what, { keys, names, scene, services: speak });
  if (!list.length && !heard.length) return null;
  if (!service && list.length) {
    if (!heard.length || !['hear', 'voice'].includes(what)) throw refuse('no_image');
  }
  const looks = what === 'looks' || what === 'face';
  const late = what === 'sample' && agree && list.length ? lately(where, before) : [];
  const isLate = (name) => late.some((one) => one.name === name);
  const begun = about.begun || (late.length > 0 && about.looks.every((one) => one.agreed || !about.due.has(one.name) || isLate(one.name)));
  const drawer = looks ? service : forScenes(service);
  if (!looks && list.length && (!begun || list.some((one) => !one.open.every(isLate)))) throw refuse('looks_open');
  if (what === 'all' && !keys.length && where.pictures.planned < where.pictures.scenes) throw refuse('plans_open');
  const paying = paidWith(service, speak);
  const costs = (one) => (looks && ((wish && one.picture) || one.of) ? redrawOf(service) : eachOf(service, looks)) ?? 0;
  const ofFace = eachOf(service, true) ?? 0;
  const sum = list.reduce((all, one) => all + costs(one), ofFace * late.length) + sumOf(heard, speak, paying).sum;
  if (itself && !within(at.root, sum, paying)) return null;
  toldOf(at.root, sum, paying, by);
  const batch = {
    id: newId(),
    kind: 'batch',
    what: as,
    state: 'running',
    at: now(),
    by,
    ...(what === 'scene' ? { scene: scenesOf(scene)[0] } : {}),
    each: looks && list.length === 1 ? costs(list[0]) : eachOf(service, looks),
    currency: paidWith(service, speak),
    via: drawer?.provider.id ?? '',
    model: drawer?.model.id ?? '',
    count: late.length + list.length + heard.length,
  };
  const drawing = [...late.map((one) => ({ one, look: true })), ...list.map((one) => ({ one, look: looks }))];
  const ids = new Map(drawing.map(({ one }) => [one, newId()]));
  const lookFile = (one) => `${lookOut(one.name)}-${ids.get(one).slice(0, 6)}`;
  const coming = Object.fromEntries(late.map((one) => [one.name, `assets/image/${lookFile(one)}.png`]));
  const outOf = ({ one, look }) =>
    look
      ? lookFile(one)
      : what === 'again' && one.state === 'made'
      ? `${one.out}-again-${ids.get(one).slice(0, 6)}`
      : late.length
      ? `${one.scene}-p${one.id}-${one.fromWith(coming)}`
      : one.out;
  const ahead = new Map(
    [
      ...before
        .filter((one) => one.batch && one.kind === 'image' && Boolean(one.look) === looks && ['agreed', 'sent'].includes(one.state))
        .map((one) => [one.key, one.out]),
      ...drawing.map((it) => [it.look ? lookKey(it.one.name) : it.one.key, outOf(it)]),
    ].map(([key, out]) => [key, `assets/image/${out}.png`]),
  );
  const drawn = drawing.map((it) => {
    const { one, look } = it;
    const { provider, model } = look ? service : drawer;
    const id = ids.get(one);
    const told_ = look ? toldLook(held, about, one, wish, what === 'face', ahead) : told(held, about, one, model.spec?.refs ?? 1, ahead);
    return {
      id,
      kind: 'image',
      batch: batch.id,
      by,
      at: now(),
      state: 'agreed',
      attempt: 1,
      via: provider.id,
      model: model.id,
      name: model.name,
      maker: provider.name,
      currency: batch.currency,
      zh: chinese(held),
      ...(look
        ? {
            key: lookKey(one.name),
            look: one.name,
            words: wordsOf(one, about.style, ahead.get(lookKey(one.of))),
            scene: '',
            out: outOf(it),
            ...(isLate(one.name) ? { each: ofFace, yes: true } : {}), // the press was a yes to it, too
          }
        : { key: one.key, scene: one.scene, out: outOf(it) }),
      ...(model.spec?.qualities?.includes('medium') ? { quality: 'medium' } : {}),
      how: wish,
      ...told_,
    };
  });
  const orders = [
    ...ordersFor(heard, speak, () => ({ id: newId(), batch: batch.id, by, at: now(), state: 'agreed', attempt: 1 })),
    ...drawn,
  ];
  if (!orders.length) throw refuse('no_tts'); // voices first: with them every picture knows how long it stands
  if (!looks && list.length)
    await arrange(at, [...new Set([...list.map((one) => one.scene), ...(what === 'all' ? where.story.scenes : [])])]);
  if (what !== 'face') await sounding(at);
  const mine = new Set(orders.map((one) => one.key));
  const said = await change(at.project, (all) => {
    const busy = busyKeys(all);
    if (orders.some((one) => busy.has(one.key))) return false; // the same press a moment ago
    for (const one of all)
      if (one.batch && mine.has(one.key) && ['agreed', 'failed', 'unsure'].includes(one.state)) {
        one.was = one.state;
        one.state = 'dropped';
      } // what an earlier lot has left open is this one's now
    all.push(batch, ...orders);
    return true;
  });
  at.changed();
  if (!said) return null;
  const going = run(at, batch.id);
  void going;
  return { batch: batch.id, order: orders[0].id, going };
}
/** One face drawn anew for an assistant; it is there when this answers. */
export async function face(at, name, how) {
  // being drawn just now: the wish is about what comes of it, and is done as soon as that is there
  for (const end = Date.now() + 90_000; Date.now() < end && busyKeys(await read(at.project)).has(lookKey(name)); )
    await new Promise((done) => setTimeout(done, 400));
  const drawn = await draw(at, { what: 'face', names: [name], how, by: 'assistant' });
  if (!drawn) throw refuse('nothing_open');
  await drawn.going;
  return (await read(at.project)).find((one) => one.id === drawn.order);
}
/**
 * Everything was handed over, and who and where stands there now: their faces and places are drawn at once, beside the writing of the scenes and the plan of
 * the first, which need none of them; and once all is written, a line of everybody is spoken. The same for the same price as when the assistant comes to it
 * (`drawOn`): it finds them there, and looks at them as ever. Only once, and only within what the person was told: what was refused or lost, and what would
 * cost more, is the assistant's to hear and to say.
 * True: something is on its way.
 */
export async function drawAhead(at) {
  const { mode, about, story, writing } = await progress(at.root);
  if (mode !== 'auto' || !about?.there || about.wrong.length || about.agreed) return false;
  const orders = await read(at.project);
  const tried = new Set(orders.flatMap((one) => (one.batch && one.look ? [one.look] : [])));
  const lacks = about.looks.filter((one) => !one.picture);
  if (lacks.length && !lacks.some((one) => tried.has(one.name)))
    return Boolean(await draw(at, { what: 'looks', mute: true, itself: true, by: 'assistant' }));
  if (lacks.length || story.unwritten.length || isWriting(writing)) return false;
  return Boolean(await firstHeard(at, true));
}
/** A line of everybody where their faces came before there was one (`drawAhead`). Null: they were heard already, or nobody speaks here. */
const firstHeard = async (at, itself = false) =>
  (await read(at.project)).some((one) => one.batch && one.kind === 'tts') ? null : draw(at, { what: 'hear', itself, by: 'assistant' });
/** The next lot for an assistant that was asked to draw the pictures: the faces, then the first scene, then the rest. It answers when that is done, or after `wait` with how far it is. */
export async function drawNext(at, { agree = false, scene = '', auto = false, wait = 90_000 } = {}) {
  if (scene) return drawScene(at, scene, { agree, wait });
  if (auto) return drawOn(at, { agree, wait });
  if (agree) await agreed(at);
  let stands = await pictures(at, 'en');
  const going = stands.run?.state === 'running' ? stands.run.what : null;
  const late = stands.offers.sample?.late; // without a yes it is drawn alone
  const what =
    going ?? (late && !agree ? 'looks' : ['looks', 'sample', 'all'].find((one) => stands.offers[one] && !stands.offers[one].blocked));
  if (stands.run?.state !== 'running') {
    if (!stands.agreed && what !== 'looks' && !late) return { what: null, blocked: 'looks' };
    if (!what)
      return { what: null, blocked: Object.values(stands.offers).find((one) => one?.blocked)?.blocked ?? (stands.agreed ? null : 'looks') };
    await draw(at, { what, agree: Boolean(late) && agree, by: 'assistant' });
  }
  if (what === 'sample' && stands.part !== 'first' && stands.planned < stands.scenes) return { what, state: 'running', meanwhile: true }; // there is something to plan until it is there
  for (const end = Date.now() + wait; Date.now() < end; ) {
    stands = await pictures(at, 'en');
    if (stands.run.state !== 'running') break;
    await new Promise((done) => setTimeout(done, 1000));
  }
  return { what: stands.run.what, ...stands.run };
}
/**
 * The next lot where the person has left everything to the assistant: whatever still lacks, also what has gone out of date. What the service
 * has refused, or never answered, is not sent again by itself: it may have been paid, and nobody is there to say so. `over`: nothing is left
 * that can be made; `lacks`: what could not be, and why.
 */
async function drawOn(at, { agree, wait }) {
  if (agree) {
    const heard = await firstHeard(at).catch(() => null);
    if (heard) await Promise.race([heard.going, new Promise((done) => setTimeout(done, wait))]);
    await agreed(at);
  }
  let stands = await pictures(at, 'en');
  let tried = new Map(); // what was sent last for each, picture or sound, and what came of it
  const look = async () => {
    stands = await pictures(at, 'en');
    tried = new Map((await read(at.project)).filter((one) => one.batch && one.key && one.state !== 'dropped').map((one) => [one.key, one]));
  };
  await look();
  const gone = (key) => ['failed', 'unsure'].includes(tried.get(key)?.state);
  const TOLD = ['looks', 'hear', 'sample', 'old', 'all', 'again']; // the last: what it has marked itself as somebody else
  const lacks = () =>
    [
      ...stands.failed,
      ...stands.looks.filter((one) => one.state === 'failed'),
      ...[...tried.values()]
        .filter((one) => one.kind !== 'image' && gone(one.key))
        .map((one) => ({
          scene: one.scene,
          said: `${{ tts: `a line of ${one.who || 'the narrator'}`, music: 'its music', sfx: 'a sound' }[one.kind]}: ${reason(one.why).en}`,
        })),
    ].map(({ scene, name, said }) => ({ scene, name, said }));
  let ended = stands.run?.state === 'stopped' && stands.run.left > 0 && stands.run.why === 'user' ? stands.run : null;
  if (ended) {
    await goOn(at, ended.id);
    await look();
  } // they have asked for it again
  let what = stands.run?.state === 'running' ? stands.run.what : null;
  if (!what && !TOLD.some((one) => stands.offers[one]) && listening(at.project)) {
    await Promise.race([until(), new Promise((done) => setTimeout(done, wait))]);
    await look();
  } // the last voices are still being listened to
  if (!what) {
    const lost = new Set(stands.looks.filter((one) => one.state === 'failed' && one.paid).map((one) => one.name));
    for (const one of TOLD) {
      const offer = stands.offers[one];
      if (!offer) continue;
      if (offer.blocked === 'service') throw refuse('no_image');
      if (offer.blocked) {
        if (one === 'all' && offer.blocked === 'sample') {
          /* the first scene cannot be finished: on without it */
        } else continue;
      }
      const first = one === 'looks' || one === 'hear';
      if (!first && !stands.agreed) return { what: null, blocked: 'looks' };
      if (one === 'looks') {
        const names = stands.looks.filter((look) => !look.picture && !lost.has(look.name)).map((look) => look.name);
        if (!names.length) return { what: null, blocked: 'looks', lacks: lacks() };
      }
      const open = offer.keys.filter((key) => !gone(key));
      const keys = first ? [] : open;
      if (one !== 'looks' && !open.length) continue;
      if (one === 'all' && stands.planned < stands.scenes) continue;
      if (await draw(at, { what: one === 'sample' ? 'all' : one, keys, by: 'assistant', as: one })) {
        what = one;
        break;
      }
    }
    if (!what) return { what: null, over: stands.over, blocked: stands.agreed ? null : 'looks', lacks: lacks() };
  }
  if (what === 'sample' && stands.part !== 'first' && stands.planned < stands.scenes) return { what, state: 'running', meanwhile: true };
  for (const end = Date.now() + wait; Date.now() < end; ) {
    stands = await pictures(at, 'en');
    if (stands.run.state !== 'running') break;
    await new Promise((done) => setTimeout(done, 1000));
  }
  await look();
  return { ...stands.run, over: stands.over, lacks: lacks() };
}
/** What is still to be made, for the button that hands it over and for the assistant that says it: minutes of story, pictures, whether it is heard, and the price of what has one. */
export async function left(at) {
  const [orders, where] = await Promise.all([at ? read(at.project) : [], at ? progress(at.root) : null]);
  /* before there is a story also for whoever has not signed in: what the account makes it with */ const draws = await serviceFor('image');
  const usual = at || draws ? () => null : preset;
  const service = priced(orders, draws ?? (await usual('image')));
  const { size, about, held, sound } = where ?? {};
  const speak = await services(sound, usual);
  const { came } = where ?? {};
  const looks = about?.there ? about.looks.filter((one) => !one.picture).length : null;
  const planned = about ? [...about.pictures.values()] : [];
  const clips = held?.studio.clips ?? {};
  const open = Object.values(about?.plans ?? {})
    .filter((plan) => !(plan.there && !plan.wrong.length) && !clips[plan.scene]?.pictures?.length && !clips[plan.scene]?.source)
    .reduce((sum, plan) => sum + plan.most, 0);
  const all =
    where?.outline && (!where.story || where.story.unwritten?.length)
      ? (where.outline.agreed ? where.outline.value?.pictures : null) ?? size?.pictures ?? FIRST.pictures
      : null;
  /* until all is written, the number that was agreed to */ const scenes =
    all !== null
      ? Math.max(0, all - USUAL.looks - planned.filter((one) => one.now).length)
      : held
      ? Math.max(0, planned.filter((one) => one.state !== 'made').length + open - (about?.there || came ? 0 : USUAL.looks))
      : FIRST.pictures - USUAL.looks;
  const faces = looks ?? (came ? 0 : USUAL.looks);
  const line = { kind: 'tts', seconds: 3.2, signs: 14 };
  const said = held
    ? sound.lines.filter((one) => !one.now).map((one) => ({ kind: 'tts', seconds: one.seconds, signs: one.words.length }))
    : Array.from({ length: size?.voices ?? FIRST.voices }, () => line);
  const music =
    came || (stocked() && !sound?.there)
      ? []
      : sound?.there
      ? /* also what the free library is still asked for: what it has not is made, and stopped short of the end when it was not said */ sound.pieces
          .filter((one) => !one.now)
          .map((one) => ({ kind: one.kind, seconds: one.seconds }))
      : Array.from({ length: USUAL.music }, () => ({ kind: 'music', seconds: 60 }));
  const heard = [...said, ...music].filter((one) => speak[one.kind]);
  const currency = paidWith(service, speak);
  const cost = sumOf(heard, speak, currency);
  const count = scenes + faces;
  const drawn = count > 0 ? reckon(service, count, faces) : null;
  /* and all that is written and thought on the way, with the account; what the assistant draws once more is paid out of what the rest has not taken (till.mjs) */
  const account = currency === CREDITS ? await turnsNow(at) : null;
  const thought = account ? wordsLeft(where, account) : 0;
  /* a scene nobody has planned yet may get a picture more than its share, and of the music a piece the free library has not is made: said before, or it stops short of the end */
  const unplanned = where?.story ? Object.values(about?.plans ?? {}).filter((plan) => !plan.there).length : SCENES;
  const more =
    account && drawn !== null && !came ? Math.round(unplanned * 0.7) * eachOf(service, false) + (sound?.there ? 0 : pieceOf(speak)) : 0;
  return {
    minutes: Math.max(1, Math.round((size?.seconds ?? FIRST.seconds) / 60)),
    pictures: count,
    voices: heard.filter((one) => one.kind === 'tts').length,
    music: heard.length > 0 && music.some((one) => speak[one.kind]),
    made: planned.filter((one) => one.now).length + (about?.looks.filter((one) => one.picture).length ?? 0),
    amount: drawn !== null || cost.known ? shown((drawn ?? 0) + cost.sum + thought + more, currency) : null,
    words: thought,
    unknown: [...new Set([...(count && service && drawn === null ? [service.provider.name] : []), ...cost.unknown])],
    currency,
    by: service?.provider.name ?? null,
  };
}
/**
 * With the account: the most it takes from here until the first scene can be played: its words, those of its people whom the outline puts there and its place,
 * its pictures, its voices. It holds for a long scene, too, because its pictures and whom they show are bounded (OPENING or FILMED, SHOWN). `at` null: a first story,
 * from its sentence on. Null: nobody says these prices.
 */
export async function ahead(at) {
  const [where, image, tts, turns] = await Promise.all([
    at ? progress(at.root) : null,
    serviceFor('image').then((one) => one ?? preset('image')),
    serviceFor('tts').then((one) => one ?? preset('tts')),
    turnsNow(at),
  ]);
  const service = priced(at ? await read(at.project) : [], image);
  const [look, picture] = [eachOf(service, true), eachOf(service, false)];
  if (!turns || look === null || picture === null || service.price.currency !== CREDITS) return null;
  const outline = where?.outline?.value;
  const said = JSON.stringify([outline?.nodes?.[outline.start]?.title, outline?.nodes?.[outline.start]?.what]);
  const met = outline ? Math.max(1, (outline.people ?? []).filter(({ name }) => name && said.includes(name)).length) : 3;
  const spoken = sumOf(
    Array.from({ length: 16 }, () => ({ kind: 'tts', seconds: 3.2, signs: 14 })),
    { tts },
    CREDITS,
  ).sum;
  const drawn = Math.min(SHOWN, met + 1) * look + (outline && lengthOf(outline) !== 'film' ? OPENING : FILMED) * picture; // one that has no outline yet is filmed, as every new one
  return { most: upTo((outline ? 0 : turns.outline) + turns.begin + drawn + spoken), currency: CREDITS };
}
const SCENES = 11; // of a first story, as they usually come out
const pieceOf = (speak) => costOf(speak.music?.price, 'music') ?? 0;
/** What is still to be written, planned and looked at when everything is handed over. */
function wordsLeft(where, turns) {
  const { outline, story, about } = where ?? {};
  const agreed = Boolean(outline?.agreed || story);
  return [
    outline?.value || story ? 0 : turns.outline,
    !agreed ? turns.begin : 0,
    !story || story.unwritten?.length ? turns.fine ?? turns.write : about?.there ? 0 : turns.people,
    turns.plans,
    turns.look,
  ].reduce((sum, one) => sum + (one ?? 0), 0);
}
const FIRST = { seconds: 240, pictures: 60, voices: 90 }; // a first story of the usual length (plan.mjs LENGTHS), as they came out so far
/** One scene for an assistant that was asked for that one. */
async function drawScene(at, scene, { agree, wait }) {
  let drawn = await draw(at, { what: 'scene', scene, agree, by: 'assistant' });
  if (!drawn) {
    const { run: going } = await pictures(at, 'en');
    if (going?.state !== 'running' || going.scene !== scene) return { what: null, blocked: null };
    drawn = { batch: going.id };
  }
  for (const end = Date.now() + wait; Date.now() < end; ) {
    const { run: now_ } = await pictures(at, 'en');
    if (now_.id !== drawn.batch || now_.state !== 'running') break;
    await new Promise((done) => setTimeout(done, 700));
  }
  const { run: at_ } = await pictures(at, 'en');
  return { ...at_ };
}
/** The scenes of one new way (`pominis story whatif`), all at once and nothing else of the story: every voice beside the pictures, the first scene first. Who speaks in it for the first time here is who they were. */
export async function drawWay(at, scenes, { wait = 90_000 } = {}) {
  const going = () =>
    read(at.project).then((all) => all.findLast((one) => one.kind === 'batch' && one.state === 'running' && one.scene === scenes[0]));
  if (!(await going())) {
    const { sound } = await progress(at.root);
    const speak = await services(sound);
    await propose(at, sound, speak.tts);
    await agreeVoices(at, [...new Set(sound.lines.filter((line) => scenes.includes(line.scene) && line.who).map((line) => line.who))]);
    for (const [service, kind] of [
      [await serviceFor('image'), 'image'],
      [speak.tts, 'tts'],
    ])
      if (service) {
        const lane_ = laneOf({ via: service.provider.id, kind });
        lane_.most = lane_.top;
      } // somebody waits for these few
    if (!(await draw(at, { what: 'scene', scene: scenes, by: 'assistant' }))) {
      const last = (await read(at.project)).findLast((one) => one.kind === 'batch' && one.scene === scenes[0]);
      return last ? lot(at, last.id, scenes) : { what: null };
    }
  }
  const { id } = (await going()) ?? (await read(at.project)).findLast((one) => one.kind === 'batch' && one.scene === scenes[0]);
  let now_ = await lot(at, id, scenes);
  for (const end = Date.now() + wait; now_.state === 'running' && Date.now() < end; ) {
    await new Promise((done) => setTimeout(done, 300));
    now_ = await lot(at, id, scenes);
  }
  return now_;
}
/** How far one lot is, what of it was not made, and what these scenes have cost so far. */
async function lot(at, id, scenes) {
  const orders = await read(at.project);
  const batch = orders.find((one) => one.id === id);
  const rows = orders.filter((one) => one.batch === id && one.state !== 'dropped');
  const row = (kind) => {
    const mine = rows.filter((one) => one.kind === kind);
    return { made: mine.filter((one) => one.state === 'made').length, of: mine.length };
  };
  return {
    what: 'scene',
    state: batch.state,
    said: batch.state === 'stopped' && batch.why !== 'user' ? reason(batch.why).en : '',
    kinds: { pictures: row('image'), voices: row('tts'), pieces: { made: 0, of: 0 } },
    paid: spentOf(
      orders.filter((one) => one.batch && scenes.includes(one.scene)),
      orders,
    ),
    lacks: rows
      .filter((one) => ['failed', 'unsure'].includes(one.state))
      .map((one) => ({ scene: one.scene, key: one.key, said: reason(one.why).en })),
  };
}
/** Another voice for somebody, and their line in it: this one, or the next that fits. It is heard before it is agreed to, and until then the old one goes on. */
export async function voice(at, name, { id = null, language = undefined, by = 'person' } = {}) {
  const { sound } = await progress(at.root);
  if (!sound) throw refuse('nothing_open');
  const service = await serviceFor('tts');
  if (!service) throw refuse('no_tts');
  const given = await another(at, sound, name, { id, language }, service);
  if (!given) throw refuse('voice_unknown', 422);
  at.changed();
  const drawn = await draw(at, { what: 'voice', names: [name], by });
  return { voice: given, ...(drawn ?? {}) };
}
/** The voices that fit somebody, the best first; the one they have is marked. */
export async function voicesFor(at, name, language) {
  const { sound } = await progress(at.root);
  const one = sound?.people.find((other) => other.name === name);
  const service = await serviceFor('tts');
  if (!one || !service) return [];
  const tongue = language ?? sound.own;
  const others = sound.people
    .filter((other) => other !== one)
    .map((other) => other.voices[tongue]?.id)
    .filter(Boolean);
  return ranked(await voicesOf(at.root, service), { ...(one.voice ?? {}), narrator: one.kind === 'narrator' }, tongue, others)
    .slice(0, 24)
    .map((voice) => ({
      id: voice.id,
      name: voice.name,
      gender: voice.gender,
      age: voice.age,
      about: voice.about.slice(0, 160),
      now: one.voices[tongue]?.id === voice.id,
      taken: others.includes(voice.id),
    }));
}
/** Music of the person's own that is louder than ours would drown who speaks in Play: a copy of it is made as loud as the package would. A quieter one is what they want. */
async function lowered(root, path, id) {
  const { lufs } = await measure(join(root, path)).catch(() => ({ lufs: null }));
  if (lufs === null || lufs <= MUSIC + 1) return path;
  const copy = `assets/audio/music/own-${id}-${createHash('sha256').update(path).digest('hex').slice(0, 6)}${extname(path)}`;
  await mkdir(join(root, 'assets/audio/music'), { recursive: true });
  await copyFile(join(root, path), join(root, copy));
  return (await level(root, copy, 'music')).path;
}
/** A sound file of the person's own, for a piece of music or a sound of the plan. */
export async function usePiece(at, id, path) {
  const { sound, held } = await progress(at.root);
  const piece = sound?.pieces.find((one) => one.id === id || one.out === id);
  if (!piece) throw refuse('nothing_open');
  if (!/^assets\/[^\0]+\.(m4a|mp3|wav|ogg|flac|aac)$/i.test(path) || path.split('/').includes('..') || !existsSync(join(at.root, path)))
    throw refuse('picture_gone');
  if (piece.kind === 'music') path = await lowered(at.root, path, piece.id);
  const { sounds: put_ = {} } = (await castOf(at.root)).heard ?? {};
  const operations =
    piece.kind === 'music'
      ? [
          { op: 'setMusic', music: piece.id, item: path },
          ...piece.scenes
            .filter((scene) => held.nodes[scene].music === undefined)
            .map((scene) => ({ op: 'setField', node: scene, field: 'music', value: piece.id })),
        ]
      : piece.scenes.map((scene) => {
          const had = (held.studio.clips[scene]?.sounds ?? []).filter((one) => one.item !== piece.now);
          return {
            op: 'setSounds',
            node: scene,
            sounds: [
              ...had,
              ...sound.plan.scenes[scene].sounds
                .filter((one) => piece.kind === 'sfx' && one.play === piece.id)
                .map((one) => ({ item: path, ...(one.line > 1 ? { from: one.line } : {}), ...(one.share ? { at: one.share } : {}) })),
              ...(piece.kind === 'bed' ? [{ item: path, loop: true }] : []),
            ].sort((a, b) => (a.from ?? 1) - (b.from ?? 1) || (a.at ?? 0) - (b.at ?? 0)),
          };
        });
  await put(at, held, operations);
  await castOf(at.root, (cast) => {
    cast.heard = {
      ...cast.heard,
      own: { ...cast.heard.own, [`${piece.kind}-${piece.id}`]: path },
      sounds: {
        ...put_,
        ...Object.fromEntries(
          piece.kind !== 'music'
            ? piece.scenes.map((scene) => [
                scene,
                [
                  ...new Set([
                    ...(put_[scene] ?? []),
                    ...(piece.kind === 'bed'
                      ? [`bed ${piece.id}`]
                      : sound.plan.scenes[scene].sounds.filter((one) => one.play === piece.id).map((one) => `${one.line} ${one.play}`)),
                  ]),
                ],
              ])
            : [],
        ),
      },
    };
  });
  await sounding(at);
  at.changed();
}
/** Yes to the faces and voices that are there, or to those of some of them. */
export async function agreed(at, names = null) {
  const { about, sound } = await progress(at.root);
  const looks = (about?.looks ?? []).filter((one) => one.picture && (!names || names.includes(one.name)));
  const deeds = [];
  await castOf(at.root, (cast) => {
    deeds.push(...changing(cast, { about, sound }, names));
    for (const one of looks) if (cast.people[one.name]) cast.people[one.name] = { ...cast.people[one.name], agreed: true };
  });
  await agreeVoices(at, names);
  await sounding(at);
  at.changed();
  return deeds;
}
/** Another face or another voice is taken back, or forth again. */
export async function backTo(at, deed) {
  let done = false;
  await castOf(at.root, (cast) => {
    done = exchange(cast, deed);
  });
  if (!done) throw refuse('nothing_open');
  await sounding(at);
  at.changed();
}
/** A picture of the person's own for somebody, or one of the earlier ones. */
export async function useFace(at, name, path) {
  const { about } = await progress(at.root);
  const look = about?.looks.find((one) => one.name === name);
  if (!look) throw refuse('nothing_open');
  if (!/^assets\/[^\0]+\.(png|jpe?g|webp)$/i.test(path) || path.split('/').includes('..') || !existsSync(join(at.root, path)))
    throw refuse('picture_gone');
  const before = look.earlier.includes(path);
  await castOf(at.root, (cast) => {
    const had = cast.people[name];
    cast.people[name] = {
      picture: path,
      agreed: false,
      ...(before ? { words: wordsOf(look, about.style) } : { brought: true }),
      earlier: earlier(had, path),
      last: lastFace(had),
    };
  });
  at.changed();
}
const earlier = (had, path) =>
  [...new Set([...(had?.earlier ?? []), ...(had?.picture ? [had.picture] : [])])].filter((one) => one !== path).slice(-40);
/** "One of these is not her": which pictures are meant, by an assistant that has looked or by the person; it costs nothing and orders nothing. */
export async function unlike(at, name, keys) {
  const { about } = await progress(at.root);
  const known = keys.filter((key) => {
    const one = about?.pictures.get(key);
    return one?.now && one.shows.includes(name);
  });
  await castOf(at.root, (cast) => {
    cast.unlike = {
      ...Object.fromEntries(Object.entries(cast.unlike).filter(([, who]) => who !== name)),
      ...Object.fromEntries(known.map((key) => [key, name])),
    };
  });
  at.changed();
  return known;
}
/** A picture stands still again; its film stays to be had at it. */
export async function still(at, scene, number) {
  await inTurn(at.root, async () => {
    const { held } = await progress(at.root);
    const had = held?.studio.clips[scene]?.pictures;
    if (!had?.[number - 1]) throw refuse('picture_unknown', 404);
    await put(
      at,
      held,
      had[number - 1].video
        ? [
            {
              op: 'setPictures',
              node: scene,
              pictures: had.map(({ video, ...one }, n) => (n === number - 1 || video === undefined ? one : { ...one, video })),
            },
          ]
        : [],
    );
    await ending(at);
  });
  at.changed();
}
/** A picture, or how it moves, is right for its line although the line says something else by now. */
export async function fits(at, scene, number) {
  const { held } = await progress(at.root);
  if (!held?.studio.clips[scene]?.pictures?.[number - 1]) throw refuse('picture_unknown', 404);
  await settleFit(at.root, held, [{ scene, number }]);
  at.changed();
}
/** What is on its way is made, nothing more is sent. */
export async function stop(at) {
  await change(at.project, (all) => {
    for (const one of all) if (one.kind === 'batch' && one.state === 'running') Object.assign(one, { state: 'stopped', why: 'user' });
  });
  at.changed();
}
/** On with what a stopped lot has left. */
export async function goOn(at, id) {
  const said = await change(at.project, (all) => {
    const one = all.find((other) => other.id === id && other.kind === 'batch' && other.state === 'stopped');
    if (!one) return false;
    one.state = 'running';
    delete one.why;
    return true;
  });
  at.changed();
  if (said) void run(at, id);
}

// ---------------------------------------------------------------- the making

const runs = new Map();
/** Something is on its way for some story. */
export const busy = () => (runs.size > 0 || live.size > 0) && !rests(live.size);
const run = (at, id) => alone(() => ran(at, id));
async function ran(at, id) {
  const key = `${at.project} ${id}`;
  if (runs.has(key)) return;
  let wake = () => {};
  runs.set(key, () => wake());
  const flights = new Set();
  let blind = 0;
  try {
    for (;;) {
      const all = await read(at.project);
      const batch = all.find((one) => one.id === id);
      if (!batch) return;
      const mine = all.filter((one) => one.batch === id);
      const open = batch.state === 'running' ? mine.filter((one) => one.state === 'agreed' && !live.has(`${at.project} ${one.id}`)) : [];
      const late = mine.filter((one) => one.asking || (one.state === 'made' && !one.put && !resting(one)));
      const asking = late.length > 0 || mine.some((one) => one.state === 'sent' && live.has(`${at.project} ${one.id}`)); // lost or landed in a crash: asked back, or put in its place, before the lot is done; so is one that is fetched by its number
      for (const one of late)
        if (!finishing.has(`${at.project} ${one.id}`) && !live.has(`${at.project} ${one.id}`))
          void finish(at, one.id).catch((error) => console.error(`making: ${error.message}`));
      if (batch.state === 'running' && !open.length && !flights.size && !asking) {
        await change(at.project, (orders) => {
          Object.assign(
            orders.find((one) => one.id === id),
            { state: 'done', doneAt: now() },
          );
        });
        return at.changed();
      }
      if (batch.state !== 'running' && !flights.size) return;
      const after = new Set(all.filter((one) => one.kind === 'batch' && one.state === 'running' && one.at > batch.at).map((one) => one.id));
      const later = new Set(
        all
          .filter((one) => after.has(one.batch) && one.state === 'agreed' && !basesOf(one).some((key) => busyKeys(all).has(key)))
          .map((one) => `${one.via} ${one.kind}`),
      ); // what was asked for last comes first
      const taken = busyKeys(all);
      const ready = (one) => !basesOf(one).some((key) => taken.has(key));
      const free = (one) => {
        const going = laneOf(one);
        return room(one) && going.now < going.most && going.until <= Date.now() && !later.has(`${one.via} ${one.kind}`);
      };
      const next = open.find((one) => free(one) && ready(one));
      const wait = Math.min(Infinity, ...open.map((one) => laneOf(one).until - Date.now()).filter((ms) => ms > 0));
      if (next) {
        const going = laneOf(next);
        const fits = await holds(at, next);
        if (!fits) {
          await change(at.project, (orders) => {
            Object.assign(
              orders.find((one) => one.id === next.id),
              fits === null ? { state: 'failed', why: 'base' } : { state: 'dropped' },
            );
          });
          at.changed();
          continue;
        }
        going.now += 1;
        const flight = make(at, next.id)
          .then(() => finish(at, next.id))
          .catch((error) => {
            console.error(`making: ${error.stack}`);
            return null;
          })
          .then((why) => {
            going.now -= 1;
            flights.delete(flight);
            blind = why === 'unsure' ? blind + 1 : why === 'made' ? 0 : blind;
          });
        flights.add(flight);
        continue;
      }
      await Promise.race([
        ...flights,
        new Promise((done) => {
          wake = done;
        }),
        new Promise((done) => setTimeout(done, wait < Infinity ? wait : flights.size ? 5000 : asking ? 600 : 250)),
      ]);
      if (blind >= LOST) {
        blind = 0;
        await halt(at, id, 'unsure');
      }
    }
  } catch (error) {
    console.error(`making: ${error.stack}`);
  } finally {
    runs.delete(key);
    at.changed();
  }
}
const halt = async (at, id, why) => {
  await change(at.project, (orders) => {
    const one = orders.find((other) => other.id === id);
    if (one.state === 'running') Object.assign(one, { state: 'stopped', why });
  });
  at.changed();
};
/** Whether this picture is still what was agreed to: the same faces, agreed. False: they have changed since, and it is asked for anew. Null: what it begins from was not made. */
export async function holds(at, order) {
  if (order.kind !== 'image') {
    const mine = order.kind === 'tts' ? (await castOf(at.root)).voices[order.language]?.[order.who] : null;
    return order.kind !== 'tts' || (mine?.via === order.via && mine.id === order.voice);
  } // somebody who has another voice since says nothing in the old one
  if (order.look) return order.refs.every((path) => existsSync(join(at.root, path))) || (order.base ? null : false);
  const cast = await castOf(at.root);
  if (!Object.entries(order.faces).every(([name, path]) => cast.people[name]?.agreed === true && cast.people[name].picture === path))
    return false;
  if (!order.refs.every((path) => existsSync(join(at.root, path)))) return null;
  return true;
}
/**
 * Online a sound is made as loud as the others in the maker's own tab (../web/tab/desk.mjs). Where nobody has one open, what was paid for is there and
 * its loudness waits; everything else goes on, and the lot comes to its end. When somebody opens the project again it is done (`resume`).
 */
const nobody = () => globalThis.pominisNobody?.() === true;
const resting = (one) => Boolean(one.waits) && nobody();
/** After an attempt: a picture goes to its place; one that was refused or came too early and cost nothing may go again; what stops them all stops the lot. */
const finishing = new Set();
export async function finish(at, id) {
  const key = `${at.project} ${id}`;
  if (finishing.has(key)) return null;
  finishing.add(key);
  try {
    return await finished(at, id);
  } finally {
    finishing.delete(key);
  }
}
/** A lot that had ended has something to send again. */
export const wake = async (at, batch) => {
  await change(at.project, (orders) => {
    const one = orders.find((other) => other.id === batch);
    if (one?.state === 'done') {
      one.state = 'running';
      delete one.doneAt;
    }
  });
  at.changed();
  void run(at, batch);
};
async function finished(at, id) {
  let order = (await read(at.project)).find((one) => one.id === id);
  if (!order) return null;
  const going = laneOf(order);
  const again = (more) =>
    change(at.project, (orders) => {
      const one = orders.find((other) => other.id === id);
      Object.assign(one, { state: 'agreed', attempt: one.attempt + 1, ...more });
      delete one.why;
      delete one.detail;
      delete one.code;
    });
  if (order.kind === 'tts' && order.state === 'unsure' && order.why !== 'silent') {
    // its answer was lost: the service is asked what became of it
    await settle(at, id, { asking: true });
    const became = await recall(at.root, { ...order, sentAt: order.sentAt ?? sentWhen(at.project, id, order.attempt) });
    // that nobody asks any more is written down together with what came of it: a program that ended between the two would leave a line that waits for the person, though its service could tell
    if (became === 'none' && (order.asked ?? 0) < 3) {
      await again({ asked: (order.asked ?? 0) + 1, asking: undefined });
      await wake(at, order.batch);
      return 'again';
    }
    if (became === 'found') {
      const file = `assets/audio/vo/${order.out}.mp3`;
      await settle(at, id, { state: 'made', file, madeAt: now(), why: undefined, recalled: true, asking: undefined });
      order = { ...order, state: 'made', file };
    } else await settle(at, id, { asking: undefined });
  }
  if (order.state === 'made' && order.kind !== 'image') {
    going.calm += 1;
    if (going.calm >= 6 && going.most < going.top) {
      going.most += 1;
      going.calm = 0;
    }
    if (order.put) return 'made';
    if (nobody()) {
      if (!order.waits) await settle(at, id, { waits: true });
      return 'made';
    }
    const { file, heard, odd } = await takeIn(at.root, order);
    if (odd === 'silent') {
      await rm(join(at.root, file), { force: true });
      await settle(at, id, { state: 'unsure', why: 'silent' });
      return 'silent';
    }
    const service = order.real > 0 ? null : await serviceFor(order.kind, { via: order.via, model: order.model });
    const cost = service ? costOf(service.price, order.kind, heard.given.seconds, order.signs ?? 0) : null;
    await change(at.project, (orders) => {
      Object.assign(
        orders.find((one) => one.id === id),
        { file, heard, put: true, waits: undefined, ...(cost === null ? {} : { each: cost }) },
      );
    });
    await sounding(at);
    at.changed();
    void billed(at, id);
    if (order.kind === 'tts' && !odd)
      void listen({ project: at.project, root: at.root, file, words: order.words, changed: () => at.changed() });
    return 'made';
  }
  if (order.state === 'made') {
    going.calm += 1;
    if (going.calm >= 6 && going.most < going.top) {
      going.most += 1;
      going.calm = 0;
    }
    let file = order.file;
    if (!file.endsWith('.png')) {
      const to = file.replace(/\.\w+$/, '.png');
      const part = join(at.root, dirname(to), `.${basename(to)}`); // seen only once it is whole: a page that read it half written showed that for as long as it was open
      await comes(at.root, to);
      try {
        await ffmpeg(['-i', join(at.root, file), '-frames:v', '1', part]);
        await rename(part, join(at.root, to));
      } finally {
        await rm(part, { force: true });
      }
      await stillKnown(at.root, file, to);
      await rm(join(at.root, file), { force: true });
      file = to;
    } // under the name the story knows
    if (order.look) {
      await castOf(at.root, (cast) => {
        const had = cast.people[order.look];
        if (had?.picture !== file)
          cast.people[order.look] = {
            picture: file,
            agreed: order.yes === true,
            words: order.words,
            earlier: earlier(had, file),
            last: lastFace(had),
          };
      });
      void copies(at.root, [file]).catch(() => {}); // what the pictures go by is ready before anybody has said yes to it
    } else {
      await swap(at, order.key, file);
      await tapping(at);
      void look(at);
      await castOf(at.root, (cast) => {
        delete cast.unlike[order.key];
      });
    }
    await change(at.project, (orders) => {
      Object.assign(
        orders.find((one) => one.id === id),
        { file, put: true },
      );
    });
    at.changed();
    return 'made';
  }
  if (order.state !== 'failed') return order.state === 'unsure' ? 'unsure' : null;
  if (order.why === 'away' && (order.away ?? 0) < 2) {
    going.until = Date.now() + 3000;
    await again({ away: (order.away ?? 0) + 1 });
    return 'away';
  } // it never left this computer: tried again by itself
  if (order.why === 'busy') {
    going.most = Math.max(1, going.most - 1);
    going.calm = 0;
    going.until = Date.now() + Math.min(60_000, 2000 * 2 ** Math.min(5, order.busy ?? 0));
    if ((order.busy ?? 0) < TRIES) await again({ busy: (order.busy ?? 0) + 1 });
    return 'busy';
  }
  if (order.why === 'refused' && order.kind === 'image' && !order.soft) {
    await again({ soft: true });
    return 'refused';
  }
  if (order.why === 'refused' && order.code === 403 && order.kind === 'image') {
    // one is a matter of the picture; when none gets through it is the key's rights, and asking on helps nobody
    const mine = (await read(at.project)).filter((one) => one.batch === order.batch && one.kind === 'image');
    if (mine.filter((one) => one.state === 'failed' && one.code === 403).length >= SHUT && !mine.some((one) => one.state === 'made')) {
      await halt(at, order.batch, 'shut');
      return 'shut';
    }
  }
  if (['key', 'balance', 'limit', 'service', 'away'].includes(order.why)) {
    const { why } = order;
    /* one purse pays the account's pictures and voices alike: empty for the one, it is empty for the other, and the whole lot waits */
    const purse = why === 'balance' && order.via === ACCOUNT;
    const others =
      !purse &&
      order.kind !== 'image' &&
      (await read(at.project)).some((one) => one.batch === order.batch && one.kind === 'image' && ['agreed', 'sent'].includes(one.state));
    if (others) {
      await change(at.project, (orders) => {
        for (const one of orders)
          if (one.batch === order.batch && one.kind === order.kind && one.via === order.via && one.state === 'agreed')
            Object.assign(one, { state: 'failed', why });
      });
      at.changed();
      return why;
    } // the pictures come from somebody else and go on
    await again({ away: 0 });
    await halt(at, order.batch, why);
    return why;
  }
  return order.why;
}
const asked = new Set();
const ASKED = [4000, 25_000, 120_000]; // a bill is written some seconds after the answer
/** What the service has billed for a sound whose answer did not say so, asked for by its number, beside everything else. */
export async function billed(at, id) {
  asked.add(id);
  for (const wait of ASKED) {
    await new Promise((done) => {
      setTimeout(done, wait * patience.bills).unref();
    });
    const order = (await read(at.project)).find((one) => one.id === id);
    if (!order?.generation || order.real > 0) return;
    const real = await billOf(at.root, order);
    if (real !== null) {
      await settle(at, id, { real });
      return;
    }
  }
}
/** After a crash, or a page that was closed: every lot that was running goes on, with what was never sent; and a picture that was made but not put in its place is. */
export async function resume(at) {
  void levelled(at);
  for (const one of await read(at.project)) {
    if (one.generation && !one.real && !asked.has(one.id) && Date.now() - Date.parse(one.madeAt) < 24 * 3600_000) {
      asked.add(one.id);
      void billed(at, one.id).catch(() => {});
    }
    if (one.kind === 'batch' && one.state === 'running') void run(at, one.id);
    else if (one.asking) void finish(at, one.id).catch((error) => console.error(`making: ${error.message}`));
    else if (
      one.batch &&
      one.state === 'made' &&
      !one.put &&
      !one.waits &&
      !live.has(`${at.project} ${one.id}`) &&
      !runs.has(`${at.project} ${one.batch}`)
    )
      await finish(at, one.id).catch((error) => console.error(`making: ${error.message}`));
  }
}

const levelling = new Set();
/** The sounds that have waited for a tab, one after the other, while the page goes on. */
async function levelled(at) {
  if (levelling.has(at.project) || nobody()) return;
  levelling.add(at.project);
  try {
    for (const one of await read(at.project))
      if (one.waits && !one.put && !nobody()) await finish(at, one.id).catch((error) => console.error(`making: ${error.message}`));
  } finally {
    levelling.delete(at.project);
  }
}
/** What the plan has of music, beds and sounds and what the free library gave, for an assistant, which chooses by names, lengths and what was measured. */
export async function pieces(at, { wait = false } = {}) {
  if (wait) {
    await stocking.get(at.root);
    if (unasked(at, (await progress(at.root)).sound).length) await stock(at);
  }
  const { sound } = await progress(at.root);
  const facts = noted(at.root);
  const brief = ({ name, seconds, lively, bpm, loop, tags, lufs, uneven, cid }) => ({
    cid,
    name: name.en,
    seconds,
    lively,
    bpm,
    loop,
    tags,
    lufs,
    uneven,
  });
  return {
    there: Boolean(sound?.there),
    wrong: sound?.plan.wrong ?? [],
    away: stocked() && Date.now() - (away.get(at.root) ?? 0) <= AGAIN,
    stocked: stocked(),
    pieces: (sound?.pieces ?? []).map((one) => ({
      kind: one.kind,
      id: one.id,
      name: one.name,
      words: one.words,
      scenes: one.scenes,
      there: Boolean(one.now),
      now: one.now,
      lufs: facts[one.now]?.lufs ?? null,
      at: one.pick?.at ?? null,
      offered: one.pick ? one.pick.list.map(brief) : null,
    })),
  };
}

// ---------------------------------------------------------------- how it stands, for the page

/** The films there are of each picture, by its path, the newest first: what the project knows of how its media was made (OpenFilm's record), our orders, and what stands in the story. One that is there is put back for nothing. */
function filmsOf(root, held, orders) {
  const found = new Map();
  const add = (item, file) => {
    if (item && file && existsSync(join(root, file))) found.set(item, new Set([...(found.get(item) ?? []), file]));
  };
  for (const one of Object.values(readMade(root))
    .filter(({ verb }) => verb === 'video')
    .sort((a, b) => b.at - a.at))
    add(one.refs.find((ref) => ref.as === 'first-frame')?.path, one.path);
  for (const one of [...orders].reverse()) if (one.kind === 'video') add(one.of, one.file);
  for (const clip of Object.values(held?.studio.clips ?? {})) for (const one of clip.pictures ?? []) add(one.item, one.video);
  return Object.fromEntries([...found].map(([item, files]) => [item, [...files]]));
}
const BASE = both(
  '参考图片生成失败，因此未生成此图。未产生费用。',
  'The picture it begins from failed, so this one was not drawn. Nothing was charged.',
);
const SOFTER = both(
  '服务拒绝生成此图片，调整描述后仍未通过。未产生费用。请在对话中更换画面描述。',
  'The service will not draw this one, not in softer words either. Nothing was charged. Describe another picture in the chat.',
);
/** What a project has cost, with what was written and thought for it (till.mjs): the words of the account are paid in credits, whatever its pictures were paid in. */
const withWords = (paid, words) => {
  if (!words) return paid;
  if (paid.currency === CREDITS) return { ...paid, sum: paid.sum + words };
  if (!paid.sum && !paid.more?.length) return { ...paid, sum: words, currency: CREDITS };
  const others = (paid.more ?? []).filter((one) => one.currency !== CREDITS);
  const had = (paid.more ?? []).find((one) => one.currency === CREDITS)?.sum ?? 0;
  return { ...paid, more: [...others, { sum: had + words, currency: CREDITS }] };
};
/** Everything "People and places", the line above the story and the lines of a scene show, pictures and sounds. No key, no path of this computer. */
export async function pictures(at, lang) {
  let where = await progress(at.root);
  if (
    await follow(at, where).catch((error) => {
      console.error(`making: ${error.message}`);
      return false;
    })
  )
    where = await progress(at.root);
  if (unasked(at, where.sound).length) void stock(at);
  const orders = await read(at.project);
  const service = priced(orders, await serviceFor('image'));
  const { about, held, sound } = where;
  if (!about) return { looks: [], offers: {}, run: null, failed: [], unlike: {}, there: false };
  const speak = await services(sound);
  const cast = await castOf(at.root);
  const mine = orders.filter((one) => one.batch);
  const batches = orders.filter((one) => one.kind === 'batch');
  const each = eachOf(service, false);
  const face_ = eachOf(service, true);
  const currency = paidWith(service, speak);
  const last = (key) => mine.findLast((one) => one.key === key && one.state !== 'dropped');
  /* what a press makes and costs: `count` pictures, `voices`, `pieces` of music and sounds; `amount` is the sum of what is known, `unknown` names whose prices are not */
  const moving = (list) => {
    const keys = new Set(list.map((one) => one.key));
    return Object.values(held?.studio.clips ?? {}).reduce(
      (sum, clip) => sum + (clip.pictures ?? []).filter((one) => one.video && keys.has(pictureOf(one.item)?.key)).length,
      0,
    );
  };
  const late = lately(where, orders);
  const offer = (what, more) => {
    const list = wanted(where, orders, what, more);
    const first = what === 'sample' ? late : [];
    const heard = sounds(at, where, orders, what, { ...more, services: speak, agree: what === 'sample' || what === 'scene' });
    if (!list.length && !heard.length) return null;
    const count = list.length + first.length;
    const others = sumOf(heard, speak, currency);
    const one = what === 'looks' ? face_ : each;
    const drawer = what === 'looks' ? service : forScenes(service);
    const known = one !== null && count > 0;
    const amount = known || others.known ? shown((known ? one * list.length + face_ * first.length : 0) + others.sum, currency) : null;
    const unknown = [...new Set([...(count && one === null && service ? [service.provider.name] : []), ...others.unknown])];
    const kinds = (kind) => heard.filter((one) => one.kind === kind).length;
    return {
      count,
      voices: kinds('tts'),
      music: kinds('music'),
      sounds: kinds('sfx'),
      amount,
      unknown,
      ...(count && drawer?.price?.source === 'measured' ? { measured: true } : {}),
      currency,
      by: unknown[0] ?? service?.provider.name ?? '',
      seconds:
        service || !count
          ? lastAll(orders, [
              ...first.map(() => ({ via: service.provider.id, kind: 'image', model: service.model.id })),
              ...list.map(() => ({ via: drawer.provider.id, kind: 'image', model: drawer.model.id })),
              ...heard.map((one) => ({
                kind: one.kind,
                via: one.via ?? speak[one.kind]?.provider.id,
                model: (speak.of[one.lane] ?? speak[one.kind])?.model.id,
              })),
            ])
          : null,
      keys: [...[...first, ...list].map((one) => one.key ?? lookKey(one.name)), ...heard.map((one) => one.key)],
      ...(first.length ? { late: first.length } : {}),
      /* so many of these pictures move: what moved is of the old one */ ...(what === 'old' || what === 'again'
        ? { moving: moving(list) }
        : {}),
      blocked: count && !service ? 'service' : null,
    };
  };
  const all = [...about.pictures.values()];
  const of = (name) => all.filter((one) => one.shows.includes(name));
  const list = all.map((one) => ({ key: one.key, scene: one.scene, now: one.now, state: one.state, shows: one.shows }));
  const said = (one) =>
    one && ['failed', 'unsure'].includes(one.state) && !one.asking
      ? {
          said: one.why === 'base' ? BASE[lang] : one.why === 'refused' && one.soft ? SOFTER[lang] : reason(one.why)[lang],
          paid: one.state === 'unsure' || one.why === 'lost',
        }
      : null;
  /* a sheet that came with somebody has the face where whoever drew it has put it; on ours it is the left half */
  const near = new Map(
    await Promise.all(
      about.looks
        .filter((one) => one.kind === 'person' && one.picture && one.brought)
        .map(async (one) => {
          const face = await faceIn(at.root, one.picture);
          return [one.name, face && face.stage.w > 1.2 * face.stage.h ? face : null];
        }),
    ),
  );
  const looks = about.looks.map((one) => {
    const order = last(lookKey(one.name));
    const making = order && ['agreed', 'sent'].includes(order.state);
    const drawn = of(one.name).filter((picture) => picture.now);
    return {
      name: one.name,
      kind: one.kind,
      look: one.look,
      of: one.of ?? null,
      picture: one.picture,
      agreed: one.agreed,
      /* it has another face than the one that was agreed to before */ other: Boolean(one.agreed && cast.people[one.name]?.last),
      /* wanted now: all of them, or those of the first scene */ due: about.due.has(one.name),
      brought: one.brought,
      ...(near.get(one.name) ? { face: near.get(one.name) } : {}),
      changed: one.changed,
      earlier: one.earlier,
      state: making ? 'making' : one.picture ? 'made' : order?.state === 'failed' || order?.state === 'unsure' ? 'failed' : 'empty',
      ...(making ? {} : said(order)),
      pictures: drawn.map((picture) => ({ key: picture.key, item: picture.now })),
      one: service
        ? {
            amount: amountOf(one.of ? redrawOf(service) : face_, 1, currency),
            /* drawn from the picture that is there, as somebody has asked for */ change: amountOf(redrawOf(service), 1, currency),
            again: amountOf(each, drawn.length, currency),
            currency,
            by: service.provider.name,
          }
        : null,
    };
  });
  const first = where.story.scenes[0];
  const planned = where.pictures.planned;
  const agreedAll = about.agreed && (heardAll(sound) || !speak.tts);
  const lack = (kind) => (speak[kind] ? 0 : sound.pieces.filter((one) => one.kind === kind && !one.now && !coming.has(one.out)).length);
  const coming = new Set(unasked(at, sound).map((one) => one.out));
  const offers = {
    looks: offer('looks'),
    hear: offer('hear'),
    sample: where.past ? null : offer('sample'),
    all: offer('all'),
    old: offer('old'),
    again: offer('again', {
      keys: [...Object.keys(cast.unlike), ...(where.mode === 'auto' ? misreadLines(at, sound).filter((key) => !last(key)?.redo) : [])],
    }),
  }; // a line that says other words is spoken once more by itself only where everything was left to the assistant
  /* everybody these pictures show has a face that was agreed to */ const faced = (one) =>
    about.begun && !one.keys.some((key) => about.pictures.get(key)?.open.length);
  const byScene = Object.fromEntries(
    where.story.scenes.flatMap((scene) => {
      const plan = about.plans[scene];
      const one = plan?.there && !plan.wrong.length ? offer('scene', { scene }) : null;
      return one ? [[scene, { ...one, blocked: one.blocked ?? (faced(one) ? null : 'looks') }]] : [];
    }),
  );
  /* scenes nobody has thought about how to tell: the assistant does, and draws them; the most that takes, without its words (`scene` in turns.mjs) */
  const byAsk = Object.fromEntries(
    each === null || currency !== CREDITS
      ? []
      : where.story.scenes
          .filter((scene) => !about.plans[scene]?.there && !(where.part && where.story.unwritten.includes(scene)))
          .map((scene) => {
            const lines = sound.lines.filter((line) => line.scene === scene && !line.now);
            const said = lines.length
              ? lines.map((line) => ({ seconds: line.seconds, signs: line.words.length }))
              : [{ seconds: 20, signs: 90 }];
            /* its music and sounds, too, where the free library has none: they are made with it */
            const pieces = sounds(at, where, orders, 'scene', { scene, services: speak }).filter(({ kind }) => kind !== 'tts');
            const spoken = sumOf([...said.map((one) => ({ kind: 'tts', ...one })), ...pieces], speak, currency).sum;
            return [scene, shown(each * (about.plans[scene]?.most ?? 6) + spoken, currency)];
          }),
  );
  /* whoever has another face or voice since: the pictures and lines that still have the one before, all of them and for each */
  const before = former(cast, where);
  const anew = (list) => {
    const keys = [...new Set(list.flatMap(({ pictures: some, lines }) => [...some, ...lines]))];
    return keys.length ? offer('again', { keys }) : null;
  };
  offers.former = where.mode === 'auto' ? null : anew(Object.values(before));
  const formers = Object.fromEntries(
    Object.entries(before).map(([name, one]) => [name, { pictures: one.pictures.length, lines: one.lines.length, offer: anew([one]) }]),
  );
  if (offers.sample && where.opened && !offers.sample.count && !offers.sample.voices) offers.sample = null; // its music comes with that of the others
  if (offers.looks && (!offers.looks.count || offers.sample?.late)) offers.looks = null; // only voices are missing: that is `hear`; or it comes with the first scene
  const faceless = about.looks.some((one) => !one.picture && about.due.has(one.name));
  if (offers.sample && !offers.sample.blocked && offers.sample.count && faceless && !late.length) offers.sample.blocked = 'looks';
  if (offers.all && !offers.all.blocked)
    offers.all.blocked = !about.agreed
      ? 'looks'
      : offers.all.count &&
        !where.past &&
        all.some((one) => one.scene === first && !one.now) &&
        !batches.some((one) => one.what === 'sample' && one.state !== 'running')
      ? 'sample'
      : planned < where.pictures.scenes
      ? 'plans'
      : null;
  for (const one of [offers.old, offers.again]) if (one && !one.blocked && !faced(one)) one.blocked = 'looks';
  const batch = batches.at(-1);
  let going = null;
  const paid = (rows) => spentOf(rows, orders); // `maybe`: nobody knows whether it was
  const rest = (rows, { each: a, currency: coin }) => {
    const sums = rows.map((one) => (ofPlan(one) ? 0 : one.each ?? (one.kind === 'image' ? a : null) ?? null));
    return sums.includes(null)
      ? null
      : shown(
          sums.reduce((sum, one) => sum + one, 0),
          coin,
        );
  };
  if (batch) {
    const rows = mine.filter((one) => one.batch === batch.id);
    const count = (test) => rows.filter(test).length;
    const open = rows.filter((one) => ['agreed', 'sent'].includes(one.state));
    const drawn = open
      .filter((one) => one.kind === 'image')
      .map((one) => ({ ...one, begins: one.state === 'sent' ? beginsAt(one.id) : null }));
    const held = drawn.filter((one) => one.begins !== null).sort((a, b) => a.begins - b.begins);
    const row = (kinds) => {
      const some = rows.filter((one) => kinds.includes(one.kind) && one.state !== 'dropped');
      return { made: some.filter((one) => one.state === 'made').length, of: some.length };
    };
    going = {
      id: batch.id,
      what: batch.what,
      ...(batch.scene ? { scene: batch.scene } : {}),
      state: batch.state,
      why: batch.why ?? null,
      said: batch.state === 'stopped' && batch.why !== 'user' ? reason(batch.why)[lang] : '',
      at: batch.at,
      made: count((one) => one.state === 'made'),
      of: rows.filter((one) => one.state !== 'dropped').length,
      coming: count((one) => one.state === 'sent'),
      /* made, and not yet as loud as the others: that is done in the maker's tab; `here`: this one can */ quiet: orders.filter(
        (one) => one.waits && !one.put,
      ).length,
      here: !nobody(),
      /* which pictures: being drawn; and, where our server holds them back, those that wait, in their order */ drawing: drawn
        .filter((one) => one.state === 'sent' && one.begins === null)
        .map((one) => one.key),
      waiting: held.length ? [...held, ...drawn.filter((one) => one.state === 'agreed')].map((one) => one.key) : [],
      kinds: { pictures: row(['image']), voices: row(['tts']), pieces: row(['music', 'sfx']) },
      left: open.length,
      /* what going on takes at most */ rest: rest(open, batch),
      failed: count((one) => ['failed', 'unsure'].includes(one.state)),
      seconds: batch.state === 'running' ? lastAll(orders, open) : null,
      currency: batch.currency,
      paid: paid(rows),
      took: batch.doneAt ? Math.round((Date.parse(batch.doneAt) - Date.parse(batch.at)) / 1000) : null,
    };
  }
  /* everything there is a plan for was made, or was tried and is said to have failed: nothing goes on by itself any more */
  const gone = (key) => ['failed', 'unsure'].includes(last(key)?.state);
  const over =
    about.agreed &&
    where.steps[1].state === 'done' &&
    planned === where.pictures.scenes &&
    going?.state !== 'running' &&
    !(going?.state === 'stopped' && going.left) &&
    !['looks', 'hear', 'sample', 'old', 'all'].some((what) => offers[what]?.keys.some((key) => !gone(key)));
  const failed = all
    .filter((one) => !one.now)
    .flatMap((one) => {
      const why = said(last(one.key));
      const again = why && wanted(where, orders, 'all', { keys: [one.key] }).length;
      return why ? [{ key: one.key, scene: one.scene, ...why, amount: amountOf(each, Math.max(1, again), currency) }] : [];
    });
  const most = mostAgain(all.filter((one) => one.now).length);
  /* a story that was brought in lists its pictures by where they are seen, and has a file of its own for a part that is seen nearer: here each counts once */
  const once = [...all.filter((one) => !one.came), ...distinct(all.filter((one) => one.came))];
  return {
    there: about.there,
    wrong: about.wrong.length > 0,
    /** What the assistant may draw again when it looks the story through (orders.mjs), and what that costs at most. */ review: service
      ? { count: most, amount: amountOf(each, most, currency), currency, by: service.provider.name }
      : null,
    /** Everything was handed over: how many scenes no assistant has had before it as they stand now. */
    unseen: where.mode === 'auto' ? unseen(where).length : null,
    came: where.came,
    written: where.steps[1].state === 'done',
    /** The first scene alone, or what waits for being written after it (plan.mjs). */ part: where.part,
    unwritten: where.story.unwritten.length,
    style: about.style,
    styled: about.styled,
    looks,
    agreed: about.agreed,
    /* the first scene can be drawn, whoever comes later */ begun: about.begun,
    agreedAll,
    over,
    first,
    past: Boolean(where.past),
    planned,
    scenes: where.pictures.scenes,
    list,
    offers,
    byScene,
    byAsk,
    formers,
    run: going,
    failed,
    unlike: Object.fromEntries(Object.entries(cast.unlike).filter(([key]) => about.pictures.get(key)?.now)),
    made: once.filter((one) => one.now).length,
    of: once.length,
    paid: withWords(paid(orders), ((await readBy(at.root)).words ?? 0) + ((await readWriting(at.root))?.spent ?? 0)),
    films: filmsOf(at.root, held, orders),
    filming: filmsComing(at.root).length,
    /* a line is made a moment before its voice stands in the story, and only there a shot has it: its sum is another one then, and the page asks for it again */
    placed: Object.values(held?.studio.clips ?? {}).reduce(
      (all, { voices = {} }) => all + Object.values(voices).reduce((sum, some) => sum + Object.keys(some).length, 0),
      0,
    ),
    /* what stands at a line that says something else by now */ unfit: held
      ? unfit(await readKept(at.root), held).map(({ told: _t, words: _w, ...one }) => one)
      : [],
    title: held?.episode?.title ?? '',
    names: Object.fromEntries(
      where.story.scenes.map((id) => [
        id,
        ((title) => (typeof title === 'string' ? title : title?.[held.languages.default]) ?? id)(held.nodes[id].title),
      ]),
    ),
    voiced: [...new Set(sound.lines.filter((line) => line.now).map((line) => line.scene))],
    sound: {
      ...soundState(at, sound, { last, said, coming, lang }),
      by: speak.tts?.provider.name ?? null,
      makes: Object.fromEntries(
        ['music', 'sfx'].map((kind) => {
          const by = speak[kind];
          const usd = by ? costOf(by.price, kind, 5) : null;
          return [
            kind,
            by ? { amount: shown(usd, by.price?.currency), currency: by.price?.currency ?? 'USD', by: by.provider.name } : null,
          ];
        }),
      ),
      one: speak.tts
        ? {
            ...(({ sum, known, unknown }) => ({
              amount: known ? shown(sum, speak.tts.price?.currency) : null,
              by: unknown[0] ?? speak.tts.provider.name,
            }))(sumOf([{ kind: 'tts', seconds: 3.5, signs: 16 }], speak)),
            currency: speak.tts.price?.currency ?? 'USD',
          }
        : null,
      lacks: { music: lack('music'), sounds: lack('sfx') },
    },
  };
}
