/** Our document hook as it is, and the one that is open named for what stands beside the page (outline, pointing, cutting). */
import { useEffect } from "react";
import { useStoryDocument as ours, type StoryDocument } from "ours:document";
export type { LoadState, StoryDocument } from "ours:document";
export const shown: { doc: StoryDocument | null; id: string | null } = { doc: null, id: null };
export function useStoryDocument(projectId: string | null): StoryDocument {
  const doc = ours(projectId);
  shown.doc = doc;
  shown.id = projectId;
  useEffect(() => {
    shown.doc?.story && window.dispatchEvent(new Event("pominis:document"));
  }, [doc.story, doc.saveState]);
  // off the page it is nobody's any more: what is asked of it then would be lost
  useEffect(
    () => () => {
      shown.doc = null;
      window.dispatchEvent(new Event("pominis:document"));
    },
    [],
  );
  return doc;
}
