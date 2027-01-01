/**
 * What lies above the plot: who is in the story and the places one sees again, and the pictures that are there and in no scene. Made from
 * the story and the project's files each time; only the cards of the story itself have a place somebody gave them.
 */
import { useMemo } from "react";
import type { Story } from "../core/index.ts";
import { isDrawn, useBrought, useLooks, useT } from "../host.ts";
import type { ProjectIndex } from "../model/clips.ts";
import { unusedThings } from "../model/room.ts";
import type { LooseFlowNode, PersonFlowNode, WordFlowNode } from "../StoryNodes.tsx";
import { again, cast } from "../../../../src/around.ts";
import { nearFace } from "../../../../src/making.tsx";
import { FACE, LOOSE, MOST } from "./places.ts";
import type { Box } from "./view.ts";

const asset = (path: string) => encodeURI(path);

/** The last frame of a video, cut here so that the next scene goes on from it (../../../../../pictures.mjs `isEnd`): nobody has made it, and nobody looks for a place for it. */
const LAST_FRAME = /-end-[0-9a-f]{6}\.png$/;

export function useCast(
  projectId: string | null,
  story: Story | null,
  boxes: Readonly<Record<string, Box>>,
  index: ProjectIndex | null,
  playing: string | null,
) {
  const t = useT();
  const looks = useLooks(projectId);
  /** The person's own pictures for people nobody has described yet. */
  const brought = useBrought(projectId);
  const people = useMemo(() => (story ? cast(story) : []), [story]);
  const places = useMemo(() => (story && !looks.length ? again(story).slice(0, 2) : []), [story, looks.length]);
  /** Who and where, as they were agreed to (host.ts `useLooks`); who has none is known by a picture they are in. */
  const cards = useMemo(
    () =>
      [
        ...looks
          .filter((look) => !look.of)
          .flatMap((look) => [look, ...looks.filter((later) => later.of === look.name)]) // somebody as they are later stands beside them
          .map((look) => ({ look, person: people.find((one) => one.name === look.name) ?? null })),
        ...people.filter((one) => !looks.some((look) => look.name === one.name)).map((person) => ({ look: null, person })),
      ].slice(0, Math.max(MOST, looks.length)),
    [looks, people],
  );
  const unused = useMemo(
    () =>
      story && index
        ? unusedThings(story, index).filter(
            (one) =>
              one.kind === "image" &&
              one.asset &&
              !isDrawn(decodeURI(one.asset)) &&
              !LAST_FRAME.test(one.asset) &&
              !Object.values(brought).includes(decodeURI(one.asset)) &&
              !looks.some((look) => look.picture === decodeURI(one.asset!) || look.earlier.includes(decodeURI(one.asset!))),
          )
        : [],
    [story, index, looks, brought],
  ); // a person's own picture that is somebody's face is in use
  const top = useMemo(() => {
    const all = Object.values(boxes);
    return all.length ? { x: Math.min(...all.map((box) => box.x)), y: Math.min(...all.map((box) => box.y)) } : { x: 0, y: 0 };
  }, [boxes]);
  /** What of the files their canvas has already lying on the board is not laid there twice. */
  const nodes = useMemo(
    () =>
      (
        onBoard: ReadonlySet<string>,
        runs: { people(): void; /** All of them in the library, this one first. */ drawer(path: string): void },
        taken: readonly Box[] = [],
      ) => {
        if (!story || !projectId) return [];
        const lying = unused.filter((one) => !onBoard.has(decodeURI(one.asset!)));
        const x = top.x + (cards.length + places.length) * (FACE.width + FACE.gap) + LOOSE.before;
        // above the plot, and above what somebody has laid there themselves
        const long = lying.length
          ? x - top.x + Math.min(MOST, lying.length) * (LOOSE.width + LOOSE.gap)
          : (cards.length + places.length) * (FACE.width + FACE.gap);
        let y = top.y - FACE.height - 110;
        for (
          let hit = long
              ? taken.find(
                  (one) =>
                    one.x < top.x + long && one.x + one.width > top.x && one.y < y + FACE.height + 20 && one.y + one.height > y - 150,
                )
              : undefined,
            turn = 0;
          hit && turn < 40;
          turn += 1
        ) {
          y = hit.y - FACE.height - 60;
          hit = taken.find(
            (one) => one.x < top.x + long && one.x + one.width > top.x && one.y < y + FACE.height + 20 && one.y + one.height > y - 150,
          );
        }
        const found: Array<PersonFlowNode | LooseFlowNode | WordFlowNode> = [];
        const still = { selectable: false, focusable: false, draggable: false };
        if (cards.length)
          found.push({
            id: "word:people",
            type: "word",
            position: { x: top.x, y: y - 128 },
            ...still,
            data: { text: "", action: t("story.board.cast"), run: runs.people },
          });
        cards.forEach(({ look, person }, at) => {
          const name = look?.name ?? person!.name;
          const note = person
            ? t("story.board.speaks", { count: person.scenes.length })
            : look?.of
            ? t("story.board.later")
            : look?.kind === "person"
            ? ""
            : t("story.board.place");
          const face = look ? look.picture : brought[name] ?? person?.face?.path;
          const voice = person?.voice ? asset(person.voice.path) : null;
          found.push({
            id: `person:${name}`,
            type: "person",
            position: { x: top.x + at * (FACE.width + FACE.gap), y },
            width: FACE.width,
            height: FACE.height,
            draggable: false,
            ariaLabel: `${name}, ${note}`,
            data: {
              name,
              asset: face ? asset(face) : null,
              note,
              voice,
              playing: voice !== null && playing === voice,
              sheet: Boolean(look?.picture) && look!.kind === "person" && !look!.brought,
              near: nearFace(look?.face),
              making: look?.state === "making",
              agreed: look?.agreed === true,
            },
          });
        });
        const seen = cards.length;
        places.forEach((place, at) =>
          found.push({
            id: `place:${place.path}`,
            type: "person",
            position: { x: top.x + (seen + at) * (FACE.width + FACE.gap), y },
            width: FACE.width,
            height: FACE.height,
            draggable: false,
            data: {
              name: t("story.board.place"),
              asset: asset(place.path),
              note: t("story.board.seen", { count: place.uses.length }),
              voice: null,
              playing: false,
            },
          }),
        );
        if (lying.length)
          found.push({
            id: "word:loose",
            type: "word",
            position: { x, y: y - 128 },
            ...still,
            data: {
              text: t("story.board.loose"),
              action: lying.length > MOST ? t("story.board.looseAll", { count: lying.length }) : null,
              run: () => runs.drawer(decodeURI(lying[0].asset!)),
            },
          });
        lying.slice(0, MOST).forEach((one, at) =>
          found.push({
            id: `loose:${one.item}`,
            type: "loose",
            position: { x: x + at * (LOOSE.width + LOOSE.gap), y },
            width: LOOSE.width,
            height: LOOSE.height,
            data: { asset: one.asset!, name: one.title },
          }),
        );
        return found;
      },
    [story, projectId, people, cards, places, unused, top, playing, brought, t],
  );
  return { people, nodes };
}
