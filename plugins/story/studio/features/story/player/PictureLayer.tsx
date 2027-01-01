import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ScenePicture, ShownPicture } from "../core/playback.ts";
import { partOf } from "./area.ts";
import { IN_HAND, inHand } from "./videoPool.ts";

interface Shown {
  /** The picture, and the video when it moves: the same ones again are the same elements. */
  key: string;
  url: string;
  video?: string;
  turn?: number;
  alt: string;
  /** It could not be loaded: the lines go on over black. */
  missing: boolean;
  /** It comes over the one before, and not with a cut. */
  dissolve: boolean;
  /** How it moves; after a cut otherwise than the one before. */
  move: number;
}

/** A still picture lives: it is pushed in, drifts, or is pulled out, by about 2 % of its width a second (story-player.css; not for people who ask for less motion). */
const MOVES = ["in", "drift", "out"] as const;
/** A video shows its first frame about so many seconds after it was told to play, and somebody may be speaking in it: it begins that much later in the clip, so that lips and voice agree. */
const LATE = 0.05;
/** A picture that comes over another one covers it after this long (`psp-fade-in`). */
const DISSOLVED_MS = 450;
/** A film that has said nothing for so long keeps nobody waiting. */
const SILENT_MS = 4000;

const keyOf = ({ url, video }: { url: string; video?: string }) => (video ? `${video} ${url}` : url);

export interface PictureLayerProps {
  /** Null while a clip or a card is on screen: then only what comes next is loaded. */
  picture: ShownPicture | null;
  /** The next picture that moves. */
  next: ScenePicture | null;
  /** The story goes on: not paused, and nothing covers it. */
  running: boolean;
  /** The voice of the line is on its way. */
  voiceComes: boolean;
  rate: number;
  /** For people who ask for less motion a moving picture is its first frame. */
  still: boolean;
  /** Which file of a moving picture is fetched, asked once for each (sizes.ts). */
  fileOf?: (video: string) => string;
  /** The picture is there. */
  onShows(): void;
  /** So it is, and its film runs and is fetched: others may come. */
  onStands(url: string): void;
}

/**
 * The picture of a scene told in pictures. A new one is shown when it is there, with a cut, or over the one before
 * (`dissolve`); until then that one stays. Two photographs of the same framing are one picture that changes, so the
 * second goes on with the move of the first from where that one is.
 *
 * A picture that moves is its video over its first frame, so nothing is ever black: the picture stands there until the video
 * has shown a frame, and for good when it cannot be played. Telephones have few decoders, so there are never more than two
 * videos: the one on screen, and the next one or, during a dissolve, the one before.
 */
