// A series that is filmed: the plan of a scene is a list of its shots, every picture of it moves, and what its video takes is said close to that before there is one.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { quietPlaces, shotsOf } from '../film.mjs';
import { shotsFor } from '../outline.mjs';
import { CAST, FILMED, LOOKS, placed, planFile, wordsOf } from '../pictures.mjs';
import { OUTLINE, STORY, agree, check, parse, progress, sizeOf, storyOf } from '../plan.mjs';
import { askForScenes } from '../writing/ask.mjs';
import { WRITING } from '../writing/kept.mjs';
import { brief, looksFor, outlineFor, planFor, textOf, wanted } from '../../../pominis/dev/stand-in/stories.mjs';

const read = async (root, file) => parse(await readFile(join(root, file), 'utf8'));
const put = async (root, file, value) => {
  await mkdir(join(root, file, '..'), { recursive: true });
  await writeFile(join(root, file), JSON.stringify(value));
};
const said = async (root) => (await check(root)).lines.join('\n');
/** The first scene of the story that is filmed is written with these lines, and who is in it is described. */
async function begun(text, zh = false) {
  const root = await mkdtemp(join(tmpdir(), 'shots-'));
  await put(root, OUTLINE, outlineFor(zh, 'film'));
  await agree(root);
  const story = await read(root, STORY);
  story.nodes.s1.text = text;
  await put(root, STORY, story);
  await put(root, WRITING, { state: 'stopped', why: 'first', by: 'quick', written: ['s1'] });
  await put(root, LOOKS, looksFor(zh, true, true));
  return root;
}
/** Its pictures are drawn as the plan has them, each with a face or without (`faces`: by their ids). */
async function drawn(root, faces) {
  const looks = await read(root, LOOKS);
  const people = {};
  await mkdir(join(root, 'assets/image'), { recursive: true });
  for (const [n, one] of looks.looks.entries()) {
    await writeFile(join(root, `assets/image/look-${n}.png`), 'x');
    people[one.name] = { picture: `assets/image/look-${n}.png`, agreed: true, words: wordsOf(one, looks.style) };
  }
  await put(root, CAST, { people });
  const { about } = await progress(root);
  const seen = {};
  for (const one of about.pictures.values()) {
    await writeFile(join(root, one.item), 'x');
    seen[one.item] = { size: 1, faces: faces.includes(one.id) ? [{ x: 0.3, y: 0.2, w: 0.3, h: 0.2 }] : [] };
  }
  await put(root, '.openfilm/seen.json', seen);
  const story = await read(root, STORY);
  story.studio.clips.s1 = { pictures: placed(about, 's1') };
  await put(root, STORY, story);
  return progress(root);
}
const TEXT = [
  '(The front room. The lamp is on.)',
  '(Rosa lifts the lid.)',
  'Rosa: One of them is dead.',
  '(The girl looks at the door.)',
  '(The door stands open.)',
  'The Girl: Not so loud.',
  '(Nobody moves.)',
];
const prompt = (words) => `${words} in @The front room`;
const PLAN = {
  light: 'Dusk, the standing lamp is on',
  pictures: [
    { id: '1', prompt: prompt('Wide: the piano, nobody') },
    { id: '2', prompt: prompt('Chest up: @Rosa') },
    { id: '3', prompt: prompt('The open door, nobody') },
    { id: '4', prompt: prompt('Close on the face: @The Girl') },
    { id: '5', prompt: prompt('From above: the hand of @Rosa on the wood') },
  ],
  views: [
    { line: 1, show: '1' },
    { line: 3, show: '2' },
    { line: 4, show: '3' },
    { line: 6, show: '4' },
    { line: 7, show: '5' },
  ],
};
/** What `check` says of the plan with this in place of what stands there. */
const saysOf = async (root, more) => {
  await put(root, planFile('s1'), { ...PLAN, ...more });
  return said(root);
};

