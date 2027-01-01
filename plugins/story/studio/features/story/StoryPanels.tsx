import type { Lack } from "./model/byHand.ts";
import type { ReactNode } from "react";
import { ArrowRight, Check, CircleAlert, CircleCheck, Link2, Play, X } from "lucide-react";
import { TooltipButton, useT } from "./host.ts";
import { checkText, type CheckItem, type StoryKey } from "./model/checks.ts";

export function PanelHead({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose(): void;
  children?: ReactNode;
}) {
  return (
    <div className="ps-panel-head">
      {children}
      <h2>{title}</h2>
      <TooltipButton type="button" className="cw-icon-button ps-panel-close" label={closeLabel} onClick={onClose}>
        <X size={15} />
      </TooltipButton>
    </div>
  );
}

export function ChecksPanel({
  items,
  undone,
  onUndone,
  onJoin,
  passed,
  readOnly,
  onClose,
  onGoTo,
  onFix,
  onRoute,
}: {
  items: CheckItem[];
  /** What is only not done yet (model/byHand.ts). */
  undone: readonly (Lack & { text: string })[];
  onUndone(one: Lack): void;
  onJoin(one: Lack): void;
  passed: StoryKey[];
  readOnly: boolean;
  onClose(): void;
  onGoTo(item: CheckItem): void;
  onFix(item: CheckItem): void;
  /** Plays a route nobody tried yet. */
  onRoute(key: string): void;
}) {
  const t = useT();
  const errors = items.filter((item) => item.level === "error");
  const warnings = items.filter((item) => item.level === "warning");
  const row = (item: CheckItem, index: number) => (
    <li key={item.id} className={`ps-check is-${item.level}`}>
      <span className="ps-check-mark" aria-hidden="true">
        {item.level === "error" ? index + 1 : <CircleAlert size={13} />}
      </span>
      <div className="ps-check-body">
        <p>{checkText(item, t)}</p>
        <div className="ps-check-actions">
          {item.node !== undefined && (
            <button type="button" className="ps-small-button" onClick={() => onGoTo(item)}>
              <ArrowRight size={12} />
              {t("story.checks.goTo")}
            </button>
          )}
          {item.route !== undefined && (
            <button type="button" className="ps-small-button" onClick={() => onRoute(item.route!)}>
              <Play size={12} fill="currentColor" />
              {t("story.checks.playRoute")}
            </button>
          )}
          {item.fix && item.fixLabel && !readOnly && (
            <button type="button" className="ps-small-button is-primary" onClick={() => onFix(item)}>
              {item.fix.kind === "connect" || item.fix.kind === "linkClip" ? <Link2 size={12} /> : <CircleCheck size={12} />}
              {t(item.fixLabel.key, item.fixLabel.params)}
            </button>
          )}
          {item.other && !readOnly && (
            <button type="button" className="ps-small-button" onClick={() => onFix({ ...item, fix: item.other!.fix })}>
              {t(item.other.label)}
            </button>
          )}
        </div>
      </div>
    </li>
  );
  return (
    <aside className="cw-side-panel ps-panel ps-checks" aria-label={t("story.checks.title")}>
      <PanelHead title={t("story.checks.title")} closeLabel={t("story.checks.close")} onClose={onClose} />
      <div className="ps-panel-body">
        {undone.length > 0 && (
          <section data-testid="undone">
            <h3>{t("story.lacks.heading")}</h3>
            <ul className="ps-check-list">
              {undone.map((one) => (
                <li key={`${one.node}:${one.key}`} className="ps-check is-undone">
                  <span className="ps-check-mark" aria-hidden="true">
                    ·
                  </span>
                  <div className="ps-check-body">
                    <p>{one.text}</p>
                    {one.node && (
                      <div className="ps-check-actions">
                        <button type="button" className="ps-small-button" onClick={() => onUndone(one)}>
                          <ArrowRight size={12} />
                          {t("story.checks.goTo")}
                        </button>
                        {!readOnly && (one.key === "story.lacks.next" || one.key === "story.lacks.way") && (
                          <button type="button" className="ps-small-button is-primary" onClick={() => onJoin(one)}>
                            <Link2 size={12} />
                            {t("story.checks.fix.connect")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="ps-hint">{t("story.lacks.note")}</p>
          </section>
        )}
        {errors.length > 0 && (
          <section>
            <h3>{t("story.checks.problemsHeading")}</h3>
            <ul className="ps-check-list">{errors.map(row)}</ul>
            <p className="ps-hint">{t("story.checks.note")}</p>
          </section>
        )}
        {warnings.length > 0 && (
          <section>
            <h3>{t("story.checks.questionsHeading")}</h3>
            <ul className="ps-check-list">{warnings.map(row)}</ul>
          </section>
        )}
        {!errors.length && !warnings.length && !undone.length && <p className="ps-hint">{t("story.checks.ahead")}</p>}
        {passed.length > 0 && (
          <section>
            <h3>{t("story.checks.passedHeading")}</h3>
            <ul className="ps-passed-list">
              {passed.map((key) => (
                <li key={key}>
                  <Check size={14} />
                  {t(key)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}
