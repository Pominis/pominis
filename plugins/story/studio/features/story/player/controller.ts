/**
 * PlayerController: runs the pure playback machine against real media.
 *
 * - Clock: one animation-frame loop while something moves. In a scene it reads
 *   the media time of the clip on screen and sends `mediaTime`; for everything
 *   else it sends `tick` (wall time x speed, at most 250 ms per frame so a
 *   background tab does not jump through a timer). No time passes while a clip
 *   loads.
 * - Effects of the machine go to the VideoPool (play / still / hold / clear)
 *   or to the host (`onEvent`).
 * - Viewer state the machine does not model: pause, sound (muted by the
 *   browser), tap-to-start, buffering (shown after 600 ms of waiting), a
 *   per-clip load error with a retry button, the 0.6 s highlight of a pick, its
 *   `notice`, and what is really on screen (`visual`: a card stays until the
 *   next clip has its first frame).
 * - Story or clip edits while playing go on at the same place with the same
 *   picks, the pause and a timer's progress (`resumePlayback`; no events).
 * - Commands that come from a tap, click or key (start, picks, "continue",
 *   pause, sound, retry) first `unlock()` the pool so WebKit lets every element
 *   play sound.
 * - The line: what is on screen comes first. Clips, pictures, sounds and music of what
 *   may come next are fetched only while that has all it needs (`free`): some seconds of
 *   a clip in the pool, a picture that stands and whose voice is heard.
 * - Pool signals that arrive while a dispatch is running are queued and handled
 *   right after it, so the machine is never re-entered.
 *
 * No React here; useStoryPlayback wraps it with useSyncExternalStore.
 */
import {
  PLAYED_EXTENSIONS,
  createPlayback,
  resumePlayback,
  stepPlayback,
  type OpenChoice,
  type PlaybackEffect,
  type PlaybackEvent,
  type PlaybackOptions,
  type PlaybackResult,
  type PlaybackStart,
  type PlaybackState,
  type ScenePicture,
  type SceneSound,
  placeSound,
  type ShownPicture,
  type StoryEvent,
} from "../core/playback.ts";
import { deepEqual, pickLanguage, pickText, type ClipMap, type Finding, type StoryBody } from "../core/index.ts";
import type { Text } from "../core/format.ts";
import { VideoPool, type ClipSizes, type MediaElementLike, type PoolSignal } from "./videoPool.ts";
import { aspectOf, type PlayerAspect } from "./layout.ts";
import type { MusicState, Track } from "./music.ts";
import { VoicePlayer, soundMayBegin, untouched } from "./voice.ts";

export interface Scheduler {
  /** Milliseconds, monotonic. */
  now(): number;
  frame(callback: () => void): number;
  cancelFrame(handle: number): void;
  timeout(callback: () => void, ms: number): number;
  clearTimeout(handle: number): void;
}

export function browserScheduler(): Scheduler {
  return {
    now: () => performance.now(),
    frame: (callback) => requestAnimationFrame(() => callback()),
    cancelFrame: (handle) => cancelAnimationFrame(handle),
    timeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (handle) => window.clearTimeout(handle),
  };
}

/** Creates the <video> elements of the pool (inline playback on phones, no native controls). */
export function createBrowserVideo(): MediaElementLike {
  const video = document.createElement("video");
  video.className = "psp-video";
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";
  video.controls = false;
  video.disablePictureInPicture = true;
  video.setAttribute("disableremoteplayback", "");
  // It fills the stage like a picture; one of quite another shape (a square one) is shown whole.
  video.addEventListener("loadedmetadata", () => {
    const shape = video.videoWidth / video.videoHeight / (video.clientWidth / video.clientHeight || 1);
    video.style.objectFit = Math.min(shape, 1 / shape) < 0.7 ? "contain" : "cover";
  });
  return video as unknown as MediaElementLike;
}

export type PlayerEvent =
  | StoryEvent
  /** The story can be played (section 6 of the format); not sent for a story with problems. */
  | { name: "ready" }
  /** A fresh run begins (first start, restart, replay, a new start point or forced route); not sent for seeks or edits. */
  | { name: "runStarted" }
  /** The browser only allowed playback without sound. */
  | { name: "soundBlocked" }
  /** The browser refused to start playback; the player waits for a tap. */
  | { name: "autoplayBlocked" }
  | { name: "loadError"; node: string | null };

export interface PlayerInput {
  /** A story whose form was checked. */
  story: StoryBody;
  /** Clips by node id; a scene without a playable one is told in pictures, or shown as a card. */
  clips: ClipMap | null | undefined;
  /** Pictures by scene id. */
  pictures?: Readonly<Record<string, readonly ScenePicture[]>>;
  /** The loops behind the names of music. */
  music?: Readonly<Record<string, Track>>;
  /** By scene: what is heard once over its pictures. */
  sounds?: Readonly<Record<string, readonly SceneSound[]>>;
  /** By scene and language: the address of each line's voice, null where nobody speaks. */
  voices?: PlaybackOptions["voices"];
  /** Why the story is not to be played (`playProblems`); the player shows them instead. */
  problems?: readonly Finding[];
  start?: PlaybackStart;
  forcedRoute?: string | null;
  /** The viewer's language, for texts that come in several. */
  language?: string;
  /** Values from the episode before (`carry`). */
  handed?: Record<string, unknown>;
}

export interface PlayerEpisode {
  title: string;
  number: number | null;
  aspect: PlayerAspect;
}

/** What is really on screen: a card or a picture stays until the next clip has its first frame. */
export type PlayerVisual =
  | { kind: "clip"; node: string }
  | ({ kind: "picture"; node: string } & ShownPicture)
  | { kind: "card"; node: string; title: string; text: string }
  | { kind: "none"; node: null };

