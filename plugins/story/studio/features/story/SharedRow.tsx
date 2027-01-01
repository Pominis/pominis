import { Music, Play, Square, Users } from "lucide-react";
import type { Op, Story } from "./core/index.ts";
import { useT } from "./host.ts";
import { FilesFromDisk } from "./LineMedia.tsx";
import { MediaList, useOneSound } from "./LineParts.tsx";
import { SceneMusic } from "./StoryPictures.tsx";
import { Thumb } from "./StoryMedia.tsx";
import type { ProjectMedia } from "./model/clips.ts";
import { notSpoken, type MediaCandidate } from "./model/media.ts";
import { facesOf, musicEverywhereOps, musicIn, musicScenes, people, type Face } from "./model/room.ts";
import type { Place } from "./storyNav.ts";

/** One person over all scenes: their pictures side by side, so that one sees whether it is always the same face. */
export function PersonPart({
  story,
  who,
  media,
  sceneName,
  onGo,
}: {
  story: Story;
  who: string;
  media: ProjectMedia | null;
  sceneName(id: string): string;
  onGo(place: Place): void;
}) {
  const t = useT();
  const scenes = people(story).find((person) => person.name.toLowerCase() === who.toLowerCase())?.scenes ?? [];
  return (
    <div className="ps-pop-part">
      <p className="ps-pop-title">
        <Users size={14} />
        {t("story.room.person", { name: who, scenes: scenes.map(sceneName).join(t("story.rule.comma")) })}
      </p>
      <Faces faces={facesOf(story, media, who)} sceneName={sceneName} onGo={onGo} />
    </div>
  );
}

/** Pictures of somebody, scene after scene. */
export function Faces({ faces, sceneName, onGo }: { faces: readonly Face[]; sceneName(id: string): string; onGo(place: Place): void }) {
  const t = useT();
  if (!faces.length) return <p className="ps-hint">{t("story.room.noFaces")}</p>;
  const scenes = [...new Set(faces.map((face) => face.scene))];
  return (
    <div className="ps-faces" data-testid="room-faces">
      {scenes.map((scene) => (
        <figure key={scene}>
          <figcaption title={sceneName(scene)}>{sceneName(scene)}</figcaption>
          <div>
            {faces
              .filter((face) => face.scene === scene)
              .map((face) => (
                <button
                  key={face.place}
                  type="button"
                  aria-label={`${sceneName(scene)}, ${t("story.room.picture", { number: face.place + 1 })}`}
                  onClick={() => onGo({ level: "scene", scene, picture: face.place })}
                >
                  <Thumb asset={face.picture.asset} area={face.picture.area} />
                </button>
              ))}
          </div>
        </figure>
      ))}
    </div>
  );
}

/**
 * The music: hear it, another one in every scene that plays it, or from this scene on something else. Which scenes hear it is said,
 * because it goes on from one to the next.
 */
export function MusicPart({
  projectId,
  story,
  id,
  media,
  sounds,
  readOnly,
  edit,
  sceneName,
  onFile,
}: {
  projectId: string;
  story: Story;
  id: string;
  media: ProjectMedia | null;
  sounds: readonly MediaCandidate[];
  readOnly: boolean;
  edit(ops: Op[]): boolean;
  sceneName(id: string): string;
  /** Music from this computer. */ onFile(file: File): void;
}) {
  const t = useT();
  const { playing, play } = useOneSound(projectId);
  const { name, since } = musicIn(story, id);
  const sound = name ? media?.music[name] : undefined;
  const scenes = name ? musicScenes(story, name) : [];
  return (
    <div className="ps-pop-part">
      <p className="ps-pop-title">
        <Music size={14} />
        {name ? t("story.room.musicIn", { name, scenes: scenes.map(sceneName).join(t("story.rule.comma")) }) : t("story.room.noMusic")}
      </p>
      {sound?.asset && (
        <button
          type="button"
          className="ps-small-button"
          data-testid="music-play"
          aria-pressed={playing === sound.asset}
          onClick={() => play(sound.asset!)}
        >
          {playing === sound.asset ? <Square size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />}
          {t("story.room.hear")}
        </button>
      )}
      {!readOnly && (
        <FilesFromDisk one label={t("story.music.disk")} accept="audio/*" disabled={false} onFiles={([file]) => onFile(file)} />
      )}
      <SceneMusic {...{ story, id, media, sounds, readOnly, edit }} />
      {since !== id && name && <p className="ps-hint">{t("story.room.musicSince", { title: sceneName(since) })}</p>}
      {name && !readOnly && scenes.length > 0 && (
        <details className="ps-music-all">
          <summary>{t("story.room.musicAll", { count: scenes.length })}</summary>
          <MediaList
            entries={notSpoken(story, sounds)}
            current={sound?.item}
            label={t("story.room.musicAll", { count: scenes.length })}
            none={t("story.music.none")}
            onPick={(item) => edit(musicEverywhereOps(name, item))}
          />
        </details>
      )}
    </div>
  );
}
