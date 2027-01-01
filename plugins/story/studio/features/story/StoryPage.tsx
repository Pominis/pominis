import { Component, type ComponentType, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  applyNodeChanges,
  useReactFlow,
  useStore,
  useStoreApi,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  LIMITS,
  clipsIn,
  cutOf,
  withClipSounds,
  TIMEOUT,
  applyOps,
  enumerateRoutes,
  isFilm,
  linesOf,
  links,
  playProblems,
  validateStory,
  walkStory,
  waysKey,
  weigh,
  type Change,
  type ChoiceNode,
  type ClipBinding,
  type Condition,
  type EndingNode,
  type ExtensionNode,
  type Finding,
  type Op,
  type PictureRef,
  type RouteSet,
  type SceneNode,
  type Story,
  type Weight,
  pickText,
} from "./core/index.ts";
import { pictureSeconds } from "./core/moving.ts";
import {
  ConfirmDialog,
  notify,
  DrawScene,
  type Laid,
  PersonCard,
  cutRows,
  errorMessage,
  filming,
  layCutRows,
  playableClip,
  ownFace,
  useI18n,
  useLooks,
  useSceneStates,
  ScenePlaces,
} from "./host.ts";
import { checkItems, checkState, fixOps, openQuestions, passedRules, type CheckItem } from "./model/checks.ts";
import { changePictureOps, voiceOps } from "./model/media.ts";
import { clipOf, lostMedia, resolveSceneClips, sceneStatus, type ProjectClips } from "./model/clips.ts";
import { addPictureOps, lineRows, mediaCandidates, pictureOps, pictured } from "./model/media.ts";
import { after } from "./LineParts.tsx";
import { light, lineAt, pointOf } from "./board/drops.ts";
import {
  addNodeOp,
  createLinkedOps,
  deleteOps,
  freeSpot,
  handleOption,
  insertAfterOps,
  linkOps,
  nudgeOps,
  pinOps,
  removeOptionOps,
} from "./model/edits.ts";
import {
  HANDLE_NEXT,
  linkHandle,
  litRoutes,
  marksByNode,
  nodeBadge,
  nodeWidth,
  optionHandle,
  optionLetter,
  routesToEnding,
  storyEdges,
  storySummary,
  turns,
  viewKind,
  type NewKind,
} from "./model/graphView.ts";
import { hundredth, oddsOf } from "./model/odds.ts";
import { called, KIND_KEYS } from "./model/called.ts";
import { askedThings, laterIn, setNames, thingName } from "./model/memory.ts";
import { changesText, conditionText, plain, reworded } from "./model/storyText.ts";
import { sceneOrder } from "./model/stages.ts";
import { pictureUses, shownAsset, usesOfFiles } from "./model/room.ts";
import type { EditOptions } from "./model/sync.ts";
import { watchElsewhere } from "./model/watch.ts";
import { scenePictures } from "./scenePictures.ts";
import { goTo as goToPlace, lookAt, useStoryNav, type StoryWorkspace } from "./storyNav.ts";
import { SceneRoom } from "./SceneRoom.tsx";
import { At, FloatsContext, Float } from "./RoomPopover.tsx";
import { PersonPart } from "./SharedRow.tsx";
import { useOneSound } from "./LineParts.tsx";
import { PlaceOptions } from "./PlaceOptions.tsx";
import {
  UNIT,
  apart,
  boardPlaces,
  SCENE_W,
  cardSize,
  clearOf,
  closedUp,
  kept,
  readingOrder,
  roomBeside,
  storyRoom,
  tidyBoard,
  untouched,
  COVER_H,
  nearBox,
  rowsOf,
} from "./board/places.ts";
import { shotsView, useBoardView, type Box, type View } from "./board/view.ts";
import { ChoiceBar, ClipBar, EndingBar, LooseBar, ManyBar, PersonBar, kindRows } from "./board/Bars.tsx";
import { filmPlace, isFilmFile, type FilmPlace, type Films } from "./board/films.ts";
import { clipsSceneOps, formOf, joinable, onWayOps, oneSceneOps, onlyClipsOps, putClipsOps, singleOps, takesClips } from "./model/takes.ts";
import { uploadVideoItem } from "./storyUpload.ts";
import { lateOps, optionOps, type KindId } from "./model/kinds.ts";
import { addTalkOps, charactersOf, remarkOps } from "./model/ending.ts";
import { AssistantHere, useAssistantHere } from "./board/Assistant.tsx";
import { useCast } from "./board/cast.ts";
import { useDrops } from "./board/drops.ts";
import { LineBar } from "./board/Bars.tsx";
import { useBring, useFiles } from "./board/files.ts";
import {
  UNFINISHED,
  beginsOps,
  betweenOps,
  emptyStoryOp,
  followOps,
  intoOps,
  lacks,
  loose as standsAlone,
  numbered,
  openWays,
  spokenOps,
} from "./model/byHand.ts";
import { nearestFree } from "./model/spot.ts";
import { useMake } from "./useMake.ts";
import { landShot, redrawTaken } from "./storyClient.ts";
import { useAssistantTurn } from "./useAssistantTurn.ts";
import { ConnectLine, CreateMenu } from "./StoryChrome.tsx";
import { bench } from "../../../src/i18n.ts";
import { useSheet } from "../../../src/sheet.ts";
import { SceneBar } from "./SceneBar.tsx";
import { checksAsked, noteStatus, toPlay } from "./status.ts";
import { StoryInspector, setbackOps, type InspectorProps } from "./StoryInspector.tsx";
import { MemoryPanel, placeText } from "./StoryMemory.tsx";
import {
  InsideContext,
  MadeContext,
  NEAR,
  NearContext,
  NodeActionsContext,
  WritingContext,
  storyEdgeTypes,
  storyNodeTypes,
  type OutlineFlowNode,
  type SceneData,
  type StoryFlowNode,
  type WayView,
} from "./StoryNodes.tsx";
import { ChecksPanel } from "./StoryPanels.tsx";
import { StoryError, StorySkeleton, StoryUnreadable } from "./StoryStates.tsx";
import { StoryMediaContext, type StoryMedia } from "./StoryMedia.tsx";
import { useCanvasItems } from "./useCanvasItems.ts";
import { useStoryDocument } from "./useStoryDocument.ts";
import "./story.css";

type Panel = "inspector" | "checks" | "memory";
type Confirm = { title: string; body: string; confirm: string; danger?: boolean; run(): void };
/** The card with the words of the outline, among what is made for the board and is no part of the story. */
const SHEET = "word:outline";
type LinkSource = { node: string; handle: string };
type Step = {
  who: "story" | "canvas" | "assistant" | "cast";
  group: number;
  turn?: string;
  /** Of the cast: goes back, and by the same way forth again. */ turnOver?(): void;
};

/** How long after its title a project is named, and when it is tried again: an assistant that has just answered may still hold it. */
const NO_FRAMES: string[] = [];
/** Half as high as a scene, in the story's measure. */
const HALF = COVER_H / UNIT / 2;
/** So many of them at most, from the first to the last. */
const MOST_FRAMES = 12;
const some = (all: readonly string[]) =>
  all.length <= MOST_FRAMES ? [...all] : Array.from({ length: MOST_FRAMES }, (_, n) => all[Math.floor((n / MOST_FRAMES) * all.length)]);
/** So many letters of it. */
const brief = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);
const NO_ROUTES: RouteSet = { routes: [], capped: false, loops: false };
/** Situations the page looks at while someone edits; the server looks at all of them before a publish. */
const EDIT_STATES = 10_000;
/** So long after its answer a change of the story is still the assistant's. */
const OWN_NEWS_MS = 8000;
/** The last answer that has changed the story, while it can be taken back; `ask` puts the question in the chat (pominis/page/back.tsx). */
const wayBack = (project: string | null) => {
  const answer = (window as { pominisBack?: { project: string; turn: string; ask(): void } | null }).pominisBack;
  return answer?.project === project ? answer : null;
};
/** OpenFilm's window of versions (a rule in pominis/page/window.mjs listens for it). */
const openVersions = (project: string) => void window.dispatchEvent(new CustomEvent("pominis:versions", { detail: project }));

/** A window that lies over the board has the keys: a dialog, and the canvas's own ones (its asset library, camera, cutout), which do not say that they are modal. */
const OVER = 'dialog[open], [role="dialog"][aria-modal="true"], .cv-fade[role="dialog"], .cv-fade [role="dialog"]';

function typing(target: EventTarget | null) {
  const element = target instanceof Element ? target : null;
  return Boolean(element?.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])"));
}

/** Whether two cards look and behave the same (what they say is plain data). */
function sameCard(a: StoryFlowNode, b: StoryFlowNode): boolean {
  return (
    a.type === b.type &&
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.selected === b.selected &&
    a.draggable === b.draggable &&
    a.width === b.width &&
    Boolean(a.dragging) === Boolean(b.dragging) &&
    JSON.stringify(a.data) === JSON.stringify(b.data)
  );
}

/** What the canvas says of itself (pominis/page/board.ts). */
interface TheirCanvas {
  nodes: readonly { id: string; type?: string; selected?: boolean; data: any; position: { x: number; y: number } }[];
  ready: boolean;
  add(kind: string, at: { x: number; y: number }): string;
  file(path: string, at: { x: number; y: number }, size?: { w: number; h: number }): void;
  step(back: boolean): boolean;
  clear(): void;
  pick(ids: readonly string[]): void;
  remove(ids: readonly string[]): void;
  person(name: string, path: string, wide: boolean): string | null;
  keep?(id: string): void;
}
const shared = ((window as { pominisBoard?: any }).pominisBoard ??= {}) as {
  canvas: TheirCanvas | null;
  keys?: (event: KeyboardEvent) => boolean;
  changed?: () => void;
  added?: (ids: readonly string[]) => void;
  boxes?: () => TheirBox[];
  room?: (size: { w: number; h: number }, others: readonly TheirBox[]) => { x: number; y: number } | null;
  tools?: unknown;
  menu?: (id: string) => unknown[];
  edit?: ((ops: Op[], options?: EditOptions) => boolean) | null;
  /** OpenFilm's list of what is on the board, while it is open. */ list?: { close(): void } | null;
  /** What the story adds to that list and says of the project's files. */ listed?: unknown;
  /** Asked for in Cut (src/cutting.tsx): the clips of this scene are to be scenes of their own. */ single?: string | null;
  /** The clips among these cards of the canvas as one scene; null: it cannot be, as something else is among them. */
  oneScene?: ((ids: readonly string[]) => (() => void) | null) | null;
};
type TheirBox = { x: number; y: number; w: number; h: number };
type TheirNode = {
  id: string;
  type?: string;
  data?: { path?: string };
  parentId?: string;
  hidden?: boolean;
  dragging?: boolean;
  position: { x: number; y: number };
  measured?: { width?: number; height?: number };
  width?: number;
  height?: number;
};
/** The shots of a scene, laid by the Studio. */
const ofFilm = (id: string) => id.startsWith("film-");
type BoardRow = { id: string; kind: string; name: string; note: string; cover: string | null };

/** OpenFilm's canvas, as it is about to be drawn (pominis/page/board.ts): the flow it draws with, and what it gives it. */
export interface Board {
  Flow: ComponentType<any>;
  theirs: any;
  project: string;
}

/** The Story page: our cards and lines on OpenFilm's canvas, and what stands around them. Drawn by the canvas in place of its flow. */
export default function StoryPage(board: Board) {
  const { workspace } = useStoryNav();
  if (workspace?.projectId !== board.project) return <board.Flow {...board.theirs} />;
  return (
    <Mishap>
      <StoryScreen workspace={workspace} board={board} />
    </Mishap>
  );
}

/** A fault in drawing the board says so and offers to draw it again, instead of leaving an empty place; what was typed is saved already. */
class Mishap extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error("The board could not be drawn:", error);
  }
  render() {
    return this.state.failed ? <MishapSaid onAgain={() => this.setState({ failed: false })} /> : this.props.children;
  }
}
function MishapSaid({ onAgain }: { onAgain(): void }) {
  const { t } = useI18n();
  return (
    <div className="pominis pb-mishap" role="alert">
      <p>{t("story.board.mishap")}</p>
      <button type="button" autoFocus onClick={onAgain}>
        {t("story.board.again")}
      </button>
    </div>
  );
}

