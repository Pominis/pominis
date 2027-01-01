/**
 * The checks panel: each finding as a plain sentence (message key and
 * parameters), the node it is about, and a one-click fix where the fix is
 * unambiguous. Pure.
 *
 * What everyday work on a story leaves behind has a sentence of its own here,
 * with the names the page uses. Every other finding is told with the sentence
 * the checkers print (`story.finding.<code>`), after the name of its node.
 *
 * Clip problems (`scene_no_clip`, `scene_stale`, `clip_aspect`) read the
 * scene's clip state (model/clips.ts), so the sentence says why a clip is
 * missing and the action fits it: "Choose a video" (bind another source),
 * "Render" (a timeline never rendered or stale, also when its text is in the
 * picture: opens "render all scenes") or, for a picture turned the
 * wrong way, turning the episode when most of its videos are that way, else
 * "Open timeline" or "Choose a video". Except for the turn, these actions are
 * handled by the page; `fixOps` returns null for them.
 */
import {
  LIMITS,
  TIMEOUT,
  cloneJson,
  links,
  people,
  undoOps,
  type Aspect,
  type ChoiceNode,
  type Finding,
  type FindingCode,
  type Op,
  type Patch,
  type Story,
} from "../core/index.ts";
import type { story as storyMessages } from "../../../i18n/messages/zh-CN/story.ts";
import { type SceneClip } from "./clips.ts";
import { speaksOps } from "./speakers.ts";
import { entryNodes, routeName } from "./graphView.ts";
import { thingName } from "./memory.ts";
import { plain, type Say } from "./storyText.ts";

export type StoryKey = keyof typeof storyMessages;
export type MessageArgs = Record<string, string | number>;

export type Fix =
  | { kind: "setDefault"; node: string; option: string }
  | { kind: "connect"; node: string; option?: string }
  | { kind: "setStart"; node: string }
  | { kind: "setTimer"; node: string }
  | { kind: "addOption"; node: string }
  | { kind: "unlink"; node: string; option?: string }
  | { kind: "linkClip"; node: string }
  | { kind: "setAspect"; aspect: Aspect }
  /** What the checker itself proposes. */
  | { kind: "patch"; patch: Patch[] }
  /** A name that was doubted is a person. */
  | { kind: "person"; node: string; name: string }
  /** Somebody who speaks and is not in the story's list yet. */
  | { kind: "speaks"; name: string };

export interface CheckItem {
  id: string;
  level: "error" | "warning";
  code: FindingCode;
  message: StoryKey;
  params: MessageArgs;
  /** Name of the node, said before a sentence that does not name it. */
  about?: string;
  node?: string;
  option?: string;
  route?: string;
  fix?: Fix;
  /** Label of the fix button (and its parameters). */
  fixLabel?: { key: StoryKey; params: MessageArgs };
  /** The other answer to a question. */
  other?: { fix: Fix; label: StoryKey };
}

/** How the page names things inside sentences (titles fall back to "Untitled ..."). */
export interface Names {
  title(node: string): string;
  /** A way on of a node: an option, "timeout", a case, "else", an outcome. */
  label(node: string, option: string): string;
  /** The scene's clip state, when known (clip problems then say why and offer the fitting action). */
  clip?(node: string): SceneClip | undefined;
}

const LINKS: readonly FindingCode[] = ["shape_link_missing", "shape_link_unknown"];

/** The story has no beginning (a way that starts badly is reported at the same place). */
const aboutStart = ({ code, place }: Finding) => place === "/start" && code.startsWith("shape_");

/** What is looked at, in the words of the "passed" list; `broken`: findings that speak against it. */
export const RULES: ReadonlyArray<{ key: StoryKey; broken(finding: Finding): boolean }> = [
  { key: "story.checks.rule.start", broken: aboutStart },
  { key: "story.checks.rule.links", broken: (item) => LINKS.includes(item.code) && !aboutStart(item) },
  {
    key: "story.checks.rule.defaults",
    broken: ({ code }) =>
      code === "shape_options" ||
      code === "shape_duplicate_id" ||
      code === "shape_timer" ||
      code === "shape_timer_path" ||
      code === "shape_default" ||
      code === "label_empty" ||
      code === "no_option",
  },
  {
    // while the form is broken or a way is missing, nobody can tell
    key: "story.checks.rule.endings",
    broken: ({ code, level }) =>
      (level === "error" && code.startsWith("shape_")) ||
      code === "dead_end" ||
      code === "dead_end_fallback" ||
      code === "never_ends" ||
      code === "instant_loop" ||
      code === "never_shown" ||
      code === "ending_unreachable",
  },
  {
    key: "story.checks.rule.clips",
    broken: ({ code }) => code === "scene_no_clip" || code === "scene_stale" || code === "clip_aspect" || code === "picture_missing",
  },
];

