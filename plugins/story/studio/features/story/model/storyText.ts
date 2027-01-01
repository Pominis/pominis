/**
 * A story's texts, conditions and changes as people read them. The Studio shows
 * and edits texts in the story's default language; a text that has more
 * languages keeps them. How conditions and changes are edited: memory.ts. Pure.
 */
import {
  MESSAGE,
  TIMEOUT,
  isExtension,
  links,
  pickText,
  type Change,
  type ChoiceNode,
  type Condition,
  type ExtensionNode,
  type Story,
  type StoryNode,
  type Text,
  type Value,
} from "../core/index.ts";
import type { MessageKey } from "../../../i18n/types.ts";
import type { MessageArgs } from "./checks.ts";
import { thingName, valueName } from "./memory.ts";

export type Say = (key: MessageKey, params?: MessageArgs) => string;

export function plain(story: Pick<Story, "languages">, text: Text | undefined): string {
  return pickText(text, story.languages.default);
}

/** `text` with a new wording in the default language, as `setField` takes it: null removes an empty one. */
export function reworded(story: Story, text: Text | undefined, value: string): Text | null {
  if (text !== undefined && typeof text !== "string") return { ...text, [story.languages.default]: value };
  return value === "" ? null : value;
}

/** How rules name things: the page's titles and option texts. */
export interface RuleWords {
  t: Say;
  title(node: string): string;
  label(node: string, option: string): string;
}

const COMPARE = {
  "==": "story.rule.equals",
  "!=": "story.rule.differs",
  "<": "story.rule.below",
  "<=": "story.rule.atMost",
  ">": "story.rule.above",
  ">=": "story.rule.atLeast",
} as const;

/** What a value of a thing the story remembers is called. */
export function valueText(story: Story, id: string, value: Value | undefined, t: Say): string {
  return value === undefined ? "?" : valueName(story, id, value, { yes: t("story.rule.yes"), no: t("story.rule.no") });
}

/** "trust is at least 3 and (has seen “Hall” or ticket: still there)" */
export function conditionText(story: Story, condition: Condition, words: RuleWords, inner = false): string {
  const { t } = words;
  const list = (parts: readonly Condition[], glue: MessageKey) => {
    const text = parts.map((part) => conditionText(story, part, words, parts.length > 1)).join(t(glue));
    return inner && parts.length > 1 ? t("story.rule.group", { rule: text }) : text;
  };
  if (condition.all) return list(condition.all, "story.rule.and");
  if (condition.any) return list(condition.any, "story.rule.or");
  const { not } = condition;
  if (not?.visited !== undefined) return t("story.rule.notVisited", { title: words.title(not.visited) });
  if (not?.picked !== undefined && isOption(story, not.picked))
    return t("story.rule.notPicked", { label: words.label(...split(not.picked)) });
  if (not) return t("story.rule.not", { rule: conditionText(story, not, words, true) });
  if (condition.visited !== undefined) return t("story.rule.visited", { title: words.title(condition.visited) });
  if (condition.picked !== undefined) return pickedText(story, condition.picked, words);
  const id = condition.var!;
  const name = thingName(story, id);
  const is = condition.is ?? "==";
  if (condition.other !== undefined) return t(COMPARE[is], { name, n: thingName(story, condition.other) });
  const value = valueText(story, id, condition.value, t);
  if (typeof condition.value === "number") return t(COMPARE[is], { name, n: value });
  // "not there" says it better than "not: there"
  if (is === "!=" && typeof condition.value === "boolean")
    return t("story.rule.is", { name, value: valueText(story, id, !condition.value, t) });
  return t(is === "!=" ? "story.rule.isNot" : "story.rule.is", { name, value });
}

const split = (picked: string): [string, string] => {
  const [node, name = ""] = picked.split(".");
  return [node, name];
};

function isOption(story: Story, picked: string): boolean {
  const [node, name] = split(picked);
  return name !== TIMEOUT && Object.hasOwn(story.nodes, node) && story.nodes[node].kind === "choice";
}

export function pickedText(story: Story, picked: string, { t, title, label }: RuleWords): string {
  const [node, name] = split(picked);
  const found = Object.hasOwn(story.nodes, node) ? story.nodes[node] : undefined;
  if (name === TIMEOUT) return t("story.rule.timeout", { title: title(node) });
  if (found && isExtension(found)) return t("story.rule.outcome", { title: title(node), outcome: name });
  return t("story.rule.picked", { label: label(node, name) });
}

export function changeText(story: Story, change: Change, t: Say): string {
  const by = change.by ?? 0;
  const name = thingName(story, (change.set ?? change.add)!);
  const text =
    change.set !== undefined
      ? t("story.rule.becomes", { name, value: valueText(story, change.set, change.to, t) })
      : t(by < 0 ? "story.rule.minus" : "story.rule.plus", { name, n: Math.abs(by) });
  return change.once ? t("story.rule.once", { change: text }) : text;
}

export function changesText(story: Story, changes: readonly Change[] | undefined, t: Say): string {
  return (changes ?? []).map((change) => changeText(story, change, t)).join(t("story.rule.comma"));
}

export interface TalkConfig {
  character: Text;
  message: Text;
  replies: { id: string; label: Text; answer?: Text; x?: unknown }[];
}

/** The words of a talk in the form this page can change; null for another extension, or another version of it. */
export function talkOf(node: ExtensionNode): TalkConfig | null {
  const config = node.config as Partial<TalkConfig> | undefined;
  return node.kind === MESSAGE &&
    node.version === 1 &&
    config &&
    Array.isArray(config.replies) &&
    config.replies.every((reply) => typeof reply?.id === "string")
    ? (config as TalkConfig)
    : null;
}

/** What a link of a node is called: the letter and text of an option, the rule of a case, an outcome. */
export function linkText(story: Story, id: string, name: string, words: RuleWords): string {
  const node = story.nodes[id];
  if (node.kind === "branch") {
    if (name === "else") return words.t("story.rule.else");
    const item = (node as Extract<StoryNode, { kind: "branch" }>).cases[Number(name)];
    return item ? conditionText(story, item.if, words) : name;
  }
  if (name === TIMEOUT) return words.t(((node as ChoiceNode).timer ?? 9) <= 3 ? "story.kinds.lateScene" : "story.kinds.still");
  if (node.kind === "choice") return words.label(id, name);
  return plain(story, talkOf(node as ExtensionNode)?.replies.find((reply) => reply.id === name)?.label).trim() || name;
}

/** The names of a node's links, those without a name left out. */
export function linkNames(node: StoryNode): string[] {
  return links(node).flatMap((link) => (link.name === undefined ? [] : [link.name]));
}
