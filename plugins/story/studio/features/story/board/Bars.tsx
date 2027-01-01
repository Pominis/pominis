/** The small bar at a card that is chosen: what one does with it most, the rest behind its settings. (A scene's is SceneBar.tsx, a picture's PictureTools.tsx.) */
import { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { useStore } from "@xyflow/react";
import { ContextMenu, useT } from "../host.ts";
import { LIMITS, type Story } from "../core/index.ts";
import { finished, kindsOf, type KindId } from "../model/kinds.ts";

const Bar = ({ label, id, children }: { label: string; id: string; children: ReactNode }) => (
  <div className="pb-bar" role="toolbar" aria-label={label} data-testid={id}>
    {children}
  </div>
);
const TIMES = [0, 2, 3, 5, 6, 8, 10, 15, 20, 30];

/** What a card can be besides words on buttons, for its bar and for the menu of the right button: the same rows, with a tick at what it is. */
export function kindRows(story: Story, id: string, t: ReturnType<typeof useT>, onKind: (kind: KindId) => void) {
  const rows = kindsOf(story, id).map(({ id: kind, on, off }) => ({
    id: kind as string,
    label: t(`story.kinds.${kind}`),
    note: t(`story.kinds.${kind}.note`),
    checked: on,
    disabled: off as boolean | undefined,
    onSelect: () => onKind(kind),
  }));
  const full = (story.nodes[id] as { options?: unknown[] }).options?.length === LIMITS.options; // the assistant writes this one: the sentence begins in the message box, about this choice (src/bench.tsx)
  return story.nodes[id].kind === "choice" && finished(story)
    ? [
        ...rows,
        {
          id: "whatif",
          label: t("story.kinds.whatif"),
          note: t("story.kinds.whatif.note"),
          checked: false,
          disabled: full,
          onSelect: () => void window.dispatchEvent(new CustomEvent("pominis:whatif", { detail: { id } })),
        },
      ]
    : rows;
}
/** A button that opens OpenFilm's menu under it. */
export function MenuButton({
  items,
  children,
  ...button
}: { items: Parameters<typeof ContextMenu>[0]["items"] } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const [at, setAt] = useState<{ x: number; y: number; top: number } | null>(null);
  const own = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={own}
        type="button"
        aria-haspopup="menu"
        aria-expanded={at !== null}
        {...button}
        onClick={() => {
          const box = own.current!.getBoundingClientRect();
          setAt(at ? null : { x: box.left, y: box.bottom + 6, top: box.top - 6 });
        }}
      >
        {children}
      </button>
      {at && (
        <ContextMenu
          x={at.x}
          y={at.y}
          flipTo={at.top}
          trigger={own}
          onClose={(escape) => {
            setAt(null);
            if (escape) own.current?.focus({ preventScroll: true });
          }}
          items={items}
        />
      )}
    </>
  );
}
const KindsButton = ({ story, id, label, onKind }: { story: Story; id: string; label: string; onKind(kind: KindId): void }) => (
  <MenuButton data-testid="card-kinds" items={kindRows(story, id, useT(), onKind)}>
    {label} <ChevronDown size={11} />
  </MenuButton>
);

