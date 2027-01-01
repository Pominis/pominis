/**
 * Who speaks, where the program and the writer may see it differently.
 *
 * A story that says who speaks (`people`) leaves nothing to guess. Whoever begins a line as if somebody said it, and is not among them or not
 * known by the form of the name ("Le père: ..."), is named by the checker (`speaker_unknown`), with the list that would settle it.
 *
 * A sentence that was taken for a person. "Old Shouyi says it: Xiaoman." makes everything before the colon a speaker, with a name
 * shown over the words and a voice of its own.
 *
 * A name is doubted when it speaks only once in the story and is as long as a sentence, or holds the name of somebody else who
 * speaks, with more behind it than a name has. It is asked about (`name_doubtful`) and gets no voice of its own by itself; the
 * narrator reads the line where one reads. The answer "a person" is kept with the scene (`x.people`).
 */
import { wide } from "./captions.ts";
import { finding, type Finding, type Patch } from "./findings.ts";
import type { Person, SceneNode, StoryBody } from "./format.ts";
import { own, pointer } from "./json.ts";
import { linesOf, namesIn } from "./lines.ts";
import type { Story } from "./types.ts";

/** So many Chinese, Japanese or Korean characters, or words of another script, are no name any more. */
const LONG = 8;
const LONG_WORDS = 5;
/** So many characters beside somebody else's name are more than "the mother of". */
const MORE = 4;

const width = (text: string) => Array.from(text).filter(wide).length;
const words = (text: string) => text.split(" ").filter(Boolean).length;
/** A speaker without how they say it. */
export const nameOf = (speaker: string) => speaker.replace(/ ?[(（][^)）]*[)）]$/u, "").trim();

function textIn(story: StoryBody, id: string, language: string): string {
  const node = own(story.nodes, id);
  const text = node?.kind === "scene" ? node.text : undefined;
  return (
    (typeof text === "object" && text !== null
      ? own(text as Record<string, string>, language)
      : language === story.languages.default
      ? (text as string | undefined)
      : undefined) ?? ""
  );
}

/** Who somebody has said is a person, in this scene. */
export function people(story: StoryBody, id: string): string[] {
  const x = (own(story.nodes, id) as { x?: { people?: unknown } } | undefined)?.x;
  return typeof x === "object" && x !== null && Array.isArray(x.people) ? x.people.filter((name) => typeof name === "string") : [];
}

export function isDoubtful(story: StoryBody, id: string, language: string, speaker: string): boolean {
  if (story.people) return false;
  const name = nameOf(speaker);
  const long = width(name);
  // nearly every name ends here, so that the whole story is read for few
  if ((long < MORE + 2 && words(name) < LONG_WORDS) || people(story, id).includes(name)) return false;
  const times = new Map<string, number>();
  for (const other of Object.keys(story.nodes))
    for (const line of linesOf(textIn(story, other, language)))
      if (line.name) times.set(nameOf(line.name), (times.get(nameOf(line.name)) ?? 0) + 1);
  if ((times.get(name) ?? 0) > 1) return false;
  if (long >= LONG || words(name) >= LONG_WORDS) return true;
  return [...times.keys()].some(
    (other) =>
      other !== name && Array.from(other).length > 1 && name.includes(other) && !name.endsWith(other) && long - width(other) >= MORE,
  );
}

export interface Doubt {
  language: string;
  name: string;
  words: string;
  /** Path of the text it stands in, and the text with a full stop in place of the colon. */
  fix: Patch;
}

/** The doubtful names of a scene, in the order of its texts. */
export function doubts(story: Story, id: string): Doubt[] {
  const node = own(story.nodes, id);
  const text = node?.kind === "scene" ? node.text : undefined;
  if (text === undefined) return [];
  const several = typeof text === "object" && text !== null;
  return (several ? Object.keys(text) : [story.languages.default]).flatMap((language) => {
    const written = textIn(story, id, language);
    return linesOf(written, namesIn(story))
      .filter((line) => line.name && isDoubtful(story, id, language, line.name))
      .map((line) => {
        const stop = wide(Array.from(line.words)[0]) || wide(Array.from(line.name).at(-1)) ? "\u3002" : ". ";
        const at = written.indexOf(line.whole);
        const value = `${written.slice(0, at)}${line.name}${stop}${line.words}${written.slice(at + line.whole.length)}`;
        return {
          language,
          name: nameOf(line.name),
          words: line.words,
          fix: { op: "replace" as const, path: `/nodes/${id}/text${several ? `/${language}` : ""}`, value },
        };
      });
  });
}

