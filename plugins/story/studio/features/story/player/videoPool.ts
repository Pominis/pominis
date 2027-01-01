/**
 * Stacked <video> elements for cuts without a black frame.
 *
 * One element is in front (what the viewer sees). A cut to a preloaded clip
 * that already holds the wanted frame (a preload at its start) moves it to the
 * front at once. Any other cut starts the next clip in an element stacked
 * right behind it (rendered but covered), and only when that element has its
 * first frame on screen does it move to the front; the old one pauses at the
 * cut and is released after the swap. The first frame is detected with
 * `requestVideoFrameCallback` where it exists (with a short safety timeout
 * after `playing` / `seeked`), else with two animation frames after `playing`
 * (or `seeked` for a still).
 *
 * Preload: the clips the machine asks for are loaded in the background, hidden, one
 * after the other, and only while the line is free (`feed`): the clip on screen has it
 * for itself until some seconds of it lie ready, and more of them while its end is far. A background clip gets a few seconds and
 * no more: with `preload="metadata"` a browser stops fetching and keeps what it has, with
 * "auto" it goes on. (A host's warm start before the first tap fetches the beginning of
 * the first clip in the same way.) Everything else is released with
 * `removeAttribute("src")` + `load()`, which frees the decoder and buffers.
 *
 * Sound: `play()` is first tried with sound. If the browser refuses
 * (NotAllowedError) the pool mutes every element and tries once more; if that
 * is refused too it reports `blocked` and waits for a tap. WebKit allows sound
 * per element only after a play() inside a user gesture, so `unlock()` (called
 * from the host's tap and click handlers) creates the whole set of elements and
 * touches each one once; unlocked elements are kept instead of dropped. A
 * failed load is reported once (`error`) and never retried by itself, except that a clip whose
 * small file is not there is fetched whole. Pauses
 * and plays the browser makes on its own (a media key, iOS interrupting) are
 * reported as `paused` / `resumed`.
 *
 * A line that dies: a telephone changes its network, or something on the way forgets a connection, and no browser asks again by
 * itself; the picture would stand for ever. Where the clip on screen has run dry and nothing has come for three seconds it is asked
 * for anew, from the moment it stands at, in an element behind it (`doubt`).
 *
 * Sizes: a clip may have a smaller file, too (sizes.ts). Everything here goes by the clip's own address;
 * which file is fetched is asked once, when an element is given the clip, so nothing changes its size
 * while it is shown. Two clips of different sizes meet in a cut like any others.
 *
 * Written against a small element interface so tests can drive it with fakes.
 */

