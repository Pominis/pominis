/**
 * "Story" as an editor of OpenFilm: its own canvas with our cards on it (StoryPage, drawn by the canvas), one line below it, and over it for a
 * while the outline that waits for a yes, or the people. New here is only what stands around: pointing, the way to Cut and back.
 */
import { useCallback, useContext, useEffect, useReducer, useRef, useState, type MouseEvent as Press } from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { BookmarkPlus } from "lucide-react";
import {
  addTo,
  chat,
  pluginApi,
  project,
  projectEvents,
  provideParts,
  saveToEntry,
  showProjectHere,
  toast,
  useLibraryPlaces,
  type Reference,
} from "openfilm/studio";
import { ConversationScope, useBlock, usePageInFront, useProject, useProvide, useT as useTheirs } from "openfilm/studio/react";
import { ContextMenu, type ContextMenuEntry } from "openfilm/studio/ui";
import type { Story } from "ours:core";
import StoryPage from "ours:page";
import { arrive, goTo, noteAssistant, registerWorkspace, unregisterWorkspace, useStoryNav } from "ours:nav";
import { linesIn, nameOf, noteStory, placeOf, setWhere, timelines, toCut, whereOf } from "./around.ts";
import { StatusLine, useStoryFile } from "./status.tsx";
import { shown } from "./document.ts";
import { OWNER, api } from "./host.ts";
import { bench, useT } from "./i18n.ts";
import { by } from "./words.ts";
import { Outline, Waiting, sizeSaid, useProgress, useWorking } from "./outline.tsx";
import { asCards, setSheet, useSlot } from "./sheet.ts";
import { InChat } from "./auto.tsx";
import { ModelsButton } from "./models.tsx";
import { Share } from "./share.tsx";
import { CutList } from "./cutlist.tsx";
import { CutBar, keepCuts, type Looked } from "./cutting.tsx";
import { joinedSays, type Opened } from "./joined.ts";
import { StorySettings } from "./settings.tsx";
import { there } from "./palette.ts";
import "./version.tsx";
import css from "ours:css";

const FILE = "story/story.json";

/** Our document, drawn again whenever it changes. */
function useDocument() {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    addEventListener("pominis:document", draw);
    return () => removeEventListener("pominis:document", draw);
  }, []);
  return shown.doc;
}

/** Whether something lies on the board that is no part of a story: notes, pictures. */
function useLying(): boolean {
  const read = () =>
    Boolean((window as { pominisBoard?: { canvas?: { nodes: readonly unknown[] } | null } }).pominisBoard?.canvas?.nodes.length);
  const [there, set] = useState(read);
  useEffect(() => {
    const look = () => set(read());
    addEventListener("pominis:canvas", look);
    return () => removeEventListener("pominis:canvas", look);
  }, []);
  return there;
}
// ---------------------------------------------------------------- pointing

