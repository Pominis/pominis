/**
 * Files from this computer let go on a scene, or chosen there: pictures, clips and sounds go to the line they were let go on, or, on the scene
 * itself, one after the other to its lines that have none, and music under all of it. On the bare board they are the canvas's own business and lie there;
 * but on a board without a story clips are one: a scene of all of them, or as the table in their folder says; and in a story of clips they are a scene (films.ts).
 */
import { useRef, type DragEvent } from "react";
import { applyOps, type ClipBinding, type Op, type Story } from "../core/index.ts";
import { areFilms, bringFilms, bringScript, droppedFiles, errorMessage, filmsSay, hasFolder, readClip, useI18n, useT } from "../host.ts";
import { clipOf } from "../model/clips.ts";
import { morePictures, spread } from "../model/byHand.ts";
import { addSoundOps, soundOps } from "../model/media.ts";
import { MUSIC_FROM, clipsOps, type OwnClip } from "../model/ownClips.ts";
import { uploadPictureItem, uploadSoundItem, uploadVideoItem } from "../storyUpload.ts";
import { ofClips } from "../model/takes.ts";
import { light, lineAt } from "./drops.ts";
import { filmPlace, filmsIn, fromLibrary, libraryPaths, type FilmPlace, type Films } from "./films.ts";

const SCRIPT = /\.(?:txt|text|md|markdown|docx|fountain|spmd|fdx|twee|tw|ink|yarn|rpy|html?)$/i;
const KINDS = /^(?:image|video|audio)\//;
const files = (event: DragEvent) => event.dataTransfer.types.includes("Files");
const sceneAt = (event: DragEvent): HTMLElement | null => (event.target as Element).closest<HTMLElement>(".react-flow__node-scene");

const FILM = /\.(?:mp4|mov|m4v|webm)$/i;
const IMAGE = /\.(?:png|jpe?g|webp)$/i;
const SOUND = /\.(?:mp3|m4a|wav|aac|flac|ogg)$/i;
const kindOf = (file: File) =>
  file.type.startsWith("video/") || (!file.type && FILM.test(file.name))
    ? "video"
    : file.type.startsWith("audio/") || (!file.type && SOUND.test(file.name))
    ? "audio"
    : "image";
/** How long a sound is, by the browser; null when it cannot say. */
const lengthOf = (file: File) =>
  new Promise<number | null>((done) => {
    const url = URL.createObjectURL(file);
    const sound = new Audio();
    const end = (seconds: number | null) => {
      URL.revokeObjectURL(url);
      done(seconds);
    };
    sound.preload = "metadata";
    sound.onloadedmetadata = () => end(Number.isFinite(sound.duration) ? sound.duration : null);
    sound.onerror = () => end(null);
    sound.src = url;
  });

export interface Bringing {
  projectId: string | null;
  story: Story | null;
  change(scene: string, ops: (clip: ClipBinding) => Op[]): boolean;
  notify(text: string, options?: { error?: boolean }): void;
  title(scene: string): string;
}
/**
 * Files of the person's own into a scene: to the line they were let go on, or, `line` null, on the scene: pictures and clips to the lines that show
 * nothing yet, a long sound as its music. `videos`: clips the project has already.
 */
