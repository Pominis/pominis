import { createContext, useContext, useEffect, useState, type CSSProperties } from "react";
import { useInViewport } from "./host.ts";
import { partOf, withArea } from "./player/area.ts";

/**
 * Pictures of clips and shots. Asset routes need the app's request header, so
 * an `<img src>` cannot point at them: small pictures come as blob URLs,
 * provided by the Story page through this context (scenePictures.ts).
 */
export interface StoryMedia {
  /** Blob URL of an asset's picture (a video's first frame, or a later one when that is black: scenePictures.ts). */
  thumbnail(assetId: string, signal: AbortSignal): Promise<string>;
  /** The picture itself, as large as it is; null for a video. */
  whole(assetId: string): string | null;
  /** Where a video is played from; null: it is none. */
  film(assetId: string): string | null;
}

export const StoryMediaContext = createContext<StoryMedia | null>(null);

type ThumbState = { asset: string; url: string | null; failed: boolean };

/** The thumbnail of an asset; null while loading and when it cannot be read (the caller draws a plain tile then). */
export function useThumbnail(asset: string | null): string | null {
  const media = useContext(StoryMediaContext);
  const [state, setState] = useState<ThumbState | null>(null);
  useEffect(() => {
    if (!asset || !media) return;
    const controller = new AbortController();
    setState((current) => (current?.asset === asset ? current : { asset, url: null, failed: false }));
    media
      .thumbnail(asset, controller.signal)
      .then((url) => {
        if (!controller.signal.aborted) setState({ asset, url, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ asset, url: null, failed: true });
      });
    return () => controller.abort();
  }, [asset, media]);
  return state && state.asset === asset && !state.failed ? state.url : null;
}

/** So long nobody notices that a small picture is still being made. */
const SOON_MS = 200;
/**
 * One picture, read when its place comes near what is on screen and drawn once it is there; a failed load leaves the plain tile (never a broken image). The
 * small ones are made by the server, a few at a time, and with a scene's films lying on the board many wait at once: until its turn has come the picture
 * itself stands there, as a film has its cover, and nothing is black.
 */
export function Thumb({
  asset,
  className = "",
  area,
  near: face,
  now = false,
}: {
  asset: string | null;
  className?: string;
  /** Only this part of it. */ area?: readonly number[];
  /** The same said another way: a face on a sheet. */ near?: CSSProperties;
  /** It is read at once: one of the few on the map, which are what one came to see. */ now?: boolean;
}) {
  const [place, near] = useInViewport<HTMLElement>();
  const [wanted, setWanted] = useState(now || near);
  if (near && !wanted) setWanted(true);
  const url = useThumbnail(wanted ? asset : null);
  const media = useContext(StoryMediaContext);
  const [broken, setBroken] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const show = url !== null && broken !== url;
  const [late, setLate] = useState<string | null>(null);
  const waits = show && loaded !== url;
  useEffect(() => {
    if (!waits) return;
    const soon = window.setTimeout(() => setLate(url), SOON_MS);
    return () => window.clearTimeout(soon);
  }, [waits, url]);
  const whole = waits && late === url && asset ? media?.whole(asset) ?? null : null;
  const part = face ?? (area && partOf(withArea("", area)));
  return (
    <i ref={place} className={`ps-thumb${show ? " has-picture" : ""}${className ? ` ${className}` : ""}`}>
      {show && (
        <img
          src={url}
          fetchPriority="high"
          decoding="async"
          style={part}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(url)}
          onError={() => setBroken(url)}
        />
      )}
      {whole && <img src={whole} decoding="async" style={part} alt="" draggable={false} data-whole="" />}
    </i>
  );
}
