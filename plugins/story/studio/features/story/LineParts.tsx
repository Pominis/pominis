/**
 * What can be done with a picture and with a voice under a line, piece by piece: the card of a scene (StoryPictures.tsx) and the inside
 * of a scene (PictureTools.tsx, RoomLine.tsx) are made of the same ones.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Volume2, X } from "lucide-react";
import type { Op, PictureArea, Story } from "./core/index.ts";
import { creationClient, useT } from "./host.ts";
import { KeepQuiet, LineSounds } from "./LineMedia.tsx";
import { Segmented } from "./StoryChrome.tsx";
import { Thumb } from "./StoryMedia.tsx";
import { clipOf, type ProjectMedia } from "./model/clips.ts";
import { formatClipLength } from "./model/graphView.ts";
import { SpeakLine } from "./SpeakLine.tsx";
import type { MakeState } from "./useMake.ts";
import { changePictureOps, languagePictureOps, otherLanguages, voiceOps, type LineRow, type MediaCandidate } from "./model/media.ts";

type Edit = (ops: Op[]) => boolean;
type Shown = LineRow["comes"][number];
const CLOSER = ["top", "middle", "bottom"] as const;

/** When one more picture may come: in the middle of what is left of the line. */
export const after = (row: LineRow) => Math.round(((row.comes.at(-1)?.picture.at ?? 0) + 1) * 50) / 100;
export const percent = (share: number) => Math.round(share * 100);
/** As `close` in a plan of the assistant: the middle column, 56 % wide (still_plan.py). */
const closer = (part: (typeof CLOSER)[number]): PictureArea => [0.22, { top: 0.02, middle: 0.22, bottom: 0.42 }[part], 0.56];
const partName = ([, top, width]: PictureArea) => (top + width / 2 < 0.42 ? "top" : top + width / 2 > 0.58 ? "bottom" : "middle");

/** From when on it stands there, and whether it comes softly; the first picture of a scene is there from the beginning. */
export function PictureWhen({ story, id, now, edit }: { story: Story; id: string; now: Shown; edit: Edit }) {
  const t = useT();
  const { index: place, picture, dissolve } = now;
  if (place === 0) return null;
  return (
    <div className="ps-line-when">
      <label>
        {t("story.pictures.at")}
        <Percent
          key={`${place}:${picture.at}`}
          value={percent(picture.at)}
          onSave={(at) => edit(changePictureOps(story, id, place, { at }))}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={dissolve}
          onChange={(event) => edit(changePictureOps(story, id, place, { dissolve: event.target.checked }))}
        />
        {t("story.pictures.dissolve")}
      </label>
    </div>
  );
}

/** The whole picture, or a part of it, closer. */
export function PictureCloser({ story, id, now, edit }: { story: Story; id: string; now: Shown; edit: Edit }) {
  const t = useT();
  const { index: place, picture } = now;
  return (
    <div className="ps-line-when" role="group" aria-label={t("story.pictures.area")}>
      <button
        type="button"
        className="ps-small-button"
        aria-pressed={!picture.area}
        onClick={() => edit(changePictureOps(story, id, place, { area: undefined }))}
      >
        {t("story.pictures.area.whole")}
      </button>
      {CLOSER.map((part) => (
        <button
          key={part}
          type="button"
          className="ps-small-button"
          aria-pressed={picture.area !== undefined && partName(picture.area) === part}
          onClick={() => edit(changePictureOps(story, id, place, { area: closer(part) }))}
        >
          {t(`story.pictures.area.${part}`)}
        </button>
      ))}
    </div>
  );
}

/** Which readers see the picture that is chosen: everybody, or those who read another language and get one of their own. */
export function PictureLanguage({
  story,
  id,
  now,
  language,
  onLanguage,
  readOnly,
  edit,
}: {
  story: Story;
  id: string;
  now: Shown;
  /** "": everybody. */ language: string;
  onLanguage(language: string): void;
  readOnly: boolean;
  edit: Edit;
}) {
  const t = useT();
  const others = otherLanguages(story);
  if (!others.length) return null;
  const written = clipOf(story, id).pictures?.[now.index]?.items;
  return (
    <>
      <Segmented
        label={t("story.line.language")}
        value={language}
        disabled={readOnly}
        options={[{ value: "", label: t("story.line.everyone") }, ...others.map((tag) => ({ value: tag, label: tag }))]}
        onChange={(value) => onLanguage(value ?? "")}
      />
      {language !== "" && (
        <p className="ps-hint">
          {t(written?.[language] ? "story.line.ownPicture" : "story.line.samePicture", { language })}{" "}
          {written?.[language] && (
            <button type="button" className="ps-text-button" onClick={() => edit(languagePictureOps(story, id, now.index, language, null))}>
              {t("story.line.useSame")}
            </button>
          )}
        </p>
      )}
    </>
  );
}