export function PictureLayer({ picture, next, running, voiceComes, rate, still, fileOf, onShows, onStands }: PictureLayerProps) {
  const [all, setShown] = useState<readonly Shown[]>([]);
  const front = useRef<HTMLImageElement>(null);
  const { url, alt = "", dissolve = false, turn } = picture ?? {};
  const video = still ? undefined : picture?.video;
  useLayoutEffect(() => {
    if (url === undefined) return setShown([]);
    let gone = false;
    const show = (missing: boolean) => {
      if (gone) return;
      setShown((before) => {
        const last = before.at(-1);
        const now = { key: keyOf({ url, video }), url, video, turn, alt, missing };
        if (last?.key === now.key) return [...before.slice(0, -1), { ...last, ...now }];
        const over = dissolve && last !== undefined && !last.missing;
        const next = { ...now, dissolve: over, move: !last ? 0 : over ? last.move : (last.move + 1) % MOVES.length };
        return over ? [last, next] : [next];
      });
    };
    const image = new Image();
    image.src = url;
    image.decode().then(
      () => show(false),
      () => show(true),
    );
    return () => {
      gone = true;
    };
  }, [url, video, turn, alt, dissolve]);
  const shown = picture ? all : [];
  const last = shown.at(-1);
  useLayoutEffect(() => {
    const old = front.current?.previousElementSibling;
    if (!last?.dissolve || !old || !front.current) return;
    const move = (element: Element) =>
      element.getAnimations?.().find((item) => "animationName" in item && item.animationName !== "psp-fade-in");
    const [from, to] = [move(old), move(front.current)];
    if (from && to) to.currentTime = from.currentTime;
  }, [last?.key, last?.dissolve]);
  const covered = shown.length > 1 && Boolean(shown[0].video || last?.video);
  useEffect(() => {
    if (!covered) return;
    const timer = setTimeout(() => setShown((before) => before.slice(-1)), DISSOLVED_MS);
    return () => clearTimeout(timer);
  }, [covered, last?.key]);

  // It is there; one that moves says so itself once its film runs, or never does.
  const there = picture !== null && last?.key === keyOf({ url: picture.url, video }) ? picture.url : null;
  const tell = useRef(onStands);
  const shows = useRef(onShows);
  useEffect(() => {
    tell.current = onStands;
    shows.current = onShows;
  });
  useEffect(() => {
    if (there === null) return;
    shows.current();
    if (!video || last?.missing) return tell.current(there);
    const timer = setTimeout(() => tell.current(there), SILENT_MS);
    return () => clearTimeout(timer);
  }, [there, video, last?.missing]);

  // What has come and is not shown yet (its first frame is still being read) stays loaded, too.
  const coming = picture?.video && last?.key !== keyOf(picture) ? picture : next;
  const ahead =
    !still && coming?.video && !covered && !shown.some((item) => item.video === coming.video) ? { ...coming, video: coming.video } : null;
  // One list, so that what was loaded ahead stays the same element when its turn comes.
  return (
    <div className="psp-pictures">
      {[
        ...shown,
        ...(ahead
          ? [{ key: keyOf(ahead), url: ahead.url, video: ahead.video, turn: undefined, alt: "", missing: false, dissolve: false, move: 0 }]
          : []),
      ].map((item) => {
        const top = item === last;
        if (item.video)
          return (
            <Moving
              key={item.key}
              url={item.missing ? null : item.url}
              video={item.video}
              alt={top ? item.alt : ""}
              dissolve={item.dissolve}
              turn={item.turn}
              run={running}
              waits={voiceComes}
              rate={rate}
              fileOf={fileOf}
              onRuns={top && there !== null ? () => tell.current(there) : undefined}
            />
          );
        return item.missing ? (
          <div
            key={item.key}
            className="psp-picture"
            role={top && item.alt ? "img" : undefined}
            aria-label={top && item.alt ? item.alt : undefined}
          />
        ) : (
          <img
            key={item.key}
            ref={top ? front : undefined}
            className="psp-picture"
            data-move={MOVES[item.move]}
            data-dissolve={item.dissolve ? "true" : undefined}
            src={item.url}
            style={partOf(item.url)}
            alt={top ? item.alt : ""}
            draggable={false}
          />
        );
      })}
    </div>
  );
}

interface MovingProps {
  /** Its first frame; null when that could not be loaded. */
  url: string | null;
  video: string;
  alt: string;
  dissolve: boolean;
  /** Its turn has come, and this one is a new number each time; undefined: it is only loaded ahead. */
  turn?: number;
  run: boolean;
  waits: boolean;
  rate: number;
  fileOf?: (video: string) => string;
  /** Its film runs, and enough of it lies ready. */
  onRuns?: () => void;
}