export interface PlayerSnapshot {
  playback: PlaybackState;
  story: StoryBody;
  episode: PlayerEpisode;
  /** Playback has been started at least once (false until autoplay or the first tap). */
  started: boolean;
  /** Paused by the viewer. */
  paused: boolean;
  /** "muted": the browser refused sound; show "tap for sound". */
  sound: "on" | "muted";
  /** Muted by the viewer (the host's mute button); independent of `sound`. */
  muted: boolean;
  /** How loud the viewer wants it, 0 to 1. */
  volume: number;
  /** The browser refused to play at all; show "tap to play". */
  needsTap: boolean;
  /** Waiting for media for more than 600 ms. */
  buffering: boolean;
  loadError: { node: string | null; token: number } | null;
  /** A choice that was just decided, kept 0.6 s to show the chosen option. */
  flash: { choice: OpenChoice; optionId: string } | null;
  /** What the last pick has to say (`notice`), for a moment. */
  notice: string | null;
  visual: PlayerVisual;
  /** A line's voice is on its way: a moving picture that comes with the line begins with it. */
  voiceComes: boolean;
  /** What is on screen has all it needs: the line may be used for what comes next. */
  free: boolean;
  /** Since the start something could be seen: its first picture, words, or that it does not load. Until then a page may leave a picture of its own over the player. */
  seen: boolean;
  /** How fast it goes: 1 as it was made. */
  speed: number;
}

export type PlayerListener = (event: PlayerEvent, playback: PlaybackState) => void;

export interface PlayerControllerOptions {
  scheduler?: Scheduler;
  createVideo?: () => MediaElementLike;
  autoPlay?: boolean;
  speed?: number;
  muted?: boolean;
  volume?: number;
  /** `playback` is the state the event leads to. */
  onEvent?: PlayerListener;
  /**
   * "Try again" on a clip that did not load. Return true when the host reloads
   * that scene's clip itself: it must then pass a new `url` for the scene (also
   * when its own read failed again), and the player waits (spinner) instead of
   * loading the same url once more. Without it, or on false, the player loads
   * the same url again.
   */
  retryClip?: (node: string) => boolean;
  /** Plays the music and the sounds; made when the first tap comes (null without sound, as in tests). */
  createMusic?: () => MusicPlayerLike | null;
  /** Says the lines; default: an `<audio>` element. */
  voice?: VoicePlayer;
  /** Lines and cards go on by themselves from the start (the viewer can change it). */
  auto?: boolean;
  /**
   * Before the first start (autoPlay off, start "beginning"): fetch only the
   * beginning of the first clip (`preload="metadata"`), so the first picture
   * comes quickly after the tap. Nothing else is fetched before the start.
   * The public web player uses it behind its cover.
   */
  warmStart?: boolean;
  /** The host says when a picture stands on screen (`stands`); without that it counts as there at once. */
  tellsPictures?: boolean;
  /** A page begins the story, not a tap: the loudspeaker for its music waits for the first picture (`wakeMusic`). */
  byPage?: boolean;
  /** Where clips have a smaller file, too: which of the two is fetched (sizes.ts). Read once. */
  sizes?: ClipSizes | null;
}

export interface MusicPlayerLike {
  unlock(): void;
  set(state: MusicState): void;
  expect(urls: readonly string[]): void;
  once(url: string): void;
  hush(): void;
  destroy(): void;
}

export interface MediaHostAdapter {
  add(element: MediaElementLike): void;
  remove(element: MediaElementLike): void;
}

