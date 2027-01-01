/** What comes when a scene is over, in the scene itself: the question and its options, each with where it leads, or the scene or the ending it goes on to. The same things stand on their own cards on the board; written here, they are written there. */
import { useContext, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowRight, ChevronDown, Clock, Plus } from "lucide-react";
import { LIMITS, TIMEOUT, links, type ChoiceNode, type Op, type SceneNode, type Story } from "./core/index.ts";
import { MenuButton } from "./board/Bars.tsx";
import { useT } from "./host.ts";
import { NodeActionsContext, Written } from "./StoryNodes.tsx";
import { HANDLE_NEXT, linkHandle, optionHandle, optionLetter, viewKind, type NewKind } from "./model/graphView.ts";
import { plain } from "./model/storyText.ts";
import { SIGNS } from "./signs.ts";

export interface AfterProps {
  story: Story;
  id: string;
  readOnly: boolean;
  titleOf(id: string): string;
  edit(ops: Op[]): boolean;
  /** A new card behind this way on, without leaving the scene. */
  onNew(node: string, handle: string, kind: NewKind): void;
  /** This way leads to a card that is there. */
  onLead(node: string, handle: string, to: string): void;
  onGo(id: string): void;
}
/** So many cards are named in the menu; the others are joined on the board. */
const MOST = 40;

/** Where a way leads, and the menu that leads it elsewhere. `besides`: a scene that is not offered, the one it is asked in. */
export function LeadTo({
  story,
  node,
  handle,
  now,
  besides,
  readOnly,
  titleOf,
  onNew,
  onLead,
  onGo,
}: Pick<AfterProps, "story" | "readOnly" | "titleOf" | "onNew" | "onLead" | "onGo"> & {
  node: string;
  handle: string;
  now: string | undefined;
  besides?: string;
}) {
  const t = useT();
  const there = now !== undefined && Object.hasOwn(story.nodes, now) ? now : undefined;
  const others = Object.keys(story.nodes).filter(
    (one) => one !== besides && one !== node && ["scene", "ending", "choice"].includes(viewKind(story.nodes[one])),
  );
  if (readOnly)
    return there ? (
      <button type="button" className="pb-to" onClick={() => onGo(there)}>
        <ArrowRight size={15} /> <span>{titleOf(there)}</span>
      </button>
    ) : null;
  return (
    <MenuButton
      className={`pb-to${there ? "" : " is-open"}`}
      data-testid="after-to"
      items={[
        ...(there
          ? [
              { id: "open", label: t("story.after.open", { title: titleOf(there) }), onSelect: () => onGo(there) },
              { id: "line", separator: true as const },
            ]
          : []),
        { id: "scene", label: t("story.after.newScene"), onSelect: () => onNew(node, handle, "scene") },
        { id: "ending", label: t("story.after.newEnding"), onSelect: () => onNew(node, handle, "ending") },
        ...(others.length ? [{ id: "line2", separator: true as const }] : []),
        ...others.slice(0, MOST).map((one) => ({
          id: `to:${one}`,
          label: titleOf(one),
          checked: one === there,
          onSelect: () => one !== there && onLead(node, handle, one),
        })),
      ]}
    >
      <ArrowRight size={15} /> <span>{there ? titleOf(there) : t("story.after.to")}</span>
      <ChevronDown size={12} />
    </MenuButton>
  );
}

