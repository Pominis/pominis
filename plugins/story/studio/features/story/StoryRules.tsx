import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import {
  TIMEOUT,
  hasLoop,
  isExtension,
  type Change,
  type Condition,
  type Op,
  type Story,
  type Value,
  type Variable,
} from "./core/index.ts";
import { TooltipButton, useT } from "./host.ts";
import { Segmented } from "./StoryChrome.tsx";
import type { StoryKey } from "./model/checks.ts";
import {
  LIST_MAX,
  THING_KINDS,
  askable,
  canAddThing,
  firstChange,
  firstPart,
  newThing,
  readPart,
  replaced,
  ruleParts,
  thingName,
  thingOp,
  withParts,
  writePart,
  type Part,
  type RuleParts,
  type ThingKind,
} from "./model/memory.ts";
import { conditionText, valueText, type RuleWords } from "./model/storyText.ts";
import "./story-rules.css";

/**
 * Conditions and consequences as sentences made of small pickers: "Only if
 * [the ticket] [is still there]". Used under an option, in a scene's card and
 * for the cases of a branch. What can be shown and how it is written back:
 * model/memory.ts.
 */

const OPS = [
  [">=", "story.cond.op.atLeast"],
  ["<=", "story.cond.op.atMost"],
  ["==", "story.cond.op.equals"],
  ["!=", "story.cond.op.differs"],
  [">", "story.cond.op.above"],
  ["<", "story.cond.op.below"],
] as const;

export interface PickOption {
  value: string;
  text: string;
}

/** A small native picker in a sentence: keyboard, search by typing and screen readers come with it. */
export function Pick({
  label,
  value,
  options = [],
  groups = [],
  placeholder,
  disabled,
  onPick,
  focus,
}: {
  label: string;
  value: string;
  options?: PickOption[];
  groups?: Array<{ label: string; options: PickOption[] }>;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  disabled: boolean;
  onPick(value: string): void;
  /** Takes the focus when it appears. */
  focus?: boolean;
}) {
  const ref = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const list = (items: PickOption[]) =>
    items.map((item) => (
      <option key={item.value} value={item.value}>
        {item.text}
      </option>
    ));
  return (
    <span className="ps-pick">
      <select ref={ref} aria-label={label} value={value} disabled={disabled} onChange={(event) => onPick(event.target.value)}>
        {placeholder !== undefined && (
          <option value="" disabled hidden>
            {placeholder}
          </option>
        )}
        {list(options)}
        {groups.map(
          (group) =>
            group.options.length > 0 && (
              <optgroup key={group.label} label={group.label}>
                {list(group.options)}
              </optgroup>
            ),
        )}
      </select>
    </span>
  );
}

/** A whole number in a sentence. What is no number yet stays in the field and changes nothing. */
export function NumberPick({
  label,
  value,
  min,
  max,
  disabled,
  onNumber,
  onDone,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled: boolean;
  onNumber(value: number): void;
  onDone(): void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      className="ps-number"
      type="number"
      step={1}
      min={min}
      max={max}
      aria-label={label}
      disabled={disabled}
      value={typed ?? String(value)}
      onChange={(event) => {
        setTyped(event.target.value);
        const next = event.target.valueAsNumber;
        if (Number.isInteger(next) && next !== value && (min === undefined || next >= min) && (max === undefined || next <= max))
          onNumber(next);
      }}
      onBlur={() => {
        setTyped(null);
        onDone();
      }}
    />
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick(): void }) {
  return (
    <TooltipButton type="button" className="ps-icon-button" label={label} onClick={onClick}>
      <X size={12} />
    </TooltipButton>
  );
}

/** A quiet "+ ..." that starts a sentence. */
export function AddButton({
  children,
  disabled,
  title,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  title?: string;
  onClick(): void;
}) {
  return (
    <button type="button" className="ps-rule-add" disabled={disabled} title={title} onClick={onClick}>
      <Plus size={11} />
      {children}
    </button>
  );
}

export const KIND_TEXT = {
  bool: "story.thing.kind.bool",
  int: "story.thing.kind.int",
  enum: "story.thing.kind.enum",
} as const satisfies Record<ThingKind, StoryKey>;
const KIND_HINTS = {
  bool: "story.thing.kindHint.bool",
  int: "story.thing.kindHint.int",
  enum: "story.thing.kindHint.enum",
} as const satisfies Record<ThingKind, StoryKey>;

