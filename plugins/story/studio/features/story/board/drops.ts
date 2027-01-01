/**
 * Pictures between the plot and the loose things on the board: a loose one let go on a line belongs to that line, one drawn out of a scene
 * lies on the board. The rest of dragging is the canvas's own.
 */
import { useEffect, useRef } from "react";

export type LineAt = { scene: string; line: number };
/** The line under a point, whatever lies over it. */
export function lineAt(x: number, y: number): (LineAt & { element: HTMLElement }) | null {
  for (const one of document.elementsFromPoint(x, y)) {
    const element = one.closest<HTMLElement>("[data-line]");
    const scene = element?.closest<HTMLElement>(".react-flow__node-scene")?.dataset.id;
    if (element && scene) return { scene, line: Number(element.dataset.line), element };
  }
  return null;
}
let lit: HTMLElement | null = null;
export function light(element: HTMLElement | null) {
  if (lit === element) return;
  lit?.removeAttribute("data-drop");
  element?.setAttribute("data-drop", "");
  lit = element;
}
export const pointOf = (event: MouseEvent | TouchEvent): { x: number; y: number } => {
  const at = "changedTouches" in event ? event.changedTouches[0] : event;
  return { x: at.clientX, y: at.clientY };
};

/** A picture of a scene taken by the pointer: `onDrop` hears where it was let go, on a line or on the bare board. */
export function useDrops(
  root: { current: HTMLElement | null },
  off: boolean,
  onDrop: (from: { scene: string; place: number }, to: LineAt | { x: number; y: number }) => void,
) {
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => {
    const element = root.current;
    if (!element || off) return;
    let held: { x: number; y: number; from: { scene: string; place: number }; tile: HTMLElement; ghost: HTMLElement | null } | null = null;
    const down = (event: PointerEvent) => {
      const tile = event.button === 0 ? (event.target as Element).closest<HTMLElement>("[data-picture-of]") : null;
      const [scene, place] = tile?.dataset.pictureOf?.split(".") ?? [];
      held = tile ? { x: event.clientX, y: event.clientY, from: { scene, place: Number(place) }, tile, ghost: null } : null;
    };
    const move = (event: PointerEvent) => {
      if (!held) return;
      if (!held.ghost) {
        if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < 7) return;
        const box = held.tile.getBoundingClientRect();
        const ghost = held.tile.querySelector("img")?.cloneNode() as HTMLImageElement | undefined;
        if (!ghost) return void (held = null);
        ghost.className = "pb-ghost";
        Object.assign(ghost.style, { width: `${box.width}px`, height: `${box.height}px` });
        document.body.append(ghost);
        held.ghost = ghost;
        held.tile.toggleAttribute("data-taken", true);
      }
      held.ghost.style.transform = `translate(${event.clientX + 10}px, ${event.clientY + 10}px)`;
      light(lineAt(event.clientX, event.clientY)?.element ?? null);
    };
    const end = (event: PointerEvent | null) => {
      const was = held;
      held = null;
      light(null);
      if (!was?.ghost) return;
      was.ghost.remove();
      was.tile.removeAttribute("data-taken");
      // the press that dragged is no press on the picture
      const swallow = (click: MouseEvent) => (click.stopPropagation(), click.preventDefault());
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      if (!event) return;
      const line = lineAt(event.clientX, event.clientY);
      if (line) drop.current(was.from, { scene: line.scene, line: line.line });
      else if (document.elementFromPoint(event.clientX, event.clientY)?.closest(".react-flow__pane"))
        drop.current(was.from, { x: event.clientX, y: event.clientY });
    };
    const up = (event: PointerEvent) => end(event);
    const stop = (event: KeyboardEvent) => {
      if (event.key === "Escape" && held?.ghost) {
        event.stopImmediatePropagation();
        end(null);
      }
    };
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", stop, true);
    return () => {
      end(null);
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", stop, true);
    };
  }, [root, off]);
}
