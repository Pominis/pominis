/**
 * A page of the same address may hold this player and show the title and the ending itself (`host: true` in `pominisEpisode`): then the
 * player leaves both to it, its last picture stays, and what the page's own buttons do is in `window.pominisPlayer`. The browser lets no
 * page of another address reach that object, so nobody else's page can change a story (section 6 of the format).
 */
import type { StoryPlayerHandle } from "../studio/features/story/player/StoryPlayer.tsx";
import type { Door } from "../studio/features/story/player/door.ts";
import { lastChoice, stepPlayback, type PlaybackStart, type PlaybackState } from "../studio/features/story/core/playback.ts";
import { activeCue, sceneCues, type CaptionMap } from "../studio/features/story/player/captions.ts";
import { whereNow } from "./place.ts";

/** How it stands, for the page's own buttons. */
export interface HostNow {
  /** `begun`: started in this visit. `kept`: there is a saved position from an earlier visit, and `start` continues there. */
  begun: boolean;
  kept: boolean;
  ended: boolean;
  held: boolean;
  /** The choice whose options are shown. */
  choice: string | null;
  /** Whether there is a previous line. */
  line: boolean;
  sound: boolean;
  /** The viewer has turned the sound off, as opposed to the browser not allowing sound yet. */
  quiet: boolean;
  /** Null if the story has none. */
  captions: boolean | null;
  /** The story has become visible since it started, so the page can remove its own cover. */
  seen: boolean;
  /** The address of the picture on screen; null while a clip or a card is shown. */
  picture: string | null;
  /** At an ending: what the characters think of this viewer. */
  remarks: readonly { by: string; text: string }[];
}

/** Where somebody is: the scene, its line counted from 1 or, in a clip, its second (`at`), the picks before it, the seconds played. */
export interface HostPlace {
  node: string;
  line: number;
  picks: string[];
  played: number;
  at?: number;
}
/** What is on screen this moment, for a page where people talk about it: the scene or the question, its line counted from 1 or, in a clip, its second, and the words one hears or reads. */
export interface HostMoment {
  node: string;
  line: number;
  words: string;
}
/** Where to begin: at a place somebody left, on this device or another, or a moment before a choice one comes to by these picks. */
export type HostStart = "beginning" | HostPlace | { choice: string; picks: string[] };

export interface HostPlayer {
  /** Starts at this place, or without one where the viewer stopped in this browser. Call it in the viewer's own tap or click. */
  start(at?: HostStart): void;
  /** Restarts from the beginning. */
  again(): void;
  /** Goes back to just before the last choice, or to the beginning if there was none. */
  back(): void;
  /**
   * The road not taken (door.ts): the other option, the first picture behind it, and `go` to take it. `theirs`: it leads to the ending someone
   * added, which this page is about; it is offered before any other until that ending has been reached (added.ts).
   */
  door(): { words: string; picture: string | null; theirs: boolean; go(): void } | null;
  /** The picks in order, joined by "-"; "_" at an ending that was reached without one. */
  way(): string;
  /** The choices made so far, in order; the viewer may answer one of them differently ("What if…?"). */
  asked(): string[];
  /** Where the viewer is, to continue later; null at an ending and while nothing would be lost by starting again. */
  place(): HostPlace | null;
  /** What is on screen now; null before the start and at an ending. */
  moment(): HostMoment | null;
  /** Pauses everything, including the music and a line that waits; or resumes. */
  hold(on: boolean): void;
  /** Goes back one line. */
  line(): void;
  sound(on: boolean): void;
  captions(on: boolean): void;
  /** Call it again whenever one of them changes. */
  buttons(mine: HostButtons): void;
  now(): HostNow;
  /** Calls back after every change; returns a function that stops it. */
  watch(changed: () => void): () => void;
}

/**
 * Buttons of the player for what the page around it does: the wide stage and the whole screen, and `talk`, what was said at this moment: how much, and its name. They are pressed inside the viewer's own
 * touch. `open`: the picture is a small one in the page; its button for the whole screen calls it, in the bar, or in the corner over what
 * is read or asked. A touch on the picture stays there: the first turns the sound on, one on an answer is that answer.
 */
export interface HostButtons {
  open?(): void;
  wide?: { on: boolean; turn(): void };
  full?: { on: boolean; turn(): void };
  talk?: { n: number; label: string; on: boolean; turn(): void };
}