export const FLASH_MS = 600;
export const NOTICE_MS = 2500;
/** The page takes its own picture away in less than this once the first one of the story is there. */
export const MUSIC_AFTER_MS = 400;
export const BUFFERING_MS = 600;
export const MAX_FRAME_MS = 250;
/** What the button for the speed goes through. */
export const SPEEDS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** Clips that can be played: a url and a positive length. Scenes without one become cards. */
export function playableClips(clips: ClipMap | null | undefined): ClipMap | null {
  if (!clips || typeof clips !== "object") return null;
  const out: ClipMap = {};
  for (const [id, clip] of Object.entries(clips)) {
    if (!clip || typeof clip !== "object") continue;
    if (typeof clip.url !== "string" || clip.url === "") continue;
    if (typeof clip.seconds !== "number" || !Number.isFinite(clip.seconds) || clip.seconds <= 0) continue;
    Object.defineProperty(out, id, { value: { ...clip }, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** Without the scenes that were cut in another language than this viewer hears: those are told in their pictures. */
function heardClips({ clips, story, voices, language }: PlayerInput): ClipMap | null {
  const all = playableClips(clips);
  for (const [id, clip] of Object.entries(all ?? {})) {
    const mine = pickLanguage((story.nodes[id] as { text?: Text } | undefined)?.text, story.languages.default, language);
    if (clip.language && clip.language !== mine && voices && Object.hasOwn(voices, id) && voices[id][mine]?.some(Boolean)) delete all![id];
  }
  return all;
}

function sameClips(a: ClipMap | null, b: ClipMap | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.hasOwn(b, key) && a[key].url === b[key].url && a[key].seconds === b[key].seconds);
}

/** Whether two stories differ in anything playback depends on (`studio` holds only what the editor uses). */
export function playbackChanged(a: StoryBody, b: StoryBody): boolean {
  return a !== b && !deepEqual({ ...a, studio: null }, { ...b, studio: null });
}

function startKey(start: PlaybackStart | undefined): string {
  return JSON.stringify(start ?? "beginning");
}

function episodeOf({ story, language }: PlayerInput): PlayerEpisode {
  const { title, number, aspect } = story.episode;
  return { title: pickText(title, story.languages.default, language), number: number ?? null, aspect: aspectOf(aspect) };
}

export class PlayerController {
  private input: PlayerInput;
  private clips: ClipMap | null;
  private state: PlaybackState;
  private readonly scheduler: Scheduler;
  private readonly createVideo: () => MediaElementLike;
  private autoPlay: boolean;
  private readonly warmStart: boolean;
  private readonly tellsPictures: boolean;
  private readonly byPage: boolean;
  /** Music may be heard, and the loudspeaker for it waits for the first picture. */
  private musicWaits = false;
  /** What was to be heard meanwhile, once. */
  private missed: string | null = null;
  private readonly sizes: ClipSizes | null;
  /** The picture that is there, with its film, by its address. */
  private standing: string | null = null;
  private free = false;
  private seen = false;
  /** The first clip or picture of this visit had all it needs: from then on there is music. */
  private opened = false;
  private onEvent: PlayerListener | undefined;
  private announced = false;
  private retryClip: ((node: string) => boolean) | undefined;
  private readonly createMusic: (() => MusicPlayerLike | null) | undefined;
  private music: MusicPlayerLike | null = null;
  private readonly voice: VoicePlayer;
  /** The line whose voice is heard: its scene as it was entered, and its number. (Its picture may change meanwhile.) */
  private saying: string | null = null;
  /** It has been asked for, and nothing of it was heard yet. */
  private voiceComes = false;
  private auto: boolean;
  private pool: VideoPool | null = null;
  private attached = false;
  private started = false;
  private paused = false;
  private sound: "on" | "muted" = "on";
  private viewerMuted = false;
  private volume = 1;
  private needsTap = false;
  private buffering = false;
  private waitingSince: number | null = null;
  private loadError: PlayerSnapshot["loadError"] = null;
  private flash: PlayerSnapshot["flash"] = null;
  private flashTimer: number | null = null;
  private notice: string | null = null;
  private noticeTimer: number | null = null;
  private visual: PlayerVisual = { kind: "none", node: null };
  private speed = 1;
  private frameHandle: number | null = null;
  private dispatching = false;
  private readonly pending: PoolSignal[] = [];
  private lastFrame: number | null = null;
  private lastMediaTime: number | null = null;
  private snapshot: PlayerSnapshot;
  private readonly listeners = new Set<() => void>();

  constructor(input: PlayerInput, options: PlayerControllerOptions = {}) {
    this.input = input;
    this.scheduler = options.scheduler ?? browserScheduler();
    this.createVideo = options.createVideo ?? createBrowserVideo;
    this.autoPlay = options.autoPlay ?? true;
    this.warmStart = options.warmStart === true;
    this.tellsPictures = options.tellsPictures === true;
    this.byPage = options.byPage === true;
    this.sizes = options.sizes ?? null;
    this.onEvent = options.onEvent;
    this.retryClip = options.retryClip;
    this.createMusic = options.createMusic;
    this.voice = options.voice ?? new VoicePlayer();
    this.auto = options.auto === true;
    this.viewerMuted = options.muted === true;
    this.volume = options.volume ?? 1;
    this.voice.setVolume?.(this.volume);
    this.speed = options.speed ?? 1;
    this.clips = heardClips(input);
    this.state = this.build(input);
    this.snapshot = this.makeSnapshot();
  }

  // ---------------------------------------------------------------- store

  getSnapshot = (): PlayerSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // ---------------------------------------------------------------- lifecycle

  /** Connects the media host (the element the <video>s live in) and starts if autoplay is on. */
  attach(host: MediaHostAdapter): void {
    if (this.attached) this.detach();
    this.attached = true;
    this.pool = new VideoPool({
      host,
      create: this.createVideo,
      frame: (callback) => {
        this.scheduler.frame(callback);
      },
      timeout: (callback, ms) => {
        this.scheduler.timeout(callback, ms);
      },
      signal: (signal) => this.onPool(signal),
      sizes: this.sizes,
      now: () => this.scheduler.now(),
    });
    this.pool.setRate(this.speed);
    this.pool.setVolume(this.volume);
    this.pool.setMuted(this.sound === "muted" || this.viewerMuted);
    this.announce();
    if (this.state.phase === "idle") {
      if (this.autoPlay) this.begin();
      else {
        this.warm();
        this.publish();
      }
      return;
    }
    this.restorePicture();
    this.publish();
  }

  /** Releases every media element and stops the clock (the machine state is kept). */
  detach(): void {
    this.attached = false;
    if (this.frameHandle !== null) this.scheduler.cancelFrame(this.frameHandle);
    this.frameHandle = null;
    if (this.flashTimer !== null) this.scheduler.clearTimeout(this.flashTimer);
    this.flashTimer = null;
    this.flash = null;
    if (this.noticeTimer !== null) this.scheduler.clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
    this.notice = null;
    this.pool?.destroy();
    this.pool = null;
    this.music?.destroy();
    this.music = null;
    this.voice.destroy();
    this.saying = null;
    this.voiceComes = false;
    this.lastFrame = null;
    this.lastMediaTime = null;
    this.waitingSince = null;
    this.buffering = false;
  }

  /** The picture has another size now. */
  resized(): void {
    this.pool?.resized();
  }

  setAutoPlay(autoPlay: boolean): void {
    this.autoPlay = autoPlay;
  }

  /** New props from the host. Start point or forced route: a fresh run. Anything else: same place. */
  update(input: PlayerInput): void {
    const previous = this.input;
    const previousClips = this.clips;
    this.input = input;
    this.clips = heardClips(input);
    const optionsChanged =
      startKey(previous.start) !== startKey(input.start) || (previous.forcedRoute ?? null) !== (input.forcedRoute ?? null);
    const storyChanged =
      playbackChanged(previous.story, input.story) ||
      previous.language !== input.language ||
      !deepEqual(previous.problems ?? [], input.problems ?? []);
    const clipsChanged =
      !sameClips(previousClips, this.clips) ||
      !deepEqual([previous.pictures, previous.sounds, previous.voices], [input.pictures, input.sounds, input.voices]);
    if (!optionsChanged && !storyChanged && !clipsChanged) return this.syncMusic();
    if (optionsChanged || !this.started || this.refused()) {
      this.state = this.build(input);
      this.loadError = null;
      this.flash = null;
      if (this.attached) this.announce();
      if (this.refused()) {
        this.pool?.clear();
        this.visual = { kind: "none", node: null };
      }
      if (this.started && this.attached) this.restartRun();
      else if (this.attached && this.autoPlay && this.state.phase === "idle") this.begin();
      else {
        this.warm();
        this.publish();
      }
      return;
    }
    this.rebase();
  }

  // ---------------------------------------------------------------- commands

  /** Starts playback from idle, from a tap or click. */
  start(): void {
    if (this.state.phase !== "idle") return;
    this.gesture();
    this.begin();
  }

  /** Plays again from the configured start, from a tap, click or key. */
  restart(): void {
    if (!this.refused()) this.gesture();
    this.restartRun();
  }

  /**
   * For a host's own tap, click or key handler outside the player (a route
   * list, start chips): lets every media element play with sound later, as
   * the player's own controls do (WebKit gates sound per element).
   */
  unlock(): void {
    this.gesture();
  }

  /** Autoplay start (not a gesture, so no unlock). */
  private begin(): void {
    if (this.state.phase !== "idle") return;
    // play-test starts by itself, after a click elsewhere on its page
    if (untouched()) this.askForSound();
    else if (typeof navigator !== "undefined" && navigator.userActivation) this.wakeMusic();
    this.started = true;
    this.paused = false;
    this.emit({ name: "runStarted" });
    if (!this.dispatch({ type: "restart" })) this.publish();
  }

  private restartRun(): void {
    if (this.refused()) {
      this.publish();
      return;
    }
    this.started = true;
    this.paused = false;
    this.loadError = null;
    this.music?.hush();
    this.emit({ name: "runStarted" });
    if (!this.dispatch({ type: "restart" })) this.publish();
  }

  /** Moves inside the scene that plays, or to another place of the story (back: with the state it had there). */
  seek(start: PlaybackStart): void {
    if (this.refused()) return;
    this.gesture();
    const wasPaused = this.paused;
    this.paused = false;
    this.loadError = null;
    const { phase, choice, node } = this.state;
    const inside = phase === "scene" && !choice && start !== "beginning" && "node" in start && start.node === node;
    const wasStarted = this.started;
    this.started = true;
    this.music?.hush();
    if (!this.dispatch(inside ? { type: "seek", at: start.at ?? 0 } : { type: "goto", start })) {
      this.started = wasStarted;
      this.paused = wasPaused;
      this.publish();
    }
  }

  /**
   * A pick from the overlay or a key. Ignored while a load error covers the
   * stage, and during the 0.6 s highlight of the previous pick (a double tap
   * must not also answer a choice that follows straight after). Whoever answers
   * wants it to go on: a pause is over, for the voice, the clip and the time of
   * what comes next, and also where the question was too new to be answered.
   */
  pick(optionId: string): void {
    if (this.loadError || this.flash) return;
    this.gesture();
    this.dispatch({ type: "pick", optionId });
    this.setPaused(false);
  }

  /** The viewer continues: the next line, on from a card, or from what follows an ending. Ignored when a pick was just made (a double tap). */
  next(): void {
    if (this.loadError || this.flash) return;
    this.gesture();
    if (this.paused && this.state.phase === "card") return this.setPaused(false);
    this.dispatch({ type: "next" });
  }

  /** One line back in a scene told in pictures. */
  previous(): void {
    this.gesture();
    this.dispatch({ type: "previous" });
  }

  /** The viewer opens what comes after the ending. */
  open(): void {
    this.gesture();
    this.dispatch({ type: "open" });
  }

  /** The viewer's reply to a message; a pause is over with it, as with an answer. */
  reply(id: string): void {
    this.gesture();
    this.dispatch({ type: "outcome", outcome: id });
    this.setPaused(false);
  }

  /** Space, and a press on the picture: a film stands still or goes on, words go on to the next line. */
  togglePause(): void {
    this.gesture();
    if (this.needsTap) return this.tapToStart();
    const phase = this.state.phase;
    if (phase === "card") return this.next();
    if (phase === "idle") return this.start();
    if (phase === "ended" || phase === "error") return;
    this.setPaused(!this.paused);
  }

  /**
   * The button of the bar, and K: whatever goes on by itself stands still (a clip, a moving picture, a voice, the time to
   * the next line, music), and goes on from there with the next press. It never leads to another line.
   */
  hold(): void {
    this.gesture();
    if (this.needsTap) return this.tapToStart();
    const phase = this.state.phase;
    if (phase === "idle") return this.start();
    if (phase === "ended" || phase === "error") return;
    this.setPaused(!this.paused);
  }

  play(): void {
    this.gesture();
    if (this.needsTap) return this.tapToStart();
    if (this.state.phase === "idle") return this.start();
    this.setPaused(false);
  }

  /** `whole`: the page puts the story aside, with its music. */
  pause(whole = false): void {
    const { phase, screen, goesOnIn } = this.state;
    // a line or a card that waits for the viewer stands still anyway, unless its picture moves
    const goes = whole || screen?.voice || screen?.picture?.video || goesOnIn !== null;
    if (phase === "scene" || phase === "choice" || (phase === "card" && goes)) this.setPaused(true);
  }

  /** The viewer lets lines and cards go on by themselves, or no longer. */
  setAuto(on: boolean): void {
    this.gesture();
    this.auto = on;
    if (!this.dispatch({ type: "auto", on })) this.publish();
  }

  /** In a tap / click handler: turn sound on (the browser allows it inside a user gesture); also ends a viewer mute. */
  enableSound(): void {
    this.sound = "on";
    this.viewerMuted = false;
    if (this.volume === 0) this.loudAgain(); // the slider was at nothing: the button is to be heard
    this.pool?.setMuted(false);
    this.gesture();
    if (!this.paused) this.resumeClip();
    this.publish();
  }

  /** In a tap / click handler: start after the browser blocked autoplay. */
  tapToStart(): void {
    this.needsTap = false;
    this.sound = "on";
    this.pool?.setMuted(this.viewerMuted);
    this.gesture();
    if (this.state.phase === "idle") {
      this.start();
      return;
    }
    this.paused = false;
    this.resumeClip();
    this.lastFrame = null;
    this.publish();
  }

  /** The viewer asked to load the failed clip again (never automatic). */
  retry(): void {
    const failed = this.loadError;
    if (!failed) return;
    this.gesture();
    this.loadError = null;
    this.waitingSince = this.scheduler.now();
    // "Try again" means "play it": a pause the failure may have caused does not stay.
    this.paused = false;
    if (failed.node !== null && this.retryClip?.(failed.node)) {
      // The host reloads the clip and passes a new url (an update), which puts the picture back.
      this.publish();
      return;
    }
    const screen = this.state.screen;
    const at = screen?.held ? screen.seconds : this.state.position;
    this.pool?.retry(failed.token, at);
    this.publish();
  }

  /** Clips, voices and every clock alike, so that a choice opens and closes at the same places of the film. */
  setSpeed(speed: number): void {
    const wanted = Math.min(SPEEDS[SPEEDS.length - 1], Math.max(SPEEDS[0], speed));
    if (wanted === this.speed) return;
    this.speed = wanted;
    this.pool?.setRate(this.speed);
    this.voice.setRate(this.speed);
    this.publish();
  }

  private loudAgain(): void {
    this.volume = 1;
    this.pool?.setVolume(1);
    this.voice.setVolume?.(1);
  }

  /** As loud as the viewer wants it; whoever moves it up from nothing wants to hear something. */
  setVolume(volume: number): void {
    const wanted = Math.min(1, Math.max(0, Math.round(volume * 100) / 100));
    if (wanted === this.volume && !this.viewerMuted && this.sound === "on") return;
    this.volume = wanted;
    this.pool?.setVolume(wanted);
    this.voice.setVolume?.(wanted);
    if (wanted > 0 && (this.viewerMuted || this.sound === "muted")) return this.enableSound();
    this.publish();
  }

  /** Viewer mute (the host's mute button). Unmuting after the browser refused sound needs a tap: use enableSound(). */
  setMuted(muted: boolean): void {
    if (this.viewerMuted === muted) return;
    this.viewerMuted = muted;
    this.pool?.setMuted(muted || this.sound === "muted");
    this.publish();
  }

  // ---------------------------------------------------------------- internals

  /** Inside a tap, click or key: the browser lets everything have sound from now on. */
  private gesture(): void {
    if (untouched()) return this.askForSound(); // a page that begins the story as it opens: it was not a touch
    this.pool?.unlock();
    if (this.input.voices && Object.keys(this.input.voices).length) this.voice.unlock();
    this.wakeMusic();
  }

  private asked = false;
  /** Silent until the browser has said that it may be heard; else a tap is asked for (the snapshot's `sound`). */
  private askForSound(): void {
    if (this.asked) return;
    this.asked = true;
    const { music, sounds, voices } = this.input;
    if (![this.clips, music, sounds, voices].some((one) => one && Object.keys(one).length)) return; // there is nothing to hear
    this.sound = "muted";
    this.pool?.setMuted(true);
    void soundMayBegin().then((may) => {
      if (!may || this.sound === "on") return;
      this.sound = "on";
      this.pool?.setMuted(this.viewerMuted);
      this.wakeMusic();
      this.publish();
    });
  }

  /** Says the line on screen once, stops when it has gone, and stands still with the picture. */
  private syncVoice(): void {
    const { phase, screen } = this.state;
    const line = this.attached && this.started && phase === "card" && screen?.voice ? screen : null;
    this.voice.setMuted(this.viewerMuted || this.sound === "muted");
    const key = line && `${line.token}:${line.line}`;
    if (key === this.saying) return;
    this.saying = key;
    this.voiceComes = line !== null;
    if (!line) return this.voice.stop();
    this.voice.say(line.voice!, (ended) => this.dispatch({ type: "voice", line: line.line, ended, token: line.token }));
    if (this.paused) this.voice.pause();
  }

  /**
   * The first music of a browser holds the whole page up until its loudspeaker is there, a second and more on a busy machine, and no clip is asked for
   * meanwhile. Inside a tap it has to be now (WebKit). Where a page begins the story it comes after the first picture: a film moves on by itself then.
   */
  private wakeMusic(): void {
    const { music = {}, sounds = {} } = this.input;
    if (!this.attached || !(Object.keys(music).length + Object.keys(sounds).length)) return;
    this.musicWaits = this.byPage && !this.seen;
    if (this.musicWaits) return;
    this.music ??= this.createMusic?.() ?? null;
    this.music?.unlock();
    this.expectSounds();
  }

  private syncMusic(): void {
    if (!this.music) return;
    const { phase, music, screen } = this.state;
    const tracks = this.input.music ?? {};
    const cut = screen?.kind === "clip" && this.clips && Object.hasOwn(this.clips, screen.node) ? this.clips[screen.node] : undefined;
    const track = music !== null && !cut?.music && Object.hasOwn(tracks, music) ? tracks[music] : null;
    const here = screen && screen.kind !== "clip" ? placeSound(this.input.sounds, screen.node, screen.line) : null; // a clip has its own
    this.music.set({
      track: this.started && this.opened ? track : null,
      place: this.started && this.opened && here ? { url: here.url, seconds: here.seconds! } : null,
      under:
        phase === "ended"
          ? null
          : cut?.language
          ? "voice"
          : screen?.kind === "clip"
          ? "clip"
          : phase === "card" && screen?.voice
          ? "voice"
          : null,
      over: phase === "ended" && !this.state.ending?.setback,
      running: this.started && !this.paused && !this.needsTap && phase !== "idle" && phase !== "error",
      muted: this.viewerMuted || this.sound === "muted",
      volume: this.volume,
    });
  }

  private options({ start, forcedRoute, language, handed, problems, pictures, sounds, voices }: PlayerInput): PlaybackOptions {
    return {
      start,
      forcedRoute: forcedRoute ?? null,
      language,
      handed,
      problems,
      pictures,
      sounds,
      voices,
      auto: this.auto,
      extensions: PLAYED_EXTENSIONS,
    };
  }

  private build(input: PlayerInput): PlaybackState {
    return createPlayback(input.story, this.clips, this.options(input));
  }

  /** The host found reasons not to play this story. (A run that cannot go on is an `error` too, but can start again.) */
  private refused(): boolean {
    return Boolean(this.state.error?.findings.length);
  }

  private announce(): void {
    if (this.announced || this.refused()) return;
    this.announced = true;
    this.emit({ name: "ready" });
  }

  /** A clip runs on screen: a scene's, or the one a choice shows again and again. */
  private clipRuns(): boolean {
    const { phase, screen } = this.state;
    return (phase === "scene" || phase === "choice") && screen?.kind === "clip" && !screen.held;
  }

  private resumeClip(): void {
    if (this.clipRuns()) this.pool?.resume(this.state.screen!.token);
  }

  /** The first picture is there; its film may still be on its way. */
  shows(): void {
    if (this.seen) return;
    this.isSeen();
    this.publish();
  }

  /** The picture on screen is there, and its film has begun. */
  stands(url: string): void {
    if (this.standing === url) return;
    this.standing = url;
    this.publish();
  }

  private isSeen(): void {
    this.seen = true;
    if (!this.musicWaits) return;
    this.musicWaits = false;
    this.scheduler.timeout(() => {
      this.wakeMusic();
      if (this.missed) this.music?.once(this.missed);
      this.missed = null;
      this.publish();
    }, MUSIC_AFTER_MS);
  }

  private syncSeen(): void {
    const { screen, phase } = this.state;
    const comes = screen?.kind === "clip" ? this.visual.kind === "none" : this.tellsPictures && Boolean(screen?.picture);
    if (this.started && ((screen !== null && !comes) || this.loadError || this.needsTap || phase === "error")) this.isSeen();
  }

  /** Whether what is on screen has all it needs, and what may be fetched then. */
  private syncLine(): void {
    const { screen, phase } = this.state;
    const { pool } = this;
    let free = false;
    if (screen?.kind === "clip") free = pool?.lineFree === true;
    else if (phase !== "idle") {
      free = !this.tellsPictures || screen?.kind !== "pictures" || (this.standing === screen.picture?.url && !this.voiceComes);
      pool?.lend(free);
    }
    if (free === this.free) return;
    this.free = free;
    if (!free) return;
    this.opened = true;
    this.expectSounds();
  }

  /** Story or clips changed during a run: it goes on at the same place, or starts again when that place is gone. */
  private rebase(): void {
    const wasPaused = this.paused;
    this.flash = null;
    this.loadError = null;
    const resumed = resumePlayback(this.state, this.input.story, this.clips, this.options(this.input));
    if (!resumed) {
      this.state = this.build(this.input);
      this.emit({ name: "runStarted" });
      if (!this.dispatch({ type: "restart" })) this.publish();
      return;
    }
    this.apply(resumed, true);
    if (this.refused()) this.pool?.hold();
    if (!wasPaused) return;
    this.paused = true;
    this.pool?.pause();
    this.publish();
  }

  private dispatch(event: PlaybackEvent): boolean {
    const result = stepPlayback(this.state, event);
    if (result.state === this.state && result.effects.length === 0) return false;
    this.apply(result);
    return true;
  }

  private apply({ state, effects }: PlaybackResult, silent = false): void {
    const previous = this.state;
    this.state = state;
    const outer = !this.dispatching;
    this.dispatching = true;
    try {
      this.runEffects(effects, previous, silent);
      if (state.screen !== previous.screen) this.showPicture(); // a line has no effect of its own
      if (state.preload !== previous.preload || state.screen !== previous.screen) this.syncPreload();
    } finally {
      if (outer) this.dispatching = false;
    }
    this.publish();
    if (outer) this.drainSignals();
  }

  private drainSignals(): void {
    while (this.pending.length > 0 && !this.dispatching) this.onPool(this.pending.shift()!);
  }

  private runEffects(effects: PlaybackEffect[], previous: PlaybackState, silent: boolean): void {
    const pool = this.pool;
    for (const effect of effects) {
      switch (effect.type) {
        case "play":
          if (!silent) this.paused = false;
          this.loadError = null;
          this.lastMediaTime = null;
          this.waitingSince = this.scheduler.now();
          if (effect.url) pool?.play(effect.node, effect.url, effect.from, effect.token, effect.loop);
          break;
        case "still":
          this.loadError = null;
          this.lastMediaTime = null;
          this.waitingSince = null;
          if (effect.url) pool?.still(effect.node, effect.url, effect.at, effect.token);
          break;
        case "card":
          this.loadError = null;
          pool?.hold(true);
          this.showCard();
          this.waitingSince = null;
          break;
        case "clear":
          this.loadError = null;
          pool?.clear();
          this.visual = { kind: "none", node: null };
          this.waitingSince = null;
          break;
        case "stop":
          pool?.hold();
          this.waitingSince = null;
          break;
        case "notice":
          this.showNotice(effect.text);
          break;
        case "sound":
          if (this.byPage && !this.music) this.missed = effect.url;
          this.music?.once(effect.url);
          break;
        case "emit": {
          const { event } = effect;
          if (event.name === "pick" && previous.choice?.id === event.choice) this.startFlash(previous.choice, event.option);
          this.emit(event);
          break;
        }
      }
    }
  }

  private startFlash(choice: OpenChoice, optionId: string): void {
    if (this.flashTimer !== null) this.scheduler.clearTimeout(this.flashTimer);
    this.flash = { choice, optionId };
    this.flashTimer = this.scheduler.timeout(() => {
      this.flashTimer = null;
      this.flash = null;
      this.publish();
    }, FLASH_MS);
  }

  private showCard(): void {
    const { screen } = this.state;
    if (screen?.kind === "card") this.visual = { kind: "card", node: screen.node, title: screen.title, text: screen.text };
  }

  private showPicture(): void {
    const { screen } = this.state;
    if (screen?.picture) this.visual = { kind: "picture", node: screen.node, ...screen.picture };
  }

  private showNotice(text: string): void {
    if (this.noticeTimer !== null) this.scheduler.clearTimeout(this.noticeTimer);
    this.notice = text;
    this.noticeTimer = this.scheduler.timeout(() => {
      this.noticeTimer = null;
      this.notice = null;
      this.publish();
    }, NOTICE_MS);
  }

  private emit(event: PlayerEvent): void {
    const listener = this.onEvent;
    if (!listener) return;
    try {
      listener(event, this.state);
    } catch (error) {
      // A host bug must not break playback; surface it without unwinding the machine.
      queueMicrotask(() => {
        throw error;
      });
    }
  }

  /** warmStart: before the first start, only the beginning of the first clip is fetched (metadata preload). */
  private warm(): void {
    const pool = this.pool;
    if (!pool || !this.warmStart || this.started || this.state.phase !== "idle") return;
    const first = this.firstClip();
    pool.preload(first ? [first] : [], "metadata");
  }

  /** The clip a run from the beginning shows first (null for a card or another start point). */
  private firstClip(): { node: string; url: string } | null {
    const { story, start } = this.input;
    const node = start === undefined || start === "beginning" ? story.start : undefined;
    const url =
      node !== undefined && story.nodes[node]?.kind === "scene" && this.clips && Object.hasOwn(this.clips, node)
        ? this.clips[node].url
        : undefined;
    return url ? { node: node!, url } : null;
  }

  private syncPreload(): void {
    const pool = this.pool;
    if (!pool) return;
    const clips = this.clips;
    const items: Array<{ node: string; url: string }> = [];
    for (const node of this.state.preload) {
      const url = clips && Object.hasOwn(clips, node) ? clips[node].url : undefined;
      if (url) items.push({ node, url });
    }
    pool.preload(items);
    this.expectSounds();
  }

  /** The sounds of the scene on screen and of those that may come next. */
  private expectSounds(): void {
    const { sounds } = this.input;
    if (!this.music || !sounds || !this.free) return;
    const { screen, preload } = this.state;
    const scenes = [...[...preload].reverse(), ...(screen ? [screen.node] : [this.input.story.start ?? ""])];
    this.music.expect(
      scenes.flatMap((id) => (Object.hasOwn(sounds, id) ? sounds[id].filter(({ loop }) => !loop).map(({ url }) => url) : [])),
    );
  }

  /** After attach with a machine already running (a remount): put the picture back. */
  private restorePicture(): void {
    const pool = this.pool;
    const state = this.state;
    const screen = state.screen;
    if (!pool) return;
    this.syncPreload();
    if (!screen) {
      this.visual = { kind: "none", node: null };
      return;
    }
    if (screen.kind === "card") return this.showCard();
    if (screen.kind === "pictures") return this.showPicture();
    if (!screen.url) return;
    if (this.clipRuns()) {
      const loop = state.phase === "choice";
      pool.play(screen.node, screen.url, loop ? 0 : state.position, screen.token, loop);
      if (this.paused || this.needsTap) pool.pause();
      this.waitingSince = this.scheduler.now();
    } else pool.still(screen.node, screen.url, screen.seconds, screen.token);
  }

  private onPool(signal: PoolSignal): void {
    if (this.dispatching) {
      this.pending.push(signal);
      return;
    }
    const screen = this.state.screen;
    const current = "token" in signal && screen !== null && signal.token === screen.token;
    switch (signal.type) {
      case "shown":
        if (!current || !screen) return;
        this.visual = { kind: "clip", node: screen.node };
        this.waitingSince = null;
        this.publish();
        return;
      case "time":
        // Frames drive time while the page is visible; timeupdate keeps it going when frames stop (background tab).
        if (current && !this.paused) this.mediaTime(signal.seconds, signal.token);
        return;
      case "ended":
        this.waitingSince = null;
        if (!current) return;
        // Everything up to the end was played, also what no frame reported (a tab in the background).
        this.dispatch({ type: "mediaTime", seconds: Math.max(this.state.position, signal.seconds), token: signal.token });
        this.dispatch({ type: "mediaEnded", token: signal.token });
        return;
      case "line":
        if (screen?.kind === "clip") this.publish();
        return;
      case "waiting":
        if (current && this.clipRuns() && this.waitingSince === null) {
          this.waitingSince = this.scheduler.now();
          this.publish();
        }
        return;
      case "playing":
        if (current) {
          this.waitingSince = null;
          this.updateBuffering(this.scheduler.now());
        }
        return;
      case "error":
        if (!current) return;
        this.loadError = { node: signal.node, token: signal.token };
        this.waitingSince = null;
        this.buffering = false;
        this.emit({ name: "loadError", node: signal.node });
        this.publish();
        return;
      case "blocked":
        if (!current) return;
        this.needsTap = true;
        this.emit({ name: "autoplayBlocked" });
        this.publish();
        return;
      case "muted":
        this.sound = "muted";
        this.emit({ name: "soundBlocked" });
        this.publish();
        return;
      case "paused":
        // The browser stopped the clip (media key, iOS interruption): show it as paused.
        if (current && this.clipRuns() && !this.paused) {
          this.paused = true;
          this.lastFrame = null;
          this.publish();
        }
        return;
      case "resumed":
        if (current && this.paused && this.clipRuns()) {
          this.paused = false;
          this.lastFrame = null;
          this.publish();
        }
        return;
    }
  }

  private mediaTime(seconds: number, token: number): void {
    const last = this.lastMediaTime;
    if (seconds === last) return;
    this.lastMediaTime = seconds;
    // Only real progress proves the clip is not waiting (a first reading of 0 does not).
    if (last !== null && seconds > last) this.waitingSince = null;
    this.dispatch({ type: "mediaTime", seconds, token });
  }

  private setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.pool?.pause();
      this.voice.pause();
    } else {
      this.resumeClip();
      this.voice.resume();
    }
    this.lastFrame = null;
    this.publish();
  }

  private wantsClock(): boolean {
    const { phase } = this.state;
    const moving = phase === "scene" || phase === "card" || phase === "choice";
    return this.attached && moving && !this.paused && !this.needsTap && this.loadError === null;
  }

  private schedule(): void {
    if (this.frameHandle !== null || !this.wantsClock()) return;
    this.frameHandle = this.scheduler.frame(this.onFrame);
  }

  private readonly onFrame = (): void => {
    this.frameHandle = null;
    if (!this.attached) return;
    const now = this.scheduler.now();
    const last = this.lastFrame;
    this.lastFrame = now;
    if (!this.wantsClock()) {
      this.lastFrame = null;
      this.updateBuffering(now);
      return;
    }
    const { phase, screen } = this.state;
    const pool = this.pool;
    if (phase === "scene" && this.clipRuns()) {
      if (screen && pool) {
        const time = pool.currentTime(screen.token);
        if (time !== null) this.mediaTime(time, screen.token);
        // Safety net for a missed `ended` event.
        if (this.state.phase === "scene" && this.state.screen?.token === screen.token && pool.isEnded(screen.token)) {
          this.dispatch({ type: "mediaEnded", token: screen.token });
        }
      }
    } else if (last !== null && this.waitingSince === null) {
      const dt = (Math.min(now - last, MAX_FRAME_MS) / 1000) * this.speed;
      const heard = this.saying ? this.voice.share() : undefined;
      if (this.voiceComes && heard) {
        this.voiceComes = false;
        this.publish();
      }
      if (dt > 0) this.dispatch({ type: "tick", dt, ...(this.saying ? { heard } : {}) });
    }
    this.updateBuffering(now);
    this.schedule();
  };

  private updateBuffering(now: number): void {
    const waiting =
      this.waitingSince !== null &&
      this.clipRuns() &&
      !this.paused &&
      !this.needsTap &&
      this.loadError === null &&
      now - this.waitingSince >= BUFFERING_MS;
    if (waiting !== this.buffering) {
      this.buffering = waiting;
      this.publish();
    }
  }

  private makeSnapshot(): PlayerSnapshot {
    return {
      playback: this.state,
      story: this.input.story,
      episode: episodeOf(this.input),
      started: this.started,
      paused: this.paused,
      sound: this.sound,
      muted: this.viewerMuted,
      volume: this.volume,
      needsTap: this.needsTap,
      buffering: this.buffering,
      loadError: this.loadError,
      flash: this.flash,
      notice: this.notice,
      visual: this.visual,
      voiceComes: this.voiceComes,
      free: this.free,
      seen: this.seen,
      speed: this.speed,
    };
  }

  private publish(): void {
    this.syncVoice();
    this.syncLine();
    this.syncMusic();
    this.syncSeen();
    this.snapshot = this.makeSnapshot();
    for (const listener of [...this.listeners]) listener();
    this.schedule();
  }
}
