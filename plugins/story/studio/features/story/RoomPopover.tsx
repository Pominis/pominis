import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useStore } from "@xyflow/react";
import { Popover, useT } from "./host.ts";

/** Over the board, not on it: what stands there keeps its size however near one is. */
export const FloatsContext = createContext<HTMLElement | null>(null);
/** Clicks and keys in a float are its own: to React it still is a part of the card it belongs to. */
const own = (event: { stopPropagation(): void }) => event.stopPropagation();
const apart = { onClick: own, onDoubleClick: own, onPointerDown: own, onMouseDown: own, onContextMenu: own };

/** The bar at a card or a picture, which stays there while the board moves: below it, above it when there is more room there. What opens from it is OpenFilm's Popover (`At`). */
export function Float({
  find,
  className = "",
  children,
  ...rest
}: {
  find(): Element | null;
  className?: string;
  children: ReactNode;
  role?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  const floats = useContext(FloatsContext);
  const view = useStore((state: { transform: [number, number, number] }) => state.transform.join(" "));
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(() => setSize((n) => n + 1));
    watch.observe(box.current);
    const landed = () => setSize((n) => n + 1);
    window.addEventListener("pominis:landed", landed);
    return () => (watch.disconnect(), window.removeEventListener("pominis:landed", landed));
  }, [floats]);
  useLayoutEffect(() => {
    const element = box.current;
    if (element && floats?.closest("[data-flying]")) return void (element.style.visibility = "hidden");
    const at = find()?.getBoundingClientRect();
    const room = floats?.getBoundingClientRect();
    if (!element || !room) return;
    if (!at) return void (element.style.visibility = "hidden");
    const [width, height] = [element.offsetWidth, element.offsetHeight];
    const wide = room.width - (floats!.closest(".ps-board")!.matches(':not([data-right-panel="none"]), :has(~ .pb-list)') ? 348 : 0); // clear of the panel at the right
    const left = Math.max(8, Math.min(wide - width - 8, at.left - room.left + at.width / 2 - Math.min(width, 420) / 2));
    const [below, above, foot] = [
      at.bottom - room.top + 9,
      at.top - room.top - height - 9,
      room.height - (floats!.closest("[data-narrow=least]") ? 126 : 70),
    ]; // clear of the row of tools
    const top = below + height <= foot || above < 8 ? Math.min(below, Math.max(8, foot - height)) : above;
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(top)}px`;
    // what it belongs to is out of sight: so is it
    element.style.visibility =
      at.bottom < room.top || at.top > room.bottom || at.right < room.left || at.left > room.right ? "hidden" : "visible";
  }, [view, size, floats, find]);
  return (
    floats &&
    createPortal(
      <div ref={box} className={`pb-float ${className}`} {...apart} {...rest}>
        {children}
      </div>,
      floats,
    )
  );
}

/** Escape and a press on something that is no such thing close the bar at a picture. */
function useCloses(find: () => HTMLElement | null, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  const target = useRef(find);
  target.current = find;
  useEffect(() => {
    let from: { x: number; y: number } | null = null;
    const down = (event: PointerEvent) => void (from = { x: event.clientX, y: event.clientY });
    const press = (event: MouseEvent) => {
      const at = event.target as Element;
      // the board was moved, not pressed; the chat and the bars around are no part of it
      if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 5) return;
      if (at.closest(".react-flow") && !at.closest("[data-anchor], .ps-heard, dialog, .pb-float")) close.current();
    };
    const key = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        !(event.target instanceof Element) ||
        event.target.closest("[data-studio-host-panel], .cv-grow, dialog, textarea.ps-words, [data-line] textarea")
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const back = target.current();
      close.current();
      back?.focus({ preventScroll: true });
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("click", press, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("click", press, true);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
}

/** What is chosen inside a scene, at its place: a picture with its bar (`bare`), which stays while one writes about it in the chat; everything else in OpenFilm's Popover, whose place it is as the board moves. */
export function RoomPopover({
  scene,
  anchor,
  label,
  bare = false,
  children,
  onClose,
}: {
  scene: string;
  /** The element it belongs to, by its `data-anchor`. */ anchor: string;
  label: string;
  bare?: boolean;
  children: ReactNode;
  onClose(): void;
}) {
  const t = useT();
  const floats = useContext(FloatsContext);
  const find = useRef(() => null as HTMLElement | null);
  find.current = () =>
    floats?.parentElement?.querySelector<HTMLElement>(
      `.react-flow__node[data-id="${CSS.escape(scene)}"] [data-anchor="${CSS.escape(anchor)}"]`,
    ) ?? null;
  const [look] = useState(() => () => find.current());
  if (bare)
    return (
      <Bare look={look} label={label} onClose={onClose}>
        {children}
      </Bare>
    );
  return (
    <At find={look} onClose={onClose}>
      <section className="pominis pb-pop ps-room-side ps-story-parts" aria-label={label} data-testid="room-side">
        <div className="ps-panel-head">
          <h2 title={label}>{label}</h2>
          <button type="button" className="cw-icon-button ps-panel-close" aria-label={t("story.inspector.close")} onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="ps-panel-body">{children}</div>
      </section>
    </At>
  );
}
function Bare({ look, label, children, onClose }: { look(): HTMLElement | null; label: string; children: ReactNode; onClose(): void }) {
  useCloses(look, onClose);
  return (
    <Float find={look} className="is-bare" aria-label={label} role="toolbar" data-testid="room-side">
      {children}
    </Float>
  );
}
/** The board without the row of tools and the panel at its right: where a box may stand. */
function freeRoom(floats: HTMLElement): { left: number; top: number; right: number; bottom: number } {
  const room = floats.getBoundingClientRect();
  const tools = document.querySelector(".pominis-tool")?.parentElement?.getBoundingClientRect();
  const beside = floats.closest(".ps-board")!.matches(':not([data-right-panel="none"]), :has(~ .pb-list)') ? 348 : 0;
  return {
    left: room.left + 8,
    top: room.top + 8,
    right: room.right - 8 - beside,
    bottom: Math.min(room.bottom, tools?.height ? tools.top : room.bottom) - 8,
  };
}
/** What stands in their Popover keeps inside the board, as high as that allows: under what it belongs to, above it, beside it, and only where nothing else is left over it. */
function Within({ spot, floats, children }: { spot: { current: Element | null }; floats: HTMLElement | null; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || !floats) return;
    const put = () => {
      const at = spot.current?.getBoundingClientRect();
      if (!at) return;
      const room = freeRoom(floats);
      element.style.transform = "";
      element.style.setProperty("--popover-max-h", `${Math.max(180, Math.floor(room.bottom - room.top))}px`);
      const { left, top, width, height } = element.getBoundingClientRect();
      const across = Math.max(room.left, Math.min(at.left, room.right - width));
      const down = Math.max(room.top, Math.min(at.top, room.bottom - height));
      const [x, y] =
        at.bottom + 6 + height <= room.bottom
          ? [across, Math.max(room.top, at.bottom + 6)]
          : at.top - 6 - height >= room.top
          ? [across, Math.min(room.bottom - height, at.top - 6 - height)]
          : at.right + 8 + width <= room.right
          ? [Math.max(room.left, at.right + 8), down]
          : at.left - 8 - width >= room.left
          ? [at.left - 8 - width, down]
          : [across, Math.max(room.top, Math.min(at.bottom + 6, room.bottom - height))];
      element.style.transform = `translate(${Math.round(x - left)}px, ${Math.round(y - top)}px)`;
    };
    put();
    const watch = new ResizeObserver(put);
    watch.observe(element);
    const later = () => requestAnimationFrame(put); // after theirs
    window.addEventListener("scroll", later, true);
    window.addEventListener("resize", later);
    return () => {
      watch.disconnect();
      window.removeEventListener("scroll", later, true);
      window.removeEventListener("resize", later);
    };
  }, [spot, floats]);
  return <div ref={box}>{children}</div>;
}
/** OpenFilm's Popover at an element of the board: it goes along when the board moves, and away when that element is out of sight. */
export function At({ find, children, onClose }: { find(): Element | null; children: ReactNode; onClose(): void }) {
  const floats = useContext(FloatsContext);
  const view = useStore((state: { transform: [number, number, number] }) => state.transform.join(" "));
  const spot = useRef<HTMLElement | null>(null);
  spot.current = find() as HTMLElement | null;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const [at, room] = [spot.current?.getBoundingClientRect(), floats?.getBoundingClientRect()];
    if (!at || !room || at.bottom < room.top || at.top > room.bottom || at.right < room.left || at.left > room.right) close.current();
    else window.dispatchEvent(new Event("scroll")); // it looks for its place again
  }, [view, floats]);
  return (
    <Popover
      open
      trigger={null}
      anchorRef={spot}
      placement="auto"
      clampToViewport
      onOpenChange={() => {
        // a press on what it belongs to closes it by itself, and one speaks about it in the chat while it is open
        const event = window.event;
        const at = event?.type === "pointerdown" ? (event.target as Element) : null;
        if (at && (spot.current?.contains(at) || at.closest("[data-studio-host-panel]"))) return;
        close.current();
        if (event?.type === "keydown") spot.current?.focus({ preventScroll: true });
      }}
    >
      <Within spot={spot} floats={floats}>
        {children}
      </Within>
    </Popover>
  );
}