export function AfterScene({ story, id, readOnly, titleOf, edit, onNew, onLead, onGo }: AfterProps) {
  const t = useT();
  const actions = useContext(NodeActionsContext);
  const box = useRef<HTMLElement>(null);
  /** What is typed next is the words of an answer, and no shortcut of the board: of the first one, or of the last (-1). */
  const write = (which: number) =>
    void window.setTimeout(() => {
      const field = [...(box.current?.querySelectorAll<HTMLTextAreaElement>(".pb-way textarea") ?? [])].at(which);
      field?.focus({ preventScroll: true });
      field?.select();
    }, 60);
  /** An empty line above closes as soon as one presses elsewhere, and the button moves from under the finger: the press stays its own. */
  const holds = (event: ReactPointerEvent) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    const { clientX: x, clientY: y } = event;
    button.setPointerCapture(event.pointerId);
    /* drawn away and let go elsewhere it was not meant */
    const meant = (press: MouseEvent) =>
      void (press.detail && Math.hypot(press.clientX - x, press.clientY - y) > 24 && press.stopPropagation());
    button.addEventListener("click", meant, true);
    button.addEventListener("lostpointercapture", () => window.setTimeout(() => button.removeEventListener("click", meant, true)), {
      once: true,
    });
  };
  const next = (story.nodes[id] as SceneNode).next;
  const to = next !== undefined && Object.hasOwn(story.nodes, next) ? story.nodes[next] : undefined;

  const target = (node: string, handle: string, now: string | undefined) => (
    <LeadTo {...{ story, node, handle, now, readOnly, titleOf, onNew, onLead, onGo }} besides={id} />
  );

  if (to?.kind === "choice" && next !== undefined) {
    const choice = to as ChoiceNode;
    const ways = links(choice).filter((link) => link.name !== undefined);
    const add = () => {
      if (!edit([{ op: "addOption", node: next, label: t("story.new.option") }])) return;
      write(-1);
    };
    return (
      <section ref={box} className="pb-after nodrag" data-testid="scene-after" onPointerDown={holds}>
        <h4>
          {t("story.after.title")}
          <Written
            most={LIMITS.promptLength}
            value={plain(story, choice.prompt)}
            label={t("story.choice.question")}
            empty={t("story.node.noPrompt")}
            off={readOnly}
            onText={(text) => actions.write(next, null, text)}
            onDone={actions.sealed}
          />
          {choice.timer !== undefined && (
            <small>
              <Clock size={13} /> {t("story.node.seconds", { count: choice.timer })}
            </small>
          )}
        </h4>
        <div className="pb-ways">
          {ways.map((link) => {
            const option = choice.options.find((one) => one.id === link.name);
            return (
              <div key={link.name} className="pb-way">
                {link.name === TIMEOUT ? <Clock size={15} /> : <b>{optionLetter(story, next, link.name!)}</b>}
                {option ? (
                  <Written
                    value={plain(story, option.label)}
                    label={`${t("story.inspector.optionPlaceholder")} ${optionLetter(story, next, option.id)}`}
                    empty={t("story.choice.optionHint", { letter: optionLetter(story, next, option.id) })}
                    off={readOnly}
                    onText={(text) => actions.write(next, option.id, text)}
                    onDone={actions.sealed}
                  />
                ) : (
                  <span className="pb-way-name">{t("story.after.late")}</span>
                )}
                {target(next, option ? optionHandle(option.id) : linkHandle(link), link.to)}
              </div>
            );
          })}
          {!readOnly && choice.options.length < LIMITS.options && (
            <button type="button" className="pb-way is-add" data-testid="after-option" onClick={add}>
              <Plus size={15} /> {t("story.node.addOption")}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section ref={box} className="pb-after nodrag" data-testid="scene-after" onPointerDown={holds}>
      <h4>{t("story.after.title")}</h4>
      <div className="pb-ways">
        {to && (
          <div className="pb-way">
            {to.kind === "ending" && <SIGNS.ending size={15} />}
            <span className="pb-way-name">{t(to.kind === "ending" ? "story.kind.ending" : "story.after.on")}</span>
            {target(id, HANDLE_NEXT, next)}
          </div>
        )}
        {!readOnly && (
          <button
            type="button"
            className="pb-way is-add"
            data-testid="after-choice"
            onClick={() => (onNew(id, HANDLE_NEXT, "choice"), write(0))}
          >
            <Plus size={15} /> {t("story.node.addOption")}
          </button>
        )}
        {!readOnly && !to && (
          <>
            <button type="button" className="pb-way is-add" data-testid="after-scene" onClick={() => onNew(id, HANDLE_NEXT, "scene")}>
              <Plus size={15} /> {t("story.after.scene")}
            </button>
            <button type="button" className="pb-way is-add" data-testid="after-ending" onClick={() => onNew(id, HANDLE_NEXT, "ending")}>
              <Plus size={15} /> {t("story.kind.ending")}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
