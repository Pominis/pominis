import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import type { EndingNode, ExtensionNode, Op, Story, Text } from "./core/index.ts";
import { useT } from "./host.ts";
import { ConditionEditor } from "./StoryRules.tsx";
import {
  addReplyOps,
  addTalkOps,
  canAddRemark,
  charactersOf,
  continuesOps,
  episodeId,
  remarkOps,
  removeReplyOps,
  replyOps,
  talkOf,
  talkTextOps,
} from "./model/ending.ts";
import type { RuleWords } from "./model/storyText.ts";
import { plain } from "./model/storyText.ts";

interface EditProps {
  story: Story;
  id: string;
  readOnly: boolean;
  edit(ops: Op[], options?: { merge?: string }): boolean;
  seal(): void;
}

/** A short text whose edits go straight into the story; one undo step per typing burst. */
function Line({
  value,
  label,
  placeholder,
  disabled,
  list,
  multiline,
  onText,
  onDone,
}: {
  value: string;
  label: string;
  placeholder?: string;
  disabled: boolean;
  /** Names to choose from. */ list?: readonly string[];
  multiline?: boolean;
  onText(value: string): void;
  onDone(): void;
}) {
  const id = useId();
  if (multiline)
    return (
      <textarea
        className="ps-input ps-textarea"
        rows={2}
        value={value}
        aria-label={label}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onText(event.target.value)}
        onBlur={onDone}
      />
    );
  return (
    <>
      <input
        className="ps-input"
        value={value}
        aria-label={label}
        placeholder={placeholder}
        disabled={disabled}
        list={list?.length ? id : undefined}
        onChange={(event) => onText(event.target.value)}
        onBlur={onDone}
      />
      {list && list.length > 0 && (
        <datalist id={id}>
          {list.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
    </>
  );
}

/** The story goes on in another episode, and in which. */
export function NextEpisode({ id, node, readOnly, edit }: EditProps & { node: EndingNode }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const typed = draft ?? node.next ?? "";
  const wrong = episodeId(typed) === null;
  return (
    <div className="ps-field">
      <label className="ps-check-line">
        <input
          type="checkbox"
          checked={node.continues === true}
          disabled={readOnly}
          onChange={(event) => edit(continuesOps(id, node, event.target.checked))}
        />
        {t("story.ending.continues")}
      </label>
      {node.continues && (
        <>
          <input
            className="ps-input"
            value={typed}
            disabled={readOnly}
            aria-label={t("story.ending.next")}
            aria-invalid={wrong}
            placeholder={t("story.ending.next")}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => {
              const next = episodeId(typed);
              if (next === null) return;
              if (next !== (node.next ?? "")) edit([{ op: "setField", node: id, field: "next", value: next || null }]);
              setDraft(null);
            }}
          />
          <p className={`ps-hint${wrong ? " is-warning" : ""}`}>{t(wrong ? "story.ending.nextWrong" : "story.ending.nextHint")}</p>
        </>
      )}
    </div>
  );
}

/** "You, in their eyes": who says what about the viewer, and when. */
export function RemarksField({
  story,
  id,
  node,
  readOnly,
  edit,
  seal,
  words,
  speakers,
}: EditProps & { node: EndingNode; words: RuleWords; speakers: readonly string[] }) {
  const t = useT();
  /** The remark that is being given a condition. */
  const [asking, setAsking] = useState<number | null>(null);
  const remarks = node.remarks ?? [];
  const names = charactersOf(story, speakers);
  return (
    <div className="ps-field" data-testid="story-remarks">
      <p className="ps-label">{t("story.player.remarks")}</p>
      {remarks.map((remark, index) => (
        <div key={index} className="ps-remark">
          <div className="ps-remark-head">
            <Line
              value={plain(story, remark.by)}
              label={t("story.ending.by")}
              placeholder={t("story.ending.by")}
              disabled={readOnly}
              list={names}
              onText={(by) => edit(remarkOps(story, id, index, { by }), { merge: `${id}:by${index}` })}
              onDone={seal}
            />
            {!readOnly && (
              <button
                type="button"
                className="cw-icon-button"
                aria-label={t("story.ending.removeRemark")}
                title={t("story.ending.removeRemark")}
                onClick={() => edit(remarkOps(story, id, index, null))}
              >
                <X size={13} />
              </button>
            )}
          </div>
          <Line
            value={plain(story, remark.text)}
            label={t("story.ending.says")}
            placeholder={t("story.ending.saysHint")}
            disabled={readOnly}
            multiline
            onText={(text) => edit(remarkOps(story, id, index, { text }), { merge: `${id}:says${index}` })}
            onDone={seal}
          />
          <ConditionEditor
            story={story}
            words={words}
            readOnly={readOnly}
            seal={seal}
            mergeKey={`${id}:remark${index}`}
            rule={remark.if}
            lead={t("story.ending.when")}
            tail=""
            asking={asking === index}
            onAsking={(on) => setAsking(on ? index : null)}
            onRule={(rule, before, merge) => edit([...before, ...remarkOps(story, id, index, { if: rule })], merge ? { merge } : undefined)}
          />
          {!readOnly && !remark.if && asking !== index && (
            <button type="button" className="ps-text-button" onClick={() => setAsking(index)}>
              {t("story.ending.addWhen")}
            </button>
          )}
        </div>
      ))}
      {!readOnly && canAddRemark(node) && !node.setback && (
        <button
          type="button"
          className="ps-add-row"
          onClick={() => edit(remarkOps(story, id, remarks.length, { by: names[remarks.length] ?? names[0] ?? "", text: "" }))}
        >
          <Plus size={13} />
          {t("story.ending.addRemark")}
        </button>
      )}
      <p className="ps-hint">{t("story.ending.remarksHint")}</p>
    </div>
  );
}

/** One quiet button on an ending without a talk. */
export function AddTalk({ story, id, edit, speakers, onAdded }: EditProps & { speakers: readonly string[]; onAdded(id: string): void }) {
  const t = useT();
  return (
    <button
      type="button"
      className="ps-add-row"
      onClick={() => {
        const made = addTalkOps(story, id, {
          character: charactersOf(story, speakers)[0] ?? t("story.ending.somebody"),
          message: t("story.ending.firstMessage"),
          reply: t("story.ending.firstReply"),
        });
        if (edit(made.ops)) onAdded(made.id);
      }}
    >
      <Plus size={13} />
      {t("story.ending.addTalk")}
    </button>
  );
}

/** The words of a talk: who writes, what, and up to three replies with their answers. */
export function TalkFields({
  story,
  id,
  node,
  readOnly,
  edit,
  seal,
  speakers,
}: EditProps & { node: ExtensionNode; speakers: readonly string[] }) {
  const t = useT();
  const talk = talkOf(node);
  if (!talk) return null;
  const words = (text: Text | undefined) => plain(story, text);
  return (
    <div className="ps-field ps-talk-fields" data-testid="story-talk">
      <p className="ps-label">{t("story.ending.talk")}</p>
      <Line
        value={words(talk.character)}
        label={t("story.ending.by")}
        placeholder={t("story.ending.by")}
        disabled={readOnly}
        list={charactersOf(story, speakers)}
        onText={(typed) => edit(talkTextOps(story, id, "character", typed), { merge: `${id}:character` })}
        onDone={seal}
      />
      <Line
        value={words(talk.message)}
        label={t("story.ending.message")}
        placeholder={t("story.ending.message")}
        disabled={readOnly}
        multiline
        onText={(typed) => edit(talkTextOps(story, id, "message", typed), { merge: `${id}:message` })}
        onDone={seal}
      />
      {talk.replies.map((reply, index) => (
        <div key={reply.id} className="ps-remark">
          <div className="ps-remark-head">
            <Line
              value={words(reply.label)}
              label={t("story.ending.reply", { n: index + 1 })}
              placeholder={t("story.ending.reply", { n: index + 1 })}
              disabled={readOnly}
              onText={(typed) => edit(replyOps(story, id, reply.id, "label", typed), { merge: `${id}:label:${reply.id}` })}
              onDone={seal}
            />
            {!readOnly && talk.replies.length > 1 && (
              <button
                type="button"
                className="cw-icon-button"
                aria-label={t("story.ending.removeReply")}
                title={t("story.ending.removeReply")}
                onClick={() => edit(removeReplyOps(story, id, reply.id))}
              >
                <X size={13} />
              </button>
            )}
          </div>
          <Line
            value={words(reply.answer)}
            label={t("story.ending.answer")}
            placeholder={t("story.ending.answer")}
            disabled={readOnly}
            onText={(typed) => edit(replyOps(story, id, reply.id, "answer", typed), { merge: `${id}:answer:${reply.id}` })}
            onDone={seal}
          />
        </div>
      ))}
      {!readOnly && talk.replies.length < 3 && (
        <button type="button" className="ps-add-row" onClick={() => edit(addReplyOps(story, id))}>
          <Plus size={13} />
          {t("story.ending.addReply")}
        </button>
      )}
    </div>
  );
}
