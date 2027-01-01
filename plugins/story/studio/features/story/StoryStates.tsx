import { CircleAlert, History, RotateCw } from "lucide-react";
import { useT } from "./host.ts";

/** Loading: the page's own shapes in grey, so nothing jumps when the graph arrives. */
export function StorySkeleton() {
  const t = useT();
  return (
    <div className="ps-skeleton" role="status" aria-label={t("story.loading")}>
      <div className="ps-skeleton-rail" />
      <div className="ps-skeleton-graph">
        <i className="is-scene" />
        <i className="is-choice" />
        <i className="is-scene is-up" />
        <i className="is-scene is-down" />
        <i className="is-ending" />
      </div>
      <span className="ps-skeleton-label">{t("story.loading")}</span>
    </div>
  );
}

export function StoryError({ message, onRetry }: { message: string; onRetry(): void }) {
  const t = useT();
  return (
    <div className="ps-state-card" role="alert">
      <span className="ps-state-icon is-error">
        <CircleAlert size={22} />
      </span>
      <h2>{t("story.error.title")}</h2>
      <p>{message}</p>
      <button type="button" className="ps-primary-button" onClick={onRetry}>
        <RotateCw size={14} />
        {t("story.error.retry")}
      </button>
    </div>
  );
}

/** `older`: nothing is wrong with the file, this page or this Studio is only older than it. Then nobody is sent to the old versions, which would throw work away. */
export function StoryUnreadable({ older, onVersions }: { older: "page" | "studio" | null; onVersions(): void }) {
  const t = useT();
  if (older)
    return (
      <div className="ps-state-card" role="alert" data-testid="story-newer">
        <span className="ps-state-icon">
          <CircleAlert size={22} />
        </span>
        <h2>{t(older === "page" ? "story.newer.page" : "story.newer.studio")}</h2>
        <p>{t(older === "page" ? "story.newer.page.body" : "story.newer.studio.body")}</p>
        <button type="button" className="ps-primary-button" onClick={() => window.location.reload()}>
          <RotateCw size={14} />
          {t("story.newer.reload")}
        </button>
      </div>
    );
  return (
    <div className="ps-state-card" role="alert">
      <span className="ps-state-icon is-warning">
        <CircleAlert size={22} />
      </span>
      <h2>{t("story.unreadable.title")}</h2>
      <p>{t("story.unreadable.body")}</p>
      <button type="button" className="ps-primary-button" onClick={onVersions}>
        <History size={14} />
        {t("story.unreadable.open")}
      </button>
    </div>
  );
}
