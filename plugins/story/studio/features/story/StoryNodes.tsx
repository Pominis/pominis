import { createContext, memo, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  Bookmark,
  Check,
  Clock,
  CornerDownRight,
  EyeOff,
  ImageOff,
  KeyRound,
  MicOff,
  Play,
  Square,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  BaseEdge,
  Handle,
  Position,
  getBezierPath,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { LIMITS, TIMEOUT } from "./core/index.ts";
import { useT } from "./host.ts";
import { SIGNS } from "./signs.ts";
import type { SceneStatus } from "./model/clips.ts";
import { HANDLE_IN, HANDLE_NEXT, optionHandle } from "./model/graphView.ts";
import { StoryMediaContext, Thumb } from "./StoryMedia.tsx";
import { wordsWidth } from "./board/places.ts";
import { setSlot } from "../../../src/sheet.ts";

/** Callbacks the node views need; provided by the Story page. */
export interface NodeActions {
  /** What comes after a scene that leads nowhere yet: a menu at the sign that was pressed. */
  next(node: string, sign: HTMLElement): void;
  addOption(node: string): void;
  /** What an option says (`null`: the question), written on the card. */
  write(node: string, option: string | null, text: string): void;
  sealed(): void;
  hear(asset: string): void;
}
export const NodeActionsContext = createContext<NodeActions>({
  next: () => {},
  addOption: () => {},
  write: () => {},
  sealed: () => {},
  hear: () => {},
});
/** From this size on a scene shows what is in it, below it its cover and its name. */
export const NEAR = 0.42;
/** One stands near: said once one has arrived, so that nothing is made while one flies (the faces change by CSS on the way). */
export const NearContext = createContext(false);
/** The scenes whose near face is there: those in sight when one is near, the one that is flown to, and the last few. */
export const MadeContext = createContext<ReadonlySet<string>>(new Set());
/** The card that is open to be written on, also from afar. */
export const WritingContext = createContext<string | null>(null);
/** The near face of a scene, drawn by the page that knows the story. */
export const InsideContext = createContext<(id: string) => ReactNode>(() => null);
const Inside = ({ id }: { id: string }) => <>{useContext(InsideContext)(id)}</>;
export const useNear = (): boolean => useContext(NearContext);

interface CommonData extends Record<string, unknown> {
  id: string;
  title: string;
  isStart: boolean;
  /** Error-level problems: the red "!" badge. */
  problem: boolean;
  lit: boolean;
  dim: boolean;
  readOnly: boolean;
  /** The assistant has changed it and nobody has looked yet. */
  changed?: "words" | "new" | null;
}

export interface SceneData extends CommonData {
  /** The one status chip; null while the project is not loaded yet. */
  status: SceneStatus | null;
  /** Clip length in seconds, when the scene has a clip. */
  seconds: number | null;
  /** Told in pictures: how many. */
  pictures: number | null;
  /** Pictures of it, the first one is its cover; asset ids. */
  frames: string[];
  /** Its video, which plays while the pointer rests on the card. */
  film: string | null;
  height: number;
  /** How high it is near. */
  near: number;
  /** Nothing follows it yet. */
  open: boolean;
  /** What is being made of it now, or was not made. */
  making: Making | null;
  /** For who does not see it: "5 lines, 11 pictures, 22 seconds". */
  told: string;
  landscape: boolean;
  /** A scene that is only text: how it begins. */
  text: string;
  changes: Mark;
}

/** `lacks`: in numbers, for a card that is too small for the words. */
export type Making = { state: string; words: string; told?: string; lacks?: { pictures: number; lines: number } };
/** What is to be known of a scene, in one row in its head: the assistant has changed it, something is made or lacks, something is wrong. */
export function SceneLabels({
  changed = null,
  making,
  problem,
}: {
  changed?: CommonData["changed"];
  making: Making | null;
  problem: boolean;
}) {
  const t = useT();
  if (!changed && !making && !problem) return null;
  const count = (Sign: LucideIcon, n: number) =>
    n > 0 && (
      <>
        <Sign size="1em" strokeWidth={2.4} aria-hidden /> {n}
      </>
    );
  return (
    <span className="pb-labels">
      {changed && <span className="is-new">{t(changed === "new" ? "story.node.new" : "story.node.changed")}</span>}
      {making && (
        <span className={`is-${making.state}`} role="status" aria-label={making.told ?? making.words} title={making.told ?? making.words}>
          <span className="is-words">{making.words}</span>
          {making.lacks && (
            <span className="is-count" aria-hidden="true">
              {count(ImageOff, making.lacks.pictures)} {count(MicOff, making.lacks.lines)}
            </span>
          )}
        </span>
      )}
      {problem && !making && (
        <span className="is-failed" role="img" aria-label={t("story.node.problem")} title={t("story.node.problem")}>
          !
        </span>
      )}
    </span>
  );
}

/** What the story remembers here: by name on the card, as a sentence in its tooltip. Null: nothing. */
export type Mark = { names: string; text: string } | null;

/** One way on of a choice, a branch or an extension node. */
export interface WayView {
  /** Name of the link: an option, "timeout", the position of a case, "else", an outcome. */
  id: string;
  /** What an option is called in short. */
  letter: string;
  label: string;
  isDefault: boolean;
  /** Not everybody can take it: its condition. */
  asks: Mark;
  changes: Mark;
  /** It counts somewhere later: how often, and where. */
  later: Mark;
  linked: boolean;
  lit: boolean;
  problem: boolean;
}

export interface ChoiceData extends CommonData {
  prompt: string;
  timer: number | null;
  ways: WayView[];
  canAdd: boolean;
}

/** Branch and extension nodes. */
export interface RulesData extends CommonData {
  extension: boolean;
  ways: WayView[];
}

export interface EndingData extends CommonData {
  /** Its name as it is typed, blanks at its end included. */
  typed: string;
  /** Who wrote it, where it was somebody else; else empty. */
  author: string;
  hidden: boolean;
  setback: boolean;
  continues: boolean;
  /** Something runs after its end card. */
  after: boolean;
  /** Of a hundred viewers who take every way as often, so many come here; null: it cannot be said, or says nothing. */
  odds: number | null;
}

export type SceneFlowNode = Node<SceneData, "scene">;
export type ChoiceFlowNode = Node<ChoiceData, "choice">;
export type EndingFlowNode = Node<EndingData, "ending">;
export type RulesFlowNode = Node<RulesData, "rules">;
export type StoryFlowNode = SceneFlowNode | ChoiceFlowNode | RulesFlowNode | EndingFlowNode;

function classes(data: CommonData, selected: boolean, kind: string) {
  return [
    "ps-node",
    `ps-${kind}`,
    selected ? "is-selected" : "",
    data.lit ? "is-lit" : "",
    data.dim ? "is-dim" : "",
    data.problem ? "has-problem" : "",
    data.changed ? "is-changed" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function ChangedTag({ changed }: Pick<CommonData, "changed">) {
  const t = useT();
  return changed ? <span className="ps-changed-tag">{t(changed === "new" ? "story.node.new" : "story.node.changed")}</span> : null;
}

function ProblemBadge({ show }: { show: boolean }) {
  const t = useT();
  if (!show) return null;
  return (
    <span className="ps-problem-badge" role="img" aria-label={t("story.node.problem")} title={t("story.node.problem")}>
      !
    </span>
  );
}

/** "Start" tag; only its icon when the head also carries a clip length (the node is 176 px wide). */
function StartTag({ show, compact = false }: { show: boolean; compact?: boolean }) {
  const t = useT();
  if (!show) return null;
  return (
    <span className={`ps-start-tag${compact ? " is-compact" : ""}`} title={t("story.node.start")}>
      <Play size={9} fill="currentColor" />
      {compact ? <span className="sr-only">{t("story.node.start")}</span> : t("story.node.start")}
    </span>
  );
}

/** What a scene or an option asks for and changes. */
function Marks({ asks = null, changes, later = null }: { asks?: Mark; changes: Mark; /** Where it counts. */ later?: Mark }) {
  const t = useT();
  if (!asks && !changes && !later) return null;
  const mark = (Sign: LucideIcon, { names }: NonNullable<Mark>, text: string) => (
    <span className="ps-mark" title={text}>
      <Sign size={11} />
      <span aria-hidden="true">{names}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
  return (
    <span className="ps-marks">
      {asks && mark(KeyRound, asks, t("story.node.asks", { rule: asks.text }))}
      {changes && mark(Bookmark, changes, t("story.node.changes", { names: changes.text }))}
      {later && mark(CornerDownRight, later, t("story.node.laterAt", { list: later.text }))}
    </span>
  );
}

/** As large as it fits on its card, but never too small to be read from where one is (board.css). */
const fit = (title: string, room: number) =>
  ({ "--fit": `${Math.round((room / Math.max(1, wordsWidth(title))) * 16)}px` } as CSSProperties);

/** The pointer rests on a card: its video runs, or its pictures one after the other, without a sound; the cover is back when it leaves. */
function Moves({ film, frames }: { film: string | null; frames: readonly string[] }) {
  const media = useContext(StoryMediaContext);
  const url = film ? media?.film(film) ?? null : null;
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (url || frames.length < 2) return;
    const next = window.setInterval(() => setAt((now) => (now + 1) % frames.length), 900);
    return () => window.clearInterval(next);
  }, [url, frames.length]);
  if (url) return <video src={url} muted autoPlay loop playsInline />;
  return at ? <Thumb asset={`${frames[at]}#w=640`} now /> : null;
}
const clock = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;

/** One scene, two faces on one frame: from afar its cover and its name, as large as every other; near what it shows, and what comes after it. */
export const SceneNodeView = memo(function SceneNodeView({ data, selected }: NodeProps<SceneFlowNode>) {
  const t = useT();
  const actions = useContext(NodeActionsContext);
  const close = useNear();
  const made = useContext(MadeContext).has(data.id);
  const writing = useContext(WritingContext) === data.id;
  const [rests, setRests] = useState(false);
  const soon = useRef(0);
  const leave = () => (window.clearTimeout(soon.current), setRests(false));
  return (
    <div
      className={`pominis is-card ${classes(data, selected, "scene")}`}
      data-node-id={data.id}
      data-status={data.status ?? "loading"}
      style={{ height: data.height, "--near": `${data.near}px` } as CSSProperties}
    >
      <Handle type="target" position={Position.Left} id={HANDLE_IN} className="ps-port ps-port-in" isConnectableStart={false} />
      <div
        className="pb-far"
        aria-hidden={close || undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse" && !event.buttons) soon.current = window.setTimeout(() => setRests(true), 350);
        }}
        onPointerLeave={leave}
        onPointerDown={leave}
      >
        {data.frames.length ? (
          <div className="pb-cover">
            <Thumb asset={`${data.frames[0]}#w=640`} now />
            {rests && !close && <Moves film={data.film} frames={data.frames} />}
            {data.seconds !== null && <small>{clock(data.seconds)}</small>}
          </div>
        ) : (
          <p data-empty={data.text ? undefined : ""}>{data.text || t("story.board.empty")}</p>
        )}
        <SceneLabels changed={data.changed} making={data.making} problem={data.problem} />
        <h3>
          <span className="pb-name" style={fit(data.title, 1040)}>
            {data.title}
          </span>
          {data.isStart && <em>{t("story.node.start")}</em>}
        </h3>
      </div>
      {made && (
        <div className="pb-near" inert={!close && !writing} data-writing={writing ? "" : undefined}>
          <Inside id={data.id} />
        </div>
      )}
      <Handle
        type="source"
        position={Position.Right}
        id={HANDLE_NEXT}
        className={`ps-port ps-port-out${data.lit ? " is-lit" : ""}${data.open ? " is-open" : ""}`}
        isConnectable={!data.readOnly}
        title={t(data.open ? "story.node.portOpen" : "story.node.portNext")}
        // it is dragged as ever; pressed, a sign that leads nowhere yet asks what comes next
        onClick={(event) => {
          if (!data.open || data.readOnly) return;
          event.stopPropagation();
          actions.next(data.id, event.currentTarget);
        }}
      />
    </div>
  );
});

/** Words written where they are read; from afar they only stand there. */
export function Written({
  value,
  label,
  empty,
  off,
  onText,
  onDone,
  className = "",
  most = LIMITS.labelLength,
}: {
  most?: number;
  value: string;
  label: string;
  empty: string;
  off: boolean;
  onText(text: string): void;
  onDone(): void;
  className?: string;
}) {
  return (
    <textarea
      rows={1}
      maxLength={most}
      className={`pb-written${className}${value ? "" : " is-empty"}`}
      data-written=""
      value={value}
      placeholder={empty}
      aria-label={label}
      readOnly={off}
      spellCheck={false}
      onChange={(event) => onText(event.target.value.replace(/[\r\n]+/g, " "))}
      onBlur={onDone}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape" && event.key !== "Tab")) return;
        // Enter goes on to the next words that are to be written on this card, Tab to the next ones there are
        const all = [...(event.currentTarget.closest(".is-card")?.querySelectorAll<HTMLTextAreaElement>("textarea[data-written]") ?? [])];
        const at = all.indexOf(event.currentTarget);
        const next =
          event.key === "Tab"
            ? all[at + (event.shiftKey ? -1 : 1)]
            : event.key === "Enter"
            ? all.slice(at + 1).find((one) => !one.value.trim())
            : undefined;
        if (event.key === "Tab" && !next) return;
        event.preventDefault();
        event.stopPropagation();
        if (next) next.focus({ preventScroll: true });
        else event.currentTarget.blur();
      }}
    />
  );
}

