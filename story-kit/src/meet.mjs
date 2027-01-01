/** `meet`: where paths meet again, for somebody who has not written the story (plugins/story/meeting.mjs, the very sheet of the Studio). */
import { isOpen } from '../../plugins/story/leave.mjs';
import { meetings, sheet } from '../../plugins/story/meeting.mjs';
import { command } from './next.mjs';
import { KitError } from './read.mjs';

/** `only`: the places that are left from the answer before. */
export function meet({ story }, path, only) {
  const open = Object.keys(story.nodes).filter((id) => isOpen(story, id));
  if (open.length) throw new KitError(`Not every scene has its text yet: ${open.join(', ')}.`);
  const all = meetings(story).map((one) => one.id);
  if (!all.length) return ['No place in this story is reached on more than one path, so there is nothing to read.'];
  const asked = only.length ? all.filter((id) => only.includes(id)) : all;
  const { lines, places } = sheet(story, asked);
  const left = asked.filter((id) => !places.includes(id));
  return [
    ...lines,
    '',
    ...(left.length ? [`These were the first ${places.length} places. Then the others: ${command('meet', path, ...left)}`] : []),
    `If somebody has asked you to read this: answer them, and change nothing. If you have written the story: look each fault up yourself. What is really one you put right with the fewest words, only there: the line says what is true on every path; or somebody says it on the path that lacks it; or a branch parts them. Then ${command(
      'check',
      path,
    )}`,
  ];
}