export interface MediaElementLike {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly readyState: number;
  /** What of it has been fetched, in seconds; without it everything counts as fetched. */
  readonly buffered?: { readonly length: number; start(index: number): number; end(index: number): number };
  readonly paused: boolean;
  readonly ended: boolean;
  muted: boolean;
  /** Without it, or where setting it does nothing (a telephone of Apple's), a clip's sound breaks off. */
  volume?: number;
  playbackRate: number;
  loop: boolean;
  preload: string;
  play(): Promise<void> | undefined | void;
  pause(): void;
  load(): void;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  requestVideoFrameCallback?: (callback: (now: number, metadata: unknown) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
}

export type PoolSignal =
  /** The clip of this token has its first frame on screen. */
  | { type: "shown"; token: number }
  /** Media time from `timeupdate` (the controller also reads it every frame). */
  | { type: "time"; token: number; seconds: number }
  | { type: "ended"; token: number; seconds: number }
  | { type: "waiting"; token: number }
  | { type: "playing"; token: number }
  | { type: "error"; token: number; node: string | null }
  /** play() was refused even without sound: a tap is needed. */
  | { type: "blocked"; token: number }
  /** play() with sound was refused; everything is muted now. */
  | { type: "muted" }
  /** The browser paused the clip on screen by itself (not the player). */
  | { type: "paused"; token: number }
  /** The browser resumed it by itself (a media key). */
  | { type: "resumed"; token: number }
  /** The clip on screen has enough in hand for others to be fetched, or no longer. */
  | { type: "line"; free: boolean };

/** Which file of a clip is fetched, and what is heard of the line on the way (sizes.ts). */
export interface ClipSizes {
  of(clip: string): string;
  heard(clip: string, file: string, seconds: number, ms: number): void;
  /** The line carries little more than the clips want. */
  readonly tight: boolean;
}

export interface VideoPoolOptions {
  host: { add(element: MediaElementLike): void; remove(element: MediaElementLike): void };
  create(): MediaElementLike;
  /** Next animation frame. */
  frame(callback: () => void): void;
  timeout(callback: () => void, ms: number): void;
  signal(signal: PoolSignal): void;
  /** Without it every clip has one size. */
  sizes?: ClipSizes | null;
  /** Milliseconds; without it no line is watched. */
  now?(): number;
  /** Most clips kept loaded besides the one on screen (default 4: every option of a choice). */
  maxPreload?: number;
}

/** `leaving`: the next one is on screen, and what is heard of it goes out. */
type Role = "front" | "incoming" | "leaving" | "preload" | "free";

interface Slot {
  el: MediaElementLike;
  role: Role;
  /** The clip, by its own address. */
  url: string | null;
  /** The file of it that is fetched: `url` itself, or the small one. */
  file: string | null;
  /** When something of it came last, and how many seconds of it had come by then; null: the time since then says nothing of the line. */
  heard: { at: number; seconds: number } | null;
  node: string | null;
  token: number;
  mode: "play" | "still" | null;
  failed: boolean;
  /** The first frame of the current request is on screen. */
  shown: boolean;
  /** currentTime reflects the current request (seek done). */
  timeValid: boolean;
  /** Position to seek to once metadata is known. */
  pendingAt: number | null;
  seeking: boolean;
  /** Position asked for by the current request. */
  requested: number;
  /** The browser has stopped it in its first moment, and it was begun again. */
  again: boolean;
  /** The pool wants this element playing (set by start(), cleared by every pause the pool makes). */
  wantPlaying: boolean;
  /** Its sound goes out: which time that is. */
  fading: object | null;
  frameHandle: number | null;
  /** Where the clip was when the browser stopped fetching by itself, because it holds as much as it wants to; null while it fetches. */
  sated: number | null;
  /** Something of it is still on the way: a browser that is told to stop takes a second or two. */
  draws: boolean;
  /** When something of it came last, or it was asked for; and whether its line is being watched. */
  came: number;
  watched: boolean;
  /** So many times it was asked for anew. */
  tries: number;
  listeners: Array<[string, () => void]>;
}

const HAVE_METADATA = 1;
const HAVE_CURRENT_DATA = 2;
const SEEK_TOLERANCE = 0.01;
/** A still at the end is shown this much before it, where every browser has a decoded frame. */
const END_MARGIN = 0.04;
export const FRAME_FALLBACK_MS = 300;
/** So long the sound of a clip that is cut off goes out, in so many steps. */
export const FADE_OUT_MS = 200;
const FADE_STEPS = 10;
const EVENTS = ["loadedmetadata", "seeked", "playing", "timeupdate", "waiting", "stalled", "ended", "error", "pause", "play"];
/** They say that more of a clip has come, or that the browser has stopped fetching it. */
const FETCHED = ["progress", "suspend", "canplaythrough"];
/** Before another clip gets its turn so many seconds of the one on screen lie ready (or all of it); with fewer than SHORT that one has the line for itself again. */
export const IN_HAND = 6;
const SHORT = 3;
/** The same two on a tight line. A browser reckons what lies ready by what the clip weighs on average, so in a heavy moment it is less than it says. */
const TIGHT = [9, 5];
/** With more than so many seconds to go nobody is asked anything soon: until then the clip on screen keeps more in hand, as above, before the first of the others gets its turn. */
const FAR = 20;
const PLENTY = [12, 6];
/** And it has run for so long: on a busy machine the first pictures of others cost it its own, however fast the line is. */
const RUNS = 2;
/** So many seconds of each clip that may come next, and what is on its way by then: first a beginning of every one, so that no answer waits, then enough to play from until the line brings more. */
const AHEAD = [1.5, 5];
/** A browser that does not say when it has stopped is taken to have stopped after this long. */
const STOPS_MS = 4000;
/** What comes in while more than this lies ready says nothing of the line: a browser takes its time then. */
const HURRIES = 8;
/** Longer than this between two pieces: nothing was on its way. */
const PAUSE_MS = 3000;
/** A pause of the browser's own so soon after the beginning is nobody's wish. */
const FIRST_MOMENT = 0.5;
/** After so long without a sign the line of a clip that has run dry is taken to be dead; twice as long after each try, up to the second. */
const DEAD_MS = [3000, 24000];
/** It is given so long in any case. */
const SOON_MS = 300;
/** Fewer seconds than this are none: a browser reckons them by weight. */
const DRY = 1;
/** play() on an ended element starts again from 0; never do that for a request past this point. */
const END_TOLERANCE = 0.05;

/** The seconds of a clip that lie ready from `at` on; Infinity when nothing of the rest is missing. */
export function inHand({ buffered, duration }: Pick<MediaElementLike, "buffered" | "duration">, at: number): number {
  if (!buffered) return Infinity;
  for (let index = 0; index < buffered.length; index += 1) {
    const end = buffered.end(index);
    if (buffered.start(index) <= at + 0.2 && end >= at) return end >= duration - 0.2 ? Infinity : end - at;
  }
  return 0;
}

/** All seconds of a clip that lie ready, wherever. */
function allOf({ buffered }: Pick<MediaElementLike, "buffered">): number {
  let seconds = 0;
  for (let index = 0; index < (buffered?.length ?? 0); index += 1) seconds += buffered!.end(index) - buffered!.start(index);
  return seconds;
}

function errorName(error: unknown): string {
  return error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
}

export class VideoPool {
  private readonly slots: Slot[] = [];
  private front: Slot | null = null;
  private incoming: Slot | null = null;
  private wanted: Array<{ node: string; url: string }> = [];
  /** Before the first start: only the beginning of what is wanted. */
  private warming = false;
  /** Something else than a clip is on screen, and whether that leaves the line free (`lend`). */
  private covered = false;
  private lent = false;
  private free = false;
  /** Whose turn it is among those that may come next. */
  private turn: string | null = null;
  private mutedFlag = false;
  /** How loud whoever watches wants it, 0 to 1. */
  private loudness = 1;
  private rate = 1;
  private destroyed = false;
  private unlocked = false;
  private readonly options: VideoPoolOptions;
  /** Elements needed at most: front + incoming + preloads. */
  private readonly capacity: number;

