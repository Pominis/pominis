/**
 * One subject on every tab. Where one is in a story (the whole of it, near to a scene), which scene or choice is meant, and the way from
 * there to Cut and back: kept here, outside the page, because the page itself is only there while Story is shown. The three tabs
 * (pominis/page), the box of the chat and the scenes above the time line (Cut) read it through `window.pominisStory`.
 */
import { pluginApi, showProjectHere, toast } from "openfilm/studio";
import { isFilm, layers, linesOf, links, namesIn, speakerOf, type Story } from "ours:core";
import { say } from "./say.ts";
import { unregisterWorkspace, type Place } from "ours:nav";
import { ofClips, putClipsOps, takesClips } from "ours:takes";
import { shown } from "./document.ts";
import { api, playableClip } from "./host.ts";
import { bench } from "./i18n.ts";
import { joinedSays, sayThere, type Opened } from "./joined.ts";

export type Timeline = { id: string; folder: string; main: boolean };
export const timelines = async (id: string) =>
  ((await pluginApi("film").get(`projects/${encodeURIComponent(id)}/timelines`)) as { timelines: Timeline[] }).timelines;
export { say };
export const nameOf = (story: Story, id: string) =>
  say(story, story.nodes[id]?.title) ||
  say(story, (story.nodes[id] as { prompt?: unknown })?.prompt) ||
  say(story, (story.nodes[id] as { options?: { label?: unknown }[] })?.options?.[0]?.label) ||
  id.toUpperCase();
export const linesIn = (story: Story, id: string) =>
  linesOf(say(story, (story.nodes[id] as { text?: unknown }).text)).map((one) => one.whole);

// ---------------------------------------------------------------- where one is

export interface Where {
  place: "story" | "scene";
  /** A scene, a choice, an ending; null: the whole story. */ node: string | null;
  picture: number | null;
  /** From the first page: a sentence about the file it was opened from, said once. */ say?: string;
  /** From there, too: the scene whose time line is opened at once. */ cut?: string;
}
const NOWHERE: Where = { place: "story", node: null, picture: null };
const kept = new Map<string, Where>();
const KEY = (project: string) => `pominis.where:${project}`;
export function whereOf(project: string): Where {
  if (!kept.has(project)) {
    let was: Where | null = null;
    try {
      was = JSON.parse(sessionStorage.getItem(KEY(project)) ?? "null");
    } catch {
      /* from the beginning */
    }
    kept.set(project, { ...NOWHERE, ...was });
  }
  return kept.get(project)!;
}
export function setWhere(project: string, change: Partial<Where>) {
  const was = whereOf(project);
  const now = { ...was, ...change };
  if (JSON.stringify(now) === JSON.stringify(was)) return;
  kept.set(project, now);
  try {
    sessionStorage.setItem(KEY(project), JSON.stringify(now));
  } catch {
    /* until the page is left */
  }
  told();
}
/** The scene that is meant, wherever one is; null: none in particular. */
export const sceneIn = (project: string, story: Story | null) => {
  const { node } = whereOf(project);
  return node && story?.nodes[node]?.kind === "scene" ? node : null;
};
export const placeOf = ({ place, node, picture }: Where): Place =>
  place === "scene" && node ? { level: "scene", scene: node, ...(picture === null ? {} : { picture }) } : { level: "story" };

// ---------------------------------------------------------------- what the window knows of the story

interface Known {
  project: string;
  story: Story;
  scenes: { id: string; name: string }[];
  /** The time line's page that is shown now, by the scene it is of. */ cut: string | null;
}
let known: Known | null = null;
let none: string | null = null;
const told = () => {
  window.dispatchEvent(new Event("pominis:story"));
};
/** The story of a project, as far as the window knows it. */
export const storyOf = (project: string): Story | null => (known?.project === project ? known.story : null);
export function noteStory(project: string, story: Story | null, cut: string | null = null) {
  if (!story) {
    if (known || none !== project) {
      known = null;
      none = project;
      told();
    }
    return;
  }
  none = null;
  if (known?.project === project && known.story === story && known.cut === cut) return;
  /* as the board lays them out: what is reached first comes first, and what one chooses between stands side by side */
  const scenes = layers(story)
    .flat()
    .filter((id): id is string => id !== null && story.nodes[id].kind === "scene");
  known = { project, story, scenes: scenes.map((id) => ({ id, name: nameOf(story, id) })), cut };
  told();
  const at = window as { pominisTitles?: Record<string, string> };
  const title = say(story, story.episode.title) || say(story, story.series?.title);
  if (title && at.pominisTitles?.[project] !== title) {
    at.pominisTitles = { ...at.pominisTitles, [project]: title };
    window.dispatchEvent(new Event("pominis:title"));
  }
}

