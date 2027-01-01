/**
 * What the window of versions shows of a story, now and as it was: its name, how much there is, and every scene with its first picture and its
 * first line. OpenFilm plays a film there; a story has none, and its place said that every version could not be previewed. A version whose file
 * is damaged says so, so that one sees which one to go back to. A project without a story keeps what the film's plugin shows.
 */
import { useEffect, useState } from "react";
import { historyPreview, onParts, partNow, partsAll, project as filmProject, provideParts } from "openfilm/studio";
import { linesOf, openStory } from "ours:core";
import { OWNER } from "./host.ts";
import { useT } from "./i18n.ts";
import { told } from "./words.ts";
import { say as textOf } from "./say.ts";

type Short = {
  state: "ok" | "outline" | "broken";
  title?: string;
  scenes?: { id: string; title: string; /** Null: nobody has written it yet. */ line: string | null; picture: string | null }[];
  choices?: number;
  endings?: number;
};
/** What stands in a scene nobody has written yet (../leave.mjs `open`). */
const OPEN = /^\s*〔[a-z][a-z0-9_]*〕\s*$/;
/** The story in a folder of the project's files, as it is now or as it was; "none": there is no story in it. */
async function shortOf(folder: string): Promise<Short | "none"> {
  const file = await fetch(`${folder}story/story.json`, { cache: "no-store" });
  if (!file.ok) return (await fetch(`${folder}story/outline.json`, { cache: "no-store" })).ok ? { state: "outline" } : "none";
  let story;
  try {
    const opened = openStory(JSON.parse(await file.text()));
    story = opened.ok ? opened.story : null;
  } catch {
    story = null;
  }
  if (!story) return { state: "broken" };
  const nodes = Object.entries(story.nodes) as [string, { kind: string; title?: unknown; text?: unknown }][];
  const count = (kind: string) => nodes.filter(([, node]) => node.kind === kind).length;
  return {
    state: "ok",
    title: textOf(story, story.episode.title),
    choices: count("choice"),
    endings: count("ending"),
    scenes: nodes
      .filter(([, node]) => node.kind === "scene")
      .map(([id, node]) => ({
        id,
        title: textOf(story, node.title) || id.toUpperCase(),
        line: OPEN.test(textOf(story, node.text)) ? null : linesOf(textOf(story, node.text))[0]?.whole ?? "",
        picture: story.studio.clips[id]?.pictures?.[0]?.item ?? null,
      })),
  };
}
const WORDS = {
  zh: {
    size: (one: Short) => `${one.scenes!.length} 场 · ${one.choices} 个选择 · ${one.endings} 个结局`,
    unwritten: "待编写",
    outline: "此版本仅有大纲，尚无故事。",
    broken: "此版本的故事文件已损坏，无法打开。请在左侧选择更早的版本。",
    brokenNow: "当前故事文件已损坏，无法打开。请在左侧选择历史版本，再点击「恢复此版本」。",
    reading: "正在读取此版本",
    failed: "无法读取此版本。",
  },
  en: {
    size: (one: Short) => `${one.scenes!.length} scenes · ${one.choices} choices · ${one.endings} endings`,
    unwritten: "Not written yet",
    outline: "Only the outline was there; the story had not been written yet.",
    broken: "The story file of this version is damaged. Choose an earlier one at the left.",
    brokenNow: "The story file is damaged. Choose an earlier version at the left and restore it.",
    reading: "Reading this version",
    failed: "This version could not be read.",
  },
};

export type VersionWords = (typeof WORDS)["zh"];
function VersionPreview({ projectId, commit }: { projectId: string; commit: string | null }) {
  useT();
  const say: VersionWords = told("version", WORDS.zh, WORDS.en);
  const [said, set] = useState<Short | "failed" | "none" | null>(null);
  useEffect(() => {
    let off = false;
    set(null);
    const read = async (): Promise<Short | "failed" | "none"> => {
      if (!commit) return shortOf(filmProject(projectId).get()?.film ?? "");
      const answer = await historyPreview(projectId, commit);
      return answer.ok ? shortOf((answer.body as unknown as { folder: string }).folder) : "failed";
    };
    void read()
      .catch(() => "failed" as const)
      .then((value) => {
        if (!off) set(value);
      });
    return () => {
      off = true;
    };
  }, [projectId, commit]);
  if (said === "none") {
    const Film = partsAll("history.preview")
      .filter((one) => one !== VersionPreview)
      .at(-1);
    return Film ? <Film projectId={projectId} commit={commit} /> : <div />;
  }
  if (said === null || said === "failed" || said.state !== "ok")
    return (
      <div
        className="pominis pof-version"
        data-testid="version"
        data-state={said === null ? "reading" : said === "failed" ? said : said.state}
      >
        <p role="status">
          {said === null
            ? say.reading
            : said === "failed"
            ? say.failed
            : said.state === "outline"
            ? say.outline
            : commit
            ? say.broken
            : say.brokenNow}
        </p>
      </div>
    );
  const base = filmProject(projectId).get()?.film ?? "";
  return (
    <div className="pominis pof-version" data-testid="version" data-state="ok">
      <h3>{said.title}</h3>
      <p>{say.size(said)}</p>
      <ol>
        {said.scenes!.map((one) => (
          <li key={one.id}>
            <i>{one.picture && <img src={base + encodeURI(one.picture)} alt="" loading="lazy" />}</i>
            <div>
              <b>{one.title}</b>
              <span>{one.line ?? say.unwritten}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
/** The last one to fill the place has it: ours stays in front of the film's, whichever of the two is there first. */
const front = () => {
  if (partNow("history.preview") !== VersionPreview) provideParts(`${OWNER}.versions`, { "history.preview": VersionPreview });
};
onParts(front);
front();
