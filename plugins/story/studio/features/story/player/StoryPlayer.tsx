/**
 * StoryPlayer: plays an interactive episode.
 * The same component runs play-test in the Studio and the public web player.
 *
 * It fills its container at the episode's aspect (letterboxed on black) and
 * sizes every overlay from one unit (`--psp-u`) measured with a
 * ResizeObserver. Videos live in `.psp-media`, managed by the controller's
 * VideoPool (React never renders children there). What the page around
 * one hears: section 6 of the format; the keys: keyboard.ts.
 */
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import {
  lastChoice,
  nextMoving,
  type OpenChoice,
  type PlaybackEnding,
  type PlaybackStart,
  type ScenePicture,
  type SceneSound,
} from "../core/playback.ts";
import { pickText, type ClipMap, type Finding, type StoryBody } from "../core/index.ts";
import { SPEEDS, type PlayerController, type PlayerListener, type PlayerSnapshot } from "./controller.ts";
import { useStoryPlayback } from "./useStoryPlayback.ts";
import { episodeTitle, formatLabel, mergeLabels, type PlayerLabels } from "./labels.ts";
import { activeCue, sceneCues, type CaptionMap } from "./captions.ts";
import { keyAction, pressMeans } from "./keyboard.ts";
import { hueOf, inWords, pageSeconds, turnPage } from "./pages.ts";
import { besideWide, fillBox, footOf, roomOf } from "./layout.ts";
import type { Track } from "./music.ts";
import { BarView, CrowdButton, type RoomButton, type TalkButton } from "./Bar.tsx";
import { wayOf } from "../core/way.ts";
import type { VoiceSeconds } from "../core/routes.ts";
import { PictureLayer, usePreloaded } from "./PictureLayer.tsx";
import type { Sizes } from "./sizes.ts";
import { AfterEntry, AfterSheet, Remarks } from "./TalkSheet.tsx";
import { faceOf, hasAfter, remarkThatTalks } from "./talk.ts";
import { doorOf, pickedBefore } from "./door.ts";
import type { Exploration } from "./exploration.ts";
import {
  BufferingView,
  CaptionView,
  CardView,
  CenterButtonView,
  ChoiceView,
  EndView,
  ErrorView,
  HeaderView,
  Icon,
  LineView,
  LoadErrorView,
  SafeAreaView,
  SoundView,
  BESIDE_AFTER_MS,
  isQuick,
  optionNear,
} from "./views.ts";
import { namesIn, shownLine, wordsUnder } from "../core/lines.ts";
import { toldIn, writing } from "./languages.ts";
import "./story-player.css";

export interface StoryPlayerHandle {
  readonly controller: PlayerController;
  restart(): void;
  /** The viewer opens what comes after the ending, replies, and reads on. */
  open(): void;
  reply(id: string): void;
  seek(start: PlaybackStart): void;
  pick(optionId: string): void;
  next(): void;
  togglePause(): void;
  play(): void;
  /** `whole`: also where a line waits, and with the music. */
  pause(whole?: boolean): void;
  /** Call from a host's own tap, click or key handler: lets every element play with sound later (WebKit). */
  unlock(): void;
  getSnapshot(): PlayerSnapshot;
  subscribe(listener: () => void): () => void;
}