/** A picture that moves. The element that was loaded ahead is the one that plays when its turn comes. */
function Moving({ url, video, alt, dissolve, turn, run, waits, rate, fileOf = String, onRuns }: MovingProps) {
  const element = useRef<HTMLVideoElement>(null);
  const begun = useRef<number | undefined>(undefined);
  const choose = useRef(fileOf);
  /** The video has shown a frame. */
  const [seen, setSeen] = useState(false);
  /** It has come to its end and is still looked at, under a choice: from there it goes slowly nearer, as a picture that stands does. */
  const [over, setOver] = useState(false);
  useEffect(() => {
    const player = element.current!;
    player.muted = player.defaultMuted = true; // whatever is in the file
    player.src = choose.current(video);
    player.currentTime = LATE;
    return () => {
      // hands its decoder back at once
      player.removeAttribute("src");
      player.load();
    };
  }, [video]);
  // Its turn comes, comes again, or is over: back to the beginning, behind its first frame.
  useLayoutEffect(() => {
    const player = element.current!;
    player.pause();
    if (Math.abs(player.currentTime - LATE) > 0.01) player.currentTime = LATE;
    setSeen(false);
    setOver(false);
  }, [turn]);
  useEffect(() => {
    const player = element.current!;
    player.playbackRate = rate;
    if (turn === undefined) return;
    if (!run) return player.pause();
    if (begun.current !== turn) {
      if (waits) return; // it begins with the voice
      begun.current = turn;
    } else if (player.ended) return;
    // Refused (an iPhone that saves its battery) or not to be read: the picture stands there.
    void player.play().catch(() => undefined);
  }, [video, turn, run, waits, rate]);
  const [has, setHas] = useState(false);
  const fetched = (all = false) => {
    if (!has && element.current && (all || inHand(element.current, element.current.currentTime) >= IN_HAND)) setHas(true);
  };
  const runs = seen && has;
  const tell = useRef(onRuns);
  useEffect(() => {
    tell.current = onRuns;
  });
  useEffect(() => {
    if (runs && turn !== undefined) tell.current?.();
  }, [runs, turn]);
  const first = () => {
    const player = element.current;
    if (!player || seen) return;
    if ("requestVideoFrameCallback" in player) player.requestVideoFrameCallback(() => setSeen(true));
    else setSeen(true);
  };
  return (
    <div
      className="psp-picture"
      data-moving="true"
      data-ahead={turn === undefined ? "true" : undefined}
      data-over={over ? "true" : undefined}
      data-dissolve={dissolve ? "true" : undefined}
    >
      {url !== null && <img src={url} style={partOf(url)} alt={alt} draggable={false} />}
      <video
        ref={element}
        data-seen={seen ? "true" : undefined}
        style={partOf(url ?? "")}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={first}
        onEnded={() => setOver(true)}
        onError={() => {
          const player = element.current;
          if (player && player.src !== video && choose.current(video) !== video && player.readyState === 0) {
            // nothing came of its small file
            player.src = video;
            player.currentTime = LATE;
            if (run && turn !== undefined && begun.current === turn) void player.play().catch(() => undefined);
            return;
          }
          setSeen(false);
          onRuns?.();
        }}
        onProgress={() => fetched()}
        onTimeUpdate={() => fetched()}
        onSuspend={() => fetched(true)}
      />
    </div>
  );
}

const AT_ONCE = 3;
/** Loads pictures ahead, the nearest first, so that they stand there at once when their turn comes. None is begun while the line is wanted for what is on screen (`go`). */
export function usePreloaded(urls: readonly string[], go: boolean): void {
  const kept = useRef(new Map<string, HTMLImageElement>());
  const key = urls.join("\n");
  useEffect(() => {
    const images = kept.current;
    const wanted = key ? key.split("\n") : [];
    for (const url of [...images.keys()]) if (!wanted.includes(url)) images.delete(url);
    if (!go) return;
    let gone = false;
    const left = wanted.filter((url, at) => !images.has(url) && wanted.indexOf(url) === at);
    const next = () => {
      const url = gone ? undefined : left.shift();
      if (url === undefined) return;
      const image = new Image();
      images.set(url, image);
      image.onload = image.onerror = next;
      image.src = url;
    };
    for (let lane = 0; lane < AT_ONCE; lane += 1) next();
    return () => {
      gone = true;
    };
  }, [key, go]);
}
