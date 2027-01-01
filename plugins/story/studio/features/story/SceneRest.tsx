import { useT } from "./host.ts";
import { money, type SceneRest as SceneNeeds } from "./model/make.ts";

/** What a thing costs, in words. */
export function usePriceWords() {
  const t = useT();
  return (rest: SceneNeeds) =>
    rest.free
      ? t("story.make.cost.free")
      : rest.amount === null
      ? t("story.make.cost.unknown")
      : rest.currency === "credits"
      ? money(rest.amount, rest.currency) // our server's own price
      : t("story.make.cost", { price: money(rest.amount, rest.currency) });
}
