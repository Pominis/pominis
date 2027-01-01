/** What a card of the story and a way on from it are called, wherever a sentence names them: on the board, in the settings, in a question. */
import { TIMEOUT, type ChoiceNode, type ExtensionNode, type Story } from "../core/index.ts";
import { nodeBadge, optionLetter, viewKind } from "./graphView.ts";
import { linkText, plain, talkOf, type RuleWords, type Say } from "./storyText.ts";

export const KIND_KEYS = {
  scene: "story.kind.scene",
  choice: "story.kind.choice",
  branch: "story.kind.branch",
  extension: "story.kind.extension",
  ending: "story.kind.ending",
} as const;
const UNTITLED = { scene: "story.untitled.scene", choice: "story.untitled.choice", ending: "story.untitled.ending" } as const;

export function called(story: Story | null, t: Say): RuleWords {
  const title = (id: string): string => {
    const node = story?.nodes[id];
    if (!story || !node) return nodeBadge(id);
    const kind = viewKind(node);
    const own = plain(story, node.title).trim();
    if (own) return own;
    if (kind === "choice" && plain(story, (node as ChoiceNode).prompt).trim()) return plain(story, (node as ChoiceNode).prompt).trim();
    const does = kind === "choice" ? plain(story, (node as ChoiceNode).options[0]?.label).trim() : ""; // done in time, without a question
    if (does && (node as ChoiceNode).timeout) return does;
    const talk = talkOf(node as ExtensionNode);
    if (talk) return t("story.player.talk", { name: plain(story, talk.character).trim() });
    return kind === "extension" ? `${t(KIND_KEYS[kind])} ${node.kind}` : t(kind === "branch" ? KIND_KEYS[kind] : UNTITLED[kind]);
  };
  const label = (node: string, option: string): string => {
    const found = story && Object.hasOwn(story.nodes, node) ? story.nodes[node] : undefined;
    if (found?.kind !== "choice" || option === TIMEOUT) return found ? linkText(story!, node, option, { t, title, label }) : option;
    return (
      plain(story!, (found as ChoiceNode).options.find((item) => item.id === option)?.label).trim() || optionLetter(story!, node, option)
    );
  };
  return { t, title, label };
}
