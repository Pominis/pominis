import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bookmark, ChevronDown, Plus, Trash2, X } from "lucide-react";
import { LIMITS, TIMEOUT, type Op, type Story, type Value, type Variable } from "./core/index.ts";
import { ConfirmDialog, TooltipButton } from "./host.ts";
import { Segmented } from "./StoryChrome.tsx";
import { PanelHead } from "./StoryPanels.tsx";
import { AddButton, KIND_TEXT, NumberPick, Pick, ThingForm } from "./StoryRules.tsx";
import {
  LIST_MAX,
  THING_KINDS,
  canAddThing,
  canName,
  deedsOf,
  newThing,
  ownWord,
  removal,
  renamed,
  thingName,
  thingOp,
  usesOf,
  valueUsed,
  withRange,
  withValue,
  withWord,
  withoutValue,
  type Place,
  type Uses,
} from "./model/memory.ts";
import { valueText, type RuleWords, type Say } from "./model/storyText.ts";
import type { EditOptions } from "./model/sync.ts";

/** Places named in one sentence of the question before something is removed. */
const PLACES_SAID = 3;

export function placeText({ node, way }: Place, { t, title, label }: RuleWords, story: Story): string {
  if (way === undefined) return t("story.memory.place.scene", { title: title(node) });
  if (way === TIMEOUT) return t("story.memory.place.timeout", { title: title(node) });
  if (story.nodes[node].kind === "branch") return t("story.memory.place.case", { title: title(node), number: Number(way) + 1 });
  return t("story.memory.place.option", { title: title(node), label: label(node, way) });
}

/** What goes with a thing when it is removed, one sentence for each kind of change; empty when nothing does. */
function removalText(story: Story, id: string, words: RuleWords): string {
  const { t } = words;
  const { open, gone, less, unset } = removal(story, id);
  const said = (places: Place[]) => {
    const names = places.slice(0, PLACES_SAID).map((place) => placeText(place, words, story));
    if (places.length > PLACES_SAID) names.push(t("story.memory.more", { count: places.length - PLACES_SAID }));
    return names.join(t("story.rule.comma"));
  };
  const lines = (
    [
      ["story.memory.removeOpen", open],
      ["story.memory.removeGone", gone],
      ["story.memory.removeLess", less],
      ["story.memory.removeUnset", unset],
    ] as const
  ).flatMap(([key, places]) => (places.length ? [t(key, { list: said(places) })] : []));
  return lines.length ? [...lines, t("story.memory.removeUndo")].join("\n") : "";
}

