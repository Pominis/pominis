/**
 * Where a viewer stopped, kept in this browser until they come to an ending
 * (section 4 of the format, "Continuing"). Kept are the scene, in a clip its second,
 * what was picked before it, the time watched and the language; variables and everything else
 * follow from the picks. So the place still fits after a text was corrected. It
 * is offered only while the same picks lead to the same scene in the story as it
 * is now; after a change that makes them lead elsewhere the viewer starts anew.
 *
 * A page around the player may have kept a place, too, and hands it over whatever
 * became of the story meanwhile: `stillThere` says where that viewer begins.
 */
import { leadsTo, placeOf, type Place, type PlaybackStart, type PlaybackState } from "../studio/features/story/core/playback.ts";
import { choicesOn } from "../studio/features/story/player/door.ts";
import { isLanguageTag, type StoryBody } from "../studio/features/story/core/index.ts";
import type { KeyValueStore } from "./viewer.ts";

const KEY = "pominis.player.place.v1.";

/** A place, and in a clip the second one has come to (the scene begins anew without it). */
export interface Where extends Place {
  at?: number;
}

interface Kept extends Where {
  lang: string | null;
}

/** So many seconds back one goes on: what was said last is heard once more. */
const BACK = 3;
/** So far into the first clip something is lost by beginning again. */
const WORTH = 15;

/** Where a viewer is, to the second in a clip; null while nothing would be lost by beginning again, and at an ending. */
export function whereNow(playback: PlaybackState): Where | null {
  const { screen, phase, position, log, played } = playback;
  const place = placeOf(playback);
  const scene = log.findLast((entry) => entry.kind === "scene");
  if (!scene || screen?.kind !== "clip" || screen.node !== scene.node || (phase !== "scene" && phase !== "choice")) return place;
  const at = Math.floor((phase === "scene" ? position : scene.seconds ?? 0) - BACK);
  if (place) return at > 0 && place.node === scene.node ? { ...place, at } : place;
  return at >= WORTH - BACK ? { node: scene.node, picks: [], played, at } : null;
}

function read(storage: KeyValueStore | null, storyId: string): Kept | null {
  try {
    const kept = JSON.parse(storage?.getItem(KEY + storyId) ?? "null") as Partial<Kept> | null;
    if (typeof kept?.node !== "string" || !Array.isArray(kept.picks) || !kept.picks.every((pick) => typeof pick === "string")) return null;
    const played = typeof kept.played === "number" && kept.played > 0 ? kept.played : 0;
    const at = typeof kept.at === "number" && kept.at > 0 ? { at: kept.at } : {};
    return { node: kept.node, picks: kept.picks, played, ...at, lang: isLanguageTag(kept.lang) ? kept.lang : null };
  } catch {
    return null; // storage is refused, or what is there is not ours
  }
}

/** The place to go on from; null when there is none that still fits. */
export function keptPlace(storage: KeyValueStore | null, storyId: string, story: StoryBody, handed: Record<string, unknown>): Where | null {
  const kept = read(storage, storyId);
  if (!kept || !leadsTo(story, kept.node, kept.picks, handed)) return null;
  const { node, picks, played, at } = kept;
  return { node, picks, played, ...(at === undefined ? {} : { at }) };
}

/**
 * There, while the same picks lead there. Else the last question answered on that way which is still asked, a moment before it: what
 * lay behind it is no longer as it was. And where none of them is left, the beginning.
 */
export function stillThere(story: StoryBody, at: PlaybackStart, handed?: Record<string, unknown>): PlaybackStart {
  if (at === "beginning") return at;
  const { picks = [], played } = at;
  if (leadsTo(story, "node" in at ? at.node : at.choice, picks, handed)) return at;
  const last = choicesOn(story, picks, handed).findLast(({ before }) => before.length < picks.length);
  return last
    ? { choice: last.ahead.stop.node!, secondsBefore: 3, picks: last.before, ...(played === undefined ? {} : { played }) }
    : "beginning";
}

/** The language the story was left in. */
export function keptLanguage(storage: KeyValueStore | null, storyId: string | null): string | null {
  return storyId === null ? null : read(storage, storyId)?.lang ?? null;
}

/** Null: the viewer came to an ending, or is at the beginning. */
export function keepPlace(storage: KeyValueStore | null, storyId: string, place: Where | null, lang: string): void {
  try {
    storage?.setItem(KEY + storyId, JSON.stringify(place && { ...place, lang }));
  } catch {
    // private browsing or a full quota: there is nothing to go on from next time
  }
}

// ---------------------------------------------------------------- going on without a tap

const AUTO_KEY = "pominis.player.auto.v1";

/**
 * Whether lines go on by themselves: as the viewer had it last; before that, only
 * in a story that speaks, or where the page around has begun it like a film
 * (`plays`). In the first most lines go on by themselves anyway, and one without a
 * voice would look like a player that hangs. A story to be read waits: people read
 * at different speeds. Where no `button` stands to change it (a page that holds the
 * player, and a story that speaks), what they chose in another story does not count.
 */
export function autoWanted(storage: KeyValueStore | null, plays: boolean, button = true): boolean {
  if (!button) return plays;
  try {
    const kept = storage?.getItem(AUTO_KEY);
    return kept ? kept === "on" : plays;
  } catch {
    return plays;
  }
}

// ---------------------------------------------------------------- how loud

const LOUD_KEY = "pominis.player.volume.v1";

/** As this viewer had it last, 0 to 1; nothing to be heard is not kept, for the next film would seem to have no sound. */
export function volumeWanted(storage: KeyValueStore | null): number {
  try {
    const kept = Number(storage?.getItem(LOUD_KEY) || 1);
    return kept > 0 && kept <= 1 ? kept : 1;
  } catch {
    return 1;
  }
}

export function rememberVolume(storage: KeyValueStore | null, volume: number): void {
  if (volume <= 0) return;
  try {
    storage?.setItem(LOUD_KEY, String(volume));
  } catch {
    // it holds for this visit
  }
}

export function rememberAuto(storage: KeyValueStore | null, on: boolean): void {
  try {
    storage?.setItem(AUTO_KEY, on ? "on" : "off");
  } catch {
    // it holds for this visit
  }
}
