import { useEffect, useState } from "react";
import { ContextMenu, useT } from "./host.ts";
import type { NewKind } from "./model/graphView.ts";
import { SIGNS } from "./signs.ts";

/** One of a few values, side by side. */
export function Segmented<T extends string | number>({
  value,
  options,
  disabled,
  label,
  onChange,
}: {
  value: T | null;
  options: ReadonlyArray<{ value: T; label: string }>;
  disabled: boolean;
  label: string;
  onChange(value: T): void;
}) {
  return (
    <div className="ps-segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={option.value === value ? "is-active" : ""}
          disabled={disabled}
          onClick={() => option.value !== value && onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** "New scene / new choice / new ending here", at the point a line was dropped on empty space. */
export function CreateMenu({ x, y, onPick, onClose }: { x: number; y: number; onPick(kind: NewKind): void; onClose(): void }) {
  const t = useT();
  const row = (kind: NewKind, label: string) => {
    const Sign = SIGNS[kind];
    return { id: kind, icon: <Sign size={15} />, label, onSelect: () => onPick(kind) };
  };
  return (
    <ContextMenu
      x={x}
      y={y}
      onClose={() => onClose()}
      items={[
        row("scene", t("story.menu.scene")),
        row("choice", t("story.menu.choice")),
        row("branch", t("story.kind.branch")),
        row("ending", t("story.menu.ending")),
      ]}
    />
  );
}

/** The dashed line from a port to the pointer while "Link it" waits for a click. */
export function ConnectLine({ node, handle }: { node: string; handle: string }) {
  const [line, setLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  useEffect(() => {
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const port = document.querySelector(
        `.react-flow__node[data-id="${CSS.escape(node)}"] .react-flow__handle[data-handleid="${CSS.escape(handle)}"]`,
      );
      if (!port || !pointer) return setLine(null);
      const rect = port.getBoundingClientRect();
      setLine({ x1: rect.left + rect.width / 2, y1: rect.top + rect.height / 2, x2: pointer.x, y2: pointer.y });
    };
    const move = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, [node, handle]);
  if (!line) return null;
  const dx = Math.max(40, Math.abs(line.x2 - line.x1) / 2);
  return (
    <svg className="ps-connect-line" aria-hidden="true">
      <path d={`M${line.x1} ${line.y1} C${line.x1 + dx} ${line.y1} ${line.x2 - dx} ${line.y2} ${line.x2} ${line.y2}`} />
      <circle cx={line.x2} cy={line.y2} r={4} />
    </svg>
  );
}