export interface StoryPlayerProps {
  /** A story whose form was checked. Pass a stable object (it is compared deeply when it changes identity). */
  story: StoryBody;
  /** Clips by node id ({ seconds, url }); a scene without a playable clip is told in pictures, or shown as a card. */
  clips: ClipMap | null | undefined;
  /** Pictures by scene id, and by message the face of who writes it. Stable, as the story. */
  pictures?: Readonly<Record<string, readonly ScenePicture[]>>;
  /** The loops behind the names of music. */
  music?: Readonly<Record<string, Track>>;
  /** By scene: what is heard once over its pictures. */
  sounds?: Readonly<Record<string, readonly SceneSound[]>>;
  /** By scene and language: the address of each line's voice, null where nobody speaks. */
  voices?: Readonly<Record<string, Readonly<Record<string, readonly (string | null)[]>>>>;
  /** How long they are (`voicesIn`), for the bar; without it a line counts as long as it is read. Stable, as the story. */
  spoken?: VoiceSeconds;
  /** Lines and cards go on by themselves (read once, when the player mounts); `onAuto` hears when the viewer changes it. */
  auto?: boolean;
  onAuto?: (on: boolean) => void;
  /** The button for it stands in the bar and not on the picture. */
  autoInBar?: boolean;
  /** What this viewer has seen and picked so far: marks options they know, and at an ending the way to one they do not. */
  explored?: Exploration;
  /** Reads a sound file; default: fetches it (read once, when the player mounts). */
  readSound?: (url: string) => Promise<ArrayBuffer>;
  /** Where clips have a smaller file, too (read once, when the player mounts). */
  sizes?: Sizes | null;
  /** Why the story is not to be played (`playProblems`); shown instead of it. */
  problems?: readonly Finding[];
  /** A problem in words, for the error screen; without it a general sentence. */
  describe?: (finding: Pick<Finding, "code" | "node" | "params">) => string;
  /** The viewer's language, for texts that come in several. */
  language?: string;
  /** A small word under an option, by its name ("c1.a"): whose answer it is, where a page knows that. */
  notes?: Readonly<Record<string, string>>;
  /** Values from the episode before (`carry`); read when a run begins. */
  handed?: Record<string, unknown>;
  /** Where to start; a change starts a fresh run there. Default "beginning". */
  start?: PlaybackStart;
  /** Route key to play automatically (its options are taken when a timer runs out). */
  forcedRoute?: string | null;
  /** How fast it goes, media and held timers alike; a change sets it. `speeds`: the viewer may change it, by a button in the bar and by < and >. */
  speed?: number;
  speeds?: boolean;
  /** Caption cues by scene id, in clip seconds. Shown above the bottom safe band, and above the options while a choice is open. */
  captions?: CaptionMap | null;
  /** BCP-47 tag of the captions (picks the right glyphs and voice for them). */
  captionLanguage?: string;
  showSafeArea?: boolean;
  /** Translations; English defaults for anything missing (DEFAULT_PLAYER_LABELS). */
  labels?: Partial<PlayerLabels>;
  onEvent?: PlayerListener;
  /** Viewer mute, applied when it changes; the snapshot's `muted` is the current state (a "tap for sound" also unmutes). */
  muted?: boolean;
  /** How loud, 0 to 1 (read once, when the player mounts); `onVolume` hears when the viewer changes it. */
  volume?: number;
  onVolume?: (volume: number) => void;
  /**
   * "Try again" on a clip that did not load: return true when the host reloads
   * the clip itself (then pass a new url for that scene, also when the reload
   * failed again); otherwise the player loads the same url once more.
   */
  onRetryClip?: (node: string) => boolean;
  className?: string;
  /** More for the end card (e.g. "next episode"); a function receives the ending and the route key. */
  endSlot?: ReactNode | ((ending: PlaybackEnding, routeKey: string) => ReactNode);
  /** The end card's main button is in `endSlot`: "replay" comes after it. */
  replayLast?: boolean;
  /** Start by itself when mounted (default true); otherwise a "tap to play" button. */
  autoPlay?: boolean;
  /** The host has its own way in (a cover) and calls `play`: no "tap to play" behind it. */
  covered?: boolean;
  /** It is a small picture in a page: its button for the whole screen calls this, so that the page gives it that. A clip has the bar there, too; what is read or asked needs all of that picture, and has a sign in the corner instead. */
  onOpen?: () => void;
  /**
   * With autoPlay off: fetch only the beginning of the first clip before the
   * first tap (read once, when the player mounts). The public web player uses it.
   */
  warmStart?: boolean;
  /** The page around begins it by itself, not a tap (read once): nothing that has to be inside a tap may keep the first picture waiting. */
  byPage?: boolean;
  /**
   * page (default): keys work when focus is in the player or nowhere in particular;
   * focus: only when focus is in the player; whole: the page is the player's own, and a
   * button of it that has the focus keeps none of them but Space and Enter; off: no keys.
   */
  keyboard?: "page" | "focus" | "whole" | "off";
  /** The bar at the foot (default true). `captionsOn`: null where there are none to turn on or off here. */
  bar?: boolean;
  captionsOn?: boolean | null;
  onCaptions?: () => void;
  /** Buttons for room the page around has to give. */
  wide?: RoomButton;
  full?: RoomButton;
  /** What people say of this moment, where the page around has it. */
  talk?: TalkButton;
  ref?: Ref<StoryPlayerHandle>;
}