/** Something new to remember: what it is called and what kind it is; for a list also what it can be. */
export function ThingForm({ story, onAdd, onCancel }: { story: Story; onAdd(id: string, variable: Variable): void; onCancel(): void }) {
  const t = useT();
  const ids = useId();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ThingKind>("bool");
  const [values, setValues] = useState(["", ""]);
  const words = values.map((value) => value.trim()).filter(Boolean);
  const ready = name.trim() !== "" && (kind !== "enum" || (words.length > 1 && new Set(words).size === words.length));
  const add = () => {
    if (!ready) return;
    const { id, variable } = newThing(story, name.trim(), kind, words);
    onAdd(id, variable);
  };
  return (
    <form
      className="ps-thing-form"
      aria-label={t("story.memory.add")}
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <label className="ps-label" htmlFor={`${ids}-name`}>
        {t("story.thing.name")}
      </label>
      <input
        id={`${ids}-name`}
        className="ps-input"
        autoFocus
        maxLength={40}
        value={name}
        placeholder={t("story.thing.namePlaceholder")}
        onChange={(event) => setName(event.target.value)}
      />
      <Segmented
        label={t("story.thing.kind")}
        value={kind}
        disabled={false}
        options={THING_KINDS.map((value) => ({ value, label: t(KIND_TEXT[value]) }))}
        onChange={(value) => setKind(value)}
      />
      <p className="ps-hint">{t(KIND_HINTS[kind])}</p>
      {kind === "enum" && (
        <div className="ps-thing-values" role="group" aria-label={t("story.thing.values")}>
          <p className="ps-label">{t("story.thing.values")}</p>
          {values.map((value, index) => (
            <input
              key={index}
              className="ps-input"
              maxLength={40}
              value={value}
              aria-label={t("story.thing.value", { number: index + 1 })}
              placeholder={t(index ? "story.thing.valuePlaceholder2" : "story.thing.valuePlaceholder")}
              onChange={(event) => setValues(values.map((old, at) => (at === index ? event.target.value : old)))}
            />
          ))}
          {values.length < LIST_MAX && <AddButton onClick={() => setValues([...values, ""])}>{t("story.thing.addValue")}</AddButton>}
        </div>
      )}
      <div className="ps-thing-actions">
        <button type="submit" className="ps-small-button is-primary" disabled={!ready}>
          {t("story.thing.create")}
        </button>
        <button type="button" className="ps-small-button" onClick={onCancel}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}

/** The things a sentence can be about, and "something new". */
function things(story: Story): PickOption[] {
  return Object.keys(story.variables ?? {}).map((id) => ({ value: `m:${id}`, text: thingName(story, id) }));
}

const NEW = "new";

export interface RuleProps {
  story: Story;
  words: RuleWords;
  readOnly: boolean;
  /** Ends the typing merge of a field that lost focus. */
  seal(): void;
  /** Tells the fields of one sentence from all others while somebody types. */
  mergeKey: string;
}

// ---------------------------------------------------------------- conditions

/** The second half of the sentence: the ticket "is still there", trust "at least 3", the scene "was seen". */
function PartState({
  story,
  part,
  disabled,
  onPart,
  onNumber,
  seal,
  words,
}: {
  story: Story;
  part: Part;
  disabled: boolean;
  onPart(part: Part): void;
  onNumber(part: Part): void;
  seal(): void;
  words: RuleWords;
}) {
  const { t } = words;
  if (part.kind !== "thing") {
    const late = part.kind === "picked" && part.pick.endsWith(`.${TIMEOUT}`);
    const [yes, no] =
      part.kind === "seen"
        ? (["story.cond.seen", "story.cond.notSeen"] as const)
        : late
        ? (["story.cond.happened", "story.cond.notHappened"] as const)
        : (["story.cond.picked", "story.cond.notPicked"] as const);
    return (
      <Pick
        label={t("story.cond.state")}
        value={part.not ? "no" : "yes"}
        disabled={disabled}
        options={[
          { value: "yes", text: t(yes) },
          { value: "no", text: t(no) },
        ]}
        onPick={(value) => onPart({ ...part, not: value === "no" })}
      />
    );
  }
  const variable = story.variables![part.id];
  if (variable.type === "int") {
    return (
      <>
        <Pick
          label={t("story.cond.state")}
          value={part.is}
          disabled={disabled}
          options={OPS.map(([value, key]) => ({ value, text: t(key) }))}
          onPick={(is) => onPart({ ...part, is: is as typeof part.is })}
        />
        <NumberPick
          label={t("story.cond.number")}
          value={part.value as number}
          disabled={disabled}
          onNumber={(value) => onNumber({ ...part, value })}
          onDone={seal}
        />
      </>
    );
  }
  const values: Value[] = variable.type === "bool" ? [true, false] : variable.values!;
  const at = (value: Value, is: string) => `${is}${String(value)}`;
  const name = (value: Value) => valueText(story, part.id, value, t);
  return (
    <Pick
      label={t("story.cond.state")}
      value={at(part.value, part.is)}
      disabled={disabled}
      options={[
        ...values.map((value) => ({ value: at(value, "=="), text: name(value) })),
        // of two, "not the one" is the other
        ...(variable.type === "enum"
          ? values.map((value) => ({ value: at(value, "!="), text: t("story.cond.notValue", { value: name(value) }) }))
          : []),
      ]}
      onPick={(picked) =>
        onPart({ ...part, is: picked.slice(0, 2) as typeof part.is, value: values.find((value) => String(value) === picked.slice(2))! })
      }
    />
  );
}

const subjectOf = (part: Part): string =>
  part.kind === "thing" ? `m:${part.id}` : part.kind === "seen" ? `s:${part.node}` : `p:${part.pick}`;

/** What a condition can be about: things remembered, scenes seen, options picked. */
function SubjectPick({
  story,
  words,
  value,
  disabled,
  onPick,
  focus,
}: {
  story: Story;
  words: RuleWords;
  value: string;
  disabled: boolean;
  onPick(subject: string): void;
  focus?: boolean;
}) {
  const { t, title, label } = words;
  const { scenes, picks } = askable(story);
  const pickText = (node: string, way: string) =>
    way === TIMEOUT
      ? t("story.cond.late", { title: title(node) })
      : t("story.cond.option", { label: isExtension(story.nodes[node]) ? way : label(node, way), title: title(node) });
  const groups = [
    {
      label: t("story.memory.title"),
      options: [...things(story), ...(canAddThing(story) ? [{ value: NEW, text: t("story.cond.new") }] : [])],
    },
    {
      label: t("story.cond.scenes"),
      options: scenes.map((id) => ({ value: `s:${id}`, text: t("story.cond.scene", { title: title(id) }) })),
    },
    {
      label: t("story.cond.picks"),
      options: picks.flatMap(({ node, ways }) => ways.map((way) => ({ value: `p:${node}.${way}`, text: pickText(node, way) }))),
    },
  ];
  // a rule may ask for a node that is no scene, or for something that is gone: it is shown as it stands
  if (value && !groups.some((group) => group.options.some((item) => item.value === value))) {
    groups[value.startsWith("p:") ? 2 : 1].options.unshift({
      value,
      text: t("story.cond.scene", { title: title(value.slice(2).split(".")[0]) }),
    });
  }
  return (
    <Pick
      label={t("story.cond.subject")}
      value={value}
      placeholder={t("story.cond.choose")}
      groups={groups}
      disabled={disabled}
      onPick={onPick}
      focus={focus}
    />
  );
}

function startOf(story: Story, subject: string): Part {
  const id = subject.slice(2);
  if (subject.startsWith("m:")) return firstPart(id, story.variables![id]);
  return subject.startsWith("s:") ? { kind: "seen", node: id, not: false } : { kind: "picked", pick: id, not: false };
}

export interface ConditionProps extends RuleProps {
  rule: Condition | undefined;
  /** The words around the pickers: "Only if" ... "can it be picked". */
  lead: string;
  tail?: ReactNode;
  /** A condition is asked for although there is none yet (the first picker is open and empty). */
  asking: boolean;
  onAsking(open: boolean): void;
  /** Null: no condition any more. `before`: what has to happen first (a new thing to remember). */
  onRule(rule: Condition | null, before: Op[], merge?: string): void;
  /** The last part cannot be taken away here (a case of a branch goes with it). */
  needed?: boolean;
  /** Under the sentence, while there is a condition. */
  children?: ReactNode;
}

/** One condition as a sentence, or as several joined by "all of" / "any of". */
export function ConditionEditor({
  story,
  words,
  readOnly,
  seal,
  mergeKey,
  rule,
  lead,
  tail,
  asking,
  onAsking,
  onRule,
  needed = false,
  children,
}: ConditionProps) {
  const { t } = words;
  /** The place of a part that is about to be about something new; `parts.length`: one more part. */
  const [naming, setNaming] = useState<number | null>(null);
  const found = ruleParts(rule);
  if (!found || (readOnly && rule)) {
    return (
      <div className="ps-rule" data-complex={found ? undefined : "true"}>
        <p>
          {lead} <b>{conditionText(story, rule!, words)}</b> {tail}
        </p>
        {!found && !readOnly && <p className="ps-hint">{t("story.cond.complex")}</p>}
        {children}
      </div>
    );
  }
  const { how, parts } = found;
  if (!parts.length && !asking) return null;
  const write = (next: RuleParts, before: Op[] = [], merge?: string) => onRule(withParts(rule, next), before, merge);
  const put = (index: number, part: Part, before: Op[] = [], merge?: string) => {
    const next = [...parts];
    next[index] = writePart(part, parts[index]);
    write({ how, parts: next }, before, merge);
    if (index === parts.length) onAsking(false);
  };
  const choose = (index: number, subject: string) => {
    if (subject === NEW) setNaming(index);
    else put(index, startOf(story, subject));
  };
  const drop = (index: number) => {
    if (index === parts.length) onAsking(false);
    else write({ how, parts: parts.filter((_, at) => at !== index) });
    setNaming(null);
  };
  const many = parts.length + (asking ? 1 : 0) > 1;
  const cross = (index: number) =>
    !readOnly &&
    !(needed && parts.length === 1 && index === 0) && <RemoveButton label={t("story.cond.remove")} onClick={() => drop(index)} />;
  const line = (index: number) => {
    const part = parts[index] ? readPart(parts[index]) : null;
    return (
      <span className="ps-rule-part" key={index}>
        <SubjectPick
          story={story}
          words={words}
          value={part ? subjectOf(part) : ""}
          disabled={readOnly}
          onPick={(subject) => choose(index, subject)}
          focus={!part}
        />
        {part && (
          <PartState
            story={story}
            words={words}
            part={part}
            disabled={readOnly}
            seal={seal}
            onPart={(next) => put(index, next)}
            onNumber={(next) => put(index, next, [], `${mergeKey}:${index}`)}
          />
        )}
        {many && cross(index)}
      </span>
    );
  };
  const rows = Array.from({ length: parts.length + (asking ? 1 : 0) }, (_, index) => index);
  return (
    <div className="ps-rule">
      <div className="ps-rule-line">
        <span>{lead}</span>
        {many ? (
          <Pick
            label={t("story.cond.how")}
            value={how}
            disabled={readOnly || parts.length < 2}
            options={[
              { value: "all", text: t("story.cond.all") },
              { value: "any", text: t("story.cond.any") },
            ]}
            onPick={(value) => write({ how: value as "all" | "any", parts })}
          />
        ) : (
          line(0)
        )}
        {tail !== undefined && <span>{tail}</span>}
        {!many && cross(0)}
      </div>
      {many && <div className="ps-rule-parts">{rows.map(line)}</div>}
      {naming !== null && (
        <ThingForm
          story={story}
          onCancel={() => setNaming(null)}
          onAdd={(id, variable) => {
            setNaming(null);
            put(naming, firstPart(id, variable), [thingOp(id, variable)]);
          }}
        />
      )}
      {!asking && parts.length > 0 && <AddButton onClick={() => onAsking(true)}>{t("story.cond.addMore")}</AddButton>}
      {parts.length > 0 && children}
    </div>
  );
}

// ---------------------------------------------------------------- consequences

export interface ChangesProps extends RuleProps {
  list: readonly Change[] | undefined;
  /** "After the pick", "When this scene begins". */
  lead: string;
  asking: boolean;
  onAsking(open: boolean): void;
  onList(list: Change[] | null, before: Op[], merge?: string): void;
}

/** What the story takes down at one place: "After the pick, [the ticket] [is gone]". */
export function ChangesEditor({ story, words, readOnly, seal, mergeKey, list = [], lead, asking, onAsking, onList }: ChangesProps) {
  const { t } = words;
  const [naming, setNaming] = useState<number | null>(null);
  if (!list.length && !asking) return null;
  const put = (index: number, change: Change, before: Op[] = [], merge?: string) => {
    const next = [...list];
    next[index] = list[index] ? replaced(list[index], change) : change;
    onList(next, before, merge);
    if (index === list.length) onAsking(false);
  };
  const choose = (index: number, subject: string) => {
    if (subject === NEW) setNaming(index);
    else put(index, firstChange(subject.slice(2), story.variables![subject.slice(2)]));
  };
  const drop = (index: number) => {
    if (index === list.length) onAsking(false);
    else onList(list.length > 1 ? list.filter((_, at) => at !== index) : null, []);
    setNaming(null);
  };
  /** Doing it once or every time only differs where the story can come by again. */
  const again = hasLoop(story);
  const rows = Array.from({ length: list.length + (asking ? 1 : 0) }, (_, index) => index);
  return (
    <div className="ps-rule">
      {rows.map((index) => {
        const change = list[index] as Change | undefined;
        const id = change ? (change.set ?? change.add)! : null;
        return (
          <div className="ps-rule-line" key={index}>
            {index === 0 ? <span>{lead}</span> : <span>{t("story.change.and")}</span>}
            <Pick
              label={t("story.change.subject")}
              value={id === null ? "" : `m:${id}`}
              placeholder={t("story.cond.choose")}
              options={[...things(story), ...(canAddThing(story) ? [{ value: NEW, text: t("story.cond.new") }] : [])]}
              disabled={readOnly}
              onPick={(subject) => choose(index, subject)}
              focus={!change}
            />
            {change && id !== null && (
              <ChangeState
                story={story}
                id={id}
                change={change}
                disabled={readOnly}
                words={words}
                seal={seal}
                onChange={(next, typing) => put(index, next, [], typing ? `${mergeKey}:${index}` : undefined)}
              />
            )}
            {change && (change.once || again) && (
              <Pick
                label={t("story.change.howOften")}
                value={change.once ? "once" : "always"}
                disabled={readOnly}
                options={[
                  { value: "always", text: t("story.change.always") },
                  { value: "once", text: t("story.change.once") },
                ]}
                onPick={(value) => {
                  const { once: _old, ...rest } = change;
                  onList(
                    list.map((item, at) => (at === index ? (value === "once" ? { ...rest, once: true } : rest) : item)),
                    [],
                  );
                }}
              />
            )}
            {!readOnly && <RemoveButton label={t("story.change.remove")} onClick={() => drop(index)} />}
          </div>
        );
      })}
      {naming !== null && (
        <ThingForm
          story={story}
          onCancel={() => setNaming(null)}
          onAdd={(id, variable) => {
            setNaming(null);
            put(naming, firstChange(id, variable), [thingOp(id, variable)]);
          }}
        />
      )}
      {!asking && !readOnly && list.length > 0 && <AddButton onClick={() => onAsking(true)}>{t("story.change.addMore")}</AddButton>}
    </div>
  );
}

function ChangeState({
  story,
  id,
  change,
  disabled,
  words,
  seal,
  onChange,
}: {
  story: Story;
  id: string;
  change: Change;
  disabled: boolean;
  words: RuleWords;
  seal(): void;
  onChange(change: Change, typing?: boolean): void;
}) {
  const { t } = words;
  const variable = story.variables![id];
  if (variable.type === "int") {
    const how = change.set !== undefined ? "set" : change.by! < 0 ? "minus" : "plus";
    const amount = change.set !== undefined ? (change.to as number) : Math.abs(change.by!);
    const make = (next: string, n: number): Change => (next === "set" ? { set: id, to: n } : { add: id, by: next === "minus" ? -n : n });
    return (
      <>
        <Pick
          label={t("story.change.how")}
          value={how}
          disabled={disabled}
          options={[
            { value: "plus", text: t("story.change.plus") },
            { value: "minus", text: t("story.change.minus") },
            { value: "set", text: t("story.change.set") },
          ]}
          onPick={(next) =>
            onChange(make(next, next === "set" ? Math.max(variable.min!, Math.min(variable.max!, amount)) : Math.abs(amount) || 1))
          }
        />
        <NumberPick
          label={t("story.cond.number")}
          value={amount}
          min={how === "set" ? variable.min : 1}
          max={how === "set" ? variable.max : undefined}
          disabled={disabled}
          onNumber={(n) => onChange(make(how, n), true)}
          onDone={seal}
        />
      </>
    );
  }
  const values: Value[] = variable.type === "bool" ? [true, false] : variable.values!;
  return (
    <Pick
      label={t("story.change.how")}
      value={String(change.to)}
      disabled={disabled}
      options={values.map((value) => ({
        value: String(value),
        text: t("story.change.becomes", { value: valueText(story, id, value, t) }),
      }))}
      onPick={(picked) => onChange({ set: id, to: values.find((value) => String(value) === picked)! })}
    />
  );
}
