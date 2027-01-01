/**
 * Who speaks, as somebody writes. The story says it (`people`, core/speakers.ts) from the outline on; one made by hand, or before there was such a list,
 * is read by its form until a line has to be asked about. Whoever is named at a line goes into the list, so that nobody turns into narration.
 */
import { linesOf, namesIn, peopleWith, type Op, type Story } from "../core/index.ts";

/** These speak from now on; nothing to do when the story knows them. */
export function speaksOps(story: Story, names: readonly string[]): Op[] {
  const list = peopleWith(story, names);
  return list === story.people ? [] : [{ op: "setField", field: "people", value: list }];
}
/** Lines that were just typed or pasted: who begins one in the way a name is written is somebody new, in a story that says who speaks. */
export function heardOps(story: Story, lines: readonly string[]): Op[] {
  if (!story.people) return [];
  const names = lines.flatMap((line) => (linesOf(line, namesIn(story))[0]?.name ? [] : linesOf(line)[0]?.name || []));
  return names.length ? speaksOps(story, names) : [];
}
/** Somebody was named at a line. Where the story is read by its form and the form does not show that this is a name ("The old man"), it says from now on who speaks. */
export function namedOps(story: Story, name: string): Op[] {
  return story.people || linesOf(`${name}: x`)[0]?.name !== name ? speaksOps(story, [name]) : [];
}
