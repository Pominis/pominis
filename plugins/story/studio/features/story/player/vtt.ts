/**
 * Reads a WebVTT caption file into the player's cues. Lenient where
 * files in the wild differ (CRLF, a BOM, timestamps without hours, cue
 * settings, NOTE / STYLE / REGION blocks, tags), strict where it matters: a
 * file that does not start with "WEBVTT" gives null, and a cue whose timing
 * line cannot be read is skipped. Text keeps its line breaks; tags are removed
 * and character references decoded, so the text is plain.
 *
 * The packages the Studio writes read back
 * exactly as their cues.
 */
import type { CaptionCue } from "./captions.ts";

const TIMING = /^((?:\d+:)?\d{2}:\d{2}\.\d{3})[ \t]+-->[ \t]+((?:\d+:)?\d{2}:\d{2}\.\d{3})(?:[ \t].*)?$/;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", nbsp: "\u00a0", lrm: "\u200e", rlm: "\u200f" };

function seconds(stamp: string): number {
  const parts = stamp.split(":");
  const [whole, millis] = parts.pop()!.split(".");
  const minutes = Number(parts.pop());
  const hours = parts.length ? Number(parts.pop()) : 0;
  // whole milliseconds first, then one division: 1.267 reads as 1.267, as the writer meant it
  return (hours * 3_600_000 + minutes * 60_000 + Number(whole) * 1000 + Number(millis)) / 1000;
}

function plain(line: string): string {
  return line.replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_match, name: string) => ENTITIES[name]);
}

/** The cues of a WebVTT file, in file order; null when it is not a WebVTT file. */
export function parseVtt(source: string): CaptionCue[] | null {
  const text = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  if (!/^WEBVTT(?:[ \t].*)?$/.test(lines[0] ?? "")) return null;
  const cues: CaptionCue[] = [];
  let index = 1;
  // the header runs to the first blank line
  while (index < lines.length && lines[index] !== "") index += 1;
  while (index < lines.length) {
    while (index < lines.length && lines[index] === "") index += 1;
    const block: string[] = [];
    while (index < lines.length && lines[index] !== "") block.push(lines[index++]);
    if (!block.length) break;
    if (/^(?:NOTE|STYLE|REGION)(?:[ \t]|$)/.test(block[0])) continue;
    const at = block[0].includes("-->") ? 0 : 1;
    const timing = TIMING.exec(block[at] ?? "");
    if (!timing) continue;
    const start = seconds(timing[1]);
    const end = seconds(timing[2]);
    const body = block.slice(at + 1).map(plain);
    if (!(end > start) || !body.some((line) => line.trim() !== "")) continue;
    cues.push({ start, end, text: body.join("\n") });
  }
  return cues;
}
