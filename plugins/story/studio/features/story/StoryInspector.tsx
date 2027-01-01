import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUp, Image, Play, Plus, Route, Trash2, X } from "lucide-react";
import {
  LIMITS,
  TIMEOUT,
  TIMER_SECONDS,
  links,
  type BranchNode,
  type Change,
  type ChoiceNode,
  type ChoiceOption,
  type EndingNode,
  type ExtensionNode,
  type Op,
  type SceneNode,
  type Story,
  type Text,
  type Weight,
} from "./core/index.ts";
import { TooltipButton, useT } from "./host.ts";
import type { ProjectMedia, SceneClip } from "./model/clips.ts";
import type { MediaCandidate } from "./model/media.ts";
import type { Making } from "./model/make.ts";
import { talkOf } from "./model/ending.ts";
import { AddTalk, NextEpisode, RemarksField, TalkFields } from "./StoryEnding.tsx";
import { PlaceOptions } from "./PlaceOptions.tsx";
import type { MakeState } from "./useMake.ts";
import { Segmented } from "./StoryChrome.tsx";
import { StoryChanged } from "./StoryChanged.tsx";
import { SIGNS } from "./signs.ts";
import { KIND_KEYS } from "./model/called.ts";
import type { Was } from "./model/changes.ts";
import { canAddOption, choiceTiming, choiceTimingOps, moveOptionOps, scenesBefore, tooLateOps } from "./model/edits.ts";
import { optionHandle, optionLetter, rejoinPoint, viewKind } from "./model/graphView.ts";
import { LeadTo, type AfterProps } from "./AfterScene.tsx";
import { AddButton, ChangesEditor, ConditionEditor, Pick as Picker, type RuleProps } from "./StoryRules.tsx";
import { caseOps, changesOp, conditionOps, laterOf, moveCaseOps, otherOpen } from "./model/memory.ts";
import { Places } from "./StoryMemory.tsx";
import { changesText, linkText, plain, reworded, type RuleWords } from "./model/storyText.ts";
import { weightText } from "./model/weightText.ts";
import type { EditOptions } from "./model/sync.ts";
import type { CanvasItems } from "./useCanvasItems.ts";

export interface InspectorProps extends Pick<AfterProps, "onNew" | "onLead" | "onGo"> {
  /** One is inside the scene: its lines, pictures and filming stand there, and only the rest is here. */
  inside: boolean;
  /** Opened for this option's condition, for the words of one ("label:c"), or for the "remarks" of an ending (model/kinds.ts). */
  asks?: string | null;
  /** Into a scene. */
  onEnter(id: string): void;
  projectId: string;
  story: Story;
  selection: string[];
  readOnly: boolean;
  items: CanvasItems;
  /** Display title of a node (falls back to "Untitled ..."). */
  titleOf(id: string): string;
  /** Name of a way on of a node: an option's text, a case's rule, an outcome. */
  labelOf(node: string, option: string): string;
  edit(ops: Op[], options?: EditOptions): boolean;
  /** Says something that happened along with an edit. */
  notify(text: string): void;
  /** Ends the typing merge of the field that lost focus. */
  seal(): void;
  select(id: string): void;
  startConnect(node: string, option?: string): void;
  remove(ids: string[]): void;
  /** An answer of a choice; one that leads somewhere asks first. */
  removeOption(node: string, option: string): void;
  close(): void;
  /** Non-zero: move the focus to the name field (Enter on the graph), then call onFocusName. */
  focusName: number;
  onFocusName(): void;
  litCount: number;
  /** Clip state of every scene (null while the project is not loaded). */
  scenes: Record<string, SceneClip> | null;
  /** What the canvas has for pictures, voices and music, and the pictures and sounds to choose from. */
  media: ProjectMedia | null;
  images: readonly MediaCandidate[];
  /** What is being drawn and spoken now, and the yes to a price. */
  make: MakeState;
  making: Making | null;
  sounds: readonly MediaCandidate[];
  /** What a choice weighs; counted when somebody looks at one. */
  weightOf(id: string): Weight | undefined;
  /** What the cards the assistant has changed said before, until somebody has looked. */
  was: Was;
  onSeen(id: string): void;
}

function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="ps-field">
      {htmlFor ? (
        <label className="ps-label" htmlFor={htmlFor}>
          {label}
        </label>
      ) : (
        <p className="ps-label">{label}</p>
      )}
      {children}
      {hint && <p className="ps-hint">{hint}</p>}
    </div>
  );
}

