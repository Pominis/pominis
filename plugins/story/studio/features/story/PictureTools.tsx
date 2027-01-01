import { useState, type ReactNode } from "react";
import { Check, Ellipsis, Image, Play, Trash2 } from "lucide-react";
import type { Op, Story } from "./core/index.ts";
import { DrawScene, FilmScene, KeptFilms, UnfitNote, openServices, useFilmOf, useT, OtherModel, useModelPrice, type Laid } from "./host.ts";
import { FilesFromDisk, FromDisk, LinePreview, useAssetUrl } from "./LineMedia.tsx";
import { MediaList, PictureCloser, PictureLanguage, PictureWhen } from "./LineParts.tsx";
import { usePriceWords } from "./SceneRest.tsx";
import { partOf, withArea } from "./player/area.ts";
import { Thumb } from "./StoryMedia.tsx";
import { clipOf, type ProjectMedia } from "./model/clips.ts";
import { money, waitingFor, withReserve } from "./model/make.ts";
import { changePictureOps, languagePictureOps, otherLanguages, type LineRow, type MediaCandidate } from "./model/media.ts";
import { movesElsewhereOps, pictureEverywhereOps, type Thing } from "./model/room.ts";
import { Cost } from "../../../../../pominis/page/Cost.tsx";
import { landFilm, redrawPicture } from "./storyClient.ts";
import type { MakeState } from "./useMake.ts";

type Tab = "redraw" | "closer" | "change" | "versions" | "large";

export interface PictureToolsProps {
  projectId: string;
  story: Story;
  id: string;
  row: LineRow;
  now: LineRow["comes"][number];
  images: readonly MediaCandidate[];
  media: ProjectMedia | null;
  /** The scenes that show this picture, this one among them, and how each is called ("S1 The Last Train"). */
  uses: readonly string[];
  sceneName(id: string): string;
  /** What this picture was before and has been since. */
  versions: readonly Thing[];
  make: MakeState;
  readOnly: boolean;
  edit(ops: Op[]): boolean;
  /** Saves what was typed first, so that the server knows the picture. */
  ready(): Promise<boolean>;
  /** It lies on the board as a shot, where OpenFilm makes it move. */
  onShots(laid: Laid): void;
  onClose(): void;
}

/**
 * The bar at a picture that is chosen: what should be different and the button that draws it again, then the other things one can do, each with
 * its price. What needs more than a press opens below the bar, one at a time.
 */
