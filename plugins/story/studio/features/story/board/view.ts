/**
 * How one moves on the board: flying to a scene and back, and knowing where one is. The place in the story (storyNav: the whole of it, or a
 * scene) and the view say the same: whoever goes to a place flies there, and whoever moves the board by hand is where the board shows.
 */
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useReactFlow, useStoreApi } from "@xyflow/react";
import { arrive, storyNav, type Place } from "../storyNav.ts";
import { NEAR } from "../StoryNodes.tsx";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface View {
  x: number;
  y: number;
  zoom: number;
}
/** Under half a second, and it lands softly. */
export const FLIGHT = 440;
const ease = (t: number) => 1 - (1 - t) ** 3;
/** The row of tools at the foot covers nothing one has flown to. */
const ROOM = { side: 26, top: 40, foot: 74 };
const KEY = (project: string) => `pominis.view:${project}`;
export const placeKey = (place: Place) => (place.level === "scene" ? place.scene : "story");

/** The view of a frame: all of it when it can be read then, else as wide as the window, from its first line on. */
export function viewOf(box: Box, area: { width: number; height: number }, most = 1): View {
  const [width, height] = [area.width - 2 * ROOM.side, area.height - ROOM.top - ROOM.foot];
  const whole = Math.min(width / box.width, height / box.height, most);
  const wide = Math.min(width / box.width, most);
  const zoom = whole >= wide * 0.82 ? whole : wide;
  return {
    zoom,
    x: (area.width - box.width * zoom) / 2 - box.x * zoom,
    y: box.height * zoom <= height ? ROOM.top + (height - box.height * zoom) / 2 - box.y * zoom : ROOM.top - box.y * zoom,
  };
}
/** What their canvas opens under a card that is chosen alone: its box, as high as this on the screen. */
const PANEL = 216;
/** The shots of a scene (../../../../film.mjs), three rows of them at once, with room above for the bar their canvas has at a group. `alone`: one card, with its box under it. */
export function shotsView(box: Box, { clientWidth, clientHeight }: { clientWidth: number; clientHeight: number }, alone = false): View {
  const above = 128;
  const high = clientHeight - above - ROOM.foot - (alone ? PANEL : 0);
  const zoom = Math.max(0.2, Math.min((clientWidth - 2 * ROOM.side) / box.width, high / Math.min(box.height, 1340), 1));
  return { zoom, x: (clientWidth - box.width * zoom) / 2 - box.x * zoom, y: above - box.y * zoom };
}
export function wholeView(box: Box, area: { width: number; height: number }): View {
  const zoom = Math.min((area.width - 48) / box.width, (area.height - ROOM.top - ROOM.foot) / box.height, 0.36);
  return {
    zoom,
    x: (area.width - box.width * zoom) / 2 - box.x * zoom,
    y: ROOM.top + (area.height - ROOM.top - ROOM.foot - box.height * zoom) / 2 - box.y * zoom,
  };
}