/** A thing of the story, as their chat takes one of a film's. */
function reference(story: Story, project: string, thing: { scene: string; line?: number; picture?: number }): Reference {
  const { scene, line, picture } = thing;
  const title = nameOf(story, scene);
  const lines = linesIn(story, scene);
  const pictures = story.studio.clips[scene]?.pictures ?? [];
  const shownPicture =
    picture !== undefined
      ? pictures[picture]
      : line !== undefined
      ? [...pictures].reverse().find((one) => (one.from ?? 1) <= line)
      : pictures[0];
  // an address that holds after the Studio is started again, too: the chat keeps it with the message
  const src =
    shownPicture &&
    `/api/projects/${encodeURIComponent(project)}/media?what=frame&path=${encodeURIComponent(shownPicture.item)}&ms=0&w=320`;
  const spoken = bench();
  const what = picture !== undefined ? spoken.picture(picture + 1) : line !== undefined ? spoken.line(line) : title;
  return {
    id: "",
    owner: OWNER,
    kind:
      picture !== undefined
        ? "picture"
        : line !== undefined
        ? "line"
        : story.nodes[scene].kind.includes(".")
        ? "extra"
        : story.nodes[scene].kind,
    link: `${FILE}#${
      picture !== undefined ? `picture=${scene}.${picture + 1}` : line !== undefined ? `line=${scene}.${line}` : `scene=${scene}`
    }`,
    label: picture !== undefined || line !== undefined ? `${title} · ${what}` : title,
    ...(line !== undefined ? { detail: lines[line - 1]?.slice(0, 24) } : {}),
    ...(src ? { image: { src } } : {}),
    card: {
      title,
      rows:
        line !== undefined
          ? [[spoken.words, lines[line - 1] ?? ""]]
          : picture !== undefined
          ? [[spoken.with, lines[(shownPicture?.from ?? 1) - 1] ?? ""]]
          : [
              [spoken.lines, String(lines.length)],
              [spoken.pictures, String(pictures.length)],
            ],
    },
    facts:
      line !== undefined
        ? `Line ${line} of scene ${scene} ("${title}") of the interactive story, nodes.${scene}.text in ${FILE}: "${lines[line - 1] ?? ""}"`
        : picture !== undefined
        ? `Picture ${picture + 1} of scene ${scene} ("${title}"), x.studio.clips.${scene}.pictures[${picture}] in ${FILE}: file ${
            shownPicture?.item
          }, comes with line ${shownPicture?.from ?? 1}`
        : `${story.nodes[scene].kind} ${scene} ("${title}") of the interactive story, nodes.${scene} in ${FILE}`,
  };
}
/** What of the story an element of our page or of the outline stands for: our page says so in its own attributes. */
function thingAt(target: EventTarget | null, story: Story, here: string | null) {
  if (!(target instanceof Element)) return null;
  const card = target.closest<HTMLElement>(".react-flow__node[data-id]");
  if (card) {
    const scene = card.dataset.id!;
    return story.nodes[scene] ? { scene } : null;
  }
  if (!here) return null;
  const picture = /^picture:(\d+)$/.exec(target.closest<HTMLElement>("[data-anchor]")?.dataset.anchor ?? "");
  if (picture) return { scene: here, picture: Number(picture[1]) };
  const line = target.closest<HTMLElement>("[data-line]")?.dataset.line;
  return line ? { scene: here, line: Number(line) } : { scene: here };
}

// ---------------------------------------------------------------- the page

type Cut = {
  made: boolean;
  /** Somebody has cut in its time line, and the scene has gone on in the story since: nobody takes the times home without a press. */ changed: boolean;
};