test('a scene that is filmed is asked for as a list of its shots, as many as its lines need, and what is no shot is named', async () => {
  const root = await begun(TEXT.join('\n'));
  const told = await said(root);
  assert.match(told, /^- s1 "[^"]+": a list of its shots, at most 5 pictures, each shown once, to story\/pictures\/s1\.json/m);
  assert.doesNotMatch(told, /views/);
  assert.match(await saysOf(root, {}), /stop and leave the word to the person/, 'one that is a list of shots holds');
  /* a scene with more room for them has no more before somebody has seen it than were said */ const full = [TEXT[0], TEXT[1], TEXT[3], TEXT[4], TEXT[2], TEXT[6], '(Rain.)', TEXT[5], '(A car.)', TEXT[2].replace('dead', 'mute'), '(Steps.)', '(The bell.)']; // prettier-ignore
  assert.equal(shotsFor(full.map((one) => ({ who: one[0] === '(' ? '' : 'x', seconds: 2 }))).most, FILMED + 1);
  assert.match(await said(await begun(full.join('\n'))), new RegExp(`a list of its shots, at most ${FILMED} pictures`));
  const views = (...some) => ({ views: PLAN.views.map((one) => some.find(({ line }) => line === one.line) ?? one) });
  const back = await saysOf(root, views({ line: 7, show: '3' }));
  assert.match(back, /must: story\/pictures\/s1\.json: Picture 3 stands at lines 4, 7\. In a film one picture is one shot, shown once/);
  assert.match(await saysOf(root, views({ line: 4, show: '3', close: 'left' })), /`close` at line 4: a shot is shown whole/);
  assert.match(await saysOf(root, views({ line: 1, show: 's2.1' })), /Line 1 shows a picture of another scene/);
  // who speaks is seen, and nobody else's shot is on the screen
  const mute = await saysOf(root, views({ line: 3, show: '5' }, { line: 7, show: '2' }, { line: 6, show: '1' }, { line: 1, show: '4' }));
  assert.match(mute, /The Girl says line 6 and is not in its picture: show @The Girl there, saying it/);
  assert.doesNotMatch(mute, /Rosa says line 3/, 'a hand of theirs is a matter of the picture, and not of a program');
  assert.match(
    await saysOf(root, { pictures: PLAN.pictures.filter(({ id }) => id !== '3'), views: PLAN.views.filter(({ line }) => line !== 4) }),
    /Rosa says line 3, which is a shot of its own: one picture begins with it, and another one with the line after it/,
  );
  // six seconds are one shot, ten are two
  const long = await begun(['(It is dark.)', '(Rain.)', '(A lamp.)', '(A hand.)', '(The lid.)', 'Rosa: Well.'].join('\n'));
  const two = { pictures: PLAN.pictures.slice(0, 2), views: [{ line: 1, show: '1' }, { line: 6, show: '2' }] }; // prettier-ignore
  assert.match(await saysOf(long, two), /Picture 1 stands for 10 seconds from line 1 on; a shot is 8 at most/);
  // like the picture before: whoever is in that one is in this one, too
  const like = [
    ...PLAN.pictures.slice(0, 1),
    PLAN.pictures[1],
    { id: '3', prompt: prompt('The door') },
    { id: '6', prompt: prompt('@The Girl') },
  ];
  const same = { pictures: [...like, { id: '4', prompt: 'The same, her eyes have come up', like: '6' }, PLAN.pictures[4]] };
  assert.doesNotMatch(await saysOf(long, same), /is not in its picture/);
});
test('a visual novel is planned as ever: a picture comes back, nearer, and one of another scene is shown again', async () => {
  const root = await begun(TEXT.join('\n'));
  await put(root, OUTLINE, { ...(await read(root, OUTLINE)), length: 'normal' });
  assert.match(await said(root), /^- s1 "[^"]+": at most 5 pictures, about \d+ views, to/m);
  const views = [...PLAN.views.slice(0, 4), { line: 7, show: '1', close: 'top' }];
  assert.match(await saysOf(root, { pictures: PLAN.pictures.slice(0, 4), views }), /stop and leave the word to the person/);
});
test('nobody tells in a film: the first scene is mended before it is drawn, and the writer is not told how one tells', async () => {
  const text = [TEXT[0], 'The train rocks.', ...TEXT.slice(1)].join('\n');
  const root = await begun(text);
  assert.match(await said(root), /must: story\/story\.json: s1: Nobody tells in a film, and line 2 would be read aloud/);
  await put(root, OUTLINE, { ...(await read(root, OUTLINE)), length: 'normal' });
  assert.doesNotMatch(await said(root), /Nobody tells/);
  const outline = outlineFor(false, 'film');
  const { held } = await progress(root);
  const [film, novel] = ['film', 'normal'].map((length) => askForScenes({ ...outline, length }, held, ['s2'])[0].content);
  assert.match(film, /What is seen and what is said are two things[\s\S]*\*\*Nobody tells\*\*/);
  assert.doesNotMatch(film, /\*\*Told\*\*|third time he has asked/);
  assert.match(novel, /\*\*Told\*\*[\s\S]*third time he has asked/);
});
test('every picture of a filmed scene is a shot, whoever is in it; a page stands still; in a visual novel only those with somebody in them', async () => {
  const root = await begun(TEXT.join('\n'));
  await mkdir(join(root, 'story/pages'), { recursive: true });
  await writeFile(join(root, 'story/pages/letter.html'), '<p>Two weeks.</p>');
  const page = { id: '5', page: 'story/pages/letter.html' };
  await put(root, planFile('s1'), { ...PLAN, pictures: [...PLAN.pictures.slice(0, 4), page] });
  const at = await drawn(root, ['2', '4']);
  const shots = await shotsOf(at, 's1');
  assert.deepEqual(
    shots.map(({ line, speaks, seconds }) => [line, speaks, seconds]),
    [
      [1, '', 4],
      [3, 'One of them is dead.', shots[1].seconds],
      [4, '', 4],
      [6, 'Not so loud.', shots[3].seconds],
    ],
  );
  assert.match(shots[0].words, /^The front room\. The lamp is on\. Rosa lifts the lid\.\nWide: the piano/, 'both lines it stands through');
  at.about.film = false;
  assert.deepEqual(
    (await shotsOf(at, 's1')).map(({ line }) => line),
    [3, 6],
  );
});
test('an older plan in which one picture comes back: it is one shot, as long as all its places, and each has the part that follows', async () => {
  const root = await begun(TEXT.join('\n'));
  await put(root, planFile('s1'), PLAN);
  const { held } = await drawn(root, ['2', '4']);
  const clip = held.studio.clips.s1;
  const [wide, rosa, , girl] = clip.pictures;
  clip.pictures = [
    wide,
    { ...wide, from: 2, area: [0, 0, 0.6] },
    rosa, // she says line 3, and the picture stands on
    { ...wide, from: 5 },
    girl,
    { ...wide, from: 7 },
  ];
  const at = { held, about: (await progress(root)).about };
  const shots = await shotsOf(at, 's1');
  assert.deepEqual(
    shots.map(({ line, item, seconds }) => [line, item === wide.item ? 'wide' : item === rosa.item ? 'rosa' : 'girl', seconds]),
    [
      [1, 'wide', 8],
      [3, 'rosa', shots[1].seconds],
      [4, 'rosa', 3],
      [6, 'girl', shots[3].seconds],
    ],
  );
  const places = await quietPlaces(at, 's1', wide.item);
  assert.deepEqual(places.map(({ one, seconds }) => [one.from ?? 1, seconds]), [[1, 2], [2, 2], [5, 2], [7, 2]]); // prettier-ignore
  assert.equal(places[1].one, clip.pictures[1], 'its place in the story, and no other');
  assert.deepEqual((await quietPlaces(at, 's1', rosa.item)).map(({ one }) => one), [{ item: rosa.item, from: 4 }]); // prettier-ignore
  // one that has its clip at each of its places lacks nothing; where one of them has none it is a shot still
  for (const one of clip.pictures) if (one.item === wide.item) one.video = 'assets/video/a.mp4';
  assert.equal((await shotsOf(at, 's1')).length, 3);
  delete clip.pictures[1].video;
  assert.equal((await shotsOf(at, 's1')).length, 4);
});
test('a scene that goes on from the picture the one before ends on waits for its clip: it begins with the last frame, which is there only then', async () => {
  const root = await begun(TEXT.join('\n'));
  await put(root, planFile('s1'), PLAN);
  const at = await drawn(root, ['2', '4']);
  const { nodes, studio } = at.held;
  const last = studio.clips.s1.pictures.at(-1);
  nodes.s2.text = '(She waits.)\n(The lid falls.)';
  studio.clips.s2 = { pictures: [{ item: last.item }, { item: studio.clips.s1.pictures[0].item, from: 2 }] };
  assert.deepEqual((await shotsOf(at, 's2')).map(({ line }) => line), [2]); // prettier-ignore
  last.video = 'assets/video/a.mp4';
  assert.deepEqual((await shotsOf(at, 's2')).map(({ line }) => line), [1, 2]); // prettier-ignore
});
test('how many shots a story has is said at its outline close to what its scenes come to once they are written', () => {
  assert.deepEqual(shotsFor([]), { least: 0, most: 0 });
  const [seen, says] = [{ who: '', seconds: 2 }, { who: 'Rosa', seconds: 3 }]; // prettier-ignore
  assert.deepEqual(shotsFor([seen, seen, says, seen, says, says]), { least: 5, most: 5 });
  assert.deepEqual(shotsFor([seen, seen, seen, seen, seen, says]), { least: 3, most: 4 });
  for (const zh of [true, false]) {
    const story = structuredClone(storyOf(outlineFor(zh, 'film')));
    const before = sizeOf(story, 'film');
    for (const [id, node] of Object.entries(story.nodes)) if (node.kind === 'scene') node.text = brief(textOf(zh, id));
    const after = sizeOf(story, 'film');
    assert.ok(Math.abs(before.shots - after.shots) <= before.shots * 0.2, `${before.shots}, and then ${after.shots}`);
    assert.ok(before.shots > before.said && before.pictures > before.shots, 'silent ones, too, and who is drawn alone');
  }
  assert.equal(sizeOf(storyOf(outlineFor(true)), 'normal').shots, 0);
});
