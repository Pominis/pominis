/** "Convert to video" for the whole story: in the line at its foot, and in the card above the message box. A file of its own: only.tsx goes into the tab that plays, too, and what this needs of around.ts may be there once. */
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "openfilm/studio";
import { ContextMenu } from "openfilm/studio/ui";
import type { Story } from "ours:core";
import { Cost } from "../../../pominis/page/Cost.tsx";
import { moreCredits } from "../../../pominis/page/purse.ts";
import { lacking } from "../coins.mjs";
import { nameOf, sceneIn, storyOf } from "./around.ts";
import { shown } from "./document.ts";
import { about, inCredits } from "./making.tsx";
import { words } from "./makingWords.ts";
import { alone, filming, type Laid, type Offers, type Shots } from "./only.tsx";
import { there } from "./palette.ts";

const fail = (error: Error) => toast(error.message, { error: true });
/** The shots lie on the board then, chosen there, and OpenFilm's own button beside them makes them, with its price. */
const lay = async (id: string, what: object) => {
  await shown.doc?.flush();
  const laid = await filming<Laid>(id, what);
  there(id, () => void dispatchEvent(new CustomEvent("pominis:shots", { detail: laid })));
};
/** Costs more than there is: then a press leads to more credits, and nothing is laid that nobody could make. */
const isShort = (sum: Shots, credits: number | null) => inCredits(sum) && lacking(sum.amount, credits) > 0;
/**
 * This scene, one whole way, everything: the rows of the menu, each with its sum. `name`: what a scene or an ending is called; `credits`: what there is, in the card above the message
 * box: whom the scene costs too much finds one shot of it there. At the foot the shots are laid for whoever wants to look at them.
 */
function rowsOf(
  id: string,
  { scene, way, all }: Offers,
  name: (node: string) => string,
  { alone = false, credits = null }: { alone?: boolean; credits?: number | null } = {},
) {
  const say = words();
  const one = scene?.one && scene.count > 1 && isShort(scene, credits) && !isShort(scene.one, credits) ? scene.one : null;
  const row = (of: string, label: string, how: string, { count, scenes, ...sum }: Offers["all"]) => ({
    id: of,
    label,
    note: count ? `${say.shots(count)}${how}` : say.filmNone,
    ...(count && sum.amount !== null ? { shortcut: about(sum) } : {}),
    disabled: !count,
    onSelect: () => (isShort({ count, ...sum }, credits) ? moreCredits() : void lay(id, { scenes }).catch(fail)),
  });
  return [
    ...(scene && one
      ? [
          {
            id: "one",
            label: say.filmOne,
            note: say.filmScene(name(scene.id)),
            shortcut: about(one),
            onSelect: () => void lay(id, { scene: scene.id, picture: one.picture, lay: true }).catch(fail),
          },
        ]
      : []),
    ...(scene && scene.count < all.count
      ? [row("scene", say.filmScene(name(scene.id)), alone ? say.filmSo + say.filmAlone : "", scene)]
      : []),
    ...(way && way.count < all.count ? [row("way", say.filmWay(name(way.ending)), way.played ? say.filmPlayed : say.filmShort, way)] : []),
    row("all", say.filmAll, "", all),
  ];
}
/**
 * In the card above the message box: the video that is due, with its price; what else there is to film stands behind the arrow beside it. The first scene is there (`part`): that scene,
 * or one shot of it for whom all of it costs more than they have. The storyboard is complete: one whole way. Where the credits do not reach for that, the press leads to more of them.
 */
export function ToVideo({
  id,
  offers,
  part,
  credits,
  main,
}: {
  id: string;
  offers: Offers | null | undefined;
  part: "scene" | "story";
  credits: number | null;
  main: boolean;
}) {
  const say = words();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const name = (node: string) => ((story) => (story ? nameOf(story, node) : node))(storyOf(id));
  const { scene, way, all } = offers ?? {};
  const one = part === "scene" && scene?.one && scene.count > 1 && isShort(scene, credits) ? scene.one : null;
  const due = one ?? (part === "scene" ? scene : way?.count ? way : all);
  if (offers && !due?.count) return null;
  const label = one ? say.filmOne : part === "story" && due && due === way && way.count < all!.count ? say.filmPath : say.film;
  return (
    <span className="pom-split">
      <button
        type="button"
        className={main ? "is-go" : undefined}
        data-testid="to-video"
        disabled={busy || !due}
        title={due === way && way ? say.filmWay(name(way.ending)) : undefined}
        onClick={() => {
          if (isShort(due!, credits)) return moreCredits();
          setBusy(true);
          void lay(id, one ? { scene: scene!.id, picture: one.picture, lay: true } : { scenes: (due as Offers["all"]).scenes })
            .catch(fail)
            .finally(() => setBusy(false));
        }}
      >
        {label} {!due || due.amount === null ? null : inCredits(due) ? <Cost sum={due.amount} /> : <small>{about(due)}</small>}
      </button>
      {part === "story" && way && all && way.count < all.count && (
        <button
          type="button"
          className={main ? "is-go" : undefined}
          data-testid="to-video-ways"
          aria-haspopup="menu"
          aria-label={say.film}
          onClick={({ currentTarget }) => {
            const { left, top } = currentTarget.getBoundingClientRect();
            setAt({ x: left, y: top });
          }}
        >
          <ChevronDown size={14} aria-hidden />
        </button>
      )}
      {at && offers && (
        <ContextMenu x={at.x} y={at.y} flipTo={at.y} items={rowsOf(id, offers, name, { credits })} onClose={() => setAt(null)} />
      )}
    </span>
  );
}
const WANTED = "pominis.film"; // from the shelf's menu: asked for before the board is there
/** "Convert to video" at the foot, once the storyboard is finished: this scene, one whole way through the story, everything, each with its sum. What is chosen lies on the board, and OpenFilm's "Make all" makes it. */
export function FilmWays({ id, story, finished, label }: { id: string; story: Story; finished: boolean; label: string }) {
  const say = words();
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [offers, setOffers] = useState<Offers | null>(null);
  const open = () => {
    const box = button.current?.getBoundingClientRect();
    if (!box) return toast(say.filmLater);
    setAt({ x: box.left, y: box.top });
    setOffers(null);
    void Promise.resolve(shown.doc?.flush())
      .then(() => filming<Offers>(id, { ways: true, scene: sceneIn(id, story) ?? story.start }))
      .then(setOffers, (error: Error) => (setAt(null), fail(error)));
  };
  const now = useRef(open);
  now.current = open;
  useEffect(() => {
    const ask = () => now.current();
    addEventListener("pominis:film", ask);
    return () => removeEventListener("pominis:film", ask);
  }, []);
  useEffect(() => {
    if (sessionStorage.getItem(WANTED) !== id) return;
    const soon = setTimeout(() => (sessionStorage.removeItem(WANTED), now.current()), finished ? 600 : 4000);
    return () => clearTimeout(soon);
  }, [id, finished]);
  if (!finished) return null;
  const items = !offers
    ? [{ id: "counting", label: say.filmCounting, disabled: true }]
    : rowsOf(id, offers, (node) => nameOf(story, node), { alone: Boolean(offers.scene && alone(story, offers.scene.id)) });
  return (
    <>
      <button ref={button} type="button" data-testid="film-ways" aria-haspopup="menu" title={say.filmHow} onClick={open}>
        {label}
      </button>
      {at && <ContextMenu x={at.x} y={at.y} flipTo={at.y} items={items} onClose={() => setAt(null)} />}
    </>
  );
}