/** What the chat's box names, whichever tab is shown (pominis/page/Chosen.tsx). */
function tellSubject(project: string, meant: Reference | null, story: boolean) {
  const ref = meant && { ...meant, id: `story:${meant.link}` }; // the chat finds it again by it
  const at = window as { pominisSubject?: { project: string; ref: Reference | null; story: boolean } };
  const was = at.pominisSubject;
  if (was?.project === project && was.story === story && JSON.stringify(was.ref) === JSON.stringify(ref)) return;
  at.pominisSubject = { project, ref, story };
  dispatchEvent(new Event("pominis:subject"));
}
/** While an outline waits for a yes a card of it that is pressed is what the next message is about, and the message box has the cursor: there is nothing to be typed on the card itself. */
function useDrafted(id: string | null, story: Story | null) {
  const [card, setCard] = useState<string | null>(null);
  useEffect(() => {
    const choose = (event: Event) => {
      setCard((event as CustomEvent<string | null>).detail);
      document.querySelector<HTMLElement>("[data-composer-words] :is(textarea, [contenteditable])")?.focus({ preventScroll: true });
    };
    addEventListener("pominis:drafted", choose);
    return () => removeEventListener("pominis:drafted", choose);
  }, []);
  const node = card !== null && story && Object.hasOwn(story.nodes, card) ? story.nodes[card] : null;
  const title = node ? nameOf(story!, card!) : "";
  const kind = node?.kind ?? "";
  const asks = story !== null;
  useEffect(() => {
    if (!id || !asks) return;
    const ref: Reference | null = kind
      ? {
          id: "",
          owner: OWNER,
          kind: kind.includes(".") ? "extra" : kind,
          link: `story/outline.json#scene=${card}`,
          label: title,
          facts: `${kind} ${card} ("${title}") of the outline that waits for a yes, nodes.${card} in story/outline.json: change it there`,
        }
      : null;
    tellSubject(id, ref, false);
    chat.select?.({ projectId: id, refs: ref ? [ref] : [] });
  }, [id, asks, card, kind, title]);
}
/** A press on "Changed the story" in the chat (pominis/page/Changed.tsx) leads to those cards on the board, from every tab (StoryPage.tsx). */
function useLed(id: string | null) {
  useEffect(() => {
    if (!id) return;
    const lead = (event: Event) =>
      there(id, () => dispatchEvent(new CustomEvent("pominis:choose", { detail: (event as CustomEvent<string[]>).detail })));
    addEventListener("pominis:changed", lead);
    return () => removeEventListener("pominis:changed", lead);
  }, [id]);
}
/** A scene's time line is a project in the project to OpenFilm, with a page of its own. The story is the outer one's, and that scene is what is meant. */
function Cutting({ id, folder }: { id: string; folder: string }) {
  const scene = /[\\/]timelines[\\/]([^\\/]+)[\\/]?$/.exec(folder)?.[1] ?? "";
  const [home, setHome] = useState<string | null>(null);
  const story = useStoryFile(home);
  const { slot, shown: here } = useBlock(OWNER, "main", id);
  useEffect(() => {
    let off = false;
    void timelines(id).then(
      (all) => {
        const main = all.find((one) => one.main);
        if (!off && main) setHome(main.id);
      },
      () => {},
    );
    return () => {
      off = true;
    };
  }, [id]);
  useEffect(() => {
    // Story is asked for here some other way than by its tab: it is the outer one's
    if (!here || !home) return;
    const soon = setTimeout(() => void showProjectHere(home), 500);
    return () => clearTimeout(soon);
  }, [here, home]);
  useEffect(() => {
    if (!home || !story) return;
    noteStory(home, story, scene);
    if (!story.nodes[scene]) return;
    setWhere(home, { node: scene, picture: null });
    cutOpen.set(home, (cutOpen.get(home) ?? new Set()).add(scene));
    tellSubject(home, reference(story, home, { scene }), true);
  }, [home, story, scene]);
  const working = useWorking(home ?? id);
  useLed(home);
  return (
    <>
      {slot && createPortal(<div className="pominis" />, slot)}
      {home && (
        <>
          <InChat id={home} working={working} />
          <ModelsButton id={home} />
          {story?.nodes[scene] && !here && <CutBar page={id} home={home} scene={scene} story={story} />}
          {story?.nodes[scene] && !here && <CutList home={home} at={{ page: id, scene }} />}
          <Share id={home} story={story ?? null} bar="story-cut" />
        </>
      )}
    </>
  );
}
/** The scenes whose time lines were open since the story page was last there, by project: their times are taken home. */
const cutOpen = new Map<string, Set<string>>();
function Page({ id }: { id: string }) {
  const now = useProject(id);
  const front = usePageInFront(id);
  if (!now || !front) return null; // our page knows one place and one project at a time
  return /[\\/]timelines[\\/][^\\/]+[\\/]?$/.test(now.folder) ? <Cutting id={id} folder={now.folder} /> : <Bench id={id} />;
}
function Bench({ id }: { id: string }) {
  const t = useT();
  void t;
  const words = bench();
  const now = useProject(id);
  const middle = useBlock(OWNER, "main", id);
  const doc = useDocument();
  const { place, looking, workspace } = useStoryNav();
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    thing: { scene: string; line?: number; picture?: number };
    path?: string;
  } | null>(null);
  const [cut, setCut] = useState<Cut | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const file = useStoryFile(id); // also where our page is not there: on Play, on the canvas
  const story = doc?.story ?? null;
  const scene = place.level === "scene" ? place.scene : null;
  const seen = doc?.load.status === "ready" ? story : story ?? file ?? null; // what our page has open says it first, also that there is none again
  const ready = now !== null;
  // the five steps of the project, and the outline before there is a story, or read again after it
  const progress = useProgress(id);
  const working = useWorking(id);
  useLed(id);
  const [begun, setBegun] = useState(false);
  const [paper, setPaper] = useState(false);
  const drawn = progress?.outline?.value ? progress.outline : null;
  const asking = drawn !== null && !drawn.agreed;
  useDrafted(id, asking ? drawn.story : null);
  const reading = drawn !== null && !asking && paper && story !== null;
  const lying = useLying();
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (working) return setIdle(false);
    const soon = setTimeout(() => setIdle(true), 4000);
    return () => clearTimeout(soon);
  }, [working]);
  const unread = Boolean(progress?.story?.broken) || (doc?.storage != null && !/^(ok|none)$/.test(doc.storage.status)); // the file is there and cannot be read: nobody thinks of an outline then
  /* begun as an ordinary video (pominis/page/video.ts), and a story was asked for in it: from then on it is one */
  const told = drawn !== null || story !== null;
  const mark = `pominis.video:${id}`;
  const video = !told && Boolean(progress?.film || localStorage.getItem(mark));
  const film = progress?.film; // it was begun in another browser
  useEffect(() => {
    if (told ? !localStorage.getItem(mark) : !film || localStorage.getItem(mark)) return;
    if (told) localStorage.removeItem(mark);
    else localStorage.setItem(mark, "1");
    dispatchEvent(new Event("pominis:story"));
  }, [told, film, mark]);
  /* the first steps in the bar (pominis/page/home/Steps.tsx) */
  const own = begun && told;
  const changes = own && doc?.saveState === "saving";
  useEffect(() => void (own && dispatchEvent(new CustomEvent("pominis:did", { detail: "make" }))), [own]);
  useEffect(() => void (changes && dispatchEvent(new CustomEvent("pominis:did", { detail: "ring" }))), [changes]);
  const waiting = !video && doc?.load.status === "ready" && story === null && !unread && !asking && !lying && (working || (begun && !idle)); // the board is covered while an outline is thought of: not when nobody works at one, and not over what somebody has laid there
  // the outline stands on the board (sheet.ts): as the cards it would become while it waits for a yes, and read again later as one card beside them
  const slot = useSlot();
  useEffect(() => {
    const value = drawn?.value;
    const coming = working && !drawn?.ready;
    setSheet(
      id,
      value && (asking || reading)
        ? {
            title: value.title ?? "",
            premise: value.premise ?? "",
            size: progress?.size && !(asking && coming) ? sizeSaid(progress.size) : "",
            asks: asking,
            story: asking ? asCards(drawn.story, value) : null,
          }
        : null,
    );
  });
  useEffect(() => () => setSheet(id, null), [id]);
  const readingNow = useRef(reading);
  readingNow.current = reading;
  const board = useCallback(() => setPaper(false), []);
  const [opening, setOpening] = useState(false);
  const at = place.level === "scene" ? place.scene : null;
  useEffect(() => {
    if (at) board();
  }, [at, board]); // into a scene: the outline is put away
  useEffect(() => {
    // the board asks for the scene's time line, the line below for the outline
    const read = () => setPaper((now) => !now);
    // the board is let go before the time line is there: until then it says what is coming
    const cut = (event: Event) => {
      setOpening(true);
      void toCut(id, (event as CustomEvent<string>).detail).finally(() => window.setTimeout(() => setOpening(false), 2500));
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && readingNow.current) {
        event.stopImmediatePropagation();
        board();
      }
    };
    addEventListener("pominis:paper", read);
    addEventListener("pominis:board", board);
    addEventListener("pominis:cut", cut);
    addEventListener("keydown", key, true);
    return () => {
      removeEventListener("pominis:paper", read);
      removeEventListener("pominis:board", board);
      removeEventListener("pominis:cut", cut);
      removeEventListener("keydown", key, true);
    };
  }, [id]);
  const left = progress?.story?.unwritten ?? [];
  const byOutline = drawn !== null || working; // a story made by hand is not "being written" while nobody writes
  const turn = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || (!working && !turn.current)) return;
    const tell = (body: unknown) =>
      (api(id).post(`projects/${encodeURIComponent(id)}/story/turn`, body) as Promise<unknown>).catch(() => {});
    if (working) {
      turn.current = String(Date.now());
      noteAssistant(id, true);
      void shown.doc?.flush();
      void tell({ begins: true, turn: turn.current });
      return;
    }
    turn.current = null;
    void tell({ begins: false }).then(async () => {
      await shown.doc?.refresh();
      noteAssistant(id, false);
    });
  }, [id, ready, working]);
  // the chat's rows of steps ask which scene some words stand in (pominis/page/steps.ts)
  useEffect(() => {
    const at = window as { pominisSceneOf?: (text: string) => string | null };
    at.pominisSceneOf = (text) => {
      const nodes = shown.doc?.story?.nodes ?? {};
      const plain = text.replace(/\\n/g, "\n").replace(/\\"/g, '"').trim();
      const found =
        plain.length > 1 ? Object.keys(nodes).filter((one) => JSON.stringify(nodes[one]).includes(JSON.stringify(plain).slice(1, -1))) : [];
      return found.length === 1 ? found[0] : null;
    };
    return () => {
      delete at.pominisSceneOf;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    registerWorkspace(id, now!.name);
    arrive(placeOf(whereOf(id))); // where one was, before Cut or Play
    return () => unregisterWorkspace(id);
  }, [id, ready]);
  // a project without a story: the first page asks for one until something was said in the chat, then it waits for the story
  const empty = doc !== null && story === null;
  useEffect(() => {
    if (!empty) return;
    let off = false;
    const look = async () => {
      const said = await (window as any).openfilmNative?.conversations.list(id).catch(() => null);
      // words that only stand in the box, not sent, are a conversation in this list, too (`draftOnly`): nobody was asked for an outline yet
      if (!off) setBegun(Boolean(said?.sessions?.some((one: { draftOnly?: boolean }) => !one.draftOnly)));
    };
    void look();
    const stop = projectEvents(id, () => void look());
    const soon = setInterval(look, 3000);
    return () => {
      off = true;
      clearInterval(soon);
      stop();
    };
  }, [id, empty]);
  // what changes on the disk (the assistant, another window) is read at once; what we wrote ourselves is known already
  useEffect(
    () =>
      projectEvents(id, (event: { type: string }) => {
        if (event.type === "files") void shown.doc?.refresh();
      }),
    [id],
  );
  const look = () => {
    if (scene)
      void api(id)
        .get(`projects/${encodeURIComponent(id)}/scenes/${scene}/cut`)
        .then(
          (said: any) => setCut(said),
          () => setCut(null),
        );
  };
  useEffect(() => {
    setCut(null);
    look();
  }, [scene, middle.shown, doc?.revision]);
  // what is asked for, agreed to and made (pominis/money), whoever asked: our page looks again at once
  useEffect(
    () =>
      pluginApi(OWNER).events(id, (data) => {
        if ((data as { making?: boolean })?.making) dispatchEvent(new Event("pominis:making"));
      }),
    [id],
  );
  // their history: what is written before a version is saved; a version put back is read again, and our undo starts there
  useProvide(OWNER, {
    opens: [FILE],
    add: (paths) => addTo("canvas", paths), // "+" in their library: it lies on the board
    settle: async () => {
      await shown.doc?.flush();
    },
    restored: () => {
      void shown.doc?.reload();
    },
    show: (link) => {
      const next = /#next=(.*)$/.exec(link);
      if (next)
        return void window.dispatchEvent(new CustomEvent("pominis:next", { detail: { project: id, say: decodeURIComponent(next[1]) } }));
      const found = /#(?:line|picture|scene)=([a-z0-9_]+)(?:\.(\d+))?/.exec(link);
      if (found)
        goTo(
          (shown.doc?.story ?? file)?.nodes[found[1]]?.kind === "scene"
            ? { level: "scene", scene: found[1], ...(link.includes("#picture=") ? { picture: Number(found[2]) - 1 } : {}) }
            : { level: "story" },
        );
    },
  });
  // what is meant, on every tab: the scene one is in or has chosen, the picture that is open; for the chat's box, "@current selection" and ⌘L
  useEffect(() => {
    const now = doc?.load.status === "ready" ? story : story ?? file;
    if (now !== undefined) noteStory(id, now);
  }, [id, story, file, doc?.load.status]);
  // the first card, or the last one taken back: the steps are counted anew at once
  const there = story !== null;
  useEffect(() => {
    if (doc?.saveState === "saved") dispatchEvent(new Event("pominis:progress"));
  }, [there, doc?.saveState]);
  useEffect(() => {
    if (!story || !now || !middle.shown || !looking || !workspace) return; // leaving for Cut it is unregistered first, and the address says nothing of where one was
    const [node, at] = looking.split(":");
    const picture = at === undefined ? null : Number(at);
    setWhere(id, { place: place.level, node: story.nodes[node] ? node : null, picture });
    const meant = whereOf(id).node;
    const ref =
      meant && story.nodes[meant]
        ? reference(story, id, { scene: meant, ...(place.level === "scene" && picture !== null ? { picture } : {}) })
        : null;
    tellSubject(id, ref, story !== null);
    chat.select?.({ projectId: id, refs: ref ? [ref] : [] });
  }, [place, looking, story, middle.shown]);
  // back from a scene's time line: its times are the story's from now on, unless the story has gone on meanwhile
  useEffect(() => {
    const open = cutOpen.get(id);
    if (!story || !open || !middle.shown) return; // OpenFilm may keep the page behind the time line: it is back when it is seen
    cutOpen.delete(id);
    void (async () => {
      await keepCuts(id, [...open]); // what was cut there is drawn, and its times come home with it
      // said together: one message would push the other away
      const said: { from: string; taken: boolean; met: string }[] = [];
      for (const from of open)
        if (story.nodes[from]?.kind === "scene") {
          const one = await back(from, true);
          if (one) said.push({ from, ...one });
        }
      const text = [...said.map((one) => one.met), said.some((one) => one.taken) ? words.taken : ""].filter(Boolean).join(" ");
      if (text) toast(text);
    })();
  }, [story !== null, middle.shown]);
  useEffect(() => {
    const { say, cut } = whereOf(id);
    if (say || cut) setWhere(id, { say: undefined, cut: undefined });
    if (say) toast(say);
    if (cut) void toCut(id, cut); // clips that were brought: their time line is what one came for
  }, [id]);
  const lastPressed = useRef<EventTarget | null>(null);
  const point = (event: Press) => {
    const thing = story && thingAt(event.target, story, scene);
    if (!thing || (event.target as Element).closest("textarea, input")) return;
    event.preventDefault();
    const [of, nth] = (event.target as Element).closest<HTMLElement>("[data-picture-of]")?.dataset.pictureOf?.split(".") ?? [];
    setMenu({ x: event.clientX, y: event.clientY, thing, path: story.studio.clips[of ?? ""]?.pictures?.[Number(nth)]?.item });
  };
  const refer = (thing: { scene: string; line?: number; picture?: number }) => chat.refer?.(reference(story!, id, thing));
  // a picture of a scene goes into the library as one that lies on the canvas does: their row, their words, a copy
  const { folders } = useLibraryPlaces();
  const theirs = useTheirs();
  const toLibrary = (path?: string) => {
    if (!path) return [];
    const said = (what: string) => theirs(`plugin.canvas.canvas.actions.saveLibrary${what}`);
    return saveToEntry(folders, {
      id: "save",
      label: said(""),
      many: said(""),
      icon: <BookmarkPlus size={15} />,
      pick: (into) =>
        void project(id)
          .save({ files: [{ path, name: path.split("/").at(-1)! }], into })
          .then(
            () => toast(said("Added").replace("{place}", into.split("/").at(-1)!)),
            (error: Error) => toast(said("Failed").replace("{error}", error.message), { error: true }),
          ),
    });
  };
  // "What if…?" at a choice (board/Bars.tsx): the message box has the choice and the beginning of the sentence, the person writes the rest
  useEffect(() => {
    const ask = (event: Event) => {
      const scene = (event as CustomEvent<{ id: string }>).detail.id;
      if (story?.nodes[scene])
        chat.ask?.({
          text: by({ zh: "如果", en: "What if ", ja: "もし", ko: "만약에 ", es: "Y si " }),
          refs: [reference(story, id, { scene })],
        });
    };
    window.addEventListener("pominis:whatif", ask);
    return () => window.removeEventListener("pominis:whatif", ask);
  }, [story, id]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        document
          .querySelector<HTMLElement>("[data-page-front] [data-editor-fullscreen], [data-titlebar] [data-editor-fullscreen]")
          ?.click();
        return;
      } // theirs has no key
      if (
        !(event.metaKey || event.ctrlKey) ||
        !middle.shown ||
        !story ||
        document.querySelector("dialog[open], [role=dialog][aria-modal=true]")
      )
        return;
      const at = event.target instanceof Element ? event.target : document.body;
      if (event.key.toLowerCase() !== "l" || at.closest("[data-studio-host-panel]")) return;
      const thing = thingAt(at === document.body ? lastPressed.current : at, story, scene);
      if (thing && !(window as any).pominisBoard?.canvas?.nodes.some((one: { selected?: boolean }) => one.selected)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        refer(thing);
      }
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  });
  /** The times from Cut on the scene's lines. `quiet`: nobody asked; nothing taken over what was written since, and what there is to say is handed back. */
  const back = async (from: string, quiet = false): Promise<{ taken: boolean; met: string } | null> => {
    try {
      const at = `projects/${encodeURIComponent(id)}/scenes/${from}/cut`;
      type Back = { ops: never[]; order?: unknown; same: boolean } & Pick<Looked, "changed" | "job">;
      let said = (await api(id).get(`${at}/back`)) as Back;
      let met = "";
      if (said.changed) {
        met = joinedSays(
          (await api(id).post(at, { title: story ? nameOf(story, from) : "" })) as Opened,
          quiet && story ? nameOf(story, from) : "",
        );
        said = (await api(id).get(`${at}/back`)) as Back;
      } // the scene has gone on in the story: the cut meets it first
      if (said.same || said.changed || said.job?.state === "making") {
        if (!quiet) toast(met || words.same);
        return { taken: false, met };
      }
      if (!shown.doc?.edit(said.ops)) return notTaken(from);
      if (!quiet) toast([met, words.taken].filter(Boolean).join(" "));
      await shown.doc?.flush();
      void api(id)
        .post(`${at}/taken`, { order: said.order })
        .catch(() => {});
      /* one after the other there: Cut opened again waits for it */ return { taken: true, met };
    } catch {
      return notTaken(from);
    }
  };
  /** Nothing somebody has cut goes without a word: it is tried again when this page is opened next. */
  const notTaken = (from: string) => {
    if (story?.nodes[from]) toast(words.notTaken(nameOf(story, from)), { error: true });
    cutOpen.set(id, (cutOpen.get(id) ?? new Set()).add(from));
    return null;
  };
  const save = doc?.saveState;
  const conversation = useContext(ConversationScope);
  return (
    <>
      {middle.slot &&
        createPortal(
          <div className="pof-main" onContextMenu={point} onPointerDown={(event) => (lastPressed.current = event.target)}>
            <div
              className="cw-workspace"
              ref={frame}
              data-story-chat="alone"
              data-writing={left.length && byOutline && !progress?.part ? "" : undefined}
            >
              {ready && middle.shown && <Canvas id={id} conversation={conversation} />}
              {waiting && (
                <div className="pominis pof-over">
                  <Waiting />
                </div>
              )}
              {opening && (
                <div className="pominis pof-over pof-opening" role="status">
                  <p>
                    <span className="ps-spinner" aria-hidden="true" /> {words.openingCut}
                  </p>
                </div>
              )}
              {(asking || reading) && (
                <Outline
                  id={id}
                  progress={progress!}
                  working={working}
                  past={!asking || progress?.mode === "auto"}
                  slot={slot}
                  onShut={board}
                />
              )}
            </div>
            {!video && (
              <StatusLine
                id={id}
                story={seen}
                save={save ?? "saved"}
                writing={
                  left.length && byOutline && progress?.story
                    ? { made: progress.story.scenes.length - left.length, of: progress.story.scenes.length }
                    : null
                }
                outline={drawn !== null && !asking}
                over={reading ? "outline" : null}
                back={!waiting && scene && cut?.made && cut.changed ? () => void back(scene) : null}
              />
            )}
          </div>,
          middle.slot,
        )}
      {!video && <InChat id={id} working={working} talked={begun || story !== null} />}
      <ModelsButton id={id} />
      <Share id={id} story={seen} bar={OWNER} />
      {seen && <CutList home={id} />}
      {menu &&
        createPortal(
          <ContextMenu
            x={menu.x}
            y={menu.y}
            onClose={() => setMenu(null)}
            items={[
              { id: "refer", label: words.refer, shortcut: "⌘L", onSelect: () => refer(menu.thing) },
              ...toLibrary(menu.path),
              ...(menu.thing.line === undefined && menu.thing.picture === undefined
                ? withLine(onBoard.menu?.(menu.thing.scene) ?? [])
                : []),
            ]}
          />,
          document.body,
        )}
    </>
  );
}

