/**
 * A scene as somebody has edited it in Cut and had it drawn there (`studio.clips[id].cut`): one video that a viewer sees in place of the pictures,
 * as long as the scene is still what it was cut from. The pictures stay what the story is made of: they are shown to who hears it in another
 * language, and again as soon as something of the scene has changed.
 */
import type { Cue } from "./captions.ts";
import { pickText, type SceneNode } from "./format.ts";
import { isObject } from "./json.ts";
import { isSeen, linesOf, namesIn } from "./lines.ts";
import { cuesOf, saidCaptions } from "./said.ts";
import { safeLook, type CaptionLook } from "./look.ts";
import type { Op } from "./ops.ts";
import type { SceneSource, Story } from "./types.ts";

export interface SceneCut {
  /** The video, a file of the project. */
  item: string;
  /** What the scene was then (`cutMark`). */
  of: string;
  /** The language that is spoken in it. */
  language: string;
  seconds: number;
  /** From when to when each line of the scene stands in it. */
  times: [number, number][];
  /** Lines whose words on the picture were changed in Cut, by their number. */
  words?: Record<string, string>;
  /** Its captions in the language that is spoken in it, as they stand there: divided, joined, taken away, added, each with a look of its own where it has one. */
  captions?: Cue[];
  /** The same in other languages, of a clip that came with captions in them: moved along with those. */
  said?: Record<string, Cue[]>;
  /** How all of them look, in every language, where that is another way than the lines of the story. */
  look?: CaptionLook;
  /** They are drawn into the picture: nothing stands over it. */
  burnt?: boolean;
  /** Videos of the project that were laid there and that the story does not name anywhere else: they are in use. */
  takes?: string[];
  /** Somebody has changed the music there: it is in the video. Else it goes on under it, as from scene to scene. */
  music?: boolean;
}

/** The same for the same thing, in whatever order its fields were written. */
const plain = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(plain)
    : isObject(value)
    ? Object.keys(value)
        .sort()
        .map((key) => [key, plain(value[key])])
    : value;
