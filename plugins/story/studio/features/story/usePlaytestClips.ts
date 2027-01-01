/**
 * Clips, pictures, voices and music for play-test, as addresses the browser fetches itself. The
 * player shows the first scene at once and loads only what comes next, as it does with a published episode; no file is read into
 * memory before somebody comes to it.
 *
 * - One request opens the files of the story and says which are missing. Those are named under the phone, with "try again".
 * - A clip that is missing gets an address of nothing, so the player shows its "didn't load" card when it reaches that scene, and
 *   everything else plays. "Try again" asks once more; the address is a new one either way, so the player sees a change.
 * - An address says which state of the file it is: one that was asked for while it was still being written is asked for again once it is whole. The player
 *   starts a line again when something of its story changes, so what is new waits for the next scene (src/held.ts).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClipMap, Story } from "./core/index.ts";
import type { ScenePicture, SceneSound } from "./core/playback.ts";
import { errorMessage, json, request } from "./host.ts";
import type { ProjectIndex, ProjectMedia, SceneClip } from "./model/clips.ts";
import { addressesOf, playtestMedia, wantedFiles, type Opened } from "./model/playtestFiles.ts";
import type { Track } from "./player/music.ts";

export interface FailedClip {
  node: string;
  message: string;
  retrying: boolean;
}

export interface PlaytestClips {
  /** The files are open (or it is known that they are not): the player can begin. */
  settled: boolean;
  /** For StoryPlayer: scenes with a clip and its address. */
  clips: ClipMap;
  /** The same for scenes told in pictures (a picture that is missing is a black one), their sounds and voices, and the music. */
  pictures: Record<string, ScenePicture[]>;
  sounds: Record<string, SceneSound[]>;
  voices: Record<string, Record<string, (string | null)[]>>;
  music: Record<string, Track>;
  /** Scenes (and names of music) of which a file is missing. */
  failed: FailedClip[];
  /** Asks for the scene's files again; true when one was missing (the player then waits for the new address). */
  retry(node: string): boolean;
}

interface Asked extends Opened {
  message: string;
  round: number;
}

/** Sounds are read by the page and not by an element: with what the browser knows of whoever is signed in. */
export async function readSound(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) throw new Error(String(response.status));
  return response.arrayBuffer();
}

export function usePlaytestClips(
  projectId: string,
  story: Story,
  scenes: Record<string, SceneClip> | null,
  media: ProjectMedia | null,
  index: ProjectIndex | null,
): PlaytestClips {
  const wanted = useMemo(() => wantedFiles(scenes, media), [scenes, media]);
  const assets = useMemo(() => [...new Set(wanted.map(([, asset]) => asset))].sort().join(" "), [wanted]);
  const [opened, setOpened] = useState<Asked | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const list = assets ? assets.split(" ") : [];
    const done = (base: string, missing: readonly string[], message = "") => {
      if (!controller.signal.aborted) setOpened({ base, known: new Set(list), missing: new Set(missing), message, round });
    };
    if (!list.length) done("", []);
    else
      request<{ base: string; missing: string[] }>(`/creation/projects/${projectId}/story/files`, {
        ...json("POST", { assets: list }),
        signal: controller.signal,
      }).then(
        ({ base, missing }) => done(base, missing),
        (error: unknown) => done("", list, errorMessage(error)),
      );
    return () => controller.abort();
  }, [projectId, assets, round]);

  const result = useMemo(
    () => playtestMedia(story, scenes, media, addressesOf(opened, index), `data:video/mp4,gone-${opened?.round ?? 0}`),
    [story, scenes, media, opened, index],
  );
  const lacking = useMemo(() => new Set(wanted.flatMap(([node, asset]) => (opened?.missing.has(asset) ? [node] : []))), [wanted, opened]);
  const failed = useMemo(
    () => [...lacking].map((node): FailedClip => ({ node, message: opened?.message ?? "", retrying: opened?.round !== round })),
    [lacking, opened, round],
  );
  const retry = useCallback(
    (node: string) => {
      if (!lacking.has(node)) return false;
      setRound((value) => value + 1);
      return true;
    },
    [lacking],
  );
  return { ...result, settled: opened !== null, failed, retry };
}
