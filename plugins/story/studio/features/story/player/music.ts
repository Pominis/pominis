/**
 * The music under a story (section 4 of the format), the sound of the place, and
 * the sounds that are heard once over its pictures. Music is one loop at a time, that
 * goes on over cuts, lies lower while somebody speaks or a clip is on screen, and stands still with
 * the picture. It never decides anything: what cannot be read stays silent.
 *
 * Web Audio and not an `<audio loop>`: that one leaves a gap at every turn, and
 * iPhones let no page change its volume. A decoder adds silence behind the end
 * of a file (WebKit: 512 to 784 samples), so the loop ends at the length the
 * package says. The browser allows sound only from a tap on (`unlock`).
 */
export interface Track {
  url: string;
  /** Length of the loop. */
  seconds: number;
}

export interface MusicState {
  /** What should be heard; null: silence. */
  track: Track | null;
  /** The sound of the place: a loop of its own, as quiet as its file is, whoever speaks. */
  place?: Track | null;
  /** What it lies under: somebody speaks, or a clip with its own sound is on screen. */
  under: "voice" | "clip" | null;
  /** The story is over: what is heard goes on over the ending's words, and then goes out. */
  over?: boolean;
  /** Time goes on. */
  running: boolean;
  muted: boolean;
  /** How loud whoever watches wants it, 0 to 1; left out: 1. */
  volume?: number;
}

/** Sounds kept decoded for a scene or two. */
const SOUNDS_KEPT = 12;
/** A sound that has to be read first and comes later than this is not heard any more. */
const LATEST_MS = 1000;
/** One that cannot be read is asked for so many times, each time after a longer while (this, twice this); then it stays silent: another state of the file has another address. */
const TRIES = 3;
const AGAIN_MS = 2000;

/** 8 dB lower under a clip, which was mixed with its own voices; 12 dB under a voice: music of -20 LUFS is then 16 dB below the voices of a package (about -16), and still 11 below the quietest of them. */
export const UNDER = { clip: 0.4, voice: 0.25 };
const FADE = 0.6;
/** It comes up again slowly: between two lines of a talk one hears it breathe and not jump. */
const RISE = 2.6;
const BRAKE = 0.12;
/** Over the words of an ending it is heard for so long, and is gone after about as long again. */
const LAST = 10;

/** Two loops lie under a story: its music, and the sound of the place. */
type Kind = "track" | "place";
const KINDS: readonly Kind[] = ["track", "place"];

interface Voice {
  url: string;
  gain: GainNode;
  source: AudioBufferSourceNode | null;
  /** It is going out, or has gone. */ leaving?: boolean;
}

export async function fetchSound(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw new Error(String(response.status));
  return response.arrayBuffer();
}

