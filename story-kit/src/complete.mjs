/**
 * A draft becomes something a player opens: the fields a package has beyond a draft (section 5 of the format). Runs in Node and in a page.
 */

/** Every file a story names, each once. */
export function usedFiles(story) {
  const found = new Set();
  const add = (file) => {
    if (typeof file === 'string') found.add(file);
    else if (file && typeof file === 'object') Object.values(file).forEach(add);
  };
  const each = (map, visit) => Object.values(map && typeof map === 'object' ? map : {}).forEach(visit);
  add(story.cover);
  each(story.clips, (clip) => {
    add(clip?.file);
    add(clip?.captions);
  });
  each(
    story.pictures,
    (list) =>
      Array.isArray(list) &&
      list.forEach((one) => {
        add(one?.file);
        add(one?.video);
      }),
  );
  each(story.music, (loop) => add(loop?.file));
  each(story.sounds, (list) => Array.isArray(list) && list.forEach((one) => add(one?.file)));
  if (Array.isArray(story.notes?.cast)) story.notes.cast.forEach((one) => add(one?.picture));
  each(story.voices, (languages) => each(languages, (lines) => Array.isArray(lines) && lines.forEach(add)));
  return [...found];
}

/** For a story that has no `storyId` yet and is only looked at here: always the same one for what lies there (an address, a path), so that the player keeps its place. */
export function idFrom(place) {
  let hash = 0xcbf29ce484222325n;
  for (const sign of place) hash = BigInt.asUintN(64, (hash ^ BigInt(sign.codePointAt(0))) * 0x100000001b3n);
  return Array.from({ length: 10 }, (_, at) => 'abcdefghijklmnopqrstuvwxyz234567'[Number((hash >> BigInt(at * 5)) & 31n)]).join('');
}

/** `place`: where it lies, for a story without a `storyId`. `sizes`: what is known of the files, [{ path, bytes, sha256 }]. In a page nothing is, and a player does not need it. */
export function completed(story, place, sizes = usedFiles(story).map((path) => ({ path, bytes: 1, sha256: '0'.repeat(64) }))) {
  return { ...story, storyId: story.storyId ?? idFrom(place), clips: story.clips ?? {}, files: story.files ?? sizes };
}

/** The story as it goes to others. Its notes hold the truth: they go along only where others may write on. */
export function leaving(story) {
  const { notes, ...rest } = story;
  return rest.credits?.remix === true && notes ? story : rest;
}
/** What runs in a page as part of it: nothing in it may end the script, or begin a remark. Written so that it is the same in a script and in JSON (read.mjs takes the story out again). */
export const inPage = (code) => code.replace(/<(?=\/script|!--)/gi, '\\u003c');
