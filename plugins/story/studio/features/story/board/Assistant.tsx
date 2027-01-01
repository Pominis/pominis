/**
 * The assistant at work, seen as one sees another person on a board: its pointer at the scene and the line it is changing, a mark at what
 * it has changed. The view never goes there by itself: one follows it when one asks to (a button in the chat), and any movement of one's
 * own ends that; else a small sign at the edge says where it is.
 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "@xyflow/react";
import { linesOf, type SceneNode, type Story } from "../core/index.ts";
import { useT } from "../host.ts";
import { FloatsContext } from "../RoomPopover.tsx";
import { useNear } from "../StoryNodes.tsx";
import { plain } from "../model/storyText.ts";
import { PLANNED, unwritten } from "./places.ts";

export interface Spot {
  node: string;
  line: number | null;
}
type Marks = Readonly<Record<string, "new" | "words">>;
const NONE: Marks = {};
const linesOfScene = (story: Story, id: string) =>
  story.nodes[id]?.kind === "scene" ? linesOf(plain(story, (story.nodes[id] as SceneNode).text)).map((line) => line.whole) : [];

/** What a scene has beside its words, without the pictures the Studio draws for it by its plan (pictures.mjs): those are nobody's change. */
const beside = (story: Story, id: string) => {
  const clip = story.studio.clips[id];
  return JSON.stringify({ ...clip, pictures: (clip?.pictures ?? []).filter(({ item }) => !PLANNED.test(item)) });
};
/** What is different between two moments of a story: the cards, and in a scene the first line that changed. */
export function differences(before: Story, after: Story): Array<Spot & { fresh: boolean }> {
  return Object.keys(after.nodes).flatMap((id) => {
    const was = before.nodes[id];
    const clip = beside(before, id) !== beside(after, id);
    if (was && !clip && JSON.stringify(was) === JSON.stringify(after.nodes[id])) return [];
    const [old, now] = [was ? linesOfScene(before, id) : [], linesOfScene(after, id)];
    const at = now.findIndex((line, index) => line !== old[index]);
    return [{ node: id, line: at < 0 ? null : at + 1, fresh: !was }];
  });
}

export function useAssistantHere(story: Story | null, busy: boolean, adopts: number, goTo: (spot: Spot) => void) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const [marks, setMarks] = useState<Marks>(NONE);
  const [follow, setFollow] = useState(false);
  const now = useRef({ story, goTo });
  now.current = { story, goTo };
  const before = useRef<Story | null>(null);
  const seen = useRef(adopts);
  /** The story is being written for the first time: everything is new to the person, so nothing is marked as changed. */
  const first = useRef(false);
  // it says what it is about to do before the change is there (pominis/page/steps.ts)
  useEffect(() => {
    if (!busy) return;
    const heard = (event: Event) => {
      const { scene, old } = (event as CustomEvent<{ scene: string | null; old: string | null }>).detail;
      const { story } = now.current;
      if (!story) return;
      const words = old
        ?.replace(/\\n/g, "\n")
        .replace(/\\"/g, '"')
        .split("\n")
        .find((line) => line.trim())
        ?.trim();
      const node =
        scene && Object.hasOwn(story.nodes, scene)
          ? scene
          : words
          ? Object.keys(story.nodes).find((id) => linesOfScene(story, id).some((line) => line.includes(words)))
          : undefined;
      if (!node) return;
      const line = words ? linesOfScene(story, node).findIndex((one) => one.includes(words)) + 1 : 0;
      setSpot({ node, line: line || null });
    };
    window.addEventListener("pominis:assistant", heard);
    return () => window.removeEventListener("pominis:assistant", heard);
  }, [busy]);
  // a change that came from outside, not from the person at this page
  useEffect(() => {
    const [was, since] = [before.current, seen.current];
    before.current = story;
    seen.current = adopts;
    if (since === adopts || !story || !was || was === story) return;
    if (!busy || was.episode.id !== story.episode.id) return;
    const found = differences(was, story);
    if (!found.length) return;
    first.current ||= Object.keys(was.nodes).some((id) => unwritten(was, id));
    if (!first.current)
      setMarks((marks) => ({ ...marks, ...Object.fromEntries(found.map((one) => [one.node, one.fresh ? "new" : "words"] as const)) }));
    const last = found.find((one) => one.line !== null) ?? found[0];
    setSpot({ node: last.node, line: last.line });
  }, [story, busy, adopts]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    first.current = false;
    if (busy) return void setMarks(NONE);
    setSpot(null);
    setFollow(false);
  }, [busy]);
  useEffect(() => {
    if (follow && spot) now.current.goTo(spot);
  }, [follow, spot?.node, spot?.line]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    (window as { pominisFollow?: unknown }).pominisFollow = busy && story ? { on: follow, set: setFollow } : null;
    window.dispatchEvent(new Event("pominis:follow"));
    return () => {
      (window as { pominisFollow?: unknown }).pominisFollow = null;
      window.dispatchEvent(new Event("pominis:follow"));
    };
  }, [busy, follow, story !== null]);
  return useMemo(() => ({ spot, marks, follow, stop: () => setFollow(false) }), [spot, marks, follow]);
}

