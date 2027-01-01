/**
 * The Story page's host (its `host.ts`), answered by OpenFilm instead of OpenDirector. Same names, so our page runs on it
 * as it is: requests about the story go to this plugin's server.mjs, "the canvas" is the project's own media files, and
 * what OpenFilm has itself is asked of it.
 */
import { chat, connectService, openSettings, pluginApi, project as filmProject, toast } from "openfilm/studio";
import { activeLocale, tNow } from "./i18n.ts";
import { by } from "./words.ts";
import { names } from "../names.mjs";
import { pieceNames } from "./making.tsx";
import { fromFile } from "../studio/features/story/core/upgrade.ts";
import { asNow, type Asset, type ProjectSnapshot } from "./project.ts";
export type { ProjectSnapshot };

export { useI18n, useT, type MessageKey, type Translate } from "./i18n.ts";
export { TooltipButton } from "./theirs.tsx";
export const notify = toast;
export { ScenePlaces } from "./places.tsx";
export const OWNER = "story";
import type { OwnClip } from "../studio/features/story/model/ownClips.ts";
export const api = (projectId: string) => pluginApi(OWNER, { project: projectId });

export class ApiError extends Error {
  constructor(message: string, readonly status: number | null, readonly code: string, readonly details?: unknown) {
    super(message);
  }
}
export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : tNow("api.unknownError"));
export const headers: Record<string, string> = {};
export const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
/** What pictures cost, the yes and the making: the Studio's own server (pominis/money/routes.mjs). */
async function making<T>(projectId: string, what: string, init: RequestInit): Promise<T> {
  const response = await fetch(`/api/pominis/making/${encodeURIComponent(projectId)}${what}?lang=${activeLocale()}`, {
    method: init.method ?? "GET",
    body: init.body,
    signal: init.signal,
    headers: { "content-type": "application/json" },
  });
  const said = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(said?.error ?? tNow("api.unknownError"), response.status, said?.code ?? "failed");
  return said as T;
}
const none = (what: string) => Promise.reject(new ApiError(`${what}: not here`, 404, "not_here"));

/** What the last answer about each project's story was, for the outline and the pointing beside the page. */
export const known = new Map<string, any>();
export const told = new EventTarget();
async function story(projectId: string, what: string, body?: unknown): Promise<any> {
  const at = `projects/${encodeURIComponent(projectId)}/story${what}`;
  const said: any = await (body === undefined ? api(projectId).get(at) : api(projectId).post(at, body));
  if (said?.refused) throw new ApiError(said.refused.message, said.refused.status, said.refused.code, said.refused.details);
  if (said && "story" in said) {
    known.set(projectId, { ...said, story: fromFile(said.story) });
    told.dispatchEvent(new Event("story"));
  }
  return said;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const body = init.body === undefined ? undefined : JSON.parse(String(init.body));
  const found = /^\/creation\/projects\/([^/]+)\/story(\/[^?]*)?/.exec(path);
  if (!found) return none(path) as Promise<T>;
  const [, id, what = ""] = found;
  const projectId = decodeURIComponent(id);
  if (what === "/make" || what.startsWith("/make/")) return making<T>(projectId, what.slice(5), init);
  if (what === "" || what === "/apply") return story(projectId, what, body) as Promise<T>;
  // play-test: the player's addresses are the files' own
  if (what === "/files") return { base: filmProject(projectId).get()!.film, missing: [] } as T;
  return none(what) as Promise<T>;
}

// ---------------------------------------------------------------- "the canvas": the project's media files

const KIND: Record<string, "image" | "video" | "audio"> = { image: "image", video: "video", audio: "audio" };
/** An asset is its file's address in the project, so a player's `base + asset` is its address. */
const assetOf = (path: string) => encodeURI(path);

/** The name of a picture that comes from a scene's plan (../pictures.mjs). */
const PLANNED = /^assets\/image\/[a-z][a-z0-9_]*-p[0-9a-z][0-9a-z_-]*?-[0-9a-f]{8}(?:-[0-9a-z-]+)?\.\w+$/;