/** A line that may be somebody's: a beginning without the signs of a sentence, a colon that stands in no time and no address, and words no quotation mark opens. */
const BEGINS =
  /^((?:[^\p{P}\p{S}]|[-.'\u2018\u2019\u2010\u2013\u00b7\u30fb\u05be\u05f3\u05f4&/]){1,40}?)\s*(?:[(\uff08][^()\uff08\uff09]*[)\uff09])?\s*(?:\uff1a\s*|:\s+|:(?![\p{N}/]))(?=[^\s"'\u2018\u201a\u201c\u201e\u00ab\u2039\u300a\u300c\u300e])/u;
const beginsWith = (whole: string) => {
  const name = BEGINS.exec(whole)?.[1].trim() ?? "";
  return /\p{L}/u.test(name) ? name : "";
};

/** Every scene's text in every language it has, with the place it stands at. */
function textsOf(story: StoryBody): { id: string; language: string; place: string; text: string }[] {
  return Object.entries(story.nodes).flatMap(([id, node]) => {
    const text = node.kind === "scene" ? (node as SceneNode).text : undefined;
    const place = `${pointer("/nodes", id)}/text`;
    if (typeof text !== "object") return text ? [{ id, language: story.languages.default, place, text }] : [];
    return Object.entries(text).map(([language, words]) => ({ id, language, place: pointer(place, language), text: words }));
  });
}
/** Who speaks, as a player reads the story: every name once, with how many lines it has. */
export function whoSpeaks(story: StoryBody): Map<string, number> {
  const found = new Map<string, number>();
  for (const { text } of textsOf(story))
    for (const { name } of linesOf(text, namesIn(story))) if (name) found.set(nameOf(name), (found.get(nameOf(name)) ?? 0) + 1);
  return found;
}
/** Beginnings of lines that may be somebody's and are nobody's, with where each stands first (`unknownSpeakers` says which). */
const unknownIn = new WeakMap<object, Map<string, string>>();
function unknown(story: StoryBody): Map<string, string> {
  const had = unknownIn.get(story);
  if (had) return had;
  const names = namesIn(story);
  const met = new Map<string, { place: string; times: number; name: boolean }>();
  for (const { place, text } of textsOf(story))
    for (const line of linesOf(text, names)) {
      const begins = line.name ? "" : beginsWith(line.whole);
      if (!begins) continue;
      const one = met.get(begins) ?? { place, times: 0, name: linesOf(line.whole)[0].name !== "" };
      met.set(begins, { ...one, times: one.times + 1 });
    }
  const found = new Map(
    [...met]
      .filter(([begins, { times, name }]) => name || times > 1 || (words(begins) < LONG_WORDS && width(begins) < LONG))
      .map(([begins, { place }]) => [begins, place]),
  );
  unknownIn.set(story, found);
  return found;
}
/** Who speaks, to be written down: what the story says, else everybody its lines name for sure. */
function saidIn(story: StoryBody): Person[] {
  if (story.people) return story.people;
  const sure = textsOf(story).flatMap(({ id, language, text }) =>
    linesOf(text).flatMap(({ name }) => (name && !isDoubtful(story, id, language, name) ? [nameOf(name)] : [])),
  );
  return [...new Set(sure)].map((name) => ({ name }));
}
/** The list with these names in it, too; the very same one when it has them all. */
export function withNames(people: Person[], names: readonly string[]): Person[] {
  let list = people;
  for (const name of names.map((one) => nameOf(one).trim()))
    if (name && !linesOf(`${name}: x`, namesIn({ people: list }))[0].name) list = [...list, { name }];
  return list;
}
/** Who speaks in this story, once these do, too. */
export const peopleWith = (story: StoryBody, names: readonly string[]): Person[] => withNames(saidIn(story), names);
/** With which name a line begins that nobody is known to say, when somebody may; "": it is told, or its speaker is known. */
export function maybeSaidBy(story: StoryBody, whole: string): string {
  const begins = linesOf(whole, namesIn(story))[0]?.name ? "" : beginsWith(whole.trim());
  return begins && unknown(story).has(begins) ? begins : "";
}
/**
 * `speaker_unknown`: a line begins like speech, but by nobody in `people`. Reported once for each such name, at its first line, if it is as short as
 * a name, occurs more than once, or would count as a name in a player without `people`. `fix`: the complete list of who speaks.
 */
export function unknownSpeakers(story: StoryBody): Finding[] {
  const all = unknown(story);
  if (!all.size) return [];
  const fix: Patch[] = [{ op: "add", path: "/people", value: peopleWith(story, [...all.keys()]) }];
  return [...all].map(([name, place]) => finding(story, "warning", "speaker_unknown", place, { name }, fix));
}