/** To the time line of a scene, made from the story when there is none yet. */
let leading = false;
/** The scene that was cut last, by project: where nothing else is meant, that one is. */
const cutLast = new Map<string, string>();
/** What Cut is about: the scene that is meant, else the one before the card that is, else the one that was cut last, else the first. */
const cutOf = (project: string): string | null => {
  if (!known || known.project !== project || !known.scenes.length) return null;
  const last = cutLast.get(project);
  return (
    sceneIn(project, known.story) ??
    before(known.story, whereOf(project).node) ??
    (last && known.scenes.some(({ id }) => id === last) ? last : known.scenes[0].id)
  );
};
export async function toCut(project: string, scene: string) {
  if (leading) return;
  leading = true;
  cutLast.set(project, scene);
  const story = known?.project === project ? known.story : null;
  try {
    await shown.doc?.flush();
    const said = (await api(project).post(`projects/${encodeURIComponent(project)}/scenes/${scene}/cut`, {
      title: story ? nameOf(story, scene) : "",
    })) as Opened;
    sayThere(scene, joinedSays(said));
    const made = (await timelines(project)).find((one) => one.folder === `timelines/${scene}`);
    if (!made) throw new Error("no timeline");
    setWhere(project, { node: scene, picture: null });
    unregisterWorkspace(project); // our page would put its own address back
    const to = (window as { pominisToPage?: (page: string, name: string) => void }).pominisToPage;
    if (to) to(made.id, "cut");
    else await showProjectHere(made.id);
  } catch (error) {
    toast(String((error as Error).message), { error: true });
  } finally {
    leading = false;
  }
}
/** To the time line of a way (../way.mjs), with OpenFilm's export window open on it: a video, or a draft for the editor on this computer. */
export async function toFilm(project: string, folder: string, to: "video" | "draft") {
  const made = (await timelines(project)).find((one) => one.folder === folder);
  if (!made) throw new Error("no timeline");
  try {
    const key = "openfilm.exportCenter.v1";
    const kept = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(
      key,
      JSON.stringify({
        ...kept,
        dest: to === "draft" ? "nle" : "video",
        ...(to === "draft" ? { nle: { ...kept.nle, app: "draft" } } : {}),
      }),
    );
  } catch {
    /* their window opens as it was left */
  }
  unregisterWorkspace(project);
  const page = (window as { pominisToPage?: (page: string, name: string) => void }).pominisToPage;
  if (page) page(made.id, "cut");
  else await showProjectHere(made.id);
  for (let tries = 0; tries < 40; tries += 1) {
    // the button is there with the film, and does nothing before that is read
    await new Promise((done) => setTimeout(done, 500));
    if (known?.cut !== folder.slice(10)) continue;
    const button = document.querySelector<HTMLElement>(
      ["[data-page-front]", "[data-titlebar]"]
        .flatMap((at) =>
          ["导出", "Export", "書き出し", "내보내기", "Exportar"].map(
            (name) => `${at} button[aria-haspopup="dialog"][aria-label="${name}"]`,
          ),
        )
        .join(),
    );
    if (button?.getAttribute("aria-expanded") === "true") return;
    button?.click();
  }
}
Object.assign(window, {
  pominisStory: {
    /** The project whose story is open, null without one. */
    get project() {
      return known?.project ?? null;
    },
    /** It is known that the project has no story yet: there is nothing to cut or to play. */
    get empty() {
      return none !== null;
    },
    get scenes() {
      const way = known?.cut?.startsWith("way-") ? known.cut : null;
      return [
        ...(known?.scenes ?? []),
        ...(way ? [{ id: way, name: way === "way-to-choice" ? "15 s" : `→ ${nameOf(known!.story, way.slice(4))}` }] : []),
      ];
    }, // the film of a way, while it is open
    get cutting() {
      return known?.cut ?? null;
    },
    /** The scene that is cut is made of clips of one's own, or has nothing in it yet: they are what one reaches for there. */
    get clips() {
      return Boolean(known?.cut && known.story.nodes[known.cut] && takesClips(known.story, known.cut));
    },
    /** The whole story is made of them. */
    get ofClips() {
      return known !== null && ofClips(known.story);
    },
    get place() {
      return known ? whereOf(known.project).place : null;
    },
    /** Whether it stands or lies: a new video on its board does, too. */
    get shape() {
      return known ? (known.story.episode.aspect === "16:9" ? "16:9" : "9:16") : null;
    },
    /** Cut, on a scene: that one, else the one that is meant, else the first. False: there is no scene to cut. */
    cut(project: string, scene?: string): boolean {
      const to = cutOf(project);
      if (to === null) return false;
      void toCut(project, scene ?? to);
      return true;
    },
    /** Clips sent there from the board: into the scene it is about, when that is clips; then its time line. False: they go another way. */
    put(project: string, paths: readonly string[]): boolean {
      const to = cutOf(project);
      if (to === null || !takesClips(known!.story, to) || !shown.doc?.story || !paths.every((path) => isFilm(path))) return false;
      void Promise.all(paths.map((path) => playableClip(project, path)))
        .then((clips) => {
          const now = shown.doc?.story;
          if (now && shown.doc!.edit(putClipsOps(now, to, clips.map(({ item }) => item)))) void toCut(project, to); // prettier-ignore
        })
        .catch((error: Error) => toast(error.message, { error: true }));
      return true;
    },
  },
});
export interface Person {
  name: string;
  /** Where they speak, in the order of the outline, and how many lines. */ scenes: { id: string; lines: number }[];
  face: { path: string; scene: string; picture: number } | null;
  voice: { path: string; words: string } | null;
}
/**
 * Everybody who speaks, who speaks in most scenes first. Their face is the picture that most likely shows them: one that comes with a
 * line of theirs, from its first word on, used nowhere else (signs and places are), and moving (as somebody who speaks does). Their
 * voice is the longest line there is of them, of those that are no speech.
 */
