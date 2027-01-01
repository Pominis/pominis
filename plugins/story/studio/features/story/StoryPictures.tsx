import type { Op, Story } from "./core/index.ts";
import { SILENCE } from "./core/index.ts";
import { useT } from "./host.ts";
import { Pick } from "./StoryRules.tsx";
import { type ProjectMedia } from "./model/clips.ts";
import { musicChoice, notSpoken, soundOps, type MediaCandidate } from "./model/media.ts";
import "./story-pictures.css";

export interface PicturesProps {
  projectId: string;
  story: Story;
  id: string;
  media: ProjectMedia | null;
  images: readonly MediaCandidate[];
  sounds: readonly MediaCandidate[];
  readOnly: boolean;
  edit(ops: Op[]): boolean;
}

type MusicProps = Pick<PicturesProps, "story" | "id" | "media" | "sounds" | "readOnly" | "edit">;

const SOUND = "sound:";

/** The music from a scene on: what plays goes on, silence, or a sound of the project. */
export function SceneMusic({ story, id, media, sounds: all, readOnly, edit }: MusicProps) {
  const sounds = notSpoken(story, all);
  const t = useT();
  const now = musicChoice(story, id);
  const sound = media?.music[now];
  const known = sounds.find((entry) => entry.item === sound?.item);
  const named = now !== "" && now !== SILENCE;
  // a name somebody wrote down before there was a sound for it, or whose sound has gone
  const open = named && !known;
  return (
    <div className="ps-field">
      <p className="ps-label">{t("story.music.title")}</p>
      <Pick
        label={t("story.music.title")}
        value={open ? now : known ? SOUND + known.item : now}
        disabled={readOnly}
        options={[
          { value: "", text: t("story.music.goesOn") },
          { value: SILENCE, text: t("story.music.silence") },
          ...(open ? [{ value: now, text: t("story.music.planned", { name: now }) }] : []),
        ]}
        groups={[
          {
            label: t("story.music.sounds"),
            options: sounds.map((entry) => ({ value: SOUND + entry.item, text: entry.title || t("story.inspector.source.untitled") })),
          },
        ]}
        onPick={(value) => {
          const entry = value.startsWith(SOUND) ? sounds.find((item) => item.item === value.slice(SOUND.length)) : undefined;
          edit(entry ? soundOps(story, id, entry) : [{ op: "setField", node: id, field: "music", value: value || null }]);
        }}
      />
      {open && <p className="ps-hint">{t("story.music.plannedHint")}</p>}
      {!sounds.length && !open && !readOnly && <p className="ps-hint">{t("story.music.none")}</p>}
    </div>
  );
}