export function useBring({ projectId, story, change, notify, title }: Bringing) {
  const t = useT();
  const now = useRef(story);
  now.current = story;
  /** `videos`, `images`: what the project has already. */
  return async (list: File[], scene: string, line: number | null, videos: string[] = [], images: string[] = []) => {
    const aspect = now.current?.episode.aspect === "16:9" ? ("16:9" as const) : ("9:16" as const);
    const { signal } = new AbortController();
    const pictures: string[] = [...images];
    const sounds: { item: string; music: boolean; name: string }[] = [];
    const films = [...videos];
    const reading = () =>
      notify(
        t("story.drop.reading", {
          name: [...list.map((one) => one.name), ...videos.map((one) => one.split("/").at(-1)!)].slice(0, 3).join(", "),
        }),
      );
    const long = videos.length || list.some((one) => kindOf(one) === "video") || list.reduce((sum, one) => sum + one.size, 0) > 8e6;
    if (long) reading();
    const again = long ? setInterval(reading, 3500) : undefined; // a clip from a telephone may take a while: it goes on being said
    for (const file of list)
      try {
        const kind = kindOf(file);
        if (kind === "audio") {
          const seconds = await lengthOf(file);
          sounds.push({
            item: await uploadSoundItem(projectId!, file, signal),
            music: line === null && (seconds ?? 0) >= MUSIC_FROM,
            name: file.name,
          });
        } else if (kind === "video") films.push((await uploadVideoItem(projectId!, file, signal)).item);
        else pictures.push(await uploadPictureItem(projectId!, file, aspect, signal));
      } catch (error) {
        notify(t("story.drop.failed", { name: file.name, message: errorMessage(error) }), { error: true });
      }
    const clips: OwnClip[] = [];
    for (const item of films)
      try {
        clips.push(await readClip(projectId!, item));
      } catch (error) {
        notify(t("story.drop.failed", { name: item.split("/").at(-1)!, message: errorMessage(error) }), { error: true });
      }
    clearInterval(again);
    const latest = now.current;
    if (!latest || (!pictures.length && !sounds.length && !clips.length)) return;
    let where: number[] = [];
    const music = sounds.findLast((one) => one.music);
    const done = change(scene, () => {
      let next = latest;
      const ops: Op[] = [];
      const put = (more: Op[]) => {
        const said = applyOps(next, more);
        if (said.ok && said.story) {
          next = said.story;
          ops.push(...more);
        }
      };
      if (clips.length) {
        const said = clipsOps(next, scene, line, clips);
        where = said.lines;
        put(said.ops);
      }
      if (pictures.length)
        put([
          {
            op: "setPictures",
            node: scene,
            pictures: line === null ? spread(next, scene, pictures) : morePictures(clipOf(next, scene).pictures ?? [], line, pictures),
          },
        ]);
      for (const { item, music: whole, name } of sounds)
        put(whole ? soundOps(next, scene, { item, title: name }) : addSoundOps(next, scene, line ?? 1, item));
      return ops;
    });
    if (!done) return;
    const lines = where.join(t("story.rule.comma"));
    notify(
      [
        clips.length === 1
          ? t(clips[0].sound ? "story.drop.clip" : "story.drop.clipQuiet", {
              name: clips[0].name,
              line: lines,
              seconds: Math.round(clips[0].seconds * 10) / 10,
            })
          : clips.length
          ? t("story.drop.clips", { count: clips.length, lines })
          : "",
        pictures.length ? t("story.drop.put", { count: pictures.length, title: title(scene) }) : "",
        music ? t("story.drop.music", { name: music.name.replace(/\.\w+$/, ""), title: title(scene) }) : "",
        sounds.some((one) => !one.music)
          ? t("story.drop.sound", { count: sounds.filter((one) => !one.music).length, line: line ?? 1 })
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  };
}

export function useFiles({
  projectId,
  story,
  readOnly,
  onFace,
  onFilms,
  toBoard,
  bring,
  notify,
}: {
  /** Clips that are a scene, or go into one. */ onFilms(films: Films, place: FilmPlace): void;
  /** A place of the screen as one of the board. */ toBoard(at: { x: number; y: number }): { x: number; y: number };
  /** A picture let go on somebody's card is their face. */ onFace(name: string, file: File): void;
  readOnly: boolean;
  bring: ReturnType<typeof useBring>;
} & Pick<Bringing, "projectId" | "story" | "notify">) {
  const t = useT();
  const { locale } = useI18n();
  const off = readOnly || !story || !projectId;
  const personAt = (event: DragEvent) => {
    const card = files(event) ? (event.target as Element).closest<HTMLElement>(".react-flow__node-person") : null;
    return card?.dataset.id?.startsWith("person:") ? card : null;
  };
  const laid = async (files: Promise<Awaited<ReturnType<typeof droppedFiles>>>) => {
    let now = "";
    const tell = (text: string) => {
      now = text;
      notify(text);
    };
    const again = setInterval(() => now && notify(now), 3500); // a long film takes its time: it goes on being said
    try {
      const said = await bringFilms(await files, { project: projectId!, language: locale, tell });
      now = "";
      const text = filmsSay(locale, said);
      if (text) notify(text, { error: Boolean(said.refused) });
      if (said.cut) window.dispatchEvent(new CustomEvent("pominis:cut", { detail: said.cut }));
    } catch (error) {
      now = "";
      notify(errorMessage(error), { error: true });
    } finally {
      clearInterval(again);
    }
  };
  // on a board without a story clips are one, and a script is a beginning: the assistant gets the whole of it
  if (!story && projectId && !readOnly)
    return {
      onDrop: (event: DragEvent) => {
        if (
          files(event) &&
          (hasFolder(event.dataTransfer) || areFilms([...event.dataTransfer.files].map(({ name }) => ({ path: name }))))
        ) {
          event.preventDefault();
          event.stopPropagation();
          return void laid(droppedFiles(event.dataTransfer));
        }
        const [script] = files(event) ? [...event.dataTransfer.files].filter((one) => SCRIPT.test(one.name)) : [];
        if (!script) return;
        event.preventDefault();
        event.stopPropagation();
        void bringScript(projectId, script).catch((error) =>
          notify(t("story.drop.failed", { name: script.name, message: errorMessage(error) }), { error: true }),
        );
      },
    };
  if (off) return {};
  return {
    onDragOver: (event: DragEvent) => {
      const library = fromLibrary(event.dataTransfer);
      const kinds = [...event.dataTransfer.items].filter((one) => one.kind === "file").map((one) => one.type);
      const film = library || (kinds.length > 0 && kinds.every((kind) => !kind || kind.startsWith("video/"))); // more is not said before it is let go
      const under = film ? filmPlace(story, { x: event.clientX, y: event.clientY }, toBoard) : null;
      const card = under?.element ? null : personAt(event) ?? (files(event) || library ? sceneAt(event) : null);
      if (!card && !under?.element) return void light(null);
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
      light(under?.element ?? lineAt(event.clientX, event.clientY)?.element ?? card!.querySelector<HTMLElement>(".is-card"));
    },
    onDragLeave: (event: DragEvent) => {
      if (!(event.relatedTarget instanceof Element) || !(event.currentTarget as Element).contains(event.relatedTarget)) light(null);
    },
    onDrop: (event: DragEvent) => {
      light(null);
      const who = personAt(event)?.dataset.id?.slice(7);
      const [face] = [...event.dataTransfer.files].filter((one) => /^image\/(?:png|jpeg|webp)$/.test(one.type));
      if (who) {
        event.preventDefault();
        event.stopPropagation();
        if (face) onFace(who, face);
        return;
      }
      const films = filmsIn(event.dataTransfer);
      const under = films && filmPlace(story, { x: event.clientX, y: event.clientY }, toBoard);
      if (films && under && (!("at" in under.place) || ofClips(story))) {
        event.preventDefault();
        event.stopPropagation();
        return onFilms(films, under.place);
      }
      const scene = sceneAt(event)?.dataset.id;
      if (!scene) return;
      const ours = (fromLibrary(event.dataTransfer) && libraryPaths(event.dataTransfer)) || [];
      const [videos, images] = [ours.filter((path) => FILM.test(path)), ours.filter((path) => IMAGE.test(path))];
      const list = ours.length
        ? []
        : [...event.dataTransfer.files].filter((one) => KINDS.test(one.type) || FILM.test(one.name) || SOUND.test(one.name));
      if (!list.length && !videos.length && !images.length) return;
      event.preventDefault();
      event.stopPropagation();
      const line = lineAt(event.clientX, event.clientY);
      const near = (event.currentTarget as Element).hasAttribute("data-near") && line?.scene === scene;
      void bring(list, scene, near ? line!.line : null, videos, images);
    },
  };
}
