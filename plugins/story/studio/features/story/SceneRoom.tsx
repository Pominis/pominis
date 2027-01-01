/**
 * Inside a scene. With nothing in it it asks how it is to be shown (SceneForms.tsx). A video stands there large, with its clips; a scene told in
 * pictures has them large in the order of its lines, below them who says what, with the voices and sounds. Words are written in place; a picture, a
 * voice, a person or the music opens what can be done with it right below. And at the end of both what comes after it (AfterScene.tsx).
 */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Ellipsis, Music, Play, Plus } from "lucide-react";
import { FilmScene, creationClient, useT, type Laid } from "./host.ts";
import { AddPicture, PictureTools } from "./PictureTools.tsx";
import { waitingFor } from "./model/make.ts";
import { SceneLabels, type Making } from "./StoryNodes.tsx";
import { LineVoice, after, useOneSound } from "./LineParts.tsx";
import { NewLine, RoomLine } from "./RoomLine.tsx";
import { MenuButton } from "./board/Bars.tsx";
import { RoomPopover } from "./RoomPopover.tsx";
import { MusicPart } from "./SharedRow.tsx";
import { Said, captionsIn } from "./Said.tsx";
import { AfterScene } from "./AfterScene.tsx";
import { Clips, FormSwitch, FormTiles, OtherFilm, useClipPicker } from "./SceneForms.tsx";
import { StoryChanged } from "./StoryChanged.tsx";
import type { InspectorProps } from "./StoryInspector.tsx";
import { cutState, isFilm, pickText } from "./core/index.ts";
import { clipOf } from "./model/clips.ts";
import { addPictureOps, lineRows, pictureOps, type LineRow } from "./model/media.ts";
import { formOps } from "./model/takes.ts";
import { musicIn, people, pictureUses, versionsOf } from "./model/room.ts";
import { rowsOf } from "./board/places.ts";
import "./story-room.css";
import "./story-pictures.css";

export interface SceneRoomProps extends Omit<InspectorProps, "inside" | "onEnter" | "close"> {
  id: string;
  /** How long it lasts, as far as that is known. */
  seconds: number | null;
  /** Clips of the person's own are its video now: behind those it has, or in their place. */
  onFilms(files: File[], instead: boolean): void;
  /** One is made on the canvas for it; `waits`: one is being made there. */
  onMake(): void;
  waits: { open(): void; end(): void } | null;
  /** It is to be told in pictures: its first line is written now. */
  telling: boolean;
  /** What is open here: "picture:3", "add:2", "voice:2", "shot:4", "music", "changed", "more"; null: nothing. */
  open: string | null;
  onOpen(what: string | null): void;
  /** Saves what was typed first. */
  ready(): Promise<boolean>;
  isStart: boolean;
  /** What is made of it now, or lacks, and whether something is wrong in it. */
  state: Making | null;
  problem: boolean;
  onPlay(): void;
  onCut(): void;
  /** One has gone into it: its head has the buttons then. From outside they are on the bar at the card (SceneBar.tsx), and no button is there twice. */
  inside: boolean;
  /** Its shots lie on the board. */
  onShots(laid: Laid): void;
  /** Files of the person's own to a line (null: to the scene), or clips the project has already. */
  bring(files: File[], line: number | null, videos?: string[]): Promise<void>;
  onCopy(): void;
  /** It is several clips: each can be a scene of its own. */
  onSingle: (() => void) | null;
  onStart(): void;
  onRename(title: string): void;
  /** Where the assistant is in this scene now, for the soft mark at its line. */
  busyLine: number | null;
  /** Something of it is to be in sight: a line that is being written. */
  onSee(element: HTMLElement): void;
}

// ---------------------------------------------------------------- the room