/** A text input whose edits go straight into the story; one undo step per typing burst. */
function TextInput({
  id,
  value,
  placeholder,
  disabled,
  multiline,
  long,
  inputRef,
  onText,
  onDone,
}: {
  id?: string;
  value: string;
  placeholder?: string;
  disabled: boolean;
  multiline?: boolean;
  /** Room for a whole scene. */
  long?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  onText(value: string): void;
  onDone(): void;
}) {
  if (multiline) {
    return (
      <textarea
        id={id}
        ref={inputRef as unknown as React.Ref<HTMLTextAreaElement>}
        className={`ps-input ps-textarea${long ? " is-long" : ""}`}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        rows={long ? 8 : 2}
        onChange={(event) => onText(event.target.value)}
        onBlur={onDone}
      />
    );
  }
  return (
    <input
      id={id}
      ref={inputRef}
      className="ps-input"
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => onText(event.target.value)}
      onBlur={onDone}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") (event.target as HTMLInputElement).blur();
      }}
    />
  );
}

function NodeChip({ id, titleOf, onClick }: { story: Story; id: string; titleOf(id: string): string; onClick(): void }) {
  return (
    <button type="button" className="ps-chip" onClick={onClick} title={titleOf(id)}>
      <ArrowRight size={12} />
      <span className="ps-chip-text">{titleOf(id)}</span>
    </button>
  );
}

/** A text of the node, edited in the story's default language. */
function NodeText({
  node,
  field,
  value,
  label,
  hint,
  placeholder,
  required = false,
  multiline,
  inputRef,
  ...props
}: Pick<InspectorProps, "story" | "readOnly" | "edit" | "seal"> & {
  node: string;
  field: "title" | "prompt" | "text" | "summary";
  value: Text | undefined;
  label: string;
  hint?: string;
  placeholder?: string;
  /** Emptied, it stays as an empty text. */
  required?: boolean;
  multiline?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = useId();
  const { story, readOnly, edit, seal } = props;
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <TextInput
        id={id}
        inputRef={inputRef}
        multiline={multiline}
        long={field === "text"}
        value={plain(story, value)}
        placeholder={placeholder}
        disabled={readOnly}
        onText={(typed) =>
          edit([{ op: "setField", node, field, value: reworded(story, value, typed) ?? (required ? "" : null) }], {
            merge: `${node}:${field}`,
          })
        }
        onDone={seal}
      />
    </Field>
  );
}

const useWords = ({ titleOf, labelOf }: Pick<InspectorProps, "titleOf" | "labelOf">): RuleWords => {
  const t = useT();
  return { t, title: titleOf, label: labelOf };
};

/** Something of the story that is shown but has no field yet. */
function Shown({ children }: { children: ReactNode }) {
  return <p className="ps-shown">{children}</p>;
}

function Changes({ story, list }: { story: Story; list: readonly Change[] | undefined }) {
  const t = useT();
  return list?.length ? <Shown>{t("story.rule.onPick", { changes: changesText(story, list, t) })}</Shown> : null;
}

/** Where a way on leads, or the way to link it. */
function LinkChip({ id, name, to, ...props }: InspectorProps & { id: string; name?: string; to: string | undefined }) {
  const t = useT();
  if (to !== undefined && Object.hasOwn(props.story.nodes, to))
    return <NodeChip story={props.story} id={to} titleOf={props.titleOf} onClick={() => props.select(to)} />;
  if (props.readOnly) return <span className="ps-unlinked">{t("story.inspector.optionUnlinked")}</span>;
  return (
    <button
      type="button"
      className="ps-text-button is-warning"
      title={t("story.inspector.optionUnlinked")}
      onClick={() => props.startConnect(id, name)}
    >
      {t("story.inspector.optionLink")}
    </button>
  );
}

/** One way on: what it is called, where it leads, what it changes. */
function Way({
  label,
  does,
  ...props
}: InspectorProps & { id: string; name?: string; to: string | undefined; label: string; does?: readonly Change[] }) {
  return (
    <div className="ps-way">
      <div className="ps-option-row ps-way-row">
        <span className="ps-way-label" title={label}>
          {label}
        </span>
        <LinkChip {...props} />
      </div>
      <Changes story={props.story} list={does} />
    </div>
  );
}

/** The ways on of an extension node, shown only. */
function Outcomes(props: InspectorProps & { id: string; node: ExtensionNode }) {
  const words = useWords(props);
  const { story, id, node } = props;
  return (
    <div className="ps-options">
      {links(node).map((link) => (
        <Way
          key={link.name}
          {...props}
          name={link.name}
          to={link.to}
          label={linkText(story, id, link.name!, words)}
          does={node.outcomes[link.name!].do}
        />
      ))}
    </div>
  );
}