export function useBoardView({
  project,
  place,
  boxes,
  order,
  onHand,
  above,
  foot = 0,
}: {
  /** So much of its foot is covered besides the row of tools. */ foot?: number;
  /** Where the people stand above the plot, from the page that has laid them there. */ above: { current: number | null };
  project: string | null;
  place: Place;
  /** Every card of the story by its id. */ boxes: Readonly<Record<string, Box>>;
  /** Its scenes. */ order: readonly string[];
  /** Somebody moves the board themselves. */ onHand(): void;
}) {
  const flow = useReactFlow();
  const store = useStoreApi();
  const now = useRef({ boxes, order, onHand, project });
  now.current = { boxes, order, onHand, project };
  /** The place the view shows already: going there moves nothing. */
  const shown = useRef<string | null>(null);
  /** Where one was over the whole story before going in. */
  const away = useRef<View | null>(null);
  const flying = useRef(0);
  /** What one sees of the board: on a narrow one the row of tools has a row of its own (StoryPage.tsx `narrow`), which covers more of its foot. */
  const area = useCallback(() => {
    const { width, height } = store.getState();
    return { width, height: (width && width < 770 ? height - 52 : height) - foot };
  }, [store, foot]);
  const [near, setNear] = useState(false);
  const [sight, setSight] = useState<readonly string[]>([]);
  // which face the cards show changes on the way, by one attribute and without drawing anything anew
  useEffect(() => {
    let was: boolean | null = null;
    const look = () => {
      const now = store.getState().transform[2] > NEAR;
      if (now !== was) (store.getState().domNode as HTMLElement | null)?.closest(".ps-board")?.toggleAttribute("data-near", (was = now));
    };
    look();
    return store.subscribe(look);
  }, [store]);
  /** What has to be read from afar is written as large as the eye needs it (board.css: `--inv`); what cannot be read then is left out. */
  const size = useCallback(
    (zoom: number) => {
      const board = (store.getState().domNode as HTMLElement | null)?.closest<HTMLElement>(".ps-board");
      if (!board) return;
      board.style.setProperty("--inv", String(Math.round((1 / Math.max(0.05, Math.min(1, zoom))) * 100) / 100));
      board.toggleAttribute("data-tiny", zoom < 0.22);
    },
    [store],
  );
  const fly = useCallback(
    (view: View, duration = FLIGHT) => {
      size(view.zoom);
      const mine = (flying.current = performance.now());
      const root = (store.getState().domNode as HTMLElement | null)?.querySelector<HTMLElement>(".react-flow__viewport");
      const board = root?.closest(".ps-board");
      if (root && duration) root.style.willChange = "transform";
      // what stands at a card (bars, the assistant's pointer) comes back when one has landed: measuring on the way costs frames
      if (duration) board?.setAttribute("data-flying", "");
      const done = () => {
        if (flying.current !== mine) return;
        flying.current = 0;
        if (root) root.style.willChange = "";
        board?.removeAttribute("data-flying");
        window.dispatchEvent(new Event("pominis:landed"));
        settle(false);
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) duration = 0;
      void flow.setViewport(view, duration ? { duration, ease, interpolate: "linear" } : undefined);
      window.setTimeout(done, duration + 40);
    },
    [flow, store, size],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const everything = useCallback((): Box | null => {
    const ids = flow
      .getNodes()
      .filter((node: { hidden?: boolean }) => !node.hidden)
      .map((node: { id: string }) => node.id);
    const box = ids.length ? (flow.getNodesBounds(ids) as Box) : null;
    if (!box?.width) return null;
    // who is in the story stands above the plot, also when nobody has said yet what they look like (cast.ts): the first view leaves them their room
    const plot = Object.values(now.current.boxes);
    const top = plot.length ? Math.min(box.y, above.current ?? Math.min(...plot.map((one) => one.y)) - 800) : box.y;
    return { ...box, y: top, height: box.height + box.y - top };
  }, [flow]);
  const all = useCallback(
    (duration = FLIGHT) => {
      const box = everything();
      if (box) fly(wholeView(box, area()), duration);
    },
    [everything, fly, area],
  );
  const showBox = useCallback((box: Box, most = 1, duration = FLIGHT) => fly(viewOf(box, area(), most), duration), [fly, area]);
  /** Moves only as far as it takes to have something in sight. */
  const keepIn = useCallback(
    (box: Box) => {
      const { x, y, zoom } = flow.getViewport();
      const { width, height } = area();
      const at = {
        left: box.x * zoom + x,
        top: box.y * zoom + y,
        right: (box.x + box.width) * zoom + x,
        bottom: (box.y + box.height) * zoom + y,
      };
      const dx = at.right > width - 24 ? Math.max(24 - at.left, width - 24 - at.right) : at.left < 24 ? 24 - at.left : 0;
      const dy = at.bottom > height - 124 ? Math.max(44 - at.top, height - 124 - at.bottom) : at.top < 44 ? 44 - at.top : 0;
      if (dx || dy) fly({ x: x + dx, y: y + dy, zoom }, 220);
    },
    [flow, area, fly],
  );

  /** Where the board stands is where one is: near, the scene in the middle; far, the whole story. */
  const settle = useCallback(
    (hand: boolean) => {
      const { project, boxes, order } = now.current;
      if (!project) return;
      const view = flow.getViewport() as View;
      const { width, height } = area();
      if (!width) return;
      size(view.zoom);
      const there =
        view.zoom > NEAR
          ? order.filter((id) => {
              const box = boxes[id];
              return (
                box &&
                box.x * view.zoom + view.x < width + 60 &&
                (box.x + box.width) * view.zoom + view.x > -60 &&
                box.y * view.zoom + view.y < height + 60 &&
                (box.y + box.height) * view.zoom + view.y > -60
              );
            })
          : [];
      startTransition(() => (setNear(view.zoom > NEAR), setSight((was) => (was.join() === there.join() ? was : there))));
      let to: Place = { level: "story" };
      if (view.zoom > NEAR) {
        let most = 0;
        for (const id of order) {
          const box = boxes[id];
          if (!box) continue;
          const [left, top] = [box.x * view.zoom + view.x, box.y * view.zoom + view.y];
          const seen =
            Math.max(0, Math.min(width, left + box.width * view.zoom) - Math.max(0, left)) *
            Math.max(0, Math.min(height, top + box.height * view.zoom) - Math.max(0, top));
          // a strip of it at the edge is not where one is
          if (seen > most && seen > width * height * 0.22) [most, to] = [seen, { level: "scene", scene: id }];
        }
      } else away.current = view;
      try {
        sessionStorage.setItem(KEY(project), JSON.stringify({ ...view, width, height, place: placeKey(to) }));
      } catch {
        /* until the page is left */
      }
      if (!hand || placeKey(storyNav().place) === placeKey(to)) return;
      shown.current = placeKey(to);
      arrive(to);
    },
    [flow, area, size],
  );

  // going to a place is flying there
  const key = placeKey(place);
  const ready = useRef(false);
  const visit = useCallback(
    (to: Place, duration = FLIGHT) => {
      shown.current = placeKey(to);
      if (to.level === "scene") {
        const box = now.current.boxes[to.scene];
        if (box) showBox(box, 1, duration);
        return;
      }
      if (away.current) fly(away.current, duration);
      else all(duration);
    },
    [showBox, fly, all],
  );
  useEffect(() => {
    if (ready.current && shown.current !== key) visit(place);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The first view, once everything is measured: where one was in this window, else the whole story. */
  const begin = useCallback(() => {
    if (ready.current || !now.current.project) return;
    ready.current = true;
    let kept: (View & { width: number; height: number; place: string }) | null = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(KEY(now.current.project)) ?? "null");
    } catch {
      /* from the beginning */
    }
    const at = storyNav().place;
    if (kept && kept.place === placeKey(at)) {
      const { width, height } = area();
      shown.current = kept.place;
      fly({ zoom: kept.zoom, x: kept.x + (width - kept.width) / 2, y: kept.y + (height - kept.height) / 2 }, 0);
    } else visit(at, 0);
  }, [area, fly, visit]);
  const again = useCallback(() => {
    ready.current = false;
  }, []);
  /** The cards stand elsewhere now: who goes back sees all of them. */
  const forget = useCallback(() => {
    away.current = null;
  }, []);
  /** The view stays as somebody has it: a story that begins under their hands. */
  const here = useCallback(() => {
    if (ready.current) return;
    ready.current = true;
    shown.current = placeKey(storyNav().place);
    settle(false);
  }, [settle]);

  const onMoveStart = useCallback(
    (event: unknown) => {
      if (event) {
        flying.current = 0;
        (store.getState().domNode as HTMLElement | null)?.closest(".ps-board")?.removeAttribute("data-flying");
        window.dispatchEvent(new Event("pominis:landed"));
        now.current.onHand();
      }
    },
    [store],
  );
  const onMoveEnd = useCallback(
    (event: unknown) => {
      if (!flying.current) settle(Boolean(event) || true);
    },
    [settle],
  );
  return { near, sight, fly, forget, all, showBox, keepIn, begin, again, here, onMoveStart, onMoveEnd, isFlying: () => flying.current > 0 };
}
