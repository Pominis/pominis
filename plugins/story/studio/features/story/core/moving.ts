/**
 * How long the pictures of a scene stand, and which of its moving ones are far longer than that.
 */
import { pickText, type SceneNode } from "./format.ts";
import { own } from "./json.ts";
import { AFTER_VOICE_SECONDS, linesOf, readingSeconds } from "./lines.ts";
import { clipSound } from "./own.ts";
import type { VoiceSeconds } from "./routes.ts";
import type { PictureRef, Story } from "./types.ts";

/** Seconds that are lost before it is said. */
const SPARE = 2;

/** How long each picture of a scene stands in the story's own language, when the story goes on by itself. */
export function pictureSeconds(story: Story, id: string, lengths?: VoiceSeconds): number[] {
  const language = story.languages.default;
  const said = own(own(lengths ?? {}, id) ?? {}, language) ?? {};
  const lines = linesOf(pickText((story.nodes[id] as SceneNode).text, language)).map(({ whole }) => {
    const voice = own(said, whole);
    return voice === undefined
      ? { part: readingSeconds(whole), all: readingSeconds(whole) }
      : { part: voice, all: voice + AFTER_VOICE_SECONDS };
  });
  const before = (line: number) => lines.slice(0, line).reduce((sum, { all }) => sum + all, 0);
  const starts = (own(story.studio.clips, id)?.pictures ?? []).map(
    ({ from = 1, at = 0 }) => before(from - 1) + at * (lines[from - 1]?.part ?? 0),
  );
  return starts.map((start, index) => Math.max(0, (starts[index + 1] ?? before(lines.length)) - start));
}

export interface LongPicture {
  /** Counted from 1. */
  number: number;
  seconds: number;
  shown: number;
}

/** Moving pictures of which less than half is seen, because the next one comes before; one that never comes at all is said elsewhere, and in one that says its line the rest is heard. `films`: the seconds of each picture's video, null without one. */
export function longPictures(story: Story, id: string, films: readonly (number | null)[] = [], lengths?: VoiceSeconds): LongPicture[] {
  const tenth = (value: number) => Math.round(value * 10) / 10;
  const stands = films.some((seconds) => seconds !== null) ? pictureSeconds(story, id, lengths) : [];
  const { pictures = [], voices = {} } = own(story.studio.clips, id) ?? {};
  const lines = linesOf(pickText((story.nodes[id] as SceneNode).text, story.languages.default));
  const says = ({ video, from = 1 }: PictureRef) =>
    video !== undefined && own(own(voices, story.languages.default) ?? {}, lines[from - 1]?.whole ?? "") === clipSound(video).voice;
  return films.flatMap((seconds, index) =>
    seconds !== null &&
    !(pictures[index] && says(pictures[index])) &&
    stands[index] > 0 &&
    seconds > 2 * stands[index] &&
    seconds - stands[index] > SPARE
      ? [{ number: index + 1, seconds: tenth(seconds), shown: tenth(stands[index]) }]
      : [],
  );
}
