/** The files of a story for play-test: which ones it needs, and what the player gets once their addresses are known (../usePlaytestClips.ts). */
import { voiceLines, type ClipMap, type SceneNode, type Story } from "../core/index.ts";
import type { ScenePicture, SceneSound } from "../core/playback.ts";
import { asNow } from "../host/project.ts";
import { withArea } from "../player/area.ts";
import { clipOf, validatorClip, type ProjectIndex, type ProjectMedia, type SceneClip } from "./clips.ts";

/** Which files the scenes need: [scene or name of music, asset]. */
export function wantedFiles(scenes: Record<string, SceneClip> | null, media: ProjectMedia | null): [string, string][] {
  const found: [string, string | null | undefined][] = [
    ...Object.entries(scenes ?? {}).map(([node, { clip }]): [string, string | undefined] => [node, clip?.asset]),
    ...Object.entries(media?.pictures ?? {}).flatMap(([node, list]) =>
      list.flatMap(({ asset, video }): [string, string | null | undefined][] => [
        [node, video?.asset],
        [node, asset],
      ]),
    ),
    ...Object.entries(media?.sounds ?? {}).flatMap(([node, list]) => list.map(({ asset }): [string, string | null] => [node, asset])),
    ...Object.entries(media?.voices ?? {}).flatMap(([node, languages]) =>
      Object.values(languages).flatMap((lines) => Object.values(lines).map(({ asset }): [string, string | null] => [node, asset])),
    ),
    ...Object.entries(media?.music ?? {}).map(([name, { asset }]): [string, string | null] => [name, asset]),
  ];
  return found.filter((entry): entry is [string, string] => Boolean(entry[1]));
}

/** What was asked for, and what of it is not there. */
export interface Opened {
  base: string;
  known: ReadonlySet<string>;
  missing: ReadonlySet<string>;
}
/** Where the player reads a file, as it is now; null: it is not there. */
export const addressesOf = (opened: Opened | null, index: ProjectIndex | null) => (asset: string | null | undefined) =>
  asset && opened?.known.has(asset) && !opened.missing.has(asset) ? asNow(opened.base + asset, index?.assets.get(asset)?.version) : null;

const each = <T, U>(map: Record<string, T> | undefined, change: (value: T, key: string) => U) =>
  Object.fromEntries(Object.entries(map ?? {}).map(([key, value]) => [key, change(value, key)]));

/** What the player gets. `address`: of a file that is there, else null. */
export function playtestMedia(
  story: Story,
  scenes: Record<string, SceneClip> | null,
  media: ProjectMedia | null,
  address: (asset: string | null | undefined) => string | null,
  gone: string,
) {
  const clips: ClipMap = {};
  for (const [node, { clip }] of Object.entries(scenes ?? {}))
    if (clip) clips[node] = { ...validatorClip(clip), url: address(clip.asset) ?? gone };
  // a picture that is still being drawn is left out: the one before it stands on, and a scene whose first one is not there is read
  const pictures = each(media?.pictures, (list, node) =>
    (list[0]?.waiting ? [] : list.map((one, index) => ({ ...one, index })).filter(({ waiting }) => !waiting)).map(
      ({ asset, from, at, area, video, index }): ScenePicture => {
        const { dissolve, alt } = clipOf(story, node).pictures?.[index] ?? {};
        const film = address(video?.asset);
        const still = asset === video?.asset ? null : address(asset); // a picture that moves begins as itself
        return {
          url: still ? withArea(still, area) : "about:blank",
          ...(film && { video: film }),
          from,
          at,
          dissolve,
          alt,
          ...(film && asset === video?.asset && video?.seconds ? { stays: video.seconds } : {}),
        };
      },
    ),
  );
  const sounds = each(media?.sounds, (list, node) =>
    list.flatMap(({ asset, seconds }, index): SceneSound[] => {
      const { from, at, loop } = clipOf(story, node).sounds?.[index] ?? {};
      const url = address(asset);
      return url ? [{ url, from, at, ...(loop && seconds ? { loop, seconds } : {}) }] : [];
    }),
  );
  const voices = each(media?.voices, (languages, node) =>
    each(languages, (lines, language) =>
      voiceLines((story.nodes[node] as SceneNode | undefined)?.text, story.languages.default, language).map((line) =>
        address(Object.hasOwn(lines, line) ? lines[line].asset : null),
      ),
    ),
  );
  const music = Object.fromEntries(
    Object.entries(media?.music ?? {}).flatMap(([name, { asset, seconds }]) =>
      address(asset) && seconds ? [[name, { url: address(asset)!, seconds }]] : [],
    ),
  );
  return { clips, pictures, sounds, voices, music };
}