  constructor(options: VideoPoolOptions) {
    this.options = options;
    this.capacity = (options.maxPreload ?? 4) + 2;
  }

  get muted(): boolean {
    return this.mutedFlag;
  }

  /** What is on screen has enough: others may be fetched. */
  get lineFree(): boolean {
    return this.free;
  }

  /** Number of elements holding a source (front, incoming and preloads). */
  get loadedCount(): number {
    return this.slots.filter((slot) => slot.url !== null).length;
  }

  setVolume(volume: number): void {
    this.loudness = volume;
    for (const { el, fading } of this.slots) if (!fading && el.volume !== undefined) el.volume = volume;
  }

  setMuted(muted: boolean): void {
    this.mutedFlag = muted;
    for (const slot of this.slots) slot.el.muted = muted;
  }

  setRate(rate: number): void {
    this.rate = rate;
    for (const slot of this.slots) slot.el.playbackRate = rate;
  }

  /** `loop`: again and again from its beginning. */
  play(node: string, url: string, from: number, token: number, loop = false): void {
    this.show(node, url, from, token, "play");
    const slot = this.slotFor(token);
    if (slot) slot.el.loop = loop;
  }

  still(node: string, url: string, at: number, token: number): void {
    this.show(node, url, at, token, "still");
  }

  /** Pause what is on screen and keep its frame (an ending, or with `covered` a card or a picture over it). A still on its way still lands. */
  hold(covered = false): void {
    if (this.front) this.fade(this.front);
    if (this.incoming) this.pauseSlot(this.incoming);
    this.covered = covered;
    if (covered) {
      this.lent = false; // until it is said to have all it needs
      if (this.front) this.fetch(this.front, false);
    }
    this.feed();
  }

  /** While a card or a picture is on screen: whether that has all it needs, so that clips may be fetched. */
  lend(free: boolean): void {
    if (this.lent === free) return;
    this.lent = free;
    this.feed();
  }

  /** Show nothing. */
  clear(): void {
    if (this.incoming) this.release(this.incoming);
    if (this.front) this.release(this.front);
    this.incoming = null;
    this.front = null;
    this.feed();
  }

  /** Viewer pause. */
  pause(): void {
    if (this.front) this.pauseSlot(this.front);
    if (this.incoming) this.pauseSlot(this.incoming);
    this.silence();
  }

  /**
   * Inside a user gesture (tap, click, key): create every element the pool can
   * need and call play() on each idle one once, so that WebKit lets each of
   * them play with sound later. Elsewhere this is harmless.
   */
  unlock(): void {
    if (this.destroyed) return;
    while (this.slots.length < this.capacity) this.create();
    for (const slot of this.slots) {
      if (slot === this.front || slot === this.incoming || !slot.el.paused) continue;
      slot.el.muted = this.mutedFlag;
      let result: Promise<void> | undefined | void;
      try {
        result = slot.el.play();
      } catch {
        continue;
      }
      if (result && typeof (result as Promise<void>).then === "function") {
        (result as Promise<void>).then(undefined, () => undefined);
      }
      this.pauseSlot(slot);
    }
    this.unlocked = true;
  }

  /** Viewer resume (or a tap after autoplay was blocked): plays the clip of `token` if it is a playing clip. */
  resume(token: number): void {
    const slot = this.slotFor(token);
    if (!slot || slot.mode !== "play" || slot.el.ended || slot.failed) return;
    this.start(slot);
  }

  /** Current media time of the clip of `token`, or null while it is not known yet. */
  currentTime(token: number): number | null {
    const slot = this.slotFor(token);
    if (!slot || !slot.timeValid || slot.failed) return null;
    const time = slot.el.currentTime;
    return Number.isFinite(time) ? time : null;
  }

  isEnded(token: number): boolean {
    const slot = this.slotFor(token);
    return Boolean(slot && slot.mode === "play" && slot.el.ended);
  }

  /** The element in front (for tests and diagnostics). */
  frontElement(): MediaElementLike | null {
    return this.front?.el ?? null;
  }

  /** Load the clip of `token` again from `at` (after the viewer pressed retry). */
  retry(token: number, at: number): void {
    const slot = this.slotFor(token);
    if (!slot || !slot.url) return;
    const url = slot.url;
    const mode = slot.mode ?? "play";
    this.pauseSlot(slot);
    slot.el.removeAttribute("src");
    slot.el.load();
    this.load(slot, url);
    slot.shown = false;
    slot.requested = at;
    this.seek(slot, at, mode);
    if (mode === "play") this.start(slot);
    this.awaitFrame(slot, token);
  }

