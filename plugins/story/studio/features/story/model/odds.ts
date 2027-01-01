/**
 * What the shape of a story alone says of its viewers: how many of a hundred come to each ending, and how much of it one viewing shows, if at
 * every choice each way were taken as often. What people really pick nobody can say before they have. Null: circles, or too many ways to count.
 */
import type { RouteSet, Story } from "../core/index.ts";

export interface Odds {
  /** Of one, by ending. */
  endings: Record<string, number>;
  /** The least and the most of its scenes that one viewing shows, of one. */
  shown: [number, number];
}
export function oddsOf(story: Story, { routes, capped, loops }: RouteSet): Odds | null {
  if (capped || loops || routes.length < 2) return null;
  const ways = new Map<string, Set<string>>();
  const picksOf = (key: string) => (key === "_" ? [] : key.split("-"));
  for (const { key } of routes)
    picksOf(key).forEach((pick, at, picks) => {
      const before = picks.slice(0, at).join("-");
      ways.set(before, (ways.get(before) ?? new Set()).add(pick));
    });
  const endings: Record<string, number> = {};
  for (const { key, endingId } of routes)
    endings[endingId] =
      (endings[endingId] ?? 0) + picksOf(key).reduce((share, _, at, picks) => share / ways.get(picks.slice(0, at).join("-"))!.size, 1);
  const isScene = (id: string) => story.nodes[id].kind === "scene";
  const scenes = Object.keys(story.nodes).filter(isScene).length;
  const shown = routes
    .filter((route) => !(story.nodes[route.endingId] as { setback?: boolean }).setback)
    .map((route) => new Set(route.nodes.filter(isScene)).size / Math.max(1, scenes));
  return shown.length ? { endings, shown: [Math.min(...shown), Math.max(...shown)] } : null;
}
/** 34 of a hundred; what is there at all is at least 1. */
export const hundredth = (share: number): number => Math.max(1, Math.round(share * 100));
