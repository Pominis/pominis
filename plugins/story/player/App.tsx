/**
 * The public web player: loads one published episode (manifest.json) and plays
 * it with the same StoryPlayer the creator play-tested. States: loading, an
 * error in plain words with a way forward, the cover with one start button,
 * playback, and the end card. No account, no tracking, no request to anything
 * but the package and the player's own files.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { StoryPlayer, type StoryPlayerHandle } from "../studio/features/story/player/StoryPlayer.tsx";
import { isTypingTarget } from "../studio/features/story/player/keyboard.ts";
import type { RoomButton } from "../studio/features/story/player/Bar.tsx";
import { MapIcon, StoryMap } from "../studio/features/story/player/StoryMap.tsx";
import { useExploration } from "../studio/features/story/player/useExploration.ts";
import { AfterEntry, AfterSheet, Remarks } from "../studio/features/story/player/TalkSheet.tsx";
import { faceOf, hasAfter, remarkThatTalks } from "../studio/features/story/player/talk.ts";
import { hasVoices } from "../studio/features/story/player/voice.ts";
import { lastChoice } from "../studio/features/story/core/playback.ts";
import { toldIn, writing } from "../studio/features/story/player/languages.ts";
import { episodeTitle, mergeLabels } from "../studio/features/story/player/labels.ts";
import { endingTag } from "../studio/features/story/player/views.ts";
import { doorOf } from "../studio/features/story/player/door.ts";
import { fillBox, type PlayerAspect } from "../studio/features/story/player/layout.ts";
import { Sizes } from "../studio/features/story/player/sizes.ts";
import { phrases } from "../studio/features/story/player/phrases.ts";
import { hueOf, inWords } from "../studio/features/story/player/pages.ts";
import type { PlayerEvent, PlayerSnapshot } from "../studio/features/story/player/controller.ts";
import { inLanguage } from "../studio/features/story/core/captions.ts";
import { pickText, type SceneNode, type Text } from "../studio/features/story/core/index.ts";
import {
  CC_SIZE,
  CaptionFiles,
  buttonPlaces,
  captionsWanted,
  ownName,
  readText,
  rememberCaptions,
  rememberLanguage,
  startLanguage,
} from "./captions.ts";
import { tell } from "./embed.ts";
import { addedIn, answeredThere, unhurried, wayThere } from "./added.ts";
import { hostPlayer, type HostButtons, type HostSeat } from "./host.ts";
import { isHere, send, shownAddress, type Sending } from "./send.ts";
import { autoWanted, keepPlace, keptPlace, rememberAuto, rememberVolume, stillThere, volumeWanted, whereNow } from "./place.ts";
import { wordsFor, type Words } from "./words.ts";
import {
  PackageProblem,
  browserStorage,
  coverLayout,
  endingList,
  fetchProblem,
  foundEndings,
  handedValues,
  keepValues,
  minutes,
  nextEpisodeUrl,
  packageUrls,
  packedManifestUrl,
  packedSound,
  dressCues,
  packedText,
  readPackage,
  wantsRotateHint,
  type LoadErrorKind,
  type LoadedPackage,
  type PackedEpisode,
} from "./viewer.ts";

export interface AppProps {
  storyId: string | null;
  /** What the viewer reads, language tags, the best first. */
  reads: readonly string[];
  /** What the player's own words are in, as good. */
  says: readonly string[];
  /** The root element's data-packages attribute (where packages live; default "../p/"). */
  packagesBase: string | null;
  pageUrl: string;
  /** The episode of an offline package; null when it is fetched. */
  packed?: PackedEpisode | null;
}

type Load = { kind: "loading" } | { kind: "error"; error: LoadErrorKind } | { kind: "ready"; pkg: LoadedPackage };

const storage = browserStorage;

function useViewport(): { width: number; height: number; ref: (element: HTMLElement | null) => void } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setSize((previous) =>
        previous.width === rect.width && previous.height === rect.height ? previous : { width: rect.width, height: rect.height },
      );
    };
    measure();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(element);
  }, []);
  return { ...size, ref };
}

/** The shorter side of the picture as this page shows it, in points; of a page that is not laid out yet, that of the screen. */
function shorterSide(aspect: PlayerAspect): number {
  const { innerWidth, innerHeight, screen } = window;
  if (!(innerWidth > 0 && innerHeight > 0)) return Math.min(screen.width, screen.height);
  const { width, picture } = fillBox(innerWidth, innerHeight, aspect);
  return Math.min(width, picture);
}

/** The manifest's bytes as text, checked and turned into what the player needs. */
function openPackage(
  text: string,
  bytes: number,
  storyId: string,
  url: URL,
  reads: readonly string[],
  small?: PackedEpisode["small"],
): LoadedPackage {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new PackageProblem("damaged", "json");
  }
  return readPackage(raw, storyId, url, { language: reads, bytes, small });
}

async function loadPackage(
  storyId: string,
  urls: readonly URL[],
  reads: readonly string[],
  packed: PackedEpisode | null,
): Promise<LoadedPackage> {
  if (packed) return openPackage(packed.manifest, new TextEncoder().encode(packed.manifest).length, storyId, urls[0], reads, packed.small);
  let problem = new PackageProblem("notFound");
  for (const url of urls) {
    let data: ArrayBuffer;
    try {
      const response = await fetch(url, { credentials: "omit", cache: "no-cache" });
      if (!response.ok) {
        problem = new PackageProblem(fetchProblem(response.status, true));
        if (problem.kind === "notFound") continue; // perhaps under the older name
        throw problem;
      }
      data = await response.arrayBuffer();
    } catch (error) {
      throw error instanceof PackageProblem ? error : new PackageProblem(fetchProblem(null, navigator.onLine !== false));
    }
    return openPackage(new TextDecoder().decode(data), data.byteLength, storyId, url, reads);
  }
  throw problem;
}

