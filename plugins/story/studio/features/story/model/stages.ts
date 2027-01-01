/**
 * The way ahead: script, pictures or video, play, publish. How far each stage is comes from
 * the document and the canvas only, never from what an assistant says. The
 * current stage is the first one that is not done; it names one next step. A
 * story may be published without them (its scenes are text cards), so every
 * stage can be opened at any time. Pictures come before playing to every
 * ending, because one wants to play what one made; the text can be
 * played from the first minute with the button at the top. Pure.
 */
import { successors, type Story } from "../core/index.ts";

/** Scenes in the order the outline tells them: a way to its end, then the next one, the first option of a choice first; then those no way leads to. */
export function sceneOrder(story: Story): string[] {
  const met = new Set<string>();
  const tell = (from: string) => {
    const waiting = [from];
    for (let id = waiting.pop(); id !== undefined; id = waiting.pop())
      if (!met.has(id)) met.add(id), waiting.push(...successors(story, id).toReversed());
  };
  if (story.start !== undefined && Object.hasOwn(story.nodes, story.start)) tell(story.start);
  for (const id of Object.keys(story.nodes)) tell(id);
  return [...met].filter((id) => story.nodes[id].kind === "scene");
}
