import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { MenuButton } from "./board/Bars.tsx";
import { useT } from "./host.ts";
import { useClipPicker } from "./SceneForms.tsx";

export interface SceneBarProps {
  title: string;
  readOnly: boolean;
  isStart: boolean;
  /** Counts up when the name is asked for with the keyboard. */
  name: number;
  onOpen(): void;
  onPlay(): void;
  onCut(): void;
  /** Its pictures, while some are still to be drawn: a button with their price. */
  draw?: ReactNode;
  onRename(title: string): void;
  onCopy(): void;
  onStart(): void;
  onDelete(): void;
  /** It is several clips: each can be a scene of its own. */
  onSingle: (() => void) | null;
  /** Nothing is in it yet: what it is to be, asked here as in the scene itself. */
  empty: { onFilms(files: File[]): void; onMake(): void; onPictures(): void } | null;
}

/** Below the scene that is chosen on the map: open it, play from it, and the rarer things behind the dots. Nothing of its inside is told here. */
export function SceneBar({ title, readOnly, isStart, name, draw, ...on }: SceneBarProps) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const asked = useRef(name);
  const clips = useClipPicker((files) => on.empty?.onFilms(files));
  useEffect(() => {
    if (name !== asked.current && name) setDraft(title);
    asked.current = name;
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  if (draft !== null) {
    const done = (save: boolean) => (save && on.onRename(draft), setDraft(null));
    return (
      <div className="pb-bar ps-scene-bar" ref={bar}>
        <input
          autoFocus
          value={draft}
          maxLength={80}
          aria-label={t("story.inspector.name")}
          data-testid="scene-name"
          onFocus={(event) => event.target.select()}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => done(true)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if ((event.key === "Enter" && !event.nativeEvent.isComposing) || event.key === "Escape") done(event.key === "Enter");
          }}
        />
      </div>
    );
  }
  return (
    <div className="pb-bar ps-scene-bar" ref={bar} role="toolbar" aria-label={title} data-testid="scene-bar">
      {on.empty && !readOnly ? (
        <>
          <button type="button" className="is-main" data-testid="bar-upload" onClick={clips.pick}>
            {t("story.form.upload")}
          </button>
          <button type="button" data-testid="bar-make" onClick={on.empty.onMake}>
            {t("story.form.make")}
          </button>
          <button type="button" data-testid="bar-pictures" onClick={on.empty.onPictures}>
            {t("story.form.pictures")}
          </button>
          {clips.field}
        </>
      ) : (
        <>
          <button type="button" className="is-main" data-testid="scene-open" onClick={on.onOpen}>
            {t("story.board.near")}
          </button>
          <button type="button" data-testid="scene-play" onClick={on.onPlay}>
            {t("story.scene.playFrom")}
          </button>
          <button type="button" data-testid="scene-cut" onClick={on.onCut}>
            {t("story.board.cut")}
          </button>
          {!readOnly && draw}
        </>
      )}
      {!readOnly && (
        <MenuButton
          aria-label={t("story.room.more")}
          data-testid="scene-more"
          items={[
            { id: "rename", label: t("story.scene.rename"), onSelect: () => setDraft(title) },
            { id: "copy", label: t("story.scene.copy"), onSelect: on.onCopy },
            ...(on.onSingle ? [{ id: "single", label: t("story.board.single"), onSelect: on.onSingle }] : []),
            ...(isStart ? [] : [{ id: "start", label: t("story.scene.start"), onSelect: on.onStart }]),
            { id: "line", separator: true as const },
            { id: "delete", label: t("story.scene.delete"), danger: true, onSelect: on.onDelete },
          ]}
        >
          <Ellipsis size={14} />
        </MenuButton>
      )}
    </div>
  );
}
