/**
 * What the person has written in the story with their own hands, line by line: kept while they write (server.mjs, every change of the page
 * goes through there), so that an assistant that is asked to go on leaves it as it is. When some of it is gone after the assistant's work,
 * the assistant is told so, once (actions.mjs `check`). Studio's own folder: no part of the story, of a turn or of a version.
 *
 *   { scenes: { s1: ["林照：你来了。", …] }, words: { "c1 prompt": "…", "c1 a": "…", "e1 title": "…" } }
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { linesOf } from './core.mjs';
import { existsSync } from 'node:fs';
import { castOf } from '../../pominis/money/cast.mjs';

const FILE = '.openfilm/story-hand.json';
const say = (value, language) => (typeof value === 'string' ? value : value?.[language] ?? Object.values(value ?? {})[0] ?? '');
export async function readHand(root) {
  try {
    const said = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    return { scenes: { ...said?.scenes }, words: { ...said?.words } };
  } catch {
    return { scenes: {}, words: {} };
  }
}
async function write(root, value) {
  await mkdir(join(root, '.openfilm'), { recursive: true });
  const part = join(root, `${FILE}.${randomUUID().slice(0, 6)}`);
  await writeFile(part, JSON.stringify(value));
  await rename(part, join(root, FILE));
}

/** Names the page gave, which nobody wrote. */
const GIVEN = /^(?:第 \d+ 场|结局 \d+|(?:Scene|Ending|シーン|エンディング|장면|엔딩|Escena|Final) \d+)$/;
const lines = (story, id) => linesOf(say(story?.nodes?.[id]?.text, story?.languages?.default)).map((line) => line.whole);
/** The words of a choice or an ending, each with its place. */
function words(story) {
  const out = {};
  const language = story?.languages?.default;
  const put = (key, value) => {
    const text = say(value, language).trim();
    if (text && !GIVEN.test(text)) out[key] = text;
  };
  for (const [id, node] of Object.entries(story?.nodes ?? {})) {
    if (node.kind === 'choice') {
      put(`${id} prompt`, node.prompt);
      for (const option of node.options ?? []) put(`${id} ${option.id}`, option.label);
    } else if (node.kind === 'ending') {
      put(`${id} title`, node.title);
      put(`${id} summary`, node.summary);
    }
  }
  return out;
}
/** The person has made `after` of `before`. What they changed is theirs, what they took away is nobody's any more. */
export async function mine(root, before, after) {
  const was = await readHand(root);
  const now = { scenes: {}, words: {} };
  for (const id of Object.keys(after?.nodes ?? {}))
    if (after.nodes[id].kind === 'scene') {
      const old = new Set(lines(before, id));
      const own = new Set(was.scenes[id] ?? []);
      const here = lines(after, id).filter((line) => own.has(line) || !old.has(line));
      if (here.length) now.scenes[id] = here;
    }
  const [then, here] = [words(before), words(after)];
  for (const [key, text] of Object.entries(here)) if (was.words[key] === text || then[key] !== text) now.words[key] = text;
  if (JSON.stringify(now) !== JSON.stringify(was)) await write(root, now);
}
/** Scenes that are theirs: at least half of what stands there is. Their craft is not judged. */
export const ownScenes = (hand, story) =>
  Object.keys(hand.scenes).filter((id) => {
    const all = lines(story, id);
    const own = new Set(hand.scenes[id]);
    return all.length > 0 && all.filter((line) => own.has(line)).length * 2 >= all.length;
  });
/** What of theirs no longer stands in the story: said once, and then it is no longer watched. */
export async function gone(root, story) {
  const hand = await readHand(root);
  const here = words(story);
  const out = [];
  for (const [id, own] of Object.entries(hand.scenes)) {
    const all = new Set(lines(story, id));
    for (const line of own) if (!all.has(line)) out.push(`${id}: ${line}`);
  }
  for (const [key, text] of Object.entries(hand.words)) if (here[key] !== text) out.push(`${key}: ${text}`);
  if (out.length)
    await write(root, {
      scenes: Object.fromEntries(
        Object.entries(hand.scenes).flatMap(([id, own]) => {
          const all = new Set(lines(story, id));
          const left = own.filter((line) => all.has(line));
          return left.length ? [[id, left]] : [];
        }),
      ),
      words: Object.fromEntries(Object.entries(hand.words).filter(([key, text]) => here[key] === text)),
    });
  return out;
}

/** Their own picture for somebody, or of a place, before anybody has said how the story looks: kept where the faces are (story/cast.json), and it is that person's face once they have a `look`. `sheet`: a face and a whole figure on one picture, as the Studio draws somebody. */
export async function ownFace(root, name, path, sheet = false) {
  if (
    !name.trim() ||
    name.length > 40 ||
    !/^assets\/[^\0]+\.(png|jpe?g|webp)$/i.test(path) ||
    path.split('/').includes('..') ||
    !existsSync(join(root, path))
  )
    return false;
  await castOf(root, (cast) => {
    const had = cast.people[name];
    cast.people[name] = {
      picture: path,
      agreed: false,
      brought: true,
      ...(sheet ? { sheet: true } : {}),
      earlier: [...new Set([...(had?.earlier ?? []), ...(had?.picture ? [had.picture] : [])])].filter((one) => one !== path).slice(-40),
    };
  });
  return true;
}
