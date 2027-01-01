/**
 * Clips and music of the person's own, brought into a scene: which line each goes to, and what is written for it. A clip has a line of its own, as
 * long as it is; with somebody speaking in it that is heard as the line's voice, else its noise lies there. Pure; plugins/story/test/clips.test.mjs.
 */
import { applyOps, isFilm, linesOf, tongues, type Op, type PictureRef, type SceneNode, type Story } from "../core/index.ts";
import { clipOf } from "./clips.ts";
import { inOrder } from "./media.ts";
import { newLinesOps } from "./room.ts";

/** What the server says of a clip (plugins/story/clips.mjs). */
export interface OwnClip {
  item: string;
  name: string;
  seconds: number;
  /** Its first picture. */ first: string;
  sound: string | null;
  voiced: boolean;
}

const textIn = (story: Story, id: string, language: string) => {
  const text = (story.nodes[id] as SceneNode).text;
  return typeof text === "object" ? text[language] ?? "" : language === story.languages.default ? text ?? "" : "";
};
const wide = (story: Story) => /^(?:zh|ja)/i.test(story.languages.default);
/**
 * `line`: where they were let go, from 1; null: on the scene, then each goes to the first line that shows nothing yet. What finds no line, or one with
 * a clip on it already, gets a new one behind it, named in brackets after its file: nobody reads that, it says to the maker what is there.
 */
export function clipsOps(story: Story, id: string, line: number | null, clips: readonly OwnClip[]): { ops: Op[]; lines: number[] } {
  let now = story;
  const ops: Op[] = [];
  const lines: number[] = [];
  const put = (list: Op[]) => {
    if (!list.length) return;
    const next = applyOps(now, list);
    if (!next.ok || !next.story) return;
    now = next.story;
    ops.push(...list);
  };
  for (const clip of clips) {
    const pictures = clipOf(now, id).pictures ?? [];
    const count = linesOf(textIn(now, id, now.languages.default)).length;
    const at = (n: number) => pictures.filter((one) => (one.from ?? 1) === n);
    const free =
      line === null
        ? Array.from({ length: count }, (_, n) => n + 1).find((n) => !at(n).length && !lines.includes(n))
        : !lines.length && line <= count && !at(line).some((one) => isFilm(one.item))
        ? line
        : undefined;
    let to = free ?? 0;
    if (!free) {
      const after = Math.min(count, lines.at(-1) ?? line ?? count);
      put(newLinesOps(now, id, after, [wide(now) ? `（${clip.name}）` : `(${clip.name})`]));
      to = after + 1;
    }
    const others = (clipOf(now, id).pictures ?? []).filter((one) => (one.from ?? 1) !== to);
    const before = others.some((one) => (one.from ?? 1) < to);
    const next: PictureRef[] = [...(to > 1 && !before ? [{ item: clip.first }] : []), ...others, { item: clip.item, from: to }];
    put([{ op: "setPictures", node: id, pictures: inOrder(next) }]); // before it stands how it begins
    if (clip.sound && clip.voiced)
      for (const language of tongues(now, id)) {
        const own = linesOf(textIn(now, id, language));
        const words = own.length === linesOf(textIn(now, id, now.languages.default)).length ? own[to - 1]?.whole : undefined;
        if (words) put([{ op: "setVoice", node: id, language, words, item: clip.sound }]);
      }
    else if (clip.sound) {
      const sounds = clipOf(now, id).sounds ?? [];
      put([{ op: "setSounds", node: id, sounds: [...sounds, { item: clip.sound, ...(to > 1 ? { from: to } : {}) }] }]);
      if (!now.studio.quiet?.includes(clip.sound)) put([{ op: "setQuiet", items: [...(now.studio.quiet ?? []), clip.sound] }]);
    }
    lines.push(to);
  }
  return { ops, lines };
}
/** A sound let go on a scene and not on a line of it is its music, when it is as long as music is; else it is heard once where it begins. */
export const MUSIC_FROM = 20;