/** What the canvas has, to choose from: one below the other with their names, or side by side (`tiles`). */
export function MediaList({
  entries,
  current,
  label,
  none,
  tiles = false,
  onPick,
}: {
  entries: readonly MediaCandidate[];
  current: string | undefined;
  label: string;
  /** Said when there is nothing. */ none: string;
  tiles?: boolean;
  onPick(item: string): void;
}) {
  return (
    <>
      {!entries.length && <p className="ps-empty-note">{none}</p>}
      <div className={`ps-picker-list${tiles ? " is-tiles" : ""}`} role="listbox" aria-label={label}>
        {entries.map((entry) => (
          <MediaRow key={entry.item} entry={entry} current={entry.item === current} onPick={() => onPick(entry.item)} />
        ))}
      </div>
    </>
  );
}

/** The voice of a line and the sounds under it: say it again, keep it quiet, another sound, none. */
export function LineVoice({
  projectId,
  story,
  id,
  row,
  media,
  sounds,
  make,
  readOnly,
  edit,
  onDone,
}: {
  projectId: string;
  story: Story;
  id: string;
  row: LineRow;
  media: ProjectMedia | null;
  sounds: readonly MediaCandidate[];
  make?: MakeState;
  readOnly: boolean;
  edit: Edit;
  onDone(): void;
}) {
  const t = useT();
  return (
    <>
      {make && <SpeakLine key={row.whole} id={id} row={row} make={make} readOnly={readOnly} />}
      {row.voice && <KeepQuiet story={story} item={row.voice.item} disabled={readOnly} edit={edit} />}
      <LineSounds {...{ projectId, story, id, row, media, sounds, readOnly, edit }} />
      <MediaList
        entries={sounds}
        current={row.voice?.item}
        label={t("story.pictures.pickVoice")}
        none={t("story.pictures.noSounds")}
        onPick={(item) => (edit(voiceOps(story, id, row.whole, item)), onDone())}
      />
      {row.voice && (
        <Remove label={t("story.pictures.removeVoice")} onClick={() => (edit(voiceOps(story, id, row.whole, null)), onDone())} />
      )}
    </>
  );
}

export function Remove({ label, onClick }: { label: string; onClick(): void }) {
  return (
    <button type="button" className="ps-add-row" onClick={onClick}>
      <X size={13} />
      {label}
    </button>
  );
}

function Percent({ value, onSave }: { value: number; onSave(share: number): void }) {
  const t = useT();
  const [draft, setDraft] = useState(String(value));
  const save = () => {
    const at = Math.round(Number(draft.replace("%", "")));
    if (at >= 0 && at < 100 && at !== value) onSave(at / 100);
    else setDraft(String(value));
  };
  return (
    <input
      className="ps-input"
      inputMode="numeric"
      value={draft}
      aria-label={t("story.pictures.at")}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === "Enter" && save()}
    />
  );
}

/** One sound at a time; asking for the one that plays stops it. */
export function useOneSound(projectId: string) {
  const [playing, setPlaying] = useState<string | null>(null);
  const sound = useRef<{ element: HTMLAudioElement; url: string } | null>(null);
  const stop = () => {
    sound.current?.element.pause();
    if (sound.current) URL.revokeObjectURL(sound.current.url);
    sound.current = null;
    setPlaying(null);
  };
  useEffect(() => stop, []);
  const play = async (asset: string) => {
    const again = playing === asset;
    stop();
    if (again) return;
    try {
      const url = URL.createObjectURL(await creationClient(projectId).blob(asset));
      const element = new Audio(url);
      sound.current = { element, url };
      element.onended = stop;
      setPlaying(asset);
      await element.play();
    } catch {
      stop(); // the file is gone, or another one was asked for meanwhile
    }
  };
  return { playing, play: (asset: string) => void play(asset) };
}

function MediaRow({ entry, current, onPick }: { entry: MediaCandidate; current: boolean; onPick(): void }) {
  const t = useT();
  return (
    <button type="button" role="option" aria-selected={current} className={`ps-picker-row${current ? " is-current" : ""}`} onClick={onPick}>
      {entry.seconds === null || entry.moves ? (
        <Thumb asset={entry.asset} className={entry.landscape ? "is-landscape" : "is-portrait"} />
      ) : (
        <Volume2 size={16} />
      )}
      <span className="ps-picker-text">
        <b title={entry.title}>{entry.title || t("story.inspector.source.untitled")}</b>
        {entry.seconds !== null && <span className="ps-picker-meta">{formatClipLength(entry.seconds)}</span>}
      </span>
      {current && (
        <span className="ps-picker-current">
          <Check size={13} />
          {t("story.source.picker.current")}
        </span>
      )}
    </button>
  );
}