const ruleProps = ({ story, readOnly, seal }: InspectorProps, words: RuleWords, mergeKey: string): RuleProps => ({
  story,
  words,
  readOnly,
  seal,
  mergeKey,
});

/** What an option asks for and what picking it does, under its row; without either, two quiet ways to begin. */
function OptionRules({ id, node, option, ...props }: InspectorProps & { id: string; node: ChoiceNode; option: ChoiceOption }) {
  const words = useWords(props);
  const { t } = words;
  const { story, readOnly, edit, seal, notify } = props;
  const [asking, setAsking] = useState<"rule" | "change" | null>(props.asks === option.id && !option.if ? "rule" : null);
  const reasonId = useId();
  const notice = plain(story, option.notice);
  const set = (field: "otherwise" | "lockedText", value: unknown, merge?: string) =>
    edit([{ op: "setField", node: id, option: option.id, field, value }], merge ? { merge } : undefined);
  const open = otherOpen(node, option.id);
  const later = laterOf(story, id, option.id);
  const key = `${id}:${option.id}`;
  return (
    <>
      <ConditionEditor
        {...ruleProps(props, words, `${key}:if`)}
        rule={option.if}
        lead={t("story.cond.lead")}
        tail={t("story.cond.tail")}
        asking={asking === "rule"}
        onAsking={(on) => setAsking(on ? "rule" : null)}
        onRule={(rule, before, merge) => {
          const ops = conditionOps(story, id, option.id, rule);
          if (edit([...before, ...ops], merge ? { merge } : undefined) && ops.length > 1)
            notify(t("story.cond.defaultMoved", { label: props.labelOf(id, open!) }));
        }}
      >
        <div className="ps-rule-line">
          <span>{t("story.cond.otherwise")}</span>
          <Picker
            label={t("story.cond.otherwise")}
            value={option.otherwise ?? "hidden"}
            disabled={readOnly}
            options={[
              { value: "hidden", text: t("story.cond.hide") },
              { value: "locked", text: t("story.cond.show") },
            ]}
            onPick={(value) => set("otherwise", value === "locked" ? value : null)}
          />
          {option.otherwise === "locked" && (
            <input
              id={reasonId}
              className="ps-input ps-reason"
              value={plain(story, option.lockedText)}
              maxLength={LIMITS.labelLength}
              placeholder={t("story.cond.reasonPlaceholder")}
              aria-label={t("story.cond.reason")}
              disabled={readOnly}
              onChange={(event) => set("lockedText", reworded(story, option.lockedText, event.target.value), `${key}:reason`)}
              onBlur={seal}
            />
          )}
        </div>
      </ConditionEditor>
      <ChangesEditor
        {...ruleProps(props, words, `${key}:do`)}
        list={option.do}
        lead={t("story.change.leadOption")}
        asking={asking === "change"}
        onAsking={(on) => setAsking(on ? "change" : null)}
        onList={(list, before, merge) =>
          edit([...before, changesOp(story, { node: id, way: option.id }, list)], merge ? { merge } : undefined)
        }
      />
      {later.length > 0 && (
        <div className="ps-field" data-testid={`later-${option.id}`}>
          <p className="ps-label">{t("story.memory.laterAt")}</p>
          <Places story={story} words={words} places={later} empty="" onGoTo={props.select} />
        </div>
      )}
      {notice && <Shown>{t("story.rule.notice", { text: notice })}</Shown>}
      {!readOnly && (
        <div className="ps-rule-adds">
          {!option.if && asking !== "rule" && (
            <AddButton
              disabled={open === null}
              title={open === null ? t("story.cond.needOpen") : undefined}
              onClick={() => setAsking("rule")}
            >
              {t("story.cond.add")}
            </AddButton>
          )}
          {!option.do?.length && asking !== "change" && <AddButton onClick={() => setAsking("change")}>{t("story.change.add")}</AddButton>}
        </div>
      )}
    </>
  );
}

