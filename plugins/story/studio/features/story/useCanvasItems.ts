import { useEffect, useState } from "react";
import { creationClient, type ProjectSnapshot } from "./host.ts";
import { indexProject, type ProjectIndex } from "./model/clips.ts";

export interface CanvasItems {
  /** False until the workspace has loaded the project snapshot. */
  known: boolean;
  /** Lookups over the project's files as they are now, for model/clips.ts. Null until known. */
  index: ProjectIndex | null;
}

const EMPTY: CanvasItems = { known: false, index: null };

function read(snapshot: ProjectSnapshot | undefined): CanvasItems {
  if (!snapshot) return EMPTY;
  return { known: true, index: indexProject(snapshot) };
}

/** The files of the open project, read from the workspace's project client and kept current. */
export function useCanvasItems(projectId: string | null): CanvasItems {
  const [items, setItems] = useState<CanvasItems>(() => (projectId ? read(creationClient(projectId).snapshot) : EMPTY));
  useEffect(() => {
    if (!projectId) {
      setItems(EMPTY);
      return;
    }
    const client = creationClient(projectId);
    setItems(read(client.snapshot));
    return client.listen((snapshot) => setItems(read(snapshot)));
  }, [projectId]);
  return items;
}
