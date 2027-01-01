/**
 * A clip of the person's own among the pictures of a scene: the picture is itself a video. It is seen to its end, so its line stays as long as it
 * is, and its sound, a file called after it, goes where it goes.
 */
import { pickText, type SceneNode } from "./format.ts";
import { short } from "./cut.ts";
import { linesOf } from "./lines.ts";
import { applyOps, type Op } from "./ops.ts";
import type { PictureRef, Story } from "./types.ts";

export const isFilm = (item: string) => /\.(?:mp4|mov|webm|m4v)$/i.test(item);
/** The files that are made of a clip: its sound, when somebody speaks in it (`voice`) or not (`noise`), and its first picture. A part of it that begins later (pominis/money/shots.mjs) has the sound of the whole. */
export function clipSound(item: string): { voice: string; noise: string; first: string } {
  const key = short(item.replace(/-from-\d+(?=\.mp4$)/, ""));
  return { voice: `assets/audio/own/voice-${key}.m4a`, noise: `assets/audio/own/sound-${key}.m4a`, first: `assets/image/first-${key}.jpg` };
}

/** Names that are the same get a number each. */
export function apartNames(names: readonly string[]): string[] {
  const met = new Map<string, number>();
  return names.map((name) => {
    if (names.indexOf(name) === names.lastIndexOf(name)) return name;
    met.set(name, (met.get(name) ?? 0) + 1);
    return `${name} ${met.get(name)}`;
  });
}

const lineAt = (story: Story, id: string, line: number, language = story.languages.default) =>
  linesOf(textIn(story, id, language))[line - 1]?.whole;
const textIn = (story: Story, id: string, language: string) => {
  const text = (story.nodes[id] as SceneNode).text;
  return typeof text === "object" ? text[language] ?? "" : language === story.languages.default ? pickText(text, language) : "";
};
const films = (story: Story, id: string) =>
  new Map((story.studio.clips[id]?.pictures ?? []).filter((one) => isFilm(one.item)).map((one): [string, PictureRef] => [one.item, one]));
/** The languages a scene is told in. */
export const tongues = (story: Story, id: string) => {
  const text = (story.nodes[id] as SceneNode).text;
  return typeof text === "object" ? Object.keys(text) : [story.languages.default];
};

/**
 * What an edit of a scene means for the sounds of its clips: a clip that goes takes its sound along, one that is moved to another line has it there,
 * and a line whose words are written anew under a clip keeps the voice that is in it.
 */
export function withClipSounds(story: Story, ops: Op[]): Op[] {
  const nodes = new Set(
    ops
      .flatMap((op) => (op.op === "setPictures" || (op.op === "setField" && op.field === "text" && op.node) ? [op.node as string] : []))
      .filter((id) => story.nodes[id]?.kind === "scene" && films(story, id).size),
  );
  if (!nodes.size) return ops;
  const done = applyOps(story, ops);
  if (!done.ok || !done.story) return ops;
  const next = done.story;
  const more: Op[] = [];
  for (const id of nodes) {
    if (next.nodes[id]?.kind !== "scene") continue;
    const now = films(next, id);
    let sounds = next.studio.clips[id]?.sounds ?? [];
    for (const [item, was] of films(story, id)) {
      const { voice, noise } = clipSound(item);
      const is = now.get(item);
      const line = is?.from ?? 1;
      for (const language of tongues(next, id)) {
        const before = lineAt(story, id, was.from ?? 1, language);
        const after = is && lineAt(next, id, line, language);
        const voices = next.studio.clips[id]?.voices?.[language] ?? {};
        if (before === undefined || before === after || voices[before] !== voice) continue; // it is at its words, or not there
        more.push({ op: "setVoice", node: id, language, words: before, item: null });
        if (after && voices[after] !== voice) more.push({ op: "setVoice", node: id, language, words: after, item: voice });
      }
      if ((was.from ?? 1) !== line || !is)
        sounds = sounds.flatMap(({ from = 1, ...one }) =>
          one.item !== noise ? [{ ...one, ...(from > 1 ? { from } : {}) }] : is ? [{ ...one, ...(line > 1 ? { from: line } : {}) }] : [],
        );
    }
    if (JSON.stringify(sounds) !== JSON.stringify(next.studio.clips[id]?.sounds ?? []))
      more.push({ op: "setSounds", node: id, sounds: sounds.length ? sounds : null });
  }
  return more.length ? [...ops, ...more] : ops;
}