/** What a scene or running out of time does to what the story remembers. */
function Consequences({
  id,
  way,
  list,
  lead,
  ...props
}: InspectorProps & { id: string; way?: string; list: readonly Change[] | undefined; lead: string }) {
  const words = useWords(props);
  const { t } = words;
  const { story, readOnly, edit } = props;
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ChangesEditor
        {...ruleProps(props, words, `${id}:${way ?? ""}:do`)}
        list={list}
        lead={lead}
        asking={asking}
        onAsking={setAsking}
        onList={(next, before, merge) =>
          edit([...before, changesOp(story, way === undefined ? { node: id } : { node: id, way }, next)], merge ? { merge } : undefined)
        }
      />
      {!readOnly && !list?.length && !asking && (
        <div className="ps-rule-adds">
          <AddButton onClick={() => setAsking(true)}>{t("story.change.add")}</AddButton>
        </div>
      )}
    </>
  );
}

function ChoiceInspector(props: InspectorProps & { id: string; node: ChoiceNode; nameRef: React.Ref<HTMLInputElement> }) {
  const t = useT();
  const { story, id, node, readOnly, edit, seal, titleOf } = props;
  const rejoin = rejoinPoint(story, id);
  const weight = weightText(story, props.weightOf(id), { t, title: titleOf });
  const timer = node.timer ?? null;
  const timing = choiceTiming(story, id);
  const shownTimer = timer ?? 10;
  const text = { story, readOnly, edit, seal, node: id };
  /** Which option doing nothing takes; with a time-out path it takes none. */
  const defaults = !node.timeout && (timer !== null || node.default !== undefined);
  const labels = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (props.asks?.startsWith("label:"))
      labels.current?.querySelector<HTMLInputElement>(`input[data-option="${props.asks.slice(6)}"]`)?.focus();
  }, [props.asks]);
  const [placing, setPlacing] = useState(false);
  return (
    <>
      <NodeText
        {...text}
        field="prompt"
        value={node.prompt}
        label={t("story.choice.question")}
        placeholder={t("story.inspector.promptPlaceholder")}
        multiline
        inputRef={props.nameRef}
      />
      {placing && (
        <PlaceOptions
          projectId={props.projectId}
          story={story}
          id={id}
          node={node}
          scenes={props.scenes}
          media={props.media}
          edit={(ops) => edit(ops)}
          onClose={() => setPlacing(false)}
        />
      )}
      <div className="ps-inspector-fields">
        <Field label={t("story.inspector.options")} hint={defaults ? t("story.inspector.optionsHint") : undefined}>
          <div className="ps-options" ref={labels}>
            {node.options.map((option, index) => {
              const isDefault = node.default === option.id;
              const label = plain(story, option.label);
              return (
                <div key={`${option.id}:${index}`} className="ps-way">
                  <div className={`ps-option-row${isDefault ? " is-default" : ""}`}>
                    {defaults && (
                      <label
                        className={`ps-radio${isDefault ? " is-checked" : ""}`}
                        title={isDefault ? t("story.inspector.isDefault") : t("story.inspector.makeDefault")}
                      >
                        <input
                          type="radio"
                          name={`default-${id}`}
                          checked={isDefault}
                          disabled={readOnly || option.if !== undefined}
                          aria-label={`${t("story.inspector.makeDefault")} ${optionLetter(story, id, option.id)}`}
                          onChange={() => edit([{ op: "setDefault", node: id, option: option.id }])}
                        />
                        <span className="ps-radio-dot" aria-hidden="true" />
                      </label>
                    )}
                    <span className="ps-letter">{optionLetter(story, id, option.id)}</span>
                    <input
                      className="ps-input ps-option-input"
                      data-option={option.id}
                      value={label}
                      placeholder={t("story.inspector.optionPlaceholder")}
                      aria-label={`${t("story.inspector.optionPlaceholder")} ${optionLetter(story, id, option.id)}`}
                      title={label}
                      disabled={readOnly}
                      onChange={(event) =>
                        edit(
                          [
                            {
                              op: "setField",
                              node: id,
                              option: option.id,
                              field: "label",
                              value: reworded(story, option.label, event.target.value) ?? "",
                            },
                          ],
                          {
                            merge: `${id}:${option.id}:label`,
                          },
                        )
                      }
                      onBlur={seal}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === "Escape") (event.target as HTMLInputElement).blur();
                      }}
                    />
                    <LeadTo
                      {...{ story, readOnly, titleOf }}
                      node={id}
                      handle={optionHandle(option.id)}
                      now={option.to}
                      onNew={props.onNew}
                      onLead={props.onLead}
                      onGo={props.onGo}
                    />
                    {!readOnly && index > 0 && (
                      <TooltipButton
                        type="button"
                        className="ps-icon-button"
                        label={t("story.inspector.moveUp")}
                        onClick={() => edit(moveOptionOps(story, id, option.id, -1))}
                      >
                        <ArrowUp size={13} />
                      </TooltipButton>
                    )}
                    {!readOnly && node.options.length > 1 && (
                      <TooltipButton
                        type="button"
                        className="ps-icon-button"
                        label={t("story.inspector.removeOption")}
                        onClick={() => props.removeOption(id, option.id)}
                      >
                        <X size={13} />
                      </TooltipButton>
                    )}
                  </div>
                  <OptionRules {...props} option={option} />
                </div>
              );
            })}
            {!readOnly && (
              <button
                type="button"
                className="ps-add-row"
                disabled={!canAddOption(story, id)}
                title={node.options.length >= LIMITS.options ? t("story.inspector.optionsFull") : undefined}
                onClick={() => edit([{ op: "addOption", node: id, label: t("story.new.option") }])}
              >
                <Plus size={13} />
                {node.options.length >= LIMITS.options ? t("story.inspector.optionsFull") : t("story.inspector.addOption")}
              </button>
            )}
          </div>
          {weight && (
            <p className="ps-hint" data-testid="story-weight">
              {weight}
            </p>
          )}
        </Field>
        {!readOnly && (
          <button type="button" className="ps-small-button ps-spot-open" data-testid="story-place-open" onClick={() => setPlacing(true)}>
            <Image size={13} />
            {t(node.options.some((option) => option.place) ? "story.place.change" : "story.place.open")}
          </button>
        )}
        {node.timeout && (
          <Field label={t("story.inspector.timeout")}>
            <div className="ps-way">
              <div className="ps-option-row ps-way-row">
                <span className="ps-way-label">{t("story.rule.timeUp")}</span>
                <LinkChip {...props} name={TIMEOUT} to={node.timeout.to} />
              </div>
              <Consequences {...props} way={TIMEOUT} list={node.timeout.do} lead={t("story.change.leadTimeout")} />
              {!readOnly && (
                <button type="button" className="ps-text-button" onClick={() => edit(tooLateOps(story, id, false))}>
                  {t("story.place.lateGone")}
                </button>
              )}
            </div>
          </Field>
        )}
        <Field label={t("story.inspector.timer")} hint={timer === null ? t("story.inspector.noTimer") : undefined}>
          <Segmented
            label={t("story.inspector.timer")}
            value={timer}
            disabled={readOnly}
            options={[...new Set([...TIMER_SECONDS, ...(timer === null ? [] : [timer])])]
              .sort((a, b) => a - b)
              .map((value) => ({ value, label: t("story.inspector.seconds", { count: value }) }))}
            onChange={(value) => edit([{ op: "setField", node: id, field: "timer", value }])}
          />
          {timer !== null && !node.timeout && !readOnly && (
            <button
              type="button"
              className="ps-add-row ps-late"
              data-testid="story-too-late"
              onClick={() => edit(tooLateOps(story, id, true))}
            >
              <Plus size={13} />
              {t("story.place.late")}
            </button>
          )}
        </Field>
        {timer !== null && scenesBefore(story, id).length > 0 && (
          <Field
            label={t("story.inspector.timing")}
            hint={t(
              timing === null
                ? "story.inspector.timing.mixed"
                : timing === "end"
                ? "story.inspector.timing.holdHint"
                : "story.inspector.timing.tailHint",
              { count: shownTimer },
            )}
          >
            <Segmented
              label={t("story.inspector.timing")}
              value={timing}
              disabled={readOnly}
              options={[
                { value: "tail", label: t("story.inspector.timing.tail") },
                { value: "end", label: t("story.inspector.timing.hold") },
              ]}
              onChange={(value) => edit(choiceTimingOps(story, id, value))}
            />
          </Field>
        )}
        <NodeText {...text} field="title" value={node.title} label={t("story.inspector.name")} required />
        {rejoin && (
          <Field label={rejoin.count === 2 ? t("story.inspector.rejoin.two") : t("story.inspector.rejoin.many", { count: rejoin.count })}>
            <button type="button" className="ps-readonly-field" onClick={() => props.select(rejoin.node)}>
              <span>{titleOf(rejoin.node)}</span>
            </button>
          </Field>
        )}
      </div>
    </>
  );
}