function StoryScreen({ workspace, board: { Flow, theirs } }: { workspace: StoryWorkspace; board: Board }) {
  const { t, locale } = useI18n();
  const { place } = useStoryNav();
  const { projectId, assistantBusy } = workspace;
  const doc = useStoryDocument(projectId);
  const items = useCanvasItems(projectId);
  const flow = useReactFlow<StoryFlowNode, Edge>();
  const drawing = useStoreApi();
  // not the zoom itself: this page would be drawn again for every step of a pinch or a pan
  /** Whether the row of tools has room for its words, for its signs, for small ones, or only above the two corners. */
  const narrow = useStore((state: { width: number }) =>
    !state.width || state.width >= 1030 ? null : state.width >= 880 ? "narrow" : state.width >= 770 ? "very" : "least",
  ) as string | null;
  const root = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("inspector");
  /** The node just added: what it still lacks is not called a problem while its card is open. */
  const [fresh, setFresh] = useState<string | null>(null);
  /** The card that is open to be written on, however far one is. */
  const [writing, setWriting] = useState<string | null>(null);
  /** A line of the plot that was pressed, and where: what can be done with it stands there. */
  const [onLine, setOnLine] = useState<{ edge: string; x: number; y: number } | null>(null);
  const [connect, setConnect] = useState<LinkSource | null>(null);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    source: LinkSource;
    /** Where it goes is ours to say: right after the card, not where the menu stands. */ follows?: boolean;
  } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [focusName, setFocusName] = useState(0);
  const [flowNodes, setFlowNodes] = useState<StoryFlowNode[]>([]);
  /** What is open at a line, a picture, a card: "picture:3" of a scene, "person:…", "settings", "place" of a choice. Its bar goes meanwhile: one thing at a card, not two on each other. */
  const [open, setOpen] = useState<{ scene: string | null; what: string } | null>(null);
  /** The option whose condition the settings were opened for. */
  const [asked, setAsked] = useState<string | null>(null);
  const picture = open?.scene && open.what.startsWith("picture:") ? Number(open.what.slice(8)) : null;
  const [floats, setFloats] = useState<HTMLElement | null>(null);
  const [warm, setWarm] = useState<string | null>(null);
  /** A person, a place or a loose picture that is chosen. */
  const [extra, setExtra] = useState<string | null>(null);

  /** An outline that waits for a yes stands here as the cards it would become, to be looked at (src/sheet.ts); read again later, its words alone stand beside the story. */
  const sheet = useSheet(projectId);
  const asks = Boolean(sheet?.asks);
  const story = (asks && sheet?.story) || doc.story;
  const inside =
    !asks && story && place.level === "scene" && Object.hasOwn(story.nodes, place.scene) && story.nodes[place.scene].kind === "scene"
      ? place.scene
      : null;
  const atMap = place.level === "story";
  /** No editing after a conflict until the story is reloaded. */
  const readOnly = asks || doc.saveState === "conflict";
  // The clip of every scene, from the project state the workspace keeps current: a render,
  // a timeline edit or a replaced video shows here without a reload. Kept as the same object
  // while nothing about the clips changed, so unrelated project events redraw nothing.
  const { index } = items;
  const resolved = useMemo(() => (story && index ? resolveSceneClips(index.snapshot, story, index) : null), [story, index]);
  const clipKey = useMemo(() => (resolved ? JSON.stringify(resolved) : ""), [resolved]);
  const projectClips: ProjectClips | null = useMemo(() => resolved, [clipKey]);
  const clips = projectClips?.clips ?? null;
  const images = useMemo(() => (index ? mediaCandidates(index, "image") : []), [index]);
  const sounds = useMemo(() => (index ? mediaCandidates(index, "audio") : []), [index]);
  const seen = useMemo(() => (index ? [...images, ...mediaCandidates(index, "video")] : images), [index, images]);
  /** Pictures, voices and music the story asks for and the canvas no longer has. */
  const lost = useMemo(() => (projectClips ? lostMedia(projectClips.media, story ?? undefined) : null), [projectClips, story]);
  const make = useMake(projectId, items.index?.snapshot.eventCursor ?? null, doc.revision);
  const { making } = make;
  /** What the assistant's last answer changed, card by card, until somebody has looked at it. */
  const changed = useAssistantTurn(projectId, doc.revision, assistantBusy);
  const looked = useRef<string | null>(null);
  const seeChange = changed.see;
  const only = selection.length === 1 ? selection[0] : null;
  useEffect(() => {
    if (looked.current !== null && looked.current !== only) seeChange(looked.current);
    looked.current = only !== null && Object.hasOwn(changed.was, only) ? only : null;
  }, [only, changed.was, seeChange]);
  // Where viewers can get to is looked at again only when a way changed: not for every letter somebody types.
  const ways = useMemo(() => (story ? waysKey(story) : ""), [story]);
  const routeSet = useMemo(() => (story ? enumerateRoutes(story, clips, lost?.lengths) : NO_ROUTES), [ways, clips, lost]); // eslint-disable-line react-hooks/exhaustive-deps
  const walk = useMemo(() => {
    let found: Finding[] | null = null;
    return (now: Story) => (found ??= walkStory(now, EDIT_STATES).findings);
  }, [ways]); // eslint-disable-line react-hooks/exhaustive-deps
  const odds = useMemo(() => (story ? oddsOf(story, routeSet) : null), [ways, routeSet]); // eslint-disable-line react-hooks/exhaustive-deps
  const weights = useMemo(() => {
    let all: Weight[] | null = null;
    return (now: Story) => (all ??= playProblems(now).length ? [] : weigh(now, clips, lost?.lengths, EDIT_STATES).choices);
  }, [ways, clips, lost]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(
    () => (story ? validateStory(story, { clips, lost, mode: "edit", routes: routeSet, walk }) : []),
    [story, clips, lost, routeSet, walk],
  );
  const issues = useMemo(() => found.filter((issue) => issue.node === undefined || issue.node !== fresh), [found, fresh]);
  /** Where the cards stand on the board, and the same places in the story's own measure, for everything that is written. */
  /** The foot of what somebody has laid on the board themselves: the cards of an outline stand below it, never on it. */
  const laidDownTo = asks
    ? Math.max(
        ...(theirs.nodes as TheirNode[])
          .filter((one) => !one.parentId && !one.hidden && !one.dragging)
          .map((one) => Math.round(one.position.y + (one.measured?.height ?? one.height ?? 320))),
      )
    : -Infinity;
  const places = useMemo(() => {
    const at = story ? boardPlaces(story) : {};
    const down = laidDownTo + 260 - Math.min(...Object.values(at).map((one) => one.y));
    if (!Number.isFinite(down) || down <= 0) return at;
    return Object.fromEntries(Object.entries(at).map(([id, one]) => [id, { x: one.x, y: one.y + down }]));
  }, [story, laidDownTo]);
  const positions = useMemo(() => Object.fromEntries(Object.entries(places).map(([id, at]) => [id, kept(at)])), [places]);
  const boxes = useMemo<Record<string, Box>>(
    () => (story ? Object.fromEntries(Object.entries(places).map(([id, at]) => [id, { ...at, ...cardSize(story, id) }])) : {}),
    [story, places],
  );
  /** Where one flies to: a scene as it is near. */
  const rooms = useMemo<Record<string, Box>>(
    () => (story ? Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, nearBox(story, id, box)])) : {}),
    [story, boxes],
  );
  const sound = useOneSound(projectId ?? "");
  const looks = useLooks(projectId);
  const states = useSceneStates(projectId);
  const people = useCast(projectId, story, boxes, index, sound.playing);
  const marks = useMemo(() => marksByNode(issues.filter((issue) => !UNFINISHED.has(issue.code))), [issues]);
  const [media, setMedia] = useState<StoryMedia | null>(null);
  useEffect(() => {
    if (!projectId) return;
    setMedia(scenePictures(projectId));
    return () => setMedia(null);
  }, [projectId]);

  const words = useMemo(() => called(story, t), [story, t]);
  const { title: titleOf, label: labelOf } = words;
  /** The name used in messages: not a whole paragraph, and with the node's code when another node has the same title. */
  const nameOf = useCallback(
    (id: string) => {
      const title = titleOf(id);
      const short = title.length > 48 ? `${title.slice(0, 47).trimEnd()}…` : title;
      return story && Object.keys(story.nodes).some((other) => other !== id && titleOf(other) === title)
        ? `${short} (${nodeBadge(id)})`
        : short;
    },
    [story, titleOf],
  );
  const describe = useCallback(
    (list: readonly Finding[]) =>
      story ? checkItems(story, list, { title: nameOf, label: labelOf, clip: (node) => projectClips?.scenes[node] }) : [],
    [story, nameOf, labelOf, projectClips],
  );
  // ways nobody has played are no questions; naming hundreds of them for every letter somebody types is felt
  /** What is only not done yet: said in words and called no problem, while somebody is still building. */
  const undone = useMemo(
    () =>
      story
        ? lacks(story, readingOrder(story)).map((one) => ({
            ...one,
            text: t(one.key, {
              title: one.node ? nameOf(one.node) : "",
              label: one.node && one.option ? labelOf(one.node, one.option) : "",
            }),
          }))
        : [],
    [story, t, nameOf, labelOf],
  );
  const held = undone.length > 0;
  const questions = useMemo(
    () => openQuestions(describe(issues.filter((issue) => issue.code !== "route_untested" && !(held && UNFINISHED.has(issue.code))))),
    [describe, issues, held],
  );
  const publishErrors = useMemo(
    () =>
      story
        ? validateStory(story, { clips, lost, mode: "publish", routes: routeSet, walk }).filter((issue) => issue.level === "error").length
        : 0,
    [story, clips, lost, routeSet, walk],
  );
  const state = useMemo(() => {
    const found = checkState(questions, publishErrors);
    if (found.tone === "error" || !undone.length) return found;
    return {
      tone: "blank" as const,
      key: undone.length > 1 ? ("story.lacks.more" as const) : ("story.lacks.one" as const),
      params: { text: undone[0].text, count: undone.length - 1 },
    };
  }, [questions, publishErrors, undone]);
  const passed = useMemo(() => passedRules(found), [found]); // also what only lacks for now: a rule that does not hold yet is not passed

  // An ending selected alone lights every route to it.
  const selectedEnding = selection.length === 1 && story?.nodes[selection[0]]?.kind === "ending" ? selection[0] : null;
  const litKeys = useMemo(() => (selectedEnding ? routesToEnding(routeSet.routes, selectedEnding) : null), [selectedEnding, routeSet]);
  const lit = useMemo(() => (story && litKeys?.length ? litRoutes(story, litKeys) : null), [story, litKeys]); // nothing leads to it yet: nothing is lit, and nothing goes dark

  // Selection follows the document: ids that disappeared (undo, remote change) are dropped.
  useEffect(() => {
    if (!story) return;
    setSelection((current) => {
      const next = current.filter((id) => Object.prototype.hasOwnProperty.call(story.nodes, id));
      return next.length === current.length ? current : next;
    });
  }, [story]);

  // The source picker belongs to the scene it was opened for, and a new node is new until its card is left.
  useEffect(() => {
    const only = selection.length === 1 ? selection[0] : null;
    setFresh((current) => (current === only ? current : null));
  }, [selection]);

  const reading = useMemo(() => (story ? readingOrder(story) : []), [story]);
  const here = useAssistantHere(story, assistantBusy, doc.adopts, (spot) => goToSpot.current(spot));
  const goToSpot = useRef<(spot: { node: string; line: number | null }) => void>(() => {});
  const marking = here.marks;

  // React Flow nodes: rebuilt from the document, keeping measured sizes and in-progress drags.
  useEffect(() => {
    if (!story) {
      setFlowNodes([]);
      return;
    }
    const landscape = story.episode.aspect === "16:9";
    const selected = new Set(selection);
    const laterAt = laterIn(story);
    const shownIn = pictureUses(story);
    /** The cover first: a picture that is this scene's alone, not a sign or a phone that several of them show. */
    const covered = (all: string[], of: readonly { item: string; asset: string | null }[]) => {
      const own = all.find((asset) => of.some((one) => one.asset === asset && (shownIn.get(one.item)?.length ?? 1) === 1));
      return own ? [own, ...all.filter((one) => one !== own)] : all;
    };
    setFlowNodes((previous) => {
      const before = new Map(previous.map((node) => [node.id, node]));
      return reading.map((id): StoryFlowNode => {
        const node = story.nodes[id];
        const mark = marks.get(id);
        const common = {
          id,
          title: titleOf(id),
          isStart: story.start === id,
          problem: Boolean(mark?.errors.length),
          lit: Boolean(lit?.nodes.has(id)),
          dim: Boolean(lit && !lit.nodes.has(id)),
          readOnly,
          changed: marking[id] ?? (Object.hasOwn(changed.was, id) ? (changed.was[id] ? ("words" as const) : ("new" as const)) : null),
        };
        const kind = viewKind(node);
        const changes = (list: Change[] | undefined) =>
          list?.length ? { names: setNames(story, list).join(t("story.rule.comma")), text: changesText(story, list, t) } : null;
        const asks = (rule: Condition | undefined) => {
          if (!rule) return null;
          const text = conditionText(story, rule, words);
          return {
            names:
              askedThings(story, rule)
                .map((thing) => thingName(story, thing))
                .join(t("story.rule.comma")) || text,
            text,
          };
        };
        const later = (way: string) => {
          const at = kind === "choice" ? laterAt[`${id}.${way}`] : undefined;
          return at
            ? {
                names: t("story.node.later", { count: at.length }),
                text: at.map((one) => placeText(one, words, story)).join(t("story.rule.comma")),
              }
            : null;
        };
        /** The ways on with a name, as rows of the node. */
        const ways = (): WayView[] =>
          links(node)
            .filter((link, index, all) => link.name !== undefined && all.findIndex((other) => other.name === link.name) === index)
            .map((link) => {
              const name = link.name!;
              const option = kind === "choice" ? (node as ChoiceNode).options.find((item) => item.id === name) : undefined;
              return {
                id: name,
                letter: optionLetter(story, id, name),
                label: option ? plain(story, option.label) : labelOf(id, name),
                isDefault: kind === "choice" && (node as ChoiceNode).default === name,
                asks: asks(option?.if),
                changes: changes(
                  option
                    ? option.do
                    : name === TIMEOUT
                    ? (node as ChoiceNode).timeout?.do
                    : (node as Partial<ExtensionNode>).outcomes?.[name]?.do,
                ),
                later: later(name),
                linked: link.to !== undefined && Object.hasOwn(story.nodes, link.to),
                lit: Boolean(lit?.edges.has(`e:${id}:${linkHandle(link)}`)),
                problem: Boolean(mark?.options.has(name)),
              };
            });
        let built: StoryFlowNode;
        const position = places[id] ?? { x: 0, y: 0 };
        const size = cardSize(story, id);
        if (kind === "scene") {
          const scene = projectClips?.scenes[id];
          const text = plain(story, (node as SceneNode).text).trim();
          const pictures = pictured(story, id) ? projectClips?.media.pictures[id] ?? [] : null;
          const seen = [...new Set((pictures ?? []).flatMap((picture) => picture.asset ?? []))];
          const status = !scene
            ? null
            : pictures && !scene.cut && (seen.length || text === "")
            ? "pictures"
            : sceneStatus(scene.state, text !== "");
          built = {
            id,
            type: "scene",
            position,
            data: {
              ...common,
              status,
              text: seen.length ? "" : text.slice(0, 220),
              seconds:
                status === "pictures"
                  ? pictureSeconds(story, id, lost?.lengths).reduce((sum, one) => sum + one, 0) || null
                  : scene?.whole ?? scene?.clip?.seconds ?? null,
              frames: status === "pictures" ? some(covered(seen, pictures ?? [])) : scene?.frames ?? NO_FRAMES,
              film: status === "pictures" ? null : scene?.clip?.asset ?? null,
              height: size.height,
              near: rowsOf(story, id).height,
              open: (node as SceneNode).next === undefined,
              told: "",
              making: states[id] ?? null,
              pictures: pictures && new Set(pictures.map((picture) => picture.item)).size,
              changes: changes((node as SceneNode).do),
              // the strip follows the clip's own orientation (a turned clip looks turned), else the episode's
              landscape: scene?.clip?.width && scene.clip.height ? scene.clip.width >= scene.clip.height : landscape,
            },
          };
        } else if (kind === "choice") {
          const { prompt, timer, options } = node as ChoiceNode;
          built = {
            id,
            type: "choice",
            position,
            data: { ...common, prompt: plain(story, prompt), timer: timer ?? null, canAdd: options.length < LIMITS.options, ways: ways() },
          };
        } else if (kind === "ending") {
          const { hidden = false, setback = false, continues = false, after, author } = node as EndingNode;
          built = {
            id,
            type: "ending",
            position,
            data: {
              ...common,
              typed: plain(story, node.title),
              author: plain(story, author),
              hidden,
              setback,
              continues,
              after: after !== undefined,
              odds: odds && Object.keys(odds.endings).length > 1 && Object.hasOwn(odds.endings, id) ? hundredth(odds.endings[id]) : null,
            },
          };
        } else {
          built = { id, type: "rules", position, data: { ...common, extension: kind === "extension", ways: ways() } };
        }
        built.selected = selected.has(id);
        built.draggable = !readOnly;
        built.width = size.width;
        built.zIndex = selected.has(id) ? 2 : 0; // a long scene lies over its neighbours while one is in it
        // what is read out: what it is, its name, how much is in it
        (built as { ariaLabel?: string }).ariaLabel = `${t(KIND_KEYS[kind])}: ${titleOf(id)}`;
        const old = before.get(id);
        if (old) {
          built.measured = old.measured;
          if (old.dragging) {
            built.position = old.position;
            built.dragging = true;
          }
          // a card that says the same stays the same object: only what changed is drawn again
          if (sameCard(old, built)) return old;
        }
        return built;
      });
    });
  }, [
    story,
    places,
    reading,
    marks,
    lit,
    selection,
    readOnly,
    items,
    titleOf,
    labelOf,
    words,
    projectClips,
    making,
    changed.was,
    marking,
    states,
    odds,
  ]);

  const drawnEdges = useRef<Edge[]>([]);
  const edges = useMemo<Edge[]>(() => {
    if (!story) return [];
    const before = new Map(drawnEdges.current.map((edge) => [edge.id, edge]));
    const drawn = storyEdges(story);
    const turn = turns(story, positions, drawn);
    // the band between two lines, in the board's measure
    for (const [id, at] of turn) turn.set(id, at * UNIT);
    drawnEdges.current = drawn
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        sourceHandle: edge.sourceHandle,
        target: edge.target,
        targetHandle: "in",
        type: "story",
        data: { turn: turn.get(edge.id) },
        selected: edge.id === selectedEdge,
        className: ["ps-edge", lit?.edges.has(edge.id) ? "is-lit" : lit ? "is-dim" : ""].filter(Boolean).join(" "),
      }))
      .map((edge) => {
        const old = before.get(edge.id);
        return old && JSON.stringify(old) === JSON.stringify(edge) ? old : edge;
      });
    return drawnEdges.current;
  }, [story, positions, lit, selectedEdge]);

  const layer = useRef<HTMLDivElement>(null);
  const order = useMemo(() => (story ? sceneOrder(story) : []), [story]);
  // a story from the time of the small cards that nobody has arranged is laid out for the board, once
  const laid = useRef<string | null | undefined>(null);
  useEffect(() => {
    if (!story || readOnly || laid.current === story.episode.id) return;
    laid.current = story.episode.id;
    if (story.series && untouched(story)) doc.record([{ op: "moveNodes", positions: tidied(story) }]);
  }, [story, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const peopleTop = useRef<number | null>(null);
  /** Somebody has moved the board, chosen something or gone into a scene: from then on the view is theirs. */
  const hand = useRef(false);
  const board = useBoardView({
    project: projectId,
    place,
    boxes: rooms,
    order,
    onHand: () => {
      hand.current = true;
      here.stop();
    },
    above: peopleTop,
    foot: asks ? (doc.story ? 100 : 72) : 0, // the answers of an outline, with a line more where it replaces a story
  });
  const close = board.near;
  const fit = board.all;
  if (!atMap || selection.length || extra) hand.current = true;
  // a story is laid out anew while it is written: when the assistant has finished and nobody has touched the board, all of it is seen, once
  const wasBusy = useRef(assistantBusy);
  useEffect(() => {
    const ended = wasBusy.current && !assistantBusy;
    wasBusy.current = assistantBusy;
    if (!ended || hand.current || !hasStory.current) return;
    const soon = window.setTimeout(() => hand.current || fit(), 700);
    return () => window.clearTimeout(soon);
  }, [assistantBusy, fit]);
  // First view of a document: once its cards are measured. Another story in its place (an import) is a new document.
  const shownEpisode = useRef(story?.episode.id);
  /** The first card was laid here by hand: the board stays where one has it, also when that card goes and comes back. */
  const byHand0 = useRef(false);
  useEffect(() => {
    if (byHand0.current) {
      if (story) board.here();
      return;
    }
    if (!story || shownEpisode.current !== story.episode.id) board.again();
    shownEpisode.current = story?.episode.id;
    if (!story || !flowNodes.length || flowNodes.some((node) => !node.measured)) return;
    board.begin();
  }, [story, flowNodes, board.begin]); // eslint-disable-line react-hooks/exhaustive-deps

  // Toasts for things that happened without a click.
  const rebases = useRef(doc.rebases);
  const clashes = useRef(doc.clashes);
  useEffect(() => {
    if (doc.clashes > clashes.current && doc.clashed) notify(t("story.clash", { line: doc.clashed }));
    else if (doc.rebases > rebases.current) notify(t("story.rebased"));
    rebases.current = doc.rebases;
    clashes.current = doc.clashes;
  }, [doc.rebases, doc.clashes, doc.clashed, notify, t]);
  // the same line in two windows: whoever wrote it first sees it go, with their words, to write them again
  const overwritten = useRef(doc.overwritten);
  const saidAt = useRef(0);
  useEffect(() => {
    if (doc.overwritten > overwritten.current && !assistantBusy && Date.now() - wroteAt.current > OWN_NEWS_MS)
      (saidAt.current = Date.now()), notify(t("story.replaced", { line: doc.replaced }), { error: true });
    overwritten.current = doc.overwritten;
  }, [doc.overwritten]); // eslint-disable-line react-hooks/exhaustive-deps
  const recovered = useRef(false);
  useEffect(() => {
    const storage = doc.storage;
    if (!storage || recovered.current) return;
    if ((storage.status === "corrupt" || storage.status === "missing") && storage.fallbackRevision) {
      recovered.current = true;
      notify(t("story.recovered", { revision: storage.fallbackRevision }));
    }
  }, [doc.storage, notify, t]);

  // Changes made elsewhere (CLI, assistant, another window) arrive while idle; soon while an assistant is
  // answering in this project's chat, and once more when it has finished.
  /** What the assistant beside the page has just written needs no message: its answer says it and the cards are marked. */
  const wroteAt = useRef(0);
  useEffect(() => () => void (assistantBusy && (wroteAt.current = Date.now())), [assistantBusy]);
  const hasStory = useRef(false);
  hasStory.current = story !== null;
  useEffect(() => {
    if (doc.load.status !== "ready") return;
    const watch = watchElsewhere(
      async () => {
        const before = hasStory.current;
        // the first story of a project is its own message
        if ((await doc.refresh()) && before && !assistantBusy && Date.now() - wroteAt.current > OWN_NEWS_MS)
          window.setTimeout(() => {
            if (Date.now() - saidAt.current > 3000) notify(t("story.remote"));
          }, 300); // not over what is said of one's own line
      },
      { assistantBusy, hidden: () => document.hidden },
    );
    window.addEventListener("focus", watch.look);
    return () => {
      watch.stop();
      window.removeEventListener("focus", watch.look);
    };
  }, [doc.load.status, doc.refresh, assistantBusy, notify, t]);

  /** What was done last, on the plot or among the loose things: ⌘Z takes back that one. A `group` was one deed and goes back as one. */
  const steps = useRef<{ done: Step[]; undone: Step[]; group: number; quiet: boolean }>({ done: [], undone: [], group: 0, quiet: false });
  const stepped = useCallback((who: "story" | "canvas") => {
    const all = steps.current;
    if (all.quiet) return;
    all.done.push({ who, group: all.group || -all.done.length - 1 - Date.now() });
    if (all.done.length > 400) all.done.shift();
    all.undone = [];
  }, []);
  useEffect(() => {
    const changed = () => stepped("canvas");
    shared.changed = changed;
    return () => {
      if (shared.changed === changed) shared.changed = undefined;
    };
  }, [stepped]);
  // another face or voice for somebody is a step, too (pominis/money/former.mjs)
  useEffect(() => {
    const given = (event: Event) => {
      const { project, deeds } = (event as CustomEvent<{ project: string; deeds: { name: string; what: string }[] }>).detail;
      if (project !== projectId) return;
      const turnOver = () =>
        void Promise.all(
          deeds.map(({ name, what }) =>
            fetch(`/api/pominis/making/${encodeURIComponent(projectId)}/former`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ name, kind: what }),
            }),
          ),
        ).then(() => window.dispatchEvent(new Event("pominis:making")));
      steps.current.done.push({ who: "cast", group: -Date.now(), turnOver });
      steps.current.undone = [];
    };
    window.addEventListener("pominis:cast", given);
    return () => window.removeEventListener("pominis:cast", given);
  }, [projectId]);
  // an answer that has changed the story is a step, too: ⌘Z then asks what "Undo" under it asks
  useEffect(() => {
    const answered = () => {
      const turn = wayBack(projectId)?.turn;
      if (!turn || steps.current.done.some((one) => one.turn === turn)) return;
      steps.current.done.push({ who: "assistant", group: -Date.now(), turn });
      steps.current.undone = [];
    };
    answered();
    window.addEventListener("pominis:back", answered);
    return () => window.removeEventListener("pominis:back", answered);
  }, [projectId]);

  const edit = useCallback(
    (ops: Op[], options?: EditOptions) => {
      if (readOnly) return false;
      // a whole script put into one scene: said at once, and not when the story is shared
      if (
        story &&
        ops.some(
          (op) =>
            op.op === "setField" &&
            op.field === "text" &&
            op.node &&
            typeof op.value === "string" &&
            op.value.length > LIMITS.textLength &&
            op.value.length > plain(story, (story.nodes[op.node] as SceneNode | undefined)?.text).length,
        )
      )
        return notify(t("story.lines.tooLong", { most: LIMITS.textLength }), { error: true }), false;
      const depth = doc.depth();
      const done = doc.edit(story ? pinOps(story, positions, spokenOps(story, withClipSounds(story, ops))) : ops, options);
      if (done && doc.depth() !== depth) stepped("story");
      if (!done && doc.saveState !== "conflict") notify(t("story.error.edit"), { error: true });
      return done;
    },
    [doc, story, positions, readOnly, notify, t],
  );

  /** An edit of one scene made from the scene as it is now, not as it was when a file started to be read. */
  const latestEdit = useRef({ story, edit });
  latestEdit.current = { story, edit };
  const changeScene = useCallback((id: string, ops: (clip: ClipBinding) => Op[]) => {
    const now = latestEdit.current.story;
    const list = now?.nodes[id]?.kind === "scene" ? ops(clipOf(now, id)) : [];
    if (!list.length || !latestEdit.current.edit(list)) return false;
    // several files can be read in a row: the next change must see this one, rendered or not
    const next = applyOps(latestEdit.current.story, list);
    if (next.ok) latestEdit.current.story = next.story;
    return true;
  }, []);

  const newText = useMemo(
    () => ({
      scene: t("story.new.scene"),
      choice: t("story.new.choice"),
      ending: t("story.new.ending"),
      optionA: t("story.new.optionA"),
      optionB: t("story.new.optionB"),
    }),
    [t],
  );

  const graphCentre = () => {
    const bounds = root.current?.querySelector(".react-flow")?.getBoundingClientRect();
    const x = bounds ? bounds.left + bounds.width / 2 : window.innerWidth / 2;
    const y = bounds ? bounds.top + bounds.height / 2 : window.innerHeight / 2;
    return flow.screenToFlowPosition({ x, y });
  };

  const select = useCallback((ids: string[]) => {
    setSelection(ids);
    setSelectedEdge(null);
    setExtra(null);
    if (ids.length) setPanel("inspector");
  }, []);

  const centreOn = useCallback(
    (id: string) => {
      if (boxes[id]) board.keepIn(boxes[id]);
    },
    [boxes, board.keepIn],
  );
  const ensureVisible = centreOn;

  /** What a new card is called: numbered, so that two of them are told apart; words that somebody has to write anyway are left open. */
  const textFor = () => ({
    ...newText,
    scene: numbered(story, (count) => t("story.new.sceneN", { count })),
    ending: numbered(story, (count) => t("story.new.endingN", { count })),
    choice: "",
    optionA: "",
    optionB: "",
  });
  /** Notes, pictures and groups that lie on the board. */
  const lie = () =>
    (theirs.nodes as TheirNode[])
      .filter((one) => !one.parentId && !one.hidden && !one.dragging)
      .map((one) => ({
        id: one.id,
        ...one.position,
        width: one.measured?.width ?? one.width ?? 320,
        height: one.measured?.height ?? one.height ?? 320,
      }));
  /** The same in the story's measure. */
  const lyingThere = () => lie().map((one) => ({ x: one.x / UNIT, y: one.y / UNIT, width: one.width / UNIT, height: one.height / UNIT }));
  /** A new card. `point`: the place on the board where somebody asked for it; without one it goes on from the card that is chosen, else into the middle of what one sees. */
  const addNode = (kind: NewKind, point?: { x: number; y: number }) => {
    if (readOnly || !ready || unreadable) return; // a story that cannot be read is not written over
    if (!point && selectedEdge && kind !== "ending") return putBetween(kind as "scene" | "choice", selectedEdge); // a line that is chosen is where it goes
    setConnect(null); // a line that was being drawn is done with, or given up
    const text = textFor();
    if (story && !point && selection.length === 1) {
      // from an ending nothing goes on: the next card belongs to the option beside it that leads nowhere yet
      const [chosen] = selection;
      const before =
        story.nodes[chosen]?.kind === "ending"
          ? Object.keys(story.nodes).filter((id) => links(story.nodes[id]).some(({ to }) => to === chosen))
          : [];
      const from = before.find((id) => openWays(story, id).length > 0) ?? chosen;
      // a choice after a scene that goes on already comes between; everything else follows the first way that leads nowhere yet
      const next =
        followOps(story, positions, kind, from, text, lyingThere()) ??
        (kind === "choice" || kind === "branch" ? insertAfterOps(story, positions, kind, selection[0], text) : null);
      if (next) return void (edit(next.ops) && showNew(next.id));
    }
    const begin = story ? null : emptyStoryOp(workspace.projectName || t("story.blank.title"), locale.replace("en-US", "en"));
    const begun = begin ? applyOps(null, [begin]) : null;
    const now = story ?? (begun?.ok ? begun.story : null);
    if (!now) return;
    const centre = point ?? graphCentre();
    const at = { x: centre.x / UNIT - nodeWidth(kind) / 2, y: centre.y / UNIT - (kind === "scene" ? HALF : 18) };
    const size = { width: nodeWidth(kind), height: kind === "scene" ? 2 * HALF : kind === "ending" ? 34 : 91 };
    const cards = Object.keys(now.nodes)
      .filter((id) => positions[id])
      .map((id) => ({ ...positions[id], width: nodeWidth(viewKind(now.nodes[id])), height: cardSize(now, id).height / UNIT }));
    const spot = nearestFree([...cards, ...lyingThere()], { ...at, ...size }, 12, 10); // there, or as near as nothing lies on anything
    const { id, op } = addNodeOp(now, kind, spot, text);
    if (begin) byHand0.current = true;
    if (edit([...(begin ? [begin] : []), op, ...beginsOps(now, kind, id)])) showNew(id);
  };

  /** One press at a card's menu: what kind of choice, or of ending, it is to be. What there is to write opens at once. */
  const takeKind = (id: string, kind: KindId) => {
    const node = story?.nodes[id];
    if (!story || !node || readOnly) return;
    const there = (what: string, asks: string | null = null) => (select([id]), setAsked(asks), setOpen({ scene: null, what }));
    if (kind === "tapped") there("place");
    else if (kind === "inTime" || kind === "silence") {
      const { made, ops } = lateOps(story, positions, id, kind, {
        ...textFor(),
        scene: t(kind === "inTime" ? "story.kinds.lateScene" : "story.kinds.silentScene"),
      });
      if (edit(ops) && made) showNew(made);
    } else if (kind === "earned" || kind === "breaksOff") {
      const had = (node as ChoiceNode).options.find((option) => option.if);
      if (kind === "earned" && had) return there("settings", had.id);
      const next = optionOps(story, positions, id, kind === "breaksOff", { ...textFor(), ending: t("story.kinds.brokenOff") });
      if (next && edit(next.ops)) there("settings", kind === "earned" ? next.option : `label:${next.option}`);
    } else if (kind === "setback") edit(setbackOps(id, node as EndingNode, !(node as EndingNode).setback));
    else if (kind === "hidden") edit([{ op: "setField", node: id, field: "hidden", value: (node as EndingNode).hidden ? null : true }]);
    else {
      const speakers = making?.cast.flatMap((entry) => entry.who || []) ?? [];
      const names = charactersOf(story, speakers);
      if (kind === "message") {
        const after = (node as EndingNode).after;
        if (after !== undefined) return void (select([after]), setOpen({ scene: null, what: "settings" }));
        const made = addTalkOps(story, id, {
          character: names[0] ?? t("story.ending.somebody"),
          message: t("story.ending.firstMessage"),
          reply: t("story.ending.firstReply"),
        });
        if (edit(made.ops)) showNew(made.id), setOpen({ scene: null, what: "settings" });
      } else if ((node as EndingNode).remarks?.length || edit(remarkOps(story, id, 0, { by: names[0] ?? "", text: "" })))
        there("settings", "remarks");
    }
  };
  /** The menu of the right button at a card (src/bench.tsx draws it): what its bar has, as on a node of the canvas. */
  const cardMenu = (id: string) => {
    const node = story?.nodes[id];
    if (!story || !node || readOnly) return [];
    const there = (what: string) => () => (select([id]), setOpen({ scene: null, what }));
    const item = (key: string, label: string, onSelect: () => void) => ({ id: key, label, onSelect });
    const line = (n: number) => ({ id: `line${n}`, separator: true as const });
    const gone = [line(9), { ...item("delete", t("story.scene.delete"), () => remove([id])), danger: true, shortcut: "⌫" }];
    const many = selection.includes(id) ? joinable(story, selection) : [];
    const single = onSingle(id);
    if (node.kind === "scene")
      return [
        ...(many.length ? [item("one", t("story.board.oneScene"), () => void joinScenes(many))] : []),
        ...(single ? [item("single", t("story.board.single"), single)] : []),
        item("near", t("story.board.near"), () => enter(id)),
        item("play", t("story.scene.playFrom"), () => toPlay({ scene: id })),
        item("cut", t("story.board.cut"), cutScene(id)),
        line(1),
        item("rename", t("story.scene.rename"), () => (select([id]), setFocusName((now) => now + 1))),
        item("copy", t("story.scene.copy"), () => copyScene(id)),
        ...(story.start === id ? [] : [item("start", t("story.scene.start"), () => edit([{ op: "setField", field: "start", value: id }]))]),
        ...gone,
      ];
    const kinds = [line(1), ...kindRows(story, id, t, (kind) => takeKind(id, kind)), ...gone];
    if (node.kind === "choice")
      return [
        item("near", t("story.board.options"), () => goNear(id)),
        item("place", t("story.board.onPicture"), there("place")),
        item("settings", t("story.board.settings"), there("settings")),
        ...kinds,
      ];
    return node.kind === "ending"
      ? [
          item("settings", t("story.board.ending"), there("settings")),
          item("play", t("story.board.playTo"), () => toPlay({ ending: id })),
          ...kinds,
        ]
      : [item("settings", t("story.board.settings"), there("settings")), ...gone];
  };
  const menuNow = useRef(cardMenu);
  menuNow.current = cardMenu;
  useEffect(() => {
    shared.menu = (id) => menuNow.current(id);
    return () => {
      shared.menu = undefined;
    };
  }, []);

  const link = (source: string, handle: string, target: string) => {
    if (!story) return false;
    const result = linkOps(story, source, handle, target);
    if (!result.ok) {
      if (result.reason === "self") notify(t("story.connect.self"));
      return false;
    }
    return edit(result.ops);
  };

  /** A node just added: selected, in view, and not blamed for what it lacks yet. */
  const showNew = (id: string) => {
    shared.canvas?.clear(); // what was laid down before is not chosen any more: it would go along when this one is dragged, or be deleted with it
    select([id]);
    setFresh(id);
    setOnLine(null);
    arriving.current = id;
    root.current?.closest<HTMLElement>("[data-studio-canvas]")?.focus({ preventScroll: true }); // the button that made it would be pressed again by what one types
  };
  const arriving = useRef<string | null>(null);
  /** A card that was put somewhere else than where it was let go: into sight, no more. */
  const moved = useRef<string | null>(null);
  // once it has its place: near, one goes to it and writes; from afar the board stays, and what one types is written on it (as on a note of theirs)
  useEffect(() => {
    if (moved.current && boxes[moved.current]) {
      board.keepIn(boxes[moved.current]);
      moved.current = null;
    }
    const id = arriving.current;
    if (id === null || !boxes[id]) return;
    arriving.current = null;
    if ((flow.getViewport() as { zoom: number }).zoom > NEAR) write(id);
    else board.keepIn(boxes[id]);
  }, [boxes]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Whether a card has nothing written on it yet. */
  const bare = (id: string) => {
    const node = story?.nodes[id];
    return !node
      ? false
      : node.kind === "scene"
      ? !linesOf(plain(story!, node.text)).length
      : node.kind === "choice"
      ? !plain(story!, (node as ChoiceNode).prompt).trim()
      : node.kind === "ending";
  };
  const fieldOf = (id: string) =>
    root.current?.querySelector<HTMLTextAreaElement>(
      `.react-flow__node[data-id="${CSS.escape(id)}"] ${story?.nodes[id]?.kind === "scene" ? '[data-line="1"] textarea' : ".pb-written"}`,
    ) ?? null;
  /** Opens a card to be written on, with the cursor in it: a scene comes near, a choice and an ending are written where they stand when that can be read. `now`: the key that is pressed is to land there. */
  const write = (id: string, now = false) => {
    const node = story?.nodes[id];
    if (!node || readOnly || !["scene", "choice", "ending"].includes(node.kind)) return false;
    const opens = () => {
      setWriting(id);
      if (node.kind === "scene") setWarm(id);
    };
    const cursor = () => {
      const field = fieldOf(id);
      field?.focus({ preventScroll: true });
      if (node.kind === "ending") field?.select();
      return Boolean(field);
    };
    if (now) flushSync(opens);
    else opens();
    if (!cursor()) requestAnimationFrame(() => requestAnimationFrame(cursor));
    if (node.kind === "scene") enter(id);
    else if (boxes[id] && (flow.getViewport() as { zoom: number }).zoom < 0.27) board.showBox(boxes[id], 0.62);
    else if (boxes[id]) board.keepIn(boxes[id]);
    return true;
  };
  // who leaves the card with the cursor has finished writing on it
  useEffect(() => {
    if (writing === null) return;
    const left = (event: FocusEvent) => {
      const card = (event.target as Element).closest?.(".react-flow__node");
      if (card?.getAttribute("data-id") === writing && !(event.relatedTarget instanceof Element && card.contains(event.relatedTarget)))
        setWriting(null);
    };
    const element = root.current;
    element?.addEventListener("focusout", left);
    return () => element?.removeEventListener("focusout", left);
  }, [writing]);
  /** Into the line that was pressed. */
  const putBetween = (kind: "scene" | "choice", edge = onLine?.edge) => {
    const [, source, handle] = edge?.split(":") ?? [];
    if (!story || !source || !handle) return;
    const made = betweenOps(story, positions, kind, source, handle, textFor());
    setSelectedEdge(null);
    if (made && edit(made.ops)) showNew(made.id);
    else setOnLine(null);
  };
  const takeApart = (edge: string) => {
    const [, from, handle] = edge.split(":");
    if (story) edit(fixOps(story, { kind: "unlink", node: from, option: handleOption(handle) })!);
    setSelectedEdge(null);
    setOnLine(null);
  };

  const openCreateMenu = (x: number, y: number, source: LinkSource) => setMenu({ x, y, source });

  const createFromMenu = (kind: NewKind) => {
    if (!story || !menu) return;
    if (menu.follows) {
      const next = followOps(story, positions, kind, menu.source.node, textFor(), lyingThere());
      setMenu(null);
      if (next && edit(next.ops)) showNew(next.id);
      return;
    }
    const point = flow.screenToFlowPosition({ x: menu.x, y: menu.y });
    const created = createLinkedOps(
      story,
      kind,
      { x: point.x / UNIT + 6, y: point.y / UNIT - (kind === "scene" ? HALF : 18) },
      menu.source.node,
      menu.source.handle,
      textFor(),
    );
    setMenu(null);
    setConnect(null);
    if (created && edit([...created.ops, ...beginsOps(story, kind, created.id)])) showNew(created.id);
  };

  /** A change made inside a scene. While nobody has moved a card by hand the board is laid out anew with it, so that no line runs behind a card; the scene one is in stays before one's eyes. */
  const editNeatly = (ops: Op[]): boolean => {
    if (!story) return false;
    const [now, neat] = [positions, tidied(story)];
    const next = Object.keys(neat).every((id) => now[id] && Math.abs(now[id].x - neat[id].x) < 1 && Math.abs(now[id].y - neat[id].y) < 1)
      ? applyOps(
          story,
          ops.filter((one) => one.op !== "moveNodes"),
        )
      : null;
    if (!next?.ok || !next.story) return edit(ops);
    const places = tidied(next.story);
    if (!edit([...ops, { op: "moveNodes", positions: places }])) return false;
    board.forget();
    if (inside && now[inside] && places[inside]) {
      const { x, y, zoom } = flow.getViewport() as View;
      const by = (axis: "x" | "y") => (now[inside][axis] - places[inside][axis]) * UNIT * zoom;
      void flow.setViewport({ x: x + by("x"), y: y + by("y"), zoom });
    }
    return true;
  };
  /** From inside a scene: a card behind it, or behind one way of the choice after it. One stays in the scene. */
  const leadOn = (node: string, handle: string, kind: NewKind) => {
    const from = positions[node];
    if (!story || readOnly || !from) return;
    const to = links(story.nodes[node]).find((link) => linkHandle(link) === handle)?.to;
    const next =
      to === undefined
        ? followOps(story, positions, kind, node, textFor(), lyingThere(), handle)
        : kind === "ending"
        ? createLinkedOps(story, kind, { x: from.x + nodeWidth(viewKind(story.nodes[node])) + 25, y: from.y }, node, handle, textFor())
        : betweenOps(story, positions, kind, node, handle, textFor(), lyingThere());
    if (next && editNeatly(next.ops)) setFresh(next.id);
  };

  const onConnect = (connection: Connection) => {
    if (connection.source && connection.target && connection.sourceHandle)
      link(connection.source, connection.sourceHandle, connection.target);
  };

  const onConnectEnd = (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
    if (state.isValid || readOnly) return;
    const from = state.fromHandle;
    if (!from || from.type !== "source" || !from.id) return;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    const element = document.elementFromPoint(point.clientX, point.clientY);
    const target = element?.closest(".react-flow__node")?.getAttribute("data-id");
    const film = target ? filmCards([target]) : null;
    if (film) return void putFilms({ files: [], paths: film }, { from: from.nodeId, handle: from.id }, [target!]); // a clip that lies there is what comes next
    if (target) {
      if (target !== from.nodeId) link(from.nodeId, from.id, target);
      return;
    }
    if (element?.closest(".react-flow__pane, .react-flow__renderer"))
      openCreateMenu(point.clientX, point.clientY, { node: from.nodeId, handle: from.id });
  };

  const startConnect = (node: string, option?: string) => {
    setMenu(null);
    setConnect({ node, handle: option === undefined ? HANDLE_NEXT : optionHandle(option) });
    select([node]);
    centreOn(node);
  };

  /** What was deleted last, for as long as nothing else was changed: one press brings it back. */
  const [gone, setGone] = useState<{ label: string; before: Story; after: string | null } | null>(null);
  useEffect(() => {
    if (!gone) return;
    const now = JSON.stringify(story?.nodes);
    if (now === JSON.stringify(gone.before.nodes)) return gone.after === null ? undefined : setGone(null); // not said yet, or back
    if (gone.after === null) return setGone({ ...gone, after: now });
    if (gone.after !== now) return setGone(null);
    const soon = window.setTimeout(() => setGone(null), 10_000);
    return () => window.clearTimeout(soon);
  }, [gone, story]);
  const remove = (ids: string[]) => {
    if (!story || !ids.length) return;
    const label = ids.length === 1 ? titleOf(ids[0]) : "";
    // the others stay where they are: laid out anew they would move under the hand that goes on to the next one
    const loose = Object.keys(story.nodes).filter((id) => !ids.includes(id) && !Object.hasOwn(story.studio.layout, id) && positions[id]);
    const stay: Op[] = loose.length ? [{ op: "moveNodes", positions: Object.fromEntries(loose.map((id) => [id, positions[id]])) }] : [];
    if (!edit([...stay, ...deleteOps(story, ids)])) return;
    setSelection([]);
    setGone({
      label: label ? t("story.delete.gone", { title: label }) : t("story.delete.goneMany", { count: ids.length }),
      before: story,
      after: null,
    });
  };

  const removeOption = (node: string, option: string) => {
    if (!story) return;
    const label = labelOf(node, option);
    if (edit(removeOptionOps(story, node, option)))
      setGone({ label: t("story.delete.gone", { title: label }), before: story, after: null });
  };

  const renameNode = (id: string, typed: string) => {
    const now = story?.nodes[id];
    if (now && typed.trim() && typed !== plain(story, now.title))
      edit([{ op: "setField", node: id, field: "title", value: reworded(story, now.title, typed.trim()) ?? "" }]);
  };
  /** The same scene once more, beside it: its words, pictures, voices and sounds; nothing leads into it yet. */
  const copyScene = (id: string) => {
    if (!story) return;
    const at = positions[id] ?? { x: 0, y: 0 };
    const { id: made } = addNodeOp(story, "scene", at, textFor());
    const { layout: _place, ...rest } = structuredClone(story.nodes[id]) as SceneNode & { layout?: unknown };
    const title = reworded(story, story.nodes[id].title, t("story.scene.copyOf", { title: titleOf(id) }));
    const clip = story.studio.clips[id];
    if (
      edit([
        {
          op: "addNode",
          id: made,
          node: { ...rest, ...(title === undefined ? {} : { title }) },
          ...(clip ? { clip: structuredClone(clip) } : {}),
          at: freeSpot(story, positions, "scene", { x: at.x, y: at.y + cardSize(story, id).height / UNIT + 12 }),
        } as unknown as Op,
      ])
    )
      showNew(made);
  };

  // ---------------------------------------------------------------- clips of one's own

  /** Clips to where they were let go: into a scene, onto a way on, or as a scene of their own. `cards`: those of the canvas they were, which have found their place. */
  const putFilms = async ({ files, paths }: Films, place: FilmPlace, cards: readonly string[] = []) => {
    if (!projectId || readOnly) return;
    const reading = () => notify(t("story.drop.reading", { name: files.map((one) => one.name).slice(0, 3).join(", ") })); // prettier-ignore
    const soon = files.length ? window.setTimeout(reading, 900) : undefined; // what is there at once needs no word
    const again = files.length ? setInterval(reading, 3500) : undefined;
    const items: string[] = [];
    const { signal } = new AbortController();
    for (const one of [...files, ...paths])
      try {
        items.push(
          (await playableClip(projectId, typeof one === "string" ? one : (await uploadVideoItem(projectId, one, signal)).item)).item,
        );
      } catch (error) {
        const name = typeof one === "string" ? one.split("/").at(-1)! : one.name;
        notify(t("story.drop.failed", { name, message: errorMessage(error) }), { error: true });
      }
    window.clearTimeout(soon);
    clearInterval(again);
    const { story: there, edit: change } = latestEdit.current;
    const begin = there ? null : emptyStoryOp(workspace.projectName || t("story.blank.title"), locale.replace("en-US", "en")); // the first clip begins the story, as the first card does
    const begun = begin ? applyOps(null, [begin]) : null;
    const now = there ?? (begun?.ok ? begun.story : null);
    if (!now || !items.length) return;
    const places = latest.current.positions;
    const made =
      "scene" in place
        ? { id: place.scene, ops: (place.instead ? onlyClipsOps : putClipsOps)(now, place.scene, items) }
        : "from" in place
        ? onWayOps(now, places, place.from, place.handle, items, textFor(), lyingThere())
        : clipsSceneOps(now, { x: place.at.x / UNIT - nodeWidth("scene") / 2, y: place.at.y / UNIT - HALF }, items, textFor());
    if (!made?.ops.length) return;
    steps.current.group = Date.now(); // one deed: the card goes back to its place with it
    if (begin) byHand0.current = true;
    if (change([...(begin ? [begin] : []), ...made.ops])) {
      // a card that makes videos stays, with its words, for another try
      const files = cards.filter((id) => (theirs.nodes as TheirNode[]).find((one) => one.id === id)?.type !== "make");
      if (files.length) shared.canvas?.remove(files);
      shared.canvas?.clear();
      select([made.id]);
      moved.current = made.id;
    }
    steps.current.group = 0;
  };
  /** Videos that are being made on the canvas for a scene: by the card there, the scene it goes into, what the card showed before (another one is the new one), and whether it takes the place of what the scene shows. Kept while this window is open and after. */
  type Ordered = Readonly<Record<string, { scene: string; was: string | null; instead: boolean }>>;
  const [ordered, setOrdered] = useState<Ordered>({});
  const ORDERED = `pominis.ordered:${projectId}`;
  const keepOrdered = (next: Ordered) => {
    setOrdered(next);
    try {
      if (Object.keys(next).length) localStorage.setItem(ORDERED, JSON.stringify(next));
      else localStorage.removeItem(ORDERED);
    } catch {
      /* it lies on the board and is put in by hand */
    }
  };
  useEffect(() => {
    try {
      setOrdered(JSON.parse(localStorage.getItem(ORDERED) ?? "{}"));
    } catch {
      setOrdered({});
    }
  }, [ORDERED]);
  const orderedNow = useRef(ordered);
  orderedNow.current = ordered;
  const orderedFor = (scene: string) => Object.keys(ordered).find((node) => ordered[node].scene === scene) ?? null;
  const toOrdered = (node: string) => {
    toBox.current = Date.now() + 1500;
    const box = flow.getNodesBounds([node]) as Box;
    shared.canvas?.pick([node]);
    // it with its box below it, wherever one was; the scene is left for it
    if (box.width) board.showBox({ ...box, height: box.height + 330 }, 0.7);
    // what is typed next says what is to be seen
    window.setTimeout(
      () => document.querySelector<HTMLTextAreaElement>("[data-canvas-composer] textarea")?.focus({ preventScroll: true }),
      640,
    );
  };
  /**
   * OpenFilm's own card for a video, with its box open. It begins with what the scene has: its first picture that is there, joined to the card, and what happens
   * in it, as the shots of a scene are laid (../../../film.mjs). An empty scene gets an empty card.
   */
  const makeFor = (scene: string) => {
    const box = boxes[scene];
    if (!shared.canvas || !box || readOnly) return;
    const waiting = orderedFor(scene);
    if (waiting) return toOrdered(waiting);
    setOpen(null);
    // the card its video came from has the words that made it: another try begins there
    const used = story ? clipsIn(clipOf(story, scene).source) : [];
    const last = (theirs.nodes as TheirNode[]).find((one) => one.type === "make" && one.data?.path && used.includes(one.data.path));
    const order = { scene, was: last?.data?.path ?? null, instead: used.length > 0 };
    if (last) return void (keepOrdered({ ...ordered, [last.id]: order }), toOrdered(last.id));
    const first = (clipOf(story!, scene).pictures ?? []).findIndex(({ item }) => !isFilm(item) && index?.items.get(item)?.asset) + 1;
    if (first && !used.length) void layFirst(scene, first, order);
    else layEmpty(order);
  };
  /** Beside the story, where nothing lies, as shots are laid. */
  const layEmpty = (order: Ordered[string]) => {
    const size = { width: story!.episode.aspect === "16:9" ? 622 : 197, height: 350 };
    const spot = roomBeside([...storyRoom(story!, looks.length), ...lie()], size);
    const node = shared.canvas!.add("video", { x: spot.x + size.width / 2, y: spot.y + size.height / 2 });
    keepOrdered({ ...orderedNow.current, [node]: order });
    window.setTimeout(() => toOrdered(node), 140);
  };
  const laying = useRef(false);
  const layFirst = async (scene: string, picture: number, order: Ordered[string]) => {
    if (laying.current) return;
    laying.current = true;
    try {
      await doc.flush();
      const laid = await filming<Laid>(projectId!, { scene, lay: true, picture });
      const card = laid.ids.find((id) => id.endsWith("-video"));
      if (!card) return layEmpty(order); // pictures without a line
      toShots(laid, () => {
        began.current = Date.now(); // the page may hear of it a moment later than the canvas
        keepOrdered({
          ...orderedNow.current,
          [card]: { ...order, was: shared.canvas!.nodes.find((one) => one.id === card)?.data?.path ?? null },
        });
      });
    } catch (error) {
      notify(errorMessage(error), { error: true });
    } finally {
      laying.current = false;
    }
  };
  const toBoard_ = (at: { x: number; y: number }) => flow.screenToFlowPosition(at);
  /** The clips among these cards of the canvas, when all of them are clips. */
  const filmCards = (ids: readonly string[]): string[] | null => {
    const paths = ids.map((id) => {
      const node = (theirs.nodes as TheirNode[]).find((one) => one.id === id);
      // a file that lies there, or what a card has made
      return (node?.type === "file" || node?.type === "make") && node.data?.path && isFilm(node.data.path) ? node.data.path : null;
    });
    return paths.length && paths.every((path) => path !== null) ? (paths as string[]) : null;
  };
  // it is made: into its scene, and the card has done what it was there for
  const putting = useRef(new Set<string>());
  /** Until then the cursor belongs to the box of a card one is flown to. */
  const toBox = useRef(0);
  const began = useRef(Date.now());
  useEffect(() => {
    if (readOnly || !story || !shared.canvas?.ready) return;
    const there = new Set((theirs.nodes as TheirNode[]).map((one) => one.id));
    for (const [node, { scene, was, instead }] of Object.entries(ordered)) {
      const now = filmCards([node]);
      const film = now && now[0] !== was ? now : null;
      if (!film && there.has(node) && story.nodes[scene]) continue;
      const deed = `${node} ${film?.[0]}`;
      if (putting.current.has(deed)) continue;
      if (!there.has(node) && Date.now() - began.current < 5000) continue; // the canvas is still being read
      putting.current.add(deed);
      const { [node]: _done, ...rest } = ordered;
      keepOrdered(rest);
      if (film && story.nodes[scene])
        void putFilms({ files: [], paths: film }, { scene, instead: instead || !takesClips(story, scene) }, [node]);
      break;
    }
  }, [ordered, theirs.nodes, story]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Where cards that are carried would go, when they are clips. */
  const filmsUnder = (event: MouseEvent | TouchEvent, list: readonly { id: string }[]) => {
    const ids = list.map(({ id }) => id);
    const paths = story && !readOnly ? filmCards(ids) : null;
    const under = paths && filmPlace(story!, pointOf(event), toBoard_, (id) => ids.includes(id));
    return under && !("at" in under.place) ? { ...under, paths: paths!, ids } : null;
  };
  /** Scenes of clips are one from now on, as they are cut. */
  const joinScenes = async (ids: readonly string[]) => {
    if (!story || !projectId) return;
    const scenes = joinable(story, reading.filter((id) => ids.includes(id))); // prettier-ignore
    if (!scenes.length) return;
    await doc.flush();
    const cuts = await cutRows(projectId, scenes).catch(() => ({} as Awaited<ReturnType<typeof cutRows>>));
    const { story: now, edit: change } = latestEdit.current;
    if (!now) return;
    const rows = Object.keys(cuts).length
      ? await Promise.all(
          scenes.map(
            async (id) =>
              cuts[id] ??
              (await Promise.all(clipsIn(clipOf(now, id).source).map(async (path: string) => ({ path, from: 0, to: (await playableClip(projectId, path)).seconds })))), // prettier-ignore
          ),
        ).then((all) => all.flat())
      : null;
    if (
      !change(
        oneSceneOps(
          now,
          scenes,
          textFor().scene,
          rows?.map(({ path }) => path),
        ),
      )
    )
      return;
    select([scenes[0]]);
    if (!rows) return;
    await doc.flush();
    await layCutRows(projectId, { [scenes[0]]: rows });
  };
  /** And each clip of a scene a scene, as it is cut. */
  const singleScenes = async (id: string) => {
    if (!projectId) return;
    await doc.flush();
    const { [id]: rows } = await cutRows(projectId, [id]).catch(() => ({} as Awaited<ReturnType<typeof cutRows>>));
    const { story: now, edit: change } = latestEdit.current;
    if (!now) return;
    const { ids, ops } = singleOps(now, latest.current.positions, id, rows?.map(({ path }) => path)); // prettier-ignore
    if (!ops.length || !change(ops)) return;
    select([]);
    window.setTimeout(() => board.all(), 60);
    if (!rows) return;
    await doc.flush();
    await layCutRows(projectId, Object.fromEntries(ids.map((one, n) => [one, [rows[n]]])));
  };
  const onSingle = (id: string) =>
    (story && !readOnly && clipOf(story, id).source?.more?.length && story.nodes[id].kind === "scene" && (() => void singleScenes(id))) ||
    null;

  /** Laid out as large as this window shows it. */
  const tidied = (now: Story) => {
    const { clientWidth: width, clientHeight: height } = layer.current ?? { clientWidth: 1100, clientHeight: 837 };
    // notes, pictures and groups somebody has laid on the board stay where they are and stay free
    const loose = lie().filter(({ id }) => !ofFilm(id));
    return Object.fromEntries(
      Object.entries(
        clearOf(tidyBoard(now, { width: width - 48, height: height - (width < 770 ? 166 : 114) }), (id) => cardSize(now, id), loose),
      ).map(([id, at]) => [id, kept(at)]),
    );
  };
  const tidy = () => {
    if (!story) return;
    const positions = tidied(story);
    steps.current.group = Date.now();
    if (edit([{ op: "moveNodes", positions }], { layout: true })) {
      shotsBeside({ ...story, studio: { ...story.studio, layout: positions } });
      requestAnimationFrame(() => requestAnimationFrame(() => fit()));
    }
    steps.current.group = 0;
  };
  /** The shots of its scenes beside the story, as they are laid the first time (../../../film.mjs), scene by scene, each group as high as its rows. */
  const shotsBeside = (now: Story) => {
    const all = theirs.nodes as TheirNode[];
    const taken = [...storyRoom(now, looks.length), ...lie().filter(({ id }) => !ofFilm(id))];
    const changes = reading.flatMap((id) => {
      const group = all.find((one) => one.id === `film-${id}` && !one.parentId);
      if (!group) return [];
      const kids = all.filter((one) => one.parentId === group.id);
      const { tops, height } = closedUp(
        kids.map((one) => ({ id: one.id, y: one.position.y, height: one.measured?.height ?? one.height ?? 350 })),
      );
      const size = { width: group.measured?.width ?? group.width ?? 900, height };
      const position = roomBeside(taken, size);
      taken.push({ ...position, ...size });
      return [
        { id: group.id, type: "position", position },
        { id: group.id, type: "dimensions", dimensions: size, setAttributes: true },
        ...kids.map((one) => ({ id: one.id, type: "position", position: { x: one.position.x, y: tops[one.id] } })),
      ];
    });
    if (changes.length) theirs.onNodeDragStart(), theirs.onNodesChange(changes); // as if they had been drawn there: one step for ⌘Z
  };

  const goBack = (back: boolean) => {
    const all = steps.current;
    const [from, to] = back ? [all.done, all.undone] : [all.undone, all.done];
    for (let one = from.at(-1); one?.who === "assistant"; one = from.at(-1)) {
      const answer = wayBack(projectId);
      if (answer?.turn === one.turn) return answer!.ask();
      from.pop(); // taken back already, or another answer stands after it
    }
    all.quiet = true;
    let group: number | null = null;
    for (let one = from.at(-1); one && (group === null || one.group === group); one = from.at(-1)) {
      from.pop();
      if (one.who === "cast") one.turnOver!();
      const did =
        one.who === "cast" ? "done" : one.who === "canvas" ? (shared.canvas?.step(back) ? "done" : "none") : back ? doc.undo() : doc.redo();
      if (did === "failed") notify(t("story.undo.failed"), { error: true });
      if (did !== "done") continue;
      to.push(one);
      group = one.group;
    }
    // what was done before this page was opened anew is still the story's to take back
    if (group === null && (back ? doc.undo() : doc.redo()) === "failed") notify(t("story.undo.failed"), { error: true });
    all.quiet = false;
  };
  const undo = () => goBack(true);
  const redo = () => goBack(false);

  /** To a card: a scene is gone into when one is near already, everything else is brought into sight. */
  const show = (node: string) => {
    if (story?.nodes[node]?.kind === "scene" && !atMap) return enter(node);
    select([node]);
    if (atMap) centreOn(node);
    else if (boxes[node]) board.showBox(boxes[node], 0.62);
  };
  /** Into a scene: the board comes near to its frame. */
  const enter = useCallback(
    (node: string, pictureAt?: number) => {
      const to = { level: "scene" as const, scene: node, ...(pictureAt === undefined ? {} : { picture: pictureAt }) };
      if (place.level === "scene" && place.scene === node && boxes[node]) board.showBox(boxes[node]);
      setWarm(node); // its lines are there when one lands
      goToPlace(to);
    },
    [place, boxes, board.showBox],
  );
  /** Near to a card that is no scene. */
  const goNear = (node: string) => {
    select([node]);
    if (boxes[node]) board.showBox(boxes[node], 0.62);
    if (readOnly || story?.nodes[node]?.kind !== "choice") return;
    window.setTimeout(() => {
      const fields = [
        ...(root.current?.querySelectorAll<HTMLTextAreaElement>(`.react-flow__node[data-id="${CSS.escape(node)}"] .pb-written`) ?? []),
      ];
      (fields.find((one) => !one.value.trim()) ?? fields[0])?.focus({ preventScroll: true });
    }, 500); // once one has landed there
  };
  goToSpot.current = ({ node }) => (story?.nodes[node]?.kind === "scene" ? enter(node) : goNear(node));
  const onSecondPress = (event: React.MouseEvent, node: { id: string; type?: string }) => {
    if (close || (event.target as Element).closest("button, input, textarea, select")) return;
    window.clearTimeout(calm.current);
    if (node.type === "scene") goInto(node.id);
    else if (node.type === "ending" && write(node.id)) return;
    else if (own(node.id)) goNear(node.id);
  };
  const goTo = (item: CheckItem) => {
    if (item.node !== undefined) show(item.node);
  };

  const applyFix = (item: CheckItem) => {
    if (!item.fix) return;
    if (item.fix.kind === "connect") {
      startConnect(item.fix.node, item.fix.option);
      return;
    }
    if (item.fix.kind === "linkClip") {
      show(item.fix.node);
      return;
    }
    const ops = story && fixOps(story, item.fix, t("story.new.option"));
    if (ops) edit(ops);
  };

  const reloadAfterConflict = () =>
    setConfirm({
      title: t("story.conflict.reload"),
      body: t("story.conflict.confirm"),
      confirm: t("story.conflict.reload"),
      run: () => {
        doc
          .reload()
          .then(() => setSelection([]))
          .catch((error) => notify(String((error as Error).message), { error: true }));
      },
    });

  // the line at the bottom says that somebody else has changed it, too; a press there asks
  const resolve = useRef(reloadAfterConflict);
  resolve.current = reloadAfterConflict;
  useEffect(() => {
    const ask = () => resolve.current();
    addEventListener("pominis:conflict", ask);
    return () => removeEventListener("pominis:conflict", ask);
  }, []);

  /** The keys are the board's again. */
  const toBoard = () => root.current?.closest<HTMLElement>("[data-studio-canvas]")?.focus({ preventScroll: true });
  // Keyboard: only while nothing is being typed, and never through to the canvas underneath.
  const latest = useRef({
    story,
    selection,
    selectedEdge,
    readOnly,
    connect,
    menu,
    panel,
    positions,
    confirm,
    open,
    place,
    order,
    extra,
    fresh,
    onLine,
    was: changed.was,
  });
  latest.current = {
    story,
    selection,
    selectedEdge,
    readOnly,
    connect,
    menu,
    panel,
    positions,
    confirm,
    open,
    place,
    order,
    extra,
    fresh,
    onLine,
    was: changed.was,
  };
  /** Into a card with the keyboard: with the cursor where something is still to be written. */
  const goInto = (id: string) => {
    if (bare(id) && write(id)) return;
    if (story?.nodes[id]?.kind === "scene") enter(id);
    else if (!write(id)) goNear(id);
  };
  const handlers = useRef({
    undo,
    redo,
    remove,
    edit,
    select,
    setFocusName,
    show,
    enter,
    fit,
    goNear,
    goInto,
    write,
    takeApart,
    isNear: () => close,
  });
  handlers.current = {
    undo,
    redo,
    remove,
    edit,
    select,
    setFocusName,
    show,
    enter,
    fit,
    goNear,
    goInto,
    write,
    takeApart,
    isNear: () => close,
  };
  useEffect(() => {
    /** True: it was the story's, the canvas leaves it alone. */
    const keys = (event: KeyboardEvent): boolean => {
      const state = latest.current;
      const run = handlers.current;
      if (event.isComposing || state.confirm || document.querySelector(OVER)) return false;
      const target = event.target instanceof Element ? event.target : document.body;
      const mod = event.metaKey || event.ctrlKey;
      const { key } = event;
      const done = () => {
        event.preventDefault();
        event.stopPropagation();
        return true;
      };
      if (mod && key.toLowerCase() === "k") return true; // the search of the window: the canvas keeps every key from it while nothing has the focus
      if (typing(target)) return false;
      if (mod && key.toLowerCase() === "z") return state.readOnly ? done() : (event.shiftKey ? run.redo() : run.undo(), done());
      if (mod && key.toLowerCase() === "y") return state.readOnly || run.redo(), done();
      // the canvas opens its menu with Tab; from a card of the story it goes on to the next one, in the order the story is told
      if (key === "Tab" && target.closest(".react-flow__node, .pb-floats, .ps-panel, .pb-list")) return true;
      if (!state.story) return false;
      const theirs = (shared.canvas?.nodes ?? []).some((node) => node.selected);
      const card = target.closest(".react-flow__node");
      const id = card === target ? card!.getAttribute("data-id")! : null;
      if (id && Object.hasOwn(state.story.nodes, id) && (key === "Enter" || (key === " " && state.fresh !== id)))
        return key === "Enter" ? run.goInto(id) : run.select([id]), done();
      if (key === "Escape") {
        if (state.connect) return setConnect(null), done();
        if (state.onLine) return setOnLine(null), setSelectedEdge(null), done();
        if (state.menu) return setMenu(null), done();
        if (document.querySelector('[role="menu"]')) return false; // a menu inside a card shuts itself, and the card stays
        if (shared.list) return shared.list.close(), done();
        if (state.panel !== "inspector") return setPanel("inspector"), done();
        if (state.open && !state.open.what.startsWith("picture:")) return setOpen(null), done();
        if (theirs) return false;
        if (state.place.level !== "story") return goToPlace({ level: "story" }), done();
        if (run.isNear()) return run.fit(), done(); // near to a choice or an ending: out to the whole, with that card still chosen
        if (state.selection.length || state.selectedEdge || state.extra)
          return setSelection([]), setSelectedEdge(null), setExtra(null), done();
        return run.fit(), done();
      }
      // a card that was just laid down is written on by typing, as a note of theirs: its words are open before the key does what it does, an input method's too
      if (
        state.fresh &&
        state.selection.length === 1 &&
        state.selection[0] === state.fresh &&
        !theirs &&
        !mod &&
        !event.altKey &&
        !target.closest("button, a, summary, [role=menu]") &&
        ((key.length === 1 && key !== " ") || key === "Process" || event.keyCode === 229) &&
        run.write(state.fresh, true)
      )
        return true;
      if (target.closest("button, a, summary, [role=menu]") && !(target.closest(".pb-near") && key.startsWith("Arrow"))) return false;
      if (state.place.level === "scene" && !mod && !event.altKey && (key === "ArrowLeft" || key === "ArrowRight") && !theirs) {
        const to = state.order[state.order.indexOf(state.place.scene) + (key === "ArrowRight" ? 1 : -1)];
        return to && run.enter(to), done();
      }
      if (mod && key.toLowerCase() === "a") return run.select(Object.keys(state.story.nodes)), false; // and everything of the canvas's own
      if (mod || event.altKey) return false;
      if (key === "Delete" || key === "Backspace") {
        if (state.readOnly) return false;
        if (state.selection.length && state.place.level === "story") return run.remove(state.selection), theirs ? false : done();
        if (state.selectedEdge) return run.takeApart(state.selectedEdge), done();
        return false;
      }
      if (key === "Enter" && state.selection.length === 1 && !theirs) return run.goInto(state.selection[0]), done();
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[key] && state.selection.length && !state.readOnly) {
        const step = event.shiftKey ? 16 : 4;
        const [dx, dy] = arrows[key];
        return (
          run.edit(nudgeOps(state.positions, state.selection, dx * step, dy * step), {
            layout: true,
            merge: `nudge:${state.selection.join(",")}`,
          }),
          done()
        );
      }
      return false;
    };
    shared.keys = keys;
    return () => {
      if (shared.keys === keys) shared.keys = undefined;
    };
  }, []);

  // Focus starts inside the page, so keys never reach the canvas underneath.
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  const onNodesChange = (changes: NodeChange<StoryFlowNode>[]) => {
    const selects = changes.filter((change) => change.type === "select");
    if (selects.length) {
      setSelection((current) => {
        const next = new Set(current);
        for (const change of selects) {
          if (change.type !== "select") continue;
          if (change.selected) next.add(change.id);
          else next.delete(change.id);
        }
        const list = [...next];
        return list.length === current.length && list.every((id, index) => id === current[index]) ? current : list;
      });
      setSelectedEdge(null);
      if (selects.some((change) => change.type === "select" && change.selected)) setExtra(null);
      setPanel("inspector");
    }
    const rest = changes.filter((change) => change.type === "position" || change.type === "dimensions");
    if (rest.length) setFlowNodes((nodes) => applyNodeChanges(rest, nodes));
  };

  const onEdgesChange = (changes: EdgeChange[]) => {
    if (drawing.getState().userSelectionActive) return; // a box is drawn round cards: the lines between them are not what is chosen
    for (const change of changes) {
      if (change.type !== "select") continue;
      if (change.selected) {
        setSelectedEdge(change.id);
        setSelection([]);
      } else setSelectedEdge((current) => (current === change.id ? null : current));
    }
  };

  const onNodeDragStop = (_event: unknown, _node: StoryFlowNode, dragged: StoryFlowNode[]) => {
    if (!story) return;
    // what was put somewhere stays there, and what it would lie on gives way
    const next = apart(
      { ...places, ...Object.fromEntries(dragged.map((node) => [node.id, node.position])) },
      (id) => boxes[id],
      dragged.map((node) => node.id),
    );
    const moved = Object.fromEntries(
      Object.entries(next).flatMap(([id, at]) => {
        const to = kept(at);
        const from = positions[id];
        return !from || Math.abs(from.x - to.x) > 0.2 || Math.abs(from.y - to.y) > 0.2 ? [[id, to]] : [];
      }),
    );
    if (Object.keys(moved).length) edit([{ op: "moveNodes", positions: moved }], { layout: true });
  };

  const calm = useRef(0);
  /** To a card of an outline, near enough to be read; from near a press beside the cards shows all of it again. */
  const bringNear = (id: string) => {
    if (close) return;
    const { height = 900 } = (measured.current[id] ?? {}) as { height?: number };
    const box = id === SHEET ? { ...sheetAt, width: SCENE_W, height } : boxes[id];
    if (box) board.showBox(box, 0.9);
  };
  const onNodeClick = (_event: React.MouseEvent, node: StoryFlowNode) => {
    if (asks) {
      // an outline is changed by saying how: the card that was pressed goes into the message box (src/bench.tsx)
      dispatchEvent(new CustomEvent("pominis:drafted", { detail: node.id === SHEET ? null : node.id }));
      return bringNear(node.id);
    }
    if (!connect) {
      setPanel("inspector");
      // the board waits a moment: moved under a second press it would no longer be the same card
      window.clearTimeout(calm.current);
      if (atMap) calm.current = window.setTimeout(() => ensureVisible(node.id), 340);
      return;
    }
    if (node.id === connect.node) {
      notify(t("story.connect.self"));
      return;
    }
    if (link(connect.node, connect.handle, node.id)) setConnect(null);
  };

  const onPaneClick = (event: React.MouseEvent) => {
    if (asks && close) return fit();
    if (connect) openCreateMenu(event.clientX, event.clientY, connect);
  };

  /** A picture to a line: the first that comes with it, or one more. */
  const putPicture = (scene: string, line: number, item: string): boolean => {
    const row = story && lineRows(story, scene, projectClips?.media ?? null)[line - 1];
    if (!story || !row) return false;
    return edit(row.comes.length ? addPictureOps(story, scene, line, after(row), item) : pictureOps(story, scene, line, item));
  };
  useDrops(layer, readOnly, (from, to) => {
    const one = story && clipOf(story, from.scene).pictures?.[from.place];
    if (!story || !one) return;
    steps.current.group = Date.now();
    if ("line" in to) {
      if (to.scene === from.scene && (one.from ?? 1) === to.line) return void (steps.current.group = 0);
      // out of its line and into the other, one step
      const out = changePictureOps(story, from.scene, from.place, null);
      const without = applyOps(story, out);
      const row = without.ok && without.story ? lineRows(without.story, to.scene, projectClips?.media ?? null)[to.line - 1] : null;
      if (without.ok && without.story && row)
        edit([...out, ...addPictureOps(without.story, to.scene, to.line, row.comes.length ? after(row) : 0, one.item)]);
    } else if (edit(changePictureOps(story, from.scene, from.place, null))) {
      const at = flow.screenToFlowPosition(to);
      shared.canvas?.file(decodeURI(one.item), { x: at.x - 95, y: at.y - 100 }, { w: 190, h: 338 });
    }
    steps.current.group = 0;
  });

  // one board, two owners: each gets what happened to its own cards and lines
  const own = (id: string | null | undefined) => id != null && story !== null && Object.hasOwn(story.nodes, id);
  /** Made from the story, but no card of the plot: people, places, loose pictures, the words over them. */
  const made = (id: string) => /^(person|place|loose|word):/.test(id);
  const ownEdge = (id: string) => id.startsWith("e:");
  const both = <T,>(list: T[], id: (one: T) => string, mine: (id: string) => boolean): [T[], T[]] => [
    list.filter((one) => mine(id(one))),
    list.filter((one) => !mine(id(one)) && !made(id(one))),
  ];
  const lying = useMemo(
    () =>
      new Set<string>(
        theirs.nodes.flatMap(
          (node: { data: { path?: string; versions?: string[] } }) =>
            [node.data.path, ...(node.data.versions ?? [])].filter(Boolean) as string[],
        ),
      ),
    [theirs.nodes],
  );
  // the canvas chooses by itself what it has just laid down: then that alone is chosen, and no scene goes along when it is dragged
  const chosenThere = useMemo(
    () =>
      theirs.nodes
        .filter((node: { selected?: boolean }) => node.selected)
        .map((node: { id: string }) => node.id)
        .join(" "),
    [theirs.nodes],
  );
  /** Those of its cards somebody has chosen by a press, a box or a key. */
  const pressed = useRef(new Set<string>());
  useEffect(() => {
    const ids = chosenThere.split(" ").filter(Boolean);
    if (ids.some((id: string) => !pressed.current.has(id))) setSelection([]), setSelectedEdge(null), setExtra(null);
    pressed.current = new Set(ids);
  }, [chosenThere]);
  // a file that has just come to lie there is what was touched last: ⌫ does not mean the scene that was chosen before, and no bar lies over it
  const lay = useRef<{ ids: Set<string>; ready: boolean } | null>(null);
  useEffect(() => {
    const ids = new Set<string>(theirs.nodes.filter((one: { type?: string }) => one.type === "file").map((one: { id: string }) => one.id));
    const before = lay.current;
    lay.current = { ids, ready: Boolean(shared.canvas?.ready) };
    if (before?.ready && !assistantBusy && [...ids].some((id) => !before.ids.has(id))) setSelection([]), setSelectedEdge(null);
  }, [theirs.nodes, flowNodes]); // eslint-disable-line react-hooks/exhaustive-deps
  const [taken, setTaken] = useState<{ id: string; x: number; y: number } | null>(null);
  const lyingAt = JSON.stringify(lyingThere().map((one) => [one.x, one.y, one.width, one.height].map((value) => Math.round(value * UNIT))));
  const peopleNodes = useMemo(
    () =>
      asks
        ? []
        : people.nodes(
            lying,
            {
              people: () => window.dispatchEvent(new Event("pominis:people")),
              drawer: (path) => window.dispatchEvent(new CustomEvent("pominis:unused", { detail: path })),
            },
            (JSON.parse(lyingAt) as number[][]).map(([x, y, width, height]) => ({ x, y, width, height })),
          ),
    [people.nodes, lying, lyingAt, asks],
  );
  peopleTop.current = peopleNodes.length ? Math.min(...peopleNodes.map((node) => node.position.y)) - 30 : null;
  const measured = useRef<Record<string, unknown>>({});
  /** The card with the words of the outline: before the first one of the plot. */
  const sheetAt = useMemo(() => {
    const all = Object.values(boxes);
    const first = story?.start ? boxes[story.start] : undefined;
    return all.length ? { x: Math.min(...all.map((one) => one.x)) - SCENE_W - 170, y: first?.y ?? all[0].y } : { x: 0, y: 0 };
  }, [boxes, story?.start]);
  const sheetNode: OutlineFlowNode | null = sheet && {
    id: SHEET,
    type: "outline",
    position: sheetAt,
    width: SCENE_W,
    selectable: false,
    focusable: false,
    draggable: false,
    data: { title: sheet.title, premise: sheet.premise, size: sheet.size },
  };
  // the cards of an outline come one after another while it is written: as long as nobody has touched the board, all of it is in sight
  const cards = asks && story ? Object.keys(story.nodes).length : 0;
  const asked0 = useRef(asks);
  useEffect(() => {
    if (asks === asked0.current && !asks) return;
    asked0.current = asks;
    hand.current = false;
    setSelection([]); // what was chosen is a card of the other one
    if (asks) return;
    const soon = window.setTimeout(() => hand.current || fit(), 600); // agreed to: the story stands in its place, with larger cards
    return () => window.clearTimeout(soon);
  }, [asks]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!asks) return;
    const soon = window.setTimeout(() => hand.current || fit(), 350);
    return () => window.clearTimeout(soon);
  }, [asks, cards, fit]);
  // opened to be read again one goes to it, and shut the whole of the story is seen
  const reads = sheet !== null && !asks;
  const read = useRef(false);
  useEffect(() => {
    if (reads === read.current) return;
    read.current = reads;
    const soon = window.setTimeout(() => {
      const { height = 900 } = (measured.current[SHEET] ?? {}) as { height?: number };
      if (reads) board.showBox({ ...sheetAt, width: SCENE_W, height });
      else fit();
    }, 140);
    return () => window.clearTimeout(soon);
  }, [reads]); // eslint-disable-line react-hooks/exhaustive-deps
  // the step "People", and "All" at a person: to where they stand on the board
  const latestPeople = useRef(peopleNodes);
  latestPeople.current = peopleNodes;
  useEffect(() => {
    const go = () => {
      const there = latestPeople.current.filter((one) => one.type === "person" || one.type === "word");
      if (!there.some((one) => one.type === "person")) return notify(bench().nobodyYet);
      const box = there.map(({ position: { x, y }, width = 0, height = 0 }) => ({ x, y, right: x + width, bottom: y + height }));
      const [x, y] = [Math.min(...box.map((one) => one.x)), Math.min(...box.map((one) => one.y))];
      board.showBox(
        { x, y, width: Math.max(...box.map((one) => one.right)) - x, height: Math.max(...box.map((one) => one.bottom)) - y },
        0.62,
      );
    };
    addEventListener("pominis:people", go);
    return () => removeEventListener("pominis:people", go);
  }, [board.showBox]); // eslint-disable-line react-hooks/exhaustive-deps
  const castNodes = [...(sheetNode ? [sheetNode] : []), ...peopleNodes].map((node) => ({
    ...node,
    selected: node.id === extra,
    zIndex: node.id === taken?.id ? 5000 : 1,
    ...(taken && node.id === taken.id ? { position: { x: taken.x, y: taken.y } } : {}),
    ...(measured.current[node.id] ? { measured: measured.current[node.id] } : {}),
  }));
  const allNodes = [...flowNodes, ...castNodes, ...theirs.nodes];
  const allEdges = useMemo(() => [...edges, ...theirs.edges], [edges, theirs.edges]);
  const nodeTypes = useMemo(() => ({ ...theirs.nodeTypes, ...storyNodeTypes }), [theirs.nodeTypes]);
  const edgeTypes = useMemo(() => ({ ...theirs.edgeTypes, ...storyEdgeTypes }), [theirs.edgeTypes]);
  /** The picture a loose thing on the board shows: ours, a file on their canvas, one that was made there. */
  const pictureOf = (node: { id: string; data: any }): string | null => {
    const path = node.id.startsWith("loose:") ? decodeURI(node.data.asset) : typeof node.data?.path === "string" ? node.data.path : null;
    return path && /\.(png|jpe?g|webp|avif|gif)$/i.test(path) ? path : null;
  };
  /** Somebody's card under the pointer, whatever is carried over it. */
  const personUnder = (at: { x: number; y: number }) =>
    document
      .elementsFromPoint(at.x, at.y)
      .map((one) => one.closest<HTMLElement>(".react-flow__node-person"))
      .find((one) => one?.dataset.id?.startsWith("person:")) ?? null;
  /** The line of the plot at one of these places of the screen. */
  const wireAt = (places: number[][]): HTMLElement | null =>
    places
      .flatMap(([x, y]) => document.elementsFromPoint(x, y))
      .map((one) => one.closest<HTMLElement>(".react-flow__edge"))
      .find((one) => one?.dataset.id && ownEdge(one.dataset.id)) ?? null;
  /** The line of the plot under a card that is carried by itself, when it can go into it. */
  const lineUnder = (event: MouseEvent | TouchEvent, id: string): HTMLElement | null => {
    if (!story || readOnly || !standsAlone(story, id)) return null;
    const at = pointOf(event);
    const card = root.current?.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    return wireAt([[at.x, at.y], ...(card ? [[card.left + card.width / 2, card.top + card.height / 2]] : [])]);
  };
  /** The same under a tool that is drawn out of the row: near a line is near enough. An ending has no way on and goes into none. */
  const wireUnder = (kind: NewKind, { x, y }: { x: number; y: number }) =>
    kind === "ending" ? null : wireAt([[x, y], ...[8, 16].flatMap((far) => [[x, y - far], [x, y + far], [x - far, y], [x + far, y]])]); // prettier-ignore
  const dropTool = (kind: NewKind, at: { x: number; y: number }) => {
    const wire = wireUnder(kind, at)?.dataset.id;
    if (wire) return putBetween(kind as "scene" | "choice", wire);
    if (document.elementFromPoint(at.x, at.y)?.closest(".react-flow__pane, .react-flow__node, .react-flow__edge"))
      addNode(kind, flow.screenToFlowPosition(at));
  };
  const onBoth = {
    nodes: allNodes,
    edges: allEdges,
    nodeTypes,
    edgeTypes,
    onNodesChange: (changes: NodeChange<StoryFlowNode>[]) => {
      const [mine, others] = both(changes, (change) => (change as { id: string }).id, own);
      for (const change of changes as Array<{
        id: string;
        type: string;
        selected?: boolean;
        dimensions?: unknown;
        position?: { x: number; y: number };
        dragging?: boolean;
      }>) {
        if (!made(change.id)) continue;
        if (change.type === "dimensions" && change.dimensions) measured.current[change.id] = change.dimensions;
        else if (change.type === "position" && change.position && change.dragging) setTaken({ id: change.id, ...change.position });
        else if (change.type === "select") setExtra((now) => (change.selected ? change.id : now === change.id ? null : now));
      }
      if (mine.length) onNodesChange(mine);
      for (const change of others as { type: string; id: string; selected?: boolean }[])
        if (change.type === "select" && change.selected) pressed.current.add(change.id);
      if (others.length) theirs.onNodesChange(others);
      if (others.some((change) => change.type === "select" && change.selected)) setExtra(null);
    },
    onEdgesChange: (changes: EdgeChange[]) => {
      const [mine, others] = both(changes, (change) => (change as { id: string }).id, ownEdge);
      if (mine.length) onEdgesChange(mine);
      if (others.length) theirs.onEdgesChange(others);
    },
    onNodeDragStart: (event: unknown, node: StoryFlowNode, list: StoryFlowNode[]) => {
      const [, others] = both(list, (one) => one.id, own);
      if (others.length) theirs.onNodeDragStart(event, own(node.id) ? others[0] : node, others);
    },
    onNodeDrag: (event: MouseEvent | TouchEvent, node: StoryFlowNode, list: StoryFlowNode[]) => {
      if (list.length === 1 && own(node.id)) return light(lineUnder(event, node.id));
      const films = filmsUnder(event, list);
      if (films) return light(films.element);
      if (list.every(({ id }) => !own(id) && !made(id)) && filmCards(list.map(({ id }) => id))) return light(null);
      if (list.length === 1 && !own(node.id) && pictureOf(node)) {
        const at = pointOf(event);
        light(lineAt(at.x, at.y)?.element ?? personUnder(at)?.querySelector<HTMLElement>(".is-card") ?? null);
      }
    },
    onNodeDragStop: (event: MouseEvent | TouchEvent, node: StoryFlowNode, list: StoryFlowNode[]) => {
      light(null);
      const [mine, others] = both(list, (one) => one.id, own);
      const films = filmsUnder(event, list);
      if (films) {
        theirs.onNodeDragStop(event, node, others);
        return void putFilms({ files: [], paths: films.paths }, films.place, films.ids);
      }
      const at = pointOf(event);
      const who = list.length === 1 && !own(node.id) && !readOnly && pictureOf(node) ? personUnder(at) : null;
      if (who) {
        giveFace(who.dataset.id!.slice(7), pictureOf(node)!);
        if (!made(node.id) && node.type === ("file" as string)) shared.canvas?.remove([node.id]);
        else if (!made(node.id)) theirs.onNodeDragStop(event, node, others);
        return void setTaken(null);
      } // it is their face now and no longer a loose thing
      const line = list.length === 1 && !own(node.id) && !readOnly ? lineAt(at.x, at.y) : null;
      const picture = line && pictureOf(node);
      if (line && picture) {
        steps.current.group = Date.now();
        // one that lay on their canvas has found its place: it goes from the board into the line
        if (putPicture(line.scene, line.line, picture) && !made(node.id) && node.type === ("file" as string))
          shared.canvas?.remove([node.id]);
        else if (!made(node.id)) theirs.onNodeDragStop(event, node, others);
        steps.current.group = 0;
        setTaken(null);
        return;
      }
      // a loose picture that is put somewhere by hand becomes a thing of the board, with a place of its own
      if (made(node.id) && taken) {
        const path = pictureOf(node);
        if (path && atMap) shared.canvas?.file(path, { x: taken.x, y: taken.y }, { w: 190, h: 338 });
        return void setTaken(null);
      }
      const wire = mine.length === 1 && list.length === 1 ? lineUnder(event, node.id)?.dataset.id : undefined;
      const [, source, handle] = wire?.split(":") ?? [];
      const into = source && handle && story ? intoOps(story, positions, node.id, source, handle) : [];
      if (into.length && edit(into)) return void (moved.current = node.id);
      if (mine.length) onNodeDragStop(event, node, mine);
      if (others.length) theirs.onNodeDragStop(event, own(node.id) ? others[0] : node, others);
    },
    onNodeClick: (event: React.MouseEvent, node: StoryFlowNode) =>
      own(node.id)
        ? onNodeClick(event, node)
        : node.id === SHEET
        ? bringNear(SHEET)
        : made(node.id)
        ? undefined
        : theirs.onNodeClick(event, node),
    onNodeDoubleClick: onSecondPress,
    onNodeContextMenu: (event: React.MouseEvent, node: StoryFlowNode) => {
      if (!own(node.id) && !made(node.id)) theirs.onNodeContextMenu(event, node);
    },
    onEdgeClick: (event: React.MouseEvent, edge: Edge) => {
      if (!ownEdge(edge.id)) return void theirs.onEdgeClick(event, edge);
      const room = floats?.getBoundingClientRect();
      if (room && !readOnly && !connect) setOnLine({ edge: edge.id, x: event.clientX - room.left, y: event.clientY - room.top });
    },
    onEdgeContextMenu: (event: React.MouseEvent, edge: Edge) => {
      if (!ownEdge(edge.id)) theirs.onEdgeContextMenu(event, edge);
    },
    onConnect: (connection: Connection) => (own(connection.source) ? onConnect(connection) : theirs.onConnect(connection)),
    onConnectEnd: (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (own(state.fromNode?.id)) return onConnectEnd(event, state);
      const from = state.isValid ? null : state.fromNode && filmsUnder(event, [state.fromNode]);
      if (from) return void putFilms({ files: [], paths: from.paths }, from.place, from.ids);
      theirs.onConnectEnd(event, state);
    },
    isValidConnection: (connection: Connection) =>
      own(connection.source) || own(connection.target)
        ? own(connection.source) && own(connection.target) && connection.source !== connection.target
        : theirs.isValidConnection(connection),
    onPaneClick: (event: React.MouseEvent) => {
      theirs.onPaneClick(event);
      onPaneClick(event);
      setExtra(null);
      setOpen(null);
      setOnLine(null);
    },
    onMoveStart: (event: unknown, view: unknown) => {
      theirs.onMoveStart?.(event, view);
      board.onMoveStart(event);
      if (event) setOnLine(null);
    },
    onMoveEnd: (event: unknown) => board.onMoveEnd(event),
    // all of the story stays in the page: what comes and goes while one flies is what makes flying stumble
    onlyRenderVisibleElements: false,
  };

  const byLine = useBring({ projectId, story, change: changeScene, notify, title: nameOf });
  /** Into a scene; clips into one of clips, or an empty one, as what it is. */
  const bring: typeof byLine = async (list, scene, line, videos = [], images = []) =>
    story && takesClips(story, scene) && !images.length && list.length + videos.length > 0 && list.every(isFilmFile)
      ? putFilms({ files: list, paths: videos }, { scene })
      : byLine(list, scene, line, videos, images);
  const files = useFiles({
    projectId,
    story,
    readOnly,
    bring,
    notify,
    onFace: (name, file) => giveFace(name, file),
    onFilms: (films, place) => void putFilms(films, place),
    toBoard: toBoard_,
  });
  const nodeActions = useMemo(
    () => ({
      next: (node: string, sign: HTMLElement) => {
        const { left, bottom } = sign.getBoundingClientRect();
        const edge = root.current?.getBoundingClientRect().right ?? innerWidth; // over the board, never over the chat beside it
        setMenu({ x: Math.min(left, edge - 184), y: bottom + 8, source: { node, handle: HANDLE_NEXT }, follows: true });
      },
      addOption: (node: string) => {
        if (!edit([{ op: "addOption", node, label: t("story.new.option") }])) return;
        select([node]);
        // what is typed next is its words, and not a message to the assistant
        window.setTimeout(() => {
          const last = document.querySelectorAll<HTMLTextAreaElement>(
            `.react-flow__node[data-id="${CSS.escape(node)}"] .ps-option textarea`,
          );
          const field = last[last.length - 1];
          field?.focus({ preventScroll: true });
          field?.select();
        }, 60);
      },
      write: (node: string, option: string | null, text: string) => {
        const card = latestEdit.current.story?.nodes[node];
        if (card?.kind === "ending")
          return void edit([{ op: "setField", node, field: "title", value: reworded(latestEdit.current.story!, card.title, text) ?? "" }], {
            merge: `${node}::title`,
          });
        const now = card as ChoiceNode | undefined;
        const of = option === null ? now?.prompt : now?.options.find((one) => one.id === option)?.label;
        edit(
          [
            {
              op: "setField",
              node,
              ...(option === null ? { field: "prompt" } : { option, field: "label" }),
              value: reworded(latestEdit.current.story!, of, text) ?? "",
            } as Op,
          ],
          { merge: `${node}:${option ?? ""}:label` },
        );
      },
      sealed: doc.seal,
      hear: sound.play,
    }),
    [edit, select, t, sound.playing], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const summary = story ? storySummary(story, routeSet) : null;
  const unreadable = !story && doc.storage !== null && (doc.storage.status === "invalid" || doc.storage.status === "corrupt");
  const loaded = items.known;
  const ready = doc.load.status === "ready" && loaded;
  // a clip that lies on the canvas, or several that are chosen together, can be a scene, too, also the first one (rules in pominis/page/window.mjs put the button there); and what was asked for in Cut
  const makes = useRef({ putFilms, filmCards, singleScenes });
  makes.current = { putFilms, filmCards, singleScenes };
  useEffect(() => {
    if (readOnly || !ready || unreadable) return;
    shared.oneScene = (ids) => {
      const paths = makes.current.filmCards(ids);
      if (!paths) return null;
      const all = ids.map((id) => (theirs.nodes as TheirNode[]).find((one) => one.id === id)!);
      const order = all.map((one, n) => ({ ...one.position, path: paths[n] })).sort((a, b) => (Math.abs(a.y - b.y) > 120 ? a.y - b.y : a.x - b.x)); // prettier-ignore
      return () => void makes.current.putFilms({ files: [], paths: order.map((one) => one.path) }, { at: { x: order[0].x + (nodeWidth("scene") * UNIT) / 2, y: order[0].y + HALF * UNIT } }, ids); // prettier-ignore
    };
    window.dispatchEvent(new Event("pominis:tools"));
    return () => {
      shared.oneScene = null;
    };
  }, [ready, unreadable, readOnly, theirs.nodes]);
  /** The card whose bar is shown: chosen from afar, or a card that is no scene. A scene seen near has its own head. */
  const barred =
    !asks &&
    only !== null &&
    story &&
    Object.hasOwn(story.nodes, only) &&
    !connect &&
    !here.follow &&
    (atMap || story.nodes[only].kind !== "scene")
      ? only
      : null;
  /** What lies over the board at the right for a while: the checks, what the story remembers. A card's settings stand at the card. */
  const rightPanel: Panel | null = ready && panel !== "inspector" ? panel : null;
  // A scene that is gone (deleted, taken back, another version) is left.
  useEffect(() => {
    if (ready && !asks && !atMap && (!story || (place.level === "scene" && inside === null))) goToPlace({ level: "story" });
  }, [ready, asks, atMap, story, place, inside]);
  // The scene one is near to is the chosen one, so it is seen from afar where one was; what was open in another closes.
  const wasInside = useRef<string | null>(null);
  useEffect(() => {
    if (inside) {
      setSelection((now) => (now.length === 1 && now[0] === inside ? now : [inside]));
      setSelectedEdge(null);
      setOpen((now) =>
        place.level === "scene" && place.picture !== undefined
          ? { scene: inside, what: `picture:${place.picture}` }
          : now?.scene === inside
          ? now
          : null,
      );
      if (wasInside.current === null) setPanel("inspector");
    } else if (atMap && wasInside.current) {
      const from = wasInside.current;
      setOpen(null);
      // who works with the keyboard goes on from the card of the scene one was in
      if (
        writing === null &&
        Date.now() > toBox.current &&
        (!document.activeElement || document.activeElement === document.body || root.current?.contains(document.activeElement))
      )
        window.setTimeout(
          () =>
            root.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(from)}"]`)?.focus({ preventScroll: true }),
          30,
        );
    }
    wasInside.current = inside;
  }, [inside, atMap, place.level === "scene" ? place.picture : undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  // the canvas keeps clear of the story, its row of tools begins with ours, and what an assistant puts on it is only pointed at
  useEffect(() => {
    const boxed = ({ x, y, width, height }: Box) => ({ x, y, w: width, h: height });
    shared.boxes = () => Object.values(boxes).map(boxed);
    shared.room = ({ w, h }, others) =>
      story &&
      roomBeside([...storyRoom(story, looks.length), ...others.map((one) => ({ ...one, width: one.w, height: one.h }))], {
        width: w,
        height: h,
      });
    return () => {
      shared.boxes = shared.room = undefined;
    };
  }, [boxes, looks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const canDo = { add: addNode, tidy, goBack, wireUnder, dropTool };
  const latestDoes = useRef(canDo);
  latestDoes.current = canDo;
  useEffect(() => {
    shared.tools = ready
      ? {
          add: (kind: NewKind, at?: { x: number; y: number }) => latestDoes.current.add(kind, at),
          over: (kind: NewKind, at: { x: number; y: number } | null) => light(at && latestDoes.current.wireUnder(kind, at)),
          drop: (kind: NewKind, at: { x: number; y: number }) => latestDoes.current.dropTool(kind, at),
          tidy: () => latestDoes.current.tidy(),
          off: readOnly || unreadable,
          empty: story === null,
        }
      : null;
    window.dispatchEvent(new Event("pominis:tools"));
    return () => {
      shared.tools = null;
    };
  }, [ready, story !== null, readOnly, unreadable]);
  useEffect(() => {
    const id = shared.single;
    if (!ready || !story || !id) return;
    shared.single = null;
    if (story.nodes[id]?.kind === "scene") void makes.current.singleScenes(id);
  }, [ready, story !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  // the settings of the story (src/settings.tsx) change it as the board does; ⌘K (src/palette.ts) opens a panel of it
  useEffect(() => {
    shared.edit = readOnly ? null : edit;
    return () => {
      shared.edit = null;
    };
  }, [edit, readOnly]);
  useEffect(() => {
    if (!ready || story === null) return;
    const show = (event: Event) => {
      const what = (event as CustomEvent<string>).detail;
      if (what === "tidy") latestDoes.current.tidy();
      else {
        shared.list?.close();
        setPanel(what === "memory" ? "memory" : "checks");
      }
      window.setTimeout(toBoard, 60); // the window it was asked in gives the keys back to its button first
    };
    addEventListener("pominis:open", show);
    return () => removeEventListener("pominis:open", show);
  }, [ready, story !== null]);
  // OpenFilm's list of what is on the board stands where the checks do: one place at the right, for one thing at a time
  useEffect(() => {
    const look = () => shared.list && setPanel("inspector");
    addEventListener("pominis:list", look);
    return () => removeEventListener("pominis:list", look);
  }, []);
  // the story's cards in that list, with what is said on them, so that a search there finds a line; and what its files are used for, in OpenFilm's library
  const listed = useMemo(() => {
    if (!story || !projectId) return null;
    const small = (path: string) =>
      `/api/projects/${encodeURIComponent(projectId)}/media?what=frame&path=${encodeURIComponent(path)}&ms=0&w=132`;
    const dot = " \u00b7 ";
    const rows: BoardRow[] = [
      ...reading.map((id) => {
        const node = story.nodes[id];
        const kind = viewKind(node);
        const words =
          node.kind === "scene"
            ? linesOf(plain(story, (node as SceneNode).text)).map((line) => line.whole)
            : node.kind === "choice"
            ? (node as ChoiceNode).options.map((option) => plain(story, option.label))
            : [];
        const cover = clipOf(story, id).pictures?.[0]?.item;
        return {
          id,
          kind,
          name: titleOf(id),
          note: [t(KIND_KEYS[kind]), ...words].join(dot),
          cover: cover ? small(cover) : null,
        };
      }),
      ...peopleNodes.flatMap(({ id, type, data }) =>
        type === "person"
          ? [{ id, kind: "person", name: data.name, note: data.note, cover: data.asset && small(decodeURI(data.asset)) }]
          : [],
      ),
    ];
    const uses = usesOfFiles(story);
    const titleOfStory = plain(story, story.episode.title); // what its cover belongs to
    const faces = new Map(looks.flatMap((look) => [look.picture, ...look.earlier].map((path) => [path, look.name] as const)));
    const linesIn = new Map(
      Object.entries(story.nodes).flatMap(([id, node]) =>
        node.kind === "scene" ? [[id, linesOf(plain(story, (node as SceneNode).text)).map((line) => line.whole)] as const] : [],
      ),
    );
    /** A file of the story by its place in it, and where it stands among the others: people first, then scene by scene; what was drawn for a scene and is not shown any more at its end. */
    const called = (path: string): { name: string; under: string; order: number } | null => {
      const use = uses.get(path);
      if (use && isFilm(path) && use.picture === undefined && clipOf(story, use.scenes[0]).cut?.item !== path) return null; // a clip somebody has brought is called as its file is
      const scene = use?.scenes[0] ?? /(?:^|\/)(s\w*)-p[^/]*$/.exec(path)?.[1];
      const row = scene === undefined ? -1 : reading.indexOf(scene);
      if (row < 0)
        return faces.has(path) ? { name: faces.get(path)!, under: t("story.file.face"), order: 1 + [...faces.keys()].indexOf(path) } : null;
      const place = (row + 1) * 1000;
      const [at, lines] = [titleOf(scene!), linesIn.get(scene!) ?? []];
      if (!use) return { name: t("story.file.earlier", { scene: at }), under: "", order: place + 900 };
      if (use.picture !== undefined) {
        const line = clipOf(story, scene!).pictures?.[use.picture]?.from ?? 1;
        return {
          name: t("story.file.picture", { scene: at, number: use.picture + 1 }),
          under: lines[line - 1] ?? "",
          order: place + use.picture + (isFilm(path) ? 0.5 : 0),
        };
      }
      const line = use.words === undefined ? 0 : lines.indexOf(use.words) + 1;
      if (line) return { name: t("story.file.line", { scene: at, number: line }), under: use.words!, order: place + 300 + line };
      const [key, order] = isFilm(path)
        ? (["film", 700] as const)
        : use.words !== undefined
        ? (["music", 600] as const)
        : (["sound", 650] as const);
      return { name: t(`story.file.${key}`, { scene: at }), under: use.words ?? "", order: place + order };
    };
    return {
      project: projectId,
      rows,
      called,
      wide: story.episode.aspect === "16:9",
      said: (path: string) => {
        const use = uses.get(path);
        const { cover } = story.studio;
        if (!use) return faces.get(path) ?? (cover && "item" in cover && cover.item === path ? titleOfStory : null);
        return use.words || use.scenes.length > 1
          ? [use.scenes.map(nodeBadge).join(t("story.rule.comma")), use.words && brief(use.words, 13)].filter(Boolean).join(dot)
          : titleOf(use.scenes[0]);
      },
      words: (path: string) => [uses.get(path)?.words ?? "", ...(uses.get(path)?.scenes ?? []).map(titleOf)].join(" "),
      uses,
    };
  }, [story, projectId, peopleNodes, reading, titleOf, looks, t]);
  const showRow = (id: string) => {
    if (own(id)) return story!.nodes[id].kind === "scene" ? enter(id) : goNear(id);
    const person = peopleNodes.find((node) => node.id === id);
    if (!person) return;
    if (!atMap) goToPlace({ level: "story" });
    setSelection([]);
    setExtra(id);
    board.keepIn({ ...person.position, width: person.width ?? 0, height: person.height ?? 0 });
  };
  const does = useRef({ showRow, hear: sound.play });
  does.current = { showRow, hear: sound.play };
  useEffect(() => {
    shared.listed = ready
      ? listed && {
          ...listed,
          show: (id: string) => does.current.showRow(id),
          go: (path: string, heard: boolean) => {
            if (heard) return does.current.hear(encodeURI(path));
            const use = listed.uses.get(path);
            if (use) goToPlace({ level: "scene", scene: use.scenes[0], ...(use.picture === undefined ? {} : { picture: use.picture }) });
          },
        }
      : null;
    window.dispatchEvent(new Event("pominis:tools"));
  }, [ready, listed]);
  const last = useRef(listed);
  last.current = listed;
  // on Play the files keep their names, and a press leads back here (src/bench.tsx)
  useEffect(
    () => () => {
      const lead = (id: string) => void window.dispatchEvent(new CustomEvent("pominis:changed", { detail: [id] }));
      shared.listed = last.current && {
        ...last.current,
        show: lead,
        go: (path: string) => {
          const use = last.current!.uses.get(path);
          if (use) lead(use.scenes[0]);
        },
      };
      window.dispatchEvent(new Event("pominis:tools"));
    },
    [],
  );
  // "Undo" and "Redo" in the canvas's menu of the right button know what was done last, on the plot, too (pominis/page/rules.mjs)
  useEffect(() => {
    const at = window as { pominisMenu?: ((items: { id: string; disabled?: boolean; onSelect?: () => void }[]) => unknown) | null };
    at.pominisMenu = (items) =>
      items.map((one) =>
        one.id !== "undo" && one.id !== "redo"
          ? one
          : {
              ...one,
              disabled:
                readOnly ||
                !(steps.current[one.id === "undo" ? "done" : "undone"].length || (one.id === "undo" ? doc.canUndo : doc.canRedo)),
              onSelect: () => latestDoes.current.goBack(one.id === "undo"),
            },
      );
    return () => {
      at.pominisMenu = null;
    };
  }, [readOnly, doc]);
  useEffect(() => {
    const look = () => void (ready && story !== null && checksAsked() && setPanel("checks"));
    look();
    addEventListener("pominis:list", look); // from the share window, while this page is there already
    return () => removeEventListener("pominis:list", look);
  }, [ready, story !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  // the line at the bottom opens the list of what is found and closes it; where this page is not there it leads here first
  useEffect(() => {
    if (!ready || story === null) return;
    const turn = (event: Event) => (
      event.preventDefault(), shared.list?.close(), setPanel((now) => (now === "checks" ? "inspector" : "checks"))
    );
    addEventListener("pominis:checks", turn);
    return () => removeEventListener("pominis:checks", turn);
  }, [ready, story !== null]);
  // a card somebody was led to from elsewhere: from the settings, where they say what depends on a thing; and those an answer in the chat has
  // changed (pominis/page/Changed.tsx), at every press the next one: the ones it names, else what the last answer did
  useEffect(() => {
    const choose = (event: Event) => {
      const asked = (event as CustomEvent<string | string[]>).detail;
      const { story: now, selection: chosen, was } = latest.current;
      const list = (typeof asked === "string" ? [asked] : asked.length ? asked : Object.keys(was)).filter(
        (id) => now && Object.hasOwn(now.nodes, id),
      );
      if (list.length) handlers.current.show(list[(list.indexOf(chosen[0]) + 1) % list.length]);
      else handlers.current.fit();
      window.setTimeout(toBoard, 60);
    };
    window.addEventListener("pominis:choose", choose);
    return () => window.removeEventListener("pominis:choose", choose);
  }, []);
  // What was agreed to and could not be made says so where one is, also when the yes was given in the chat.
  const failures = useRef<Set<string> | null>(null); // those from before the page was opened are not told again
  useEffect(() => {
    if (!making) return;
    const kinds = [
      ["redraws", "story.redraw.failed"],
      ["lines", "story.speak.failed"],
    ] as const;
    const now = kinds.flatMap(([kind, said]) =>
      Object.entries(making[kind] ?? {}).flatMap(([node, entry]) =>
        entry.failed ? [{ key: `${node} ${entry.attempt ?? 0}`, entry, said }] : [],
      ),
    );
    const known = failures.current;
    for (const { key, entry, said } of known ? now : [])
      if (!known!.has(key)) notify(`${nameOf(entry.scene)}: ${t(said)} ${entry.said ?? ""}`, { error: true });
    failures.current = new Set([...(known ?? []), ...now.map(({ key }) => key)]);
  }, [making]); // eslint-disable-line react-hooks/exhaustive-deps
  // A picture that was made different is put in its place by the Studio's server, whatever tab is shown. Here it is said, and
  // undo brings the old one back, as after a change of one's own; both stand among its versions.
  const swapped = useRef(new Set<string>());
  const arrived = useRef<Set<string> | null>(null); // those from before the page was opened are no news
  const lists = useRef(new Map<string, readonly PictureRef[]>()); // the pictures of a scene as they stood when a file was last among them
  useEffect(() => {
    if (!story || !making) return;
    const made = Object.entries(making.redraws ?? {}).flatMap(([node, entry]) =>
      entry.state === "made" && entry.taken && entry.scene ? [{ node, entry }] : [],
    );
    arrived.current ??= new Set(made.map(({ node }) => node));
    for (const { node, entry } of made) {
      if (arrived.current.has(node)) continue;
      const scenes = Object.keys(story.nodes).filter((id) => clipOf(story, id).pictures?.some((picture) => picture.item === node));
      if (!scenes.length) continue; // the story with it is still on its way
      arrived.current.add(node);
      const moved = scenes.some((id) =>
        lists.current.get(`${id} ${entry.of}`)?.some((picture) => picture.item === entry.of && picture.video),
      );
      const before = scenes.flatMap((id) => {
        const was = lists.current.get(`${id} ${entry.of}`);
        return was ? [{ op: "setPictures" as const, node: id, pictures: [...was] }] : [];
      });
      if (before.length === scenes.length && !readOnly) {
        doc.remember(
          scenes.map((id) => ({ op: "setPictures" as const, node: id, pictures: [...clipOf(story, id).pictures!] })),
          before,
        );
        stepped("story");
      }
      notify(t(moved ? "story.redraw.doneMoves" : "story.redraw.done", { title: nameOf(entry.scene) }));
    }
    for (const id of Object.keys(story.nodes)) {
      const { pictures } = clipOf(story, id);
      for (const picture of pictures ?? []) lists.current.set(`${id} ${picture.item}`, pictures!);
    }
  }, [making?.redraws, story]); // eslint-disable-line react-hooks/exhaustive-deps
  // A clip that was made on the canvas, or by an assistant, has gone to its line (pominis/money/shots.mjs): one step back, as above.
  const shots = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!story || !making?.landed) return;
    shots.current ??= new Set(making.landed.map(({ at }) => at));
    for (const { at, scene, forward, inverse } of making.landed) {
      const films = forward.flatMap((op) => (op.op === "setPictures" ? (op.pictures ?? []).flatMap(({ video }) => video ?? []) : []));
      const here = clipOf(story, scene).pictures ?? [];
      if (shots.current.has(at) || !here.some(({ video }) => video && films.includes(video))) continue; // the story with it is still on its way
      shots.current.add(at);
      if (!readOnly) doc.remember(forward, inverse), stepped("story");
      notify(t("story.move.landed", { title: nameOf(scene) }));
    }
  }, [making?.landed, story]); // eslint-disable-line react-hooks/exhaustive-deps
  // Another version chosen on its node is the one that plays; a node's first clip is heard of by the server.
  const versions = useRef(new Map<string, string>());
  useEffect(() => {
    const now = new Map<string, string>(
      theirs.nodes.flatMap(({ id, data }: { id: string; data: { path?: string; versions?: string[] } }) =>
        data.path && isFilm(data.path) && data.versions?.includes(data.path) ? [[id, data.path]] : [],
      ),
    );
    for (const [id, file] of now)
      if (projectId && !readOnly && (versions.current.get(id) ?? file) !== file) void landShot(projectId, file).catch(() => {});
    versions.current = now;
  }, [theirs.nodes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (readOnly || !story || !projectId) return;
    for (const [node, entry] of Object.entries(making?.lines ?? {})) {
      if (entry.taken || entry.state !== "made" || swapped.current.has(node) || !shownAsset(index, node)) continue;
      swapped.current.add(node);
      const said = linesOf(
        pickText((story.nodes[entry.scene] as SceneNode | undefined)?.text, story.languages.default, story.languages.default) ?? "",
      ).some((line) => line.whole === entry.of); // else the line was changed meanwhile
      if (said && edit(voiceOps(story, entry.scene, entry.of, node))) notify(t("story.speak.done", { title: nameOf(entry.scene) }));
      void make.run((project) => redrawTaken(project, node));
      return;
    }
  }, [making?.lines, story, index, readOnly, projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  /** What the chat takes "this" for: the picture, the scene or the card before one's eyes, else the whole story. */
  const node = inside && !(only && story?.nodes[only]?.kind !== "scene") ? inside : only;
  const looking = !story
    ? null
    : !node || !Object.hasOwn(story.nodes, node)
    ? "story"
    : inside && picture !== null && story.nodes[node].kind === "scene"
    ? `${node}:${picture}`
    : node;
  useEffect(() => lookAt(looking), [looking]);
  useEffect(() => () => lookAt(null), []);
  // What the check says, for the line at the bottom of the window (it stands there on every tab).
  useEffect(() => {
    if (ready && story && projectId) noteStatus(projectId, { ...state, open: rightPanel === "checks", longest: summary?.longest ?? null });
  }, [ready, story !== null, projectId, state, rightPanel, summary?.longest]); // eslint-disable-line react-hooks/exhaustive-deps
  const litEndingCount = litKeys?.length ?? 0;
  /** What the card of a scene and the inside of one are given, the same for both. */
  const cardProps = (now: Story): Omit<InspectorProps, "close" | "onEnter" | "inside"> => ({
    story: now,
    projectId: projectId!,
    selection,
    readOnly,
    items,
    titleOf,
    labelOf,
    edit,
    notify,
    seal: doc.seal,
    select: show,
    startConnect,
    remove,
    removeOption,
    focusName,
    onFocusName: () => setFocusName(0),
    litCount: litEndingCount,
    scenes: projectClips?.scenes ?? null,
    media: projectClips?.media ?? null,
    images: seen,
    sounds,
    make,
    making,
    weightOf: (id) => weights(now).find((one) => one.node === id),
    was: changed.was,
    onSeen: changed.see,
    onNew: leadOn,
    onLead: (node, handle, to) => {
      const led = linkOps(now, node, handle, to);
      if (led.ok) editNeatly(led.ops);
    },
    onGo: (to) => (story?.nodes[to]?.kind === "scene" ? goToPlace({ level: "scene", scene: to }) : (select([to]), goNear(to))),
  });
  const cardOf = useCallback(
    (id: string) => () => {
      const card = root.current?.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`) ?? null;
      return (root.current?.hasAttribute("data-near") ? null : card?.querySelector(".pb-far")) ?? card; // from afar a scene is its cover and its name, whatever is in it
    },
    [],
  );
  const cutScene = (id: string) => () => window.dispatchEvent(new CustomEvent("pominis:cut", { detail: id }));
  /** Their own picture for somebody of the story. */
  const giveFace = (name: string, given: File | string) => {
    if (projectId)
      void ownFace(
        projectId,
        name,
        given,
        looks.some((one) => one.name === name),
      ).then(
        () => notify(t("story.person.given", { name })),
        (error) =>
          notify(
            t("story.drop.failed", {
              name: typeof given === "string" ? given.split("/").at(-1)! : given.name,
              message: errorMessage(error),
            }),
            { error: true },
          ),
      );
  };
  /** The sheets of a person (portrait, front, side, back), laid beside everything by the canvas's own template. */
  const sheetsOf = (name: string) => {
    const face = people.people.find((one) => one.name === name)?.face;
    if (!face || !story) return;
    const group = shared.canvas?.person(name, face.path, story.episode.aspect === "16:9");
    if (group) window.setTimeout(() => board.showBox(flow.getNodesBounds([group]), 1), 60);
  };
  /** To the shots of a scene, once the canvas has them: with their group chosen, its own "Make all" stands above it. */
  const toShots = ({ box, ids }: Laid, there?: () => void) => {
    setOpen(null);
    goToPlace({ level: "story" });
    const ends = Date.now() + 6000;
    const look = () => {
      if (!ids.every((id) => shared.canvas?.nodes.some((node) => node.id === id))) return void (Date.now() < ends && setTimeout(look, 120));
      shared.canvas!.pick(ids);
      there?.();
      if (box) board.fly(shotsView(box, layer.current!, ids.length === 1 && ids[0].endsWith("-video")));
    };
    window.setTimeout(look, 80);
  };
  const fly = useRef(toShots);
  fly.current = toShots;
  useEffect(() => {
    const go = (event: Event) => fly.current((event as CustomEvent<Laid>).detail); // laid from the line at the foot (src/only.tsx)
    addEventListener("pominis:shots", go);
    return () => removeEventListener("pominis:shots", go);
  }, []);
  /** The scene that is chosen is made ready, so that flying to it shows its lines at once. */
  useEffect(() => {
    if (!only || story?.nodes[only]?.kind !== "scene") return;
    const soon = window.setTimeout(() => setWarm(only), 60);
    return () => window.clearTimeout(soon);
  }, [only]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Clips that lie on the canvas beside the story, large enough on the screen for a button, and not one of those that are made for a scene. */
  const inStory = useMemo(() => new Set(story ? Object.values(story.studio.clips).flatMap((clip) => clipsIn(clip.source)) : []), [story]);
  const looseClips = (theirs.nodes as TheirNode[])
    .filter(
      (one) => !one.parentId && !one.hidden && !one.dragging && !ordered[one.id] && filmCards([one.id]) && !inStory.has(one.data!.path!),
    )
    .slice(0, 12)
    .map((one) => ({ id: one.id, path: one.data!.path!, width: one.measured?.width ?? one.width ?? 0 }));
  /** Every way of the story that leads nowhere yet, as it is called. */
  const waysOpen = looseClips.length
    ? reading.flatMap((node) =>
        openWays(story!, node).map((handle) => {
          const option = handleOption(handle);
          return {
            node,
            handle,
            label: option === undefined ? t("story.clip.after", { title: titleOf(node) }) : `${titleOf(node)} · ${labelOf(node, option)}`,
          };
        }),
      )
    : [];
  /** The scene somebody has just said is told in pictures: it opens with the cursor in its first line. */
  const [telling, setTelling] = useState<string | null>(null);
  const drawInside = (id: string) =>
    story &&
    story.nodes[id]?.kind === "scene" && (
      <SceneRoom
        {...cardProps(story)}
        id={id}
        inside={inside === id}
        open={open?.scene === id ? open.what : null}
        onOpen={(what) => setOpen(what === null ? null : { scene: id, what })}
        ready={doc.flush}
        isStart={story.start === id}
        state={states[id] ?? null}
        problem={Boolean(marks.get(id)?.errors.length)}
        busyLine={here.spot?.node === id ? here.spot.line : null}
        seconds={(flowNodes.find((one) => one.id === id)?.data as SceneData | undefined)?.seconds ?? null}
        onFilms={(files, instead) => void putFilms({ files, paths: [] }, { scene: id, instead: instead || !takesClips(story, id) })}
        onMake={() => makeFor(id)}
        telling={telling === id}
        waits={
          orderedFor(id)
            ? {
                open: () => toOrdered(orderedFor(id)!),
                end: () => keepOrdered(Object.fromEntries(Object.entries(ordered).filter(([, one]) => one.scene !== id))),
              }
            : null
        }
        onPlay={() => toPlay({ scene: id })}
        onCut={cutScene(id)}
        onShots={toShots}
        bring={(list, line, videos) => bring(list, id, line, videos)}
        onCopy={() => copyScene(id)}
        onSingle={onSingle(id)}
        onStart={() => edit([{ op: "setField", field: "start", value: id }])}
        onRename={(typed) => renameNode(id, typed)}
        onSee={(element) => {
          const box = element.getBoundingClientRect();
          const { x, y } = flow.screenToFlowPosition({ x: box.left, y: box.top });
          const { zoom } = flow.getViewport() as { zoom: number };
          if (box.width) board.keepIn({ x, y, width: box.width / zoom, height: (box.height + 40) / zoom });
        }}
      />
    );
  // the near faces that are there: what is in sight, what is flown to, and the last few one was at
  const recent = useRef<string[]>([]);
  const faces = useMemo(() => {
    const now = [...board.sight, ...(warm ? [warm] : [])];
    recent.current = [...new Set([...now, ...recent.current])].slice(0, Math.max(6, now.length));
    return new Set(recent.current);
  }, [board.sight, warm]);

  return (
    <div
      ref={root}
      className="ps-board"
      role="region"
      aria-label={t("story.page")}
      data-testid="story-page"
      data-level={ready && story ? place.level : undefined}
      data-right-panel={rightPanel ?? "none"}
      data-connecting={connect ? "true" : undefined}
      data-narrow={narrow ?? undefined}
      data-asks={asks || undefined}
      {...files}
    >
      <StoryMediaContext.Provider value={media}>
        <NearContext.Provider value={close}>
          <MadeContext.Provider value={faces}>
            <WritingContext.Provider value={writing}>
              <InsideContext.Provider value={drawInside}>
                <FloatsContext.Provider value={floats}>
                  <NodeActionsContext.Provider value={nodeActions}>
                    <div ref={layer} className="ps-map" data-testid="story-map">
                      {ready && (story || sheet) ? (
                        <Flow {...theirs} {...onBoth}>
                          {theirs.children}
                        </Flow>
                      ) : (
                        <Flow {...theirs} />
                      )}
                      <div ref={setFloats} className="pominis pb-floats">
                        {onLine && story && !close && (
                          <LineBar x={onLine.x} y={onLine.y} onAdd={putBetween} onCut={() => takeApart(onLine.edge)} />
                        )}
                        {gone && (
                          <div className="ps-connect-hint is-gone" role="status" data-testid="deleted">
                            {gone.label}
                            <button type="button" className="ps-small-button" onClick={() => doc.undo()}>
                              {t("story.delete.undo")}
                            </button>
                          </div>
                        )}
                        {connect && (
                          <div className="ps-connect-hint" role="status">
                            {t("story.connect.hint")}
                            <button type="button" className="ps-small-button" onClick={() => setConnect(null)}>
                              {t("common.cancel")}
                            </button>
                          </div>
                        )}
                      </div>
                      {story && barred && open?.what !== "settings" && (
                        <Float key={barred} find={cardOf(barred)} className="is-bare">
                          {story.nodes[barred].kind === "scene" ? (
                            <>
                              <SceneBar
                                title={plain(story, story.nodes[barred].title)}
                                readOnly={readOnly}
                                isStart={story.start === barred}
                                name={focusName}
                                onOpen={() => enter(barred)}
                                onPlay={() => toPlay({ scene: barred })}
                                onCut={cutScene(barred)}
                                draw={
                                  projectId ? (
                                    <DrawScene id={projectId} scene={barred} title={plain(story, story.nodes[barred].title)} />
                                  ) : null
                                }
                                onRename={(typed) => renameNode(barred, typed)}
                                onCopy={() => copyScene(barred)}
                                onSingle={onSingle(barred)}
                                empty={
                                  formOf(story, barred) === null && !cutOf(story, barred) && !orderedFor(barred)
                                    ? {
                                        onFilms: (files) => void putFilms({ files, paths: [] }, { scene: barred }),
                                        onMake: () => makeFor(barred),
                                        onPictures: () => (setTelling(barred), enter(barred)),
                                      }
                                    : null
                                }
                                onStart={() => edit([{ op: "setField", field: "start", value: barred }])}
                                onDelete={() => remove([barred])}
                              />
                              {projectId && <ScenePlaces projectId={projectId} scene={barred} story={story} />}
                            </>
                          ) : story.nodes[barred].kind === "choice" ? (
                            <ChoiceBar
                              key={barred}
                              story={story}
                              id={barred}
                              onKind={(kind) => takeKind(barred, kind)}
                              title={titleOf(barred)}
                              near={close}
                              readOnly={readOnly}
                              timer={(story.nodes[barred] as ChoiceNode).timer ?? null}
                              placing={open?.what === "place"}
                              settings={open?.what === "settings"}
                              onNear={() => goNear(barred)}
                              onTimer={(seconds) => edit([{ op: "setField", node: barred, field: "timer", value: seconds }])}
                              onPlace={() => setOpen(open?.what === "place" ? null : { scene: null, what: "place" })}
                              onSettings={() => setOpen(open?.what === "settings" ? null : { scene: null, what: "settings" })}
                              onDelete={() => remove([barred])}
                            />
                          ) : (
                            <EndingBar
                              key={barred}
                              story={story}
                              id={barred}
                              onKind={(kind) => takeKind(barred, kind)}
                              title={titleOf(barred)}
                              readOnly={readOnly}
                              settings={open?.what === "settings"}
                              onSettings={() => setOpen(open?.what === "settings" ? null : { scene: null, what: "settings" })}
                              onPlay={litKeys?.length ? () => toPlay({ ending: barred }) : null}
                              onDelete={() => remove([barred])}
                            />
                          )}
                        </Float>
                      )}
                      {story &&
                        !readOnly &&
                        !connect &&
                        looseClips.map(({ id, path, width }) => (
                          <Float key={`clip:${id}`} find={cardOf(id)} className="is-bare">
                            <ClipBar
                              width={width}
                              ways={waysOpen}
                              onPlace={(way) =>
                                way
                                  ? void putFilms({ files: [], paths: [path] }, { from: way.node, handle: way.handle }, [id])
                                  : shared.oneScene?.([id])?.()
                              }
                            />
                          </Float>
                        ))}
                      {story && atMap && !readOnly && !connect && joinable(story, selection).length > 1 && (
                        <Float
                          key="many"
                          find={cardOf(reading.filter((id) => joinable(story, selection).includes(id)).at(-1)!)}
                          className="is-bare"
                        >
                          <ManyBar onOne={() => void joinScenes(selection)} onDelete={() => remove(selection)} />
                        </Float>
                      )}
                      {story && barred && open?.what === "settings" && (
                        <At find={cardOf(barred)} onClose={() => (setAsked(null), setOpen(null))}>
                          <section className="pominis pb-pop is-settings">
                            <StoryInspector
                              key={asked ?? ""}
                              {...cardProps(story)}
                              inside={false}
                              asks={asked}
                              close={() => (setAsked(null), setOpen(null))}
                              onEnter={enter}
                            />
                          </section>
                        </At>
                      )}
                      {story && barred && open?.what === "place" && story.nodes[barred].kind === "choice" && projectId && (
                        <div className="pominis">
                          <PlaceOptions
                            projectId={projectId}
                            story={story}
                            id={barred}
                            node={story.nodes[barred] as ChoiceNode}
                            scenes={projectClips?.scenes ?? null}
                            media={projectClips?.media ?? null}
                            edit={(ops) => edit(ops)}
                            onClose={() => setOpen(null)}
                          />
                        </div>
                      )}
                      {story && extra && open?.what !== extra && (
                        <Float key={extra} find={cardOf(extra)} className="is-bare">
                          {extra.startsWith("loose:") ? (
                            <LooseBar name={t("story.board.loose")} />
                          ) : extra.startsWith("person:") ? (
                            <PersonBar
                              name={extra.slice(7)}
                              look={looks.some((one) => one.name === extra.slice(7))}
                              open={open?.what === extra}
                              onOpen={() => setOpen(open?.what === extra ? null : { scene: null, what: extra })}
                              onAll={() => window.dispatchEvent(new Event("pominis:people"))}
                              onOwn={
                                readOnly || looks.some((one) => one.name === extra.slice(7))
                                  ? null
                                  : (file) => giveFace(extra.slice(7), file)
                              }
                              onSheets={
                                readOnly || !people.people.find((one) => one.name === extra.slice(7))?.face
                                  ? null
                                  : () => sheetsOf(extra.slice(7))
                              }
                            />
                          ) : null}
                        </Float>
                      )}
                      {story && extra?.startsWith("person:") && open?.what === extra && (
                        <At find={cardOf(extra)} onClose={() => setOpen(null)}>
                          <section className="pominis pb-pop ps-room-side ps-story-parts">
                            <div className="ps-panel-body">
                              {projectId && looks.some((one) => one.name === extra.slice(7)) && (
                                <PersonCard id={projectId} name={extra.slice(7)} />
                              )}
                              <PersonPart
                                story={story}
                                media={projectClips?.media ?? null}
                                sceneName={titleOf}
                                onGo={goToPlace}
                                who={extra.slice(7)}
                              />
                            </div>
                          </section>
                        </At>
                      )}
                      <AssistantHere spot={here.spot} title={titleOf} onGo={(spot) => goToSpot.current(spot)} />
                    </div>
                  </NodeActionsContext.Provider>
                </FloatsContext.Provider>
              </InsideContext.Provider>
            </WritingContext.Provider>
          </MadeContext.Provider>
        </NearContext.Provider>
        <div className="pominis ps-story" data-right-panel={rightPanel ?? "none"} data-testid="story-main">
          {(doc.load.status === "loading" || (doc.load.status === "ready" && !loaded)) && <StorySkeleton />}
          {doc.load.status === "error" && <StoryError message={doc.load.message} onRetry={doc.retryLoad} />}
          {ready && unreadable && (
            <StoryUnreadable
              older={doc.storage?.page ? "page" : doc.storage?.newer ? "studio" : null}
              onVersions={() => openVersions(projectId)}
            />
          )}
          {connect && <ConnectLine node={connect.node} handle={connect.handle} />}
          {rightPanel === "checks" && story && (
            <ChecksPanel
              items={questions}
              undone={undone}
              onUndone={(one) => {
                if (one.node) show(one.node);
              }}
              onJoin={(one) => {
                if (one.node) startConnect(one.node, one.option);
              }}
              passed={passed}
              readOnly={readOnly}
              onClose={() => setPanel("inspector")}
              onGoTo={goTo}
              onFix={applyFix}
              onRoute={(route) => toPlay({ route })}
            />
          )}
          {rightPanel === "memory" && story && (
            <MemoryPanel
              {...{ story, words, readOnly, edit }}
              seal={doc.seal}
              onGoTo={(node) => {
                show(node);
                setPanel("memory"); // one card after the other: it stays beside them
              }}
              onClose={() => setPanel("inspector")}
            />
          )}
          {menu && <CreateMenu x={menu.x} y={menu.y} onPick={createFromMenu} onClose={() => setMenu(null)} />}
          {confirm && (
            <ConfirmDialog
              open
              title={confirm.title}
              description={confirm.body}
              confirmLabel={confirm.confirm}
              cancelLabel={t("common.cancel")}
              danger={confirm.danger}
              onCancel={() => setConfirm(null)}
              onConfirm={() => {
                const run = confirm.run;
                setConfirm(null);
                run();
              }}
            />
          )}
        </div>
      </StoryMediaContext.Provider>
    </div>
  );
}