export function PictureTools(props: PictureToolsProps) {
  const t = useT();
  const { projectId, story, id, row, now, images, uses, sceneName, versions, make, readOnly, edit, onClose } = props;
  const { index: place, picture } = now;
  const [tab, setTab] = useState<Tab | null>(null);
  const [reading, setReading] = useState("");
  /** Something was chosen that several scenes would get: which of them is asked first. */
  const [asked, setAsked] = useState<{ item: string } | null>(null);
  const shared = uses.length > 1;
  const names = uses.map(sceneName).join(t("story.rule.comma"));
  const language = otherLanguages(story).includes(reading) ? reading : "";
  const written = clipOf(story, id).pictures?.[place]?.items;
  const moves = picture.video?.item === picture.item;
  const film = picture.video?.asset ?? null;
  /** An earlier version comes back moving, as it did, when this one does or did. */
  const films = useFilmOf(projectId);
  const withFilm = (item: string) =>
    versions.some((version) => version.item === item) && films(item) ? { item, video: films(item) } : { item };
  const elsewhere = readOnly || !film ? [] : movesElsewhereOps(story, id, place);
  const choose = (item: string) => {
    if (language) return void edit(languagePictureOps(story, id, place, language, item));
    if (item === picture.item) return;
    if (shared) setAsked({ item });
    else if (edit(changePictureOps(story, id, place, withFilm(item)))) onClose();
  };
  const put = (item: string, everywhere: boolean) => {
    setAsked(null);
    if (edit(pictureEverywhereOps(story, id, place, withFilm(item), everywhere))) onClose();
  };
  /** An earlier film of it: one in which the line is spoken brings its voice along. */
  const another = async (video: string) => {
    if (!(await landFilm(projectId, video).catch(() => false))) edit(changePictureOps(story, id, place, { video }));
  };
  /** For this picture only: another model than the usual one (behind the three dots). */
  const [pick, setPick] = useState<{ via: string; model: string } | null>(null);
  const other = useModelPrice(projectId, "image", pick);
  const usual = useRedrawPrice(make);
  const redraw = pick ? { ...usual, each: other === null ? null : withReserve(other) } : usual;
  /** One thing one can do: its name and its price on the bar; what it takes opens below. */
  const act = (name: Tab, label: string, side: string) => (
    <button
      type="button"
      aria-expanded={tab === name}
      data-testid={`picture-${name}`}
      onClick={() => (setAsked(null), setTab(tab === name ? null : name))}
    >
      {label}
      {side && <small>{side}</small>}
    </button>
  );
  const bodies: Partial<Record<Tab, () => ReactNode>> = {
    redraw: () => <Redrawing {...props} shared={shared} pick={pick} each={redraw.each} />,
    change: () => (
      <>
        <PictureLanguage {...{ story, id, now, language, readOnly, edit }} onLanguage={setReading} />
        <FromDisk projectId={projectId} story={story} disabled={readOnly} onReady={choose} />
        <MediaList
          tiles
          entries={images}
          current={language ? written?.[language] : picture.item}
          label={t("story.pictures.pick")}
          none={t("story.pictures.none")}
          onPick={choose}
        />
      </>
    ),
    closer: () => (
      <>
        <LinePreview
          key={film ?? picture.asset}
          projectId={projectId}
          story={story}
          asset={film ?? picture.asset}
          moves={film !== null}
          area={picture.area}
          name={row.name}
          words={row.words}
        />
        <PictureCloser {...{ story, id, now, edit }} />
        <PictureWhen {...{ story, id, now, edit }} />
        {shared && <p className="ps-hint">{t("story.room.closerHere")}</p>}
      </>
    ),
    large: () => (
      <>
        {!readOnly && !moves && usual.service && (
          <label className="pom-pick">
            {t("story.board.otherModel")}
            <OtherModel kind="image" pick={pick} onPick={setPick} />
          </label>
        )}
        <PictureShown
          key={film ?? picture.asset}
          projectId={projectId}
          asset={picture.asset}
          film={film}
          area={picture.area}
          landscape={story.episode.aspect === "16:9"}
        />
        <p className="ps-hint">{shared ? t("story.room.usedIn", { scenes: names }) : t("story.room.onlyThis")}</p>
        {versions.length > 1 && (
          <>
            <p className="ps-label">{t("story.room.versions")}</p>
            <div className="ps-versions-row" role="listbox" aria-label={t("story.room.versions")}>
              {versions.map((version, index) => (
                <button
                  key={version.item}
                  type="button"
                  role="option"
                  aria-selected={version.item === picture.item}
                  disabled={readOnly}
                  aria-label={t("story.room.version", { number: index + 1 })}
                  onClick={() => choose(version.item)}
                >
                  <Thumb asset={version.asset} />
                  {version.item === picture.item && <Check size={13} />}
                  {films(version.item) && (
                    <span className="ps-pic-moves" title={t("story.move.sign")}>
                      <Play size={9} fill="currentColor" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
        {!readOnly && !moves && (
          <>
            <KeptFilms id={projectId} item={picture.item} now={picture.video?.item} onPick={(video) => void another(video)} />
            {picture.video && (
              <button
                type="button"
                className="ps-text-button"
                data-testid="picture-still"
                onClick={() => edit(changePictureOps(story, id, place, { video: undefined }))}
              >
                {t("story.move.stop")}
              </button>
            )}
            {elsewhere.length > 0 && (
              <button type="button" className="ps-text-button" data-testid="move-everywhere" onClick={() => edit(elsewhere)}>
                {t("story.room.moveEverywhere", {
                  scenes: elsewhere.map((op) => sceneName((op as { node: string }).node)).join(t("story.rule.comma")),
                })}
              </button>
            )}
          </>
        )}
        {!readOnly && (
          <button
            type="button"
            className="ps-act-gone"
            data-testid="picture-remove"
            onClick={() => edit(changePictureOps(story, id, place, null)) && onClose()}
          >
            {t("story.room.remove")}
          </button>
        )}
      </>
    ),
  };
  // it is not made yet: made, or one of the person's own in its place, and nothing that needs it
  if (!picture.asset)
    return (
      <>
        <div className="pb-bar" data-testid="picture-unmade">
          {!readOnly && <DrawScene id={projectId} scene={id} title={sceneName(id)} />}
          {!readOnly && act("change", t("story.room.change"), "")}
          {!readOnly && (
            <button
              type="button"
              className="is-gone"
              aria-label={t("story.room.remove")}
              title={t("story.room.remove")}
              data-testid="picture-remove"
              onClick={() => edit(changePictureOps(story, id, place, null)) && onClose()}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
        {tab === "change" && <div className="pb-under ps-room-side ps-story-parts">{bodies.change!()}</div>}
      </>
    );
  return (
    <>
      <div className="pb-bar">
        {!moves && !readOnly && (
          <Again
            {...props}
            shared={shared}
            pick={pick}
            onMore={() => setTab("redraw")}
            price={redraw.service && redraw.each !== null ? <Cost sum={redraw.each} currency={redraw.currency} /> : null}
          />
        )}
        {!readOnly && !moves && (
          <FilmScene
            id={projectId}
            scene={id}
            picture={place + 1}
            of={JSON.stringify([story.nodes[id], picture.item, make.making?.choice.video])}
            ready={props.ready}
            onLaid={props.onShots}
          />
        )}
        {!readOnly && act("change", t("story.room.change"), "")}
        {!readOnly && act("closer", t("story.room.closer"), "")}
        <button
          type="button"
          aria-label={t("story.room.more")}
          aria-expanded={tab === "large"}
          data-testid="picture-more"
          onClick={() => (setAsked(null), setTab(tab === "large" ? null : "large"))}
        >
          <Ellipsis size={14} />
        </button>
      </div>
      {asked && (
        <div className="pb-under ps-act-ask" role="group" aria-label={t("story.room.reach")}>
          <p>{t("story.room.reachAsk", { scenes: names })}</p>
          <div className="ps-pop-reach">
            <button
              type="button"
              className="ps-small-button is-filled"
              autoFocus
              data-testid="reach-here"
              onClick={() => put(asked.item, false)}
            >
              {t("story.room.here")}
            </button>
            <button type="button" className="ps-small-button" data-testid="reach-all" onClick={() => put(asked.item, true)}>
              {t("story.room.everywhere", { count: uses.length })}
            </button>
            <button type="button" className="ps-text-button" onClick={() => setAsked(null)}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
      {!readOnly && !asked && <UnfitNote id={projectId} view={[id, place]} />}
      {tab && !asked && <div className="pb-under ps-room-side ps-story-parts">{bodies[tab]!()}</div>}
    </>
  );
}

/** On the bar itself: say it, press the price. What cannot be answered there (several scenes show the picture, no service, a failure) opens below. */
function Again({
  id,
  now,
  make,
  ready,
  shared,
  pick,
  price,
  onMore,
}: PictureToolsProps & { shared: boolean; pick: { via: string; model: string } | null; price: ReactNode; onMore(): void }) {
  const t = useT();
  const [how, setHow] = useState("");
  const { making } = make;
  const { service } = useRedrawPrice(make);
  const { index: place, picture } = now;
  const [, entry] = waitingFor(making?.redraws, id, picture.item) ?? [];
  if (!making || !picture.asset) return null;
  if (entry && (entry.state === "making" || entry.open?.coming))
    return (
      <span className="pb-now" role="status" data-testid="picture-redraw-now">
        <i className="ps-spinner" aria-hidden="true" /> {t("story.redraw.making")}
      </span>
    );
  const more = shared || !service || Boolean(entry?.open) || Boolean(make.error);
  const go = async () => {
    if (more) return onMore();
    if (!(await ready())) return;
    await make.run(async (project) => (await redrawPicture(project, id, place + 1, how.trim(), false, pick)).state);
    setHow("");
  };
  return (
    <>
      {!more && (
        <input
          value={how}
          maxLength={600}
          aria-label={t("story.redraw.how")}
          placeholder={t("story.redraw.how")}
          data-testid="picture-how"
          onChange={(event) => setHow(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") event.stopPropagation();
            if (event.key === "Enter" && !event.nativeEvent.isComposing && how.trim()) void go();
          }}
        />
      )}
      <button
        type="button"
        className="is-go"
        disabled={make.busy}
        title={picture.video?.asset ? t("story.redraw.still") : undefined}
        data-testid={more ? "picture-redraw" : "picture-redraw-go"}
        onClick={() => void go()}
      >
        {t("story.act.redraw")}
        {price}
      </button>
    </>
  );
}

/** The picture itself; one that moves, moving. */
function PictureShown({
  projectId,
  asset,
  film,
  area,
  landscape,
}: {
  projectId: string;
  asset: string | null;
  film: string | null;
  area?: readonly number[];
  landscape: boolean;
}) {
  const url = useAssetUrl(projectId, film);
  return (
    <div className="ps-side-picture" data-landscape={landscape ? "" : undefined}>
      <Thumb asset={asset} area={area} />
      {film && url && <video src={url} style={area && partOf(withArea("", area))} muted autoPlay loop playsInline />}
    </div>
  );
}

/** What drawing a picture again costs, with the service that would do it. */
function useRedrawPrice({ making }: MakeState) {
  const service = making?.services.image.find((entry) => entry.id === making.choice.image);
  const one = service ? (service.own ? 0 : service.price?.picture ?? null) : null;
  return { service, each: one === null ? null : withReserve(one, service?.price?.currency), currency: service?.price?.currency ?? "USD" };
}

/**
 * "What should be different?", and the button that has the picture drawn again: it begins from the one that is there, its price stands
 * on the button, and the old one stays until the new one is there. When several scenes show it there are two buttons, one for each answer.
 */
function Redrawing({
  id,
  now,
  uses,
  make,
  readOnly,
  ready,
  shared,
  pick,
  each,
}: PictureToolsProps & { shared: boolean; pick: { via: string; model: string } | null; each: number | null }) {
  const t = useT();
  const { index: place, picture } = now;
  const [how, setHow] = useState("");
  const [anew, setAnew] = useState(false); // what is wrong as a whole is not drawn from itself
  const words = usePriceWords();
  const { making } = make;
  const { service } = useRedrawPrice(make);
  const entry = waitingFor(making?.redraws, id, picture.item)?.[1];
  const note = <p className="ps-hint">{service?.name}</p>;
  if (readOnly || !making || !picture.asset) return note;
  if (entry && (entry.state === "making" || entry.open?.coming))
    return (
      <p className="ps-hint ps-move" role="status" data-testid="picture-redraw-now">
        <span className="ps-spinner" aria-hidden="true" /> {t("story.redraw.making")}
        {entry.how && ` · ${entry.how}`}
      </p>
    );
  if (!service)
    return (
      <p className="ps-hint">
        {t("story.redraw.lacks")}{" "}
        <button type="button" className="ps-text-button" onClick={openServices}>
          {t("story.redraw.connect")}
        </button>
      </p>
    );
  const ask = async (everywhere: boolean, words = how.trim()) => {
    if (!(await ready())) return;
    await make.run(async (project) => (await redrawPicture(project, id, place + 1, words, everywhere, pick, anew)).state);
    setHow("");
  };
  const price =
    each === null
      ? t("story.make.cost.unknown")
      : each === 0
      ? t("story.make.cost.free")
      : t("story.make.cost", { price: money(each, service.price?.currency ?? "USD") });
  return (
    <div className="ps-pop-ask" data-testid="picture-redraw">
      {entry?.open && (
        <p className="ps-hint is-warning" role="alert">
          {entry.failed ? `${t("story.redraw.failed")} ${entry.said ?? ""} ` : `${t("story.redraw.waits")} `}
          <button type="button" className="ps-text-button" disabled={make.busy} onClick={() => void ask(entry.all, entry.how)}>
            {t(entry.failed ? "story.redraw.retry" : "story.redraw.go", { price: words(entry.open) })}
          </button>
        </p>
      )}
      <div>
        <textarea
          className="ps-input ps-textarea"
          rows={2}
          value={how}
          maxLength={600}
          autoFocus
          aria-label={t("story.redraw.how")}
          placeholder={t("story.redraw.how")}
          onChange={(event) => setHow(event.target.value.replace(/[\r\n]+/g, " "))}
          onKeyDown={(event) => event.key === "Enter" && !event.nativeEvent.isComposing && !shared && how.trim() && void ask(false)}
        />
        {!shared && (
          <button
            type="button"
            className="ps-small-button is-filled"
            disabled={make.busy}
            data-testid="picture-redraw-go"
            onClick={() => void ask(false)}
          >
            {t("story.redraw.go", { price })}
          </button>
        )}
      </div>
      {how.trim() && (
        <label className="ps-check-line">
          <input type="checkbox" checked={anew} data-testid="picture-anew" onChange={(event) => setAnew(event.target.checked)} />
          {t("story.redraw.anew")}
        </label>
      )}
      {shared && (
        <div className="ps-pop-reach">
          <button
            type="button"
            className="ps-small-button is-filled"
            disabled={make.busy}
            data-testid="picture-redraw-go"
            onClick={() => void ask(false)}
          >
            {t("story.redraw.here", { price })}
          </button>
          <button
            type="button"
            className="ps-small-button"
            disabled={make.busy}
            data-testid="picture-redraw-all"
            onClick={() => void ask(true)}
          >
            {t("story.redraw.all", { count: uses.length, price })}
          </button>
        </div>
      )}
      {!pick && note}
      {make.error && (
        <p className="ps-hint is-warning" role="alert">
          {make.error}
        </p>
      )}
    </div>
  );
}

/** One more picture under a line: from this computer, or one the canvas has. */
export function AddPicture({
  images,
  readOnly,
  onPick,
  onFiles,
}: Pick<PictureToolsProps, "images" | "readOnly"> & { onPick(item: string): void; onFiles(files: File[]): void }) {
  const t = useT();
  return (
    <div className="ps-pop-part">
      <p className="ps-pop-title">
        <Image size={14} />
        {t("story.room.addPicture")}
      </p>
      <FilesFromDisk
        label={t("story.line.diskAny")}
        accept="image/png,image/jpeg,image/webp,video/*,.mov,.m4v"
        disabled={readOnly}
        onFiles={onFiles}
      />
      <MediaList
        tiles
        entries={images}
        current={undefined}
        label={t("story.pictures.pick")}
        none={t("story.pictures.none")}
        onPick={onPick}
      />
    </div>
  );
}
