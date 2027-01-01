/**
 * The pictures of the Story page: small ones, which the server makes once and keeps with the story.
 * Of a video it is the first frame, or a later one when that is black; the video itself is not read. Without FFmpeg, and from an
 * older server, the project client's thumbnail comes in its place.
 */
import { useEffect, useState } from "react";
import { creationClient } from "./host.ts";
import { useThumbnail, type StoryMedia } from "./StoryMedia.tsx";

export function scenePictures(projectId: string): StoryMedia {
  const chosen = new Map<string, Promise<string>>();
  return {
    thumbnail: (asset) => {
      let pending = chosen.get(asset);
      if (!pending) {
        pending = creationClient(projectId).thumbnailUrl(asset);
        chosen.set(asset, pending);
        pending.catch(() => chosen.delete(asset));
      }
      return pending;
    },
    whole: (asset) => creationClient(projectId).wholeUrl(asset),
    film: (asset) => creationClient(projectId).filmUrl(asset),
  };
}

/** The last picture of a video; until the server has made it, its small first one, `soft`, so that nobody takes it for the last. Null without a video. */
export function useLastFrame(projectId: string, asset: string | null): { url: string; soft: boolean } | null {
  const first = useThumbnail(asset);
  const [last, setLast] = useState<{ asset: string; url: string } | null>(null);
  useEffect(() => {
    if (!asset) return;
    const url: string | null = creationClient(projectId).lastFrameUrl(asset);
    if (!url) return; // the first one stays
    let gone = false;
    const picture = new Image();
    picture.onload = () => gone || setLast({ asset, url });
    picture.src = url;
    return () => {
      gone = true;
      setLast(null);
    };
  }, [projectId, asset]);
  if (last && last.asset === asset) return { url: last.url, soft: false };
  return first ? { url: first, soft: true } : null;
}