export function short(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let at = 0; at < text.length; at += 1) {
    a = Math.imul(a ^ text.charCodeAt(at), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(at), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** The clips of the maker's own a scene is, one after the other. */
export const clipsIn = (source: SceneSource | null | undefined): string[] => (source ? [source.item, ...(source.more ?? [])] : []);
const wordsIn = (story: Story, id: string, language: string) =>
  pickText((story.nodes[id] as SceneNode | undefined)?.text, story.languages.default, language);

/** What of a scene its cut is made of: its lines, pictures, sounds and voices, and its music when that is in it. */
export function cutMark(
  story: Story,
  id: string,
  { language = story.languages.default, music = false }: { language?: string; music?: boolean } = {},
): string {
  const text = wordsIn(story, id, language);
  const clip = story.studio.clips[id] ?? {};
  const voices = clip.voices?.[language] ?? {};
  const name = (story.nodes[id] as SceneNode).music;
  return short(
    JSON.stringify(
      plain([
        text,
        clip.pictures ?? [],
        clip.sounds ?? [],
        linesOf(text).map(({ whole }) => voices[whole] ?? null),
        music && name ? story.studio.music?.[name]?.item ?? null : null,
        ...(clip.source?.more?.length ? [clipsIn(clip.source)] : []),
      ]),
    ),
  );
}

/** `now`: a viewer sees it. `old`: the scene has changed since, and a viewer sees that. Null: nobody has cut this scene. */
export function cutState(story: Story, id: string): "now" | "old" | null {
  const cut = story.nodes[id]?.kind === "scene" ? story.studio.clips[id]?.cut : undefined;
  return !cut ? null : cut.of === cutMark(story, id, cut) ? "now" : "old";
}
/** The cut a viewer sees. */
export const cutOf = (story: Story, id: string): SceneCut | null => (cutState(story, id) === "now" ? story.studio.clips[id].cut! : null);

const inLook = (cues: Cue[], all: unknown): Cue[] =>
  cues.map(({ look, ...cue }): Cue => {
    const own = { ...safeLook(all), ...safeLook(look) };
    return Object.keys(own).length ? { ...cue, look: own } : cue;
  });
/** The captions of the video a viewer sees in a scene, by language: as it was cut, else those that came with the clip. Null: nobody has written any, only the scene's text may say what is heard. */
export function clipCaptions(story: Story, id: string): Record<string, Cue[]> | null {
  if (cutOf(story, id)) return cutCaptions(story, id);
  const { said, look } = story.studio.clips[id]?.source ?? {};
  return said ? Object.fromEntries(Object.entries(said).map(([language, cues]) => [language, inLook(cues, look)])) : null;
}
/** The caption `n` of what a viewer reads in a scene that shows a clip says `text` from now on; without a word it goes. */
export function wordsOps(story: Story, id: string, language: string, n: number, text: string): Op[] {
  const { source } = story.studio.clips[id] ?? {};
  const cut = cutOf(story, id);
  const now = clipCaptions(story, id)?.[language]?.[n];
  if (!now || now.text === text) return [];
  const changed = (cues: Cue[], at: number) => cues.flatMap((cue, m) => (m !== at ? [cue] : text.trim() ? [{ ...cue, text }] : []));
  const ops: Op[] = [];
  const said = source?.said?.[language];
  if (source && said) {
    const near = (cue: Cue) => Math.abs(cue.start - now.start);
    const at = said.indexOf(said.filter((cue) => cue.text === now.text).sort((a, b) => near(a) - near(b))[0]);
    if (at >= 0) ops.push({ op: "bindScene", node: id, source: { ...source, said: { ...source.said, [language]: changed(said, at) } } });
  }
  if (cut?.captions && language === cut.language) ops.push({ op: "setCut", node: id, cut: { ...cut, captions: changed(cut.captions, n) } });
  else if (cut?.said?.[language])
    ops.push({ op: "setCut", node: id, cut: { ...cut, said: { ...cut.said, [language]: changed(cut.said[language], n) } } });
  return ops;
}
/** The language that is spoken in it, and whether its music is in it. */
export function clipHeard(story: Story, id: string): { language?: string; music?: boolean } {
  const { language, music } = cutOf(story, id) ?? story.studio.clips[id]?.source ?? {};
  return { ...(language ? { language } : {}), ...(music ? { music } : {}) };
}

/** Its captions, by language: every line where it stands in the cut, also what nobody says. */
export function cutCaptions(story: Story, id: string): Record<string, Cue[]> {
  const cut = story.studio.clips[id]?.cut;
  if (!cut || cut.burnt) return {};
  const text = (story.nodes[id] as SceneNode).text ?? ""; // a clip that was brought has no words of the story, and may have got captions there
  const texts = typeof text === "string" ? { [story.languages.default]: text } : text;
  const out: Record<string, Cue[]> = {};
  const dressed = (cues: Cue[]) => inLook(cues, cut.look);
  for (const [language, cues] of Object.entries(cut.said ?? {})) if (cues.length) out[language] = dressed(cues);
  if (cut.captions?.length) out[cut.language] = dressed(cut.captions);
  for (const [language, words] of Object.entries(texts)) {
    if (out[language] || (language === cut.language && cut.captions)) continue;
    const lines = linesOf(words, namesIn(story));
    if (lines.length !== cut.times.length) {
      const found = saidCaptions({ [language]: words }, language, { seconds: cut.seconds, names: namesIn(story) })[language];
      if (found) out[language] = dressed(found);
      continue;
    }
    const shown = lines
      .flatMap((line, at) =>
        isSeen(line.whole)
          ? []
          : [
              {
                line: language === cut.language && cut.words?.[at + 1] !== undefined ? { ...line, words: cut.words[at + 1] } : line,
                span: { start: cut.times[at][0], end: cut.times[at][1] },
              },
            ],
      )
      .filter(({ line }) => line.words.trim());
    const found = cuesOf(
      shown.map((one) => one.line),
      shown.map((one) => one.span),
      cut.seconds,
    );
    if (found.length) out[language] = dressed(found);
  }
  return out;
}
