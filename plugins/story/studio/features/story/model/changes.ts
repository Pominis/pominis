/**
 * What an answer of the assistant changed, in words a person can look at: old and new of every text of a card, word by word.
 * Pure.
 */
import type { ChoiceNode, Story, StoryNode, Text } from "../core/index.ts";
import type { StoryKey } from "./checks.ts";

/** What the changed cards said before; null: the card is new. */
export type Was = Readonly<Record<string, StoryNode | null>>;

export interface Piece {
  kind: "same" | "old" | "new";
  text: string;
}

export interface ChangedText {
  label: StoryKey;
  /** Only the lines something changed in; `skipped`: there are others around them. */
  lines: { pieces: Piece[] }[];
  skipped: boolean;
}

export interface CardChange {
  isNew: boolean;
  texts: ChangedText[];
  /** Something besides the words: where it leads, a condition, the time. */
  other: boolean;
}

/** Latin words whole, everything else sign by sign. */
const WORDS = /[\p{Script=Latin}\p{N}'’]+|[ \t]+|[\s\S]/gu;
const MOST = 4_000_000;
/** Agreements shorter than this between two changes are read as part of the change. */
const ISLAND = 2;

/** Old and new as one text: what stayed, what went, what came. */
export function compare(old: string, now: string): Piece[] {
  const [a, b] = [old.match(WORDS) ?? [], now.match(WORDS) ?? []];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [x, y] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  const middle: Piece[] = [];
  if (x.length * y.length > MOST) middle.push({ kind: "old", text: x.join("") }, { kind: "new", text: y.join("") });
  else {
    const width = y.length + 1;
    const best = new Uint16Array((x.length + 1) * width);
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        best[i * width + j] =
          x[i] === y[j] ? best[(i + 1) * width + j + 1] + 1 : Math.max(best[(i + 1) * width + j], best[i * width + j + 1]);
    for (let i = 0, j = 0; i < x.length || j < y.length; ) {
      if (i < x.length && j < y.length && x[i] === y[j]) middle.push({ kind: "same", text: x[i++] }), j++;
      else if (i < x.length && (j === y.length || best[(i + 1) * width + j] >= best[i * width + j + 1]))
        middle.push({ kind: "old", text: x[i++] });
      else middle.push({ kind: "new", text: y[j++] });
    }
  }
  return tidy([{ kind: "same", text: a.slice(0, start).join("") }, ...middle, { kind: "same", text: a.slice(a.length - end).join("") }]);
}

/** Runs of a kind as one piece, the old before the new, without islands of a sign or two in between. */
function tidy(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  let [old, now] = ["", ""];
  const flush = () => {
    if (old) out.push({ kind: "old", text: old });
    if (now) out.push({ kind: "new", text: now });
    [old, now] = ["", ""];
  };
  for (let at = 0; at < pieces.length; ) {
    let run = at;
    let text = "";
    while (run < pieces.length && pieces[run].kind === pieces[at].kind) text += pieces[run++].text;
    if (pieces[at].kind === "old") old += text;
    else if (pieces[at].kind === "new") now += text;
    else if (text) {
      const island =
        (old || now) &&
        run < pieces.length &&
        pieces.slice(run).some((piece) => piece.kind !== "same" && piece.text) &&
        text.trim().length <= ISLAND &&
        !text.includes("\n");
      if (island) [old, now] = [old + text, now + text];
      else {
        flush();
        out.push({ kind: "same", text });
      }
    }
    at = run;
  }
  flush();
  return out.map((piece) => ({ ...piece })).reduce<Piece[]>(slide, []);
}

/**
 * "A[.\nB]." and "A.[\nB.]" say the same; whole lines are easier to read. Moves something that was only added, or only taken away, to
 * the right as far as its line begins.
 */
function slide(done: Piece[], piece: Piece, at: number, all: Piece[]): Piece[] {
  const [before, after] = [done.at(-1), all[at + 1]];
  if (
    piece.kind !== "same" &&
    before?.kind === "same" &&
    after?.kind === "same" &&
    piece.text.includes("\n") &&
    !before.text.endsWith("\n")
  ) {
    const line = piece.text.indexOf("\n");
    const cut = after.text.startsWith(piece.text.slice(0, line + 1))
      ? line + 1
      : after.text.startsWith(piece.text.slice(0, line))
      ? line
      : 0;
    before.text += piece.text.slice(0, cut);
    after.text = after.text.slice(cut);
    piece.text = piece.text.slice(cut) + piece.text.slice(0, cut);
  }
  return piece.text ? [...done, piece] : done;
}

/** The lines of a comparison something happened in. */
function changedLines(pieces: Piece[]): Pick<ChangedText, "lines" | "skipped"> {
  const lines: Piece[][] = [[]];
  for (const { kind, text } of pieces)
    text.split("\n").forEach((part, index) => {
      if (index) lines.push([]);
      if (part) lines.at(-1)!.push({ kind, text: part });
    });
  const touched = lines.filter((line) => line.some((piece) => piece.kind !== "same"));
  return { lines: touched.map((line) => ({ pieces: line })), skipped: touched.length < lines.filter((line) => line.length).length };
}

const said = (text: Text | undefined, language: string): string =>
  typeof text === "string" ? text : text?.[language] ?? Object.values(text ?? {})[0] ?? "";

/** The words of a card with their labels: name, text, prompt, what stands under an ending, the options. */
function wordsOf(node: StoryNode, language: string): Map<string, { label: StoryKey; text: string }> {
  const words = new Map<string, { label: StoryKey; text: string }>();
  const fields = node as { title?: Text; text?: Text; prompt?: Text; summary?: Text };
  const add = (key: string, label: StoryKey, text: Text | undefined) =>
    text !== undefined && words.set(key, { label, text: said(text, language) });
  add("title", "story.inspector.name", fields.title);
  add("prompt", "story.inspector.prompt", fields.prompt);
  add("text", "story.inspector.text", fields.text);
  add("summary", "story.inspector.summary", fields.summary);
  if (node.kind === "choice")
    for (const option of (node as ChoiceNode).options) add(`option:${option.id}`, "story.changed.option", option.label);
  return words;
}

/** The card without its words, as text: whether anything else of it changed. */
function withoutWords(node: StoryNode): string {
  const { title, text, prompt, summary, options, ...rest } = node as unknown as Record<string, unknown>;
  const ways = Array.isArray(options) ? (options as Record<string, unknown>[]).map(({ label, ...way }) => way) : null;
  return JSON.stringify([rest, ways]);
}

/** What changed on a card; null: nothing one could see. */
export function cardChange(story: Story, id: string, was: Was): CardChange | null {
  const now = Object.hasOwn(story.nodes, id) ? story.nodes[id] : undefined;
  if (!now || !Object.hasOwn(was, id)) return null;
  const before = was[id];
  if (!before) return { isNew: true, texts: [], other: false };
  const language = story.languages.default;
  const [old, present] = [wordsOf(before, language), wordsOf(now, language)];
  const texts: ChangedText[] = [];
  for (const key of new Set([...old.keys(), ...present.keys()])) {
    const [from, to] = [old.get(key)?.text ?? "", present.get(key)?.text ?? ""];
    if (from !== to) texts.push({ label: (present.get(key) ?? old.get(key)!).label, ...changedLines(compare(from, to)) });
  }
  const other = before.kind !== now.kind || withoutWords(before) !== withoutWords(now);
  return texts.length || other ? { isNew: false, texts, other } : null;
}
