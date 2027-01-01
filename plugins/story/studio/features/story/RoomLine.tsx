import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Image, ImagePlus, Music, Play, Plus, Square, Volume2 } from "lucide-react";
import { maybeSaidBy, speakerOf, type Op, type Story } from "./core/index.ts";
import { MenuButton } from "./board/Bars.tsx";
import { LineSound, PictureRedo, PictureState, useT } from "./host.ts";
import { percent } from "./LineParts.tsx";
import { Thumb } from "./StoryMedia.tsx";
import type { LineRow } from "./model/media.ts";
import { lineOps, linesOps, newLinesOps, pastedLines, removeLineOps } from "./model/room.ts";
import { namedOps, speaksOps } from "./model/speakers.ts";
import type { EditOptions } from "./model/sync.ts";

const flat = (text: string) => text.replace(/\s*[\r\n]+\s*/g, " ");

/**
 * The words of a line, written where they are read. While somebody is in it the field shows what they type and nothing else: words that
 * would make it another kind of line ("the note says: …") change nothing under their hands. An empty line goes when they leave it.
 */
/** Whoever types the name of the one whose line it is already means that one: it is no part of what is said. */
const unnamed = (before: string, words: string) => {
  const name = before.replace(/\s*[:：]\s*$/, "").trim();
  const typed = /^\s*(.+?)\s*[:：]\s*/.exec(words);
  return name && typed && typed[1].toLowerCase() === name.toLowerCase() ? words.slice(typed[0].length) : words;
};
function Words({
  story,
  id,
  row,
  readOnly,
  edit,
  seal,
  onFocus,
  onNext,
}: {
  story: Story;
  id: string;
  row: LineRow;
  readOnly: boolean;
  edit(ops: Op[], options?: EditOptions): boolean;
  seal(): void;
  onFocus(): void;
  /** Enter: on to a new line after this one. */ onNext?(line: number): void;
}) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const before = useRef("");
  const words = draft ?? row.words;
  return (
    <span className={`ps-words${row.name ? "" : " is-told"}`} data-text={`${words} `}>
      <textarea
        rows={1}
        value={words}
        readOnly={readOnly}
        spellCheck={false}
        aria-label={t("story.room.words", { line: row.line })}
        placeholder={t(row.whole ? "story.inspector.textPlaceholder" : "story.room.hintLine")}
        onPaste={(event) => {
          const lines = readOnly ? null : pastedLines(event.clipboardData.getData("text/plain"));
          if (!lines) return;
          event.preventDefault();
          const { value, selectionStart: from, selectionEnd: to } = event.currentTarget;
          const rest = lines.slice(1);
          rest[rest.length - 1] += value.slice(to);
          if (!edit(linesOps(story, id, row.line, before.current + value.slice(0, from) + lines[0], rest))) return;
          setDraft(null);
          onNext?.(row.line + rest.length);
        }}
        onFocus={() => {
          before.current = row.whole.slice(0, row.whole.length - row.words.length);
          onFocus();
          if (!readOnly) setDraft(row.words);
        }}
        onChange={(event) => {
          const next = unnamed(before.current, flat(event.target.value));
          setDraft(next);
          if (next.trim()) edit(lineOps(story, id, row.line, before.current + next), { merge: `${id}:line:${row.line}` });
        }}
        onBlur={() => {
          seal();
          if (draft !== null && !draft.trim() && row.whole) edit(removeLineOps(story, id, row.line));
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if ((event.key !== "Enter" && event.key !== "Escape") || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          const more = event.key === "Enter" && words.trim();
          event.currentTarget.blur();
          if (more) onNext?.(row.line);
        }}
      />
    </span>
  );
}