/** What only the page around the player's stage knows (App.tsx). */
export interface HostSeat {
  handle: StoryPlayerHandle;
  started: boolean;
  kept: boolean;
  captions: boolean | null;
  /** The captions there are, also while they are turned off. */
  cues: CaptionMap | null;
  door: (Door & { theirs?: boolean }) | null;
  begin(at: PlaybackStart | null): void;
  showCaptions(on: boolean): void;
  showButtons(mine: HostButtons): void;
}

/** The picture one would find there; null: a clip or a card. */
export const pictureAt = (playback: PlaybackState, start: PlaybackStart): string | null =>
  stepPlayback(playback, { type: "goto", start }).state.screen?.picture?.url ?? null;

/** Lines are counted from 1 outside and from 0 inside; a clip knows no lines, but seconds. */
const startOf = (at: HostStart | undefined): PlaybackStart | null =>
  at === undefined
    ? null
    : at === "beginning"
    ? at
    : "choice" in at
    ? { choice: at.choice, secondsBefore: 3, picks: at.picks }
    : { node: at.node, at: at.at ?? Math.max(0, at.line - 1), picks: at.picks, played: at.played };

const placeIn = (playback: PlaybackState): HostPlace | null => {
  const { screen, phase, played } = playback;
  const pictures = screen?.kind === "pictures" ? screen : null;
  const line = !pictures ? 1 : phase === "choice" ? pictures.lines.length : pictures.line + 1;
  const place = whereNow(playback);
  if (place) return { ...place, line: pictures?.node === place.node ? line : 1 };
  // in the first scene a story kept by scenes begins anew; kept by lines there is something to lose
  return pictures && line > 1 && phase !== "ended" ? { node: pictures.node, picks: [], played, line } : null;
};

const momentIn = ({ screen, choice, position, phase }: PlaybackState, cues: CaptionMap | null): HostMoment | null => {
  if (choice) return { node: choice.id, line: 0, words: choice.prompt };
  if (!screen || phase === "idle" || phase === "ended") return null;
  const { node } = screen;
  return screen.kind === "clip"
    ? { node, line: Math.floor(position), words: activeCue(sceneCues(cues, node), position)?.text ?? "" }
    : { node, line: screen.line + 1, words: screen.lines[screen.line]?.whole ?? "" };
};

/** `seat` is asked each time, so the page keeps one object as long as the story is there. */
export function hostPlayer(seat: () => HostSeat, watch: HostPlayer["watch"]): HostPlayer {
  const at = () => seat().handle.getSnapshot();
  return {
    start(at) {
      seat().handle.unlock(); // inside the tap, whatever comes after it
      seat().begin(startOf(at));
    },
    again: () => seat().handle.restart(),
    back() {
      const choice = lastChoice(at().playback.log);
      if (choice === null) seat().handle.restart();
      else seat().handle.seek({ choice, secondsBefore: 3 });
    },
    door() {
      const { door, handle } = seat();
      return (
        door && {
          words: door.answer,
          picture: pictureAt(at().playback, door.behind),
          theirs: door.theirs === true,
          go: () => handle.seek(door.behind),
        }
      );
    },
    way: () => at().playback.routeKey,
    asked: () => at().playback.log.flatMap((entry) => (entry.kind === "choice" && entry.done && entry.by !== "only" ? [entry.node] : [])),
    place: () => placeIn(at().playback),
    moment: () => momentIn(at().playback, seat().cues),
    hold: (on) => (on ? seat().handle.pause(true) : seat().handle.play()),
    line: () => seat().handle.controller.previous(),
    sound(on) {
      const { controller } = seat().handle;
      if (on) controller.enableSound();
      else controller.setMuted(true);
    },
    captions: (on) => seat().showCaptions(on),
    buttons: (mine) => seat().showButtons(mine),
    now() {
      const { started, kept, captions } = seat();
      const { playback, paused, muted, sound, visual, seen } = at();
      return {
        begun: started,
        kept,
        ended: playback.phase === "ended",
        held: paused,
        choice: playback.choice?.id ?? null,
        line: playback.phase === "card" && (playback.screen?.line ?? 0) > 0,
        sound: !muted && sound === "on",
        quiet: muted,
        captions,
        seen,
        picture: visual.kind === "picture" ? visual.url : null,
        remarks: playback.ending?.remarks ?? [],
      };
    },
    watch,
  };
}
