/**
 * Which lines of a scene are said, by which sound, and which have none yet.
 *
 * A voice belongs to the words of its line. When only signs, spaces or how it is said were changed, the words in the actor's mouth
 * are still right, so the old voice goes on being heard; when a line became a question or a shout (or stopped being one) it is
 * heard, too, but counts as to be made. A line with other words is never said by an old voice: it is silent until its own is there.
 *
 * What nobody says (narration) counts only in a story where a voice reads such lines already; a "name" that is rather a sentence
 * (speakers.ts) counts as nobody.
 */
import { pickText, type Manifest, type SceneNode } from "./format.ts";
import { own } from "./json.ts";
import { AFTER_VOICE_SECONDS, isSeen, linesOf, namesIn, type Line } from "./lines.ts";
import type { VoiceSeconds } from "./routes.ts";
import { isDoubtful } from "./speakers.ts";
import type { Story } from "./types.ts";

const TONES: Readonly<Record<string, string>> = { "?": "?", "？": "?", "!": "!", "！": "!" };

const speaker = ({ name }: Line) =>
  name
    .replace(/ ?[(（][^)）]*[)）]$/u, "")
    .trim()
    .toLowerCase();
/** What is spoken; what stands in brackets among the words says how, as it does behind the name. */
const letters = ({ words }: Line) =>
  words
    .replace(/\uff08[^\uff08\uff09]*\uff09|\([^()]*\)/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
const said = (line: Line) => `${speaker(line)}\n${letters(line)}`;
const tone = ({ words }: Line) => [...new Set(Array.from(words).flatMap((sign) => TONES[sign] ?? []))].join("");
const read = (story: Story, whole: string): Line => linesOf(whole, namesIn(story))[0] ?? { name: "", words: "", whole };

function lines(story: Story, id: string, language: string): Line[] {
  const node = own(story.nodes, id);
  const text = node?.kind === "scene" ? node.text : undefined;
  const mine =
    typeof text === "object" && text !== null
      ? own(text as Record<string, string>, language)
      : language === story.languages.default
      ? (text as string | undefined)
      : undefined;
  const seen = new Set<string>();
  return linesOf(mine ?? "", namesIn(story)).filter(({ whole }) => !isSeen(whole) && !seen.has(whole) && seen.add(whole));
}

function voicesOf(story: Story, id: string, language: string): Record<string, string> {
  const clip = own(story.studio.clips, id);
  return clip?.source ? {} : own(clip?.voices ?? {}, language) ?? {};
}

/** For lines whose signs were changed since their voice was made: the line as it was then. */
export function earlierVoices(story: Story, id: string, language: string): Record<string, string> {
  const voices = voicesOf(story, id, language);
  const known = new Map(
    Object.keys(voices)
      .reverse()
      .map((words) => [said(read(story, words)), words]),
  );
  return Object.fromEntries(
    lines(story, id, language).flatMap((line) =>
      !Object.hasOwn(voices, line.whole) && letters(line) && known.has(said(line)) ? [[line.whole, known.get(said(line))!]] : [],
    ),
  );
}

/** Whether a voice made for these words is said by a line of the scene as it is now, in any language. */
export function isHeard(story: Story, id: string, words: string): boolean {
  return Object.keys(own(story.studio.clips, id)?.voices ?? {}).some(
    (language) =>
      Object.hasOwn(voicesOf(story, id, language), words) &&
      (lines(story, id, language).some(({ whole }) => whole === words) ||
        Object.values(earlierVoices(story, id, language)).includes(words)),
  );
}

/** A voice reads what nobody says, somewhere in the story. */
export function narrated(story: Story, language: string): boolean {
  return Object.keys(story.nodes).some((id) => Object.keys(voicesOf(story, id, language)).some((words) => !read(story, words).name));
}

/** The lines of a scene with voices that wait for one of their own. */
export function unvoiced(story: Story, id: string, language: string, reads?: boolean): string[] {
  const voices = voicesOf(story, id, language);
  if (!Object.keys(voices).length) return [];
  const old = earlierVoices(story, id, language);
  const aloud = reads ?? narrated(story, language);
  return lines(story, id, language)
    .filter(
      (line) =>
        !Object.hasOwn(voices, line.whole) &&
        letters(line) &&
        ((line.name && !isDoubtful(story, id, language, line.name)) || aloud) &&
        !(Object.hasOwn(old, line.whole) && tone(line) === tone(read(story, old[line.whole]))),
    )
    .map(({ whole }) => whole);
}

/** Speech of a packer like ours has about this many bits a second. */
const VOICE_BITS = 80_000;

/** How long each line of a package takes in the story's own language, as `files` say it, else by how large its voice is; a film that is to be seen to its end counts as a voice of that length. */
export function voicesIn({ nodes, languages, voices = {}, pictures = {}, files = [] }: Manifest): VoiceSeconds {
  const long = new Map(files.map(({ path, bytes, seconds }) => [path, seconds ?? (bytes * 8) / VOICE_BITS]));
  const language = languages.default;
  return Object.fromEntries(
    Object.entries(nodes).flatMap(([id, node]) => {
      if (node.kind !== "scene") return [];
      const said = own(own(voices, id) ?? {}, language) ?? [];
      const films = own(pictures, id) ?? [];
      const lines = linesOf(pickText((node as SceneNode).text, language)).flatMap(({ whole }, at): [string, number][] => {
        const file = said[at];
        const voice = (file && long.get(file)) || 0;
        const film = Math.max(0, ...films.map(({ from = 1, stays = 0 }) => (from === at + 1 ? stays - AFTER_VOICE_SECONDS : 0)));
        return voice || film ? [[whole, Math.max(voice, film)]] : [];
      });
      return lines.length ? [[id, { [language]: Object.fromEntries(lines) }]] : [];
    }),
  );
}
