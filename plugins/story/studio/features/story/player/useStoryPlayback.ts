/**
 * React binding of PlayerController: one controller per mounted player, its
 * snapshot through useSyncExternalStore, props forwarded as they change.
 * StoryPlayer uses it; a host that draws its own chrome around the player
 * (the play-test page) reaches the same controller through StoryPlayer's ref.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PlayerController, type PlayerListener, type PlayerInput, type PlayerSnapshot, type Scheduler } from "./controller.ts";
import { MusicPlayer } from "./music.ts";
import type { ClipSizes, MediaElementLike } from "./videoPool.ts";

export interface StoryPlaybackOptions extends PlayerInput {
  speed?: number;
  autoPlay?: boolean;
  /** Viewer mute (a host's mute button). */
  muted?: boolean;
  /** How loud from the start, 0 to 1 (read once). */
  volume?: number;
  onEvent?: PlayerListener;
  /** See PlayerControllerOptions.retryClip. */
  onRetryClip?: (node: string) => boolean;
  /** See PlayerControllerOptions.warmStart (read once, when the player is created). */
  warmStart?: boolean;
  /** The same of `byPage`. */
  byPage?: boolean;
  /** Tests and special hosts only. */
  scheduler?: Scheduler;
  createVideo?: () => MediaElementLike;
  /** Lines and cards go on by themselves from the start (read once). */
  auto?: boolean;
  /** Reads a sound file; default: fetches it. */
  readSound?: (url: string) => Promise<ArrayBuffer>;
  /** See PlayerControllerOptions.sizes (read once). */
  sizes?: ClipSizes | null;
}

export function useStoryPlayback(options: StoryPlaybackOptions): { controller: PlayerController; snapshot: PlayerSnapshot } {
  const {
    story,
    clips,
    pictures,
    music,
    sounds,
    voices,
    problems,
    start,
    forcedRoute,
    language,
    handed,
    speed = 1,
    autoPlay = true,
    muted = false,
  } = options;
  const onEvent = useRef(options.onEvent);
  const onRetryClip = useRef(options.onRetryClip);
  useEffect(() => {
    onEvent.current = options.onEvent;
    onRetryClip.current = options.onRetryClip;
  });
  const [controller] = useState(
    () =>
      new PlayerController(
        { story, clips, pictures, music, sounds, voices, problems, start, forcedRoute, language, handed },
        {
          scheduler: options.scheduler,
          createVideo: options.createVideo,
          autoPlay,
          speed,
          muted,
          volume: options.volume,
          auto: options.auto,
          createMusic: () => new MusicPlayer(options.readSound),
          warmStart: options.warmStart,
          byPage: options.byPage,
          tellsPictures: true,
          sizes: options.sizes,
          onEvent: (event, playback) => onEvent.current?.(event, playback),
          retryClip: (node) => onRetryClip.current?.(node) ?? false,
        },
      ),
  );
  const startKey = JSON.stringify(start ?? "beginning");
  useEffect(() => {
    controller.update({ story, clips, pictures, music, sounds, voices, problems, start, forcedRoute, language, handed });
    // `start` is compared by value (startKey): hosts often pass a fresh object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, story, clips, pictures, music, sounds, voices, problems, startKey, forcedRoute, language, handed]);
  useEffect(() => controller.setAutoPlay(autoPlay), [controller, autoPlay]);
  useEffect(() => controller.setSpeed(speed), [controller, speed]);
  useEffect(() => controller.setMuted(muted), [controller, muted]);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { controller, snapshot };
}
