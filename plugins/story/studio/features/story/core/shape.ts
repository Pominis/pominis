/**
 * Shape: does a story follow sections 2 to 5 of the format? What it must
 * say, change by change: story-kit/fixtures/shape.json.
 *
 * The check never throws and looks at one rule at a time, so a file with ten
 * mistakes gives ten findings. Two mistakes hide the rest: a file that is not
 * this format, and values no file can hold.
 */
import {
  AI_MARKS,
  ASPECTS,
  CARRY,
  CAST_KINDS,
  CHOICE_AT,
  CORE_KINDS,
  FORMAT,
  FORMAT_VERSION,
  LIMITS,
  MESSAGE,
  OPERATORS,
  OTHERWISE,
  PLACES,
  SILENCE,
  TIMEOUT,
  VARIABLE_TYPES,
  type ExtensionNode,
  type JsonObject,
  type StoryNode,
} from "./format.ts";
import { finding, sortFindings, type Finding, type FindingCode, type Patch } from "./findings.ts";
import { hasOwn, isFiniteNumber, isObject, own, pointer, unstorable } from "./json.ts";
import { links } from "./graph.ts";
import { linesOf } from "./lines.ts";

export const ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
export const STORY_ID_PATTERN = /^[a-z0-9]{4,64}$/;
/** Longest language tag (BCP 47). */
export const LANGUAGE_MAX = 35;
/** Language, optional script, optional region, optional variants; upper and lower case are the same. */
export const LANGUAGE_PATTERN =
  /^[A-Za-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|[0-9]{3}))?(?:-(?:[A-Za-z0-9]{5,8}|[0-9][A-Za-z0-9]{3}))*$/;
