/** What a choice weighs (core/weight.ts), in one plain line for whoever looks at it; null when nothing can be said. */
import type { Story, Weight } from "../core/index.ts";
import { listed } from "../../../../speak.mjs";
import { getActiveLocale } from "../../../i18n/messages.ts";
import { formatClock } from "./graphView.ts";
import type { RuleWords } from "./storyText.ts";

/** Places named in it, and signs of each name. */
const NAMED = 3;
const LONGEST = 24;

export function weightText(story: Story, weight: Weight | undefined, { t, title }: Pick<RuleWords, "t" | "title">): string | null {
  if (!weight) return null;
  const { same, seconds, later, next, endings } = weight;
  const name = (id: string) => {
    const node = story.nodes[id];
    const whole = title(id);
    const short =
      [...whole].length > LONGEST
        ? `${[...whole]
            .slice(0, LONGEST - 1)
            .join("")
            .trimEnd()}…`
        : whole;
    const kind = node.kind === "ending" ? (node.setback ? "setback" : "ending") : node.kind === "choice" ? "choice" : "scene";
    return t(`story.weight.${kind}`, { title: short });
  };
  const list = (ids: readonly string[], last: string[] = []) => {
    const names = [...new Set(ids.map(name)), ...last]; // two scenes of one name are said once
    const more = names.length - NAMED;
    return listed(getActiveLocale(), more > 0 ? [...names.slice(0, NAMED), t("story.memory.more", { count: more })] : names);
  };
  if (same) return t("story.finding.same_either_way");
  if (later || next) {
    // the scene right before an ending that is named itself says nothing more
    const places = (later ?? []).filter((id) => {
      const node = story.nodes[id];
      return node.kind !== "scene" || !node.next || !later!.includes(node.next) || story.nodes[node.next].kind !== "ending";
    });
    return t("story.weight.later", { list: list(places, next ? [t("story.weight.next")] : []) });
  }
  if (endings) return t("story.weight.endings", { list: list(endings) });
  if (seconds === undefined) return null;
  if (seconds === null) return t("story.weight.brief");
  const whole = Math.max(1, Math.round(seconds));
  return t("story.weight.short", { time: whole < 90 ? t("story.inspector.seconds", { count: whole }) : formatClock(whole) });
}
