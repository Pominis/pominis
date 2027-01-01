/**
 * The links of a story, one way to list them for everything that follows,
 * draws or edits links. Unknown targets are kept: the shape check names them.
 */
import type { ChoiceNode, ExtensionNode, StoryBody, StoryNode } from "./format.ts";
import { TIMEOUT } from "./format.ts";
import { hasOwn, pointer } from "./json.ts";

export interface Link {
  /** Where the link is written, below its node: "/next", "/options/0/to", "/outcomes/fail/to". */
  path: string;
  to: string | undefined;
  /** What tells it from the other links of its node: an option id, "timeout", an outcome, the position of a case, "else". */
  name?: string;
}

/** Every link of a node in reading order, missing ones included. */
export function links(node: StoryNode): Link[] {
  switch (node.kind) {
    case "scene":
      return [{ path: "/next", to: node.next }];
    case "ending":
      return node.after === undefined ? [] : [{ path: "/after", to: node.after }];
    case "branch":
      return [
        ...node.cases.map((item, index) => ({ path: `/cases/${index}/to`, to: item.to, name: String(index) })),
        { path: "/else", to: node.else, name: "else" },
      ];
    case "choice": {
      const choice = node as ChoiceNode;
      const out: Link[] = choice.options.map((option, index) => ({ path: `/options/${index}/to`, to: option.to, name: option.id }));
      if (choice.timeout) out.push({ path: "/timeout/to", to: choice.timeout.to, name: TIMEOUT });
      return out;
    }
    default:
      return Object.entries((node as ExtensionNode).outcomes).map(([id, outcome]) => ({
        path: `${pointer("/outcomes", id)}/to`,
        to: outcome.to,
        name: id,
      }));
  }
}

/** The nodes a node leads to, in link order; only those that exist. */
export function successors(story: StoryBody, id: string): string[] {
  return links(story.nodes[id]).flatMap((link) => (link.to !== undefined && hasOwn(story.nodes, link.to) ? [link.to] : []));
}

/** Nodes some link can lead to from `start` (including it), whatever the conditions say; empty without a start. */
export function reachable(story: StoryBody): Set<string> {
  const seen = new Set<string>();
  const todo = story.start !== undefined && hasOwn(story.nodes, story.start) ? [story.start] : [];
  while (todo.length) {
    const id = todo.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    todo.push(...successors(story, id));
  }
  return seen;
}

/** Whether some way through the story can come back to a node it has passed. */
export function hasLoop(story: StoryBody): boolean {
  const done = new Set<string>();
  const open = new Set<string>();
  for (const root of reachable(story)) {
    if (done.has(root)) continue;
    const frames = [{ id: root, next: successors(story, root) }];
    open.add(root);
    while (frames.length) {
      const { id, next } = frames[frames.length - 1];
      const to = next.pop();
      if (to === undefined) {
        frames.pop();
        open.delete(id);
        done.add(id);
      } else if (open.has(to)) return true;
      else if (!done.has(to)) {
        open.add(to);
        frames.push({ id: to, next: successors(story, to) });
      }
    }
  }
  return false;
}
