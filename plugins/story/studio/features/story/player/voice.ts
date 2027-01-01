/**
 * The voices of a scene told in pictures: one after the other in one `<audio>`
 * element, which a browser lets speak once it has played inside a tap. (An
 * element, not Web Audio as for the music: it needs no reading ahead, plays a
 * file beside a page from the disk, and stops where it is.) Says when a line has
 * been said, or that it cannot be heard; the machine decides what follows.
 */
import { pickLanguage, type SceneNode, type StoryBody } from "../core/format.ts";
import type { PlaybackOptions } from "../core/playback.ts";

export interface VoiceElementLike {
  src: string;
  muted: boolean;
  volume?: number;
  playbackRate: number;
  currentTime?: number;
  duration?: number;
  play(): Promise<void> | undefined | void;
  pause(): void;
  removeAttribute(name: string): void;
  addEventListener(type: "ended" | "error", listener: () => void): void;
}

/** Nobody has touched this page yet; a browser that does not say so is taken at its word later, when something does not play. */
export const untouched = (): boolean => typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === false;

let may: Promise<boolean> | null = null;
/**
 * Whether the browser lets sound begin before anybody has touched the page. It says so only when one tries; asked once, and best early: the
 * first sound of a page takes a browser some tenths of a second to get ready for, and a clip does not begin before its sound can.
 */
export const soundMayBegin = (): Promise<boolean> =>
  (may ??= (async () => {
    try {
      await new Audio(NOTHING).play();
      return true;
    } catch {
      return false;
    }
  })());

let silence: HTMLAudioElement | null = null;
/**
 * The browser finds its loudspeaker, which takes it some tenths of a second, a second and more on a busy machine, once; the first clip with sound waits for it.
 * A sound of no length is only loaded: that holds nothing up and needs no touch. It is never played, for Chrome stops a film that begins as another sound ends.
 */
export function readyToSound(): void {
  if (silence || typeof Audio === "undefined") return;
  silence = new Audio();
  silence.preload = "auto";
  silence.src = NOTHING;
}

/** Whether a story speaks to a viewer who reads this language. */
export function hasVoices(story: StoryBody, voices: PlaybackOptions["voices"], language?: string): boolean {
  return Object.entries(voices ?? {}).some(([id, said]) =>
    Object.hasOwn(said, pickLanguage((story.nodes[id] as SceneNode).text, story.languages.default, language)),
  );
}

/** No sound at all, to be played in the first tap, or to ask whether a browser plays any. */
const NOTHING = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

export class VoicePlayer {
  private element: VoiceElementLike | null = null;
  private done: ((ended: boolean) => void) | null = null;
  private ready = false;
  private muted = false;
  private rate = 1;
  private loudness = 1;
  private readonly create: () => VoiceElementLike;

  constructor(create: () => VoiceElementLike = () => new Audio()) {
    this.create = create;
  }

  /** From a tap, click or key. */
  unlock(): void {
    if (this.ready) return;
    this.ready = true;
    const element = this.audio();
    if (this.done) return; // a line is on its way already
    element.src = NOTHING;
    void Promise.resolve(element.play()).catch(() => undefined);
  }

  /** Says a line; `done` is called once, unless another line or `stop` comes first. */
  say(url: string, done: (ended: boolean) => void): void {
    const element = this.audio();
    this.done = done;
    element.src = url;
    element.muted = this.muted;
    element.volume = this.loudness;
    element.playbackRate = this.rate;
    this.play();
  }

  /** How much of the line has been said (0 to 1); undefined while nobody knows. */
  share(): number | undefined {
    const { currentTime = 0, duration = NaN } = this.element ?? {};
    return this.done && Number.isFinite(duration) && duration > 0 ? Math.min(1, currentTime / duration) : undefined;
  }

  stop(): void {
    if (!this.done) return;
    this.done = null;
    this.element?.pause();
  }

  pause(): void {
    if (this.done) this.element?.pause();
  }

  resume(): void {
    if (this.done) this.play();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.element) this.element.muted = muted;
  }

  setVolume(volume: number): void {
    this.loudness = volume;
    if (this.element) this.element.volume = volume;
  }

  setRate(rate: number): void {
    this.rate = rate;
    if (this.element) this.element.playbackRate = rate;
  }

  destroy(): void {
    this.stop();
    this.element?.removeAttribute("src");
    this.element = null;
    this.ready = false;
  }

  private audio(): VoiceElementLike {
    if (this.element) return this.element;
    const element = this.create();
    element.addEventListener("ended", () => this.finish(true));
    element.addEventListener("error", () => this.finish(false));
    this.element = element;
    return element;
  }

  private play(): void {
    const { done } = this;
    void Promise.resolve(this.element?.play()).catch((error: unknown) => {
      // stopped by the next line, not refused
      if ((error as { name?: string } | null)?.name !== "AbortError" && this.done === done) this.finish(false);
    });
  }

  private finish(ended: boolean): void {
    const { done } = this;
    this.done = null;
    done?.(ended);
  }
}
