/** What the page asks the server about a story (../../../server.mjs, and pominis/money/routes.mjs for what is made). Errors keep the server's `code`. */
import { openStory, type Op, type Story } from "./core/index.ts";
import { ApiError, json, request } from "./host.ts";
import { RevisionConflict, type ServerState, type SyncTransport } from "./model/sync.ts";
import type { Was } from "./model/changes.ts";
import type { Making } from "./model/make.ts";

export type StorageStatus = "none" | "ok" | "missing" | "corrupt" | "invalid";

export interface StoryReport {
  revision: number;
  /** ServerState's (model/sync.ts). */ elsewhere?: number;
  savedAt: string | null;
  savedBy: "ui" | "cli" | "agent" | null;
  story: unknown;
  /** `newer`: the server cannot read the story because it was saved by a newer Studio; `page`: the server can, only this page is too old for it. */
  storage: {
    status: StorageStatus;
    reason?: string;
    fallbackRevision?: number | null;
    issues?: unknown[];
    newer?: boolean;
    page?: boolean;
  };
  clips: "unknown" | "known";
  assistantTurn?: AssistantTurn | null;
}

/** What the assistant's last turn changed, while it is still so: what the cards said before. */
export interface AssistantTurn {
  turn: string;
  was: Was;
}

export interface StoryState extends ServerState {
  storage: StoryReport["storage"];
  clipsKnown: boolean;
}

export async function readAssistantTurn(projectId: string, signal?: AbortSignal): Promise<AssistantTurn | null> {
  return (await sharedReport(projectId, signal)).assistantTurn ?? null;
}

const path = (projectId: string, suffix = "") => `/creation/projects/${encodeURIComponent(projectId)}/story${suffix}`;

/** The server's document is validated again here; what the server can read and this page cannot was written after this page was built. */
function toState(report: StoryReport): StoryState {
  let story: Story | null = null;
  let storage = report.storage;
  if (report.story !== null && report.story !== undefined) {
    const opened = openStory(report.story);
    if (opened.ok) story = opened.story;
    else storage = { status: "invalid", issues: opened.findings, page: true };
  }
  return { revision: report.revision, elsewhere: report.elsewhere, story, storage, clipsKnown: report.clips === "known" };
}

function rethrow(error: unknown): never {
  if (error instanceof ApiError && error.status === 409 && error.code === "revision_conflict") throw new RevisionConflict();
  throw error;
}

export async function readStory(projectId: string, signal?: AbortSignal): Promise<StoryState> {
  return toState(await request<StoryReport>(path(projectId), { signal }));
}

const reading = new Map<string, Promise<StoryReport>>();
/** While a page opens, several of its parts ask for the same report at the same moment: one answer for all who ask while it is on its way. A write ends that: who asks after it began gets an answer of their own. */
function sharedReport(projectId: string, signal?: AbortSignal): Promise<StoryReport> {
  let report = reading.get(projectId);
  if (!report) {
    const own = request<StoryReport>(path(projectId)).finally(() => reading.get(projectId) === own && reading.delete(projectId));
    reading.set(projectId, (report = own));
  }
  // who no longer wants it lets go, and takes it from nobody else
  return signal
    ? Promise.race([
        report,
        new Promise<never>((_, leave) =>
          signal.aborted ? leave(signal.reason) : signal.addEventListener("abort", () => leave(signal.reason), { once: true }),
        ),
      ])
    : report;
}

/** Sends a change of the story. */
function write<T extends StoryReport>(projectId: string, what: string, body: unknown): Promise<T> {
  reading.delete(projectId);
  return request<T>(path(projectId, what), json("POST", body)).finally(() => reading.delete(projectId));
}

/** The story as it is, for a page that opens or looks whether something changed; not for one whose change was just refused. */
export const lookAtStory = async (projectId: string, signal?: AbortSignal): Promise<StoryState> =>
  toState(await sharedReport(projectId, signal));

export async function applyStory(projectId: string, expectedRevision: number, operations: Op[]): Promise<StoryState> {
  try {
    return toState(await write(projectId, "/apply", { expectedRevision, operations, savedBy: "ui" }));
  } catch (error) {
    rethrow(error);
  }
}

export function storyTransport(projectId: string): SyncTransport {
  return {
    apply: (expectedRevision, ops) => applyStory(projectId, expectedRevision, ops),
    read: () => readStory(projectId),
  };
}

// ---------------------------------------------------------------- pictures, voices and music

const make = (projectId: string, suffix = "") => path(projectId, `/make${suffix}`);

export const readMaking = (projectId: string, signal?: AbortSignal): Promise<Making> => request(make(projectId), { signal });

/** A film that was made of a picture goes to its line again, with its voice; false: nobody says a line of the story in it. */
export const landFilm = (projectId: string, path: string): Promise<boolean> =>
  request<{ landed: boolean }>(make(projectId, "/land"), json("POST", { path, spoken: true })).then(({ landed }) => landed);

/** This picture (from 1) of a scene is drawn again, begun from the one that is there; `pick`: with another model than the usual one. */
export const redrawPicture = (
  projectId: string,
  scene: string,
  picture: number,
  how: string,
  everywhere: boolean,
  pick: { via: string; model: string } | null = null,
  anew = false,
): Promise<{ node: string; state: Making }> =>
  request(make(projectId, "/redraw"), json("POST", { scene, picture, how, everywhere, anew, ...pick }));

/** This line (from 1) of a scene is said again in this voice. */
export const speakLine = (projectId: string, scene: string, line: number, voice: string): Promise<{ node: string; state: Making }> =>
  request(make(projectId, "/speak"), json("POST", { scene, line, voice }));

/** This clip of the project goes to its line: another version of it was chosen on the canvas. */
export const landShot = (projectId: string, file: string): Promise<{ landed: boolean }> =>
  request(make(projectId, "/land"), json("POST", { path: file }));

/** The new picture has taken the old one's place in the story. */
export const redrawTaken = (projectId: string, node: string): Promise<Making> =>
  request(make(projectId, "/redrawn"), json("POST", { node }));

/** No answer arrived, so the server may or may not have applied the request. */
export function uncertainFailure(error: unknown): boolean {
  return error instanceof ApiError ? error.status === null : !(error instanceof RevisionConflict);
}