export const FADE_MS = 180;

type Style = CSSProperties & Record<`--${string}`, string | number>;

/** Keeps the last non-null value for `ms` after it turns null, flagged as leaving (for fade-outs). */
function useLinger<T>(value: T | null, ms: number): { value: T | null; leaving: boolean } {
  const last = useRef<T | null>(null);
  const [expired, setExpired] = useState<T | null>(null);
  if (value !== null) last.current = value;
  const kept = last.current;
  const gone = value === null;
  useEffect(() => {
    if (!gone || kept === null) return;
    const timer = window.setTimeout(() => setExpired(kept), ms);
    return () => window.clearTimeout(timer);
  }, [gone, kept, ms]);
  if (value !== null) return { value, leaving: false };
  if (kept === null || expired === kept) return { value: null, leaving: false };
  return { value: kept, leaving: true };
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** The bar is there while somebody moves, and for so long after; then the picture has the player for itself. */
const AWAKE_MS = 2000;
function useAwake(): [boolean, () => void] {
  const [awake, setAwake] = useState(false);
  const timer = useRef(0);
  const wake = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAwake(false), AWAKE_MS);
    setAwake(true);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [awake, wake];
}

const NONE_BEFORE: readonly string[] = [];

export function StoryPlayer(props: StoryPlayerProps) {
  const {
    story,
    clips,
    pictures,
    music,
    sounds,
    voices,
    spoken,
    auto,
    onAuto,
    autoInBar = false,
    explored,
    notes,
    readSound,
    sizes = null,
    problems,
    describe,
    language,
    handed,
    start,
    forcedRoute,
    speed = 1,
    speeds = false,
    captions,
    captionLanguage,
    showSafeArea = false,
    labels,
    onEvent,
    muted,
    volume,
    onVolume,
    onRetryClip,
    className,
    endSlot,
    replayLast,
    autoPlay = true,
    covered = false,
    onOpen,
    warmStart = false,
    byPage = false,
    keyboard = "page",
    bar = true,
    captionsOn = null,
    onCaptions,
    wide,
    full,
    talk,
    ref,
  } = props;
  const { controller, snapshot } = useStoryPlayback({
    story,
    clips,
    pictures,
    music,
    sounds,
    voices,
    auto,
    readSound,
    sizes,
    problems,
    language,
    handed,
    start,
    forcedRoute,
    speed,
    autoPlay,
    muted,
    volume,
    onEvent,
    onRetryClip,
    warmStart,
    byPage,
  });
  const text = useMemo(() => mergeLabels(labels), [labels]);
  /** The language of its words for this viewer: from which side they are written decides where things stand. */
  const tongue = useMemo(() => toldIn(story, language ? [language] : []), [story, language]);
  const ids = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const reducedMotion = useReducedMotion();
  const [awake, wake] = useAwake();
  /** The player itself was reached by the Tab key, and no other key was pressed since: then one sees where one is. */
  const [tabbed, setTabbed] = useState(false);

  // Measure the container; the stage keeps the episode's aspect inside it.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const rect = root.getBoundingClientRect();
      setSize((previous) =>
        previous && previous.width === rect.width && previous.height === rect.height
          ? previous
          : { width: rect.width, height: rect.height },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => controller.resized(), [controller, size]);

  // The controller owns the <video> elements inside .psp-media.
  useEffect(() => {
    const host = mediaRef.current;
    if (!host) return;
    controller.attach({
      add: (element) => {
        host.appendChild(element as unknown as Node);
      },
      remove: (element) => {
        const node = element as unknown as Node;
        if (node.parentNode === host) host.removeChild(node);
      },
    });
    return () => controller.detach();
  }, [controller]);

  /** Something of it takes a time of its own: only then there is a speed to choose. */
  const paced = speeds && [clips, voices].some((one) => one && Object.keys(one).length > 0);
  /** The next faster one, and after the fastest the slowest; by a key it ends there. */
  const turnSpeed = useRef((_by: 1 | -1 | 0) => undefined as void);
  turnSpeed.current = (by) => {
    if (!paced) return;
    const at = SPEEDS.indexOf(controller.getSnapshot().speed);
    wake();
    controller.setSpeed(SPEEDS[by === 0 ? (at + 1) % SPEEDS.length : Math.min(SPEEDS.length - 1, Math.max(0, at + by))]);
  };
  const spokenNow = useRef(spoken);
  spokenNow.current = spoken;
  // Keys: 1-6 pick, Space pause or continue, the arrows back and on, R replay at an ending.
  useEffect(() => {
    if (keyboard === "off") return;
    const onKey = (event: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root) return;
      const active = document.activeElement;
      const inside = active !== null && root.contains(active);
      const nowhere = active === null || active === document.body || active === document.documentElement;
      if (!inside && !(keyboard === "page" && nowhere) && keyboard !== "whole") return;
      const current = controller.getSnapshot();
      const phase = current.playback.phase;
      const action = keyAction(event, {
        options: current.playback.choice ? current.playback.choice.options : null,
        ended: phase === "ended",
        lines: pressMeans(phase) === "next",
        film: phase === "scene" && !current.playback.choice && !current.needsTap && !current.loadError,
        fromRight: writing(tongue).dir === "rtl",
        canPause: phase === "scene" || phase === "card" || phase === "choice" || phase === "idle" || current.needsTap,
      });
      if (!action) return;
      event.preventDefault();
      if (action.type === "hold") return controller.hold();
      if (action.type === "speed") return turnSpeed.current(action.by);
      if (action.type !== "pick" && action.type !== "previous" && action.type !== "beside" && phase === "card" && turnPage(root)) return;
      if (action.type === "beside") {
        const answers = [...root.querySelectorAll<HTMLElement>(".psp-choice[data-state=open] .psp-option:not([data-locked])")];
        const from = answers.indexOf(document.activeElement as HTMLElement);
        return answers[from < 0 ? (action.by > 0 ? 0 : answers.length - 1) : (from + action.by + answers.length) % answers.length]?.focus();
      }
      if (action.type === "steps") {
        wake(); // one sees on the bar where one is
        const way = wayOf(current.playback, spokenNow.current);
        const to = way && way.start(Math.min(way.reach, way.now + (way.step(action.by > 0 ? 1 : -1) - way.now) * Math.abs(action.by)));
        if (to) controller.seek(to);
      } else if (action.type === "pick") controller.pick(action.optionId);
      else if (action.type === "togglePause") controller.togglePause();
      else if (action.type === "next") controller.next();
      else if (action.type === "previous") controller.previous();
      else controller.restart();
    };
    /* the board under the Studio's Play tab keeps the space bar for itself (it moves the board), so here it is heard before everybody else; the rest after them */
    const onSpace = (event: KeyboardEvent) => void (event.code === "Space" && onKey(event));
    window.addEventListener("keydown", onSpace, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onSpace, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [controller, keyboard, tongue, wake]);

  useImperativeHandle(
    ref,
    () => ({
      controller,
      restart: () => controller.restart(),
      open: () => controller.open(),
      reply: (id: string) => controller.reply(id),
      seek: (target: PlaybackStart) => controller.seek(target),
      pick: (optionId: string) => controller.pick(optionId),
      next: () => controller.next(),
      togglePause: () => controller.togglePause(),
      play: () => controller.play(),
      pause: (whole?: boolean) => controller.pause(whole),
      unlock: () => controller.unlock(),
      getSnapshot: controller.getSnapshot,
      subscribe: controller.subscribe,
    }),
    [controller],
  );

  const playback = snapshot.playback;
  const phase = playback.phase;
  const fadeMs = reducedMotion ? 0 : FADE_MS;

  // Choice: the open one, else the one just decided (kept 250 ms with the pick highlighted), then a
  // fade-out. A choice that opens at once after a pick (straight after a choice, or over a scene
  // shorter than its timer) shows at once and fades in (keyed by id); picks wait out the 250 ms.
  const live: { choice: OpenChoice; pickedId: string | null } | null = playback.choice
    ? { choice: playback.choice, pickedId: null }
    : snapshot.flash
    ? { choice: snapshot.flash.choice, pickedId: snapshot.flash.optionId }
    : null;
  const screen = playback.screen;
  const line = phase === "card" && screen?.kind === "pictures" ? screen : null;
  const said = shownLine(line?.lines[line.line] ?? { name: "", words: "" });
  // The words of the next line wait until the options have gone, and then those go at once.
  const shown = useLinger(live, line ? 0 : fadeMs);
  const choiceUp = shown.value !== null && !shown.leaving;
  /** As it was when the choice opened: what is picked now was not picked before. */
  const shownId = shown.value?.choice.id ?? null;
  const before = useMemo(
    () => (explored && shownId !== null ? pickedBefore(story, explored, playback.log, handed) : NONE_BEFORE),
    [shownId],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const over = playback.phase === "ended";
  const door = useMemo(
    () => (over && explored ? doorOf(story, explored, playback.log, language, handed) : null),
    [over, explored, story, language, handed],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  /** Nothing of it is drawn: the words are all there is to see. */
  const bare = inWords(clips, pictures);
  /** What is read or asked in the small picture of a page has all of it: no bar lies on its words or lifts the answers onto a face. */
  const tight = onOpen !== undefined && (playback.screen?.kind !== "clip" || shown.value !== null);
  const box = size ? fillBox(size.width, size.height, snapshot.episode.aspect) : null;
  const stageStyle: Style = box
    ? {
        width: `${box.width}px`,
        height: `${box.height}px`,
        "--psp-u": box.unit,
        "--psp-seen-x": box.seenX,
        "--psp-seen-y": box.seenY,
        "--psp-picture": `${box.picture}px`,
        "--psp-height": `${box.height}px`,
        "--psp-foot": `${footOf(box, size!.height, bar && !tight)}px`,
      }
    : { width: "100%", height: "100%", visibility: "hidden" };

  const captionNode = playback.screen?.kind === "clip" && (phase === "scene" || phase === "choice") ? playback.screen.node : null;
  const cue = captionNode ? activeCue(sceneCues(captions, captionNode), playback.position) : null;
  /** A scene that was cut from its pictures: its words look as they do over those. */
  const cutHere = captionNode !== null && Boolean(clips?.[captionNode]?.language);
  const placed = Boolean(cue?.look?.place) && !shown.value; // while one is asked something the words stand above the options

  // What is on screen has the line for itself until it has all it needs; then comes what may be next, the nearest first.
  const here = screen?.kind === "pictures" ? pictures?.[screen.node] ?? [] : [];
  const { place } = playback.internal;
  const coming = [...here.slice(place), ...here.slice(0, place), ...playback.preload.flatMap((id) => pictures?.[id]?.slice(0, 2) ?? [])];
  usePreloaded(phase === "idle" ? [] : coming.map((item) => item.url), snapshot.free);
  const next = phase === "idle" ? null : nextMoving(playback);
  const ahead = useRef(next);
  // what was begun for it goes on when the line is wanted again
  if (snapshot.free || ahead.current?.video !== next?.video) ahead.current = snapshot.free ? next : null;
  const moves = ahead.current;

  const moving = phase === "scene" || phase === "choice";
  const showHeader = moving && snapshot.paused; // not over a question: there it lay on the eyes of who asks
  const showStart = phase !== "error" && (snapshot.needsTap || (phase === "idle" && !snapshot.started && !covered));
  const showResume = !showStart && snapshot.paused && (moving || phase === "card");
  const turnAuto = () => {
    controller.setAuto(!playback.auto);
    onAuto?.(!playback.auto);
  };

  /** On from a scene in words, once all of it was there to be read. */
  const goOn = () => {
    if (!turnPage(rootRef.current, !reducedMotion)) controller.next();
  };
  const cardUp = phase === "card" && screen?.kind === "card" ? screen.node : null;
  useEffect(() => {
    if (!playback.auto || cardUp === null) return;
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(
        () => turnPage(rootRef.current, !reducedMotion) && wait(),
        (1000 * pageSeconds(rootRef.current)) / controller.getSnapshot().speed,
      );
    };
    wait();
    return () => window.clearTimeout(timer);
  }, [playback.auto, cardUp, snapshot.speed, reducedMotion]);

  /** A finger came down while options were up: when it leaves, that is no wish for the next line. */
  const answering = useRef(false);
  /** A finger that finds no bar brings it, as at YouTube; the next touch stops the film. A mouse has it by moving. */
  const waking = useRef(false);
  /** Since when these options are up: who taps on through the lines has not meant them. */
  const cameUp = useRef<{ id: string | null; at: number }>({ id: null, at: 0 });
  const openId = playback.choice?.id ?? null;
  useEffect(() => {
    cameUp.current = { id: openId, at: performance.now() };
  }, [openId]);
  const meant = (event: { currentTarget: Element; clientX: number; clientY: number }) =>
    performance.now() - cameUp.current.at < BESIDE_AFTER_MS ? null : optionNear(event.currentTarget, event.clientX, event.clientY);
  /** Begun without a touch it is silent (a friend's link). The first touch of the picture turns the sound on and nothing else; a button does what it says as well. */
  const silent = snapshot.sound === "muted" && !snapshot.needsTap;
  const onFirst = (event: MouseEvent<HTMLDivElement>) => {
    if (!silent) return;
    controller.enableSound();
    if (!(event.target as Element).closest?.("button, a, input")) event.stopPropagation();
  };
  const onStageDown = (event: PointerEvent<HTMLDivElement>) => {
    answering.current = choiceUp;
    waking.current = event.pointerType === "touch" && bar && !tight && !awake && !snapshot.paused;
    if (silent) return;
    if (!playback.choice || !isQuick(playback.choice) || event.button !== 0 || (event.target as Element).closest?.("button")) return;
    const near = meant(event);
    if (near !== null) controller.pick(near);
  };
  const onStageClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element | null;
    if (answering.current && !playback.choice) return;
    if (playback.choice && !target?.closest?.("button")) {
      const near = meant(event);
      if (near !== null) return controller.pick(near);
      if (isQuick(playback.choice) || playback.choice.options.some((option) => option.place)) return; // beside them: one was looking for something, not for a pause
    }
    if (target?.closest?.("button, a, input, select, textarea, .psp-end, .psp-error, .psp-talk")) return;
    const means = pressMeans(phase);
    if (means === "pause") {
      if (!waking.current) controller.togglePause();
    } else if (means === "next") goOn();
  };

  /** What comes after the ending is open over the end card. */
  const [talking, setTalking] = useState(false);
  if (talking && phase !== "ended") setTalking(false);
  let ending: ReactNode = null;
  if (phase === "ended" && playback.ending) {
    const after = { ending: playback.ending, labels: text, face: faceOf(playback.ending, pictures) };
    const backTo = lastChoice(playback.log);
    const talk = () => {
      controller.open();
      setTalking(true);
    };
    const extra = typeof endSlot === "function" ? endSlot(playback.ending, playback.routeKey) : endSlot;
    ending = (
      <EndView
        ending={playback.ending}
        labels={text}
        titleId={`${ids}-end`}
        replayLast={replayLast}
        onReplay={() => controller.restart()}
        onBack={backTo === null ? undefined : () => controller.seek({ choice: backTo, secondsBefore: 3 })}
        door={door && { words: door.words, onGo: () => controller.seek(door.start) }}
      >
        {playback.ending.remarks.length > 0 && <Remarks {...after} onOpen={talk} />}
        {extra}
        {hasAfter(playback.ending) && remarkThatTalks(playback.ending) < 0 ? <AfterEntry {...after} onOpen={talk} /> : null}
      </EndView>
    );
    if (talking) {
      ending = (
        <>
          {ending}
          <AfterSheet
            {...after}
            onReply={(id) => controller.reply(id)}
            onNext={() => {
              controller.next();
              if (!controller.getSnapshot().playback.ending?.after) setTalking(false);
            }}
            onClose={() => setTalking(false)}
          />
        </>
      );
    }
  }

  const card = snapshot.visual.kind === "card" ? snapshot.visual : null;
  const landscape = box?.orientation === "landscape";
  /** Not in a small picture of a page: the page says so beside it. */
  const hint =
    snapshot.sound === "muted" && !showStart && phase !== "error" && !onOpen ? (
      <SoundView labels={text} short={landscape && !besideWide(box!, size!)} onEnable={() => controller.enableSound()} />
    ) : null;
  const way = bar && !tight && !showStart && phase !== "ended" && !snapshot.loadError ? wayOf(playback, spoken) : null;
  const { error } = playback;
  const say = describe ?? (({ code }: Pick<Finding, "code">) => formatLabel(text.errorText, { code }));
  const errors =
    error === null ? [] : error.findings.length ? error.findings.map(say) : [say({ code: error.code, node: error.node ?? undefined })];
  const failedNode = snapshot.loadError?.node ? story.nodes[snapshot.loadError.node] : undefined;

  return (
    <div
      ref={rootRef}
      className={className ? `psp-root ${className}` : "psp-root"}
      role="region"
      aria-label={text.player}
      {...writing(tongue)}
      tabIndex={0}
      data-reduced-motion={reducedMotion ? "true" : undefined}
      data-words={bare ? "true" : undefined}
      data-opens={tight ? "true" : undefined}
      data-bar={way ? (awake || snapshot.paused ? "on" : "off") : undefined}
      data-tabbed={tabbed ? "true" : undefined}
      onKeyUp={(event) => event.key === "Tab" && setTabbed(event.target === event.currentTarget)}
      onKeyDown={(event) => event.key !== "Tab" && setTabbed(false)}
      onPointerMove={wake}
      onPointerDown={wake}
      style={bare ? ({ "--psp-hue": hueOf(pickText(story.episode.title, story.languages.default)) } as Style) : undefined}
    >
      <div
        className="psp-stage"
        style={stageStyle}
        data-orientation={box?.orientation ?? "portrait"}
        data-runs-out={box && box.picture < box.height ? "true" : undefined}
        data-room={box ? roomOf(box) : undefined}
        data-phase={phase}
        data-paused={snapshot.paused ? "true" : undefined}
        onPointerDown={onStageDown}
        onClickCapture={onFirst}
        onClick={onStageClick}
      >
        <div className="psp-media" ref={mediaRef} />
        {snapshot.visual.kind === "picture" || moves ? (
          <PictureLayer
            picture={snapshot.visual.kind === "picture" ? snapshot.visual : null}
            next={moves}
            running={snapshot.started && !snapshot.paused && !snapshot.needsTap && !snapshot.loadError}
            voiceComes={snapshot.voiceComes}
            rate={snapshot.speed}
            still={reducedMotion}
            fileOf={sizes ? (video) => sizes.of(video) : undefined}
            onShows={() => controller.shows()}
            onStands={(url) => controller.stands(url)}
          />
        ) : null}
        {card ? (
          <CardView
            key={card.node}
            title={card.title}
            text={card.text}
            names={namesIn(story)}
            labels={text}
            onNext={phase === "card" ? goOn : undefined}
            onAuto={playback.auto && !autoInBar ? turnAuto : undefined}
          />
        ) : null}
        {/* What darkens the picture under words. It comes and goes slowly, so that no cut makes the picture jump. */}
        <div
          className="psp-shade"
          data-under="line"
          data-on={(line && !playback.fading && wordsUnder(said.words)) || (cue && cutHere && !placed) ? "true" : undefined}
          aria-hidden="true"
        />
        <div
          className="psp-shade"
          data-under={shown.value?.choice.options.every((option) => option.place) ? "question" : "options"}
          data-on={choiceUp ? "true" : undefined}
          aria-hidden="true"
        />
        {showHeader ? <HeaderView title={episodeTitle(story, language)} number={snapshot.episode.number} labels={text} /> : null}
        {snapshot.notice && phase !== "ended" ? (
          <p className="psp-notice" role="status" dir="auto">
            {snapshot.notice}
          </p>
        ) : null}
        {cue && placed ? <CaptionView text={cue.text} language={captionLanguage} asLine={cutHere} look={cue.look} placed /> : null}
        <div className="psp-zone">
          {line && !shown.value ? (
            <LineView
              leaving={playback.fading}
              name={said.name}
              words={said.words}
              labels={text}
              onNext={() => controller.next()}
              onPrevious={line.line > 0 ? () => controller.previous() : undefined}
              auto={playback.auto}
              onAuto={turnAuto}
              fromRight={writing(tongue).dir === "rtl"}
            />
          ) : null}
          {cue && !placed ? <CaptionView text={cue.text} language={captionLanguage} asLine={cutHere} look={cue.look} /> : null}
          <div className="psp-choice-slot" aria-live="polite">
            {shown.value ? (
              <ChoiceView
                key={shown.value.choice.id}
                choice={shown.value.choice}
                pickedId={shown.value.pickedId}
                leaving={shown.leaving}
                before={before}
                notes={notes}
                labels={text}
                hintId={`${ids}-hint`}
                onPick={(optionId) => controller.pick(optionId)}
              />
            ) : null}
          </div>
        </div>
        {showSafeArea ? <SafeAreaView labels={text} /> : null}
        {snapshot.buffering && !snapshot.loadError ? <BufferingView labels={text} /> : null}
        {landscape ? null : hint}
        {showStart ? (
          <CenterButtonView kind="start" labels={text} onPress={() => controller.tapToStart()} />
        ) : showResume ? (
          <CenterButtonView kind="resume" labels={text} onPress={() => controller.play()} />
        ) : null}
        {ending}
        {error ? (
          <ErrorView messages={errors} labels={text} onReplay={error.findings.length ? undefined : () => controller.restart()} />
        ) : null}
        {snapshot.loadError && phase !== "error" ? (
          <LoadErrorView
            scene={pickText(failedNode?.title, story.languages.default, language)}
            labels={text}
            onRetry={() => controller.retry()}
          />
        ) : null}
      </div>
      {/* a wide film may have words of its own up there, in the black over its picture: this keeps to the corner of the page */}
      {landscape ? hint : null}
      {tight && phase !== "idle" && phase !== "ended" && !error ? (
        <>
          {talk ? <CrowdButton talk={talk} className="psp-open psp-open-crowd" /> : null}
          <button type="button" className="psp-open" aria-label={text.full} title={text.full} onClick={onOpen}>
            <Icon name="full" />
          </button>
        </>
      ) : null}
      {way ? (
        <BarView
          way={way}
          labels={text}
          paused={snapshot.paused}
          sound={!snapshot.muted && snapshot.sound === "on"}
          captions={captionsOn}
          auto={autoInBar ? { on: playback.auto, turn: turnAuto } : undefined}
          onHold={() => controller.hold()}
          speed={paced ? { at: snapshot.speed, turn: () => turnSpeed.current(0) } : undefined}
          volume={snapshot.volume}
          onVolume={(to) => {
            controller.setVolume(to);
            onVolume?.(to);
          }}
          onSound={() =>
            snapshot.muted || snapshot.sound !== "on" || snapshot.volume === 0 ? controller.enableSound() : controller.setMuted(true)
          }
          onCaptions={() => onCaptions?.()}
          onSeek={(to) => controller.seek(to)}
          asks={playback.choice !== null}
          hurries={Boolean(playback.choice?.timed) && !snapshot.paused}
          wide={wide}
          full={full ?? (onOpen && { on: false, turn: onOpen })}
          talk={talk}
          fromRight={writing(tongue).dir === "rtl"}
          look={snapshot.free && (awake || snapshot.paused)}
          stamp={sizes ? (clip) => sizes.least(clip) : undefined}
        />
      ) : null}
    </div>
  );
}