export function Places({
  story,
  words,
  places,
  empty,
  onGoTo,
}: {
  story: Story;
  words: RuleWords;
  places: Place[];
  empty: string;
  onGoTo(node: string): void;
}) {
  if (!places.length) return <p className="ps-hint">{empty}</p>;
  return (
    <ul className="ps-places">
      {places.map((place) => (
        <li key={`${place.node}.${place.way ?? ""}`}>
          <button type="button" className="ps-place" onClick={() => onGoTo(place.node)}>
            <ArrowRight size={11} />
            <span>{placeText(place, words, story)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** "yes or no · starts as: gone" */
function summary(story: Story, id: string, variable: Variable, t: Say): string {
  const start = valueText(story, id, variable.initial, t);
  if (variable.type === "int") return t("story.memory.sum.int", { min: variable.min!, max: variable.max!, start });
  if (variable.type === "bool")
    return t("story.memory.sum.values", { values: [true, false].map((value) => valueText(story, id, value, t)).join(" / "), start });
  const names = variable.values!.map((value) => valueText(story, id, value, t));
  return t("story.memory.sum.values", { values: names.length > 3 ? [...names.slice(0, 3), "…"].join(" / ") : names.join(" / "), start });
}

function Thing({
  story,
  id,
  variable,
  uses,
  words,
  readOnly,
  open,
  onOpen,
  edit,
  seal,
  onGoTo,
  onRemove,
}: {
  story: Story;
  id: string;
  variable: Variable;
  uses: Uses;
  words: RuleWords;
  readOnly: boolean;
  open: boolean;
  onOpen(open: boolean): void;
  edit(ops: Op[], options?: EditOptions): boolean;
  seal(): void;
  onGoTo(node: string): void;
  onRemove(): void;
}) {
  const { t } = words;
  const name = thingName(story, id);
  const nameable = canName(variable) && !readOnly;
  const change = (next: Variable, field: string) => edit([thingOp(id, next)], { merge: `thing:${id}:${field}` });
  const now = (next: Variable) => edit([thingOp(id, next)]);
  /** Typed names are kept apart while they are empty, so the field does not jump back to the program's word. */
  const [typed, setTyped] = useState<{ field: string; text: string } | null>(null);
  const word = (field: string, stored: string, label: string, placeholder: string, write: (text: string) => Variable) => (
    <input
      className="ps-input"
      aria-label={label}
      maxLength={40}
      disabled={!nameable}
      value={typed?.field === field ? typed.text : stored}
      placeholder={placeholder}
      onChange={(event) => {
        setTyped({ field, text: event.target.value });
        change(write(event.target.value.trim()), field);
      }}
      onBlur={() => {
        setTyped(null);
        seal();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
      }}
    />
  );
  const inUse = uses.set.length + uses.used.length > 0;
  const values: Value[] = variable.type === "bool" ? [true, false] : variable.values ?? [];
  return (
    <li className="ps-thing" data-open={open ? "true" : undefined}>
      <button
        type="button"
        className="ps-thing-head"
        aria-expanded={open}
        aria-label={`${name}, ${summary(story, id, variable, t)}`}
        onClick={() => onOpen(!open)}
      >
        <Bookmark size={14} />
        <span className="ps-thing-text">
          <b>{name}</b>
          <small>{summary(story, id, variable, t)}</small>
        </span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className="ps-thing-body">
          <div className="ps-field">
            <p className="ps-label">{t("story.thing.name")}</p>
            {word("name", name, t("story.thing.name"), name, (text) => renamed(story, variable, text))}
            {!canName(variable) && <p className="ps-hint">{t("story.memory.foreign")}</p>}
          </div>
          <div className="ps-field">
            <p className="ps-label">{t("story.thing.kind")}</p>
            <Segmented
              label={t("story.thing.kind")}
              value={variable.type}
              disabled={readOnly || inUse}
              options={THING_KINDS.map((value) => ({ value, label: t(KIND_TEXT[value]) }))}
              onChange={(kind) => {
                const fresh = newThing(story, name, kind, [t("story.memory.firstValue"), t("story.memory.secondValue")]).variable;
                const { carry, x } = variable;
                now(
                  renamed(
                    story,
                    { ...fresh, ...(carry === undefined ? {} : { carry }), ...(kind === "enum" || x === undefined ? {} : { x }) },
                    name,
                  ),
                );
              }}
            />
            {inUse && !readOnly && <p className="ps-hint">{t("story.memory.kindFixed")}</p>}
          </div>
          {variable.type === "bool" && (
            <div className="ps-field">
              <p className="ps-label">{t("story.memory.words")}</p>
              <div className="ps-pair">
                {word("true", ownWord(story, id, true) ?? "", t("story.memory.wordYes"), t("story.memory.wordYesPlaceholder"), (text) =>
                  withWord(story, variable, true, text),
                )}
                {word("false", ownWord(story, id, false) ?? "", t("story.memory.wordNo"), t("story.memory.wordNoPlaceholder"), (text) =>
                  withWord(story, variable, false, text),
                )}
              </div>
            </div>
          )}
          {variable.type === "enum" && (
            <div className="ps-field">
              <p className="ps-label">{t("story.thing.values")}</p>
              <div className="ps-thing-values">
                {variable.values!.map((value, index) => {
                  const kept = variable.values!.length < 3 || valueUsed(story, id, value);
                  return (
                    <div className="ps-thing-value" key={value}>
                      {word(
                        value,
                        valueText(story, id, value, t),
                        t("story.thing.value", { number: index + 1 }),
                        valueText(story, id, value, t),
                        (text) => withWord(story, variable, value, text),
                      )}
                      {!readOnly && (
                        <TooltipButton
                          type="button"
                          className="ps-icon-button"
                          label={t(kept && variable.values!.length > 2 ? "story.memory.valueInUse" : "story.memory.removeValue")}
                          disabled={kept}
                          onClick={() => now(withoutValue(story, variable, value))}
                        >
                          <X size={12} />
                        </TooltipButton>
                      )}
                    </div>
                  );
                })}
                {nameable && variable.values!.length < LIST_MAX && (
                  <AddButton
                    onClick={() => now(withValue(story, variable, t("story.memory.nextValue", { number: variable.values!.length + 1 })))}
                  >
                    {t("story.thing.addValue")}
                  </AddButton>
                )}
              </div>
            </div>
          )}
          {variable.type === "int" && (
            <div className="ps-pair">
              {(["min", "max"] as const).map((field) => (
                <label key={field} className="ps-inline-field">
                  <span>{t(field === "min" ? "story.memory.from" : "story.memory.to")}</span>
                  <NumberPick
                    label={t(field === "min" ? "story.memory.from" : "story.memory.to")}
                    value={variable[field]!}
                    disabled={readOnly}
                    onNumber={(value) => change(withRange(variable, field, value), field)}
                    onDone={seal}
                  />
                </label>
              ))}
            </div>
          )}
          <div className="ps-inline-field">
            <span>{t("story.memory.starts")}</span>
            {variable.type === "int" ? (
              <NumberPick
                label={t("story.memory.starts")}
                value={variable.initial as number}
                min={variable.min}
                max={variable.max}
                disabled={readOnly}
                onNumber={(value) => change(withRange(variable, "initial", value), "initial")}
                onDone={seal}
              />
            ) : (
              <Pick
                label={t("story.memory.starts")}
                value={String(variable.initial)}
                disabled={readOnly}
                options={values.map((value) => ({ value: String(value), text: valueText(story, id, value, t) }))}
                onPick={(picked) => now({ ...variable, initial: values.find((value) => String(value) === picked)! })}
              />
            )}
          </div>
          {variable.carry && <p className="ps-hint">{t(`story.memory.carry.${variable.carry}`)}</p>}
          <div className="ps-field">
            <p className="ps-label">{t("story.memory.setAt")}</p>
            <Places story={story} words={words} places={uses.set} empty={t("story.memory.neverSet")} onGoTo={onGoTo} />
          </div>
          <div className="ps-field">
            <p className="ps-label">{t("story.memory.usedAt")}</p>
            <Places story={story} words={words} places={uses.used} empty={t("story.memory.neverUsed")} onGoTo={onGoTo} />
          </div>
          {!readOnly && (
            <button type="button" className="ps-ghost-button is-danger" onClick={onRemove}>
              <Trash2 size={13} />
              {t("story.memory.remove")}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** What the story remembers, beside the board: name, kind, start, where it is set and where it counts. A place leads to its card, and the panel stays. */
export function MemoryPanel({
  story,
  words,
  readOnly,
  edit,
  seal,
  onGoTo,
  onClose,
}: {
  story: Story;
  words: RuleWords;
  readOnly: boolean;
  edit(ops: Op[], options?: EditOptions): boolean;
  seal(): void;
  onGoTo(node: string): void;
  onClose(): void;
}) {
  const { t } = words;
  const things = Object.entries(story.variables ?? {});
  const uses = useMemo(() => usesOf(story), [story]);
  const deeds = useMemo(() => deedsOf(story), [story]);
  const [open, setOpen] = useState<string | null>(things.length === 1 ? things[0][0] : null);
  const [adding, setAdding] = useState(false);
  const [going, setGoing] = useState<string | null>(null);
  /** A thing goes with every rule and change about it; what that means is said first. */
  const remove = (id: string) => edit(removal(story, id).ops);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[data-open="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <aside className="cw-side-panel ps-panel ps-memory" aria-label={t("story.memory.title")} data-testid="memory">
      <PanelHead title={t("story.memory.title")} closeLabel={t("story.memory.close")} onClose={onClose} />
      <div className="ps-panel-body">
        {!things.length && (
          <p className="ps-hint">
            {t("story.memory.intro")} {deeds.length ? "" : t("story.memory.empty")}
          </p>
        )}
        {things.length > 0 && (
          <ul ref={list} className="ps-things">
            {things.map(([id, variable]) => (
              <Thing
                key={id}
                story={story}
                id={id}
                variable={variable}
                uses={uses[id]}
                words={words}
                readOnly={readOnly}
                open={open === id}
                onOpen={(on) => setOpen(on ? id : null)}
                edit={edit}
                seal={seal}
                onGoTo={onGoTo}
                onRemove={() => (removalText(story, id, words) ? setGoing(id) : remove(id))}
              />
            ))}
          </ul>
        )}
        {deeds.length > 0 && (
          <div className="ps-field" data-testid="memory-deeds">
            <p className="ps-label">{t("story.memory.deeds")}</p>
            {deeds.map(({ of, seen, used }) => (
              <div key={`${of.node}.${of.way ?? ""}`} className="ps-field">
                <p>{t(seen ? "story.memory.deedSeen" : "story.memory.deedPicked", { place: placeText(of, words, story) })}</p>
                <Places story={story} words={words} places={used} empty="" onGoTo={onGoTo} />
              </div>
            ))}
          </div>
        )}
        {adding ? (
          <ThingForm
            story={story}
            onCancel={() => setAdding(false)}
            onAdd={(id, variable) => {
              if (!edit([thingOp(id, variable)])) return;
              setAdding(false);
              setOpen(id);
            }}
          />
        ) : (
          !readOnly && (
            <button type="button" className="ps-add-row" disabled={!canAddThing(story)} onClick={() => setAdding(true)}>
              <Plus size={13} />
              {canAddThing(story) ? t("story.memory.add") : t("story.memory.full", { limit: LIMITS.variables })}
            </button>
          )
        )}
      </div>
      {going !== null && Object.hasOwn(story.variables ?? {}, going) && (
        <ConfirmDialog
          open
          danger
          title={t("story.memory.removeTitle", { name: thingName(story, going) })}
          description={removalText(story, going, words)}
          confirmLabel={t("story.memory.remove")}
          cancelLabel={t("common.cancel")}
          onCancel={() => setGoing(null)}
          onConfirm={() => (setGoing(null), remove(going))}
        />
      )}
    </aside>
  );
}
