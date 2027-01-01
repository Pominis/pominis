/**
 * What a choice or an ending can be besides words on buttons, done by hand with one press from its bar or its menu: the steps behind each, as
 * operations. What the assistant is taught of the same kinds stands in the skill (2, "When a choice is no sentence"). Pure; test/kinds.test.mjs.
 */
import { LIMITS, TIMEOUT, applyOps, type ChoiceNode, type EndingNode, type Op, type Point, type Story } from "../core/index.ts";
import { COLUMN_GAP, NODE_SIZE, nodeHeight, nodeWidth } from "./graphView.ts";
import { besides } from "./byHand.ts";
import { addNodeOp, tooLateOps, type NewNodeText } from "./edits.ts";

export const CHOICE_KINDS = ["tapped", "inTime", "silence", "earned", "breaksOff"] as const;
export const ENDING_KINDS = ["remarks", "message", "setback", "hidden"] as const;
export type KindId = (typeof CHOICE_KINDS)[number] | (typeof ENDING_KINDS)[number];
/** Up to so many seconds one acts and does not read (player/views.ts). */
const QUICK = 3;
const THINK = 8;
const ACT = 3;

const choiceOf = (story: Story, id: string) => (story.nodes[id]?.kind === "choice" ? (story.nodes[id] as ChoiceNode) : null);
const endingOf = (story: Story, id: string) => (story.nodes[id]?.kind === "ending" ? (story.nodes[id] as EndingNode) : null);
/** Which kinds a card can have, and which it has. */
export function kindsOf(story: Story, id: string): { id: KindId; on: boolean; off?: boolean }[] {
  const choice = choiceOf(story, id);
  const ending = endingOf(story, id);
  const full = (choice?.options.length ?? 0) >= LIMITS.options;
  if (choice) {
    const quick = choice.timeout !== undefined && (choice.timer ?? THINK) <= QUICK;
    const on = {
      tapped: choice.options.some((one) => one.place),
      inTime: quick,
      silence: choice.timeout !== undefined && !quick,
      earned: choice.options.some((one) => one.if),
      breaksOff: choice.options.some((one) => one.to !== undefined && endingOf(story, one.to)?.setback),
    };
    return CHOICE_KINDS.map((kind) => ({
      id: kind,
      on: on[kind],
      ...((kind === "breaksOff" || (kind === "earned" && !on.earned)) && full ? { off: true } : {}),
    }));
  }
  if (ending) {
    const on = {
      remarks: Boolean(ending.remarks?.length),
      message: ending.after !== undefined,
      setback: ending.setback === true,
      hidden: ending.hidden === true,
    };
    return ENDING_KINDS.map((kind) => ({ id: kind, on: on[kind], ...(ending.setback && kind !== "setback" ? { off: true } : {}) }));
  }
  return [];
}

/** A new card right of `from`, in the column of its other ways and as near to its foot as nothing lies on anything. */
function beside(story: Story, positions: Record<string, Point>, from: string, kind: "scene" | "ending", text: NewNodeText) {
  const at = positions[from] ?? { x: 0, y: 0 };
  const { height } = NODE_SIZE[kind];
  return addNodeOp(
    story,
    kind,
    besides(
      story,
      positions,
      { x: at.x + nodeWidth("choice") + COLUMN_GAP, y: at.y + nodeHeight(story, from) },
      { width: nodeWidth(kind), height },
    ),
    text,
  );
}
/** Doing nothing becomes a way of its own with a scene of its own, in `seconds`; pressed again it takes an option once more, and the scene stays on the board. */
export function lateOps(
  story: Story,
  positions: Record<string, Point>,
  id: string,
  how: "inTime" | "silence",
  text: NewNodeText,
): { made: string | null; ops: Op[] } {
  const node = choiceOf(story, id)!;
  const quick = (node.timer ?? THINK) <= QUICK;
  const timer = (value: number): Op => ({ op: "setField", node: id, field: "timer", value });
  if (node.timeout)
    return (how === "inTime") === quick
      ? { made: null, ops: [...tooLateOps(story, id, false), ...(quick ? [timer(10)] : [])] }
      : { made: null, ops: [timer(how === "inTime" ? ACT : THINK)] };
  const first = [timer(how === "inTime" ? ACT : quick || node.timer === undefined ? THINK : node.timer), ...tooLateOps(story, id, true)];
  const { id: made, op } = beside(story, positions, id, "scene", text);
  return { made, ops: [...first, op, { op: "connect", from: id, option: TIMEOUT, to: made }] };
}
/** One more option; `breaksOff`: it leads to an end that is none, from which one goes back to this choice. */
export function optionOps(
  story: Story,
  positions: Record<string, Point>,
  id: string,
  breaksOff: boolean,
  text: NewNodeText,
): { option: string; made: string | null; ops: Op[] } | null {
  const first: Op = { op: "addOption", node: id, label: "" };
  const next = applyOps(story, [first]);
  if (!next.ok || !next.story) return null;
  const node = choiceOf(next.story, id)!;
  const option = node.options.at(-1)!.id;
  if (!breaksOff) return { option, made: null, ops: [first] };
  const { id: made, op } = beside(next.story, positions, id, "ending", text);
  return {
    option,
    made,
    ops: [first, op, { op: "setField", node: made, field: "setback", value: true }, { op: "connect", from: id, option, to: made }],
  };
}
/** Nothing of the story is still to be written or drawn: then somebody's "What if…?" can lead on from any choice (../../../../whatif.mjs). */
export const finished = (story: Story) =>
  Object.values(story.nodes).some((node) => node.kind === "ending") &&
  Object.entries(story.nodes).every(
    ([id, node]) => node.kind !== "scene" || Boolean(story.studio.clips[id]?.source || story.studio.clips[id]?.pictures?.length),
  );