export class MusicPlayer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly on: Record<Kind, Voice | null> = { track: null, place: null };
  private wanted: MusicState = { track: null, under: null, running: false, muted: false };
  private readonly sounds = new Map<string, Promise<AudioBuffer | null>>();
  /** Sounds that are heard once: the ones to come, and those that are heard now. */
  private readonly ahead = new Map<string, Promise<AudioBuffer | null>>();
  private readonly heard = new Set<AudioBufferSourceNode>();
  /** What could not be read: how often it was asked for, and when last. */
  private readonly lost = new Map<string, { tries: number; at: number }>();
  private readonly read: (url: string) => Promise<ArrayBuffer>;
  private readonly create: () => AudioContext;
  private rest: ReturnType<typeof setTimeout> | null = null;
  /** When the story was over, on the clock of the sound. */
  private since: number | null = null;

  constructor(read: (url: string) => Promise<ArrayBuffer> = fetchSound, create: () => AudioContext = () => new AudioContext()) {
    this.read = read;
    this.create = create;
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.apply);
  }

  /** From a tap, click or key. */
  unlock(): void {
    if (!this.context) {
      try {
        this.context = this.create();
      } catch {
        return; // no sound here
      }
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);
    }
    if (this.context.state !== "running") void this.context.resume().catch(() => undefined);
    this.apply();
  }

  set(state: MusicState): void {
    const { track, place, under, over, running, muted, volume } = this.wanted;
    if (
      track?.url === state.track?.url &&
      place?.url === state.place?.url &&
      under === state.under &&
      over === state.over &&
      running === state.running &&
      muted === state.muted &&
      volume === state.volume
    )
      return;
    this.wanted = state;
    this.apply();
  }

  /** Reads sounds that may be heard soon. */
  expect(urls: readonly string[]): void {
    if (!this.context) return;
    for (const url of urls) {
      const found = this.ahead.get(url) ?? this.decode(url);
      this.ahead.delete(url);
      this.ahead.set(url, found);
    }
    for (const old of [...this.ahead.keys()].slice(0, -Math.max(SOUNDS_KEPT, urls.length))) this.ahead.delete(old);
  }

  /** Plays a sound once, to its end; it stands still and is muted with the music. */
  once(url: string): void {
    const { context, master } = this;
    if (!context || !master) return;
    this.expect([url]);
    const asked = performance.now();
    void this.ahead.get(url)!.then((buffer) => {
      if (!buffer || this.context !== context || performance.now() - asked > LATEST_MS) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(master);
      source.onended = () => this.heard.delete(source);
      this.heard.add(source);
      source.start();
    });
  }

  /** The viewer goes somewhere else in the story: what still sounds belongs to the place they left. */
  hush(): void {
    for (const source of this.heard) source.stop();
    this.heard.clear();
  }

  destroy(): void {
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.apply);
    if (this.rest !== null) clearTimeout(this.rest);
    void this.context?.close().catch(() => undefined);
    this.context = this.master = this.on.track = this.on.place = null;
    this.sounds.clear();
    this.ahead.clear();
    this.heard.clear();
  }

  private readonly apply = (): void => {
    const { context, master } = this;
    if (!context || !master) return;
    const { running, muted, volume = 1 } = this.wanted;
    this.since = this.wanted.over ? this.since ?? context.currentTime : null;
    for (const kind of KINDS) if (this.wanted[kind]?.url !== this.on[kind]?.url) this.change(kind, this.wanted[kind] ?? null);
    for (const kind of KINDS) {
      const voice = this.on[kind];
      if (voice && (kind === "track" || this.since !== null || voice.leaving)) this.level(voice, kind, this.wanted.under ? FADE : RISE);
    }
    const on = running && !(typeof document !== "undefined" && document.visibilityState === "hidden");
    this.glide(master, on && !muted ? volume : 0, BRAKE);
    if (this.rest !== null) clearTimeout(this.rest);
    this.rest = null;
    if (on) void context.resume().catch(() => undefined);
    // it stops where it is, and goes on from there
    else this.rest = setTimeout(() => void context.suspend().catch(() => undefined), BRAKE * 1000);
  };

  private level(voice: Voice, kind: Kind, seconds: number): void {
    const { since } = this;
    const now = this.context!.currentTime;
    voice.leaving = since !== null;
    if (since === null || now < since + LAST)
      this.glide(voice.gain, kind === "track" && this.wanted.under ? UNDER[this.wanted.under] : 1, seconds);
    if (since !== null) voice.gain.gain.setTargetAtTime(0, Math.max(now, since + LAST), LAST / 4);
  }

  private glide({ gain }: GainNode, to: number, seconds: number): void {
    const now = this.context!.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(to, now, seconds / 4);
  }

  private change(kind: Kind, track: Track | null): void {
    const context = this.context!;
    const old = this.on[kind];
    if (old) {
      this.glide(old.gain, 0, FADE);
      old.source?.stop(context.currentTime + FADE * 2);
    }
    this.on[kind] = null;
    if (!track) return;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(this.master!);
    const voice: Voice = { url: track.url, gain, source: null };
    this.on[kind] = voice;
    void this.sound(track.url).then((buffer) => {
      if (!buffer || this.on[kind] !== voice || this.context !== context) return;
      voice.source = context.createBufferSource();
      voice.source.buffer = buffer;
      voice.source.loop = true;
      voice.source.loopEnd = Math.min(track.seconds, buffer.duration);
      voice.source.connect(gain);
      voice.source.start();
      this.level(voice, kind, FADE);
    });
  }

  /** A decoded loop; the one before of each kind stays, too (a scene back), older ones go: a minute takes 20 MB. */
  private sound(url: string): Promise<AudioBuffer | null> {
    const found = this.sounds.get(url) ?? this.decode(url);
    this.sounds.delete(url);
    this.sounds.set(url, found);
    for (const old of [...this.sounds.keys()].slice(0, -4)) this.sounds.delete(old);
    return found;
  }

  private decode(url: string): Promise<AudioBuffer | null> {
    const { tries, at } = this.lost.get(url) ?? { tries: 0, at: 0 };
    const quiet = tries >= TRIES || (tries > 0 && performance.now() - at < AGAIN_MS * tries);
    return (quiet ? Promise.reject(new Error("not now")) : this.read(url).then((data) => this.context!.decodeAudioData(data))).catch(() => {
      for (const kept of [this.sounds, this.ahead]) kept.delete(url); // the next time it is wanted it is tried again
      if (!quiet) this.lost.set(url, { tries: tries + 1, at: performance.now() });
      return null;
    });
  }
}
