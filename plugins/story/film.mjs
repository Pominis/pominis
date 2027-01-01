/**
 * A scene as film: which of its lines are shots, and how they are laid on OpenFilm's canvas, in its own nodes and as its own assistant lays a storyboard: a
 * row for each shot, words → picture → video, in a group. Nothing is ordered here: a person presses "Make all", or one shot. What comes of it goes to its
 * line by itself (pominis/money/shots.mjs).
 *
 * A shot is one line from its own picture: who says it is seen, and says it. Another line is one when somebody is in its picture and it does not move yet.
 * A letter, a telephone, a sign stand still. In a series that is filmed (`about.film`) every picture is a shot, whoever is in it, and only a written page stands
 * still: beside clips a still looks like a fault.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cardsOf } from './again.mjs';
import {
  AFTER_VOICE_SECONDS,
  clipSound,
  isFilm,
  isSeen,
  linesOf,
  namesIn,
  pickText,
  pictureSeconds,
  readingSeconds,
  closedUp,
  roomBeside,
  SHOTS,
  storyRoom,
} from './core.mjs';
import { seconds } from './cut.mjs';
import { lastFrame } from './ends.mjs';
import { known, see } from './eyes/known.mjs';
import { signs } from './kept.mjs';
import { asksOf, scenesAfter } from './kinds.mjs';
import { SHOT } from './outline.mjs';
import { pictureOf } from './pictures.mjs';
import { progress } from './plan.mjs';
import { speechSeconds, spoken } from './voices.mjs';

const plain = (text) => signs(text).join('');
/** What happens in it is said without a name to one side, and nothing is in quotation marks but what is spoken. */
const SAYS = {
  zh: {
    line: ({ who, how, words }) => `${who}${how && `（${how}）`}：“${words}”`,
    spoken: (who) =>
      `就从这张图开始，一个镜头到底，画风和这张图一样，表演克制。只有${who}开口：把引号里的话完整说一遍，不多一个字，嘴型和话对上；别的人都闭着嘴，不出声。话说完嘴就闭上，眼神和呼吸还在继续。脸、衣服和图里已有的字保持不变，不加字幕，没有音乐。`,
    voiced: (who) =>
      `就从这张图开始，一个镜头到底，画风和这张图一样，表演克制。只有${who}开口，声音就是参考录音：同一个人，同样的语气，同样的快慢，把引号里的话一口气说完，不多一个字，录音里没有停的地方不要停，嘴型和话对上。别的人不说话：图里张着嘴的马上把嘴合上，之后一直闭着，手里的事不变。话说完嘴就闭上，眼神和呼吸还在继续。脸、衣服、颜色和图里已有的字都和图一样，画面和图一样亮，不加字幕，没有音乐。`,
    quiet:
      '就从这张图开始，一个镜头到底，画风和这张图一样，表演克制。上面写了什么动作就做什么；没有写，机位不动，只有很小的自然动作：眼神、呼吸、头发、光线。一开始就在动。手、门、东西的动作只往一个方向走，做完就停在那里，不退回开头的样子，也不做第二遍。没有人开口说话，嘴都闭着。脸、衣服和图里已有的字保持不变，不加字幕。没有说话声，没有音乐。',
    asked:
      '镜头结束的时候事情还没有完，还来得及拦住：门还留着一道缝，东西还没有落下，举起的手还举着，没有打下去，没有人倒下。会关上、会落下的东西只动一点点，很慢，一开始就往关上、落下的方向走，不先张开。',
    group: (title, count) => `${title} · ${count} 个镜头`,
  },
  en: {
    line: ({ who, how, words }) => `${who}${how && ` (${how})`}: “${words}”`,
    spoken: (who) =>
      `Begin with exactly this picture. One unbroken shot, in the same style as the picture, quiet acting. Only ${who} speaks: exactly the words in quotation marks, once, lips in time with them; everybody else keeps their mouth closed and makes no sound. When the words are said the mouth closes, and eyes and breath go on. Faces, clothes and any writing stay exactly as in the picture; no subtitles, no music.`,
    voiced: (who) =>
      `Begin with exactly this picture. One unbroken shot, in the same style as the picture, quiet acting. Only ${who} speaks, and the voice is the reference recording: the same person, the same tone, the same pace. The words in quotation marks are said once, in one breath, not a word more, with no pause where the recording has none, lips in time with them. Nobody else speaks: whoever has an open mouth in the picture closes it at once and keeps it closed, and goes on with what they are doing. When the words are said the mouth closes, and eyes and breath go on. Faces, clothes, colours and any writing stay exactly as in the picture, and it is as bright as the picture; no subtitles, no music.`,
    quiet:
      'Begin with exactly this picture. One unbroken shot, in the same style as the picture, quiet acting. What is written above happens; where nothing is, the camera stays still and there are only very small natural movements: eyes, breathing, hair, light. It begins at once. What a hand, a door or a thing does goes one way only: once done it stays so, does not go back to how the picture began and is not done twice. Nobody speaks, every mouth stays closed. Faces, clothes and any writing stay exactly as in the picture; no subtitles. No speech is heard, no music.',
    asked:
      ' When the shot ends it is not over, and there is still time to stop it: a door still has a gap, a thing has not fallen, a raised arm is still raised, no blow has landed and nobody is down. What is about to shut or fall moves only a little, slowly, and from the first moment on towards shutting or falling: it does not open first.',
    group: (title, count) => `${title} · ${count} ${count > 1 ? 'shots' : 'shot'}`,
  },
};
const say = (story) => SAYS[/^zh/i.test(story.languages.default) ? 'zh' : 'en'];

