/**
 * Play-test: what the panel shows
 * around the player, computed from the story, its routes and the playback
 * machine's public state. Pure (no React, no DOM).
 *
 * "Tested" means exactly what the core's `route_untested` check means: the
 * route's key is in `story.studio.playtest.routes`. The core's operations drop a
 * mark whenever any node on that route changes, so the list, the count in the
 * heading and the checks always agree.
 */
import { TIMEOUT, deepEqual, routeSteps, type ChoiceNode, type Route, type RouteStep, type Story } from "../core/index.ts";
import { hasTimer } from "../core/rules.ts";
import { clipOf } from "./clips.ts";
import { viewKind } from "./graphView.ts";

// ---------------------------------------------------------------- routes

/** A stop on a route; branches and skipped choices are none. */
export interface PathPart {
  node: string;
  kind: "scene" | "choice" | "extension" | "ending";
  /** At a choice or an extension node: what this route takes. */
  option?: string;
}

/** What the page calls a way on of a node. */
type LabelOf = (node: string, option: string) => string;

function stopsOf(story: Story, steps: readonly RouteStep[]): PathPart[] {
  return steps.flatMap(({ node, option, only }) => {
    const kind = viewKind(story.nodes[node]);
    if (kind === "branch" || only) return [];
    return [option === undefined ? { node, kind } : { node, kind, option }];
  });
}

export interface RouteRow {
  key: string;
  /** Labels of the options taken, in order. */
  picks: string[];
  path: PathPart[];
  endingId: string;
  /** Longest length (every timer runs out); null while a clip length is unknown. */
  seconds: number | null;
  tested: boolean;
  /** When it was marked (ISO time), if tested. */
  testedAt: string | null;
  /** For each pick, whether it is what happens when nobody does anything. */
  idle: boolean[];
  /** The route nobody picks anything on. */
  isDefault: boolean;
}

/** For each choice on the route, whether it takes what it takes when nobody does anything. */
function idlePicks(story: Story, path: readonly PathPart[]): boolean[] {
  return path.flatMap(({ node, kind, option }) => {
    if (kind !== "choice") return [];
    const choice = story.nodes[node] as ChoiceNode;
    return [hasTimer(choice) && option === (choice.default ?? TIMEOUT)];
  });
}

export function routeRows(story: Story, routes: readonly Route[], labelOf: LabelOf): RouteRow[] {
  const marks = story.studio.playtest.routes;
  return routes.map((route) => {
    const path = stopsOf(story, routeSteps(story, route.key) ?? []);
    const idle = idlePicks(story, path);
    const mark = Object.hasOwn(marks, route.key) ? marks[route.key] : null;
    return {
      key: route.key,
      picks: path.flatMap(({ node, kind, option }) => (kind === "choice" && option !== undefined ? [labelOf(node, option)] : [])),
      path,
      endingId: route.endingId,
      seconds: route.seconds,
      tested: mark !== null,
      testedAt: mark,
      idle,
      isDefault: idle.every(Boolean),
    };
  });
}

/**
 * Same rule as the core's mark invalidation: the route with this key has the
 * same steps, and every node on it and its clip are identical, in both stories.
 */
export function routeUnchanged(before: Story, after: Story, key: string): boolean {
  const a = routeSteps(before, key);
  const b = routeSteps(after, key);
  if (a === null || b === null) return false;
  if (a.length !== b.length) return false;
  return a.every(
    (step, index) =>
      deepEqual(step, b[index]) &&
      deepEqual(before.nodes[step.node], after.nodes[step.node]) &&
      deepEqual(clipOf(before, step.node), clipOf(after, step.node)),
  );
}

export type MarkDecision = "mark" | "already" | "incomplete" | "changed" | "unknown";

/**
 * Whether a route that just ended counts as tested: every choice on it was
 * shown in this run, the route still exists, and the story did not change on
 * it since the run started (`runStory`). "already" when it is marked. Where
 * the endings are listed (`routes` null), coming to one is what counts, by any
 * way and from any start.
 */
export function markDecision(
  ended: { routeKey: string; choicesShown: boolean },
  runStory: Story,
  story: Story,
  routes: readonly Route[] | null,
): MarkDecision {
  if (routes ? !routes.some((route) => route.key === ended.routeKey) : routeSteps(story, ended.routeKey) === null) return "unknown";
  if (routes && !ended.choicesShown) return "incomplete";
  if (!routeUnchanged(runStory, story, ended.routeKey)) return "changed";
  if (Object.hasOwn(story.studio.playtest.routes, ended.routeKey)) return "already";
  return "mark";
}