const withLine = (rows: ContextMenuEntry[]): ContextMenuEntry[] => (rows.length ? [{ id: "card", separator: true }, ...rows] : []);
provideParts(OWNER, { settings: StorySettings }); // the wheel at the top right of Story opens them
/** OpenFilm's canvas, put into this page: it draws our cards among its own (StoryPage, by `window.pominisBoard`). */
const onBoard = ((window as { pominisBoard?: any }).pominisBoard ??= {});
onBoard.Story = StoryPage;
function Canvas({ id, conversation }: { id: string; conversation: string | null | undefined }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off = false;
    let element: HTMLElement | null = null;
    void onBoard.element().then((tag: string) => {
      if (off || !place.current) return;
      element = document.createElement(tag);
      element.setAttribute("project-id", id);
      if (conversation) element.setAttribute("conversation", conversation);
      place.current.append(element);
    });
    return () => {
      off = true;
      element?.remove();
    };
  }, [id, conversation]);
  // somebody has switched the canvas off (Library, Editors): then nothing draws the story here, and this says so
  const [off, setOff] = useState(false);
  useEffect(() => {
    const look = () => {
      if (place.current?.querySelector(".react-flow")) return setOff(false);
      void fetch("/api/plugins")
        .then((answer) => answer.json())
        .then(
          ({ plugins }: { plugins: { id: string; on: boolean }[] }) => setOff(plugins.find((one) => one.id === "canvas")?.on === false),
          () => {},
        );
    };
    const first = setTimeout(look, 600);
    const again = setInterval(look, 2500);
    return () => (clearTimeout(first), clearInterval(again));
  }, []);
  const words = bench();
  const on = () =>
    void fetch("/api/plugins/canvas", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ on: true }),
    }).then(() => location.reload());
  return (
    <div ref={place} className="pof-canvas">
      {off && (
        <div className="pominis pb-mishap" role="alert" data-testid="canvas-off">
          <p>{words.canvasOff}</p>
          <button type="button" autoFocus onClick={on}>
            {words.canvasOn}
          </button>
        </div>
      )}
    </div>
  );
}

let styled = false;
export default class PominisStory extends HTMLElement {
  private root: Root | null = null;
  connectedCallback() {
    if (this.root) return;
    if (!styled) {
      styled = true;
      const style = document.createElement("style");
      style.dataset.plugin = OWNER;
      style.textContent = css;
      document.head.append(style);
    }
    this.style.display = "contents";
    this.root = createRoot(this);
    this.draw();
  }
  static observedAttributes = ["conversation"];
  attributeChangedCallback() {
    this.draw();
  }
  private draw() {
    this.root?.render(
      <ConversationScope.Provider value={this.getAttribute("conversation")}>
        <Page id={this.getAttribute("project-id")!} />
      </ConversationScope.Provider>,
    );
  }
  disconnectedCallback() {
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.root?.unmount();
        this.root = null;
      }
    });
  }
}
