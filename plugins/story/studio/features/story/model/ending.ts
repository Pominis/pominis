/**
 * What the card of an ending changes beyond its name: the episode after it, what characters think of the viewer, and the talk that
 * waits behind the end card (`std.message`). Pure.
 */
import {
  LIMITS,
  MESSAGE,
  nextNodeId,
  type Condition,
  type EndingNode,
  type ExtensionNode,
  type Op,
  type Remark,
  type Story,
} from "../core/index.ts";
import { plain, reworded, talkOf, type TalkConfig } from "./storyText.ts";

/** The id of a published story in what somebody typed or pasted: the id itself, or a link that ends with it; "" when emptied, null when it is neither. */
export function episodeId(typed: string): string | null {
  const text = typed.trim();
  const id = /^[a-z0-9]{4,64}$/.test(text) ? text : /\/([a-z0-9]{4,64})\/?(?:[?#].*)?$/.exec(text)?.[1] ?? null;
  return text === "" ? "" : id;
}

const put = (id: string, field: string, value: unknown): Op => ({ op: "setField", node: id, field, value } as Op);

export function continuesOps(id: string, node: EndingNode, on: boolean): Op[] {
  return [...(!on && node.next !== undefined ? [put(id, "next", null)] : []), put(id, "continues", on || null)];
}

/** One remark changed, added at the end (`index` = their number), or taken away (null). */
export function remarkOps(
  story: Story,
  id: string,
  index: number,
  change: { by?: string; text?: string; if?: Condition | null } | null,
): Op[] {
  const remarks = (story.nodes[id] as EndingNode).remarks ?? [];
  if (change === null) {
    const left = remarks.filter((_, at) => at !== index);
    return [put(id, "remarks", left.length ? left : null)];
  }
  const old: Remark = remarks[index] ?? { by: "", text: "" };
  const { if: rule, ...rest } = old;
  const kept = change.if === undefined ? rule : change.if ?? undefined;
  const next: Remark = {
    ...rest,
    by: change.by === undefined ? old.by : reworded(story, old.by, change.by) ?? "",
    text: change.text === undefined ? old.text : reworded(story, old.text, change.text) ?? "",
    ...(kept ? { if: kept } : {}),
  };
  return [put(id, "remarks", index < remarks.length ? remarks.map((remark, at) => (at === index ? next : remark)) : [...remarks, next])];
}

export const canAddRemark = (node: EndingNode) => (node.remarks?.length ?? 0) < LIMITS.remarks;

/** Characters of the story that speak or are spoken to: names to choose from. */
export function charactersOf(story: Story, speakers: readonly string[]): string[] {
  const names = Object.values(story.nodes).flatMap((node) =>
    node.kind === MESSAGE
      ? [plain(story, talkOf(node as ExtensionNode)?.character)]
      : node.kind === "ending"
      ? ((node as EndingNode).remarks ?? []).map(({ by }) => plain(story, by))
      : [],
  );
  return [...new Set([...speakers, ...names].filter(Boolean))];
}

export { talkOf };

/** What an old player says instead: the message as a line of the character. */
function spoken(story: Story, { character, message }: TalkConfig): string {
  const name = plain(story, character);
  return `${name}${name && (/[\u3400-\u9fff]/.test(name) ? "：" : ": ")}${plain(story, message)}`;
}

/** The talk with other words. The text for players that cannot show it follows, unless somebody has written one of their own. */
function talkOps(story: Story, id: string, change: (config: TalkConfig) => TalkConfig): Op[] {
  const node = story.nodes[id] as ExtensionNode;
  const old = talkOf(node)!;
  const next = change(old);
  const outcomes = Object.fromEntries(next.replies.map((reply) => [reply.id, node.outcomes[reply.id] ?? {}]));
  const same = Object.keys(node.outcomes).join() === Object.keys(outcomes).join();
  const fallback = {
    ...node.fallback,
    outcome: Object.hasOwn(outcomes, node.fallback.outcome) ? node.fallback.outcome : next.replies[0].id,
  };
  if (plain(story, node.fallback.text) === spoken(story, old))
    fallback.text = reworded(story, node.fallback.text, spoken(story, next)) ?? "";
  return [
    put(id, "config", next),
    ...(same ? [] : [put(id, "outcomes", outcomes)]),
    ...(JSON.stringify(fallback) === JSON.stringify(node.fallback) ? [] : [put(id, "fallback", fallback)]),
  ];
}

export const talkTextOps = (story: Story, id: string, field: "character" | "message", typed: string): Op[] =>
  talkOps(story, id, (config) => ({ ...config, [field]: reworded(story, config[field], typed) ?? "" }));

export function replyOps(story: Story, id: string, reply: string, field: "label" | "answer", typed: string): Op[] {
  return talkOps(story, id, (config) => ({
    ...config,
    replies: config.replies.map((item) => {
      if (item.id !== reply) return item;
      if (field === "label") return { ...item, label: reworded(story, item.label, typed) ?? "" };
      const { answer, ...rest } = item;
      const words = reworded(story, answer, typed);
      return words === null ? rest : { ...rest, answer: words };
    }),
  }));
}

export function addReplyOps(story: Story, id: string): Op[] {
  return talkOps(story, id, (config) => {
    const free = ["a", "b", "c", "d"].find((name) => !config.replies.some((reply) => reply.id === name))!;
    return { ...config, replies: [...config.replies, { id: free, label: "" }] };
  });
}

export const removeReplyOps = (story: Story, id: string, reply: string): Op[] =>
  talkOps(story, id, (config) => ({ ...config, replies: config.replies.filter((item) => item.id !== reply) }));

/** A new talk behind the end card, with one reply to begin with. */
export function addTalkOps(
  story: Story,
  ending: string,
  words: { character: string; message: string; reply: string },
): { id: string; ops: Op[] } {
  const id = nextNodeId(story, MESSAGE);
  const at = story.studio.layout[ending];
  const config: TalkConfig = { character: words.character, message: words.message, replies: [{ id: "a", label: words.reply }] };
  const node = { kind: MESSAGE, version: 1, config, outcomes: { a: {} }, fallback: { outcome: "a", text: "" } } as unknown as ExtensionNode;
  node.fallback.text = spoken(story, config);
  return {
    id,
    ops: [
      { op: "addNode", id, node, ...(at ? { at: { x: at.x + 320, y: at.y } } : {}) },
      { op: "setField", node: ending, field: "after", value: id },
    ],
  };
}
