/** What is said in the video of a scene: each caption at its time, in every language it has, its words written where they are read. A press on the time plays from there. */
import { useEffect, useRef, useState } from "react";
import { captionOrder, clipCaptions, clipHeard, wordsOps, type Cue, type Op, type Story } from "./core/index.ts";
import { useT } from "./host.ts";
import type { EditOptions } from "./model/sync.ts";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
/** How many captions the video of a scene has, in the language that has most. */
export const captionsIn = (story: Story, id: string) =>
  Math.max(0, ...Object.values(clipCaptions(story, id) ?? {}).map((cues) => cues.length));

type Row = { start: number; end: number; words: { language: string; n: number; text: string }[] };
/** The captions of all languages beside each other: those that stand at the same time are one row. */
function rowsOf(said: Record<string, Cue[]>, languages: readonly string[]): Row[] {
  const rows: Row[] = [];
  for (const language of languages)
    said[language].forEach(({ start, end, text }, n) => {
      const over = (row: Row) => Math.min(row.end, end) - Math.max(row.start, start);
      const free = rows.filter((row) => over(row) > 0.05 && !row.words.some((one) => one.language === language));
      const row = free.sort((a, b) => over(b) - over(a))[0];
      if (row) row.words.push({ language, n, text });
      else rows.push({ start, end, words: [{ language, n, text }] });
    });
  return rows.sort((a, b) => a.start - b.start);
}

export function Said({
  story,
  id,
  readOnly,
  edit,
  seal,
}: {
  story: Story;
  id: string;
  readOnly: boolean;
  edit(ops: Op[], options?: EditOptions): boolean;
  seal(): void;
}) {
  const t = useT();
  const list = useRef<HTMLOListElement>(null);
  const [now, setNow] = useState(-1);
  const said = clipCaptions(story, id) ?? {};
  const own = clipHeard(story, id).language ?? story.languages.default;
  const rows = rowsOf(said, captionOrder(Object.keys(said), own));
  const video = () => list.current?.closest(".ps-room")?.querySelector("video") ?? null;
  useEffect(() => {
    const film = video();
    if (!film) return;
    const look = () => setNow(film.currentTime);
    film.addEventListener("timeupdate", look);
    return () => film.removeEventListener("timeupdate", look);
  });
  return (
    <ol ref={list} className="ps-said" data-testid="scene-said">
      {rows.map(({ start, end, words }) => (
        <li key={`${start} ${words[0].language}`} aria-current={now >= start && now < end ? "true" : undefined}>
          <button
            type="button"
            title={t("story.room.playFrom")}
            onClick={() => {
              const film = video();
              if (!film) return;
              film.currentTime = start;
              void film.play().catch(() => {});
            }}
          >
            {clock(start)}
          </button>
          <div>
            {words.map(({ language, n, text }) => (
              <Words
                key={language}
                {...{ language, text, readOnly }}
                label={`${t("story.room.captionAt", { at: clock(start) })} (${language})`}
                onSay={(next) => void (edit(wordsOps(story, id, language, n, next)) && seal())}
              />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Written as one thing: it is the story's when somebody presses Enter or leaves it, and Escape leaves it as it was. */
function Words({
  language,
  text,
  label,
  readOnly,
  onSay,
}: {
  language: string;
  text: string;
  label: string;
  readOnly: boolean;
  onSay(next: string): void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const kept = useRef(true);
  const words = draft ?? text;
  return (
    <span className="ps-words" lang={language} data-text={`${words} `}>
      <textarea
        rows={1}
        value={words}
        readOnly={readOnly}
        spellCheck={false}
        aria-label={label}
        onFocus={() => {
          kept.current = true;
          if (!readOnly) setDraft(text);
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (kept.current && draft !== null && draft.trim() !== text) onSay(draft.trim());
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || (event.key !== "Escape" && (event.key !== "Enter" || event.shiftKey))) return;
          event.preventDefault();
          event.stopPropagation();
          kept.current = event.key === "Enter";
          event.currentTarget.blur();
        }}
      />
    </span>
  );
}