/** A line that is being written and is none yet: Enter puts it into the scene and begins the next one; left empty it is gone. */
export function NewLine({
  after,
  story,
  id,
  edit,
  onNext,
  onEnd,
  onSee,
}: {
  /** The line it comes after. */ after: number;
  story: Story;
  id: string;
  edit(ops: Op[], options?: EditOptions): boolean;
  onNext(line: number): void;
  onEnd(): void;
  onSee(element: HTMLElement): void;
}) {
  const t = useT();
  const [words, setWords] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useLayoutEffect(() => {
    box.current?.focus({ preventScroll: true });
    if (box.current) onSee(box.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (rest: string[] = [], first = words) => {
    if (done.current) return 0;
    const count = [first, ...rest].filter((one) => one.trim()).length;
    if (count && !edit(newLinesOps(story, id, after, [first, ...rest]))) return 0;
    done.current = true;
    return count;
  };
  return (
    <li className="ps-ln nodrag" data-draft="">
      <div className="ps-say">
        <span className="ps-say-n" aria-hidden="true">
          {after + 1}
        </span>
        <div>
          <span className="ps-words is-told" data-text={`${words} `}>
            <textarea
              ref={box}
              rows={1}
              value={words}
              spellCheck={false}
              aria-label={t("story.room.words", { line: after + 1 })}
              placeholder={t("story.room.nextLine")}
              data-testid="line-new"
              onChange={(event) => setWords(flat(event.target.value))}
              onPaste={(event) => {
                const lines = pastedLines(event.clipboardData.getData("text/plain"));
                if (!lines) return;
                event.preventDefault();
                const count = put(lines.slice(1), words + lines[0]);
                if (count) onNext(after + count);
              }}
              onBlur={() => (put(), onEnd())}
              onKeyDown={(event) => {
                if ((event.key !== "Enter" && event.key !== "Escape") || event.nativeEvent.isComposing) return;
                event.preventDefault();
                event.stopPropagation();
                const count = put();
                if (event.key === "Enter" && count) onNext(after + count);
                else onEnd();
              }}
            />
          </span>
        </div>
      </div>
    </li>
  );
}

/** Who says it: everybody of the story in OpenFilm's menu, nobody, or somebody new, whose name is typed. */
function Speaker({
  story,
  id,
  row,
  names,
  readOnly,
  edit,
}: {
  story: Story;
  id: string;
  row: LineRow;
  names: readonly string[];
  readOnly: boolean;
  edit(ops: Op[]): boolean;
}) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const say = (name: string) => {
    if (name !== row.name)
      edit([
        ...(name ? namedOps(story, name) : []),
        ...lineOps(story, id, row.line, name ? `${name}${/[\u3400-\u9fff]/.test(name + row.words) ? "：" : ": "}${row.words}` : row.words),
      ]);
  };
  const who = speakerOf(row.name);
  if (draft === null)
    return (
      <MenuButton
        className={`ps-who${row.name ? "" : " is-nobody"}`}
        disabled={readOnly || !row.whole}
        title={t("story.room.who")}
        aria-label={row.name ? `${t("story.room.who")}: ${row.name}` : t("story.room.who")}
        data-testid="line-who"
        items={[
          ...names.map((name) => ({
            id: `name:${name}`,
            label: name,
            checked: name === who,
            onSelect: () => name !== who && say(name),
          })),
          { id: "nobody", label: t("story.room.nobody"), checked: !row.name, onSelect: () => say("") },
          { id: "line", separator: true as const },
          { id: "other", label: t("story.room.otherWho"), onSelect: () => setDraft(row.name) },
        ]}
      >
        {row.name || t("story.room.nobody")}
      </MenuButton>
    );
  const done = (save: boolean) => {
    if (save) say(draft.trim().replace(/[：:]+$/, ""));
    setDraft(null);
  };
  return (
    <input
      className="ps-who-field"
      autoFocus
      value={draft}
      maxLength={40}
      aria-label={t("story.room.who")}
      placeholder={t("story.room.nobody")}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => done(true)}
      onKeyDown={(event) => {
        if ((event.key !== "Enter" && event.key !== "Escape") || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        done(event.key === "Enter");
      }}
    />
  );
}

export interface RoomLineProps {
  story: Story;
  id: string;
  row: LineRow;
  names: readonly string[];
  /** The scene shows a video: pictures under its lines would not be seen. */
  filmed: boolean;
  /** Which of its things is open below: "picture:3", "add:2", "voice:2". */
  open: string | null;
  onOpen(what: string): void;
  onLine(line: number): void;
  onNext?(line: number): void;
  /** How many scenes show a picture. */
  uses(item: string): number;
  /** This picture is being drawn again. */
  projectId: string;
  redrawing(item: string): boolean;
  voices: readonly { language: string; asset: string; seconds: number | null }[];
  playing: string | null;
  play(asset: string): void;
  soundTitle(item: string): string;
  /** The room it has on the board (board/places.ts), so that the frame is as high as was counted. */
  block?: { width: number; picture: number };
  /** The scene is words alone (SceneRoom.tsx): who says it always stands before the line. */
  script?: boolean;
  /** The assistant is at it now. */
  busy?: boolean;
  readOnly: boolean;
  edit(ops: Op[], options?: EditOptions): boolean;
  seal(): void;
}

/** A line of the scene: who says what, its voice, its sounds, and below it the pictures that come with it. */
export function RoomLine(props: RoomLineProps) {
  const t = useT();
  const { id, row, open, onOpen, onLine, uses, projectId, redrawing, voices, playing, play, readOnly } = props;
  const { line } = row;
  const own = voices[0];
  /** Nobody is known to say it, and it begins as if somebody did: asked here, one press answers. */
  const maybe = row.name ? "" : maybeSaidBy(props.story, row.whole);
  const asked = !row.name && !readOnly && maybe && (
    <button
      type="button"
      className={props.script ? "ps-who is-asked" : "ps-heard is-asked"}
      data-testid="line-speaks"
      title={t("story.room.speaksHow")}
      aria-label={t("story.room.speaks", { name: maybe })}
      onClick={() => props.edit(speaksOps(props.story, [maybe]))}
    >
      {props.script ? `${maybe}?` : t("story.room.speaks", { name: maybe })}
    </button>
  );
  /** One picture more, beside those that come here; where none comes a sign among the others, so that a scene in words is as high as its words. */
  const add = !readOnly && !props.filmed && (
    <button
      type="button"
      className={row.comes.length ? "ps-pic-add" : "ps-heard is-more"}
      data-anchor={`add:${line}`}
      aria-expanded={open === `add:${line}`}
      title={t(row.comes.length ? "story.pictures.also" : "story.pictures.begin")}
      aria-label={`${t(row.comes.length ? "story.pictures.also" : "story.pictures.begin")} (${line})`}
      onClick={() => onOpen(`add:${line}`)}
    >
      {row.comes.length ? <Plus size={15} /> : <ImagePlus size={13} />}
    </button>
  );
  return (
    <li
      className="ps-ln nodrag"
      data-line={line}
      data-assistant={props.busy ? "" : undefined}
      style={props.block && ({ width: props.block.width, "--tile": `${props.block.picture}px` } as CSSProperties)}
    >
      <div className="ps-say">
        <span className="ps-say-n" aria-hidden="true">
          {line}
        </span>
        <div>
          {asked && props.script ? asked : (row.name || (props.script && row.whole)) && <Speaker {...props} />}
          <Words {...props} onFocus={() => onLine(line)} />
          {row.whole && (
            <div className="ps-say-heard">
              {own && (
                <button
                  type="button"
                  className="ps-heard"
                  aria-pressed={playing === own.asset}
                  aria-label={`${t("story.pictures.hear")} (${line})`}
                  onClick={() => play(own.asset)}
                >
                  {playing === own.asset ? <Square size={10} fill="currentColor" /> : <Play size={10} fill="currentColor" />}
                  {own.seconds === null
                    ? own.language.toUpperCase()
                    : t("story.node.seconds", { count: Math.round(own.seconds * 10) / 10 })}
                </button>
              )}
              {voices.slice(1).map((voice) => (
                <button
                  key={voice.language}
                  type="button"
                  className="ps-heard"
                  aria-pressed={playing === voice.asset}
                  aria-label={`${t("story.pictures.hear")} (${line}, ${voice.language})`}
                  onClick={() => play(voice.asset)}
                >
                  {voice.language.split("-")[0].toUpperCase()}
                </button>
              ))}
              <LineSound id={projectId} scene={id} whole={row.whole} otherwise={row.silent ? t("story.room.silent") : null} />
              {row.sounds.map((sound) => (
                <button key={sound.index} type="button" className="ps-heard" onClick={() => onOpen(`voice:${line}`)}>
                  <Music size={11} />
                  <span>{props.soundTitle(sound.item)}</span>
                </button>
              ))}
              {!props.script && asked}
              {!row.name && !readOnly && !props.script && <Speaker {...props} />}
              {!readOnly && (
                <button
                  type="button"
                  className="ps-heard is-more"
                  data-anchor={`voice:${line}`}
                  aria-expanded={open === `voice:${line}`}
                  title={t("story.room.voiceMore")}
                  aria-label={`${t("story.room.voiceMore")} (${line})`}
                  onClick={() => onOpen(`voice:${line}`)}
                >
                  <Volume2 size={13} />
                </button>
              )}
              {!row.comes.length && add}
            </div>
          )}
        </div>
      </div>
      <div className="ps-pics" hidden={!row.comes.length}>
        {row.comes.map(({ index, picture }) => {
          const many = uses(picture.item);
          const key = `picture:${index}`;
          const busy = redrawing(picture.item);
          return (
            <Fragment key={index}>
              <button
                type="button"
                className="ps-pic"
                data-picture-of={`${id}.${index}`}
                data-anchor={key}
                aria-expanded={open === key}
                aria-label={[
                  t("story.room.picture", { number: index + 1 }),
                  picture.video?.asset ? t("story.move.sign") : "",
                  many > 1 ? t("story.room.uses", { count: many }) : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
                onClick={() => onOpen(key)}
              >
                {picture.asset ? (
                  <Thumb asset={picture.asset} area={picture.area} />
                ) : (
                  <span className="ps-pic-gone">
                    <Image size={18} />
                    {picture.waiting ? (
                      <PictureState id={projectId} item={picture.item} otherwise={t("story.room.waiting")} />
                    ) : (
                      t("story.source.gone")
                    )}
                  </span>
                )}
                {picture.asset && <PictureState id={projectId} item={picture.item} view={[id, index]} />}
                {picture.video?.asset && (
                  <span className="ps-pic-moves">
                    <Play size={9} fill="currentColor" />
                    {t("story.room.moves")}
                  </span>
                )}
                {many > 1 && <span className="ps-pic-uses">{t("story.room.uses", { count: many })}</span>}
                {picture.at > 0 && <small>{t("story.pictures.share", { at: percent(picture.at) })}</small>}
                {busy && (
                  <span className="ps-pic-busy" role="status">
                    <span className="ps-spinner" aria-hidden="true" />
                    {t("story.redraw.making")}
                  </span>
                )}
              </button>
              {picture.waiting && <PictureRedo id={projectId} item={picture.item} />}
            </Fragment>
          );
        })}
        {row.comes.length > 0 && add}
      </div>
    </li>
  );
}