  /**
   * Keep exactly these clips in the background (besides the one on screen), the first ones first.
   * `hint` "metadata" fetches only their beginning (the warm start before the first tap).
   */
  preload(items: ReadonlyArray<{ node: string; url: string }>, hint: "auto" | "metadata" = "auto"): void {
    if (this.destroyed) return;
    const max = this.options.maxPreload ?? 4;
    // one file once: where time runs out the story often goes the way of an answer, and that must not cost the last answer its place
    const once = new Map(items.filter(({ url }) => typeof url === "string" && url !== "").map((item) => [item.url, item]));
    this.wanted = [...once.values()].slice(0, max);
    const wantedUrls = new Set(this.wanted.map((item) => item.url));
    for (const slot of [...this.slots]) {
      if (slot.role === "preload" && (slot.url === null || !wantedUrls.has(slot.url))) this.release(slot);
    }
    this.warming = hint === "metadata";
    this.feed();
  }

  /** The picture has become larger or smaller: what waits behind it and would be fetched in its whole size now is fetched anew. What is on screen stays as it is. */
  resized(): void {
    const { sizes } = this.options;
    if (this.destroyed || !sizes) return;
    for (const slot of [...this.slots])
      if (slot.role === "preload" && slot.url !== null && slot.file !== slot.url && sizes.of(slot.url) === slot.url) this.release(slot);
    this.feed();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const slot of this.slots) {
      this.release(slot);
      for (const [type, listener] of slot.listeners) slot.el.removeEventListener(type, listener);
      this.options.host.remove(slot.el);
    }
    this.slots.length = 0;
    this.front = null;
    this.incoming = null;
  }

  // -------------------------------------------------------------------------

  /** Who has the line now: the clip on screen, or one of those that may come next. Asked whenever something of a clip has arrived or was shown. */
  private feed(): void {
    if (this.destroyed) return;
    if (this.warming) {
      for (const item of this.wanted) if (!this.slotOf(item.url)) this.begin(item, "metadata");
      return;
    }
    const hand = this.reserve();
    const [enough, short] = this.options.sizes?.tight ? TIGHT : [IN_HAND, SHORT];
    const free = hand >= (this.free ? short : enough);
    const [much, little] = this.far() ? PLENTY : [enough, short];
    let next = hand >= little && !this.begins() ? this.lacking() : null;
    // another one gets its turn when the one before has come in, and the clip on screen has made up for what that took
    const drawing = ({ role, url, el, draws }: Slot) => role === "preload" && url !== next?.url && Boolean(el.buffered) && draws;
    if (next && next.url !== this.turn && (hand < much || this.slots.some(drawing))) next = null;
    this.turn = next?.url ?? null;
    for (const slot of this.slots) if (slot.role === "preload") this.fetch(slot, slot.url === this.turn || !slot.el.buffered);
    if (next && !this.slotOf(next.url) && !this.begin(next, "auto").el.buffered) this.feed();
    if (free === this.free) return;
    this.free = free;
    this.options.signal({ type: "line", free });
  }

  /** Of those that may come next the first one that has less than it should. */
  private lacking(): { node: string; url: string } | null {
    for (const seconds of AHEAD)
      for (const item of this.wanted) {
        const slot = this.slotOf(item.url);
        if (!slot || (slot.role === "preload" && !slot.failed && slot.sated === null && inHand(slot.el, 0) < seconds)) return item;
      }
    return null;
  }

  private slotOf(url: string): Slot | undefined {
    return this.slots.find((slot) => slot.role !== "free" && slot.url === url);
  }

  private begin({ node, url }: { node: string; url: string }, hint: "auto" | "metadata"): Slot {
    const slot = this.take();
    this.load(slot, url, hint);
    slot.node = node;
    this.setRole(slot, "preload");
    return slot;
  }

  /** The clip on screen, or the one that is to be there next, has long to go. (Of a browser that does not say what it has nothing is asked, as ever.) */
  private far(): boolean {
    const slot = this.incoming ?? this.front;
    return !this.covered && Boolean(slot?.el.buffered) && !slot!.el.loop && slot!.el.duration - slot!.el.currentTime > FAR;
  }

  /** It has just come, and nothing presses. */
  private begins(): boolean {
    const slot = this.incoming ?? this.front;
    return this.far() && slot!.wantPlaying && slot!.el.currentTime - slot!.requested < RUNS;
  }

  /** So many seconds of what is on screen, or is to be there next, lie ready. */
  private reserve(): number {
    const slot = this.incoming ?? this.front;
    if (this.covered || !slot) return this.lent ? Infinity : 0;
    if (slot.failed) return 0; // it is to be tried again
    const at = slot.pendingAt ?? slot.el.currentTime;
    if (slot.sated !== null && at >= slot.sated && at - slot.sated < SHORT) return Infinity;
    return inHand(slot.el, at) / this.rate;
  }

  private fetch(slot: Slot, on: boolean): void {
    const hint = on ? "auto" : "metadata";
    if (slot.el.preload === hint) return;
    slot.el.preload = hint;
    slot.heard = null;
    if (on) {
      slot.sated = null;
      slot.draws = true;
      slot.came = this.options.now?.() ?? 0;
      slot.heard = this.mark(allOf(slot.el));
    } else if (slot.draws)
      this.options.timeout(() => {
        if (slot.el.preload !== hint) return;
        slot.draws = false;
        this.feed();
      }, STOPS_MS);
  }