/** The settings of a scene: its name, what it changes, where it leads. Its lines, pictures, voices and music stand inside it and nowhere twice. */
function SceneInspector(props: InspectorProps & { id: string; node: SceneNode; nameRef: React.Ref<HTMLInputElement> }) {
  const t = useT();
  const { story, id, node, readOnly, edit, seal, titleOf } = props;
  const next = node.next !== undefined && Object.hasOwn(story.nodes, node.next) ? node.next : null;
  return (
    <div className="ps-inspector-fields">
      <NodeText
        {...{ story, readOnly, edit, seal, node: id }}
        field="title"
        value={node.title}
        label={t("story.inspector.name")}
        inputRef={props.nameRef}
        required
      />
      <Field label={t("story.change.sceneLabel")} hint={node.do?.length ? t("story.change.sceneHint") : undefined}>
        <Consequences {...props} list={node.do} lead={t("story.change.leadScene")} />
        {readOnly && !node.do?.length && <Shown>—</Shown>}
      </Field>
      <Field label={t("story.inspector.next")}>
        <div className="ps-next-row">
          {next ? (
            <>
              <NodeChip story={story} id={next} titleOf={titleOf} onClick={() => props.select(next)} />
              {!readOnly && (
                <button type="button" className="ps-text-button" onClick={() => edit([{ op: "disconnect", from: id }])}>
                  {t("story.inspector.unlink")}
                </button>
              )}
            </>
          ) : (
            <span className="ps-unlinked">
              {t("story.inspector.nextNone")}
              {!readOnly && !props.inside && (
                <button type="button" className="ps-text-button" onClick={() => props.startConnect(id)}>
                  {t("story.inspector.optionLink")}
                </button>
              )}
            </span>
          )}
        </div>
      </Field>
      <StartField {...props} />
    </div>
  );
}

