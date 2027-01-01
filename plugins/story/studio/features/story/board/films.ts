/**
 * Clips let go on the board of a story, from this computer, out of the library or as a card of the canvas: on a scene of clips they go into it, on an
 * option or a line they are what comes there, and on the bare board of a story of clips they are a scene. What they become: ../model/takes.ts.
 */
import { isFilm, type Story } from "../core/index.ts";
import { takesClips, wayFor, wayInto } from "../model/takes.ts";

/** Where they go. */
export type FilmPlace =
  /** `instead`: in place of what it shows. */
  { scene: string; instead?: boolean } | { from: string; handle: string } | { at: { x: number; y: number } };
export interface Films {
  files: File[];
  /** Those the project has already. */ paths: string[];
}
const FILM = /\.(?:mp4|mov|m4v|webm|mkv|avi|mpe?g|mts|m2ts|wmv|flv)$/i;
export const isFilmFile = (file: File) => file.type.startsWith("video/") || (!file.type && FILM.test(file.name));

/** What the library gives along when something is dragged out of it (OpenFilm's lib/resource-drag.ts). */
const LIBRARY = "application/x-openfilm-resource";
export const fromLibrary = (transfer: DataTransfer) => transfer.types.includes(LIBRARY);
/** The project's own files that are let go out of the library, in the order of the list; null: something of another place, which the canvas fetches. */
export function libraryPaths(transfer: DataTransfer): string[] | null {
  const read = (type: string) => {
    try {
      return JSON.parse(transfer.getData(type) || "null") as unknown;
    } catch {
      return null;
    }
  };
  const all = [read(`${LIBRARY}-items`) ?? read(LIBRARY)].flat() as ({ path?: string; saved?: string; fromProject?: string } | null)[];
  return all.length && all.every((one) => one?.path && !one.saved && !one.fromProject) ? all.map((one) => one!.path!) : null;
}
/** What is let go when all of it is clips; null: it is something else, or something else is among it. */
export function filmsIn(transfer: DataTransfer): Films | null {
  if (fromLibrary(transfer)) {
    const paths = libraryPaths(transfer);
    return paths?.every((path) => isFilm(path)) ? { files: [], paths } : null;
  }
  const files = [...transfer.files];
  return files.length && files.every(isFilmFile) ? { files, paths: [] } : null;
}

/** What clips would go to at this place of the screen, and what lights up there; `skip`: the cards that are being carried. */
export function filmPlace(
  story: Story,
  { x, y }: { x: number; y: number },
  toBoard: (at: { x: number; y: number }) => { x: number; y: number },
  skip: (id: string) => boolean = () => false,
): { place: FilmPlace; element: HTMLElement | null } | null {
  for (const one of document.elementsFromPoint(x, y)) {
    const card = one.closest<HTMLElement>(".react-flow__node");
    const id = card?.dataset.id;
    if (card && id !== undefined) {
      if (skip(id)) continue;
      if (!Object.hasOwn(story.nodes, id)) return null;
      const whole = card.querySelector<HTMLElement>(".is-card");
      if (takesClips(story, id)) return { place: { scene: id }, element: whole };
      if (story.nodes[id].kind === "ending") {
        const into = wayInto(story, id);
        return into ? { place: into, element: whole } : { place: { at: toBoard({ x, y }) }, element: null };
      }
      const option = one.closest<HTMLElement>(".ps-option");
      const handle = option?.querySelector<HTMLElement>("[data-handleid]")?.dataset.handleid ?? wayFor(story, id);
      return handle ? { place: { from: id, handle }, element: option ?? whole } : null;
    }
    const wire = one.closest<HTMLElement>(".react-flow__edge");
    const [kind, from, handle] = wire?.dataset.id?.split(":") ?? [];
    if (wire && kind === "e" && from && handle) return { place: { from, handle }, element: wire };
    if (one.closest(".react-flow__pane")) return { place: { at: toBoard({ x, y }) }, element: null };
  }
  return null;
}