  private slotFor(token: number): Slot | null {
    if (this.incoming && this.incoming.token === token) return this.incoming;
    if (this.front && this.front.token === token) return this.front;
    return null;
  }

  private show(node: string, url: string, at: number, token: number, mode: "play" | "still"): void {
    if (this.destroyed) return;
    this.covered = false;
    this.put(node, url, at, token, mode);
    this.feed();
  }

  private put(node: string, url: string, at: number, token: number, mode: "play" | "still"): void {
    this.silence(); // of one cut before this one, perhaps the very clip that is wanted now
    const front = this.front;
    if (front && front.url === url && !front.failed) {
      // The clip is already in front: move within it. Its picture counts as shown only if it had
      // one; a restart before the first frame arrived waits for it (found in Chrome: a start chip
      // clicked as play-test opened reported a picture that was still black).
      const hadFrame = front.shown && front.el.readyState >= HAVE_CURRENT_DATA;
      if (this.incoming) this.retire(this.incoming);
      this.incoming = null;
      this.fetch(front, true);
      front.node = node;
      front.token = token;
      front.mode = mode;
      front.requested = at;
      this.seek(front, at, mode);
      if (mode === "play") this.start(front);
      else this.pauseSlot(front);
      if (hadFrame) {
        front.shown = true;
        this.options.signal({ type: "shown", token });
      } else {
        front.shown = false;
        this.awaitFrame(front, token);
      }
      return;
    }
    for (const slot of [...this.slots]) {
      if (slot.url === url && slot.failed && slot.role === "preload") this.release(slot);
    }
    let slot = this.slots.find((item) => item.url === url && !item.failed && (item.role === "preload" || item.role === "incoming"));
    if (this.incoming && this.incoming !== slot) this.retire(this.incoming);
    this.incoming = null;
    if (!slot) {
      slot = this.take();
      this.load(slot, url);
    } else this.fetch(slot, true);
    slot.node = node;
    slot.token = token;
    slot.mode = mode;
    slot.shown = false;
    slot.requested = at;
    if (this.front && this.readyToShow(slot, at, mode)) {
      // A preloaded clip that already holds the wanted frame: cut now. Waiting for its next
      // frame behind the old picture would hide its first frames (measured in Chrome: a pick
      // showed the new clip from its third frame, ~80 ms late).
      const old = this.front;
      this.front = slot;
      this.setRole(slot, "front");
      this.retire(old);
      slot.timeValid = true;
      this.start(slot);
      slot.shown = true;
      this.options.signal({ type: "shown", token });
      return;
    }
    if (this.front) {
      // The old picture stays as a still until the new clip has a frame; its sound goes out now.
      this.fade(this.front);
      this.fetch(this.front, false);
      this.incoming = slot;
      this.setRole(slot, "incoming");
    } else {
      this.front = slot;
      this.setRole(slot, "front");
    }
    this.seek(slot, at, mode);
    if (mode === "play") this.start(slot);
    else this.pauseSlot(slot);
    this.awaitFrame(slot, token);
  }

  /** The element has a decoded frame at the wanted position (a preload at its start), so it can be shown at once. */
  private readyToShow(slot: Slot, at: number, mode: "play" | "still"): boolean {
    if (mode !== "play" || slot.failed || slot.seeking || slot.pendingAt !== null) return false;
    if (slot.el.readyState < HAVE_CURRENT_DATA) return false;
    const wanted = Math.max(0, Number.isFinite(at) ? at : 0);
    return Math.abs(slot.el.currentTime - wanted) <= SEEK_TOLERANCE;
  }

  private pauseSlot(slot: Slot): void {
    slot.wantPlaying = false;
    slot.fading = null;
    slot.el.pause();
  }

  /**
   * It is cut off, by a press on an answer: what is heard of it goes out under the next one instead of breaking off. The
   * element runs on for so long, out of sight once the next one has a frame, and only then is it put away. A pause of the viewer
   * stops it at once.
   */
  private fade(slot: Slot): void {
    if (slot.fading) return;
    const { el } = slot;
    const heard = slot.shown && slot.wantPlaying && !el.paused && !el.ended && !el.muted && el.volume !== undefined;
    const { loudness } = this;
    if (heard) el.volume = loudness * (1 - 1 / FADE_STEPS);
    if (!heard || el.volume === loudness || el.volume === 1) return this.pauseSlot(slot); // a telephone of Apple's keeps it at 1
    const mine = (slot.fading = {});
    slot.wantPlaying = false;
    for (let step = 2; step <= FADE_STEPS; step += 1)
      this.options.timeout(() => {
        if (slot.fading !== mine) return;
        if (step < FADE_STEPS) el.volume = loudness * (1 - step / FADE_STEPS);
        else {
          this.gone(slot);
          this.feed();
        }
      }, (step * FADE_OUT_MS) / FADE_STEPS);
  }

  private gone(slot: Slot): void {
    this.pauseSlot(slot);
    if (slot.role === "leaving") this.retire(slot);
  }

  /** Whatever still goes out has gone. */
  private silence(): void {
    for (const slot of [...this.slots]) if (slot.role === "leaving") this.gone(slot);
  }

