import type { Story } from "./core/index.ts";
import { useT } from "./host.ts";
import { cardChange, type Was } from "./model/changes.ts";

/** On the card of a scene, choice or ending the assistant has changed: its old and its new words, until somebody has looked. */
export function StoryChanged({ story, id, was, onSeen }: { story: Story; id: string; was: Was; onSeen(): void }) {
  const t = useT();
  const change = cardChange(story, id, was);
  if (!change) return null;
  return (
    <section className="ps-changed" aria-label={t("story.changed.title")} data-testid="story-changed">
      <p className="ps-label">
        {t(change.isNew ? "story.changed.new" : "story.changed.title")}
        <button type="button" className="ps-text-button" onClick={onSeen}>
          {t("story.changed.seen")}
        </button>
      </p>
      {change.texts.map(({ label, lines, skipped }, index) => (
        <div key={index} className="ps-changed-text">
          <small>{t(label)}</small>
          {lines.map(({ pieces }, line) => (
            <p key={line}>
              {pieces.map(({ kind, text }, at) =>
                kind === "same" ? text : kind === "old" ? <del key={at}>{text}</del> : <ins key={at}>{text}</ins>,
              )}
            </p>
          ))}
          {skipped && <small>{t("story.changed.rest")}</small>}
        </div>
      ))}
      {change.other && <p className="ps-hint">{t("story.changed.other")}</p>}
    </section>
  );
}