export function ChoiceBar({
  title,
  story,
  id,
  timer,
  near,
  readOnly,
  placing,
  settings,
  ...on
}: {
  title: string;
  story: Story;
  id: string;
  onKind(kind: KindId): void;
  timer: number | null;
  near: boolean;
  readOnly: boolean;
  placing: boolean;
  settings: boolean;
  onNear(): void;
  onTimer(seconds: number | null): void;
  onPlace(): void;
  onSettings(): void;
  onDelete(): void;
}) {
  const t = useT();
  return (
    <Bar label={title} id="choice-bar">
      {!near && (
        <button type="button" className="is-main" data-testid="choice-near" onClick={on.onNear}>
          {t("story.board.options")}
        </button>
      )}
      <button type="button" aria-expanded={placing} data-testid="choice-place" onClick={on.onPlace}>
        {t("story.board.onPicture")}
      </button>
      <span className="pb-bar-pick">
        {t("story.board.timer")}
        <MenuButton
          disabled={readOnly}
          data-testid="choice-timer"
          items={[...new Set([...TIMES, timer ?? 0])]
            .sort((a, b) => a - b)
            .map((seconds) => ({
              id: String(seconds),
              label: seconds ? t("story.node.seconds", { count: seconds }) : t("story.board.noTimer"),
              checked: seconds === (timer ?? 0),
              onSelect: () => on.onTimer(seconds || null),
            }))}
        >
          {timer ? t("story.node.seconds", { count: timer }) : t("story.board.noTimer")} <ChevronDown size={11} />
        </MenuButton>
      </span>
      {!readOnly && <KindsButton story={story} id={id} label={t("story.kinds.choice")} onKind={on.onKind} />}
      <button type="button" aria-expanded={settings} data-testid="card-settings" onClick={on.onSettings}>
        {t("story.board.settings")}
      </button>
      {!readOnly && (
        <button
          type="button"
          className="is-gone"
          aria-label={t("story.scene.delete")}
          title={t("story.scene.delete")}
          onClick={on.onDelete}
        >
          <Trash2 size={14} />
        </button>
      )}
    </Bar>
  );
}
/** An ending, or a branch, which nobody sees. */
export function EndingBar({
  title,
  story,
  id,
  readOnly,
  settings,
  ...on
}: {
  title: string;
  story: Story;
  id: string;
  onKind(kind: KindId): void;
  readOnly: boolean;
  settings: boolean;
  onSettings(): void;
  /** Null: nothing leads to it yet. */
  onPlay: (() => void) | null;
  onDelete(): void;
}) {
  const t = useT();
  const ends = story.nodes[id].kind === "ending"; // else a branch: what decides there stands in its settings
  return (
    <Bar label={title} id="ending-bar">
      <button type="button" className="is-main" aria-expanded={settings} data-testid="card-settings" onClick={on.onSettings}>
        {t(ends ? "story.board.ending" : "story.board.settings")}
      </button>
      {ends && !readOnly && <KindsButton story={story} id={id} label={t("story.kinds.ending")} onKind={on.onKind} />}
      {ends && on.onPlay && (
        <button type="button" onClick={on.onPlay}>
          {t("story.board.playTo")}
        </button>
      )}
      {!readOnly && (
        <button
          type="button"
          className="is-gone"
          aria-label={t("story.scene.delete")}
          title={t("story.scene.delete")}
          onClick={on.onDelete}
        >
          <Trash2 size={14} />
        </button>
      )}
    </Bar>
  );
}
export function PersonBar({
  name,
  look,
  open,
  onOpen,
  onSheets,
  onAll,
  onOwn,
}: {
  name: string;
  /** They have a picture of their own that can be changed. */ look: boolean;
  open: boolean;
  onOpen(): void;
  onSheets: (() => void) | null;
  onAll(): void;
  /** A picture from this computer is their face. */ onOwn: ((file: File) => void) | null;
}) {
  const t = useT();
  const file = useRef<HTMLInputElement>(null);
  return (
    <Bar label={name} id="person-bar">
      <button type="button" className="is-main" aria-expanded={open} onClick={onOpen}>
        {t(look ? "story.board.look" : "story.board.voice")}
      </button>
      {onOwn && (
        <>
          <button type="button" data-testid="person-own" onClick={() => file.current?.click()}>
            {t("story.person.own")}
          </button>
          <input
            ref={file}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            data-testid="person-own-file"
            onChange={(event) => {
              const [one] = event.target.files ?? [];
              event.target.value = "";
              if (one) onOwn(one);
            }}
          />
        </>
      )}
      {onSheets && (
        <button type="button" data-testid="person-sheets" onClick={onSheets}>
          {t("story.board.sheets")}
        </button>
      )}
      <button type="button" onClick={onAll}>
        {t("story.board.castAll")}
      </button>
    </Bar>
  );
}
export function LooseBar({ name }: { name: string }) {
  const t = useT();
  return (
    <Bar label={name} id="loose-bar">
      <span>{t("story.board.looseHint")}</span>
    </Bar>
  );
}
/** Several scenes of clips that are chosen together. */
export function ManyBar({ onOne, onDelete }: { onOne(): void; onDelete(): void }) {
  const t = useT();
  return (
    <Bar label={t("story.board.oneScene")} id="many-bar">
      <button type="button" className="is-main" data-testid="one-scene" onClick={onOne}>
        {t("story.board.oneScene")}
      </button>
      <button type="button" className="is-gone" aria-label={t("story.scene.delete")} title={t("story.scene.delete")} onClick={onDelete}>
        <Trash2 size={14} />
      </button>
    </Bar>
  );
}
/** At the place where a line of the plot was pressed: something put between its two cards, or the line taken away. */
export function LineBar({ x, y, onAdd, onCut }: { x: number; y: number; onAdd(kind: "scene" | "choice"): void; onCut(): void }) {
  const t = useT();
  return (
    <div
      className="pb-float is-bare pb-line-bar"
      style={{ left: Math.max(8, x - 130), top: Math.max(44, y - 52) }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Bar label={t("story.line.bar")} id="line-bar">
        <button type="button" className="is-main" data-testid="line-scene" onClick={() => onAdd("scene")}>
          ＋ {t("story.line.scene")}
        </button>
        <button type="button" data-testid="line-choice" onClick={() => onAdd("choice")}>
          ＋ {t("story.line.choice")}
        </button>
        <button type="button" className="is-gone" data-testid="line-cut" onClick={onCut}>
          {t("story.line.cut")}
        </button>
      </Bar>
    </div>
  );
}
/** Under a clip that lies beside the story: into it, at one of the ways that lead nowhere yet, or as a scene of its own. */
export function ClipBar({
  width,
  ways,
  onPlace,
}: {
  /** Of the clip, on the board: smaller than the button there is none. */ width: number;
  ways: readonly { node: string; handle: string; label: string }[];
  onPlace(way: { node: string; handle: string } | null): void;
}) {
  const t = useT();
  const seen = useStore((state: { transform: [number, number, number] }) => state.transform[2] * width >= 72);
  if (!seen) return null;
  if (!ways.length)
    return (
      <button type="button" className="pb-into" data-testid="clip-into" onClick={() => onPlace(null)}>
        {t("story.clip.into")}
      </button>
    );
  return (
    <MenuButton
      className="pb-into"
      data-testid="clip-into"
      items={[
        ...ways.slice(0, 20).map((way) => ({ id: `${way.node}:${way.handle}`, label: way.label, onSelect: () => onPlace(way) })),
        { id: "line", separator: true as const },
        { id: "alone", label: t("story.clip.alone"), onSelect: () => onPlace(null) },
      ]}
    >
      {t("story.clip.into")}
    </MenuButton>
  );
}