/** The rules no finding speaks against, for the "passed" list. */
export function passedRules(findings: readonly Finding[]): StoryKey[] {
  return RULES.filter((rule) => !findings.some(rule.broken)).map((rule) => rule.key);
}

/**
 * What needs a decision. Scenes that have no finished video yet, music that has
 * a name and no sound, and ways nobody has played are work still ahead, not questions: the way ahead at the bottom
 * of the page (stages.ts) counts them.
 */
export function openQuestions(items: readonly CheckItem[]): CheckItem[] {
  const ahead: readonly StoryKey[] = [
    "story.issue.scene_no_clip",
    "story.issue.scene_text_only",
    "story.issue.scene_no_clip.noMedia",
    "story.issue.scene_no_clip.unknown",
  ];
  return items.filter(
    (item) =>
      item.level === "error" ||
      (item.code !== "route_untested" && item.code !== "scene_stale" && item.code !== "music_missing" && !ahead.includes(item.message)),
  );
}

/** What the chip on the graph says: green only when the story could be published now. */
export type CheckState =
  | { tone: "error"; key: "story.checks.problems"; count: number }
  | { tone: "wait"; key: "story.checks.questions"; count: number }
  | { tone: "blank"; key: "story.checks.none" | "story.checks.unfinished" }
  | { tone: "blank"; key: "story.lacks.one" | "story.lacks.more"; params: { text: string; count: number } }
  | { tone: "ok"; key: "story.checks.passed" };

export function checkState(questions: readonly CheckItem[], publishErrors: number, unfinished = false): CheckState {
  const errors = questions.filter((item) => item.level === "error").length;
  if (errors) return { tone: "error", key: "story.checks.problems", count: errors };
  if (questions.length) return { tone: "wait", key: "story.checks.questions", count: questions.length };
  if (unfinished) return { tone: "blank", key: "story.checks.unfinished" };
  return publishErrors ? { tone: "blank", key: "story.checks.none" } : { tone: "ok", key: "story.checks.passed" };
}

/** Whether at least half of the scenes that have a video are turned the other way than the episode. */
function mostlyTurned(story: Story, names: Names): boolean {
  const clips = Object.keys(story.nodes)
    .flatMap((id) => names.clip?.(id)?.clip ?? [])
    .filter((clip) => clip.width && clip.height);
  const landscape = story.episode.aspect === "16:9";
  return clips.filter((clip) => clip.width! > clip.height! !== landscape).length * 2 >= clips.length;
}

/** The single scene a start fix would pick: the only scene nothing links into. */
export function startCandidate(story: Story): string | null {
  const scenes = entryNodes(story).filter((id) => story.nodes[id].kind === "scene");
  return scenes.length === 1 ? scenes[0] : null;
}

/** The option a default fix would pick: the first one everybody sees. */
function defaultCandidate(choice: ChoiceNode): string | undefined {
  return choice.options.find((option) => option.if === undefined)?.id;
}

/** Sentence of a missing clip by reason (no source) or by the scene's clip state. */
const NO_CLIP_KEYS: Record<string, StoryKey> = {
  no_source: "story.issue.scene_no_clip",
  item_missing: "story.issue.scene_no_clip.missing",
  wrong_kind: "story.issue.scene_no_clip.wrongKind.video",
  no_media: "story.issue.scene_no_clip.noMedia",
  unknown: "story.issue.scene_no_clip.unknown",
};

/** The way on whose link a finding is about: undefined for the one link of a scene or an ending. */
function wayAt(story: Story, finding: Finding): string | undefined {
  const node = finding.node === undefined ? undefined : story.nodes[finding.node];
  return node && links(node).find((link) => finding.place === `/nodes/${finding.node}${link.path}`)?.name;
}

