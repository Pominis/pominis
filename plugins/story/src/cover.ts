/**
 * The cover of a story. One of its pictures, a moment of one of its clips (cut out here, in the tab, as large as the clip is), or a picture from
 * this computer.
 */
import { project as filmProject } from "openfilm/studio";
import { cutOf, reachable, type Story } from "ours:core";

/** A picture of the story, or a moment of a clip (`ms`) of `scene`. */
export type Front = { item: string; items?: Record<string, string>; ms?: number; scene?: string };
const MOST = 24; // moments of clips to choose from
/** The video a viewer sees in a scene. */
const clipIn = (story: Story, id: string) => cutOf(story, id)?.item ?? story.studio.clips[id]?.source?.item;

/** What there is to choose from, each once, in the order of the story, and what it opens with now. `long`: how long a file is, in ms. */
export function fronts(story: Story, long: (item: string) => number | undefined): { all: Front[]; cover: Front | null } {
  const seen = reachable(story);
  const scenes = Object.keys(story.nodes).filter((id) => seen.has(id) && story.nodes[id].kind === "scene");
  const all = new Map<string, Front>();
  for (const id of scenes)
    for (const { item, items } of story.studio.clips[id]?.pictures ?? [])
      if (!all.has(item)) all.set(item, { item, ...(items ? { items } : {}) });
  const clips = scenes.flatMap((scene) => {
    const item = clipIn(story, scene);
    const all = item ? long(item) : undefined;
    return item && all ? [{ scene, item, all }] : [];
  });
  const each = Math.min(8, Math.max(2, Math.floor(MOST / Math.max(1, clips.length))));
  const moments = clips
    .slice(0, MOST / 2)
    .flatMap(({ scene, item, all }) =>
      Array.from({ length: each }, (_, n): Front => ({ item, scene, ms: Math.round((all * (n + 0.5)) / each) })),
    );
  const own = story.studio.cover;
  const first = (id?: string): Front | undefined => {
    const clip = id ? story.studio.clips[id] : undefined;
    const video = id ? clipIn(story, id) : undefined;
    return clip?.pictures?.[0] ? { item: clip.pictures[0].item } : video ? { item: video, ms: 1000, scene: id } : undefined;
  };
  return {
    all: [...all.values(), ...moments],
    cover:
      (own && "item" in own ? { item: own.item } : first(own && "node" in own ? own.node : undefined)) ??
      first(story.start) ??
      [...all.values()][0] ??
      moments[0] ??
      null,
  };
}
/** Its small picture, made once and kept with the project. */
export const small = (id: string, { item, ms = 0 }: Front, width: number) =>
  `/api/projects/${encodeURIComponent(id)}/media?what=frame&path=${encodeURIComponent(item)}&ms=${ms}&w=${width}`;

const SIDE = 1920;
const once = (target: EventTarget, name: string) =>
  new Promise<void>((done, fail) => {
    target.addEventListener(name, () => done(), { once: true });
    target.addEventListener("error", () => fail(new Error("the clip cannot be read")), { once: true });
  });
/** A picture of the project to be the cover: itself, or the moment of a clip as a picture of its own. */
export async function taken(id: string, front: Front | File): Promise<{ item: string; items?: Record<string, string> }> {
  const project = filmProject(id);
  const put = async (file: File) => ({ item: (await project.importFiles([file], { into: "assets/covers" }))[0] });
  if (front instanceof File) return put(front);
  const { item, items, ms, scene } = front;
  if (ms === undefined) return { item, ...(items ? { items } : {}) };
  const video = document.createElement("video");
  Object.assign(video, { crossOrigin: "anonymous", muted: true, preload: "auto", src: project.get()!.film + encodeURI(item) });
  await once(video, "loadeddata");
  const there = once(video, "seeked");
  video.currentTime = ms / 1000;
  await there;
  const by = Math.min(1, SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.round(video.videoWidth * by),
    height: Math.round(video.videoHeight * by),
  });
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  video.removeAttribute("src");
  if (!blob) throw new Error("the picture cannot be made");
  return put(new File([blob], `${scene ?? "cover"}-${(ms / 1000).toFixed(1)}s.jpg`, { type: "image/jpeg" }));
}