/** Where somebody can write an ending of their own to a story that has no address. */
const STUDIO = "Pominis Studio";
/** Opened from a disk: what is missing there is a file, not the network. */
const onDisk = () => location.protocol === "file:";

export function App({ storyId, reads, says, packagesBase, pageUrl, packed = null }: AppProps) {
  const words = useMemo(() => wordsFor(says, packed?.words), [says, packed]);
  const urls = useMemo(
    () => (packed ? [packedManifestUrl(packed, pageUrl)] : storyId ? packageUrls(storyId, packagesBase, pageUrl) : null),
    [packed, storyId, packagesBase, pageUrl],
  );
  const [load, setLoad] = useState<Load>(() =>
    !packed && (storyId === null || storyId === "")
      ? { kind: "error", error: "noId" }
      : urls === null
      ? { kind: "error", error: "notFound" }
      : { kind: "loading" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (storyId === null || !urls) return;
    let cancelled = false;
    setLoad({ kind: "loading" });
    loadPackage(storyId, urls, reads, packed).then(
      (pkg) => {
        if (!cancelled) setLoad({ kind: "ready", pkg });
      },
      (error: unknown) => {
        if (cancelled) return;
        console.error(`This story cannot be played: ${error instanceof Error ? error.message : error}`); // for whoever made the page; the viewer reads the sentence on it
        setLoad({ kind: "error", error: error instanceof PackageProblem ? error.kind : "damaged" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [storyId, urls, reads, attempt, packed]);

  // Offline at load time: try again by itself when the connection comes back.
  useEffect(() => {
    if (load.kind !== "error" || load.error !== "offline") return;
    const back = () => setAttempt((value) => value + 1);
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [load]);

  useEffect(() => {
    document.documentElement.lang = load.kind === "ready" ? load.pkg.tongue : words.language;
    if (load.kind === "ready") {
      const { story, tongue } = load.pkg;
      const series = pickText(story.series?.title, story.languages.default, tongue).trim();
      document.title =
        [episodeTitle(story, tongue), series].filter(Boolean).join(" · ") || pickText(story.episode.title, story.languages.default, tongue);
    } else {
      document.title = load.kind === "loading" ? words("loading") : words(`${load.error}Title`);
    }
  }, [load, words]);

  // The page around a frame hears that nothing will play.
  const failed = load.kind === "error";
  useEffect(() => {
    if (failed) tell(window, storyId, { name: "error", code: "load" });
  }, [failed, storyId]);

  const readSound = useMemo(() => (packed && urls ? packedSound(packed, urls[0], pageUrl) : undefined), [packed, urls, pageUrl]);
  const readCaptions = useMemo(() => (packed && urls ? packedText(packed, urls[0]) : readText), [packed, urls]);
  if (load.kind === "ready")
    return (
      <Viewer
        pkg={load.pkg}
        words={words}
        here={pageUrl}
        pageUrl={packed ? packed.beside ?? null : pageUrl}
        readCaptions={readCaptions}
        readSound={readSound}
        host={packed?.host === true}
        plays={packed?.host === true && packed.auto === true}
        given={packed?.host === true ? packed.handed : undefined}
        theirs={packed?.host === true && typeof packed.theirs?.by === "string" ? packed.theirs.by : null}
      />
    );
  if (load.kind === "loading") {
    return (
      <main className="pw-app pw-center" aria-busy="true" {...writing(words.language)}>
        <div className="pw-loading">
          <span className="pw-spinner" aria-hidden="true" />
          <span>{words("loading")}</span>
        </div>
      </main>
    );
  }
  return (
    <ErrorScreen
      kind={load.error}
      words={words}
      onRetry={
        load.error === "noId" ? null : load.error === "newer" ? () => window.location.reload() : () => setAttempt((value) => value + 1)
      }
    />
  );
}

function ErrorScreen({ kind, words, onRetry }: { kind: LoadErrorKind; words: Words; onRetry: (() => void) | null }) {
  return (
    <main className="pw-app pw-center" {...writing(words.language)}>
      <section className="pw-error" role="alert" data-kind={kind}>
        <svg className="pw-error-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d={ERROR_ICONS[kind]} fill="currentColor" />
        </svg>
        <h1>{words(`${kind}Title`)}</h1>
        <p>{words(kind === "damaged" && onDisk() ? "filesMissing" : `${kind}Text`)}</p>
        {onRetry ? (
          <button type="button" className="pw-button pw-button-primary" onClick={onRetry} autoFocus>
            {words(kind === "newer" ? "reload" : "retry")}
          </button>
        ) : null}
      </section>
    </main>
  );
}

const INFO = "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z";
const ERROR_ICONS: Record<LoadErrorKind, string> = {
  noId: "M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8v2zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z",
  notFound: INFO,
  newer: "M12 4V1L8 5l4 4V6a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z",
  damaged: INFO,
  offline:
    "M23.6 7A17.6 17.6 0 0 0 12 3c-2.6 0-5 .6-7.2 1.6l2.3 2.3A14 14 0 0 1 12 6c3.4 0 6.5 1.2 9 3.3L23.6 7zM3.5 2.1 2.1 3.5l2.5 2.5A17.5 17.5 0 0 0 .4 7L12 21l3.3-4 4.2 4.2 1.4-1.4L3.5 2.1z",
  network: INFO,
};

const IDLE: PlayerSnapshot | null = null;
const noSubscription = () => () => undefined;

/** Whether the page around this frame has not given it something (`allow`); to ask all the same only fills its console. Only some browsers can say it. */
const mayNot = (what: string) =>
  (document as { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy?.allowsFeature(what) === false;

function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (
      navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ released: boolean; release(): Promise<void> }> } }
    ).wakeLock;
    if (!active || !api || mayNot("screen-wake-lock")) return;
    let lock: { released: boolean; release(): Promise<void> } | null = null;
    let cancelled = false;
    const acquire = () => {
      api.request("screen").then(
        (sentinel) => {
          if (cancelled) void sentinel.release().catch(() => undefined);
          else lock = sentinel;
        },
        () => undefined,
      );
    };
    acquire();
    const visible = () => {
      if (document.visibilityState === "visible" && (!lock || lock.released)) acquire();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", visible);
      if (lock && !lock.released) void lock.release().catch(() => undefined);
    };
  }, [active]);
}

interface ViewerProps {
  pkg: LoadedPackage;
  words: Words;
  /** The address of this page. */
  here: string;
  /** The same where this page can show another episode, too; in a package the pages of those that lie beside it. */
  pageUrl: string | Readonly<Record<string, string>> | null;
  readCaptions(url: string): Promise<string>;
  readSound?(url: string): Promise<ArrayBuffer>;
  /** The page around shows the title, the ending and the buttons (host.ts). */
  host: boolean;
  /** Words without a voice go on by themselves, unless this viewer has turned that off. */
  plays: boolean;
  /** The values of the part before, where the page around knows them. */
  given?: Record<string, unknown>;
  /** What stands under the answer somebody has added to another's story; null: nothing is said of it. */
  theirs: string | null;
}

/** The whole screen for a player that has the page for itself; undefined where the browser gives none (a telephone of Apple's, a frame that may not). */
function useWholeScreen(): RoomButton | undefined {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const changed = () => setOn(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const turn = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
  return document.fullscreenEnabled ? { on, turn } : undefined;
}

function Viewer({ pkg, words, here: address, pageUrl, readCaptions, readSound, host, plays, given, theirs }: ViewerProps) {
  /** The language the story is told in for this viewer, until they pick another one for its captions; the words of the player are in theirs. */
  const [lang, setLang] = useState(pkg.tongue);
  const [handle, setHandle] = useState<StoryPlayerHandle | null>(null);
  const [started, setStarted] = useState(false);
  const [handed] = useState(() => given ?? handedValues(storage(), pkg));
  /** Where this viewer stopped on another day. */
  const [place] = useState(() => keptPlace(storage(), pkg.storyId, pkg.story, handed));
  const [speaks] = useState(() => hasVoices(pkg.story, pkg.voices, lang));
  /** A page holds the player, nobody speaks, and there are words to be read: the button that lets them go on by themselves stands in the bar. */
  const autoInBar =
    host && !speaks && Object.entries(pkg.story.nodes).some(([id, { kind }]) => kind === "scene" && !Object.hasOwn(pkg.clips, id));
  /** Whether lines go on by themselves: as this viewer had it last. */
  const [auto] = useState(() => autoWanted(storage(), plays || speaks, !host || autoInBar));
  const [volume] = useState(() => volumeWanted(storage()));
  const viewport = useViewport();
  const [sizes] = useState(() => (pkg.sizes.size ? new Sizes(pkg.sizes, () => shorterSide(pkg.aspect)) : null));
  const snapshot = useSyncExternalStore(handle ? handle.subscribe : noSubscription, () => (handle ? handle.getSnapshot() : IDLE));
  /** What this viewer has seen of the story, kept in this browser, and the map of it. */
  const map = useExploration(pkg.story, handle, snapshot, {
    store: storage(),
    storyId: pkg.storyId,
    before: foundEndings(storage(), pkg.storyId, pkg.endings),
  });
  /** On the page of an ending somebody has written: their answer, and nobody is hurried past it the first time. */
  const [added] = useState(() => (theirs === null ? null : addedIn(pkg.story, handed)));
  const [calm, setCalm] = useState(() => added !== null && !answeredThere(added, map.exploration.taken));
  const story = useMemo(() => (calm && added ? unhurried(pkg.story, added) : pkg.story), [calm, added, pkg]);
  const notes = useMemo(
    () => (added && theirs ? Object.fromEntries(added.options.map((name) => [name, theirs])) : undefined),
    [added, theirs],
  );
  const found = pkg.endings.flatMap((item) => (Object.hasOwn(map.exploration.seen, item.id) ? [item.id] : []));
  /** A story without a choice is one straight line. */
  const hasMap = pkg.choices > 0;
  const labels = useMemo(() => mergeLabels({ ...words.labels, ...(onDisk() ? { loadErrorText: words("filesMissing") } : {}) }), [words]);
  const mapName = labels.map;
  const phase = snapshot?.playback.phase ?? "idle";
  const here = snapshot && started && phase !== "idle" ? whereNow(snapshot.playback) : undefined;
  const hereKey = here === undefined ? null : JSON.stringify([here?.node, here?.picks]);
  useEffect(() => {
    if (here !== undefined) keepPlace(storage(), pkg.storyId, here, lang);
  }, [hereKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const playing = started && (phase === "scene" || phase === "card" || phase === "choice") && !snapshot?.paused;
  // a clip says nothing until it is over: its second is kept every few of them, when it is stopped, and when the page is left
  useEffect(() => {
    if (!handle || !started) return;
    const keep = () => {
      const { playback } = handle.getSnapshot();
      const where = playback.phase === "scene" ? whereNow(playback) : null;
      if (where) keepPlace(storage(), pkg.storyId, where, lang);
    };
    if (!playing) return keep();
    const often = window.setInterval(keep, 5000);
    window.addEventListener("pagehide", keep);
    return () => {
      window.clearInterval(often);
      window.removeEventListener("pagehide", keep);
    };
  }, [handle, started, playing, pkg, lang]);
  useWakeLock(playing && !snapshot?.needsTap);

  // Captions: the files of the scene on screen and of the ones that may come next (before the start: the first scene's).
  const languages = pkg.captionLanguages;
  const hasCaptions = languages.length > 0;
  const [captionsOn, setCaptionsOn] = useState(() => captionsWanted(storage()));
  const [language, setLanguage] = useState(() => startLanguage(languages, storage(), lang));
  const files = useMemo(
    () => new CaptionFiles(inLanguage(pkg.captions, language, pkg.captionLanguages), readCaptions),
    [pkg, language, readCaptions],
  );
  const plain = useSyncExternalStore(files.subscribe, files.getSnapshot);
  const cues = useMemo(() => dressCues(plain, pkg.looks, language), [plain, pkg, language]);
  const upcoming =
    phase === "idle" ? pkg.story.start ?? "" : [snapshot?.playback.node, ...(snapshot?.playback.preload ?? [])].filter(Boolean).join(" ");
  useEffect(() => {
    if (captionsOn && hasCaptions) files.want(upcoming.split(" "));
  }, [captionsOn, hasCaptions, files, upcoming]);
  const chooseCaptions = (on: boolean, picked: string | null = null) => {
    setCaptionsOn(on);
    rememberCaptions(storage(), on);
    if (picked === null) return;
    setLanguage(picked);
    setLang(toldIn(pkg.story, [picked]));
    rememberLanguage(storage(), picked);
  };
  /** In a page the button for captions is the bar's: with several languages it opens the list. */
  const [listed, setListed] = useState(false);

  const endButton = useRef<HTMLButtonElement>(null);
  const startRef = useRef<() => void>(() => undefined);
  // Enter or Space on the cover starts, as the button would (no focus ring painted on a phone's first screen).
  useEffect(() => {
    if (started) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      if (event.target instanceof HTMLButtonElement) return; // a focused button keeps its own activation
      event.preventDefault();
      startRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started]);
  /** What comes after the ending is open. */
  const [talking, setTalking] = useState(false);
  if (talking && phase !== "ended") setTalking(false);
  useLayoutEffect(() => {
    if (phase === "ended" && !map.open && !talking) endButton.current?.focus({ preventScroll: true });
  }, [phase, map.open, talking]);

  // The list of captions may lie over an answer: until it is closed the film stands, and the time for the answer, too.
  const lists = listed && phase !== "ended" && !map.open;
  useEffect(() => {
    if (!lists || !handle || handle.getSnapshot().paused) return;
    handle.pause();
    return () => handle.play();
  }, [lists, handle]);

  // A clip that did not come for want of a network is asked for once more by itself when there is one.
  useEffect(() => {
    const back = () => handle?.getSnapshot().loadError && handle.controller.retry();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [handle]);

  // A hidden page pauses (phones suspend it anyway); the viewer resumes with a tap.
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden") handle?.pause();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [handle]);

  const onEvent = useCallback(
    (event: PlayerEvent) => {
      tell(window, pkg.storyId, event);
      if ((event.name === "end" && !event.setback) || event.name === "outcome") keepValues(storage(), pkg, handed, event.variables);
      // However playback began, the cover goes (the player behind it is inert, so this is a backstop).
      if (event.name === "runStarted") setStarted(true);
    },
    [pkg, handed],
  );

  const start = () => {
    setStarted(true);
    handle?.play(); // inside the tap: the browser lets the episode play with sound
  };
  const goOn = () => {
    setStarted(true);
    handle?.seek(place!);
  };
  startRef.current = place ? goOn : start;

  const layout = coverLayout(viewport.width, viewport.height, pkg.aspect);
  const places = buttonPlaces(layout, viewport.width, hasCaptions);
  const rotate = wantsRotateHint(viewport.width, viewport.height, pkg.aspect) && phase !== "ended";
  const { series, episode, credits } = pkg.story;
  const say = (value: Text | undefined) => pickText(value, pkg.language, lang).trim();
  const ownTitle = episodeTitle(pkg.story, lang);
  const mainTitle = say(series?.title) || say(episode.title);
  /** The creator's one-line summary (episode.synopsis), shown under the titles; blank means none. */
  const synopsis = say(episode.synopsis);
  /** What kind of work it is, in the story's own words; where it does not say it, nothing stands there. */
  const genre = say(episode.genre);
  /** Nothing of it is drawn: it is read, not watched. */
  const read = inWords(pkg.clips, pkg.pictures);
  const facts = [
    pkg.choices > 0 ? words("choices", { n: pkg.choices }) : null,
    pkg.endings.length > 1 ? words("endings", { n: pkg.endings.length }) : null,
    pkg.minSeconds !== null && pkg.maxSeconds !== null
      ? minutes(pkg.minSeconds) === minutes(pkg.maxSeconds)
        ? words("lengthOne", { min: minutes(pkg.minSeconds) })
        : words("lengthRange", { min: minutes(pkg.minSeconds), max: minutes(pkg.maxSeconds) })
      : null,
  ].filter((value): value is string => value !== null);
  /** Whose it is, and that an AI had a part in it: every player says so (section 8 of the format). */
  const { maker } = pkg;
  const tool = credits?.tool ? words("madeWith", { name: say(credits.tool.name) }) : "";
  const ai = credits?.ai === "generated" ? words("aiGenerated") : credits?.ai === "assisted" ? words("aiAssisted") : "";
  const by = maker.author ? words("by", { name: maker.author }) : "";

  /** The first maker's name stays with every version of their story; and from where on it is new, and by whom. */
  const changed = pkg.from
    ? [
        words(pkg.from.author ? "changedBy" : "changedFrom", { title: pkg.from.title, by: pkg.from.author }),
        ...(pkg.from.at.length
          ? [words(maker.author ? "newFromBy" : "newFrom", { at: words.list(pkg.from.at.slice(0, 3)), name: maker.author })]
          : []),
      ]
    : [];
  const ending = phase === "ended" ? snapshot?.playback.ending ?? null : null;
  const backTo = ending && snapshot ? lastChoice(snapshot.playback.log) : null;
  const over = ending !== null;
  const door = useMemo(() => {
    if (!over || !snapshot) return null;
    const { log } = snapshot.playback;
    const way = added && wayThere(pkg.story, added, map.exploration, log, lang, handed);
    return way ? { ...way, theirs: true } : doorOf(pkg.story, map.exploration, log, lang, handed);
  }, [over, map.exploration, pkg, lang, handed]); // eslint-disable-line react-hooks/exhaustive-deps
  // the clock comes back at an ending, where nothing plays: the next time is not the first
  const answered = over && calm && added !== null && snapshot !== null && answeredThere(added, [], snapshot.playback.log);
  useEffect(() => {
    if (answered) setCalm(false);
  }, [answered]);
  const nextUrl = ending?.continues ? nextEpisodeUrl(ending.next, pageUrl) : null;
  const after = ending && { ending, labels, face: faceOf(ending, pkg.pictures) };
  const openTalk = () => {
    handle?.open();
    setTalking(true);
  };
  /** To a friend, when the file says where it can be played. */
  const [sent, setSent] = useState<"" | Sending>("");
  const sendOn = async (id: string) => {
    const how = await send({ title: workTitle, url: maker.url, text: homeLine(maker.url) });
    setSent(how);
    if (how === "sent" || how === "copied") tell(window, pkg.storyId, { name: "sent", ending: id });
  };
  useEffect(() => {
    if (!sent) return;
    const soon = window.setTimeout(() => setSent(""), 4000);
    return () => window.clearTimeout(soon);
  }, [sent]);
  const workTitle = ownTitle || mainTitle;
  /** Its maker lets others write their own ending: said once somebody has come to one, with the place that leads there. */
  const open = credits?.remix === true;
  const leads = maker.url !== "" && !isHere(maker.url, address);
  const homeLine = (url: string) => words("home", { title: workTitle, url });
  const leftAt = place ? say((pkg.story.nodes[place.node] as SceneNode).title) : "";
  const total = pkg.endings.length;
  const counts = pkg.endings.some(({ id }) => id === ending?.id);
  const tag = ending ? endingTag(ending, labels) : "";
  const foundLine =
    total <= 1 ? words("foundOnly") : words(found.length >= total ? "foundAll" : "foundSome", { found: found.length, total });

  const [buttons, setButtons] = useState<HostButtons>({});
  const whole = useWholeScreen();
  useEffect(() => {
    if (host || !whole) return;
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "f" || event.metaKey || event.ctrlKey || event.altKey || event.repeat || isTypingTarget(event.target))
        return;
      whole.turn();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [host, whole]);
  const seat = useRef<HostSeat | null>(null);
  if (handle)
    seat.current = {
      handle,
      started,
      kept: place !== null,
      captions: hasCaptions ? captionsOn : null,
      cues,
      door,
      begin: (at) => {
        if (at === null) return place ? goOn() : start();
        const to = stillThere(pkg.story, at, handed);
        if (to === "beginning" && phase === "idle") return start();
        setStarted(true);
        if (to === "beginning") handle.restart();
        else handle.seek(to);
      },
      showCaptions: chooseCaptions,
      showButtons: setButtons,
    };
  const [hears] = useState(() => new Set<() => void>());
  const held = useMemo(
    () =>
      host && handle
        ? hostPlayer(
            () => seat.current!,
            (changed) => (hears.add(changed), () => void hears.delete(changed)),
          )
        : null,
    [host, handle, hears],
  );
  useLayoutEffect(() => {
    if (!held) return;
    Object.assign(window, { pominisPlayer: held });
    return () => void Reflect.deleteProperty(window, "pominisPlayer");
  }, [held]);
  const now = held && JSON.stringify(held.now());
  useEffect(() => {
    if (now) for (const changed of [...hears]) changed();
  }, [now, hears]);

  /** After a setback the way back to the choice comes first; else the next episode, the way to an ending nobody here has seen, or watching again. */
  const first = backTo && ending?.setback ? "back" : nextUrl ? "next" : door ? "door" : "again";
  const again = (
    <button
      key="again"
      ref={first === "back" || first === "door" ? undefined : endButton}
      type="button"
      className={first === "again" ? "pw-button pw-button-primary" : "pw-button"}
      onClick={() => handle?.restart()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5V1.5L7 6.5l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z" fill="currentColor" />
      </svg>
      {words(read ? "readAgain" : "watchAgain")}
    </button>
  );
  const back = backTo ? (
    <button
      key="back"
      ref={first === "back" ? endButton : undefined}
      type="button"
      className={first === "back" ? "pw-button pw-button-primary" : "pw-button"}
      onClick={() => handle?.seek({ choice: backTo, secondsBefore: 3 })}
    >
      {words("backToChoice")}
    </button>
  ) : null;

  const onward =
    door && !ending?.setback ? (
      <button
        key="door"
        ref={first === "door" ? endButton : undefined}
        type="button"
        className={first === "door" ? "pw-button pw-button-primary pw-door" : "pw-button pw-door"}
        onClick={() => handle?.seek(door.start)}
      >
        <small>{labels.door}</small>
        <span dir="auto">{phrases(door.words)}</span>
      </button>
    ) : null;

  return (
    <main
      className="pw-app"
      {...writing(lang)}
      data-started={started ? "true" : "false"}
      data-host={host ? "true" : undefined}
      data-aspect={pkg.aspect}
      data-words={read ? "true" : undefined}
      style={{ "--psp-hue": hueOf(pickText(episode.title, pkg.language)) } as CSSProperties}
      data-buttons={places.inside && (hasMap || hasCaptions) ? (hasMap && hasCaptions ? "2" : "1") : undefined}
    >
      <div className="pw-area" ref={viewport.ref}>
        {/* Beside a picture that does not fill the page: the cover, dark and out of focus, always the same. */}
        {pkg.coverUrl && !layout.full && !host ? (
          <img className="pw-cover-backdrop pw-play-backdrop" src={pkg.coverUrl} alt="" aria-hidden="true" />
        ) : null}
        {/* Behind the cover the player can be neither focused nor read out: the cover's button is the way in. */}
        <div
          className="pw-player-slot"
          inert={!started || map.open || talking}
          aria-hidden={started && !map.open && !talking ? undefined : true}
        >
          <StoryPlayer
            ref={setHandle}
            story={story}
            clips={pkg.clips}
            pictures={pkg.pictures}
            music={pkg.music}
            sounds={pkg.sounds}
            voices={pkg.voices}
            spoken={pkg.spoken}
            speeds={!host}
            auto={auto}
            onAuto={(on) => rememberAuto(storage(), on)}
            volume={volume}
            onVolume={(to) => rememberVolume(storage(), to)}
            autoInBar={autoInBar}
            explored={map.exploration}
            notes={notes}
            readSound={readSound}
            sizes={sizes}
            language={lang}
            handed={handed}
            captions={captionsOn ? cues : null}
            captionLanguage={language ?? pkg.language}
            labels={labels}
            autoPlay={false}
            covered
            onOpen={host ? buttons.open : undefined}
            warmStart={!place}
            byPage={host}
            keyboard={!started || map.open || talking ? "off" : host ? "page" : "whole"}
            bar={started && !map.open && !talking}
            captionsOn={host && hasCaptions ? captionsOn : null}
            onCaptions={() => (languages.length > 1 ? setListed(!listed) : chooseCaptions(!captionsOn))}
            wide={host ? buttons.wide : undefined}
            full={host ? buttons.full : whole}
            talk={host ? buttons.talk : undefined}
            onEvent={onEvent}
            className="pw-player"
          />
        </div>
        {rotate && started && !host && viewport.width > 0 ? (
          <RotateHint text={words("rotate")} style={{ top: `${layout.top + layout.height + 14}px` }} />
        ) : null}
        {hasMap && started && !host && !ending && !map.open && viewport.width > 0 ? (
          <button type="button" className="pw-cc pw-map" style={places.map} aria-label={mapName} title={mapName} onClick={map.show}>
            <MapIcon />
          </button>
        ) : null}
        {hasCaptions && started && !host && !ending && !map.open && viewport.width > 0 ? (
          <CaptionsControl
            place={places.captions}
            right={viewport.width}
            languages={languages}
            current={captionsOn ? language : null}
            words={words}
            onChoose={chooseCaptions}
          />
        ) : null}
        {listed && started && !ending && !map.open ? (
          <CaptionsList
            style={{ bottom: "64px", right: "12px" }}
            button={() => document.querySelector(".psp-buttons [data-captions]")}
            languages={languages}
            current={captionsOn ? language : null}
            words={words}
            onChoose={chooseCaptions}
            onClose={() => setListed(false)}
          />
        ) : null}
        {ending && !host && pkg.coverUrl && snapshot?.playback.screen?.kind === "clip" ? (
          <img className="pw-cover-backdrop pw-end-backdrop" src={pkg.coverUrl} alt="" aria-hidden="true" />
        ) : null}
        {ending && !host ? (
          <section className="pw-end" role="dialog" aria-modal="false" aria-labelledby="pw-end-title" inert={map.open || talking}>
            <div className="pw-end-body">
              {ending.title === tag ? null : <span className="pw-end-tag">{tag}</span>}
              <h2 id="pw-end-title" className="pw-end-title" dir="auto">
                {phrases(ending.title)}
              </h2>
              {ending.summary ? (
                <p className="pw-end-text" dir="auto">
                  {phrases(ending.summary)}
                </p>
              ) : null}
              <div className="psp-end-rest">
                <div>
                  {ending.author ? (
                    <p className="pw-end-by" dir="auto">
                      {words("endingBy", { name: ending.author })}
                    </p>
                  ) : null}
                  <Remarks {...after!} onOpen={openTalk} />
                  {counts ? <p className="pw-found">{foundLine}</p> : null}
                  {counts && total > 1 && total <= 8 ? (
                    <ul className="pw-endings" aria-label={words("endingsList")}>
                      {endingList(pkg.endings, found).map((item) => (
                        <li
                          key={item.id}
                          data-found={item.title === null ? "false" : "true"}
                          data-current={item.id === ending.id ? "true" : undefined}
                        >
                          <span className="pw-dot" aria-hidden="true" />
                          <span dir="auto" aria-hidden={item.title === null ? "true" : undefined}>
                            {item.title ?? "?"}
                          </span>
                          <span className="pw-visually-hidden">{words(item.title === null ? "notFound" : "found")}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="pw-end-actions">
                    {nextUrl ? (
                      <a className="pw-button pw-button-primary" href={nextUrl}>
                        {words("nextEpisode")}
                      </a>
                    ) : null}
                    {ending.setback ? [back, again] : onward ? [onward, again] : [again, back]}
                    {maker.url && !ending.setback ? (
                      <button type="button" className="pw-button" onClick={() => void sendOn(ending.id)}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            d="M12 2.5 7.5 7l1.4 1.4L11 6.3V15h2V6.3l2.1 2.1L16.5 7zM5 10v11h14V10h-3v2h1v7H7v-7h1v-2z"
                            fill="currentColor"
                          />
                        </svg>
                        <span role="status">{words(sent === "copied" ? "sendDone" : sent === "failed" ? "sendFailed" : "send")}</span>
                      </button>
                    ) : null}
                    {hasMap ? (
                      <button type="button" className="pw-button" onClick={map.show}>
                        <MapIcon />
                        {mapName}
                      </button>
                    ) : null}
                  </div>
                  {open && !ending.setback ? (
                    <p className="pw-own">
                      <bdi>{words("yourEnding")}</bdi>
                      {leads ? (
                        <a href={maker.url} target="_blank" rel="noopener noreferrer" dir="ltr">
                          {shownAddress(maker.url)}
                        </a>
                      ) : (
                        <>
                          {" · "}
                          <bdi>{STUDIO}</bdi>
                        </>
                      )}
                    </p>
                  ) : null}
                  {hasAfter(ending) && remarkThatTalks(ending) < 0 ? <AfterEntry {...after!} onOpen={openTalk} /> : null}
                  {maker.url || by || ai || changed.length || tool ? (
                    <div className="pw-credits">
                      {maker.url && !(open && leads && !ending.setback) ? (
                        <a href={maker.url} target="_blank" rel="noopener noreferrer" dir="auto">
                          {homeLine(shownAddress(maker.url))}
                        </a>
                      ) : null}
                      {by || ai ? (
                        <p dir="auto">
                          {by && maker.home ? (
                            <a href={maker.home} target="_blank" rel="noopener noreferrer">
                              {by}
                            </a>
                          ) : (
                            by
                          )}
                          {by && ai ? " · " : ""}
                          {ai}
                        </p>
                      ) : null}
                      {changed.map((line) => (
                        <p key={line} dir="auto">
                          {phrases(line)}
                        </p>
                      ))}
                      {tool ? (
                        <p dir="auto">
                          {credits?.tool?.url ? (
                            <a href={credits.tool.url} target="_blank" rel="noopener noreferrer">
                              {tool}
                            </a>
                          ) : (
                            tool
                          )}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {credits?.sources?.length ? (
                    <details className="pw-sources">
                      <summary>{words("sources")}</summary>
                      <ul>
                        {credits.sources.map((one, at) => (
                          <li key={at}>
                            <b dir="auto">{say(one.name)}</b>
                            <span>{[one.by, one.license].filter(Boolean).join(" · ")}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        ) : null}
        {talking && after ? (
          <AfterSheet
            {...after}
            onReply={(id) => handle?.reply(id)}
            onNext={() => {
              handle?.next();
              if (!handle?.getSnapshot().playback.ending?.after) setTalking(false);
            }}
            onClose={() => setTalking(false)}
          />
        ) : null}
        {map.open && snapshot ? (
          <StoryMap
            story={pkg.story}
            language={lang}
            exploration={map.exploration}
            log={snapshot.playback.log}
            here={map.here}
            endings={map.endings}
            labels={labels}
            onGo={map.go}
            onClose={map.close}
          />
        ) : null}
        {!started ? (
          <section
            className="pw-cover"
            data-text={layout.textBelow ? "below" : "over"}
            data-words={read && !pkg.coverUrl ? "true" : undefined}
            aria-labelledby={host ? undefined : "pw-cover-title"}
          >
            {/* the page around has a picture of its own there: this one would only take the line from the first clip */}
            {pkg.coverUrl && !host ? <img className="pw-cover-backdrop" src={pkg.coverUrl} alt="" aria-hidden="true" /> : null}
            <div
              className="pw-cover-frame"
              style={{ left: `${layout.left}px`, top: `${layout.top}px`, width: `${layout.width}px`, height: `${layout.height}px` }}
            >
              {pkg.coverUrl && !host ? <img src={pkg.coverUrl} alt="" /> : null}
            </div>
            {host ? null : (
              <div
                className="pw-cover-info"
                style={
                  layout.textBelow
                    ? { top: `${layout.top + layout.height}px`, left: 0, right: 0, bottom: 0 }
                    : { left: `${layout.left}px`, top: `${layout.top}px`, width: `${layout.width}px`, height: `${layout.height}px` }
                }
              >
                <div className="pw-cover-text">
                  {genre ? (
                    <span className="pw-cover-tag" dir="auto">
                      {genre}
                    </span>
                  ) : null}
                  <h1 id="pw-cover-title" className="pw-cover-title" dir="auto">
                    {phrases(mainTitle)}
                  </h1>
                  <p className="pw-cover-episode" dir="auto">
                    {[
                      episode.number === undefined ? "" : words("episodeNumber", { n: episode.number }),
                      ownTitle === mainTitle ? "" : ownTitle,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {synopsis ? (
                    <p className="pw-cover-synopsis" dir="auto">
                      {phrases(synopsis)}
                    </p>
                  ) : null}
                  {facts.length ? (
                    <p className="pw-cover-facts" dir="auto">
                      {facts.join(" · ")}
                    </p>
                  ) : null}
                  {by || ai ? (
                    <p className="pw-cover-facts" data-by="" dir="auto">
                      {[by, ai].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  {changed.map((line) => (
                    <p key={line} className="pw-cover-facts" data-changed="" dir="auto">
                      {phrases(line)}
                    </p>
                  ))}
                  <div className="pw-starts">
                    <button type="button" className="pw-button pw-button-primary pw-start" onClick={startRef.current}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"
                          fill="currentColor"
                        />
                      </svg>
                      {words(place ? "goOn" : read ? "startReading" : "start")}
                    </button>
                    {place ? (
                      <button type="button" className="pw-button pw-start-again" onClick={start}>
                        {words("fromStart")}
                      </button>
                    ) : null}
                  </div>
                  {leftAt ? (
                    <p className="pw-cover-facts" dir="auto">
                      {words("leftAt", { scene: leftAt })}
                    </p>
                  ) : null}
                  {rotate ? <RotateHint text={words("rotate")} /> : null}
                </div>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}

/** The languages of the captions, each by its own name, and "off". A tap elsewhere only closes the list, unless it is on a button (an option of the open choice), which still counts. */
function CaptionsList({
  style,
  button,
  byKeyboard = false,
  languages,
  current,
  words,
  onChoose,
  onClose,
}: {
  style: CSSProperties;
  /** What opened it: a tap there is not one beside the list. */
  button(): Element | null;
  byKeyboard?: boolean;
  languages: readonly string[];
  /** The language shown; null while captions are off. */
  current: string | null;
  words: Words;
  onChoose(on: boolean, language?: string): void;
  onClose(): void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const latest = useRef({ button, onClose });
  latest.current = { button, onClose };
  useEffect(() => {
    if (byKeyboard) list.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    const down = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || latest.current.button()?.contains(target) || list.current?.contains(target)) return;
      latest.current.onClose();
      if (target.closest("button")) return;
      const swallow = (click: Event) => click.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 700);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      latest.current.onClose();
      (latest.current.button() as HTMLElement | null)?.focus({ preventScroll: true });
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (language: string | null) => {
    if (language === null) onChoose(false);
    else onChoose(true, language);
    onClose();
    if (byKeyboard) (button() as HTMLElement | null)?.focus({ preventScroll: true });
  };
  return (
    <div
      ref={list}
      className="pw-cc-list"
      role="menu"
      aria-label={words("captions")}
      style={style}
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
        const at = rows.indexOf(document.activeElement as HTMLButtonElement);
        rows[(at + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length]?.focus();
      }}
    >
      {languages.map((tag) => (
        <button key={tag} type="button" role="menuitemradio" aria-checked={tag === current} lang={tag} onClick={() => choose(tag)}>
          {ownName(tag, languages)}
        </button>
      ))}
      <button type="button" role="menuitemradio" aria-checked={current === null} onClick={() => choose(null)}>
        {words("captionsOff")}
      </button>
    </div>
  );
}

/**
 * The CC button: turns captions on and off; in an episode with several caption
 * languages it opens the list above instead. The episode plays on meanwhile.
 */
function CaptionsControl({
  place,
  right,
  languages,
  current,
  words,
  onChoose,
}: {
  place: { left: number; top: number };
  /** Width of the page area, for a list that ends at the button's right edge. */
  right: number;
  languages: readonly string[];
  /** The language shown; null while captions are off. */
  current: string | null;
  words: Words;
  onChoose(on: boolean, language?: string): void;
}) {
  const several = languages.length > 1;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [byKeyboard, setByKeyboard] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="pw-cc"
        style={place}
        aria-label={words("captions")}
        aria-pressed={several ? undefined : current !== null}
        aria-haspopup={several ? "menu" : undefined}
        aria-expanded={several ? open : undefined}
        data-on={current !== null ? "true" : "false"}
        title={words(several ? "captions" : current !== null ? "captionsHide" : "captionsShow")}
        onClick={(event) => {
          setByKeyboard(event.detail === 0);
          if (several) setOpen(!open);
          else onChoose(current === null);
          // a tap or click gives the keys (1-4, Space) back to the player; a keyboard user stays on the button
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        <CaptionsIcon on={current !== null} />
      </button>
      {open ? (
        <CaptionsList
          style={{ top: `${place.top + CC_SIZE + 2}px`, right: `${Math.max(8, right - place.left - CC_SIZE)}px` }}
          button={() => button.current}
          byKeyboard={byKeyboard}
          languages={languages}
          current={current}
          words={words}
          onChoose={onChoose}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function CaptionsIcon({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M10.6 10.3a2.4 2.4 0 1 0 0 3.4M17.4 10.3a2.4 2.4 0 1 0 0 3.4" />
      {on ? null : <path d="M4 21 20 3" />}
    </svg>
  );
}

function RotateHint({ text, style }: { text: string; style?: CSSProperties }) {
  return (
    <p className="pw-rotate" style={style} data-floating={style ? "true" : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M16.5 1.5h-9A2.5 2.5 0 0 0 5 4v16a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 20V4a2.5 2.5 0 0 0-2.5-2.5zM17 19H7V5h10v14zM2 13a7 7 0 0 1 3-5.7V9.6A5 5 0 0 0 4 13H2zm20 0h-2a5 5 0 0 0-1-3.4V7.3a7 7 0 0 1 3 5.7z"
          fill="currentColor"
        />
      </svg>
      <span>{text}</span>
    </p>
  );
}