const QUOTED = /["“”「」『』]/g; // what stands in them is spoken
/** The pictures of a scene in which a line can be told: its own, and the one that still stands as it begins. */
const picturesAt = (pictures, line) => {
  const own = pictures.filter(({ from = 1 }) => from === line);
  const before = pictures.findLast(({ from = 1 }) => from < line);
  return own.length && !own[0].at ? own : [...own, ...(before ? [before] : [])];
};
/** What is known of a scene for its shots: its lines, its pictures, whom each shows, and in which of them somebody is seen saying a line. */
async function read({ held: story, about }, scene) {
  const { pictures = [], voices = {} } = story.studio.clips[scene] ?? {};
  const { root } = about;
  const own = story.languages.default;
  const lines = linesOf(pickText(story.nodes[scene].text, own), namesIn(story));
  const low = (name) => name.toLowerCase();
  const people = (story.people ?? []).map(({ name }) => (typeof name === 'string' ? [name] : Object.values(name)).map(low));
  /** Somebody by every name they have, in any language of the story. */
  const called = (name) => people.find((all) => all.includes(low(name))) ?? [low(name)];
  const { you } = await cardsOf(root);
  const viewer = you ? called(you) : [];
  const all = [...people, ...about.known.filter(({ kind }) => kind === 'person').map(({ name }) => called(name))].flat();
  /** What is known of a picture: how large the largest face in it is, what it shows, and who is in it: as its plan says, or as its description does. `page`: it stands still, a picture of the person's own only where nothing is filmed. */
  const seen = (one) => {
    const planned = about.pictures.get(pictureOf(one.item)?.key ?? `${scene}.${pictures.indexOf(one) + 1}`);
    const told = planned?.came ? planned.said : planned?.prompt?.replaceAll('@', '') ?? '';
    const names = planned?.came
      ? all.filter((name) => !viewer.includes(name) && low(told).includes(name))
      : (planned?.shows ?? []).map((name) => low(about.known.find((other) => other.name === name)?.of ?? name)); // whoever they look like by now
    const face = Math.max(0, ...(about.seen[one.item]?.faces ?? []).map(({ w }) => w));
    return { face, told, names, page: Boolean(planned?.page) && !(about.film && planned.own) };
  };
  const voiceOf = (n) => voices[own]?.[lines[n].whole];
  const mineAt = (n) => pictures.filter(({ from = 1 }) => from === n + 1);
  /** The pictures of a line in which there is a face, or `chosen` alone. */
  const facesAt = (n, chosen = null) =>
    (chosen ? [chosen] : picturesAt(pictures, n + 1))
      .filter(({ item }) => !isFilm(item) && existsSync(join(root, item)))
      .map((one) => ({ ...seen(one), one }))
      .filter(({ face, page }) => face && !page);
  /** Who says this line, as they are known, and the picture in which they are seen saying it. */
  const speakerAt = (n, chosen = null) => {
    const { name } = spoken(lines[n]);
    const who = called(name);
    const look = about.known.find((one) => who.includes(low(one.name)));
    const unseen = look?.kind === 'voice' || viewer.includes(low(name));
    /** How much of the line a picture stands for: one that comes back counts as often. One sees somebody speak only as long as their picture stands. */
    const share = ({ item }) =>
      (chosen ? [chosen] : picturesAt(pictures, n + 1)).reduce((sum, one) => {
        const at = mineAt(n).includes(one) ? one.at ?? 0 : 0;
        const next = mineAt(n).find((other) => (other.at ?? 0) > at);
        return one.item === item ? sum + (next?.at ?? 1) - at : sum;
      }, 0);
    const speaker = facesAt(n, chosen)
      .filter(({ names, told }) => name && (names.length || told ? names.some((one) => who.includes(one)) : !unseen))
      .sort((a, b) => share(b.one) - share(a.one) || b.face - a.face)[0];
    return { look, speaker };
  };
  return { story, root, own, scene, lines, pictures, voices: voices[own] ?? {}, seen, voiceOf, mineAt, facesAt, speakerAt };
}
/**
 * Where a series that is filmed shows a picture and nobody is seen saying a line in it, for as long as it stands without a break: [{ of, one, line, seconds, words, moves }]. `of`: the
 * picture; `one`: the same at this place, which the story does not have yet where it stands on after a line that was said in it; `words`: what is seen there; `moves`: it has its clip.
 */
async function quietIn({ story, root, scene, lines, pictures, seen, voiceOf, mineAt, speakerAt }) {
  const said = await Promise.all(
    lines.map((_, n) => (voiceOf(n) && existsSync(join(root, voiceOf(n))) ? seconds(join(root, voiceOf(n))).catch(() => 0) : 0)),
  );
  const stays = (one) => isFilm(one.item) || !existsSync(join(root, one.item)) || seen(one).page;
  const found = [];
  lines.forEach((line, n) => {
    const mine = mineAt(n);
    const speaks =
      mine.find(({ video }) => video && clipSound(video).voice === voiceOf(n)) ?? (plain(spoken(line).words) && speakerAt(n).speaker?.one);
    const part = said[n] || readingSeconds(line.whole);
    const all = said[n] ? part + AFTER_VOICE_SECONDS : part;
    const before = pictures.findLast(({ from = 1 }) => from < n + 1);
    const here = [...(before && (!mine.length || mine[0].at) ? [before] : []), ...mine];
    here.forEach((of, m) => {
      const at = mine.includes(of) ? of.at ?? 0 : 0;
      const long = (here[m + 1] ? (here[m + 1].at ?? 0) * part : all) - at * part;
      if (of === speaks || stays(of)) return void found.push(null); // whoever speaks has a clip of their own
      const words = isSeen(line.whole) ? [line.whole.slice(1, -1)] : [];
      const last = found.at(-1);
      if (last?.of === of) {
        last.seconds += long;
        last.words.push(...words);
        return;
      }
      const { video, from: _from, at: _at, ...same } = of;
      const own = mine.includes(of);
      found.push({ of, one: own ? of : { ...same, from: n + 1 }, line: n + 1, seconds: long, words, moves: own && Boolean(video) });
    });
  });
  const places = found.filter(Boolean);
  /* a scene that goes on from the picture the one before ends on begins with the last frame of its clip (story.mjs `ending`), which is there once that is made */
  const [first] = pictures;
  const goesOn = Object.entries(story.studio.clips).some(
    ([id, { pictures: all = [] }]) =>
      id !== scene && first && all.at(-1)?.item === first.item && !all.at(-1).video && scenesAfter(story, id).includes(scene),
  );
  return goesOn ? places.filter(({ of }) => of !== first) : places;
}
/** The places of one picture in a scene of such a series, for its clip: a picture that comes back is one shot all the same, and each place has the part that follows (shots.mjs `land`). None is paid for twice, and none stands still. */
export async function quietPlaces(where, scene, item) {
  if (!where.about?.film || !where.held.studio.clips[scene]?.pictures?.length) return [];
  return (await quietIn(await read(where, scene))).filter(({ of }) => of.item === item);
}
/**
 * The shots a scene still has, in its order: { line, item, words (what stands in the note), prompt, seconds, speaks, voice, begins }. The arguments: what plan.mjs
 * says of the project, which scene, and what makes the shots in which somebody is seen speaking, when it takes a recording of whose voice it is
 * (`maker`: { via, model, least, films }; `films`: { via, model }, who makes the other shots where it is not the board's own first one): it gets the very line as the storyboard has it (`voice`), so the person stays who they are. `only`: { picture, how }, one
 * picture of the scene (from 1) that somebody has chosen, whether it moves already or not, and what is to happen in it.
 */
export async function shotsOf(where, scene, maker = null, only = null) {
  const { held: story, about } = where;
  const { pictures = [], source } = story.studio.clips[scene] ?? {};
  const chosen = only && pictures[only.picture - 1];
  if (source || !pictures.length || (only && (!chosen || isFilm(chosen.item)))) return [];
  const wish = (only?.how ?? '').replace(QUOTED, '').trim();
  const known_ = await read(where, scene);
  const { root, lines, voices, seen, voiceOf, mineAt, facesAt, speakerAt } = known_;
  const words = say(story);
  const stands = pictureSeconds(story, scene);
  /** A film of this picture in which nobody says a line of the scene is there: it is seen where the picture stands longest (shots.mjs `land`), and at its other places it is no shot that lacks. */
  const quiet = (item) =>
    pictures.some((one) => one.item === item && one.video && !Object.values(voices).includes(clipSound(one.video).voice));
  /* under a question it must not be over: a lift door shut itself, and then one was asked to hold it open; a crowbar came down, and then one was asked whether to stop her */
  const promptOf = (one) => (one === pictures.at(-1) && asksOf(story, scene).length ? `${words.quiet}${words.asked}` : words.quiet);
  const shots = await Promise.all(
    lines.map(async (line, n) => {
      const { name, words: said, how } = spoken(line);
      if (chosen && (chosen.from ?? 1) !== n + 1) return [];
      const mine = mineAt(n);
      const voice = voiceOf(n);
      if (!chosen && mine.some(({ video }) => video && clipSound(video).voice === voice)) return []; // it is there
      const { look, speaker } = speakerAt(n, chosen);
      if (speaker && plain(said)) {
        const long = (voice && (await seconds(join(root, voice)).catch(() => 0))) || speechSeconds(said);
        const sounds = look?.voice?.how.replace(/^[^:：]{0,24}[:：]\s*/, '');
        const text = words.line({ who: name, how: how || sounds || '', words: said });
        const { item } = speaker.one;
        const { video } = mine.includes(speaker.one) ? {} : speaker.one; // it has moved in the line before, and stands on its last frame as this one begins
        const begins = video && existsSync(join(root, video)) ? await lastFrame(root, video, { of: item }) : null; // taken when the button is seen: the board has to know the file before somebody presses "Make all"
        const shot = { line: n + 1, item, words: [text, wish].filter(Boolean).join('\n'), speaks: said, ...(begins ? { begins } : {}) };
        if (!maker?.model || !voice || !existsSync(join(root, voice)))
          return [{ ...shot, prompt: words.spoken(name), seconds: Math.ceil(long + 0.8) }];
        // no longer than the recording: with room to spare it fills it with pauses inside the line
        return [{ ...shot, prompt: words.voiced(name), seconds: Math.max(maker.least, Math.ceil(long - 0.2)), voice }];
      }
      if (about.film && !chosen) return []; // all that is not said is counted by its pictures
      const still = chosen
        ? { ...seen(chosen), one: chosen }
        : facesAt(n).find(({ one, names, told }) => mine.includes(one) && (names.length || !told));
      if (!still || (!chosen && (mine.some(({ video }) => video) || quiet(still.one.item)))) return [];
      const told = wish || (still.told || (isSeen(line.whole) ? line.whole.slice(1, -1) : '')).replace(QUOTED, '').trim();
      const long = Math.max(3, Math.ceil(stands[pictures.indexOf(still.one)]));
      return [{ line: n + 1, item: still.one.item, words: told, prompt: promptOf(still.one), seconds: long, speaks: '' }];
    }),
  );
  if (about.film && !only) {
    const by = new Map();
    for (const place of await quietIn(known_)) by.set(place.of.item, [...(by.get(place.of.item) ?? []), place]);
    for (const [item, places] of by) {
      if (places.every(({ moves }) => moves)) continue;
      const long = places.reduce((sum, one) => sum + one.seconds, 0);
      const happens = places.flatMap((one) => one.words).join(' ');
      shots.push({
        line: places[0].line,
        item,
        words: [happens, seen(places[0].of).told].filter(Boolean).join('\n').replace(QUOTED, '').trim(),
        prompt: promptOf(places.at(-1).of),
        seconds: Math.max(3, Math.min(SHOT, Math.ceil(long - 0.05))),
        speaks: '',
      });
    }
  }
  /* A picture that comes back in the next silent line, nearer perhaps, is one shot: it is known by its picture and its words, so it can lie on the
     board once, and is counted, made and paid once, as long as the longest of its lines. Two of one name were refused, and the button did nothing. */
  const once = new Map();
  for (const shot of shots.flat().sort((a, b) => a.line - b.line)) {
    const had = once.get(rowOf(scene, shot));
    if (had) had.seconds = Math.max(had.seconds, shot.seconds);
    else once.set(rowOf(scene, shot), { ...shot });
  }
  return [...once.values()];
}

// ---------------------------------------------------------------- on the canvas

const CARD = 350; // how high a card of theirs is
const [WORDS, SOUND, NAME, BETWEEN] = [300, 120, 44, 60]; // NAME: what the name over a card takes
const shaped = (story) => Math.round(story.episode.aspect === '16:9' ? (CARD * 16) / 9 : (CARD * 9) / 16);
const groupOf = (scene) => `film-${scene}`;
const rowOf = (scene, { item, speaks }) =>
  `film-${scene}-${createHash('sha256')
    .update(`${item} ${plain(speaks)}`)
    .digest('hex')
    .slice(0, 8)}`;
/** Those that do not lie on the board yet. */
export const unlaid = (canvas, scene, shots) => {
  const there = new Set(canvas.nodes.map(({ id }) => id));
  return shots.filter((one) => !there.has(`${rowOf(scene, one)}-video`));
};
const boxOf = ({ x, y, w = 622, h = CARD }) => ({ x, y, width: w, height: h });
const over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/** What has all of them in it; null: there is none. */
export const around = (boxes) => {
  if (!boxes.length) return null;
  const [x, y] = [Math.min(...boxes.map((one) => one.x)), Math.min(...boxes.map((one) => one.y))];
  const [right, foot] = [Math.max(...boxes.map((one) => one.x + one.width)), Math.max(...boxes.map((one) => one.y + one.height))];
  return { x, y, width: right - x, height: foot - y };
};
/** OpenFilm's own steps (its boards.mjs, `applyCanvasOps`) that lay what does not lie there yet. A shot is known by its picture and its words: what somebody has changed on the board stays theirs. */
function stepsFor(canvas, story, scene, shots, maker, wish, who) {
  const there = new Map(canvas.nodes.map((one) => [one.id, one]));
  const open = unlaid(canvas, scene, shots);
  if (!open.length) {
    const [one] = wish ? shots : []; // it lies there, and something else is to happen in it
    const note = one && `${rowOf(scene, one)}-words`;
    return note && there.has(note) ? [{ op: 'set', id: note, text: one.words }] : [];
  }
  const [id, wide] = [groupOf(scene), story.episode.aspect === '16:9'];
  const group = there.get(id);
  const width = shaped(story);
  // the rows that are there close up where one has gone, the new ones follow, and the group is as high as all of them; where it has no room any more it goes to where it has
  const had = canvas.nodes.filter((one) => group && one.parent === id);
  const { tops, foot, height } = closedUp(had.map((one) => ({ id: one.id, y: one.y - group.y, height: one.h ?? CARD })));
  const size = {
    width: Math.max(group?.w ?? 0, WORDS + 2 * (width + BETWEEN + SHOTS.edge)),
    height: height + open.length * (CARD + SHOTS.under),
  };
  const others = [...storyRoom(story, who), ...canvas.nodes.filter((one) => !one.parent && one.id !== id).map(boxOf)];
  const stays = group && !others.some((one) => over({ ...size, x: group.x, y: group.y }, one));
  const at = stays ? { x: group.x, y: group.y } : roomBeside(others, size);
  const steps = open.flatMap((shot, n) => {
    const row = rowOf(scene, shot);
    const y = at.y + foot + n * (CARD + SHOTS.under);
    const inside = { y, ...(group ? { group: id } : {}) };
    const x = at.x + SHOTS.edge;
    const { voice } = shot; // under the words, and with them into the clip: OpenFilm calls that a clip from references
    const opts = { mode: voice ? 'omni' : 'first', ratio: wide ? '16:9' : '9:16', sec: shot.seconds };
    const by = voice ? { via: maker.via, model: maker.model } : maker?.films ?? {};
    const high = voice ? CARD - SOUND - NAME : CARD;
    return [
      { op: 'add', id: `${row}-words`, kind: 'note', text: shot.words, x, w: WORDS, h: high, ...inside },
      ...(voice
        ? [{ op: 'add', id: `${row}-voice`, kind: 'file', path: voice, x, w: WORDS, h: SOUND, ...inside, y: y + high + NAME }]
        : []),
      {
        op: 'add',
        id: `${row}-picture`,
        kind: 'file',
        path: shot.begins ?? shot.item,
        x: x + WORDS + BETWEEN,
        w: width,
        h: CARD,
        ...inside,
      },
      {
        ...{ op: 'add', id: `${row}-video`, kind: 'video', prompt: shot.prompt, opts, ...by },
        inputs: [`${row}-words`, `${row}-picture`, ...(voice ? [`${row}-voice`] : [])],
        ...{ x: x + WORDS + width + 2 * BETWEEN, ...inside },
      },
    ].filter((one) => !there.has(one.id));
  });
  const title = pickText(story.nodes[scene].title, story.languages.default) || scene.toUpperCase();
  const called = (count) => say(story).group(title, count);
  if (!group) return [...steps, { op: 'add', id, kind: 'group', name: called(open.length), around: steps.map((one) => one.id) }];
  const were = had.filter((one) => one.make === 'video').length;
  const name = group.group === called(were) ? { name: called(were + open.length) } : {}; // a name of somebody's own stays
  return [
    { op: 'set', id, ...at, h: size.height, ...name },
    ...had
      .filter((one) => tops[one.id] !== one.y - group.y)
      .map((one) => ({ op: 'set', id: one.id, x: at.x + one.x - group.x, y: at.y + tops[one.id] })),
    ...steps,
  ];
}
/**
 * Lays the shots a scene still has. `send(body)`: a request to the canvas's own route for whoever changes it step by step, made by a person's press or
 * with an assistant's own key; it takes them only for the board as it was read. `maker`, `only`: see shotsOf. Gives { shots, box, ids }: where they lie, and
 * what is to be chosen there, the group or the one shot; null: there is no such scene.
 */
export async function lay(root, scene, send, maker = null, only = null) {
  const where = await progress(root);
  if (where.held?.nodes[scene]?.kind !== 'scene') return null;
  await looked(where, scene);
  const shots = await shotsOf(where, scene, maker, only);
  for (let tries = 0; tries < 4; tries += 1) {
    const now = await send({ board: 'main' });
    const ops = now.ok ? stepsFor(now.canvas, where.held, scene, shots, maker, only?.how, where.about.known.length) : [];
    const done = ops.length ? await send({ board: 'main', ops, base: now.rev }) : now;
    if (done.stale || done.code === 'flush-failed') continue; // somebody has moved something meanwhile
    if (!done.ok) throw new Error(done.text ?? done.error);
    const group = done.canvas.nodes.find((one) => one.id === groupOf(scene));
    const row = only && shots.length ? rowOf(scene, shots[0]) : groupOf(scene);
    const mine = group && !only ? [group] : done.canvas.nodes.filter((one) => one.id.startsWith(`${row}-`));
    const [x, y] = [Math.min(...mine.map((one) => one.x)), Math.min(...mine.map((one) => one.y))];
    const ends = (from, long, other) => Math.max(...mine.map((one) => one[from] + (one[long] ?? other)));
    const video = only && mine.find((one) => one.id === `${row}-video`); // their panel opens under it, wider than it is: it stands in the middle
    const width = video ? 2 * (video.x - x) + shaped(where.held) : ends('x', 'w', WORDS) - x;
    const box = mine.length ? { x, y, width, height: ends('y', 'h', CARD) - y } : null;
    const ids = video ? [video.id] : mine.map((one) => one.id);
    return { shots, box, ids, fresh: ops.length > 0 };
  }
  throw new Error('The board is being changed. Try again.');
}
/** Where the faces are in the pictures of a scene is looked up once (eyes/). */
export async function looked({ held: story, about }, scene) {
  const items = (story.studio.clips[scene]?.pictures ?? []).map(({ item }) => item).filter((item) => !isFilm(item));
  if (await see(about.root, items, about.wide)) about.seen = known(about.root);
}
