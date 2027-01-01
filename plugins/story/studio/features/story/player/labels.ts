/**
 * Every string the story player shows. English defaults only: the host page
 * passes translations through the `labels` prop (no message catalogue of its
 * own, so the same component works in the Studio and in the public web
 * player). Placeholders in braces are filled by `formatLabel`.
 */
import { pickText, type StoryBody } from "../core/index.ts";

export const DEFAULT_PLAYER_LABELS = {
  /** Accessible name of the whole player. */
  player: "Story player",
  /** Episode line at the top while a choice is open or playback is paused; the title follows when there is one. {number} */
  episode: "Ep {number}",
  /** Accessible name of the group of options. */
  choice: "Your choice",
  /** What happens when nobody picks, for those who hear the page; on the screen the bar in the option says it. */
  choiceHint: "No pick? The highlighted option plays.",
  /** The same when doing nothing is a path of its own. */
  choiceHintTimeout: "If you don't choose, the story goes on.",
  /** Button of a card (a scene shown as text) and of what follows an ending. */
  next: "Continue",
  /** One line back in a scene told in pictures. */
  lineBack: "One line back",
  /** Lines go on by themselves: the switch, and what it does. */
  auto: "Auto",
  autoHint: "Lines go on by themselves",
  /** The quiet entry on the end card to a character who has something to say. {name} */
  talk: "Talk to {name}",
  /** The same for something else that comes after an ending and has no name. */
  more: "There is more",
  talkClose: "Close",
  /** Over what characters think of the viewer, on the end card. */
  remarks: "You, in their eyes",
  /** Said while the answer is on its way. {name} */
  typing: "{name} is typing",
  endingTag: "Ending",
  hiddenEndingTag: "Hidden ending",
  /** Under the words of an ending that somebody else than the author of the story has written. {name} */
  endingBy: "This ending is by {name}",
  /** Instead of "Ending" where the way only breaks off, and the first button there. */
  setbackTag: "Dead end",
  backToChoice: "Back to the last choice",
  /** Over the words of a choice, on the button that leads there: an ending nobody here has seen lies behind it. */
  door: "This leads to an ending you haven't seen",
  /** On an option this viewer has picked before. */
  before: "picked before",
  /** Instead of "Ending" when the story goes on in another episode. */
  continues: "To be continued",
  replay: "Replay",
  /** Centre button while paused, and its pair. */
  play: "Play",
  pause: "Pause",
  /** Shown when the browser will not start playback by itself. */
  tapToPlay: "Tap to play",
  /** Shown when the browser only allowed playback without sound. */
  tapForSound: "Turn on sound",
  buffering: "Loading",
  /** The bar at the foot: how far one has come, what its marks are, and its buttons. */
  way: "Where you are in the story",
  asks: "A question comes here",
  sound: "Sound",
  /** The button that says and changes how fast it goes ("1.5\u00d7"). */
  speed: "Speed",
  captions: "Captions",
  wide: "Wide",
  narrow: "Back to the page",
  full: "Full screen",
  /** Clip that failed to load. {scene} */
  loadErrorTitle: "This scene's video didn't load",
  loadErrorText: "Scene: {scene}",
  retry: "Try again",
  /** Story that cannot play. */
  errorTitle: "This story can't play yet",
  /** After the first three problems. {n} */
  errorMore: "and {n} more",
  /** The story cannot go on from here, or the host has no words for a problem. {code} */
  errorText: "Something in the story needs fixing ({code}).",
  /** The viewer's map of what they have seen. {seen} {total} */
  map: "Story map",
  mapHint: "Tap a place you have seen to go back to it.",
  mapEndings: "{seen} of {total} endings",
  mapClose: "Close the map",
  /** Said before the name of a place. */
  mapGo: "Go back to:",
  mapHere: "You are here",
  mapUnseen: "Not seen yet",
  /** Said after an option that was taken this time. */
  mapTaken: "taken this time",
  /** A way that nobody picks: time ran out. */
  mapNoPick: "No pick",
  /** Where the story itself decides between two ways. */
  mapDepends: "Depends on what happened before",
  /** Ways that lead to a place drawn elsewhere on the map. {title} */
  mapBack: "Back to \u201c{title}\u201d",
  mapOn: "On to \u201c{title}\u201d",
  /** Names for places without words of their own. */
  mapScene: "A scene",
  mapChoice: "A choice",
  /** Labels of the safe-area guide bands. */
  safeAreaTop: "Safe area \u00b7 app controls",
  safeAreaBottom: "Safe area \u00b7 app controls",
} as const;

export type PlayerLabelKey = keyof typeof DEFAULT_PLAYER_LABELS;
export type PlayerLabels = { [Key in PlayerLabelKey]: string };

/** Defaults with the host's overrides; blank or non-string overrides are ignored. */
export function mergeLabels(overrides?: Partial<PlayerLabels> | null): PlayerLabels {
  const merged: PlayerLabels = { ...DEFAULT_PLAYER_LABELS };
  if (!overrides) return merged;
  for (const key of Object.keys(DEFAULT_PLAYER_LABELS) as PlayerLabelKey[]) {
    const value = Object.hasOwn(overrides, key) ? overrides[key] : undefined;
    if (typeof value === "string" && value.trim() !== "") merged[key] = value;
  }
  return merged;
}

/** The episode's own title; "" when it has none or the title only repeats the number ("Episode 1", in English or Chinese) or the series. */
export function episodeTitle(
  { series, episode, languages }: Pick<StoryBody, "series" | "episode" | "languages">,
  language?: string,
): string {
  const title = pickText(episode.title, languages.default, language).trim();
  const repeats = new RegExp(`^(\\u7b2c\\s*${episode.number}\\s*\\u96c6|ep(isode)?\\.?\\s*${episode.number})$`, "i").test(title);
  return repeats || title === pickText(series?.title, languages.default, language).trim() ? "" : title;
}

/** Fills {name} placeholders; unknown placeholders stay as written. */
export function formatLabel(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
}

/** A name inside a sentence: "The old man" is "the old man" there. */
export function midSentence(name: string): string {
  return /^(?:The|A|An|My|Your|His|Her|Our|Their) (?=\S)/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}

/** The letter that stands for somebody without a picture: "O" for "The old man". */
export function initialOf(name: string): string {
  return Array.from(name.replace(/^(?:The|A|An) (?=\S)/i, ""))[0]?.toUpperCase() ?? "";
}