function StartField({ story, id, readOnly, edit }: InspectorProps & { id: string }) {
  const t = useT();
  if (story.nodes[id]?.kind === "ending") return null;
  if (story.start === id) {
    return (
      <p className="ps-start-note">
        <Play size={11} fill="currentColor" />
        {t("story.inspector.isStart")}
      </p>
    );
  }
  if (readOnly) return null;
  return (
    <button type="button" className="ps-ghost-button" onClick={() => edit([{ op: "setField", field: "start", value: id }])}>
      <Play size={12} fill="currentColor" />
      {t("story.inspector.setStart")}
    </button>
  );
}

/** A setback goes back to the choice, so what an ending can have besides its words goes (undo brings it back). */
export function setbackOps(id: string, node: EndingNode, on: boolean): Op[] {
  const gone = on ? (["hidden", "continues", "next", "after", "remarks", "do"] as const).filter((field) => node[field] !== undefined) : [];
  return [
    ...gone.map((field): Op => ({ op: "setField", node: id, field, value: null })),
    { op: "setField", node: id, field: "setback", value: on || null },
  ];
}

function Switch(props: { title: string; hint: string; on: boolean; disabled: boolean; onChange(on: boolean): void }) {
  const id = useId();
  return (
    <div className="ps-field">
      <label className="ps-toggle-row" htmlFor={id}>
        <span>
          <span className="ps-toggle-title">{props.title}</span>
          <span className="ps-hint">{props.hint}</span>
        </span>
        <input
          id={id}
          type="checkbox"
          checked={props.on}
          disabled={props.disabled}
          onChange={(event) => props.onChange(event.target.checked)}
        />
        <span className="ps-switch" aria-hidden="true" />
      </label>
    </div>
  );
}

function EndingInspector(props: InspectorProps & { id: string; node: EndingNode; nameRef: React.Ref<HTMLInputElement> }) {
  const t = useT();
  const { story, id, node, readOnly, edit, seal } = props;
  const words = useWords(props);
  const speakers = props.making?.cast.flatMap((entry) => entry.who || []) ?? [];
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (props.asks !== "remarks") return;
    const field = body.current?.querySelector("[data-testid=story-remarks]");
    field?.scrollIntoView({ block: "center" });
    [...(field?.querySelectorAll("textarea") ?? [])].at(-1)?.focus({ preventScroll: true });
  }, [props.asks]);
  const after = node.after !== undefined && Object.hasOwn(story.nodes, node.after) ? node.after : null;
  return (
    <div className="ps-inspector-fields" ref={body}>
      <NodeText
        {...{ story, readOnly, edit, seal, node: id }}
        field="title"
        value={node.title}
        label={t("story.inspector.name")}
        inputRef={props.nameRef}
        required
      />
      <NodeText
        {...{ story, readOnly, edit, seal, node: id }}
        field="summary"
        value={node.summary}
        label={t("story.inspector.summary")}
        multiline
      />
      {!node.setback && <NextEpisode {...{ story, id, node, readOnly, edit, seal }} />}
      {!node.setback && (node.continues || node.do?.length) && (
        <Field label={t("story.change.sceneLabel")} hint={t("story.change.endingHint")}>
          <Consequences {...props} list={node.do} lead={t("story.change.leadEnding")} />
        </Field>
      )}
      {!node.setback && (
        <Switch
          title={t("story.inspector.hidden")}
          hint={t("story.inspector.hiddenHint")}
          on={node.hidden === true}
          disabled={readOnly}
          onChange={(on) => edit([{ op: "setField", node: id, field: "hidden", value: on || null }])}
        />
      )}
      <Switch
        title={t("story.inspector.setback")}
        hint={t("story.inspector.setbackHint")}
        on={node.setback === true}
        disabled={readOnly}
        onChange={(on) => edit(setbackOps(id, node, on))}
      />
      {!node.setback && <RemarksField {...{ story, id, node, readOnly, edit, seal }} words={words} speakers={speakers} />}
      {after ? (
        <Field label={t("story.inspector.after")}>
          <NodeChip story={story} id={after} titleOf={props.titleOf} onClick={() => props.select(after)} />
        </Field>
      ) : (
        !node.setback && !readOnly && <AddTalk {...{ story, id, readOnly, edit, seal }} speakers={speakers} onAdded={props.select} />
      )}
      {props.litCount > 0 && (
        <p className="ps-hint">
          <Route size={12} />
          {t("story.routes.litEnding", { count: props.litCount, title: props.titleOf(id) })}
        </p>
      )}
    </div>
  );
}

