import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Plus, X } from "lucide-react";
import type { Op, PictureArea, Story } from "./core/index.ts";
import { OtherSound, creationClient, errorMessage, useT } from "./host.ts";
import type { ProjectMedia } from "./model/clips.ts";
import { addSoundOps, changeSoundOps, isQuiet, notSpoken, quietOps, type LineRow, type MediaCandidate } from "./model/media.ts";
import { partOf, withArea } from "./player/area.ts";
import { LineView, mergeLabels, stageBox } from "./player/index.ts";
import { playerLabels } from "./StoryPlaytest.tsx";
import { Pick } from "./StoryRules.tsx";
import { uploadPictureItem } from "./storyUpload.ts";

const noop = () => {};

/** A file of the project as a picture address, while the component shows it. */
export function useAssetUrl(projectId: string, asset: string | null): string | null {
  const [state, setState] = useState<{ asset: string; url: string } | null>(null);
  useEffect(() => {
    if (!asset) return;
    const controller = new AbortController();
    let made = "";
    creationClient(projectId)
      .blob(asset, { signal: controller.signal })
      .then((blob) => !controller.signal.aborted && setState({ asset, url: (made = URL.createObjectURL(blob)) }))
      .catch(() => {}); // the plain stage stays
    return () => {
      controller.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [projectId, asset]);
  return state && state.asset === asset ? state.url : null;
}

/** The picture as a phone shows it with this line on it, by the player's own parts: so one sees what the words cover before anybody plays it. */
export function LinePreview({
  projectId,
  story,
  asset,
  moves = false,
  area,
  name,
  words,
}: {
  projectId: string;
  story: Story;
  asset: string | null;
  /** It is a video: played once, without a sound. */ moves?: boolean;
  area?: PictureArea;
  name: string;
  words: string;
}) {
  const t = useT();
  const url = useAssetUrl(projectId, asset);
  const labels = useMemo(() => mergeLabels(playerLabels(t)), [t]);
  const aspect = story.episode.aspect === "16:9" ? "16:9" : "9:16";
  const box = stageBox(aspect === "16:9" ? 693 : 390, 0, aspect);
  return (
    <figure className="ps-line-preview">
      <div className="ps-preview psp-root" inert>
        <div
          className="psp-stage"
          data-orientation={box.orientation}
          style={
            {
              width: box.width,
              height: box.height,
              zoom: (aspect === "16:9" ? 288 : 176) / box.width,
              "--psp-u": box.unit,
            } as CSSProperties
          }
        >
          {url && moves && <video src={url} style={area && partOf(withArea("", area))} muted autoPlay playsInline />}
          {url && !moves && <img src={url} style={area && partOf(withArea("", area))} alt="" />}
          <div className="psp-shade" data-under="line" data-on="true" />
          <div className="psp-zone">
            <LineView name={name} words={words} labels={labels} onNext={noop} />
          </div>
        </div>
      </div>
      <figcaption className="ps-hint">{t("story.line.covered")}</figcaption>
    </figure>
  );
}

/** Files from this computer, for whoever knows what to do with them. */
export function FilesFromDisk({
  label,
  accept,
  disabled,
  one = false,
  onFiles,
}: {
  label: string;
  accept: string;
  disabled: boolean;
  /** Only one of them. */ one?: boolean;
  onFiles(files: File[]): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className="ps-add-row"
        disabled={disabled}
        data-testid="story-files-disk"
        onClick={() => input.current?.click()}
      >
        <Plus size={13} />
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={!one}
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

/** A picture from this computer: cut to the shape of the story, put on the canvas and used here. */
export function FromDisk({
  projectId,
  story,
  disabled,
  onReady,
}: {
  projectId: string;
  story: Story;
  disabled: boolean;
  onReady(item: string): void;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const gone = useRef<AbortController | null>(null);
  const [state, setState] = useState<"idle" | "busy" | string>("idle");
  useEffect(() => () => gone.current?.abort(), []);
  const take = async (file: File) => {
    const controller = (gone.current = new AbortController());
    setState("busy");
    try {
      const item = await uploadPictureItem(projectId, file, story.episode.aspect === "16:9" ? "16:9" : "9:16", controller.signal);
      if (!controller.signal.aborted) setState("idle"), onReady(item);
    } catch (error) {
      if (!controller.signal.aborted) setState(t("story.line.diskFailed", { name: file.name, message: errorMessage(error) }));
    }
  };
  return (
    <>
      <button
        type="button"
        className="ps-add-row"
        disabled={disabled || state === "busy"}
        data-testid="story-picture-disk"
        onClick={() => input.current?.click()}
      >
        {state === "busy" ? <span className="ps-spinner" aria-hidden="true" /> : <Plus size={13} />}
        {t("story.line.disk")}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) void take(file);
        }}
      />
      {state !== "idle" && state !== "busy" && (
        <p className="ps-hint is-warning" role="alert">
          {state}
        </p>
      )}
    </>
  );
}

/** A sound that stays as quiet as it was recorded. */
export function KeepQuiet({ story, item, disabled, edit }: { story: Story; item: string; disabled: boolean; edit(ops: Op[]): boolean }) {
  const t = useT();
  return (
    <label className="ps-check-line">
      <input
        type="checkbox"
        checked={isQuiet(story, item)}
        disabled={disabled}
        onChange={(event) => edit(quietOps(story, item, event.target.checked))}
      />
      {t("story.line.quiet")}
    </label>
  );
}

const MOMENTS = [0, 0.25, 0.5, 0.75] as const;
/** A sound of the plan is as loud as it is to be since it came in. */
const PLANNED = /^assets\/audio\/(sfx|bed)\/\1-/;

/** Sounds under a line: a bell, a door. In every language the same, also where nobody speaks. */
export function LineSounds({
  projectId,
  story,
  id,
  row,
  media,
  sounds,
  readOnly,
  edit,
}: {
  projectId: string;
  story: Story;
  id: string;
  row: LineRow;
  media: ProjectMedia | null;
  sounds: readonly MediaCandidate[];
  readOnly: boolean;
  edit(ops: Op[]): boolean;
}) {
  const t = useT();
  const offered = notSpoken(story, sounds);
  if (!row.sounds.length && !offered.length) return null;
  const title = (item: string) => sounds.find((entry) => entry.item === item)?.title || t("story.inspector.source.untitled");
  return (
    <div className="ps-line-sounds">
      <p className="ps-label">{t("story.line.sounds")}</p>
      {row.sounds.map(({ index, item, at, loop }) => (
        <div key={index} className="ps-line-sound">
          <span title={title(item)}>{media?.sounds[id]?.[index]?.asset === null ? t("story.source.gone") : title(item)}</span>
          <button
            type="button"
            className="ps-icon-button"
            aria-label={t("story.line.soundGone")}
            title={t("story.line.soundGone")}
            disabled={readOnly}
            onClick={() => edit(changeSoundOps(story, id, index, null))}
          >
            <X size={13} />
          </button>
          <div className="ps-line-sound-how">
            <OtherSound id={projectId} item={item} />
            {loop ? (
              <small className="ps-hint">{t("story.line.goesOn")}</small>
            ) : (
              <Pick
                label={t("story.line.when")}
                value={String(at)}
                disabled={readOnly}
                options={[...new Set<number>([...MOMENTS, at])]
                  .sort((a, b) => a - b)
                  .map((share) => ({
                    value: String(share),
                    text: share ? t("story.line.at", { share: Math.round(share * 100) }) : t("story.line.atStart"),
                  }))}
                onPick={(value) => edit(changeSoundOps(story, id, index, { at: Number(value) }))}
              />
            )}
          </div>
          {!PLANNED.test(item) && <KeepQuiet story={story} item={item} disabled={readOnly} edit={edit} />}
        </div>
      ))}
      <Pick
        label={t("story.line.soundAdd")}
        value=""
        disabled={readOnly || !offered.length}
        options={[
          { value: "", text: t("story.line.soundAdd") },
          ...offered.map((entry) => ({ value: entry.item, text: entry.title || t("story.inspector.source.untitled") })),
        ]}
        onPick={(item) => item && edit(addSoundOps(story, id, row.line, item))}
      />
    </div>
  );
}
