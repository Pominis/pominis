/**
 * Captions of a filmed scene that brings none of its own, from the lines the scene's text says: one definition.
 *
 * When a line is heard is taken from the best source there is:
 * 1. the voices of the lines, where they lie on the timeline's sound tracks;
 * 2. the shots on the timeline, whose lines are known (`SaidPart`): the lines of a shot share its time by their length;
 * 3. nothing but the length of the clip: every line of the text, also what nobody says, has a share of it by its length.
 * A source counts for a language when it has as many spoken lines as the text in that language; so a translation stands under the
 * same words as the original. What nobody says gets no caption. Long lines are shown phrase after phrase.
 */
import { wide, type Cue } from "./captions.ts";
import type { Text } from "./format.ts";
import { linesOf, readingSeconds, type Line, type Names } from "./lines.ts";

/** What one shot says. */
export interface SaidPart {
  /** The videos made of it. */
  assets: readonly string[];
  /** How long each spoken line that begins in it takes to say, about. */
  lines: readonly number[];
  /** The same for the end of a line that began in the shot before. */
  on?: number;
}

export interface SaidSource {
  /** Length of the clip. */
  seconds: number;
  /** The timeline document's `data`, when the scene is rendered from one. */
  timeline?: unknown;
  parts?: readonly SaidPart[];
  /** By language and line: the asset of its voice. */
  voices?: Readonly<Record<string, Readonly<Record<string, string | null>>>>;
  /** Who speaks in the story (`namesIn`). */
  names?: Names;
}

interface Span {
  start: number;
  end: number;
}

/** A caption is about this wide at most: two rows on a phone. Chinese, Japanese and Korean characters count twice. */
const ROOM = 56;
const ASIDE = /\uff08[^\uff08\uff09]*\uff09|\([^()]*\)/g;
const PHRASE =
  /.*?(?:[\u3002\uff01\uff1f\u2026\uff1b\uff0c\u3001]+[\u201d\u2019\u300d\u300f\uff09"']*|[.!?,;:]+[\u201d\u2019)"']*(?= )|$) */gu;
const width = (text: string) => Array.from(text).reduce((sum, char) => sum + (wide(char) ? 2 : 1), 0);

/** The words of a line without what is only a direction ("(quietly)"). */
const spoken = (words: string) => words.replace(ASIDE, " ").split(" ").filter(Boolean).join(" ");

/** A line in pieces that have room on a phone. */
export function phrases(words: string): string[] {
  const out: string[] = [];
  for (const [phrase] of words.matchAll(PHRASE)) {
    if (!phrase) continue;
    const last = out.at(-1);
    if (last !== undefined && width((last + phrase).trimEnd()) <= ROOM) out[out.length - 1] = last + phrase;
    else out.push(phrase);
  }
  return out.map((phrase) => phrase.trim()).filter(Boolean);
}

interface Segment extends Span {
  asset: string;
}

const number = (value: unknown, other: number) => (typeof value === "number" && Number.isFinite(value) ? value : other);

/** The clips of the first picture track, and those of all sound tracks. */
function segments(timeline: unknown): { shots: Segment[]; sounds: Segment[] } {
  const shots: Segment[] = [];
  const sounds: Segment[] = [];
  let seen = false;
  const tracks = (timeline as { tracks?: unknown } | null | undefined)?.tracks;
  for (const track of (Array.isArray(tracks) ? tracks : []) as Array<{ kind?: string; clips?: Array<Record<string, any>> }>) {
    if (track.kind === "visual" && seen) continue;
    if (track.kind === "visual") seen = true;
    let at = 0;
    for (const clip of track.clips ?? []) {
      const start = track.kind === "visual" ? at : number(clip.start, 0);
      at = start + (number(clip.outPoint, 0) - number(clip.inPoint, 0)) / (number(clip.speed, 1) || 1);
      (track.kind === "visual" ? shots : sounds).push({ asset: clip.resource?.asset?.assetId ?? "", start, end: at });
    }
  }
  return { shots, sounds };
}

/** When each spoken line is said, from what is known of the shots. */
function fromShots(shots: readonly Segment[], parts: readonly SaidPart[]): Span[] {
  const runs: Array<Span & { part: SaidPart | undefined }> = [];
  for (const { asset, start, end } of shots) {
    const part = parts.find((entry) => entry.assets.includes(asset));
    const last = runs.at(-1);
    if (last && part && last.part === part) last.end = end; // a shot that was cut in two
    else runs.push({ part, start, end });
  }
  const spans: Span[] = [];
  for (const { part, start, end } of runs) {
    const on = (spans.length && part?.on) || 0;
    const all = (part?.lines ?? []).reduce((sum, value) => sum + value, on);
    if (!part || !all) continue;
    let at = start;
    if (on) spans[spans.length - 1].end = at = start + ((end - start) * on) / all;
    for (const value of part.lines) spans.push({ start: at, end: (at += ((end - start) * value) / all) });
  }
  return spans;
}

/** When each spoken line is said when only the length of the clip is known. */
function spread(lines: readonly Line[], seconds: number): Span[] {
  const all = lines.reduce((sum, line) => sum + readingSeconds(line.whole), 0);
  let at = 0;
  return lines.flatMap((line) => {
    const start = at;
    at += (seconds * readingSeconds(line.whole)) / all;
    return line.name ? [{ start, end: at }] : [];
  });
}

const round = (seconds: number) => Math.floor(seconds * 1000 + 0.5) / 1000;

/** The captions of lines whose places are known. */
export function cuesOf(lines: readonly Line[], spans: readonly Span[], seconds: number): Cue[] {
  return lines.flatMap((line, index) => {
    const parts = phrases(spoken(line.words));
    const all = parts.reduce((sum, part) => sum + width(part), 0);
    const { start, end } = spans[index];
    const length = Math.min(end, seconds) - start;
    let at = start;
    return parts.flatMap((text) => {
      const from = at;
      at += (length * width(text)) / all;
      return round(at) > round(from) ? [{ start: round(from), end: round(at), text }] : [];
    });
  });
}

/** The captions of a scene by language, from its text; {} when nobody says anything in it. */
export function saidCaptions(
  text: Text | undefined,
  own: string,
  { seconds, timeline, parts = [], voices = {}, names }: SaidSource,
): Record<string, Cue[]> {
  const texts = typeof text === "object" ? text : { [own]: text ?? "" };
  const { shots, sounds } = segments(timeline);
  const said = Object.fromEntries(
    Object.entries(texts).map(([language, words]) => [language, linesOf(words, names).filter((line) => line.name !== "")]),
  );
  const heard = (language: string): Span[] =>
    (said[language] ?? []).flatMap((line) => {
      const asset = voices[language]?.[line.whole];
      return (asset && sounds.find((sound) => sound.asset === asset)) || [];
    });
  const known = fromShots(shots, parts);
  const out: Record<string, Cue[]> = {};
  for (const [language, lines] of Object.entries(said)) {
    if (!lines.length) continue;
    const spans =
      [heard(language), heard(own), known].find((found) => found.length === lines.length) ??
      spread(linesOf(texts[language], names), seconds);
    const found = cuesOf(lines, spans, seconds);
    if (found.length) out[language] = found;
  }
  return out;
}