class Client {
  snapshot: ProjectSnapshot;
  private from: unknown = null;
  private readonly listeners = new Set<(snapshot: ProjectSnapshot) => void>();
  private stop: (() => void) | null = null;
  private named = "";
  constructor(readonly id: string) {
    this.snapshot = this.read();
  }
  private read(): ProjectSnapshot {
    const files = filmProject(this.id).get()?.files ?? [];
    this.from = files;
    const called = names(known.get(this.id)?.story, activeLocale(), pieceNames(this.id));
    const every = new Set(files.map((file: any) => file.path));
    const media = files.filter(
      (file: any) =>
        KIND[file.kind] &&
        !/^(timelines|parts|covers)\//.test(file.path) &&
        !(file.kind === "video" && every.has(`assets/video/${file.name.replace(/\.\w+$/, "")}-plain.mp4`)),
    ); // a clip that had to be made playable is there once
    // pictures of the story that are planned and not drawn yet: they are waited for, not lost
    const there = new Set(files.map((file: any) => file.path));
    const coming = [
      ...new Set(
        Object.values((known.get(this.id)?.story?.studio?.clips ?? {}) as Record<string, { pictures?: { item: string }[] }>).flatMap(
          (clip) => (clip.pictures ?? []).map((one) => one.item),
        ),
      ),
    ].filter((path) => !there.has(path) && PLANNED.test(path));
    return {
      project: { id: this.id },
      eventCursor: files.length,
      canvasItems: [
        ...coming.map((path) => ({
          id: path,
          kind: "image" as const,
          title: called(path, ""),
          position: { x: 0, y: 0 },
          height: 90,
          asset: null,
        })),
        ...media.map((file: any, at: number) => ({
          id: file.path,
          kind: KIND[file.kind],
          title: called(file.path, file.name),
          position: { x: 0, y: at * 100 },
          height: 90,
          asset: assetOf(file.path),
        })),
      ],
      assets: media.map((file: any) => ({
        id: assetOf(file.path),
        kind: KIND[file.kind],
        name: called(file.path, file.name),
        metadata: { durationSeconds: file.durationMs ? file.durationMs / 1000 : null, width: file.w ?? null, height: file.h ?? null },
        version: Math.round(file.mtimeMs),
      })),
    };
  }
  listen(listener: (snapshot: ProjectSnapshot) => void) {
    this.listeners.add(listener);
    const again = () => {
      this.snapshot = this.read();
      for (const one of [...this.listeners]) one(this.snapshot);
    };
    if (!this.stop) {
      const files = filmProject(this.id).subscribe(() => {
        if (filmProject(this.id).get()?.files !== this.from) again();
      });
      const story = () => {
        const said = JSON.stringify(known.get(this.id)?.story?.studio ?? null);
        if (said !== this.named) {
          this.named = said;
          again();
        }
      }; // the names are the story's
      told.addEventListener("story", story);
      this.stop = () => {
        files();
        told.removeEventListener("story", story);
      };
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) {
        this.stop?.();
        this.stop = null;
      }
    };
  }
  /** A small picture, made once by the Studio's server and kept with the project; the file itself is read only where it is shown large. `#t=` behind it: this second of a video. */
  async thumbnailUrl(whole: string) {
    const now = filmProject(this.id).get()!;
    const [, asset, at, width = 320] = /^(.*?)(?:#t=([\d.]+))?(?:#w=(\d+))?$/.exec(whole)!; // a moment of a video, and how wide where that is not small
    const file: any = now.files.find((one) => assetOf(one.path) === asset);
    if (file?.kind === "image" && !/\.(svg|gif)$/i.test(file.path))
      return `/api/projects/${encodeURIComponent(this.id)}/media?what=frame&path=${encodeURIComponent(
        file.path,
      )}&ms=0&w=${width}&v=${Math.round(file.mtimeMs)}`;
    if (file?.kind === "video" && at)
      return `/api/projects/${encodeURIComponent(this.id)}/media?what=frame&path=${encodeURIComponent(file.path)}&ms=${Math.round(
        Number(at) * 1000,
      )}&w=${width}&v=${Math.round(file.mtimeMs)}`;
    return (file && file.kind === "video" ? now.sources?.poster?.(file) : null) ?? now.film + asset;
  }
  /** The picture itself, for as long as its small one is being made; null: it is none a page can show. */
  wholeUrl(asset: string): string | null {
    const now = filmProject(this.id).get()!;
    const file = now.files.find((one) => assetOf(one.path) === asset);
    return file?.kind === "image" && /\.(png|jpe?g|webp)$/i.test(file.path) ? fileUrl(this.id, file.path) : null;
  }
  /** Where a video is played from, read as it runs; null: it is none. */
  filmUrl(asset: string): string | null {
    const now = filmProject(this.id).get()!;
    return now.files.find((one) => assetOf(one.path) === asset)?.kind === "video" ? now.film + asset : null;
  }
  /** The last picture of a video, cut by the Studio's server. Null: how long it is is not known. */
  lastFrameUrl(asset: string): string | null {
    const file: any = filmProject(this.id)
      .get()!
      .files.find((one) => assetOf(one.path) === asset);
    return file?.kind === "video" && file.durationMs
      ? `/api/projects/${encodeURIComponent(this.id)}/media?what=frame&path=${encodeURIComponent(file.path)}&ms=${Math.max(
          0,
          Math.round(file.durationMs - 120),
        )}&w=720&v=${Math.round(file.mtimeMs)}`
      : null;
  }
  async blob(asset: string, init: RequestInit = {}) {
    const response = await fetch(filmProject(this.id).get()!.film + asset, { signal: init.signal });
    if (!response.ok) throw new Error(response.statusText);
    return response.blob();
  }
  async importBlob(blob: Blob, name: string, kind: string) {
    const [path] = await filmProject(this.id).importFiles([new File([blob], name, { type: blob.type })], { into: `assets/${kind}s` });
    for (let i = 0; i < 40 && !this.snapshot.assets.some((asset) => asset.id === assetOf(path)); i += 1) {
      await new Promise((done) => setTimeout(done, 100));
      this.snapshot = this.read();
    }
    return { assetId: assetOf(path) };
  }
}
/** Where a file of the project is read, as it is now. */
export function fileUrl(id: string, path: string): string {
  const { film, files } = filmProject(id).get()!;
  const file = files.find((one) => one.path === path);
  return asNow(film + assetOf(path), file && Math.round(file.mtimeMs));
}
const clients = new Map<string, Client>();
export const creationClient = (id: string): Client => {
  if (!clients.has(id)) clients.set(id, new Client(id));
  return clients.get(id)!;
};
export const showNewAssetItem = (asset: Asset) => decodeURI(asset.id);