/** A branch: from the top, the first case that fits decides where the story goes. */
function BranchInspector(props: InspectorProps & { id: string; node: BranchNode; nameRef: React.Ref<HTMLInputElement> }) {
  const words = useWords(props);
  const { t } = words;
  const { story, id, node, readOnly, edit, seal } = props;
  /** The case that is being given a condition; `cases.length`: a new one. */
  const [asking, setAsking] = useState<number | null>(null);
  const rows = Array.from({ length: node.cases.length + (asking === node.cases.length ? 1 : 0) }, (_, index) => index);
  return (
    <div className="ps-inspector-fields">
      <NodeText
        {...{ story, readOnly, edit, seal, node: id }}
        field="title"
        value={node.title}
        label={t("story.inspector.name")}
        inputRef={props.nameRef}
      />
      <Field label={t("story.inspector.cases")} hint={t("story.inspector.casesHint")}>
        <div className="ps-options">
          {rows.map((index) => {
            const item = node.cases[index] as BranchNode["cases"][number] | undefined;
            return (
              <div key={index} className="ps-case">
                <span className="ps-letter">{index + 1}</span>
                <ConditionEditor
                  {...ruleProps(props, words, `${id}:case${index}`)}
                  rule={item?.if}
                  lead={t("story.cond.leadCase")}
                  tail={t("story.cond.tailCase")}
                  asking={asking === index}
                  onAsking={(on) => setAsking(on ? index : null)}
                  needed
                  onRule={(rule, before, merge) => edit([...before, ...caseOps(id, node, index, rule)], merge ? { merge } : undefined)}
                />
                {item && (
                  <div className="ps-case-foot">
                    <LinkChip {...props} name={String(index)} to={item.to} />
                    {!readOnly && index > 0 && (
                      <TooltipButton
                        type="button"
                        className="ps-icon-button"
                        label={t("story.inspector.moveUp")}
                        onClick={() => edit(moveCaseOps(id, node, index, -1))}
                      >
                        <ArrowUp size={13} />
                      </TooltipButton>
                    )}
                    {!readOnly && index < node.cases.length - 1 && (
                      <TooltipButton
                        type="button"
                        className="ps-icon-button is-down"
                        label={t("story.inspector.moveDown")}
                        onClick={() => edit(moveCaseOps(id, node, index, 1))}
                      >
                        <ArrowUp size={13} />
                      </TooltipButton>
                    )}
                    {!readOnly && (
                      <TooltipButton
                        type="button"
                        className="ps-icon-button"
                        label={t("story.inspector.removeCase")}
                        onClick={() => edit(caseOps(id, node, index, null))}
                      >
                        <Trash2 size={13} />
                      </TooltipButton>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!readOnly && asking !== node.cases.length && (
            <button type="button" className="ps-add-row" onClick={() => setAsking(node.cases.length)}>
              <Plus size={13} />
              {t("story.inspector.addCase")}
            </button>
          )}
          <div className="ps-option-row ps-way-row">
            <span className="ps-way-label">{t("story.inspector.casesElse")}</span>
            <LinkChip {...props} name="else" to={node.else} />
          </div>
        </div>
      </Field>
      <StartField {...props} />
    </div>
  );
}

/** An extension node: everything it says, shown only. */
function ExtensionInspector(props: InspectorProps & { id: string; node: ExtensionNode; nameRef: React.Ref<HTMLInputElement> }) {
  const t = useT();
  const { story, id, node, readOnly, edit, seal } = props;
  const fallback = plain(story, node.fallback.text);
  const talk = talkOf(node) !== null;
  return (
    <div className="ps-inspector-fields">
      <NodeText
        {...{ story, readOnly, edit, seal, node: id }}
        field="title"
        value={node.title}
        label={t("story.inspector.name")}
        inputRef={props.nameRef}
      />
      {talk ? (
        <TalkFields
          {...{ story, id, node, readOnly, edit, seal }}
          speakers={props.making?.cast.flatMap((entry) => entry.who || []) ?? []}
        />
      ) : (
        <p className="ps-hint">{t("story.inspector.extension", { kind: node.kind, version: node.version })}</p>
      )}
      <Field label={t("story.inspector.outcomes")}>
        <Outcomes {...props} />
      </Field>
      <Field label={t("story.inspector.fallback")}>
        <Shown>{fallback || t("story.inspector.fallbackClip")}</Shown>
        <Shown>{t("story.inspector.fallbackOutcome", { outcome: node.fallback.outcome })}</Shown>
      </Field>
      <StartField {...props} />
    </div>
  );
}

/** The floating card on the right: what the selected node is and every setting it has. */
export function StoryInspector(props: InspectorProps) {
  const t = useT();
  const nameRef = useRef<HTMLInputElement>(null);
  const { story, selection, readOnly } = props;
  useEffect(() => {
    if (!props.focusName) return;
    nameRef.current?.focus();
    nameRef.current?.select();
    props.onFocusName();
  }, [props.focusName]);
  if (selection.length > 1) {
    return (
      <aside className="cw-side-panel ps-panel ps-inspector" aria-label={t("story.inspector.label")}>
        <div className="ps-panel-head">
          <h2>{t("story.inspector.multi", { count: selection.length })}</h2>
          <TooltipButton type="button" className="cw-icon-button ps-panel-close" label={t("story.inspector.close")} onClick={props.close}>
            <X size={15} />
          </TooltipButton>
        </div>
        <p className="ps-hint">{t("story.inspector.multiHint")}</p>
        {!readOnly && (
          <button type="button" className="ps-ghost-button is-danger" onClick={() => props.remove(selection)}>
            <Trash2 size={13} />
            {t("story.inspector.delete")}
          </button>
        )}
      </aside>
    );
  }
  const id = selection[0];
  const node = story.nodes[id];
  if (!node) return null;
  const kind = viewKind(node);
  const Sign = SIGNS[kind];
  return (
    <aside className="cw-side-panel ps-panel ps-inspector" aria-label={t("story.inspector.label")} data-kind={kind}>
      <div className="ps-panel-head">
        <span
          className={`ps-badge${node.kind === "choice" ? " is-accent" : node.kind === "ending" ? " is-positive" : ""}`}
          title={t(KIND_KEYS[kind])}
        >
          <Sign size={11} />
        </span>
        <h2 title={props.titleOf(id)}>{props.titleOf(id)}</h2>
        <TooltipButton type="button" className="cw-icon-button ps-panel-close" label={t("story.inspector.close")} onClick={props.close}>
          <X size={15} />
        </TooltipButton>
      </div>
      <div className="ps-panel-body" key={id}>
        <StoryChanged story={story} id={id} was={props.was} onSeen={() => props.onSeen(id)} />
        {node.kind === "choice" && <ChoiceInspector key={id} {...props} id={id} node={node as ChoiceNode} nameRef={nameRef} />}
        {node.kind === "scene" && <SceneInspector key={id} {...props} id={id} node={node as SceneNode} nameRef={nameRef} />}
        {node.kind === "ending" && <EndingInspector {...props} id={id} node={node as EndingNode} nameRef={nameRef} />}
        {kind === "branch" && <BranchInspector key={id} {...props} id={id} node={node as BranchNode} nameRef={nameRef} />}
        {kind === "extension" && <ExtensionInspector {...props} id={id} node={node as ExtensionNode} nameRef={nameRef} />}
        {!readOnly && (
          <button type="button" className="ps-ghost-button is-danger ps-delete" onClick={() => props.remove([id])}>
            <Trash2 size={13} />
            {t("story.inspector.delete")}
          </button>
        )}
      </div>
    </aside>
  );
}