export function cast(story: Story): Person[] {
  const found = new Map<string, Person & { rank: number }>();
  const uses = usesOf(story);
  const own = story.languages.default;
  for (const id of new Set(outline(story).map((row) => row.id)))
    if (story.nodes[id].kind === "scene")
      linesOf(say(story, (story.nodes[id] as { text?: unknown }).text), namesIn(story)).forEach((line, at) => {
        const name = speakerOf(line.name?.replace(/[：:]\s*$/, "") ?? "");
        if (!name) return;
        const clip = story.studio.clips[id]; // how a line is said makes nobody else of them
        const one = found.get(name) ?? { name, scenes: [], face: null, voice: null, rank: 3 };
        found.set(name, one);
        const here = one.scenes.find((scene) => scene.id === id);
        if (here) here.lines += 1;
        else one.scenes.push({ id, lines: 1 });
        const path = clip?.voices?.[own]?.[line.whole];
        if (typeof path === "string" && line.words.length <= 40 && line.words.length > (one.voice?.words.length ?? 0))
          one.voice = { path, words: line.words };
        (clip?.pictures ?? []).forEach((picture, n) => {
          const rank =
            (picture.from ?? 1) !== at + 1
              ? 0
              : (picture.at ? 0 : 4) + ((uses.get(picture.item)?.length ?? 0) > 1 ? 0 : 2) + (picture.video ? 1 : 0);
          if (rank > one.rank) {
            one.rank = rank;
            one.face = { path: picture.item, scene: id, picture: n };
          }
        });
      });
  return [...found.values()].sort((x, y) => y.scenes.length - x.scenes.length).map(({ rank: _rank, ...one }) => one);
}
/** In which scenes a picture is, each scene once. */
function usesOf(story: Story): Map<string, { scene: string; picture: number }[]> {
  const uses = new Map<string, { scene: string; picture: number }[]>();
  for (const [scene, clip] of Object.entries(story.studio.clips))
    (clip.pictures ?? []).forEach((one, picture) => {
      const list = uses.get(one.item) ?? [];
      if (!list.some((use) => use.scene === scene)) list.push({ scene, picture });
      uses.set(one.item, list);
    });
  return uses;
}
/** Places and signs one sees again: pictures that stand in several scenes, those of most scenes first. */
export const again = (story: Story) =>
  [...usesOf(story)]
    .filter(([, uses]) => uses.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([path, uses]) => ({ path, uses }));
/** The scene before a choice or an ending. */
const before = (story: Story, node: string | null) =>
  node
    ? Object.keys(story.nodes).find((id) => story.nodes[id].kind === "scene" && links(story.nodes[id]).some((link) => link.to === node))
    : undefined;

// ---------------------------------------------------------------- the story as one reads it

/** What a way of a branch asks, in the words the story's memory has for it. */
function caseName(story: Story, id: string, name: string): string {
  const words = bench();
  const one = (story.nodes[id] as { cases?: { if?: { var?: string; is?: string; value?: unknown } }[] }).cases?.[Number(name)]?.if;
  if (!one) return words.otherwise;
  const memory = one.var ? story.variables?.[one.var] : undefined;
  const x = memory?.x as { name?: string; values?: Record<string, string> } | undefined;
  return x?.name
    ? `${x.name}${one.is === "==" ? "" : ` ${one.is ?? ""}`} ${x.values?.[String(one.value)] ?? String(one.value)}`
    : words.fits;
}
export type Row = { id: string; depth: number; way?: string };
/** A scene, what follows it, and under a choice each way with what is on it. A place reached before is not told again. */
export function outline(story: Story): Row[] {
  const rows: Row[] = [];
  const told = new Set<string>();
  const tell = (id: string | undefined, depth: number, way?: string) => {
    for (let at = id, first = true; at !== undefined && story.nodes[at] && !story.nodes[at].kind.includes("."); first = false) {
      if (told.has(at)) return void (first && way && rows.push({ id: at, depth, way }));
      told.add(at);
      rows.push({ id: at, depth, ...(first && way ? { way } : {}) });
      const ways = links(story.nodes[at]).filter((link) => link.to);
      if (ways.length > 1 || story.nodes[at].kind === "choice") {
        for (const link of ways)
          tell(
            link.to,
            depth + 1,
            say(
              story,
              (story.nodes[at!] as { options?: { id: string; label: unknown }[] }).options?.find((one) => one.id === link.name)?.label,
            ) || caseName(story, at!, String(link.name)),
          );
        return;
      }
      at = ways[0]?.to;
    }
  };
  tell(story.start, 0);
  for (const id of Object.keys(story.nodes)) if (!told.has(id)) tell(id, 0);
  return rows;
}
