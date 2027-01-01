/** What a story that is still being made lacks, said in Play where the play has to stop (studio/features/story/model/byHand.ts). */
import type { Story } from "ours:core";
import { lacks } from "ours:by-hand";
import { readingOrder } from "ours:places";
import { say } from "./say.ts";
import type { Translate } from "./i18n.ts";

/** Words for the place where it stops; null: nothing lacks, and what is wrong is told as it is. */
export function undoneAt(story: Story, t: Translate): ((found: { node?: string }) => string) | null {
  const all = lacks(story, readingOrder(story));
  if (!all.length) return null;
  return ({ node }) => {
    const one = all.find((lack) => lack.node === node) ?? all.find((lack) => !lack.node) ?? all[0];
    const card = one.node
      ? (story.nodes[one.node] as { title?: unknown; prompt?: unknown; options?: { id: string; label?: unknown }[] })
      : null;
    return `${t(one.key, {
      title: card ? say(story, card.title) || say(story, card.prompt) || one.node!.toUpperCase() : "",
      label:
        (one.option && say(story, card?.options?.find((option) => option.id === one.option)?.label)) || (one.option ?? "").toUpperCase(),
    })}${/^(zh|ja)/.test(document.documentElement.lang) ? "。" : "."}`;
  };
}