const EXTENSION_PATTERN = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/;
const PATH_PART = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const WINDOWS_NAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const HASH_PATTERN = /^[0-9a-f]{64}$/;
/** An option of a choice, as `picked` names one. */
const PICK_PATTERN = /^[a-z][a-z0-9_]{0,31}\.[a-z][a-z0-9_]{0,31}$/;
/** What a viewer may open: https, a plain host (nothing before an "@" that looks like one), and signs a browser writes itself. */
const ADDRESS_PATTERN = /^https:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?(?:[/?#](?:(?![<>"'`\\])[!-~])*)?$/;

/** Checks a file that something in the package names. */
type Use = (value: unknown, place: string, kind: keyof typeof PLACES, limit?: number) => void;

/** Every field the format knows; "!" marks a required one. Links have a finding of their own. */
const FIELDS = {
  top: "$schema format! formatVersion! storyId url series episode! languages! credits parents cover seconds people variables start nodes! notes clips pictures music sounds voices files x",
  published:
    "$schema format! formatVersion! storyId! url series episode! languages! credits parents cover seconds people variables start nodes! notes clips! pictures music sounds voices files! x",
  series: "id! title! x",
  episode: "title! aspect! id number synopsis genre next x",
  languages: "default! text x",
  credits: "author url license remix ai sources tool x",
  tool: "name! url x",
  parent: "storyId title! author url options x",
  source: "name! by license url x",
  person: "name! x",
  notes: "truth style cast x",
  member: "name! kind you about look picture voice voices x",
  voice: "service! id! name x",
  int: "type! initial! min! max! carry x",
  bool: "type! initial! carry x",
  enum: "type! initial! values! carry x",
  scene: "kind! title text music do next choiceAt x",
  choice: "kind! title prompt timer default timeout options! x",
  option: "id! label! place to do if otherwise lockedText notice x",
  path: "to do x",
  branch: "kind! title cases! else x",
  case: "if! to x",
  ending: "kind! title! summary author do hidden setback continues next remarks after x",
  remark: "by! text! if x",
  extension: "kind! version! title config outcomes! fallback! x",
  fallback: "outcome! text! x",
  set: "set! to! once x",
  add: "add! by! once x",
  clip: "file! seconds! captions spoken music captionLook x",
  captionLook: "all own x",
  picture: "file! video from at stays dissolve alt x",
  loop: "file! seconds! x",
  sound: "file! from at loop seconds x",
  file: "path! bytes! sha256! seconds x",
  message: "character! message! replies! x",
  reply: "id! label! answer x",
} as const;

/** The fields a node of this kind can have, `kind` itself left out; "option" for the options of a choice. */
export function fieldsOf(kind: string): string[] {
  const fields: string =
    kind === "option" || (CORE_KINDS as readonly string[]).includes(kind) ? FIELDS[kind as "option"] : FIELDS.extension;
  return fields
    .replaceAll("!", "")
    .split(" ")
    .filter((name) => name !== "kind");
}

const CONDITION_FIELDS = {
  all: "all x",
  any: "any x",
  not: "not x",
  visited: "visited x",
  picked: "picked x",
  var: "var is! value other x",
} as const;
type ConditionForm = keyof typeof CONDITION_FIELDS;
const CONDITION_FORMS = Object.keys(CONDITION_FIELDS) as ConditionForm[];

/** With one of these the parts of a story do not have the types the other rules rely on. */
const UNREADABLE: readonly FindingCode[] = ["shape_format", "shape_type", "shape_encoding", "shape_required", "shape_kind"];

export interface ShapeOptions {
  /** A published story also needs `storyId`, `clips` and `files`; without this a draft is accepted. */
  published?: boolean;
  /** Size of the file, when it is known. */
  bytes?: number;
}

/** Whether this is a BCP 47 language tag: `en`, `zh-Hans`, `pt-BR`. */
export function isLanguageTag(value: unknown): value is string {
  return typeof value === "string" && value.length <= LANGUAGE_MAX && LANGUAGE_PATTERN.test(value);
}

/** Whether a viewer may open this address: https, a plain host, and characters encoded as a browser writes them. */
export function isAddress(value: unknown): value is string {
  return typeof value === "string" && value.length <= LIMITS.urlLength && ADDRESS_PATTERN.test(value);
}

/** Length in characters as people count them (code points), the same in both languages. */
export function textLength(value: string): number {
  return Array.from(value).length;
}

export function isWhole(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value);
}

/** Whether a name is a valid path in a package: below its folder, in characters that every system and web host accepts. The player requests nothing else. */
export function isPackagePath(value: string): boolean {
  if (value.length > LIMITS.pathLength) return false;
  return value.split("/").every((part) => PATH_PART.test(part) && !part.endsWith(".") && !WINDOWS_NAMES.test(part));
}

/** Whether this is a share: 0 to 1. */
export function isShare(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 1;
}

/**
 * Pictures come one after the other: the first with the beginning of line 1, each other one at a later line, or later
 * in the same. What is wrong with [line, share] after the picture `before`; null: nothing.
 */
export function misplaced([line, at]: readonly [number, number], before: readonly [number, number] | null): "line" | "at" | null {
  if (before === null ? line !== 1 : line < before[0]) return "line";
  return !isShare(at) || (before === null ? at !== 0 : line === before[0] && at <= before[1]) ? "at" : null;
}

/** Whether a node can have pictures: a scene, and `std.message` (the face of who writes). */
export function hasPictures(node: { kind?: unknown }): boolean {
  return node.kind === "scene" || node.kind === MESSAGE;
}

/** The names after the dot that `picked` may use for a node. */
export function pickNames(node: unknown): string[] {
  if (!isObject(node)) return [];
  if (isObject(node.outcomes)) return Object.keys(node.outcomes);
  const options = Array.isArray(node.options) ? node.options : [];
  const ids = options.flatMap((option) => (isObject(option) && typeof option.id === "string" ? [option.id] : []));
  return node.timeout === undefined ? ids : [...ids, TIMEOUT];
}

/** How many letters are to be changed, added, left out or swapped with the next one to make one name of the other. */
function apart(a: string, b: string): number {
  let [older, old]: number[][] = [[], Array.from({ length: b.length + 1 }, (_, at) => at)];
  for (let i = 1; i <= a.length; i += 1) {
    const now = [i];
    for (let j = 1; j <= b.length; j += 1) {
      now[j] = Math.min(old[j] + 1, now[j - 1] + 1, old[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], older[j - 2] + 1);
    }
    [older, old] = [old, now];
  }
  return old[b.length];
}
/** The name somebody may have meant who has written `wrong`: { near }, for a finding's `params`; {} when none looks like it. */
function meant(wrong: string, names: readonly string[]): { near?: string } {
  const most = wrong.length > 4 ? 2 : 1;
  let best: { near?: string; far: number } = { far: most + 1 };
  if (wrong.length <= 64)
    for (const near of names)
      if (Math.abs(near.length - wrong.length) <= most) {
        const far = apart(wrong.toLowerCase(), near.toLowerCase());
        if (far < best.far) best = { near, far };
      }
  return best.near === undefined ? {} : { near: best.near };
}

/** Everything wrong with the shape of a story: sections 2 to 5 and 9 of the format. Accepts any value and never throws. `published`: check it as a package, which has `storyId`, `clips` and `files`; `bytes`: the size of its file. */
export function checkShape(raw: unknown, options: ShapeOptions = {}): Finding[] {
  const check = new ShapeCheck(raw);
  check.run(options);
  return sortFindings(check.findings);
}

class ShapeCheck {
  readonly findings: Finding[] = [];
  private readonly raw: unknown;
  private language: string | undefined;
  private nodes: JsonObject = {};
  private variables: JsonObject = {};

  constructor(raw: unknown) {
    this.raw = raw;
  }

  run({ published = false, bytes }: ShapeOptions): void {
    const doc = this.raw;
    if (!isObject(doc)) return this.type("", "object");
    if (doc.format !== FORMAT) return this.say("shape_format", "/format");
    if (doc.formatVersion !== FORMAT_VERSION) return this.say("shape_format", "/formatVersion");
    for (const { place, broken } of unstorable(doc, LIMITS.levels)) {
      if (broken === "text") this.say("shape_encoding", place);
      else if (broken === "depth") this.say("shape_depth", place, { limit: LIMITS.levels });
      else this.type(place, broken);
    }
    if (this.findings.length) return;
    if (bytes !== undefined && bytes > LIMITS.manifestBytes) this.say("shape_size", "", { bytes, limit: LIMITS.manifestBytes });

    this.object(doc, "", published ? FIELDS.published : FIELDS.top);
    if (isObject(doc.languages) && isLanguageTag(doc.languages.default)) this.language = doc.languages.default;
    if (isObject(doc.nodes)) this.nodes = doc.nodes;
    if (isObject(doc.variables)) this.variables = doc.variables;
    this.string(doc.$schema, "/$schema");
    this.storyId(doc.storyId, "/storyId");
    this.series(doc.series);
    this.episode(doc.episode);
    this.languages(doc.languages);
    this.credits(doc.credits);
    this.address(doc.url, "/url");
    this.span(doc.seconds);
    this.parents(doc.parents, doc.storyId);
    this.people(doc.people);
    this.each(doc.variables, "/variables", LIMITS.variables, (value, place) => this.variable(value, place));
    this.each(doc.nodes, "/nodes", LIMITS.nodes, (value, place) => this.node(value, place));
    this.link(doc.start, "/start");
    if (typeof doc.start === "string") {
      const start = own(this.nodes, doc.start);
      if (isObject(start) && start.kind === "ending") this.say("shape_start", "/start");
    }
    if (!this.findings.some((item) => UNREADABLE.includes(item.code))) this.afterParts(doc);
    this.media(doc);
  }

  // ---------------------------------------------------------------- small readers

  private say(code: FindingCode, place: string, params?: Record<string, unknown>, fix?: Patch[]): void {
    this.findings.push(finding(this.raw, code === "shape_unknown_field" ? "warning" : "error", code, place, params, fix));
  }

  private type(place: string, expected: string): void {
    this.say("shape_type", place, { field: lastPart(place), expected });
  }

  /** Known and required fields of an object. */
  private object(value: unknown, place: string, fields: string): JsonObject | undefined {
    if (!isObject(value)) return void this.type(place, "object");
    const names = fields.split(" ");
    for (const key of Object.keys(value)) {
      if (names.includes(key) || names.includes(`${key}!`)) continue;
      const at = pointer(place, key);
      const free = names.map((name) => name.replace("!", "")).filter((name) => value[name] === undefined);
      this.say("shape_unknown_field", at, { field: key, ...meant(key, free) }, [{ op: "remove", path: at }]);
    }
    for (const name of names) {
      if (!name.endsWith("!")) continue;
      const key = name.slice(0, -1);
      if (value[key] === undefined) this.say("shape_required", pointer(place, key), { field: key });
    }
    return value;
  }

  private list(value: unknown, place: string): unknown[] {
    if (value === undefined) return [];
    if (Array.isArray(value)) return value;
    this.type(place, "list");
    return [];
  }

  private each(value: unknown, place: string, limit: number, visit: (value: unknown, place: string) => void): void {
    if (value === undefined) return;
    if (!isObject(value)) return this.type(place, "object");
    const ids = Object.keys(value);
    if (ids.length > limit) this.say("shape_limit", place, { field: lastPart(place), count: ids.length, limit });
    for (const id of ids) {
      this.id(id, pointer(place, id));
      visit(value[id], pointer(place, id));
    }
  }

  private string(value: unknown, place: string): value is string {
    if (typeof value === "string") return true;
    if (value !== undefined) this.type(place, "string");
    return false;
  }

  private boolean(value: unknown, place: string): void {
    if (value !== undefined && typeof value !== "boolean") this.type(place, "boolean");
  }

  /** A whole number of at least `least`. */
  private whole(value: unknown, place: string, least = -Infinity): value is number {
    if (isWhole(value) && value >= least) return true;
    if (value !== undefined) this.type(place, "integer");
    return false;
  }

  private oneOf(value: unknown, place: string, allowed: readonly unknown[]): boolean {
    if (value === undefined) return false;
    if (allowed.includes(value)) return true;
    this.say("shape_value", place, { field: lastPart(place), allowed: allowed.join(", ") });
    return false;
  }

  private id(value: unknown, place: string): void {
    if (this.string(value, place) && !ID_PATTERN.test(value)) this.say("shape_id", place, { id: value });
  }

  private storyId(value: unknown, place: string): void {
    if (this.string(value, place) && !STORY_ID_PATTERN.test(value)) this.say("shape_story_id", place, { id: value });
  }

  private address(value: unknown, place: string): void {
    if (this.string(value, place) && !isAddress(value)) this.say("shape_url", place, { limit: LIMITS.urlLength });
  }

  private tag(value: unknown, place: string): void {
    if (this.string(value, place) && !isLanguageTag(value)) this.say("shape_language", place, { language: value });
  }

  private text(value: unknown, place: string, limit: number = LIMITS.textLength): void {
    if (value === undefined) return;
    const measure = (text: string, at: string) => {
      const length = textLength(text);
      if (length > limit) this.say("shape_text_length", at, { length, limit });
    };
    if (typeof value === "string") return measure(value, place);
    if (!isObject(value)) return this.type(place, "text");
    for (const [tag, item] of Object.entries(value)) {
      const at = pointer(place, tag);
      this.tag(tag, at);
      if (this.string(item, at)) measure(item, at);
    }
    if (this.language !== undefined && !hasOwn(value, this.language)) this.say("shape_text_default", place, { language: this.language });
  }

  /** A link to a node; `needed` links may not be missing. */
  private link(value: unknown, place: string, needed = true): void {
    if (value === undefined) {
      if (needed) this.say("shape_link_missing", place, { field: lastPart(place) });
    } else if (this.string(value, place) && !hasOwn(this.nodes, value))
      this.say("shape_link_unknown", place, { to: value, ...meant(value, Object.keys(this.nodes)) });
  }

  // ---------------------------------------------------------------- section 2

  private series(value: unknown): void {
    if (value === undefined) return;
    const series = this.object(value, "/series", FIELDS.series);
    if (!series) return;
    this.id(series.id, "/series/id");
    this.text(series.title, "/series/title");
  }

  private episode(value: unknown): void {
    if (value === undefined) return;
    const episode = this.object(value, "/episode", FIELDS.episode);
    if (!episode) return;
    this.text(episode.title, "/episode/title");
    this.oneOf(episode.aspect, "/episode/aspect", ASPECTS);
    this.id(episode.id, "/episode/id");
    this.whole(episode.number, "/episode/number");
    this.text(episode.synopsis, "/episode/synopsis");
    this.text(episode.genre, "/episode/genre", LIMITS.labelLength);
    this.storyId(episode.next, "/episode/next");
  }

  private languages(value: unknown): void {
    if (value === undefined) return;
    const languages = this.object(value, "/languages", FIELDS.languages);
    if (!languages) return;
    this.tag(languages.default, "/languages/default");
    this.list(languages.text, "/languages/text").forEach((tag, index) => this.tag(tag, `/languages/text/${index}`));
  }

  private credits(value: unknown): void {
    if (value === undefined) return;
    const credits = this.object(value, "/credits", FIELDS.credits);
    if (!credits) return;
    this.text(credits.author, "/credits/author");
    this.address(credits.url, "/credits/url");
    this.string(credits.license, "/credits/license");
    this.boolean(credits.remix, "/credits/remix");
    this.oneOf(credits.ai, "/credits/ai", AI_MARKS);
    const tool = credits.tool === undefined ? null : this.object(credits.tool, "/credits/tool", FIELDS.tool);
    if (tool) {
      this.text(tool.name, "/credits/tool/name", LIMITS.labelLength);
      this.address(tool.url, "/credits/tool/url");
    }
    this.list(credits.sources, "/credits/sources").forEach((item, index) => {
      const at = `/credits/sources/${index}`;
      const source = this.object(item, at, FIELDS.source);
      if (!source) return;
      this.text(source.name, `${at}/name`);
      for (const field of ["by", "license", "url"] as const) this.string(source[field], `${at}/${field}`);
    });
  }

  /** The line of stories it comes from. Where an option is gone meanwhile nothing is wrong: it only says less. */
  private parents(value: unknown, mine: unknown): void {
    const parents = this.list(value, "/parents");
    if (parents.length > LIMITS.parents)
      this.say("shape_limit", "/parents", { field: "parents", count: parents.length, limit: LIMITS.parents });
    parents.forEach((item, index) => {
      const at = `/parents/${index}`;
      const parent = this.object(item, at, FIELDS.parent);
      if (!parent) return;
      this.storyId(parent.storyId, `${at}/storyId`);
      if (parent.storyId !== undefined && parent.storyId === mine)
        this.say("shape_own_parent", "/storyId", undefined, [{ op: "remove", path: "/storyId" }]);
      this.text(parent.title, `${at}/title`);
      this.text(parent.author, `${at}/author`, LIMITS.labelLength);
      this.address(parent.url, `${at}/url`);
      const options = this.list(parent.options, `${at}/options`);
      if (options.length > LIMITS.parentOptions)
        this.say("shape_limit", `${at}/options`, { field: "options", count: options.length, limit: LIMITS.parentOptions });
      options.forEach((option, n) => {
        if (this.string(option, `${at}/options/${n}`) && !PICK_PATTERN.test(option))
          this.say("shape_id", `${at}/options/${n}`, { id: option });
      });
    });
  }

  private people(value: unknown): void {
    const people = this.list(value, "/people");
    if (people.length > LIMITS.people) this.say("shape_limit", "/people", { field: "people", count: people.length, limit: LIMITS.people });
    people.forEach((item, index) => {
      const at = `/people/${index}`;
      const person = this.object(item, at, FIELDS.person);
      if (person) this.text(person.name, `${at}/name`, LIMITS.labelLength);
    });
  }

  private variable(value: unknown, place: string): void {
    if (!isObject(value)) return this.type(place, "object");
    if (value.type === undefined) return this.say("shape_required", `${place}/type`, { field: "type" });
    if (!this.oneOf(value.type, `${place}/type`, VARIABLE_TYPES)) return;
    this.object(value, place, FIELDS[value.type as (typeof VARIABLE_TYPES)[number]]);
    this.oneOf(value.carry, `${place}/carry`, CARRY);
    const { initial } = value;
    if (value.type === "bool") this.boolean(initial, `${place}/initial`);
    else if (value.type === "int") {
      const whole = (["initial", "min", "max"] as const).filter((key) => this.whole(value[key], `${place}/${key}`));
      if (whole.length < 3) return;
      const [min, max, first] = [value.min as number, value.max as number, initial as number];
      const spanOk = min <= max && max - min <= LIMITS.intSpan;
      if (spanOk && first >= min && first <= max) return;
      const fix: Patch[] | undefined = spanOk
        ? [{ op: "replace", path: `${place}/initial`, value: Math.max(min, Math.min(max, first)) }]
        : undefined;
      this.say("shape_range", place, { min, max, initial: first, limit: LIMITS.intSpan }, fix);
    } else {
      const values = this.list(value.values, `${place}/values`);
      values.forEach((item, index) => this.id(item, `${place}/values/${index}`));
      this.string(initial, `${place}/initial`);
      if (value.values === undefined || initial === undefined) return;
      const names = new Set(values.filter((item) => typeof item === "string"));
      if (names.size !== values.length || names.size < 2 || names.size > LIMITS.enumValues || !values.includes(initial)) {
        this.say("shape_enum", place, { limit: LIMITS.enumValues });
      }
    }
  }

  // ---------------------------------------------------------------- section 3

  private node(value: unknown, place: string): void {
    if (!isObject(value)) return this.type(place, "object");
    const kind = value.kind;
    if (kind === undefined) return this.say("shape_required", `${place}/kind`, { field: "kind" });
    if (!this.string(kind, `${place}/kind`)) return;
    const core = (CORE_KINDS as readonly string[]).includes(kind);
    if (!core && !EXTENSION_PATTERN.test(kind)) return this.say("shape_kind", `${place}/kind`, { kind });
    this.object(value, place, core ? FIELDS[kind as (typeof CORE_KINDS)[number]] : FIELDS.extension);
    this.text(value.title, `${place}/title`);
    if (kind === "scene") this.scene(value, place);
    else if (kind === "choice") this.choice(value, place);
    else if (kind === "branch") this.branch(value, place);
    else if (kind === "ending") this.ending(value, place);
    else this.extension(value, place);
  }

  private scene(node: JsonObject, place: string): void {
    this.text(node.text, `${place}/text`);
    this.id(node.music, `${place}/music`);
    this.changes(node.do, `${place}/do`);
    this.link(node.next, `${place}/next`);
    this.oneOf(node.choiceAt, `${place}/choiceAt`, CHOICE_AT);
  }

  private choice(node: JsonObject, place: string): void {
    this.text(node.prompt, `${place}/prompt`, LIMITS.promptLength);
    const options = this.list(node.options, `${place}/options`);
    if (Array.isArray(node.options) && (options.length < 1 || options.length > LIMITS.options)) {
      this.say("shape_options", `${place}/options`, { count: options.length, limit: LIMITS.options });
    }
    const seen = new Set<string>();
    options.forEach((option, index) => this.option(option, `${place}/options/${index}`, seen));
    const free = options.flatMap((option) =>
      isObject(option) && option.if === undefined && typeof option.id === "string" ? [option.id] : [],
    );

    const { timer } = node;
    const timed = timer !== undefined;
    if (timed && !isFiniteNumber(timer)) this.type(`${place}/timer`, "integer");
    else if (timed && !(isWhole(timer) && timer >= LIMITS.timerMin && timer <= LIMITS.timerMax)) {
      const near = Math.max(LIMITS.timerMin, Math.min(LIMITS.timerMax, Math.floor(timer + 0.5)));
      this.say("shape_timer", `${place}/timer`, { min: LIMITS.timerMin, max: LIMITS.timerMax }, [
        { op: "replace", path: `${place}/timer`, value: near },
      ]);
    }
    if (this.string(node.default, `${place}/default`) && !free.includes(node.default)) {
      const fix: Patch[] | undefined = free.length ? [{ op: "replace", path: `${place}/default`, value: free[0] }] : undefined;
      this.say("shape_default", `${place}/default`, { default: node.default }, fix);
    }
    const own = node.default !== undefined;
    const late = node.timeout !== undefined;
    if (timed ? own === late : late) {
      let fix: Patch[] | undefined;
      if (!timed) fix = [{ op: "add", path: `${place}/timer`, value: 10 }];
      else if (!own && free.length) fix = [{ op: "add", path: `${place}/default`, value: free[0] }];
      this.say("shape_timer_path", place, undefined, fix);
    }
    if (late) this.path(node.timeout, `${place}/timeout`);
  }

  private option(value: unknown, place: string, seen: Set<string>): void {
    const option = this.object(value, place, FIELDS.option);
    if (!option) return;
    this.id(option.id, `${place}/id`);
    if (typeof option.id === "string") {
      if (option.id === TIMEOUT) this.say("shape_reserved_id", `${place}/id`, { id: TIMEOUT });
      if (seen.has(option.id)) this.say("shape_duplicate_id", `${place}/id`, { id: option.id });
      seen.add(option.id);
    }
    this.text(option.label, `${place}/label`, LIMITS.labelLength);
    const { place: spot } = option;
    if (spot !== undefined && !(Array.isArray(spot) && spot.length === 2 && spot.every(isShare)))
      this.say("shape_option_place", `${place}/place`);
    this.text(option.lockedText, `${place}/lockedText`, LIMITS.labelLength);
    this.text(option.notice, `${place}/notice`, LIMITS.promptLength);
    this.oneOf(option.otherwise, `${place}/otherwise`, OTHERWISE);
    if (option.if !== undefined) this.condition(option.if, `${place}/if`);
    this.link(option.to, `${place}/to`);
    this.changes(option.do, `${place}/do`);
  }

  private path(value: unknown, place: string): void {
    const path = this.object(value, place, FIELDS.path);
    if (!path) return;
    this.link(path.to, `${place}/to`);
    this.changes(path.do, `${place}/do`);
  }

  private branch(node: JsonObject, place: string): void {
    this.list(node.cases, `${place}/cases`).forEach((item, index) => {
      const at = `${place}/cases/${index}`;
      const found = this.object(item, at, FIELDS.case);
      if (!found) return;
      if (found.if !== undefined) this.condition(found.if, `${at}/if`);
      this.link(found.to, `${at}/to`);
    });
    this.link(node.else, `${place}/else`);
  }

  private ending(node: JsonObject, place: string): void {
    this.text(node.summary, `${place}/summary`);
    this.text(node.author, `${place}/author`, LIMITS.labelLength);
    this.changes(node.do, `${place}/do`);
    this.boolean(node.hidden, `${place}/hidden`);
    this.boolean(node.setback, `${place}/setback`);
    this.boolean(node.continues, `${place}/continues`);
    this.storyId(node.next, `${place}/next`);
    this.link(node.after, `${place}/after`, false);
    const remarks = this.list(node.remarks, `${place}/remarks`);
    if (remarks.length > LIMITS.remarks)
      this.say("shape_limit", `${place}/remarks`, { field: "remarks", count: remarks.length, limit: LIMITS.remarks });
    remarks.forEach((item, index) => {
      const at = `${place}/remarks/${index}`;
      const found = this.object(item, at, FIELDS.remark);
      if (!found) return;
      this.text(found.by, `${at}/by`, LIMITS.labelLength);
      this.text(found.text, `${at}/text`, LIMITS.promptLength);
      if (found.if !== undefined) this.condition(found.if, `${at}/if`);
    });
    if (node.setback === true) {
      for (const field of ["do", "hidden", "continues", "next", "remarks", "after"]) {
        const at = `${place}/${field}`;
        if (node[field] !== undefined) this.say("shape_setback", at, { field }, [{ op: "remove", path: at }]);
      }
    } else if (node.next !== undefined && node.continues !== true) this.say("shape_next", `${place}/next`);
  }

  private extension(node: JsonObject, place: string): void {
    this.whole(node.version, `${place}/version`, 1);
    if (node.config !== undefined && !isObject(node.config)) this.type(`${place}/config`, "object");
    const outcomes = isObject(node.outcomes) ? node.outcomes : {};
    if (node.outcomes !== undefined && !isObject(node.outcomes)) this.type(`${place}/outcomes`, "object");
    else if (node.outcomes !== undefined && !Object.keys(outcomes).length) this.say("shape_outcomes", `${place}/outcomes`);
    for (const [id, outcome] of Object.entries(outcomes)) {
      const at = pointer(`${place}/outcomes`, id);
      this.id(id, at);
      const path = this.object(outcome, at, FIELDS.path); // a missing `to` is judged with the after parts
      if (!path) continue;
      this.link(path.to, `${at}/to`, false);
      this.changes(path.do, `${at}/do`);
    }
    const listed = (value: unknown, at: string) => {
      if (this.string(value, at) && isObject(node.outcomes) && !hasOwn(outcomes, value))
        this.say("shape_unknown_outcome", at, { outcome: value });
    };
    if (node.fallback !== undefined) {
      const fallback = this.object(node.fallback, `${place}/fallback`, FIELDS.fallback);
      if (fallback) {
        listed(fallback.outcome, `${place}/fallback/outcome`);
        this.text(fallback.text, `${place}/fallback/text`);
      }
    }
    if (node.version === 1 && node.kind === MESSAGE) this.message(node, outcomes, place);
  }

  /** `std.message`, version 1: a message and up to three replies, each with an answer if it has one. */
  private message(node: JsonObject, outcomes: JsonObject, place: string): void {
    const at = `${place}/config`;
    const config = this.object(node.config ?? {}, at, FIELDS.message);
    if (!config) return;
    this.text(config.character, `${at}/character`, LIMITS.labelLength);
    this.text(config.message, `${at}/message`);
    const replies = this.list(config.replies, `${at}/replies`);
    if (Array.isArray(config.replies) && (replies.length < 1 || replies.length > 3))
      this.say("shape_config", `${at}/replies`, { kind: "std.message" });
    const ids: string[] = [];
    replies.forEach((value, index) => {
      const reply = this.object(value, `${at}/replies/${index}`, FIELDS.reply);
      if (!reply) return;
      this.id(reply.id, `${at}/replies/${index}/id`);
      if (typeof reply.id === "string") ids.push(reply.id);
      this.text(reply.label, `${at}/replies/${index}/label`, LIMITS.labelLength);
      this.text(reply.answer, `${at}/replies/${index}/answer`);
    });
    const same = ids.every((id) => hasOwn(outcomes, id)) && Object.keys(outcomes).every((id) => ids.includes(id));
    if (!same) this.say("shape_config", `${place}/outcomes`, { kind: "std.message" });
  }

  // ---------------------------------------------------------------- section 4: conditions and changes

  private condition(value: unknown, place: string): void {
    let parts = 0;
    let tooLarge = false;
    const visit = (item: unknown, at: string, level: number): void => {
      parts += 1;
      if (level > LIMITS.conditionLevels || parts > LIMITS.conditionParts) {
        tooLarge = true;
        return;
      }
      if (!isObject(item)) return this.type(at, "object");
      const forms = CONDITION_FORMS.filter((form) => item[form] !== undefined);
      if (forms.length !== 1) return this.say("shape_condition", at);
      const form = forms[0];
      this.object(item, at, CONDITION_FIELDS[form]);
      const below = `${at}/${form}`;
      if (form === "all" || form === "any") {
        const list = this.list(item[form], below);
        if (Array.isArray(item[form]) && !list.length) this.say("shape_condition", below);
        list.forEach((part, index) => visit(part, `${below}/${index}`, level + 1));
      } else if (form === "not") visit(item.not, below, level + 1);
      else if (form === "visited") this.link(item.visited, below);
      else if (form === "picked") this.pick(item.picked, below);
      else this.compare(item, at);
    };
    visit(value, place, 1);
    if (tooLarge) this.say("shape_condition_size", place, { levels: LIMITS.conditionLevels, parts: LIMITS.conditionParts });
  }

  private pick(value: unknown, place: string): void {
    if (!this.string(value, place)) return;
    const dot = value.indexOf(".");
    const names = dot < 0 ? [] : pickNames(own(this.nodes, value.slice(0, dot)));
    if (names.includes(value.slice(dot + 1))) return;
    const all = Object.entries(this.nodes).flatMap(([id, node]) => pickNames(node).map((name) => `${id}.${name}`));
    this.say("shape_unknown_pick", place, { pick: value, ...meant(value, all) });
  }

  private compare(item: JsonObject, place: string): void {
    const operator = this.oneOf(item.is, `${place}/is`, OPERATORS) ? (item.is as string) : undefined;
    if ((item.value === undefined) === (item.other === undefined)) this.say("shape_condition", place);
    const left = this.known(item.var, `${place}/var`);
    if (left && operator && operator !== "==" && operator !== "!=" && left.type !== "int") {
      this.say("shape_operator", `${place}/is`, { operator, variable: item.var });
    }
    if (item.value !== undefined) this.fits(left, item.var, item.value, `${place}/value`);
    if (item.other === undefined) return;
    const right = this.known(item.other, `${place}/other`);
    if (!left || !right) return;
    const values = (variable: JsonObject) => (Array.isArray(variable.values) ? [...variable.values].map(String).sort().join(" ") : "");
    if (left.type !== right.type || values(left) !== values(right)) {
      this.say("shape_compare", `${place}/other`, { variable: item.var, other: item.other });
    }
  }

  private known(value: unknown, place: string): JsonObject | undefined {
    if (!this.string(value, place)) return undefined;
    const variable = own(this.variables, value);
    if (variable === undefined)
      this.say("shape_unknown_variable", place, { variable: value, ...meant(value, Object.keys(this.variables)) });
    return isObject(variable) ? variable : undefined;
  }

  private fits(variable: JsonObject | undefined, id: unknown, value: unknown, place: string): void {
    if (!variable || !(VARIABLE_TYPES as readonly unknown[]).includes(variable.type)) return;
    const right =
      variable.type === "int"
        ? isWhole(value)
        : variable.type === "bool"
        ? typeof value === "boolean"
        : Array.isArray(variable.values) && typeof value === "string" && variable.values.includes(value);
    if (!right) this.say("shape_variable_value", place, { variable: id });
  }

  private changes(value: unknown, place: string): void {
    this.list(value, place).forEach((item, index) => {
      const at = `${place}/${index}`;
      if (!isObject(item)) return this.type(at, "object");
      if ((item.set === undefined) === (item.add === undefined)) return this.say("shape_change", at);
      this.object(item, at, item.set === undefined ? FIELDS.add : FIELDS.set);
      this.boolean(item.once, `${at}/once`);
      if (item.set !== undefined) {
        const variable = this.known(item.set, `${at}/set`);
        if (item.to !== undefined) this.fits(variable, item.set, item.to, `${at}/to`);
        return;
      }
      const variable = this.known(item.add, `${at}/add`);
      if (variable && variable.type !== "int") this.say("shape_operator", `${at}/add`, { operator: "add", variable: item.add });
      this.whole(item.by, `${at}/by`);
    });
  }

  // ---------------------------------------------------------------- section 3: after parts

  private afterParts(doc: JsonObject): void {
    const nodes = this.nodes as unknown as Record<string, StoryNode>;
    const behind = new Set<string>();
    const todo = Object.values(nodes).flatMap((node) => (node.kind === "ending" && node.after !== undefined ? [node.after] : []));
    while (todo.length) {
      const id = todo.pop()!;
      if (behind.has(id) || !hasOwn(nodes, id)) continue;
      behind.add(id);
      const node = nodes[id];
      if (node.kind === "scene" || node.kind === "choice" || node.kind === "ending") {
        this.say("shape_after_kind", pointer("/nodes", id), { kind: node.kind });
      } else for (const link of links(node)) if (link.to !== undefined) todo.push(link.to);
    }
    const inside = (id: string | undefined) => {
      const kind = id !== undefined && behind.has(id) ? nodes[id].kind : "scene";
      return kind === "branch" || kind.includes(".");
    };
    if (inside(doc.start as string | undefined)) this.say("shape_after_entry", "/start", { to: doc.start });
    for (const [id, node] of Object.entries(nodes)) {
      if (behind.has(id)) continue;
      if (node.kind === MESSAGE && (node as ExtensionNode).version === 1) this.say("shape_message_place", pointer("/nodes", id));
      for (const link of links(node)) {
        const at = pointer("/nodes", id) + link.path;
        if (link.to === undefined && node.kind.includes(".")) this.say("shape_link_missing", at, { field: "to" });
        if (node.kind !== "ending" && inside(link.to)) this.say("shape_after_entry", at, { to: link.to });
      }
    }
  }

  // ---------------------------------------------------------------- section 5

  private media(doc: JsonObject): void {
    const listed = new Map<string, number>();
    const seen = new Set<string>();
    const files = this.list(doc.files, "/files");
    if (files.length > LIMITS.files) this.say("shape_limit", "/files", { field: "files", count: files.length, limit: LIMITS.files });
    files.forEach((value, index) => {
      const at = `/files/${index}`;
      const file = this.object(value, at, FIELDS.file);
      if (!file) return;
      if (this.whole(file.bytes, `${at}/bytes`, 0) && typeof file.path === "string") listed.set(file.path, file.bytes);
      if (this.string(file.sha256, `${at}/sha256`) && !HASH_PATTERN.test(file.sha256)) this.say("shape_hash", `${at}/sha256`);
      this.seconds(file.seconds, `${at}/seconds`);
      if (!this.string(file.path, `${at}/path`)) return;
      if (!isPackagePath(file.path) || file.path.toLowerCase() === "manifest.json")
        this.say("shape_path", `${at}/path`, { path: file.path });
      const same = file.path.toLowerCase();
      if (seen.has(same)) this.say("shape_path_twice", `${at}/path`, { path: file.path });
      seen.add(same);
    });

    const use = (value: unknown, place: string, kind: keyof typeof PLACES, limit?: number) => {
      if (!this.string(value, place)) return;
      if (!isPackagePath(value)) return this.say("shape_path", place, { path: value });
      const { folder, endings } = PLACES[kind];
      if (!value.startsWith(folder) || !endings.some((ending) => value.endsWith(ending))) {
        this.say("shape_place", place, { path: value, folder, endings: endings.join(", ") });
      }
      if (!Array.isArray(doc.files)) return;
      const bytes = listed.get(value);
      if (!seen.has(value.toLowerCase())) this.say("shape_file_missing", place, { path: value });
      else if (limit !== undefined && bytes !== undefined && bytes > limit) this.say("shape_file_size", place, { path: value, limit });
    };
    this.pictureFile(doc.cover, "/cover", use);
    this.notes(doc.notes, use);
    const clips = isObject(doc.clips) ? doc.clips : {};
    if (doc.clips !== undefined && !isObject(doc.clips)) this.type("/clips", "object");
    for (const [id, value] of Object.entries(clips)) this.clip(id, value, pointer("/clips", id), use);
    const pictures = isObject(doc.pictures) ? doc.pictures : {};
    if (doc.pictures !== undefined && !isObject(doc.pictures)) this.type("/pictures", "object");
    for (const [id, value] of Object.entries(pictures)) this.pictures(id, value, pointer("/pictures", id), use);
    const music = isObject(doc.music) ? doc.music : {};
    if (doc.music !== undefined && !isObject(doc.music)) this.type("/music", "object");
    for (const [name, value] of Object.entries(music)) {
      const at = pointer("/music", name);
      this.id(name, at);
      if (name === SILENCE) this.say("shape_reserved_id", at, { id: name });
      const sound = this.object(value, at, FIELDS.loop);
      if (!sound) continue;
      use(sound.file, `${at}/file`, "music", LIMITS.musicBytes);
      this.seconds(sound.seconds, `${at}/seconds`);
    }
    const sounds = isObject(doc.sounds) ? doc.sounds : {};
    if (doc.sounds !== undefined && !isObject(doc.sounds)) this.type("/sounds", "object");
    for (const [id, value] of Object.entries(sounds)) this.sounds(id, value, pointer("/sounds", id), use);
    const voices = isObject(doc.voices) ? doc.voices : {};
    if (doc.voices !== undefined && !isObject(doc.voices)) this.type("/voices", "object");
    for (const [id, value] of Object.entries(voices)) this.voices(id, value, pointer("/voices", id), use);
  }

  /** What somebody needs who writes on (section 9): words, and pictures that are in the package like any other. */
  private notes(value: unknown, use: Use): void {
    if (value === undefined) return;
    const notes = this.object(value, "/notes", FIELDS.notes);
    if (!notes) return;
    this.text(notes.truth, "/notes/truth");
    this.text(notes.style, "/notes/style");
    const cast = this.list(notes.cast, "/notes/cast");
    if (cast.length > LIMITS.people) this.say("shape_limit", "/notes/cast", { field: "cast", count: cast.length, limit: LIMITS.people });
    cast.forEach((item, index) => {
      const at = `/notes/cast/${index}`;
      const one = this.object(item, at, FIELDS.member);
      if (!one) return;
      this.text(one.name, `${at}/name`, LIMITS.labelLength);
      this.oneOf(one.kind, `${at}/kind`, CAST_KINDS);
      this.boolean(one.you, `${at}/you`);
      for (const field of ["about", "look", "voice"] as const) this.text(one[field], `${at}/${field}`);
      if (one.picture !== undefined) use(one.picture, `${at}/picture`, "picture", LIMITS.pictureBytes);
      if (one.voices !== undefined && !isObject(one.voices)) this.type(`${at}/voices`, "object");
      for (const [tag, item] of Object.entries(isObject(one.voices) ? one.voices : {})) {
        const place = pointer(`${at}/voices`, tag);
        this.tag(tag, place);
        const voice = this.object(item, place, FIELDS.voice);
        for (const field of ["service", "id", "name"] as const) if (voice) this.string(voice[field], `${place}/${field}`);
      }
    });
  }

  /** One file of a picture, or one per language with the default among them. */
  private pictureFile(value: unknown, place: string, use: Use, kind: "picture" | "moving" = "picture"): void {
    const limit = kind === "picture" ? LIMITS.pictureBytes : LIMITS.movingBytes;
    if (!isObject(value)) return use(value, place, kind, limit);
    for (const [tag, file] of Object.entries(value)) {
      const at = pointer(place, tag);
      this.tag(tag, at);
      use(file, at, kind, limit);
    }
    if (this.language !== undefined && !hasOwn(value, this.language)) this.say("shape_text_default", place, { language: this.language });
  }

  /** `from` and `at`; undefined when they are no numbers, which has been said then. */
  private moment(value: JsonObject, place: string): [number, number] | undefined {
    const from = value.from === undefined ? 1 : value.from;
    const at = value.at === undefined ? 0 : value.at;
    if (!isFiniteNumber(at)) this.type(`${place}/at`, "number");
    return this.whole(from, `${place}/from`) && isFiniteNumber(at) ? [from, at] : undefined;
  }

  /** The pictures of a scene: the first one stands from the first line on, each of the others comes later. A message has the face of who writes it. */
  private pictures(id: string, value: unknown, place: string, use: Use): void {
    const node = own(this.nodes, id);
    if (!isObject(node) || !hasPictures(node)) this.say("shape_picture_scene", place, { id });
    if (Array.isArray(value) && !value.length) this.say("shape_picture_from", place);
    let before: [number, number] | null = null;
    this.list(value, place).forEach((item, index) => {
      const at = `${place}/${index}`;
      const picture = this.object(item, at, FIELDS.picture);
      if (!picture) return;
      this.pictureFile(picture.file, `${at}/file`, use);
      if (picture.video !== undefined) this.pictureFile(picture.video, `${at}/video`, use, "moving");
      this.text(picture.alt, `${at}/alt`, LIMITS.promptLength);
      this.boolean(picture.dissolve, `${at}/dissolve`);
      this.seconds(picture.stays, `${at}/stays`, LIMITS.stays);
      const moment = this.moment(picture, at);
      if (!moment) return;
      const wrong = misplaced(moment, index === 0 ? null : before);
      if (wrong) this.say("shape_picture_from", wrong === "at" && picture.at !== undefined ? `${at}/at` : `${at}/from`);
      before = moment;
    });
  }

  /** The sounds of a scene, in any order: each comes with a line, or a share of it later. */
  private sounds(id: string, value: unknown, place: string, use: Use): void {
    const node = own(this.nodes, id);
    if (!isObject(node) || node.kind !== "scene") this.say("shape_sound_scene", place, { id });
    this.list(value, place).forEach((item, index) => {
      const at = `${place}/${index}`;
      const sound = this.object(item, at, FIELDS.sound);
      if (!sound) return;
      use(sound.file, `${at}/file`, "music", LIMITS.musicBytes);
      if (sound.loop !== undefined && typeof sound.loop !== "boolean") this.type(`${at}/loop`, "boolean");
      if (sound.loop === true && !(typeof sound.seconds === "number" && sound.seconds > 0)) this.type(`${at}/seconds`, "number");
      const moment = this.moment(sound, at);
      if (moment && moment[0] < 1) this.say("shape_sound_from", `${at}/from`);
      else if (moment && !isShare(moment[1])) this.say("shape_sound_from", `${at}/at`);
    });
  }

  /** One entry for each line of the text in that language: a sound, or null where nobody speaks. */
  private voices(id: string, value: unknown, place: string, use: Use): void {
    const node = own(this.nodes, id);
    if (!isObject(node) || node.kind !== "scene") return this.say("shape_voice_scene", place, { id });
    if (!isObject(value)) return this.type(place, "object");
    const texts = isObject(node.text) ? node.text : { [this.language ?? ""]: node.text };
    for (const [language, list] of Object.entries(value)) {
      const at = pointer(place, language);
      this.tag(language, at);
      const files = this.list(list, at);
      files.forEach((file, index) => {
        if (file !== null) use(file, `${at}/${index}`, "music", LIMITS.musicBytes);
      });
      const text = own(texts, language);
      const lines = typeof text === "string" ? linesOf(text).length : 0;
      if (Array.isArray(list) && files.length !== lines) this.say("shape_voice_lines", at, { language, voices: files.length, lines });
    }
  }

  private seconds(value: unknown, place: string, most = Infinity): void {
    if (value !== undefined && !(isFiniteNumber(value) && value > 0 && value <= most)) this.say("shape_seconds", place);
  }

  /** The shortest and the longest path. */
  private span(value: unknown): void {
    if (value === undefined) return;
    if (!Array.isArray(value) || value.length !== 2) return this.type("/seconds", "list");
    value.forEach((one, index) => this.seconds(one ?? null, `/seconds/${index}`));
    if (value[0] > value[1]) this.say("shape_seconds", "/seconds");
  }

  /** How captions look: what of it a player does not know it leaves out (look.ts), so nobody has to be told of a colour. */
  private captionLook(value: unknown, place: string): void {
    const look = value === undefined ? undefined : this.object(value, place, FIELDS.captionLook);
    if (!look) return;
    if (look.all !== undefined && !isObject(look.all)) this.type(`${place}/all`, "object");
    if (look.own !== undefined && !isObject(look.own)) return this.type(`${place}/own`, "object");
    for (const [n, one] of Object.entries((look.own as JsonObject | undefined) ?? {}))
      if (!isObject(one)) this.type(pointer(`${place}/own`, n), "object");
  }

  private clip(id: string, value: unknown, place: string, use: Use): void {
    this.id(id, place);
    const clip = this.object(value, place, FIELDS.clip);
    if (!clip) return;
    use(clip.file, `${place}/file`, "clip");
    this.seconds(clip.seconds, `${place}/seconds`);
    this.tag(clip.spoken, `${place}/spoken`);
    this.boolean(clip.music, `${place}/music`);
    this.captionLook(clip.captionLook, `${place}/captionLook`);
    if (clip.captions === undefined) return;
    if (!isObject(clip.captions)) return this.type(`${place}/captions`, "object");
    for (const [tag, file] of Object.entries(clip.captions)) {
      const at = pointer(`${place}/captions`, tag);
      this.tag(tag, at);
      use(file, at, "caption", LIMITS.captionBytes);
    }
  }
}

function lastPart(place: string): string {
  return place.slice(place.lastIndexOf("/") + 1);
}