const EDGE = 16;
export function AssistantHere({ spot, title, onGo }: { spot: Spot | null; title(id: string): string; onGo(spot: Spot): void }) {
  const t = useT();
  const floats = useContext(FloatsContext);
  const near = useNear();
  useStore((state: { transform: [number, number, number] }) => state.transform.join(" ")); // drawn again when the board moves
  const box = useRef<HTMLButtonElement>(null);
  const [away, setAway] = useState(false);
  const last = useRef("");
  const [, landed] = useState(0);
  useEffect(() => {
    const look = () => landed((n) => n + 1);
    window.addEventListener("pominis:landed", look);
    return () => window.removeEventListener("pominis:landed", look);
  }, []);
  const key = spot ? `${spot.node}:${spot.line ?? ""}` : "";
  useLayoutEffect(() => {
    const element = box.current;
    if (element && floats?.closest("[data-flying]")) return void (element.style.visibility = "hidden");
    const room = floats?.getBoundingClientRect();
    if (!spot || !element || !room) return;
    const card = floats!.parentElement?.querySelector(`.react-flow__node[data-id="${CSS.escape(spot.node)}"]`);
    const at = ((near && spot.line !== null && card?.querySelector(`[data-line="${spot.line}"]`)) || card)?.getBoundingClientRect();
    if (!at) return void (element.style.visibility = "hidden");
    const inside = near && spot.line !== null;
    const [x, y] = [
      at.left - room.left + (inside ? Math.min(at.width, 150) : at.width * 0.62),
      at.top - room.top + (inside ? 26 : at.height * 0.42),
    ];
    const [left, top] = [
      Math.min(room.width - element.offsetWidth - EDGE, Math.max(EDGE, x)),
      Math.min(room.height - 74 - element.offsetHeight, Math.max(EDGE, y)),
    ];
    const gone = Math.abs(left - x) > at.width * 0.4 + 40 || Math.abs(top - y) > at.height * 0.6 + 40;
    // it glides to its next place; when the board is moved it goes with it at once
    element.style.transition = last.current && last.current !== key ? "transform .42s cubic-bezier(.3,.7,.2,1)" : "none";
    last.current = key;
    element.style.visibility = "visible";
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    if (gone !== away) setAway(gone);
  });
  if (!floats || !spot) return null;
  return createPortal(
    <button
      ref={box}
      type="button"
      className={`pb-assistant${away ? " is-away" : ""}`}
      data-testid="assistant-here"
      data-at={key}
      onClick={() => onGo(spot)}
      title={t("story.board.assistantGo", { title: title(spot.node) })}
    >
      <svg width="15" height="17" viewBox="0 0 15 17" aria-hidden="true">
        <path d="M1.2 1.2 13.6 8 7.6 9.6 4.6 15.4Z" fill="#9b7bff" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
      <span>{away ? t("story.board.assistantAt", { title: title(spot.node) }) : t("story.board.assistant")}</span>
    </button>,
    floats,
  );
}
