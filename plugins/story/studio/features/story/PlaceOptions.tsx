import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { type ChoiceNode, type Op, type Story } from "./core/index.ts";
import { creationClient, useT } from "./host.ts";
import type { ProjectMedia, SceneClip } from "./model/clips.ts";
import { scenesBefore } from "./model/edits.ts";
import { optionLetter } from "./model/graphView.ts";
import { buildPreviewSnapTargets, snapOverlayRect, type OverlayRect, type PreviewSnapLine } from "./model/previewSnapping.ts";
import { plain } from "./model/storyText.ts";
import { partOf, withArea } from "./player/area.ts";
import { ChoiceView, SAFE_BOTTOM, SAFE_TOP, mergeLabels, stageBox, type OpenChoice } from "./player/index.ts";
import { useLastFrame } from "./scenePictures.ts";
import { playerLabels } from "./StoryPlaytest.tsx";
import "./story-place.css";

type Place = [x: number, y: number];

/** What stands behind a choice: the last picture of the first scene before it that has one. `soft`: not yet that one, but the first of its video. */
export function useBackdrop(
  projectId: string,
  story: Story,
  id: string,
  scenes: Record<string, SceneClip> | null,
  media: ProjectMedia | null,
): { url: string; soft?: boolean; style?: CSSProperties } | null {
  const before = scenesBefore(story, id);
  const filmed = before.find((scene) => scenes?.[scene]?.clip);
  const last =
    filmed === undefined
      ? before.map((scene) => media?.pictures[scene]?.filter((shown) => shown.asset || shown.video?.asset).at(-1)).find(Boolean)
      : undefined;
  // a picture that moves stands on its last frame
  const film = filmed === undefined ? last?.video?.asset ?? null : scenes![filmed].clip!.asset;
  const frame = useLastFrame(projectId, film);
  const asset = film ? null : last?.asset ?? null;
  const [picture, setPicture] = useState<{ asset: string; url: string } | null>(null);
  useEffect(() => {
    if (!asset) return;
    const controller = new AbortController();
    let made = "";
    creationClient(projectId)
      .blob(asset, { signal: controller.signal })
      .then((blob) => !controller.signal.aborted && setPicture({ asset, url: (made = URL.createObjectURL(blob)) }))
      .catch(() => {}); // the plain stage stays
    return () => {
      controller.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [projectId, asset]);
  if (frame) return { ...frame, style: last?.area && partOf(withArea("", last.area)) };
  return last && picture && picture.asset === asset ? { url: picture.url, style: last.area && partOf(withArea("", last.area)) } : null;
}

const round = (share: number) => Math.round(Math.max(0, Math.min(1, share)) * 1000) / 1000;
const NUDGE = 0.01;

/** The options of a choice on its picture, large: each is dragged where it belongs, with lines that help, or goes back below. */
export function PlaceOptions({
  projectId,
  story,
  id,
  node,
  scenes,
  media,
  edit,
  onClose,
}: {
  projectId: string;
  story: Story;
  id: string;
  node: ChoiceNode;
  scenes: Record<string, SceneClip> | null;
  media: ProjectMedia | null;
  edit(ops: Op[]): boolean;
  onClose(): void;
}) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const held = useRef<{
    option: string;
    dx: number;
    dy: number;
    width: number;
    height: number;
    from: [number, number];
    moved: boolean;
    targets: ReturnType<typeof buildPreviewSnapTargets>;
  } | null>(null);
  const [drag, setDrag] = useState<{ option: string; place: Place; lines: PreviewSnapLine[] } | null>(null);
  const backdrop = useBackdrop(projectId, story, id, scenes, media);
  const labels = useMemo(() => mergeLabels(playerLabels(t)), [t]);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const aspect = story.episode.aspect === "16:9" ? "16:9" : "9:16";
  const box = stageBox(Math.min(window.innerWidth - 420, 960), Math.min(window.innerHeight - 120, 820), aspect);
  const placeOf = (option: string) =>
    drag?.option === option ? drag.place : (node.options.find((item) => item.id === option)?.place as Place | undefined);
  const put = (option: string, place: Place | null) =>
    edit([{ op: "setField", node: id, option, field: "place", value: place && place.map(round) }]);
  const choice: OpenChoice = {
    id,
    title: plain(story, node.title),
    mode: "hold",
    forced: false,
    prompt: plain(story, node.prompt),
    options: node.options.map((option, index) => ({
      id: option.id,
      label: plain(story, option.label) || optionLetter(story, id, option.id),
      number: index + 1,
      locked: false,
      lockedText: "",
      place: placeOf(option.id),
    })),
    timed: false,
    timeoutId: null,
    totalSeconds: 0,
    secondsLeft: 0,
  };
  const buttons = () => [...stage.current!.querySelectorAll<HTMLElement>(".psp-option")];
  const rectOf = (element: HTMLElement): OverlayRect => {
    const [outer, inner] = [stage.current!.getBoundingClientRect(), element.getBoundingClientRect()];
    return {
      x: (inner.left - outer.left) / outer.width,
      y: (inner.top - outer.top) / outer.height,
      width: inner.width / outer.width,
      height: inner.height / outer.height,
    };
  };
  const down = (event: PointerEvent) => {
    const button = (event.target as Element).closest<HTMLElement>(".psp-option");
    const index = button ? buttons().indexOf(button) : -1;
    if (index < 0 || event.button !== 0) return;
    event.preventDefault();
    button!.focus();
    const rect = rectOf(button!);
    const outer = stage.current!.getBoundingClientRect();
    held.current = {
      option: node.options[index].id,
      dx: (event.clientX - outer.left) / outer.width - rect.x,
      dy: (event.clientY - outer.top) / outer.height - rect.y,
      width: rect.width,
      height: rect.height,
      from: [event.clientX, event.clientY],
      moved: false,
      targets: buildPreviewSnapTargets(buttons().flatMap((other, at) => (at !== index && node.options[at].place ? [rectOf(other)] : []))),
    };
    stage.current!.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    const now = held.current;
    if (!now || (!now.moved && Math.hypot(event.clientX - now.from[0], event.clientY - now.from[1]) < 4)) return;
    now.moved = true;
    const outer = stage.current!.getBoundingClientRect();
    const { rect, lines } = snapOverlayRect({
      rect: {
        x: (event.clientX - outer.left) / outer.width - now.dx,
        y: (event.clientY - outer.top) / outer.height - now.dy,
        width: now.width,
        height: now.height,
      },
      targets: now.targets,
    });
    setDrag({ option: now.option, place: [rect.x + rect.width / 2, rect.y + rect.height / 2], lines });
  };
  const up = () => {
    if (held.current?.moved && drag) put(drag.option, drag.place);
    held.current = null;
    setDrag(null);
  };
  /** The arrows move the option that has the focus by a hundredth. */
  const key = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-NUDGE, 0], ArrowRight: [NUDGE, 0], ArrowUp: [0, -NUDGE], ArrowDown: [0, NUDGE] }[event.key];
    const index = buttons().indexOf((event.target as Element).closest<HTMLElement>(".psp-option")!);
    if (!step || index < 0) return;
    event.preventDefault();
    const rect = rectOf(buttons()[index]);
    const [x, y] = (node.options[index].place as Place | undefined) ?? [rect.x + rect.width / 2, rect.y + rect.height / 2];
    put(node.options[index].id, [x + step[0], y + step[1]]);
  };
  const placed = node.options.filter((option) => option.place);
  return (
    <dialog
      ref={dialog}
      className="ps-spot ps-story-parts"
      aria-label={t("story.place.title")}
      data-testid="story-place"
      onCancel={(event) => (event.preventDefault(), onClose())}
    >
      <div className="psp-root ps-spot-root" style={{ width: box.width, height: box.height }}>
        <div
          ref={stage}
          className="psp-stage"
          data-orientation={box.orientation}
          data-dragging={drag ? "true" : undefined}
          style={{ width: box.width, height: box.height, "--psp-u": box.unit } as CSSProperties}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => ((held.current = null), setDrag(null))}
          onKeyDown={key}
        >
          {backdrop && (
            <img key={backdrop.url} src={backdrop.url} data-soft={backdrop.soft} style={backdrop.style} alt="" draggable={false} />
          )}
          <div className="psp-shade" data-under={node.options.every((option) => option.place) ? "question" : "options"} data-on="true" />
          <i className="ps-spot-band" style={{ top: 0, height: `${SAFE_TOP * 100}%` }} aria-hidden="true" />
          <i className="ps-spot-band" style={{ bottom: 0, height: `${SAFE_BOTTOM * 100}%` }} aria-hidden="true" />
          {drag?.lines.map(({ orientation, position }) => (
            <i
              key={orientation}
              className={`ps-spot-line is-${orientation}`}
              style={orientation === "vertical" ? { left: `${position * 100}%` } : { top: `${position * 100}%` }}
              aria-hidden="true"
            />
          ))}
          <div className="psp-zone">
            <ChoiceView choice={choice} labels={labels} />
          </div>
        </div>
      </div>
      <div className="ps-spot-side">
        <h2>{t("story.place.title")}</h2>
        <p className="ps-hint">{t("story.spot.hint")}</p>
        <ul>
          {node.options.map((option) => (
            <li key={option.id}>
              <span className="ps-letter">{optionLetter(story, id, option.id)}</span>
              <span className="ps-spot-label">{plain(story, option.label)}</span>
              {option.place ? (
                <button type="button" className="ps-text-button" onClick={() => put(option.id, null)}>
                  {t("story.place.back")}
                </button>
              ) : (
                <small>{t("story.place.below")}</small>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className={placed.length ? "ps-primary-button" : "ps-small-button"} autoFocus onClick={onClose}>
          {t(placed.length ? "story.place.done" : "story.place.close")}
        </button>
      </div>
    </dialog>
  );
}