function Ways({ data, open = false }: { data: ChoiceData | RulesData; /** Its words can be written in. */ open?: boolean }) {
  const t = useT();
  const actions = useContext(NodeActionsContext);
  return data.ways.map((way) => (
    <div
      key={way.id}
      className={[
        "ps-option",
        way.lit ? "is-lit" : "",
        way.problem ? "has-problem" : "",
        way.isDefault ? "is-default" : "",
        way.asks || way.changes || way.later ? "has-marks" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {"timer" in data && (way.id === TIMEOUT ? <Clock size={14} /> : <span className="ps-letter">{way.letter}</span>)}
      {open && way.id !== TIMEOUT ? (
        <Written
          className=" nodrag"
          value={way.label}
          label={`${t("story.inspector.optionPlaceholder")} ${way.letter}`}
          empty={t("story.choice.optionHint", { letter: way.letter })}
          off={data.readOnly}
          onText={(text) => actions.write(data.id, way.id, text)}
          onDone={actions.sealed}
        />
      ) : (
        <span className={`ps-option-label${way.label ? "" : " is-empty"}`} title={way.label}>
          {way.label || t("story.node.noLabel")}
        </span>
      )}
      {way.isDefault && <span className="ps-default-tag">{t("story.node.default")}</span>}
      <Marks asks={way.asks} changes={way.changes} later={way.later} />
      <Handle
        type="source"
        position={Position.Right}
        id={optionHandle(way.id)}
        className={`ps-port ps-port-option${way.linked ? " is-linked" : ""}${way.lit ? " is-lit" : ""}`}
        isConnectable={!data.readOnly}
        title={t("story.node.portOption", { label: way.label || way.letter })}
      />
    </div>
  ));
}

/** A choice, whole on its card: the question, the options with where they lead (a line is drawn from each), how long one may think. */
export const ChoiceNodeView = memo(function ChoiceNodeView({ data, selected }: NodeProps<ChoiceFlowNode>) {
  const t = useT();
  const actions = useContext(NodeActionsContext);
  // from afar a press takes hold of the card; near, its words are written in
  const near = useNear();
  const open = useContext(WritingContext) === data.id || near;
  const name = data.title || data.prompt || t("story.node.noPrompt");
  return (
    <div className={`pominis is-card ${classes(data, selected, "choice")}`} data-node-id={data.id}>
      <Handle type="target" position={Position.Left} id={HANDLE_IN} className="ps-port ps-port-in" isConnectableStart={false} />
      <div className="pb-question">
        <SIGNS.choice size={54} />
        {open ? (
          <Written
            most={LIMITS.promptLength}
            value={data.prompt}
            label={t("story.choice.question")}
            empty={t("story.node.noPrompt")}
            off={data.readOnly}
            onText={(text) => actions.write(data.id, null, text)}
            onDone={actions.sealed}
            className=" nodrag"
          />
        ) : (
          <b className="pb-name" style={fit(name, 820)}>
            {name}
          </b>
        )}
        {open && data.timer !== null && <small>{t("story.node.seconds", { count: data.timer })}</small>}
        {open && data.canAdd && !data.readOnly && (
          <button type="button" className="pb-more nodrag" onClick={(event) => (event.stopPropagation(), actions.addOption(data.id))}>
            ＋ {t("story.node.addOption")}
          </button>
        )}
      </div>
      <Ways data={data} open={open} />
      <ProblemBadge show={data.problem} />
      <ChangedTag changed={data.changed} />
    </div>
  );
});

/** A branch or an extension node: its ways on, shown only. */
export const RulesNodeView = memo(function RulesNodeView({ data, selected }: NodeProps<RulesFlowNode>) {
  const Sign = SIGNS[data.extension ? "extension" : "branch"];
  return (
    <div className={`pominis is-card ${classes(data, selected, "rules")}`} data-node-id={data.id}>
      <Handle
        type="target"
        position={Position.Left}
        id={HANDLE_IN}
        className="ps-port ps-port-in ps-port-head"
        isConnectableStart={false}
      />
      <div className="ps-node-head">
        <span className="ps-badge">
          <Sign size={11} />
        </span>
        <span className="ps-node-title" title={data.title}>
          {data.title}
        </span>
        <StartTag show={data.isStart} />
      </div>
      <Ways data={data} />
      <ProblemBadge show={data.problem} />
      <ChangedTag changed={data.changed} />
    </div>
  );
});

export const EndingNodeView = memo(function EndingNodeView({ data, selected }: NodeProps<EndingFlowNode>) {
  const t = useT();
  const actions = useContext(NodeActionsContext);
  const open = useContext(WritingContext) === data.id;
  return (
    <div className={`pominis is-card ${classes(data, selected, "ending")}${data.setback ? " is-setback" : ""}`} data-node-id={data.id}>
      <Handle type="target" position={Position.Left} id={HANDLE_IN} className="ps-port ps-port-in" isConnectableStart={false} />
      <SIGNS.ending size={46} />
      {open ? (
        <Written
          className=" nodrag ps-node-title"
          value={data.typed}
          label={t("story.ending.what")}
          empty={t("story.ending.what")}
          off={data.readOnly}
          onText={(text) => actions.write(data.id, null, text)}
          onDone={actions.sealed}
        />
      ) : (
        <span className="ps-node-title" title={data.title}>
          {data.title}
        </span>
      )}
      {data.hidden && (
        <span className="ps-hidden-tag" title={t("story.inspector.hiddenHint")}>
          <EyeOff size={12} />
          {t("story.node.hidden")}
        </span>
      )}
      {data.author && (
        <span className="ps-hidden-tag" data-testid="ending-author">
          {t("story.node.by", { name: data.author })}
        </span>
      )}
      {data.setback && (
        <span className="ps-hidden-tag" title={t("story.inspector.setbackHint")}>
          {t("story.node.setback")}
        </span>
      )}
      {data.continues && <span className="ps-hidden-tag">{t("story.node.continues")}</span>}
      {data.odds !== null && !data.setback && (
        <span className="ps-hidden-tag" data-testid="ending-odds" title={t("story.node.oddsHint", { n: data.odds })}>
          {data.odds}%
        </span>
      )}
      {data.after && (
        <Handle type="source" position={Position.Right} id={HANDLE_NEXT} className="ps-port ps-port-out is-linked" isConnectable={false} />
      )}
      <ProblemBadge show={data.problem} />
      <ChangedTag changed={data.changed} />
    </div>
  );
});

// ---------------------------------------------------------------- beside the plot: who is in it, where it plays, what nothing uses yet

export interface PersonData extends Record<string, unknown> {
  name: string;
  asset: string | null;
  note: string;
  voice: string | null;
  playing: boolean;
  /** The picture is a sheet, the face its left half. */ sheet?: boolean;
  /** The face on a sheet that came with them. */ near?: CSSProperties;
  making?: boolean;
  agreed?: boolean;
}
export interface LooseData extends Record<string, unknown> {
  asset: string;
  name: string;
}
export interface WordData extends Record<string, unknown> {
  text: string;
  action: string | null;
  run(): void;
}
export type PersonFlowNode = Node<PersonData, "person">;
export type LooseFlowNode = Node<LooseData, "loose">;
export type WordFlowNode = Node<WordData, "word">;
/** The words of the outline, beside the cards it is about (src/sheet.ts). */
export type OutlineFlowNode = Node<{ title: string; premise: string; size: string }, "outline">;

/** Somebody or some place of the story: the face, the name, a voice to hear. */
export const PersonNodeView = memo(function PersonNodeView({ data, selected }: NodeProps<PersonFlowNode>) {
  const t = useT();
  const { hear } = useContext(NodeActionsContext);
  return (
    <div className={`pominis is-card pb-person${selected ? " is-selected" : ""}${data.sheet ? " is-sheet" : ""}`}>
      {data.asset ? (
        <Thumb asset={data.asset} near={data.near} now />
      ) : (
        <span className="pb-nobody">
          <Users size={90} />
        </span>
      )}
      {data.making && <i className="pom-spin" aria-hidden="true" />}
      {data.agreed && (
        <em className="pb-tick" aria-hidden="true">
          <Check size="1em" strokeWidth={3} />
        </em>
      )}
      <b style={fit(data.name, 322)}>{data.name}</b>
      <small>{data.note}</small>
      {data.voice && (
        <button
          type="button"
          className="nodrag"
          aria-pressed={data.playing}
          aria-label={`${t("story.pictures.hear")}: ${data.name}`}
          onClick={(event) => (event.stopPropagation(), hear(data.voice!))}
        >
          {data.playing ? <Square size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
        </button>
      )}
    </div>
  );
});
/** A picture that is there and in no scene: dragged onto a line it belongs to that line. */
export const LooseNodeView = memo(function LooseNodeView({ data, selected }: NodeProps<LooseFlowNode>) {
  return (
    <div className={`pominis is-card pb-loose${selected ? " is-selected" : ""}`} title={data.name}>
      <Thumb asset={data.asset} now />
    </div>
  );
});
export const WordNodeView = memo(function WordNodeView({ data }: NodeProps<WordFlowNode>) {
  return (
    <div className="pominis is-card pb-word">
      {data.text}
      {data.action && (
        <button type="button" className="nodrag" onClick={data.run}>
          {data.action}
        </button>
      )}
    </div>
  );
});

/** From afar what it is about; near all of it, drawn into it by the page that has it (src/outline.tsx). */
export const OutlineNodeView = memo(function OutlineNodeView({ data }: NodeProps<OutlineFlowNode>) {
  return (
    <div className="pominis is-card pb-outline">
      <div className="pb-far">
        <h3>
          <span className="pb-name" style={fit(data.title, 1060)}>
            {data.title}
          </span>
        </h3>
        <p>{data.premise}</p>
        <small>{data.size}</small>
      </div>
      <div className="pb-near nodrag" ref={setSlot} />
    </div>
  );
});

export const storyNodeTypes = {
  outline: OutlineNodeView,
  scene: SceneNodeView,
  choice: ChoiceNodeView,
  rules: RulesNodeView,
  ending: EndingNodeView,
  person: PersonNodeView,
  loose: LooseNodeView,
  word: WordNodeView,
};

/** A link: a bezier from the port, with a dot where it enters the next node. One to the beginning of another line runs between the lines. */
export function StoryEdgeView({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  interactionWidth,
  data,
}: EdgeProps<Edge<{ turn?: number }>>) {
  const ends = { sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition };
  const [path] =
    data?.turn !== undefined
      ? getSmoothStepPath({ ...ends, borderRadius: 120, offset: 90, centerY: data.turn })
      : getBezierPath({ ...ends, curvature: 0.45 });
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={interactionWidth ?? 60} />
    </>
  );
}

export const storyEdgeTypes = { story: StoryEdgeView };