  private stillTime(slot: Slot, at: number): number {
    const duration = slot.el.duration;
    const end = Number.isFinite(duration) && duration > 0 ? Math.min(at, duration) : at;
    return Math.max(0, end - END_MARGIN);
  }

  private seek(slot: Slot, at: number, mode: "play" | "still"): void {
    slot.timeValid = false;
    slot.seeking = false;
    slot.pendingAt = null;
    slot.sated = null;
    const wanted = Math.max(0, Number.isFinite(at) ? at : 0);
    if (slot.el.readyState < HAVE_METADATA) {
      if (mode === "still" || wanted > SEEK_TOLERANCE) slot.pendingAt = wanted;
      else slot.timeValid = true;
      return;
    }
    const target = mode === "still" ? this.stillTime(slot, wanted) : wanted;
    if (Math.abs(slot.el.currentTime - target) <= SEEK_TOLERANCE) {
      slot.timeValid = true;
      if (mode === "still") this.fallbackFrame(slot);
      return;
    }
    slot.seeking = true;
    slot.came = this.options.now?.() ?? 0; // it may have to ask elsewhere now
    slot.el.currentTime = target;
  }

  private start(slot: Slot): void {
    const token = slot.token;
    if (slot.el.ended && slot.requested > END_TOLERANCE) {
      // Asked to play from a point at or past the real end: play() would restart from 0.
      this.options.signal({ type: "ended", token, seconds: slot.el.currentTime });
      return;
    }
    slot.el.muted = this.mutedFlag;
    slot.fading = null;
    if (slot.el.volume !== undefined) slot.el.volume = this.loudness;
    slot.el.playbackRate = this.rate;
    slot.wantPlaying = true;
    this.doubt(slot);
    let result: Promise<void> | undefined | void;
    try {
      result = slot.el.play();
    } catch (error) {
      this.playRefused(slot, token, error);
      return;
    }
    if (result && typeof (result as Promise<void>).then === "function") {
      (result as Promise<void>).then(undefined, (error: unknown) => this.playRefused(slot, token, error));
    }
  }

  /** The clip on screen waits, or has just been asked for: is anything coming? */
  private doubt(slot: Slot): void {
    const { now, timeout } = this.options;
    if (slot.watched || !now) return;
    slot.watched = true;
    const patience = Math.min(DEAD_MS[0] * 2 ** slot.tries, DEAD_MS[1]);
    const { url } = slot;
    timeout(() => {
      slot.watched = false;
      const { el } = slot;
      const waits = (slot === this.front || slot === this.incoming) && slot.url === url && slot.wantPlaying && !slot.failed;
      if (this.destroyed || !waits || el.readyState > HAVE_CURRENT_DATA || inHand(el, slot.pendingAt ?? el.currentTime) >= DRY) return;
      if (now() - slot.came >= patience) this.anew(slot);
      else this.doubt(slot);
    }, Math.max(SOON_MS, patience - (now() - slot.came))); // often it has been silent for long when what lay ready is used up
  }

  /** Its line is dead: the same moment of the same clip over another one. What stands on screen stays until that has a frame. */
  private anew(old: Slot): void {
    const at = old.timeValid ? old.el.currentTime : old.requested;
    const { node, token, el } = old;
    const slot = this.take();
    slot.tries = old.tries + 1;
    this.load(slot, old.url!, "auto", old.file!);
    slot.node = node;
    slot.token = token;
    slot.mode = "play";
    slot.requested = at;
    slot.el.loop = el.loop;
    if (old === this.incoming) this.release(old);
    else {
      this.pauseSlot(old);
      old.token = 0;
      old.failed = true; // it is only a picture now
    }
    this.incoming = slot;
    this.setRole(slot, "incoming");
    this.seek(slot, at, "play");
    this.start(slot);
    this.awaitFrame(slot, token);
    this.feed();
  }

  private playRefused(slot: Slot, token: number, error: unknown): void {
    if (this.destroyed || slot.token !== token) return;
    const name = errorName(error);
    if (name === "AbortError") return;
    if (name === "NotAllowedError") {
      if (!this.mutedFlag) {
        this.setMuted(true);
        this.options.signal({ type: "muted" });
        let retry: Promise<void> | undefined | void;
        try {
          retry = slot.el.play();
        } catch (second) {
          if (errorName(second) !== "AbortError") this.options.signal({ type: "blocked", token });
          return;
        }
        if (retry && typeof (retry as Promise<void>).then === "function") {
          (retry as Promise<void>).then(undefined, (second: unknown) => {
            if (this.destroyed || slot.token !== token || errorName(second) === "AbortError") return;
            this.options.signal({ type: "blocked", token });
          });
        }
        return;
      }
      this.options.signal({ type: "blocked", token });
      return;
    }
    this.fail(slot);
  }

  private fail(slot: Slot): void {
    if (slot.failed) return;
    if (slot.url !== null && slot.file !== slot.url && slot.el.readyState < HAVE_METADATA) return this.whole(slot, slot.url);
    slot.failed = true;
    if ((slot === this.front || slot === this.incoming) && slot.token !== 0) {
      this.options.signal({ type: "error", token: slot.token, node: slot.node });
    }
  }