// ---------------------------------------------------------------- what stands beside the page

export { useInViewport } from "./view.ts";
export const say = (text: string) => chat.ask?.({ text, refs: [] });
/** A video of the project made ready for a scene: what every browser plays, how long it is, its sound (plugins/story/clips.mjs). */
export async function readClip(id: string, path: string, whole = false): Promise<OwnClip> {
  const said = (await api(id).post(`projects/${encodeURIComponent(id)}/story/clip`, { path, whole })) as OwnClip & {
    refused?: { code: string };
  };
  if (!said.refused) return said;
  throw new Error(
    (
      {
        no_video: by({
          zh: "没有画面",
          en: "no picture in it",
          ja: "映像が入っていません",
          ko: "화면이 없습니다",
          es: "no tiene imagen",
        }),
        no_length: by({
          zh: "无法识别时长",
          en: "its length cannot be read",
          ja: "長さがわかりません",
          ko: "길이를 알 수 없습니다",
          es: "no se sabe cuánto dura",
        }),
      } as Record<string, string>
    )[said.refused.code] ??
      by({
        zh: "无法打开此文件",
        en: "this file cannot be read",
        ja: "このファイルを読めません",
        ko: "이 파일을 읽을 수 없습니다",
        es: "este archivo no se puede leer",
      }),
  );
}
/** One that is a scene, or a part of one: the file every browser plays. */
export const playableClip = (id: string, path: string) => readClip(id, path, true) as Promise<{ item: string; seconds: number }>;
export interface CutRow {
  path: string;
  from: number;
  to: number;
}
/** How somebody has cut these scenes, those of them that are cut (plugins/story/cutlist.mjs `rowsOn`). */
export const cutRows = async (id: string, scenes: readonly string[]) =>
  (
    (await api(id).get(`projects/${encodeURIComponent(id)}/story/cut-rows?scenes=${scenes.join(",")}`)) as {
      rows: Record<string, CutRow[]>;
    }
  ).rows;
/** And laid on the time lines of others. */
export const layCutRows = (id: string, rows: Record<string, CutRow[]>) =>
  api(id).post(`projects/${encodeURIComponent(id)}/story/cut-rows`, { rows });
/** Where a person connects a service with their own key: OpenFilm's settings. */
export const openServices = () => openSettings("models");
/** The same with the card of the one service that has pictures, voices and music for one key already open; closed, the others lie under it. */
export const openOpenRouter = () => connectService("openrouter");
export { KeptFilms, PersonCard, PictureRedo, PictureState, UnfitNote, isDrawn, useFilmOf, useLooks, useSceneStates } from "./making.tsx";
export { DrawScene, FilmScene, filming, type Laid } from "./only.tsx";
export { bringScript, ownFace, useBrought } from "./faces.ts";
export { FILM, areFilms, bringFilms, droppedFiles, filmsSay, hasFolder } from "./dropped.ts";
export { LineSound, OtherSound } from "./voices.tsx";
/** Their window of 46 styles (pominis/page/board.ts), on the board: from another tab one is led there. Null: closed without a choice. */
export async function choose(which: "styles"): Promise<{ id: string; name: string; words: string } | null> {
  const board = () =>
    (window as { pominisBoard?: { canvas?: unknown; choose?(which: string): Promise<{ id: string; name: string; words: string } | null> } })
      .pominisBoard;
  if (!board()?.canvas) {
    dispatchEvent(new CustomEvent("pominis:tab", { detail: "story" }));
    for (let n = 0; n < 40 && !board()?.canvas; n += 1) await new Promise((done) => setTimeout(done, 150));
  }
  return (await board()?.choose?.(which)) ?? null;
}
export { Tongues } from "./tongues.tsx";
export { OtherModel, useModelPrice } from "./models.tsx";
export { ConfirmDialog, ContextMenu, LargeDialog, Popover } from "openfilm/studio/ui";