export function checkItem(story: Story, finding: Finding, names: Names): CheckItem {
  const { code, node, option, params = {} } = finding;
  const item: CheckItem = {
    id: [code, finding.place, params.route ?? params.words ?? params.language ?? params.number ?? ""].join(":"),
    level: finding.level,
    code,
    message: `story.finding.${code}` as StoryKey,
    params: Object.fromEntries(Object.entries(params).map(([key, value]) => [key, typeof value === "number" ? value : String(value)])),
  };
  if (node !== undefined) item.node = node;
  if (option !== undefined) item.option = option;
  const title = node === undefined ? "" : names.title(node);
  const say = (message: StoryKey, args: MessageArgs = { title }) => {
    item.message = message;
    item.params = args;
  };
  const fix = (value: Fix, key: StoryKey, args: MessageArgs = {}) => {
    item.fix = value;
    item.fixLabel = { key, params: args };
  };
  const found = node === undefined ? undefined : story.nodes[node];
  const choice = found?.kind === "choice" ? (found as ChoiceNode) : null;
  if (finding.fix)
    fix(
      { kind: "patch", patch: finding.fix },
      finding.fix.every((step) => step.op === "remove") ? "story.checks.fix.remove" : "story.checks.fix.apply",
    );
  const fixStart = () => {
    const scene = startCandidate(story);
    if (scene) fix({ kind: "setStart", node: scene }, "story.checks.fix.start", { title: names.title(scene) });
  };
  const fixDefault = () => {
    const first = choice && defaultCandidate(choice);
    if (first) fix({ kind: "setDefault", node: node!, option: first }, "story.checks.fix.default", { label: names.label(node!, first) });
  };
  if (aboutStart(finding)) {
    delete item.node; // whatever the broken link says
    fixStart();
    if (LINKS.includes(code)) say("story.issue.start_missing", {});
    return item;
  }
  switch (code) {
    case "shape_link_unknown":
    case "shape_link_missing": {
      const way = wayAt(story, finding);
      const missing = code === "shape_link_missing";
      if (node === undefined) break;
      if (finding.place.endsWith("/visited")) {
        say("story.issue.rule_gone");
        break;
      }
      if (way === undefined) say(missing ? "story.issue.scene_no_next" : "story.issue.link_unknown");
      else
        say(
          missing
            ? choice && way !== TIMEOUT
              ? "story.issue.option_unlinked"
              : "story.issue.way_unlinked"
            : "story.issue.link_unknown_option",
          { title, label: names.label(node, way) },
        );
      const at = way === undefined ? { node } : { node, option: way };
      if (missing) fix({ kind: "connect", ...at }, "story.checks.fix.connect");
      else fix({ kind: "unlink", ...at }, "story.checks.fix.unlink");
      break;
    }
    case "shape_unknown_pick":
      say("story.issue.rule_gone");
      break;
    case "shape_options":
      say("story.issue.choice_options_count", { title, count: Number(params.count ?? 0), limit: LIMITS.options });
      if (!params.count && node !== undefined) fix({ kind: "addOption", node }, "story.checks.fix.addOption");
      break;
    case "label_empty":
      say("story.issue.choice_options_empty");
      break;
    case "shape_timer_path":
      if (choice && choice.default === undefined && !choice.timeout) say("story.issue.choice_no_default");
      if (choice?.timer !== undefined && !choice.timeout) fixDefault();
      break;
    case "shape_default":
      fixDefault();
      break;
    case "shape_timer":
      say("story.issue.choice_timer", { title, min: LIMITS.timerMin, max: LIMITS.timerMax });
      if (node !== undefined) fix({ kind: "setTimer", node }, "story.checks.fix.timer");
      break;
    case "never_shown":
    case "ending_unreachable":
      say("story.issue.unreachable");
      break;
    case "scene_no_clip": {
      const scene = node !== undefined ? names.clip?.(node) : undefined;
      const state = params.reason === "no_source" ? "no_source" : scene?.state ?? "unknown";
      if (state === "no_source" && found?.kind === "scene" && plain(story, (found as { text?: string }).text).trim())
        say("story.issue.scene_text_only");
      else say(NO_CLIP_KEYS[state] ?? "story.issue.scene_no_clip.unknown");
      if (found?.kind !== "scene") break;
      fix({ kind: "linkClip", node: node! }, "story.checks.fix.linkClip");
      break;
    }
    case "clip_aspect": {
      const portrait = Number(params.height) > Number(params.width);
      say(portrait ? "story.issue.clip_aspect_portrait" : "story.issue.clip_aspect_landscape", {
        title,
        size: `${Number(params.width)}×${Number(params.height)}`,
      });
      if (node === undefined) break;
      if (mostlyTurned(story, names))
        fix(
          { kind: "setAspect", aspect: portrait ? "9:16" : "16:9" },
          portrait ? "story.checks.fix.portrait" : "story.checks.fix.landscape",
        );
      else if (found?.kind === "scene") fix({ kind: "linkClip", node }, "story.checks.fix.linkClip");
      break;
    }
    case "name_doubtful":
      say("story.issue.name_doubtful", { name: String(params.name) });
      item.about = title;
      if (finding.fix) fix({ kind: "patch", patch: finding.fix }, "story.checks.fix.sentence");
      if (node !== undefined) item.other = { fix: { kind: "person", node, name: String(params.name) }, label: "story.checks.fix.person" };
      break;
    case "speaker_unknown":
      say("story.issue.speaker_unknown", { name: String(params.name) });
      item.about = title;
      fix({ kind: "speaks", name: String(params.name) }, "story.checks.fix.speaks", { name: String(params.name) });
      break;
    case "after_only":
      item.params = { name: thingName(story, String(params.name)) };
      break;
    case "route_untested":
      item.route = String(params.route ?? "");
      say(item.route === "_" ? "story.issue.route_untested_only" : "story.issue.route_untested", {
        key: routeName(story, item.route, (at, option) => names.label?.(at, option) ?? option),
      });
      break;
  }
  if (item.message.startsWith("story.finding.") && node !== undefined) item.about = title;
  return item;
}