  /** Nothing came of the small file of this clip: the whole one is fetched in its place. */
  private whole(slot: Slot, url: string): void {
    const { mode, token, wantPlaying: plays } = slot;
    this.load(slot, url, slot.el.preload === "metadata" ? "metadata" : "auto", url);
    if (slot.role === "preload" || mode === null) return;
    this.seek(slot, slot.requested, mode);
    if (plays) this.start(slot);
    this.awaitFrame(slot, token);
  }

  private awaitFrame(slot: Slot, token: number): void {
    const el = slot.el;
    if (typeof el.requestVideoFrameCallback === "function") {
      if (slot.frameHandle !== null) el.cancelVideoFrameCallback?.(slot.frameHandle);
      slot.frameHandle = el.requestVideoFrameCallback(() => {
        slot.frameHandle = null;
        this.frameShown(slot, token);
      });
    }
  }

  /** Called when the element says it can show a frame; cuts after the frame callback or a fallback delay. */
  private fallbackFrame(slot: Slot): void {
    const token = slot.token;
    if (slot.shown || token === 0) return;
    if (typeof slot.el.requestVideoFrameCallback === "function") {
      this.options.timeout(() => this.frameShown(slot, token), FRAME_FALLBACK_MS);
    } else {
      this.options.frame(() => this.options.frame(() => this.frameShown(slot, token)));
    }
  }

  private frameShown(slot: Slot, token: number): void {
    if (this.destroyed || slot.token !== token || slot.shown || slot.failed) return;
    if (slot === this.incoming) {
      const old = this.front;
      this.front = slot;
      this.incoming = null;
      this.setRole(slot, "front");
      if (old && old !== slot) this.retire(old);
    } else if (slot !== this.front) return;
    slot.shown = true;
    this.options.signal({ type: "shown", token });
    this.feed();
  }

  private onElementEvent(slot: Slot, type: string): void {
    if (this.destroyed || slot.role === "free") return;
    if (type === "progress" || type === "loadedmetadata") slot.came = this.options.now?.() ?? 0;
    this.listen(slot, type);
    if (type === "suspend") {
      slot.draws = false;
      if (slot.el.preload === "auto") slot.sated = slot.el.currentTime;
    }
    if (type === "waiting") slot.sated = null;
    if (FETCHED.includes(type)) return this.feed();
    this.follow(slot, type);
    if (type === "timeupdate" || type === "ended" || type === "waiting" || type === "error") this.feed();
  }

  /** What the line carries: how much of a clip came since the last piece of it, as long as the browser wanted all it could get. */
  private listen(slot: Slot, type: string): void {
    const { sizes, now } = this.options;
    if (!sizes || !now || !slot.el.buffered || slot.url === null || slot.file === null) return;
    if (type === "suspend") slot.heard = null;
    if (type !== "progress") return;
    const [at, seconds, before] = [now(), allOf(slot.el), slot.heard];
    const ready = inHand(slot.el, slot.pendingAt ?? slot.el.currentTime);
    // of one that is all there nobody knows when its last piece came
    if (before && ready !== Infinity && at - before.at < PAUSE_MS && seconds >= before.seconds)
      sizes.heard(slot.url, slot.file, seconds - before.seconds, at - before.at);
    slot.heard = slot.el.preload === "auto" && slot.sated === null && ready < HURRIES ? { at, seconds } : null;
  }

  private follow(slot: Slot, type: string): void {
    const current = !slot.fading && (slot === this.front || slot === this.incoming);
    const token = slot.token;
    const el = slot.el;
    switch (type) {
      case "loadedmetadata": {
        if (slot.pendingAt !== null) {
          const target = slot.mode === "still" ? this.stillTime(slot, slot.pendingAt) : slot.pendingAt;
          slot.pendingAt = null;
          if (Math.abs(el.currentTime - target) > SEEK_TOLERANCE) {
            slot.seeking = true;
            el.currentTime = target;
          } else {
            slot.timeValid = true;
            if (slot.mode === "still" && current) this.fallbackFrame(slot);
          }
        }
        return;
      }
      case "seeked":
        if (slot.seeking) {
          slot.seeking = false;
          slot.timeValid = true;
        }
        if (current && slot.mode === "still") this.fallbackFrame(slot);
        return;
      case "playing":
        if (!slot.seeking && slot.pendingAt === null) slot.timeValid = true;
        if (current) {
          this.options.signal({ type: "playing", token });
          this.fallbackFrame(slot);
        }
        return;
      case "timeupdate":
        if (!slot.seeking && slot.pendingAt === null && !el.paused) slot.timeValid = true;
        if (current && slot.timeValid && slot.mode === "play") {
          this.options.signal({ type: "time", token, seconds: el.currentTime });
        }
        return;
      case "waiting":
      case "stalled":
        if (current && slot.mode === "play") {
          this.doubt(slot);
          this.options.signal({ type: "waiting", token });
        }
        return;
      case "ended":
        if (current && slot.mode === "play") this.options.signal({ type: "ended", token, seconds: el.currentTime });
        return;
      case "error":
        this.fail(slot);
        return;
      case "pause":
        // The browser's own pause: the pool wants it playing and it is paused now. Events of an
        // earlier pause arrive after a new play() with `paused` already false and are ignored;
        // at a natural end the element pauses itself before `ended`, which is not an interruption.
        // Neither is a clip that never got data: a failed load pauses the element too (found in
        // Chrome: the "didn't load" card then left the player paused after a successful retry).
        if (
          current &&
          slot.mode === "play" &&
          slot.wantPlaying &&
          el.paused &&
          !el.ended &&
          !slot.failed &&
          el.readyState >= HAVE_CURRENT_DATA
        ) {
          // Chrome stops a clip when another sound of the page, one of no length, ends as this one begins (one opening in twenty with a browser that has not sounded yet).
          if (!slot.again && el.currentTime - slot.requested < FIRST_MOMENT) {
            slot.again = true;
            this.start(slot);
            return;
          }
          slot.wantPlaying = false;
          this.options.signal({ type: "paused", token });
        }
        return;
      case "play":
        if (current && slot.mode === "play" && !slot.wantPlaying && !el.paused) {
          slot.wantPlaying = true;
          this.options.signal({ type: "resumed", token });
        }
        return;
    }
  }