export function SceneRoom(props: SceneRoomProps) {
  const t = useT();
  const { projectId, story, id, readOnly, media, making, make, images, sounds, edit, seal, titleOf, open, onOpen } = props;
  const room = useRef<HTMLDivElement>(null);
  const setOpen = onOpen;
  const blocks = useMemo(() => rowsOf(story, id).blocks, [story, id]);
  /** The line one works on: what is added from the bar goes there. */
  const [line, setLine] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const { playing, play } = useOneSound(projectId);
  const clip = clipOf(story, id);
  // pictures are kept for the day the video is taken off again, but nobody sees them while there is one
  const rows = lineRows(story, id, media).map((row) => (clip.source ? { ...row, comes: [] } : row));
  const uses = useMemo(() => pictureUses(story), [story]);
  /** Who may say a line: everybody who speaks, and whom the story names besides. */
  const names = useMemo(
    () => [
      ...new Set([
        ...people(story).map((person) => person.name),
        ...(story.people ?? []).map(({ name }) => pickText(name, story.languages.default)),
      ]),
    ],
    [story],
  );
  const landscape = story.episode.aspect === "16:9";
  const sceneName = titleOf;
  const { index } = props.items;

  const said = clip.source ? captionsIn(story, id) : 0;
  /** It is a film: a clip that was brought, or one put together in Cut out of nothing the story had. */
  const filmed = Boolean(clip.source) || (cutState(story, id) === "now" && !rows[0].whole && !clip.pictures?.length);
  const whole = filmed ? props.scenes?.[id]?.clip ?? null : null;
  /** It says itself what is said in it: the video and its captions stand here in place of lines. */
  const told = Boolean(whole) && said > 0;
  const [kind, rest = ""] =
    open === null ? [""] : [open.slice(0, open.includes(":") ? open.indexOf(":") : undefined), open.slice(open.indexOf(":") + 1)];
  const place = kind === "picture" ? Number(rest) : null;
  const shownRow = place === null ? undefined : rows.find((row) => row.comes.some((entry) => entry.index === place));
  const at = Math.min(line ?? rows.length, rows.length);
  const row = (number: number): LineRow => rows[number - 1] ?? rows[0];

  // with a picture open, the arrows go to the next one
  useEffect(() => {
    if (place === null) return;
    const key = (event: KeyboardEvent) => {
      if (
        (event.key !== "ArrowLeft" && event.key !== "ArrowRight") ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        (event.target instanceof Element &&
          event.target.closest("input, textarea, select, [contenteditable=true], dialog, .cw-assistant-panel"))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      const count = clip.pictures?.length ?? 0;
      const next = place + (event.key === "ArrowRight" ? 1 : -1);
      if (next >= 0 && next < count) setOpen(`picture:${next}`);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [place, clip.pictures?.length]);

  const toggle = (what: string) => {
    const number = /^(?:add|voice):(\d+)$/.exec(what)?.[1];
    if (number) setLine(Number(number));
    setOpen(open === what ? null : what);
  };
  const addPicture = (number: number, item: string) => {
    if (isFilm(item)) return setOpen(null), void props.bring([], number, [item]);
    const target = row(number);
    if (edit(target.comes.length ? addPictureOps(story, id, number, after(target), item) : pictureOps(story, id, number, item)))
      setOpen(null);
  };
  /** A file from this computer to the line one works on: a picture, a clip, or a sound. */
  const take = async (chosen: File) => {
    setBusy(chosen.name);
    try {
      await props.bring([chosen], at);
    } finally {
      setBusy("");
    }
  };

  const voices = (entry: LineRow) => {
    const own = story.languages.default;
    const lines = Object.entries(media?.voices[id] ?? {});
    const others = lines.flatMap(([language, spoken]) => {
      if (language === own) return [];
      // the same line in another language: by its place, because a voice is kept by its words
      const words = lineRows({ ...story, languages: { ...story.languages, default: language } }, id, media)[entry.line - 1]?.whole;
      const sound = words === undefined ? undefined : spoken[words];
      return sound?.asset ? [{ language, asset: sound.asset, seconds: sound.seconds }] : [];
    });
    return [...(entry.voice?.asset ? [{ language: own, asset: entry.voice.asset, seconds: entry.voice.seconds }] : []), ...others];
  };

  const side = (): ReactNode => {
    if (open === null) return null;
    const close = () => setOpen(null);
    if (place !== null) {
      const now = shownRow?.comes.find((entry) => entry.index === place);
      if (!shownRow || !now) return null;
      return (
        <RoomPopover key="picture" scene={id} anchor={open} bare label={t("story.room.picture", { number: place + 1 })} onClose={close}>
          <PictureTools
            key={`${id}:${place}:${now.picture.item}`}
            {...{ projectId, story, id, now, images, media, make, readOnly, sceneName, edit }}
            row={shownRow}
            uses={uses.get(now.picture.item) ?? [id]}
            versions={index ? versionsOf(now.picture.item, making?.redraws ?? {}, index) : []}
            ready={props.ready}
            onShots={props.onShots}
            onClose={close}
          />
        </RoomPopover>
      );
    }
    if (kind === "add")
      return (
        <RoomPopover key="add" scene={id} anchor={open} label={t("story.room.addPicture")} onClose={close}>
          <AddPicture
            {...{ images, readOnly }}
            onPick={(item) => addPicture(Number(rest), item)}
            onFiles={(files) => (setOpen(null), void props.bring(files, Number(rest)))}
          />
        </RoomPopover>
      );
    if (kind === "film")
      return (
        <RoomPopover key="film" scene={id} anchor={open} label={t("story.form.film")} onClose={close}>
          <div className="ps-pop-part pb-ways-in">
            <button type="button" onClick={() => (close(), upload(false)())}>
              {t("story.form.upload")}
            </button>
            <button type="button" onClick={() => (close(), props.onMake())}>
              {t("story.form.make")}
            </button>
            {count > 0 && (
              <FilmScene
                id={projectId}
                scene={id}
                of={JSON.stringify([story.nodes[id], clip.pictures, clip.voices, making?.choice.video])}
                ready={props.ready}
                onLaid={props.onShots}
              />
            )}
          </div>
        </RoomPopover>
      );
    if (kind === "voice" && rows[Number(rest) - 1])
      return (
        <RoomPopover key="voice" scene={id} anchor={open} label={t("story.room.voiceMore")} onClose={close}>
          <div className="ps-pop-part">
            <LineVoice {...{ projectId, story, id, media, sounds, making, make, readOnly, edit }} row={row(Number(rest))} onDone={close} />
          </div>
        </RoomPopover>
      );
    if (kind === "changed")
      return (
        <RoomPopover key="changed" scene={id} anchor={open} label={t("story.changed.title")} onClose={close}>
          <StoryChanged story={story} id={id} was={props.was} onSeen={() => (close(), props.onSeen(id))} />
        </RoomPopover>
      );
    if (kind === "music")
      return (
        <RoomPopover key="music" scene={id} anchor={open} label={t("story.music.title")} onClose={close}>
          <MusicPart
            {...{ projectId, story, id, media, sounds, readOnly, edit, sceneName }}
            onFile={(file) => (setOpen(null), void props.bring([file], null))}
          />
        </RoomPopover>
      );
    return null;
  };

  /** It is told in pictures, and nothing is written yet. */
  const [writes, setWrites] = useState(false);
  useEffect(() => {
    if (!props.telling) return;
    setWrites(true);
    const soon = window.setTimeout(() => focusLine(room.current, 1), 520); // once one has landed there
    return () => window.clearTimeout(soon);
  }, [props.telling]);
  const instead = useRef(false);
  const clips = useClipPicker((files) => props.onFilms(files, instead.current));
  const upload = (other: boolean) => () => ((instead.current = other), clips.pick());
  const toFilm = () => {
    const ops = formOps(story, id, "film");
    if (ops) edit(ops);
    else toggle("film");
  };
  const toPictures = () => {
    const ops = formOps(story, id, "pictures");
    if (ops?.length && edit(ops)) setWrites(true);
  };
  /** The line after which one is being written that is none yet (`turn`: each is a field of its own). */
  const [draft, setDraft] = useState<{ after: number; turn: number } | null>(null);
  const next = (after: number) => setDraft((now) => ({ after, turn: (now?.turn ?? 0) + 1 }));
  /** After the last line, or the only one while it is empty. */
  const addLine = () => {
    if (rows[0].whole) return next(rows.length);
    flushSync(() => setWrites(true));
    focusLine(room.current, 1);
  };
  const track = musicIn(story, id).name;
  const played = media?.music[track];
  const count = clip.pictures?.length ?? 0;
  /** Words alone, not a film: a script, until its first picture comes. */
  const script = !filmed && count === 0;
  const cut = cutState(story, id);
  /** Nothing is in it: it asks how it is to be shown. */
  const empty = !filmed && count === 0 && !rows[0].whole && !writes;
  const from = (seconds: number) => {
    const film = room.current?.querySelector("video");
    if (!film) return;
    film.currentTime = seconds;
    void film.play().catch(() => {});
  };
  const comes = <AfterScene {...{ story, id, readOnly, titleOf, edit }} onNew={props.onNew} onLead={props.onLead} onGo={props.onGo} />;
  return (
    <>
      <div
        ref={room}
        className="ps-room ps-story-parts"
        role="region"
        aria-label={sceneName(id)}
        data-testid="scene-room"
        data-landscape={landscape ? "" : undefined}
        data-script={script && !empty ? "" : undefined}
        data-film={filmed ? "" : undefined}
        data-in={props.inside ? "" : undefined}
      >
        <header className="pb-head">
          <SceneName title={titleOf(id)} readOnly={readOnly} onRename={props.onRename} />
          {props.seconds !== null && <span>{t("story.node.seconds", { count: Math.round(props.seconds) })}</span>}
          {!empty && !readOnly && (!filmed || clip.source) && (
            <FormSwitch film={filmed} open={open === "film"} onFilm={toFilm} onPictures={toPictures} />
          )}
          {Object.hasOwn(props.was, id) && (
            <button
              type="button"
              className="is-changed"
              data-anchor="changed"
              aria-expanded={open === "changed"}
              onClick={() => toggle("changed")}
            >
              {t("story.board.changed")}
            </button>
          )}
          <SceneLabels making={props.state} problem={props.problem} />
          <i />
          {busy !== "" && (
            <p className="ps-hint" role="status">
              <span className="ps-spinner" aria-hidden="true" /> {t("story.source.uploading", { name: busy })}
            </p>
          )}
          {cut && (
            <button
              type="button"
              className={cut === "old" ? "is-changed" : "is-quiet"}
              data-testid="scene-cut"
              title={t(cut === "old" ? "story.room.cutOldHow" : "story.room.cutHow")}
              onClick={props.onCut}
            >
              {t(cut === "old" ? "story.room.cutOld" : "story.room.cut")}
            </button>
          )}
          {!filmed && !empty && (
            <button type="button" className="is-main" data-testid="play" onClick={props.onPlay}>
              <Play size={12} fill="currentColor" /> {t("story.board.play")}
            </button>
          )}
          {filmed && !readOnly && <OtherFilm onUpload={upload(true)} onMake={props.onMake} />}
          {!empty && (!filmed || track) && (
            <button type="button" data-anchor="music" aria-expanded={open === "music"} onClick={() => toggle("music")}>
              <Music size={13} /> <span>{(track && index?.items.get(played?.item ?? "")?.title) || track || t("story.music.title")}</span>
            </button>
          )}
          {(count > 0 || filmed) && (
            <button type="button" data-testid="to-cut" onClick={props.onCut}>
              {t("story.board.cut")}
            </button>
          )}
          {!readOnly && (
            <MenuButton
              aria-label={t("story.room.more")}
              data-testid="scene-more-near"
              items={[
                ...(filmed
                  ? [{ id: "play", label: t("story.board.play"), onSelect: props.onPlay }]
                  : empty
                  ? []
                  : [{ id: "upload", label: t("story.board.fromDisk", { line: at }), onSelect: () => file.current?.click() }]),
                { id: "copy", label: t("story.scene.copy"), onSelect: props.onCopy },
                ...(props.onSingle ? [{ id: "single", label: t("story.board.single"), onSelect: props.onSingle }] : []),
                ...(props.isStart ? [] : [{ id: "start", label: t("story.scene.start"), onSelect: props.onStart }]),
                { id: "line", separator: true as const },
                { id: "delete", label: t("story.scene.delete"), danger: true, onSelect: () => props.remove([id]) },
              ]}
            >
              <Ellipsis size={14} />
            </MenuButton>
          )}
        </header>
        {empty && !readOnly && !props.waits && (
          <FormTiles
            onUpload={upload(false)}
            onMake={props.onMake}
            onPictures={() => {
              flushSync(() => setWrites(true));
              focusLine(room.current, 1);
            }}
          />
        )}
        {props.waits && (
          <p className="pb-waits nodrag" role="status" data-testid="scene-waits">
            {t("story.form.waits")}
            <span>
              <button type="button" className="is-main" onClick={props.waits.open}>
                {t("story.form.see")}
              </button>
              <button type="button" onClick={props.waits.end}>
                {t("story.form.other")}
              </button>
            </span>
          </p>
        )}
        {filmed && (
          <>
            <div className="pb-player nodrag nowheel">
              {whole ? <Film projectId={projectId} asset={whole.asset} /> : <p>{t("story.source.gone")}</p>}
            </div>
            {clip.source && <Clips {...{ story, id, readOnly, edit, items: props.items }} onAdd={upload(false)} onFrom={from} />}
            <div className="pb-side nowheel">
              {comes}
              {told && (
                <section className="pb-told">
                  <h4>{t("story.form.said")}</h4>
                  <Said {...{ story, id, readOnly, edit, seal }} />
                </section>
              )}
            </div>
          </>
        )}
        <ol className="ps-room-lines" hidden={empty || filmed}>
          {rows.map((entry) => (
            <Fragment key={entry.line}>
              <RoomLine
                {...{ story, id, names, open, playing, play, readOnly, edit, seal }}
                row={entry}
                block={blocks[entry.line - 1]}
                script={script}
                busy={props.busyLine === entry.line}
                filmed={filmed}
                onOpen={toggle}
                onLine={setLine}
                onNext={next}
                uses={(item) => uses.get(item)?.length ?? 1}
                projectId={projectId}
                redrawing={(item) => waitingFor(making?.redraws, id, item)?.[1].state === "making"}
                voices={voices(entry)}
                soundTitle={(item) => sounds.find((sound) => sound.item === item)?.title || t("story.inspector.source.untitled")}
              />
              {draft?.after === entry.line && !readOnly && (
                <NewLine
                  key={draft.turn}
                  {...{ story, id, edit }}
                  after={entry.line}
                  onNext={next}
                  onEnd={() => setDraft((now) => (now?.turn === draft.turn ? null : now))}
                  onSee={props.onSee}
                />
              )}
            </Fragment>
          ))}
        </ol>
        <footer className="pb-foot">
          {!readOnly && !empty && !filmed && (
            <button type="button" className="ps-line-add nodrag" data-testid="line-add" onClick={addLine}>
              <Plus size={13} />
              {t("story.room.addLine")}
            </button>
          )}
        </footer>
        {!filmed && !empty && comes}
      </div>
      {side()}
      {clips.field}
      <input
        ref={file}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,video/*,audio/*"
        data-testid="room-upload"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) void take(chosen);
        }}
      />
    </>
  );
}

/** The name of the scene: a double press writes it. */
function SceneName({ title, readOnly, onRename }: { title: string; readOnly: boolean; onRename(title: string): void }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null)
    return (
      <b
        title={readOnly ? undefined : t("story.scene.rename")}
        onDoubleClick={(event) => (event.stopPropagation(), readOnly || setDraft(title))}
      >
        {title}
      </b>
    );
  const done = (save: boolean) => (save && onRename(draft), setDraft(null));
  return (
    <input
      className="nodrag"
      autoFocus
      value={draft}
      maxLength={80}
      aria-label={t("story.inspector.name")}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => done(true)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if ((event.key === "Enter" && !event.nativeEvent.isComposing) || event.key === "Escape") done(event.key === "Enter");
      }}
    />
  );
}

function focusLine(room: HTMLElement | null, line: number) {
  const field = room?.querySelector<HTMLTextAreaElement>(`[data-line="${line}"] textarea`);
  field?.focus();
  field?.select();
}

/** A video, read when somebody asks for it. */
function Film({ projectId, asset }: { projectId: string; asset: string }) {
  return (
    <video src={creationClient(projectId).filmUrl(asset) ?? undefined} controls preload="metadata" playsInline data-testid="shot-video" />
  );
}