/** The sentence of an item, its node named. */
export function checkText(item: CheckItem, t: Say): string {
  const text = t(item.message, item.params);
  return item.about === undefined ? text : t("story.issue.about", { title: item.about, text });
}

export function checkItems(story: Story, findings: readonly Finding[], names: Names): CheckItem[] {
  return findings.map((item) => checkItem(story, item, names));
}

/** `story` with a JSON Patch applied to it. */
function patched(story: Story, patch: readonly Patch[]): Story {
  const out = cloneJson(story);
  for (const { op, path, value } of patch) {
    const keys = path
      .slice(1)
      .split("/")
      .map((key) => key.replaceAll("~1", "/").replaceAll("~0", "~"));
    const last = keys.pop()!;
    const target = keys.reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], out) as Record<string, unknown>;
    if (Array.isArray(target)) target.splice(Number(last), op === "add" ? 0 : 1, ...(op === "remove" ? [] : [value]));
    else if (op === "remove") delete target[last];
    else target[last] = value;
  }
  return out;
}

/** Operations of a one-click fix; null for fixes that need the pointer (connect). */
export function fixOps(story: Story, fix: Fix, newOptionLabel = ""): Op[] | null {
  switch (fix.kind) {
    case "setDefault":
      return [{ op: "setDefault", node: fix.node, option: fix.option }];
    case "setStart":
      return [{ op: "setField", field: "start", value: fix.node }];
    case "setTimer":
      return [{ op: "setField", node: fix.node, field: "timer", value: 10 }];
    case "addOption":
      return [{ op: "addOption", node: fix.node, label: newOptionLabel }];
    case "unlink":
      if (story.nodes[fix.node]?.kind === "ending") return [{ op: "setField", node: fix.node, field: "after", value: null }];
      return [fix.option !== undefined ? { op: "disconnect", from: fix.node, option: fix.option } : { op: "disconnect", from: fix.node }];
    case "setAspect":
      return [{ op: "setField", field: "episode.aspect", value: fix.aspect }];
    case "patch":
      return undoOps(patched(story, fix.patch), story);
    case "person": {
      const { x } = story.nodes[fix.node];
      return [
        {
          op: "setField",
          node: fix.node,
          field: "x",
          value: { ...(typeof x === "object" ? x : {}), people: [...people(story, fix.node), fix.name] },
        },
      ];
    }
    case "speaks":
      return speaksOps(story, [fix.name]);
    case "connect":
    case "linkClip":
      return null;
  }
}
