/**
 * Where one is on the Story page, and which project it belongs to. The page has two levels: the whole story, and near to one scene.
 * The address keeps the place (`?view=story&scene=s2`), so a reload stays and the browser's back button works.
 */
import { useSyncExternalStore } from "react";

export interface StoryWorkspace {
  projectId: string;
  /** Project name, used as the series title of a new story. */
  projectName: string;
  /** An assistant is answering in this project's chat: what it does to the story is looked for more often. */
  assistantBusy: boolean;
}

/** Where one is on the page. `picture`: one of the scene's pictures (from 0) that is to be chosen on arrival; not in the address. */
export type Place = { level: "story" } | { level: "scene"; scene: string; picture?: number };
const WHOLE: Place = { level: "story" };

/** A place as one word: for the history, to know whether "back" is the browser's own back. */
const wordOf = (to: Place) => (to.level === "scene" ? `scene:${to.scene}` : to.level);
const placeOf = (params: URLSearchParams): Place => {
  const scene = params.get("scene");
  return scene ? { level: "scene", scene } : WHOLE;
};

const here = typeof window === "undefined" ? null : window;
let place: Place = here ? placeOf(new URLSearchParams(here.location.search)) : WHOLE;
let workspace: StoryWorkspace | null = null;
/** What one looks at, for the chat: "s2" (a card), "s2:3" (a picture of a scene), "story" (the whole of it). */
let looking: string | null = null;

interface StoryNav {
  place: Place;
  looking: string | null;
  workspace: StoryWorkspace | null;
}
let snapshot: StoryNav = { place, looking, workspace };
const listeners = new Set<() => void>();

function emit() {
  snapshot = { place, looking, workspace };
  for (const listener of [...listeners]) listener();
}

/** Says what one looks at now. */
export function lookAt(value: string | null) {
  if (value === looking) return;
  looking = value;
  emit();
}

const CAME = "pominisFrom";
const cameFrom = (): string | null => (here?.history.state as { [CAME]?: string } | null)?.[CAME] ?? null;

/** The address of a place, and what lies before it: "replace" stays on the same step of the browser's history. */
function writeUrl(to: Place, how: "push" | "replace" = "replace", from: string | null = cameFrom()) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", "story");
  url.searchParams.delete("scene");
  if (to.level === "scene") url.searchParams.set("scene", to.scene);
  const state = { ...(window.history.state as object | null), [CAME]: from };
  if (how === "push") window.history.pushState(state, "", url);
  else if (url.href !== window.location.href || from !== cameFrom()) window.history.replaceState(state, "", url);
}

/** Somebody pressed the browser's back or forward button. */
function stepped() {
  if (workspace && !window.location.pathname.toLowerCase().endsWith(`/${encodeURIComponent(workspace.projectId)}`)) {
    // a step from before another project was opened: the page keeps the project, and shows the whole of it
    window.history.replaceState(window.history.state, "", `/projects/${encodeURIComponent(workspace.projectId)}${window.location.search}`);
    place = WHOLE;
    writeUrl(place, "replace", null);
    return emit();
  }
  const next = placeOf(new URLSearchParams(window.location.search));
  if (wordOf(next) !== wordOf(place)) place = next;
  emit();
}
here?.addEventListener("popstate", stepped);

/**
 * Goes to a place on the page. From one scene to the next is no new step of the browser's history; any other is a new one: the page
 * beside it (a time line, another tab) writes addresses, too, and a step back could lead to one of those.
 */
export function goTo(to: Place) {
  const from = wordOf(place);
  const next = place.level === "scene" && to.level === "scene";
  place = to;
  if (next || wordOf(to) === from) writeUrl(to);
  else writeUrl(to, "push", from);
  emit();
}

/** Back on the page from another tab: where one was before, and no step of the browser's history. */
export function arrive(to: Place) {
  place = to;
  writeUrl(to, "replace", null);
  emit();
}

/** Whether an assistant is answering now. */
export function noteAssistant(projectId: string, busy: boolean) {
  if (!workspace || workspace.projectId !== projectId || workspace.assistantBusy === busy) return;
  workspace = { ...workspace, assistantBusy: busy };
  emit();
}

/** The project that was registered last. */
let project: string | null = null;

export function registerWorkspace(projectId: string, projectName: string) {
  if (workspace?.projectId === projectId && workspace.projectName === projectName) return;
  // another project: the whole of it is shown
  if (project !== null && project !== projectId) {
    place = WHOLE;
    looking = null;
    writeUrl(place, "replace", null);
  }
  project = projectId;
  workspace = { projectId, projectName, assistantBusy: workspace?.projectId === projectId && workspace.assistantBusy };
  emit();
}

export function unregisterWorkspace(projectId: string) {
  if (workspace?.projectId !== projectId) return;
  workspace = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const storyNav = (): StoryNav => snapshot;

export function useStoryNav() {
  return useSyncExternalStore(subscribe, storyNav, storyNav);
}
