/** How a scene is shown: as a video, or in pictures with voices. A scene with nothing in it asks for it; one that has something can change it, and what it had stays in the story. */
import { useRef, type ReactNode } from "react";
import { ChevronDown, Images, Plus, Sparkles, Upload, X } from "lucide-react";
import { clipsIn, type Op, type Story } from "./core/index.ts";
import { MenuButton } from "./board/Bars.tsx";
import { useT } from "./host.ts";
import { Thumb } from "./StoryMedia.tsx";
import { clipOf } from "./model/clips.ts";
import { onlyClipsOps } from "./model/takes.ts";
import type { SceneRoomProps } from "./SceneRoom.tsx";

/** What somebody chooses in a file window for a scene: clips, one or several. */
export function useClipPicker(onFiles: (files: File[]) => void): { pick(): void; field: ReactNode } {
  const own = useRef<HTMLInputElement>(null);
  return {
    pick: () => own.current?.click(),
    field: (
      <input
        ref={own}
        type="file"
        hidden
        multiple
        accept="video/*"
        data-testid="scene-clips"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    ),
  };
}

/** Three ways to begin, each with what one gets. */
export function FormTiles({ onUpload, onMake, onPictures }: { onUpload(): void; onMake(): void; onPictures(): void }) {
  const t = useT();
  const tile = (id: string, Sign: typeof Upload, onClick: () => void) => (
    <button type="button" data-testid={`form-${id}`} onClick={onClick}>
      <Sign size={34} strokeWidth={1.6} aria-hidden />
      <b>{t(`story.form.${id}` as "story.form.upload")}</b>
      <small>{t(`story.form.${id}.note` as "story.form.upload.note")}</small>
    </button>
  );
  return (
    <div className="pb-forms nodrag" role="group" aria-label={t("story.form.how")} data-testid="scene-forms">
      {tile("upload", Upload, onUpload)}
      {tile("make", Sparkles, onMake)}
      {tile("pictures", Images, onPictures)}
    </div>
  );
}

/** The switch in its head. */
export function FormSwitch({
  film,
  onFilm,
  onPictures,
  open,
}: {
  film: boolean;
  /** The list of ways to a video is open. */ open: boolean;
  onFilm(): void;
  onPictures(): void;
}) {
  const t = useT();
  return (
    <span className="pb-form nodrag" role="group" aria-label={t("story.form.how")}>
      <button
        type="button"
        aria-pressed={film}
        data-anchor="film"
        aria-expanded={film ? undefined : open}
        data-testid="form-film"
        onClick={() => film || onFilm()}
      >
        {t("story.form.film")}
      </button>
      <button type="button" aria-pressed={!film} data-testid="form-told" onClick={() => film && onPictures()}>
        {t("story.form.pictures")}
      </button>
    </span>
  );
}

/** Another video in place of the one that is there. */
export function OtherFilm({ onUpload, onMake }: { onUpload(): void; onMake(): void }) {
  const t = useT();
  return (
    <MenuButton
      className="is-short"
      data-testid="film-other"
      items={[
        { id: "upload", label: t("story.form.upload"), onSelect: onUpload },
        { id: "make", label: t("story.form.make"), onSelect: onMake },
      ]}
    >
      <span>{t("story.form.replace")}</span> <ChevronDown size={12} />
    </MenuButton>
  );
}

const clock = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
/** The clips of a scene in their order; a press plays from there. */
export function Clips({
  story,
  id,
  items,
  readOnly,
  edit,
  onAdd,
  onFrom,
}: {
  story: Story;
  id: string;
  items: SceneRoomProps["items"];
  readOnly: boolean;
  edit(ops: Op[]): boolean;
  onAdd(): void;
  onFrom(seconds: number): void;
}) {
  const t = useT();
  const all = clipsIn(clipOf(story, id).source);
  const { index } = items;
  let from = 0;
  return (
    <section className="pb-clips nodrag" data-testid="scene-clips-row">
      <h4>{t("story.form.clips")}</h4>
      <ol>
        {all.map((item, n) => {
          const asset = index?.items.get(item)?.asset ?? null;
          const seconds = asset ? index?.assets.get(asset)?.metadata.durationSeconds ?? null : null;
          const begins = from;
          from += seconds ?? 0;
          return (
            <li key={`${n}:${item}`}>
              <button type="button" aria-label={`${t("story.pictures.hear")} (${n + 1})`} onClick={() => onFrom(begins)}>
                <Thumb asset={asset} />
                {seconds !== null && <small>{clock(seconds)}</small>}
              </button>
              {!readOnly && all.length > 1 && (
                <button
                  type="button"
                  className="is-gone"
                  title={t("story.form.removeClip")}
                  aria-label={`${t("story.form.removeClip")} (${n + 1})`}
                  onClick={() => edit(onlyClipsOps(story, id, all.toSpliced(n, 1)))}
                >
                  <X size={13} />
                </button>
              )}
            </li>
          );
        })}
        {!readOnly && (
          <li>
            <button
              type="button"
              className="is-more"
              title={t("story.form.addClip")}
              aria-label={t("story.form.addClip")}
              data-testid="clip-add"
              onClick={onAdd}
            >
              <Plus size={20} />
            </button>
          </li>
        )}
      </ol>
    </section>
  );
}
