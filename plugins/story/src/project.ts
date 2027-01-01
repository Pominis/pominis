/** What the page knows of a project's own media files (host.ts makes it): each stands for a thing on the canvas the page was first made for. */
export interface Asset {
  /** Its address in the project. */ id: string;
  kind: "image" | "video" | "audio";
  name: string;
  metadata: { durationSeconds: number | null; width: number | null; height: number | null };
  /** When it was written last. */ version?: number;
}
/**
 * The address of a file as it is now (`version`). A page keeps a picture it has read for as long as it is open: one that was read while it was still being
 * written, or that is drawn again under its name, would stay black, or the old one, until the page is loaded anew.
 */
export const asNow = (address: string, version?: number) => (version === undefined ? address : `${address}?v=${version}`);
export interface CanvasItem {
  id: string;
  kind: Asset["kind"];
  title: string;
  position: { x: number; y: number };
  height: number;
  /** Null: it is planned and not drawn yet. */ asset: string | null;
}
export interface ProjectSnapshot {
  project: { id: string };
  /** Changes when a file comes or goes. */ eventCursor: number;
  canvasItems: CanvasItem[];
  assets: Asset[];
}
export const creationPath = (id: string) => `/creation/projects/${id}`;