  private take(): Slot {
    return this.slots.find((slot) => slot.role === "free") ?? this.create();
  }

  private create(): Slot {
    const el = this.options.create();
    el.muted = this.mutedFlag;
    el.playbackRate = this.rate;
    el.preload = "auto";
    const slot: Slot = {
      el,
      role: "free",
      url: null,
      file: null,
      heard: null,
      node: null,
      token: 0,
      mode: null,
      failed: false,
      shown: false,
      timeValid: false,
      pendingAt: null,
      seeking: false,
      requested: 0,
      again: false,
      wantPlaying: false,
      fading: null,
      frameHandle: null,
      sated: null,
      draws: false,
      came: 0,
      watched: false,
      tries: 0,
      listeners: [],
    };
    for (const type of [...EVENTS, ...FETCHED]) {
      const listener = () => this.onElementEvent(slot, type);
      slot.listeners.push([type, listener]);
      el.addEventListener(type, listener);
    }
    this.setRole(slot, "free");
    this.options.host.add(el);
    this.slots.push(slot);
    return slot;
  }

  private mark(seconds: number): Slot["heard"] {
    return this.options.now ? { at: this.options.now(), seconds } : null;
  }

  private load(slot: Slot, url: string, hint: "auto" | "metadata" = "auto", file = this.options.sizes?.of(url) ?? url): void {
    slot.url = url;
    slot.file = file;
    slot.heard = hint === "auto" ? this.mark(0) : null;
    slot.failed = false;
    slot.timeValid = false;
    slot.seeking = false;
    slot.pendingAt = null;
    slot.wantPlaying = false;
    slot.sated = null;
    slot.draws = true;
    slot.came = this.options.now?.() ?? 0;
    slot.el.preload = hint;
    slot.el.muted = this.mutedFlag;
    slot.el.playbackRate = this.rate;
    // the same address would be given the same dead line; what stands behind the sign no server sees
    slot.el.src = slot.tries ? `${file}#${slot.tries}` : file;
  }

  /** A slot leaves the screen: kept as a preload when still wanted, else released. */
  private retire(slot: Slot): void {
    this.fade(slot);
    if (slot.frameHandle !== null) {
      slot.el.cancelVideoFrameCallback?.(slot.frameHandle);
      slot.frameHandle = null;
    }
    const wanted = slot.url !== null && !slot.failed && this.wanted.some((item) => item.url === slot.url);
    if (slot.fading || wanted) {
      slot.token = 0;
      slot.mode = null;
      slot.shown = false;
      this.setRole(slot, slot.fading ? "leaving" : "preload");
      return;
    }
    this.release(slot);
  }

  private release(slot: Slot): void {
    if (slot === this.front) this.front = null;
    if (slot === this.incoming) this.incoming = null;
    this.pauseSlot(slot);
    if (slot.frameHandle !== null) {
      slot.el.cancelVideoFrameCallback?.(slot.frameHandle);
      slot.frameHandle = null;
    }
    if (slot.url !== null) {
      slot.el.removeAttribute("src");
      slot.el.load();
    }
    slot.url = null;
    slot.file = null;
    slot.heard = null;
    slot.node = null;
    slot.token = 0;
    slot.mode = null;
    slot.failed = false;
    slot.shown = false;
    slot.timeValid = false;
    slot.pendingAt = null;
    slot.seeking = false;
    slot.requested = 0;
    slot.again = false;
    slot.sated = null;
    slot.draws = false;
    slot.tries = 0;
    this.setRole(slot, "free");
    // Keep one spare element (all of them, up to the capacity, once unlocked by a gesture); drop the rest.
    const spare = this.slots.filter((item) => item.role === "free");
    const keep = this.unlocked ? this.slots.length <= this.capacity : spare.length <= 1;
    if (!keep && !this.destroyed) {
      const index = this.slots.indexOf(slot);
      if (index >= 0) {
        this.slots.splice(index, 1);
        for (const [type, listener] of slot.listeners) slot.el.removeEventListener(type, listener);
        this.options.host.remove(slot.el);
      }
    }
  }

  private setRole(slot: Slot, role: Role): void {
    slot.role = role;
    slot.el.setAttribute("data-role", role);
  }
}
