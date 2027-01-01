// plugins/story/studio/features/story/core/format.ts
var FORMAT = "interactive-story";
var FORMAT_VERSION = 1;
var CORE_KINDS = ["scene", "choice", "branch", "ending"];
var ASPECTS = ["9:16", "16:9"];
var OPERATORS = ["==", "!=", "<", "<=", ">", ">="];
var VARIABLE_TYPES = ["int", "bool", "enum"];
var CARRY = ["in", "out", "both"];
var AI_MARKS = ["none", "assisted", "generated"];
var CHOICE_AT = ["tail", "end"];
var OTHERWISE = ["hidden", "locked"];
var CAST_KINDS = ["person", "place", "thing", "narrator"];
var PLACES = {
  clip: { folder: "clips/", endings: [".mp4"] },
  caption: { folder: "subs/", endings: [".vtt"] },
  picture: { folder: "images/", endings: [".jpg", ".png", ".webp"] },
  moving: { folder: "clips/", endings: [".mp4"] },
  music: { folder: "audio/", endings: [".m4a"] }
};
var TIMEOUT = "timeout";
var MESSAGE = "std.message";
var SILENCE = "silence";
var LIMITS = {
  nodes: 2e3,
  variables: 200,
  files: 2e4,
  manifestBytes: 8 * 1024 * 1024,
  /** Objects and lists one inside the other, the whole story counted. */
  levels: 100,
  options: 6,
  /** Remarks an ending can have, and how many of them are shown. */
  remarks: 9,
  remarksShown: 3,
  timerMin: 2,
  timerMax: 60,
  intSpan: 1e4,
  enumValues: 32,
  conditionLevels: 8,
  conditionParts: 100,
  labelLength: 80,
  promptLength: 200,
  textLength: 2e3,
  /** Stories in the line a story comes from, and the signs of an address. */
  parents: 100,
  parentOptions: 100,
  people: 200,
  urlLength: 500,
  pathLength: 120,
  captionBytes: 1024 * 1024,
  pictureBytes: 10 * 1024 * 1024,
  movingBytes: 20 * 1024 * 1024,
  /** Seconds a line can wait for the film of its picture. */
  stays: 600,
  musicBytes: 20 * 1024 * 1024,
  /** Nodes in a row that take no time and show nothing. */
  instantNodes: 100,
  /** States the checker walks before it says `not_fully_checked`. */
  states: 2e5
};
var PICK_GUARD_SECONDS = 0.3;
function isExtension(node) {
  return node.kind.includes(".");
}
function isSetback(node) {
  return node?.kind === "ending" && node.setback === true;
}
var scripts = /* @__PURE__ */ new Map();
function scriptOf(tag) {
  if (!scripts.has(tag)) {
    let script2 = "";
    try {
      script2 = new Intl.Locale(tag).maximize().script ?? "";
    } catch {
    }
    scripts.set(tag, script2);
  }
  return scripts.get(tag);
}
function pickText(text2, defaultLanguage, language = defaultLanguage) {
  if (text2 === void 0) return "";
  if (typeof text2 === "string") return text2;
  return text2[pickLanguage(text2, defaultLanguage, language)] ?? "";
}
function pickLanguage(text2, defaultLanguage, language = defaultLanguage) {
  if (typeof text2 !== "object") return defaultLanguage;
  const tags = Object.keys(text2);
  const exact = tags.find((tag) => tag === language) ?? tags.find((tag) => tag.toLowerCase() === language.toLowerCase());
  if (exact !== void 0) return exact;
  const primary = (tag) => tag.toLowerCase().split("-")[0];
  const same = tags.filter((tag) => primary(tag) === primary(language)).sort((a, b) => Number(a !== defaultLanguage) - Number(b !== defaultLanguage) || (a < b ? -1 : 1));
  return same.find((tag) => scriptOf(tag) === scriptOf(language)) ?? same[0] ?? defaultLanguage;
}

// plugins/story/studio/features/story/core/types.ts
var STORY_FORMAT = "pominis.story";
var STORY_FORMAT_VERSION = 3;
var TIMER_SECONDS = [2, 3, 5, 10, 20];
var OPTION_IDS = ["a", "b", "c", "d", "e", "f"];
var SOURCE_TYPES = ["timeline", "video"];
var CAPTION_MODES = ["player", "burned"];
var DEFAULT_LANGUAGE = "zh-CN";
var SUBTITLES_MAX = 8;
var SUBTITLE_NAME_MAX = 255;
function emptyStory(series, episode) {
  return {
    format: STORY_FORMAT,
    formatVersion: STORY_FORMAT_VERSION,
    series,
    episode,
    languages: { default: DEFAULT_LANGUAGE },
    nodes: {},
    studio: { clips: {}, layout: {}, playtest: { routes: {} } }
  };
}

// plugins/story/studio/features/story/core/json.ts
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasOwn(target, key) {
  return Object.prototype.hasOwnProperty.call(target, key);
}
function own(target, key) {
  return hasOwn(target, key) ? target[key] : void 0;
}
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function cloneJson(value) {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item));
  if (isObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneJson(item)]));
  }
  return value;
}
function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1) if (!deepEqual(a[index], b[index])) return false;
    return true;
  }
  if (isObject(a)) {
    if (!isObject(b)) return false;
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) {
      if (!hasOwn(b, key) || !deepEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return false;
}
function pointer(base, key) {
  return `${base}/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`;
}
var BLANK = /^[ \t\n\v\f\r\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$/;
function isBlank(value) {
  return BLANK.test(value);
}
function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
var LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
function unstorable(value, levels = Infinity) {
  const found = [];
  const open = /* @__PURE__ */ new Set();
  const stack = [{ value, place: "" }];
  while (stack.length) {
    const item = stack.pop();
    if ("leave" in item) {
      open.delete(item.leave);
      continue;
    }
    const { value: current2, place } = item;
    if (typeof current2 === "number") {
      if (!Number.isFinite(current2)) found.push({ place, broken: "number" });
    } else if (typeof current2 === "string") {
      if (LONE_SURROGATE.test(current2)) found.push({ place, broken: "text" });
    } else if (typeof current2 === "object" && current2 !== null) {
      if (open.has(current2)) {
        found.push({ place, broken: "tree" });
        continue;
      }
      if (open.size >= levels) {
        if (!found.some(({ broken }) => broken === "depth")) found.push({ place, broken: "depth" });
        continue;
      }
      open.add(current2);
      stack.push({ leave: current2 });
      for (const [key, child] of Object.entries(current2)) {
        const at = pointer(place, key);
        if (LONE_SURROGATE.test(key)) found.push({ place: at, broken: "text" });
        stack.push({ value: child, place: at });
      }
    }
  }
  return found;
}

// plugins/story/studio/features/story/core/findings.ts
var SHAPE_CODES = [
  "shape_format",
  "shape_type",
  "shape_encoding",
  "shape_size",
  "shape_depth",
  "shape_required",
  "shape_unknown_field",
  "shape_value",
  "shape_limit",
  "shape_id",
  "shape_story_id",
  "shape_own_parent",
  "shape_language",
  "shape_url",
  "shape_text_default",
  "shape_text_length",
  "shape_range",
  "shape_enum",
  "shape_start",
  "shape_kind",
  "shape_link_missing",
  "shape_link_unknown",
  "shape_options",
  "shape_option_place",
  "shape_reserved_id",
  "shape_duplicate_id",
  "shape_timer",
  "shape_timer_path",
  "shape_default",
  "shape_condition",
  "shape_condition_size",
  "shape_operator",
  "shape_compare",
  "shape_unknown_variable",
  "shape_unknown_pick",
  "shape_variable_value",
  "shape_change",
  "shape_outcomes",
  "shape_unknown_outcome",
  "shape_config",
  "shape_message_place",
  "shape_setback",
  "shape_next",
  "shape_after_kind",
  "shape_after_entry",
  "shape_place",
  "shape_path",
  "shape_path_twice",
  "shape_file_missing",
  "shape_file_size",
  "shape_hash",
  "shape_seconds",
  "shape_picture_scene",
  "shape_picture_from",
  "shape_sound_scene",
  "shape_sound_from",
  "shape_voice_scene",
  "shape_voice_lines"
];
var WALK_ERRORS = ["dead_end", "dead_end_fallback", "never_ends", "instant_loop", "no_option"];
var WALK_WARNINGS = [
  "never_shown",
  "never_available",
  "never_taken",
  "ending_unreachable",
  "always_skipped",
  "after_only",
  "setback_by_default",
  "setback_only",
  "same_either_way",
  "caption_none",
  "caption_gap",
  "picture_unused",
  "sound_unused",
  "music_missing",
  "text_gap",
  "speaker_unknown",
  "notes_closed",
  "not_fully_checked"
];
var STUDIO_CODES = [
  "label_empty",
  "name_doubtful",
  "scene_no_clip",
  "scene_stale",
  "clip_aspect",
  "picture_missing",
  "picture_long",
  "sound_missing",
  "voice_missing",
  "voice_none",
  "route_untested"
];
var FINDING_CODES = [...SHAPE_CODES, ...WALK_ERRORS, ...WALK_WARNINGS, ...STUDIO_CODES];
function unescape(part) {
  return part.replaceAll("~1", "/").replaceAll("~0", "~");
}
function locate(doc, place) {
  const [, top, id, list, key] = place.split("/");
  if (place === "/start" && isObject(doc) && typeof doc.start === "string") return { node: doc.start };
  if (!["nodes", "clips", "pictures", "sounds", "voices"].includes(top) || id === void 0) return {};
  const node = unescape(id);
  if (top !== "nodes") return { node };
  if (list === TIMEOUT) return { node, option: TIMEOUT };
  if (key === void 0 || list !== "options" && list !== "outcomes") return { node };
  if (list === "outcomes") return { node, option: unescape(key) };
  const nodes = isObject(doc) && isObject(doc.nodes) ? doc.nodes : {};
  const found = own(nodes, node);
  const option = isObject(found) && Array.isArray(found.options) ? found.options[Number(key)] : void 0;
  return isObject(option) && typeof option.id === "string" ? { node, option: option.id } : { node };
}
function finding(doc, level, code, place, params, fix) {
  const out = { code, level, place, ...locate(doc, place) };
  if (params && Object.keys(params).length) out.params = params;
  if (fix) out.fix = fix;
  return out;
}
function sortFindings(findings) {
  const rank = (item) => {
    const at = FINDING_CODES.indexOf(item.code);
    return (item.level === "error" || at < SHAPE_CODES.length ? 0 : 1e3) + at;
  };
  const detail = (item) => String(item.params?.route ?? item.params?.words ?? item.params?.language ?? "");
  return [...findings].sort((a, b) => rank(a) - rank(b) || compareText(a.place, b.place) || compareText(detail(a), detail(b)));
}
function summarizeFindings(findings) {
  const errors = findings.filter((item) => item.level === "error").length;
  return { errors, warnings: findings.length - errors };
}

// plugins/story/studio/features/story/core/captions.ts
function captionOrder(languages, own2) {
  return [...new Set(languages)].sort((a, b) => Number(a !== own2) - Number(b !== own2) || (a < b ? -1 : a > b ? 1 : 0));
}
function inLanguage(scenes, language, order) {
  const wanted = language === null ? order : [language, ...order];
  return Object.fromEntries(
    Object.entries(scenes).flatMap(([scene, languages]) => {
      const found = wanted.find((tag) => Object.hasOwn(languages, tag));
      return found === void 0 ? [] : [[scene, languages[found]]];
    })
  );
}
var WIDE = [
  [4352, 4447],
  [11904, 12350],
  [12353, 13311],
  [13312, 19903],
  [19968, 40959],
  [40960, 42191],
  [44032, 55203],
  [63744, 64255],
  [65072, 65103],
  [65280, 65376],
  [65504, 65510],
  [131072, 196605],
  [196608, 262141]
];
function wide(char) {
  if (char === void 0) return false;
  const code = char.codePointAt(0);
  return WIDE.some(([low, high]) => code >= low && code <= high);
}

// plugins/story/studio/features/story/core/graph.ts
function links(node) {
  switch (node.kind) {
    case "scene":
      return [{ path: "/next", to: node.next }];
    case "ending":
      return node.after === void 0 ? [] : [{ path: "/after", to: node.after }];
    case "branch":
      return [
        ...node.cases.map((item, index) => ({ path: `/cases/${index}/to`, to: item.to, name: String(index) })),
        { path: "/else", to: node.else, name: "else" }
      ];
    case "choice": {
      const choice = node;
      const out = choice.options.map((option, index) => ({ path: `/options/${index}/to`, to: option.to, name: option.id }));
      if (choice.timeout) out.push({ path: "/timeout/to", to: choice.timeout.to, name: TIMEOUT });
      return out;
    }
    default:
      return Object.entries(node.outcomes).map(([id, outcome2]) => ({
        path: `${pointer("/outcomes", id)}/to`,
        to: outcome2.to,
        name: id
      }));
  }
}
function successors(story3, id) {
  return links(story3.nodes[id]).flatMap((link) => link.to !== void 0 && hasOwn(story3.nodes, link.to) ? [link.to] : []);
}
function reachable(story3) {
  const seen = /* @__PURE__ */ new Set();
  const todo = story3.start !== void 0 && hasOwn(story3.nodes, story3.start) ? [story3.start] : [];
  while (todo.length) {
    const id = todo.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    todo.push(...successors(story3, id));
  }
  return seen;
}
function hasLoop(story3) {
  const done = /* @__PURE__ */ new Set();
  const open = /* @__PURE__ */ new Set();
  for (const root of reachable(story3)) {
    if (done.has(root)) continue;
    const frames = [{ id: root, next: successors(story3, root) }];
    open.add(root);
    while (frames.length) {
      const { id, next } = frames[frames.length - 1];
      const to = next.pop();
      if (to === void 0) {
        frames.pop();
        open.delete(id);
        done.add(id);
      } else if (open.has(to)) return true;
      else if (!done.has(to)) {
        open.add(to);
        frames.push({ id: to, next: successors(story3, to) });
      }
    }
  }
  return false;
}

// plugins/story/studio/features/story/core/lines.ts
var plain = (name) => name.normalize("NFC").replace(/[\u200e\u200f\u061c]/g, "").trim();
var known = /* @__PURE__ */ new WeakMap();
function namesIn({ people: people2 }) {
  if (!people2) return void 0;
  if (!known.has(people2))
    known.set(people2, new Set(people2.flatMap(({ name }) => typeof name === "string" ? [name] : Object.values(name)).map(plain)));
  return known.get(people2);
}
var HOW = /[(\uff08][^()\uff08\uff09]*[)\uff09]$/u;
function saidBy(whole, names) {
  for (const { index } of whole.matchAll(/[:\uff1a]/g)) {
    const name = whole.slice(0, index).trim();
    const words2 = whole.slice(index + 1).trim();
    if (words2 && (names.has(plain(name)) || names.has(plain(name.replace(HOW, ""))))) return { name, words: words2, whole };
  }
  return null;
}
var SPOKEN = /^([^.,;:!?"\u201c\u201d\u3002\uff0c\uff1b\uff1a\uff01\uff1f\u300c\u300d()\uff08\uff09]{1,24})( ?[(\uff08][^)\uff09]*[)\uff09])?(?:: +|\uff1a *)(?=[^ ])(.+)$/u;
var PROSE = /(?:^| )\p{Ll}/u;
var QUOTED = /^["\u201c\u300c\u300e]/;
function readLine(whole, names) {
  if (names) return saidBy(whole, names) ?? { name: "", words: whole, whole };
  const [, name = "", how = "", words2 = ""] = SPOKEN.exec(whole) ?? [];
  return name && !PROSE.test(name) && !QUOTED.test(words2) ? { name: (name + how).trim(), words: words2, whole } : { name: "", words: whole, whole };
}
function linesOf(text2, names) {
  return text2.split("\n").filter((line) => !isBlank(line)).map((line) => readLine(line.trim(), names));
}
var MARKED = /^([^:\uff1a]{1,24}?)( ?[(\uff08][^)\uff09]*[)\uff09])?(: +|\uff1a *)(?:"([^"]+)"|\u201c([^\u201c\u201d]+)\u201d|\u300c([^\u300c\u300d]+)\u300d|\u300e([^\u300e\u300f]+)\u300f)([.!?\u3002\uff01\uff1f]?)$/u;
function unquoted(text2, names) {
  return text2.split("\n").map((line) => {
    const [, name = "", how = "", colon = "", a, b, c, d, end2 = ""] = MARKED.exec(line.trim()) ?? [];
    const words2 = a ?? b ?? c ?? d;
    return words2 && names.has(name.trim()) ? `${name}${how}${colon}${words2}${end2}` : line;
  }).join("\n");
}
var AFTER_VOICE_SECONDS = 0.5;
var SEEN = /^(?:\uff08[^\uff08\uff09]*\uff09|\([^()]*\))$/u;
var isSeen = (text2) => SEEN.test(text2.trim());
var wordsUnder = (words2) => isSeen(words2) ? "" : words2;
var SEEN_SECONDS = 2;
var ASIDE = / ?(?:\uff08[^\uff08\uff09]*\uff09|\([^()]*\))/gu;
function shownLine({ name, words: words2 }) {
  if (!name) return { name, words: words2 };
  const said2 = words2.replace(ASIDE, " ").replace(/\s+/g, " ").trim();
  return { name: name.replace(ASIDE, "").trim(), words: said2 || words2 };
}
function overPicture(line) {
  const { name, words: words2 } = shownLine(line);
  return { name, words: wordsUnder(words2) };
}
var asRead = (text2, names) => text2.split("\n").map((line) => {
  if (isSeen(line)) return line.trim().slice(1, -1).trim();
  const { name, words: words2, whole } = readLine(line.trim(), names);
  const shown = shownLine({ name, words: words2 });
  return shown.name === name && shown.words === words2 ? line : shown.name + whole.slice(name.length, whole.length - words2.length) + shown.words;
}).join("\n");
var WIDE2 = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
function readingSeconds(text2) {
  return isSeen(text2) ? SEEN_SECONDS : cardSeconds(text2);
}
var cardSeconds = (text2) => 1.5 + 0.06 * (Array.from(text2).length + 2 * (text2.match(WIDE2)?.length ?? 0));
function pictureAt(pictures, line, share = 0) {
  let found = 0;
  pictures.forEach(({ from = 1, at = 0 }, index) => {
    if (from <= line || from === line + 1 && at <= share) found = index;
  });
  return found;
}

// plugins/story/studio/features/story/core/shape.ts
var ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
var STORY_ID_PATTERN = /^[a-z0-9]{4,64}$/;
var LANGUAGE_MAX = 35;
var LANGUAGE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|[0-9]{3}))?(?:-(?:[A-Za-z0-9]{5,8}|[0-9][A-Za-z0-9]{3}))*$/;
var EXTENSION_PATTERN = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/;
var PATH_PART = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
var WINDOWS_NAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
var HASH_PATTERN = /^[0-9a-f]{64}$/;
var PICK_PATTERN = /^[a-z][a-z0-9_]{0,31}\.[a-z][a-z0-9_]{0,31}$/;
var ADDRESS_PATTERN = /^https:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?(?:[/?#](?:(?![<>"'`\\])[!-~])*)?$/;
var FIELDS = {
  top: "$schema format! formatVersion! storyId url series episode! languages! credits parents cover seconds people variables start nodes! notes clips pictures music sounds voices files x",
  published: "$schema format! formatVersion! storyId! url series episode! languages! credits parents cover seconds people variables start nodes! notes clips! pictures music sounds voices files! x",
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
  reply: "id! label! answer x"
};
function fieldsOf(kind) {
  const fields = kind === "option" || CORE_KINDS.includes(kind) ? FIELDS[kind] : FIELDS.extension;
  return fields.replaceAll("!", "").split(" ").filter((name) => name !== "kind");
}
var CONDITION_FIELDS = {
  all: "all x",
  any: "any x",
  not: "not x",
  visited: "visited x",
  picked: "picked x",
  var: "var is! value other x"
};
var CONDITION_FORMS = Object.keys(CONDITION_FIELDS);
var UNREADABLE = ["shape_format", "shape_type", "shape_encoding", "shape_required", "shape_kind"];
function isLanguageTag(value) {
  return typeof value === "string" && value.length <= LANGUAGE_MAX && LANGUAGE_PATTERN.test(value);
}
function isAddress(value) {
  return typeof value === "string" && value.length <= LIMITS.urlLength && ADDRESS_PATTERN.test(value);
}
function textLength(value) {
  return Array.from(value).length;
}
function isWhole(value) {
  return isFiniteNumber(value) && Number.isInteger(value);
}
function isPackagePath(value) {
  if (value.length > LIMITS.pathLength) return false;
  return value.split("/").every((part) => PATH_PART.test(part) && !part.endsWith(".") && !WINDOWS_NAMES.test(part));
}
function isShare(value) {
  return isFiniteNumber(value) && value >= 0 && value <= 1;
}
function misplaced([line, at], before) {
  if (before === null ? line !== 1 : line < before[0]) return "line";
  return !isShare(at) || (before === null ? at !== 0 : line === before[0] && at <= before[1]) ? "at" : null;
}
function hasPictures(node) {
  return node.kind === "scene" || node.kind === MESSAGE;
}
function pickNames(node) {
  if (!isObject(node)) return [];
  if (isObject(node.outcomes)) return Object.keys(node.outcomes);
  const options = Array.isArray(node.options) ? node.options : [];
  const ids = options.flatMap((option) => isObject(option) && typeof option.id === "string" ? [option.id] : []);
  return node.timeout === void 0 ? ids : [...ids, TIMEOUT];
}
function apart(a, b) {
  let [older, old] = [[], Array.from({ length: b.length + 1 }, (_, at) => at)];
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
function meant(wrong, names) {
  const most = wrong.length > 4 ? 2 : 1;
  let best = { far: most + 1 };
  if (wrong.length <= 64) {
    for (const near of names)
      if (Math.abs(near.length - wrong.length) <= most) {
        const far = apart(wrong.toLowerCase(), near.toLowerCase());
        if (far < best.far) best = { near, far };
      }
  }
  return best.near === void 0 ? {} : { near: best.near };
}
function checkShape(raw, options = {}) {
  const check = new ShapeCheck(raw);
  check.run(options);
  return sortFindings(check.findings);
}
var ShapeCheck = class {
  findings = [];
  raw;
  language;
  nodes = {};
  variables = {};
  constructor(raw) {
    this.raw = raw;
  }
  run({ published = false, bytes }) {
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
    if (bytes !== void 0 && bytes > LIMITS.manifestBytes) this.say("shape_size", "", { bytes, limit: LIMITS.manifestBytes });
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
  say(code, place, params, fix) {
    this.findings.push(finding(this.raw, code === "shape_unknown_field" ? "warning" : "error", code, place, params, fix));
  }
  type(place, expected) {
    this.say("shape_type", place, { field: lastPart(place), expected });
  }
  /** Known and required fields of an object. */
  object(value, place, fields) {
    if (!isObject(value)) return void this.type(place, "object");
    const names = fields.split(" ");
    for (const key of Object.keys(value)) {
      if (names.includes(key) || names.includes(`${key}!`)) continue;
      const at = pointer(place, key);
      const free = names.map((name) => name.replace("!", "")).filter((name) => value[name] === void 0);
      this.say("shape_unknown_field", at, { field: key, ...meant(key, free) }, [{ op: "remove", path: at }]);
    }
    for (const name of names) {
      if (!name.endsWith("!")) continue;
      const key = name.slice(0, -1);
      if (value[key] === void 0) this.say("shape_required", pointer(place, key), { field: key });
    }
    return value;
  }
  list(value, place) {
    if (value === void 0) return [];
    if (Array.isArray(value)) return value;
    this.type(place, "list");
    return [];
  }
  each(value, place, limit, visit) {
    if (value === void 0) return;
    if (!isObject(value)) return this.type(place, "object");
    const ids = Object.keys(value);
    if (ids.length > limit) this.say("shape_limit", place, { field: lastPart(place), count: ids.length, limit });
    for (const id of ids) {
      this.id(id, pointer(place, id));
      visit(value[id], pointer(place, id));
    }
  }
  string(value, place) {
    if (typeof value === "string") return true;
    if (value !== void 0) this.type(place, "string");
    return false;
  }
  boolean(value, place) {
    if (value !== void 0 && typeof value !== "boolean") this.type(place, "boolean");
  }
  /** A whole number of at least `least`. */
  whole(value, place, least = -Infinity) {
    if (isWhole(value) && value >= least) return true;
    if (value !== void 0) this.type(place, "integer");
    return false;
  }
  oneOf(value, place, allowed) {
    if (value === void 0) return false;
    if (allowed.includes(value)) return true;
    this.say("shape_value", place, { field: lastPart(place), allowed: allowed.join(", ") });
    return false;
  }
  id(value, place) {
    if (this.string(value, place) && !ID_PATTERN.test(value)) this.say("shape_id", place, { id: value });
  }
  storyId(value, place) {
    if (this.string(value, place) && !STORY_ID_PATTERN.test(value)) this.say("shape_story_id", place, { id: value });
  }
  address(value, place) {
    if (this.string(value, place) && !isAddress(value)) this.say("shape_url", place, { limit: LIMITS.urlLength });
  }
  tag(value, place) {
    if (this.string(value, place) && !isLanguageTag(value)) this.say("shape_language", place, { language: value });
  }
  text(value, place, limit = LIMITS.textLength) {
    if (value === void 0) return;
    const measure = (text2, at) => {
      const length = textLength(text2);
      if (length > limit) this.say("shape_text_length", at, { length, limit });
    };
    if (typeof value === "string") return measure(value, place);
    if (!isObject(value)) return this.type(place, "text");
    for (const [tag, item] of Object.entries(value)) {
      const at = pointer(place, tag);
      this.tag(tag, at);
      if (this.string(item, at)) measure(item, at);
    }
    if (this.language !== void 0 && !hasOwn(value, this.language)) this.say("shape_text_default", place, { language: this.language });
  }
  /** A link to a node; `needed` links may not be missing. */
  link(value, place, needed = true) {
    if (value === void 0) {
      if (needed) this.say("shape_link_missing", place, { field: lastPart(place) });
    } else if (this.string(value, place) && !hasOwn(this.nodes, value))
      this.say("shape_link_unknown", place, { to: value, ...meant(value, Object.keys(this.nodes)) });
  }
  // ---------------------------------------------------------------- section 2
  series(value) {
    if (value === void 0) return;
    const series = this.object(value, "/series", FIELDS.series);
    if (!series) return;
    this.id(series.id, "/series/id");
    this.text(series.title, "/series/title");
  }
  episode(value) {
    if (value === void 0) return;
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
  languages(value) {
    if (value === void 0) return;
    const languages = this.object(value, "/languages", FIELDS.languages);
    if (!languages) return;
    this.tag(languages.default, "/languages/default");
    this.list(languages.text, "/languages/text").forEach((tag, index) => this.tag(tag, `/languages/text/${index}`));
  }
  credits(value) {
    if (value === void 0) return;
    const credits = this.object(value, "/credits", FIELDS.credits);
    if (!credits) return;
    this.text(credits.author, "/credits/author");
    this.address(credits.url, "/credits/url");
    this.string(credits.license, "/credits/license");
    this.boolean(credits.remix, "/credits/remix");
    this.oneOf(credits.ai, "/credits/ai", AI_MARKS);
    const tool = credits.tool === void 0 ? null : this.object(credits.tool, "/credits/tool", FIELDS.tool);
    if (tool) {
      this.text(tool.name, "/credits/tool/name", LIMITS.labelLength);
      this.address(tool.url, "/credits/tool/url");
    }
    this.list(credits.sources, "/credits/sources").forEach((item, index) => {
      const at = `/credits/sources/${index}`;
      const source = this.object(item, at, FIELDS.source);
      if (!source) return;
      this.text(source.name, `${at}/name`);
      for (const field of ["by", "license", "url"]) this.string(source[field], `${at}/${field}`);
    });
  }
  /** The line of stories it comes from. Where an option is gone meanwhile nothing is wrong: it only says less. */
  parents(value, mine) {
    const parents = this.list(value, "/parents");
    if (parents.length > LIMITS.parents)
      this.say("shape_limit", "/parents", { field: "parents", count: parents.length, limit: LIMITS.parents });
    parents.forEach((item, index) => {
      const at = `/parents/${index}`;
      const parent = this.object(item, at, FIELDS.parent);
      if (!parent) return;
      this.storyId(parent.storyId, `${at}/storyId`);
      if (parent.storyId !== void 0 && parent.storyId === mine)
        this.say("shape_own_parent", "/storyId", void 0, [{ op: "remove", path: "/storyId" }]);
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
  people(value) {
    const people2 = this.list(value, "/people");
    if (people2.length > LIMITS.people) this.say("shape_limit", "/people", { field: "people", count: people2.length, limit: LIMITS.people });
    people2.forEach((item, index) => {
      const at = `/people/${index}`;
      const person = this.object(item, at, FIELDS.person);
      if (person) this.text(person.name, `${at}/name`, LIMITS.labelLength);
    });
  }
  variable(value, place) {
    if (!isObject(value)) return this.type(place, "object");
    if (value.type === void 0) return this.say("shape_required", `${place}/type`, { field: "type" });
    if (!this.oneOf(value.type, `${place}/type`, VARIABLE_TYPES)) return;
    this.object(value, place, FIELDS[value.type]);
    this.oneOf(value.carry, `${place}/carry`, CARRY);
    const { initial } = value;
    if (value.type === "bool") this.boolean(initial, `${place}/initial`);
    else if (value.type === "int") {
      const whole = ["initial", "min", "max"].filter((key) => this.whole(value[key], `${place}/${key}`));
      if (whole.length < 3) return;
      const [min, max, first] = [value.min, value.max, initial];
      const spanOk = min <= max && max - min <= LIMITS.intSpan;
      if (spanOk && first >= min && first <= max) return;
      const fix = spanOk ? [{ op: "replace", path: `${place}/initial`, value: Math.max(min, Math.min(max, first)) }] : void 0;
      this.say("shape_range", place, { min, max, initial: first, limit: LIMITS.intSpan }, fix);
    } else {
      const values = this.list(value.values, `${place}/values`);
      values.forEach((item, index) => this.id(item, `${place}/values/${index}`));
      this.string(initial, `${place}/initial`);
      if (value.values === void 0 || initial === void 0) return;
      const names = new Set(values.filter((item) => typeof item === "string"));
      if (names.size !== values.length || names.size < 2 || names.size > LIMITS.enumValues || !values.includes(initial)) {
        this.say("shape_enum", place, { limit: LIMITS.enumValues });
      }
    }
  }
  // ---------------------------------------------------------------- section 3
  node(value, place) {
    if (!isObject(value)) return this.type(place, "object");
    const kind = value.kind;
    if (kind === void 0) return this.say("shape_required", `${place}/kind`, { field: "kind" });
    if (!this.string(kind, `${place}/kind`)) return;
    const core = CORE_KINDS.includes(kind);
    if (!core && !EXTENSION_PATTERN.test(kind)) return this.say("shape_kind", `${place}/kind`, { kind });
    this.object(value, place, core ? FIELDS[kind] : FIELDS.extension);
    this.text(value.title, `${place}/title`);
    if (kind === "scene") this.scene(value, place);
    else if (kind === "choice") this.choice(value, place);
    else if (kind === "branch") this.branch(value, place);
    else if (kind === "ending") this.ending(value, place);
    else this.extension(value, place);
  }
  scene(node, place) {
    this.text(node.text, `${place}/text`);
    this.id(node.music, `${place}/music`);
    this.changes(node.do, `${place}/do`);
    this.link(node.next, `${place}/next`);
    this.oneOf(node.choiceAt, `${place}/choiceAt`, CHOICE_AT);
  }
  choice(node, place) {
    this.text(node.prompt, `${place}/prompt`, LIMITS.promptLength);
    const options = this.list(node.options, `${place}/options`);
    if (Array.isArray(node.options) && (options.length < 1 || options.length > LIMITS.options)) {
      this.say("shape_options", `${place}/options`, { count: options.length, limit: LIMITS.options });
    }
    const seen = /* @__PURE__ */ new Set();
    options.forEach((option, index) => this.option(option, `${place}/options/${index}`, seen));
    const free = options.flatMap(
      (option) => isObject(option) && option.if === void 0 && typeof option.id === "string" ? [option.id] : []
    );
    const { timer: timer2 } = node;
    const timed = timer2 !== void 0;
    if (timed && !isFiniteNumber(timer2)) this.type(`${place}/timer`, "integer");
    else if (timed && !(isWhole(timer2) && timer2 >= LIMITS.timerMin && timer2 <= LIMITS.timerMax)) {
      const near = Math.max(LIMITS.timerMin, Math.min(LIMITS.timerMax, Math.floor(timer2 + 0.5)));
      this.say("shape_timer", `${place}/timer`, { min: LIMITS.timerMin, max: LIMITS.timerMax }, [
        { op: "replace", path: `${place}/timer`, value: near }
      ]);
    }
    if (this.string(node.default, `${place}/default`) && !free.includes(node.default)) {
      const fix = free.length ? [{ op: "replace", path: `${place}/default`, value: free[0] }] : void 0;
      this.say("shape_default", `${place}/default`, { default: node.default }, fix);
    }
    const own2 = node.default !== void 0;
    const late = node.timeout !== void 0;
    if (timed ? own2 === late : late) {
      let fix;
      if (!timed) fix = [{ op: "add", path: `${place}/timer`, value: 10 }];
      else if (!own2 && free.length) fix = [{ op: "add", path: `${place}/default`, value: free[0] }];
      this.say("shape_timer_path", place, void 0, fix);
    }
    if (late) this.path(node.timeout, `${place}/timeout`);
  }
  option(value, place, seen) {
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
    if (spot !== void 0 && !(Array.isArray(spot) && spot.length === 2 && spot.every(isShare)))
      this.say("shape_option_place", `${place}/place`);
    this.text(option.lockedText, `${place}/lockedText`, LIMITS.labelLength);
    this.text(option.notice, `${place}/notice`, LIMITS.promptLength);
    this.oneOf(option.otherwise, `${place}/otherwise`, OTHERWISE);
    if (option.if !== void 0) this.condition(option.if, `${place}/if`);
    this.link(option.to, `${place}/to`);
    this.changes(option.do, `${place}/do`);
  }
  path(value, place) {
    const path = this.object(value, place, FIELDS.path);
    if (!path) return;
    this.link(path.to, `${place}/to`);
    this.changes(path.do, `${place}/do`);
  }
  branch(node, place) {
    this.list(node.cases, `${place}/cases`).forEach((item, index) => {
      const at = `${place}/cases/${index}`;
      const found = this.object(item, at, FIELDS.case);
      if (!found) return;
      if (found.if !== void 0) this.condition(found.if, `${at}/if`);
      this.link(found.to, `${at}/to`);
    });
    this.link(node.else, `${place}/else`);
  }
  ending(node, place) {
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
      if (found.if !== void 0) this.condition(found.if, `${at}/if`);
    });
    if (node.setback === true) {
      for (const field of ["do", "hidden", "continues", "next", "remarks", "after"]) {
        const at = `${place}/${field}`;
        if (node[field] !== void 0) this.say("shape_setback", at, { field }, [{ op: "remove", path: at }]);
      }
    } else if (node.next !== void 0 && node.continues !== true) this.say("shape_next", `${place}/next`);
  }
  extension(node, place) {
    this.whole(node.version, `${place}/version`, 1);
    if (node.config !== void 0 && !isObject(node.config)) this.type(`${place}/config`, "object");
    const outcomes = isObject(node.outcomes) ? node.outcomes : {};
    if (node.outcomes !== void 0 && !isObject(node.outcomes)) this.type(`${place}/outcomes`, "object");
    else if (node.outcomes !== void 0 && !Object.keys(outcomes).length) this.say("shape_outcomes", `${place}/outcomes`);
    for (const [id, outcome2] of Object.entries(outcomes)) {
      const at = pointer(`${place}/outcomes`, id);
      this.id(id, at);
      const path = this.object(outcome2, at, FIELDS.path);
      if (!path) continue;
      this.link(path.to, `${at}/to`, false);
      this.changes(path.do, `${at}/do`);
    }
    const listed = (value, at) => {
      if (this.string(value, at) && isObject(node.outcomes) && !hasOwn(outcomes, value))
        this.say("shape_unknown_outcome", at, { outcome: value });
    };
    if (node.fallback !== void 0) {
      const fallback = this.object(node.fallback, `${place}/fallback`, FIELDS.fallback);
      if (fallback) {
        listed(fallback.outcome, `${place}/fallback/outcome`);
        this.text(fallback.text, `${place}/fallback/text`);
      }
    }
    if (node.version === 1 && node.kind === MESSAGE) this.message(node, outcomes, place);
  }
  /** `std.message`, version 1: a message and up to three replies, each with an answer if it has one. */
  message(node, outcomes, place) {
    const at = `${place}/config`;
    const config = this.object(node.config ?? {}, at, FIELDS.message);
    if (!config) return;
    this.text(config.character, `${at}/character`, LIMITS.labelLength);
    this.text(config.message, `${at}/message`);
    const replies = this.list(config.replies, `${at}/replies`);
    if (Array.isArray(config.replies) && (replies.length < 1 || replies.length > 3))
      this.say("shape_config", `${at}/replies`, { kind: "std.message" });
    const ids = [];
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
  condition(value, place) {
    let parts = 0;
    let tooLarge = false;
    const visit = (item, at, level) => {
      parts += 1;
      if (level > LIMITS.conditionLevels || parts > LIMITS.conditionParts) {
        tooLarge = true;
        return;
      }
      if (!isObject(item)) return this.type(at, "object");
      const forms = CONDITION_FORMS.filter((form2) => item[form2] !== void 0);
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
  pick(value, place) {
    if (!this.string(value, place)) return;
    const dot = value.indexOf(".");
    const names = dot < 0 ? [] : pickNames(own(this.nodes, value.slice(0, dot)));
    if (names.includes(value.slice(dot + 1))) return;
    const all = Object.entries(this.nodes).flatMap(([id, node]) => pickNames(node).map((name) => `${id}.${name}`));
    this.say("shape_unknown_pick", place, { pick: value, ...meant(value, all) });
  }
  compare(item, place) {
    const operator = this.oneOf(item.is, `${place}/is`, OPERATORS) ? item.is : void 0;
    if (item.value === void 0 === (item.other === void 0)) this.say("shape_condition", place);
    const left = this.known(item.var, `${place}/var`);
    if (left && operator && operator !== "==" && operator !== "!=" && left.type !== "int") {
      this.say("shape_operator", `${place}/is`, { operator, variable: item.var });
    }
    if (item.value !== void 0) this.fits(left, item.var, item.value, `${place}/value`);
    if (item.other === void 0) return;
    const right = this.known(item.other, `${place}/other`);
    if (!left || !right) return;
    const values = (variable) => Array.isArray(variable.values) ? [...variable.values].map(String).sort().join(" ") : "";
    if (left.type !== right.type || values(left) !== values(right)) {
      this.say("shape_compare", `${place}/other`, { variable: item.var, other: item.other });
    }
  }
  known(value, place) {
    if (!this.string(value, place)) return void 0;
    const variable = own(this.variables, value);
    if (variable === void 0)
      this.say("shape_unknown_variable", place, { variable: value, ...meant(value, Object.keys(this.variables)) });
    return isObject(variable) ? variable : void 0;
  }
  fits(variable, id, value, place) {
    if (!variable || !VARIABLE_TYPES.includes(variable.type)) return;
    const right = variable.type === "int" ? isWhole(value) : variable.type === "bool" ? typeof value === "boolean" : Array.isArray(variable.values) && typeof value === "string" && variable.values.includes(value);
    if (!right) this.say("shape_variable_value", place, { variable: id });
  }
  changes(value, place) {
    this.list(value, place).forEach((item, index) => {
      const at = `${place}/${index}`;
      if (!isObject(item)) return this.type(at, "object");
      if (item.set === void 0 === (item.add === void 0)) return this.say("shape_change", at);
      this.object(item, at, item.set === void 0 ? FIELDS.add : FIELDS.set);
      this.boolean(item.once, `${at}/once`);
      if (item.set !== void 0) {
        const variable2 = this.known(item.set, `${at}/set`);
        if (item.to !== void 0) this.fits(variable2, item.set, item.to, `${at}/to`);
        return;
      }
      const variable = this.known(item.add, `${at}/add`);
      if (variable && variable.type !== "int") this.say("shape_operator", `${at}/add`, { operator: "add", variable: item.add });
      this.whole(item.by, `${at}/by`);
    });
  }
  // ---------------------------------------------------------------- section 3: after parts
  afterParts(doc) {
    const nodes = this.nodes;
    const behind2 = /* @__PURE__ */ new Set();
    const todo = Object.values(nodes).flatMap((node) => node.kind === "ending" && node.after !== void 0 ? [node.after] : []);
    while (todo.length) {
      const id = todo.pop();
      if (behind2.has(id) || !hasOwn(nodes, id)) continue;
      behind2.add(id);
      const node = nodes[id];
      if (node.kind === "scene" || node.kind === "choice" || node.kind === "ending") {
        this.say("shape_after_kind", pointer("/nodes", id), { kind: node.kind });
      } else for (const link of links(node)) if (link.to !== void 0) todo.push(link.to);
    }
    const inside = (id) => {
      const kind = id !== void 0 && behind2.has(id) ? nodes[id].kind : "scene";
      return kind === "branch" || kind.includes(".");
    };
    if (inside(doc.start)) this.say("shape_after_entry", "/start", { to: doc.start });
    for (const [id, node] of Object.entries(nodes)) {
      if (behind2.has(id)) continue;
      if (node.kind === MESSAGE && node.version === 1) this.say("shape_message_place", pointer("/nodes", id));
      for (const link of links(node)) {
        const at = pointer("/nodes", id) + link.path;
        if (link.to === void 0 && node.kind.includes(".")) this.say("shape_link_missing", at, { field: "to" });
        if (node.kind !== "ending" && inside(link.to)) this.say("shape_after_entry", at, { to: link.to });
      }
    }
  }
  // ---------------------------------------------------------------- section 5
  media(doc) {
    const listed = /* @__PURE__ */ new Map();
    const seen = /* @__PURE__ */ new Set();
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
    const use = (value, place, kind, limit) => {
      if (!this.string(value, place)) return;
      if (!isPackagePath(value)) return this.say("shape_path", place, { path: value });
      const { folder, endings } = PLACES[kind];
      if (!value.startsWith(folder) || !endings.some((ending) => value.endsWith(ending))) {
        this.say("shape_place", place, { path: value, folder, endings: endings.join(", ") });
      }
      if (!Array.isArray(doc.files)) return;
      const bytes = listed.get(value);
      if (!seen.has(value.toLowerCase())) this.say("shape_file_missing", place, { path: value });
      else if (limit !== void 0 && bytes !== void 0 && bytes > limit) this.say("shape_file_size", place, { path: value, limit });
    };
    this.pictureFile(doc.cover, "/cover", use);
    this.notes(doc.notes, use);
    const clips = isObject(doc.clips) ? doc.clips : {};
    if (doc.clips !== void 0 && !isObject(doc.clips)) this.type("/clips", "object");
    for (const [id, value] of Object.entries(clips)) this.clip(id, value, pointer("/clips", id), use);
    const pictures = isObject(doc.pictures) ? doc.pictures : {};
    if (doc.pictures !== void 0 && !isObject(doc.pictures)) this.type("/pictures", "object");
    for (const [id, value] of Object.entries(pictures)) this.pictures(id, value, pointer("/pictures", id), use);
    const music = isObject(doc.music) ? doc.music : {};
    if (doc.music !== void 0 && !isObject(doc.music)) this.type("/music", "object");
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
    if (doc.sounds !== void 0 && !isObject(doc.sounds)) this.type("/sounds", "object");
    for (const [id, value] of Object.entries(sounds)) this.sounds(id, value, pointer("/sounds", id), use);
    const voices = isObject(doc.voices) ? doc.voices : {};
    if (doc.voices !== void 0 && !isObject(doc.voices)) this.type("/voices", "object");
    for (const [id, value] of Object.entries(voices)) this.voices(id, value, pointer("/voices", id), use);
  }
  /** What somebody needs who writes on (section 9): words, and pictures that are in the package like any other. */
  notes(value, use) {
    if (value === void 0) return;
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
      for (const field of ["about", "look", "voice"]) this.text(one[field], `${at}/${field}`);
      if (one.picture !== void 0) use(one.picture, `${at}/picture`, "picture", LIMITS.pictureBytes);
      if (one.voices !== void 0 && !isObject(one.voices)) this.type(`${at}/voices`, "object");
      for (const [tag, item2] of Object.entries(isObject(one.voices) ? one.voices : {})) {
        const place = pointer(`${at}/voices`, tag);
        this.tag(tag, place);
        const voice = this.object(item2, place, FIELDS.voice);
        for (const field of ["service", "id", "name"]) if (voice) this.string(voice[field], `${place}/${field}`);
      }
    });
  }
  /** One file of a picture, or one per language with the default among them. */
  pictureFile(value, place, use, kind = "picture") {
    const limit = kind === "picture" ? LIMITS.pictureBytes : LIMITS.movingBytes;
    if (!isObject(value)) return use(value, place, kind, limit);
    for (const [tag, file] of Object.entries(value)) {
      const at = pointer(place, tag);
      this.tag(tag, at);
      use(file, at, kind, limit);
    }
    if (this.language !== void 0 && !hasOwn(value, this.language)) this.say("shape_text_default", place, { language: this.language });
  }
  /** `from` and `at`; undefined when they are no numbers, which has been said then. */
  moment(value, place) {
    const from = value.from === void 0 ? 1 : value.from;
    const at = value.at === void 0 ? 0 : value.at;
    if (!isFiniteNumber(at)) this.type(`${place}/at`, "number");
    return this.whole(from, `${place}/from`) && isFiniteNumber(at) ? [from, at] : void 0;
  }
  /** The pictures of a scene: the first one stands from the first line on, each of the others comes later. A message has the face of who writes it. */
  pictures(id, value, place, use) {
    const node = own(this.nodes, id);
    if (!isObject(node) || !hasPictures(node)) this.say("shape_picture_scene", place, { id });
    if (Array.isArray(value) && !value.length) this.say("shape_picture_from", place);
    let before = null;
    this.list(value, place).forEach((item, index) => {
      const at = `${place}/${index}`;
      const picture = this.object(item, at, FIELDS.picture);
      if (!picture) return;
      this.pictureFile(picture.file, `${at}/file`, use);
      if (picture.video !== void 0) this.pictureFile(picture.video, `${at}/video`, use, "moving");
      this.text(picture.alt, `${at}/alt`, LIMITS.promptLength);
      this.boolean(picture.dissolve, `${at}/dissolve`);
      this.seconds(picture.stays, `${at}/stays`, LIMITS.stays);
      const moment = this.moment(picture, at);
      if (!moment) return;
      const wrong = misplaced(moment, index === 0 ? null : before);
      if (wrong) this.say("shape_picture_from", wrong === "at" && picture.at !== void 0 ? `${at}/at` : `${at}/from`);
      before = moment;
    });
  }
  /** The sounds of a scene, in any order: each comes with a line, or a share of it later. */
  sounds(id, value, place, use) {
    const node = own(this.nodes, id);
    if (!isObject(node) || node.kind !== "scene") this.say("shape_sound_scene", place, { id });
    this.list(value, place).forEach((item, index) => {
      const at = `${place}/${index}`;
      const sound = this.object(item, at, FIELDS.sound);
      if (!sound) return;
      use(sound.file, `${at}/file`, "music", LIMITS.musicBytes);
      if (sound.loop !== void 0 && typeof sound.loop !== "boolean") this.type(`${at}/loop`, "boolean");
      if (sound.loop === true && !(typeof sound.seconds === "number" && sound.seconds > 0)) this.type(`${at}/seconds`, "number");
      const moment = this.moment(sound, at);
      if (moment && moment[0] < 1) this.say("shape_sound_from", `${at}/from`);
      else if (moment && !isShare(moment[1])) this.say("shape_sound_from", `${at}/at`);
    });
  }
  /** One entry for each line of the text in that language: a sound, or null where nobody speaks. */
  voices(id, value, place, use) {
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
      const text2 = own(texts, language);
      const lines2 = typeof text2 === "string" ? linesOf(text2).length : 0;
      if (Array.isArray(list) && files.length !== lines2) this.say("shape_voice_lines", at, { language, voices: files.length, lines: lines2 });
    }
  }
  seconds(value, place, most = Infinity) {
    if (value !== void 0 && !(isFiniteNumber(value) && value > 0 && value <= most)) this.say("shape_seconds", place);
  }
  /** The shortest and the longest path. */
  span(value) {
    if (value === void 0) return;
    if (!Array.isArray(value) || value.length !== 2) return this.type("/seconds", "list");
    value.forEach((one, index) => this.seconds(one ?? null, `/seconds/${index}`));
    if (value[0] > value[1]) this.say("shape_seconds", "/seconds");
  }
  /** How captions look: what of it a player does not know it leaves out (look.ts), so nobody has to be told of a colour. */
  captionLook(value, place) {
    const look2 = value === void 0 ? void 0 : this.object(value, place, FIELDS.captionLook);
    if (!look2) return;
    if (look2.all !== void 0 && !isObject(look2.all)) this.type(`${place}/all`, "object");
    if (look2.own !== void 0 && !isObject(look2.own)) return this.type(`${place}/own`, "object");
    for (const [n, one] of Object.entries(look2.own ?? {}))
      if (!isObject(one)) this.type(pointer(`${place}/own`, n), "object");
  }
  clip(id, value, place, use) {
    this.id(id, place);
    const clip = this.object(value, place, FIELDS.clip);
    if (!clip) return;
    use(clip.file, `${place}/file`, "clip");
    this.seconds(clip.seconds, `${place}/seconds`);
    this.tag(clip.spoken, `${place}/spoken`);
    this.boolean(clip.music, `${place}/music`);
    this.captionLook(clip.captionLook, `${place}/captionLook`);
    if (clip.captions === void 0) return;
    if (!isObject(clip.captions)) return this.type(`${place}/captions`, "object");
    for (const [tag, file] of Object.entries(clip.captions)) {
      const at = pointer(`${place}/captions`, tag);
      this.tag(tag, at);
      use(file, at, "caption", LIMITS.captionBytes);
    }
  }
};
function lastPart(place) {
  return place.slice(place.lastIndexOf("/") + 1);
}

// plugins/story/studio/features/story/core/rules.ts
function copyState(state) {
  return { values: { ...state.values }, visited: new Set(state.visited), taken: new Set(state.taken), used: new Set(state.used) };
}
function takesOver(variable, value) {
  if (variable.carry !== "in" && variable.carry !== "both") return false;
  if (variable.type === "bool") return typeof value === "boolean";
  if (variable.type === "int") return typeof value === "number" && Number.isInteger(value);
  return typeof value === "string" && variable.values.includes(value);
}
function clamp(variable, value) {
  return variable.type === "int" ? Math.max(variable.min, Math.min(variable.max, value)) : value;
}
function firstState(story3, handed = {}) {
  const values = {};
  for (const [id, variable] of Object.entries(story3.variables ?? {})) {
    const value = own(handed, id);
    values[id] = takesOver(variable, value) ? clamp(variable, value) : variable.initial;
  }
  return { values, visited: /* @__PURE__ */ new Set(), taken: /* @__PURE__ */ new Set(), used: /* @__PURE__ */ new Set() };
}
function judge(condition, state) {
  if (condition.all) return condition.all.every((part) => judge(part, state));
  if (condition.any) return condition.any.some((part) => judge(part, state));
  if (condition.not) return !judge(condition.not, state);
  if (condition.visited !== void 0) return state.visited.has(condition.visited);
  if (condition.picked !== void 0) return state.taken.has(condition.picked);
  const left = state.values[condition.var];
  const right = condition.other === void 0 ? condition.value : state.values[condition.other];
  switch (condition.is) {
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case "<":
      return left < right;
    case "<=":
      return left <= right;
    case ">":
      return left > right;
    default:
      return left >= right;
  }
}
function applyChanges(story3, state, changes, place) {
  changes?.forEach((change, index) => {
    if (change.once) {
      const mark = `${place}#${index}`;
      if (state.used.has(mark)) return;
      state.used.add(mark);
    }
    const id = change.set ?? change.add;
    const variable = own(story3.variables ?? {}, id);
    if (!variable) return;
    const value = change.set === void 0 ? state.values[id] + change.by : change.to;
    state.values[id] = clamp(variable, value);
  });
}
function shownOptions(node, state) {
  const shown = [];
  for (const option of node.options) {
    const locked = option.if !== void 0 && !judge(option.if, state);
    if (!locked || option.otherwise === "locked") shown.push({ option, locked });
  }
  return shown;
}
function hasTimer(node) {
  return node.timer !== void 0;
}
function pathOf(node, name) {
  if (node.kind !== "choice") return own(node.outcomes, name);
  return name === TIMEOUT ? node.timeout : node.options.find((option) => option.id === name);
}
function take(story3, state, id, name) {
  const path = pathOf(story3.nodes[id], name);
  state.taken.add(`${id}.${name}`);
  applyChanges(story3, state, path?.do, `${id}.${name}`);
  return path?.to;
}
function settle(story3, state, to, onScene) {
  const steps = [];
  const seen = /* @__PURE__ */ new Set();
  let looped;
  let id = to;
  const stopped = (code, node) => ({
    node: null,
    options: [],
    steps,
    problem: { code, node }
  });
  for (let instant = 0; ; ) {
    const node = id === void 0 ? void 0 : own(story3.nodes, id);
    if (id === void 0 || !node) return stopped("no_link", id ?? "");
    steps.push({ kind: "node", node: id });
    if (node.kind === "branch" || node.kind === "choice") {
      if (seen.has(id)) looped ??= id;
      seen.add(id);
    }
    if (node.kind === "branch") {
      const index = node.cases.findIndex((item) => judge(item.if, state));
      steps.push({ kind: "case", node: id, case: index < 0 ? null : index });
      state.visited.add(id);
      id = index < 0 ? node.else : node.cases[index].to;
    } else if (node.kind === "choice") {
      const options = shownOptions(node, state);
      if (options.every((item) => item.locked)) return stopped("no_option", id);
      if (options.length > 1 || !hasTimer(node) || node.timeout) {
        state.visited.add(id);
        return { node: id, options, steps };
      }
      const option = options[0].option.id;
      state.visited.add(id);
      steps.push({ kind: "only", node: id, option });
      id = take(story3, state, id, option);
    } else {
      if (node.kind === "scene" || node.kind === "ending") onScene?.(copyState(state));
      state.visited.add(id);
      if (node.kind === "scene" || node.kind === "ending") applyChanges(story3, state, node.do, id);
      return { node: id, options: [], steps };
    }
    instant += 1;
    if (instant > LIMITS.instantNodes) return stopped("instant_loop", looped ?? to);
  }
}
function pickAtTimeUp(node) {
  if (!hasTimer(node)) return null;
  return node.default ?? (node.timeout ? TIMEOUT : null);
}

// plugins/story/studio/features/story/core/same.ts
var MEDIA = ["clips", "pictures", "sounds", "voices"];
var contents = /* @__PURE__ */ new WeakMap();
function contentOf(story3) {
  const { files } = story3;
  if (!files) return (path) => path;
  if (!contents.has(files)) contents.set(files, new Map(files.map(({ path, sha256 }) => [path, sha256])));
  const hashes = contents.get(files);
  return (path) => hashes.get(path) ?? path;
}
function shownAt(story3, id) {
  const node = story3.nodes[id];
  const content = contentOf(story3);
  const kept2 = MEDIA.map(
    (what) => JSON.stringify(own(story3[what] ?? {}, id), (_, value) => typeof value === "string" ? content(value) : value)
  );
  const { studio } = story3;
  if (node.kind === "scene") {
    const { title, text: text2, music, choiceAt } = node;
    const bound = own(studio?.clips ?? {}, id);
    const words2 = Object.values(typeof text2 === "object" ? text2 : { text: text2 ?? "" });
    const seen = kept2[0] || kept2[1] || bound?.source || bound?.pictures?.length;
    if (!seen && words2.every(isBlank)) return null;
    return [node.kind, seen ? null : title, text2, music, choiceAt, bound, ...kept2];
  }
  if (node.kind !== "choice") return null;
  const { prompt, timer: timer2, options, default: first } = node;
  return [
    node.kind,
    prompt,
    timer2,
    options.findIndex((option) => option.id === first),
    options.map(({ label, place, otherwise, lockedText }) => [label, place, otherwise, lockedText]),
    ...kept2
  ];
}
var equal = (a, b) => a === b || typeof a === "object" && JSON.stringify(a) === JSON.stringify(b);
function alike(story3, a, b) {
  if (a === b) return true;
  const [one, other] = [own(story3.nodes, a), own(story3.nodes, b)];
  if (!one || !other || one.kind !== other.kind || !equal(one.text, other.text) || !equal(one.prompt, other.prompt)) return false;
  const [here, there] = [shownAt(story3, a), shownAt(story3, b)];
  return here !== null && there !== null && here.every((part, index) => equal(part, there[index]));
}
function twins(story3) {
  const first = /* @__PURE__ */ new Map();
  return Object.keys(story3.nodes).flatMap((id) => {
    const shown = shownAt(story3, id);
    if (!shown) return [];
    const name = JSON.stringify(shown);
    if (first.has(name)) return [[id, first.get(name)]];
    first.set(name, id);
    return [];
  });
}
var waysFrom = ({ nodeOf, edges, begins, until }, at) => edges.slice(begins[at], until[at]).map(({ to, place }) => ({ way: place.slice(7 + nodeOf[at].length), to }));
function unsure({ loose, back }) {
  const found = new Set(loose);
  if (back[0].length) found.add(0);
  for (const at of found) for (const { from } of back[at]) found.add(from);
  return found;
}
function sameEitherWay(story3, paths) {
  if (!paths.complete) return [];
  const { nodeOf, edges, begins, until } = paths;
  const same = sameness(story3, paths);
  const open = unsure(paths);
  const found = /* @__PURE__ */ new Map();
  for (let at = 1; at < nodeOf.length; at += 1) {
    const id = nodeOf[at];
    if (story3.nodes[id].kind !== "choice" || found.get(id) === false) continue;
    if (open.has(at)) found.set(id, false);
    else if (until[at] - begins[at] > 1) {
      let all = true;
      for (let next = begins[at] + 1; all && next < until[at]; next += 1) all = same(edges[begins[at]].to, edges[next].to);
      found.set(id, all);
    }
  }
  return Object.keys(story3.nodes).filter((id) => found.get(id));
}
function sameness(story3, { nodeOf, edges, begins, until, remarks, handed }) {
  const as = /* @__PURE__ */ new Map();
  const differ = /* @__PURE__ */ new Set();
  const first = (at) => {
    for (let up = as.get(at); up !== void 0; up = as.get(at)) at = up;
    return at;
  };
  const looksSame = (a, b) => {
    const count = until[a] - begins[a];
    if (count !== until[b] - begins[b] || remarks[a] !== remarks[b] || handed[a] !== handed[b] || !alike(story3, nodeOf[a], nodeOf[b]))
      return false;
    for (let way = 0; way < count; way += 1)
      if (edges[begins[a] + way].place.slice(7 + nodeOf[a].length) !== edges[begins[b] + way].place.slice(7 + nodeOf[b].length))
        return false;
    return true;
  };
  return (one, other) => {
    const [around, open] = [[], []];
    const known2 = /* @__PURE__ */ new Map();
    let count = 0;
    const into = (a, b) => {
      if (a === b || first(a) === first(b)) return true;
      const name = Math.min(a, b) * nodeOf.length + Math.max(a, b);
      const met = known2.get(name);
      if (met) around.at(-1).low = Math.min(around.at(-1).low, met.at);
      else if (differ.has(name) || !looksSame(a, b)) {
        differ.add(name);
        return false;
      } else {
        const pair = { a, b, name, next: 0, at: count, low: count };
        count += 1;
        known2.set(name, pair);
        around.push(pair);
        open.push(pair);
      }
      return true;
    };
    let good = into(one, other);
    while (good && around.length) {
      const pair = around.at(-1);
      if (pair.next < until[pair.a] - begins[pair.a]) {
        good = into(edges[begins[pair.a] + pair.next].to, edges[begins[pair.b] + pair.next].to);
        pair.next += 1;
        continue;
      }
      around.pop();
      if (pair.low < pair.at) around.at(-1).low = Math.min(around.at(-1).low, pair.low);
      else
        for (const sure of open.splice(open.lastIndexOf(pair))) {
          known2.delete(sure.name);
          if (first(sure.a) !== first(sure.b)) as.set(first(sure.a), first(sure.b));
        }
    }
    for (const { name } of around) differ.add(name);
    return good;
  };
}

// plugins/story/studio/features/story/core/walk.ts
function reads(condition, into) {
  for (const part of condition.all ?? condition.any ?? (condition.not ? [condition.not] : [])) reads(part, into);
  if (condition.var !== void 0) into.add(`v ${condition.var}`);
  if (condition.other !== void 0) into.add(`v ${condition.other}`);
  if (condition.visited !== void 0) into.add(`n ${condition.visited}`);
  if (condition.picked !== void 0) into.add(`t ${condition.picked}`);
}
var handsOn = ({ carry }) => carry === "out" || carry === "both";
function liveAt(story3, ends = false) {
  const live = /* @__PURE__ */ new Map();
  const before = /* @__PURE__ */ new Map();
  for (const [id, node] of Object.entries(story3.nodes)) {
    const own2 = /* @__PURE__ */ new Set();
    const marks = (list, place) => list?.forEach((change, index) => change.once && own2.add(`u ${place}#${index}`));
    if (node.kind === "scene" || node.kind === "ending") {
      marks(node.do, id);
      if (ends && node.kind === "ending" && !isSetback(node)) {
        for (const remark of node.remarks ?? []) if (remark.if) reads(remark.if, own2);
        for (const [name, variable] of Object.entries(story3.variables ?? {})) if (handsOn(variable)) own2.add(`v ${name}`);
      }
    } else if (node.kind === "branch") for (const item of node.cases) reads(item.if, own2);
    else if (node.kind === "choice") {
      for (const option of node.options) {
        if (option.if) reads(option.if, own2);
        marks(option.do, `${id}.${option.id}`);
      }
      marks(node.timeout?.do, `${id}.${TIMEOUT}`);
    } else if (isExtension(node)) for (const [name, outcome2] of Object.entries(node.outcomes)) marks(outcome2.do, `${id}.${name}`);
    live.set(id, own2);
    for (const { to } of links(node)) if (to !== void 0) before.set(to, [...before.get(to) ?? [], id]);
  }
  const todo = [...live.keys()];
  while (todo.length) {
    const id = todo.pop();
    const own2 = live.get(id);
    for (const previous of before.get(id) ?? []) {
      const set = live.get(previous);
      const size = set.size;
      for (const item of own2) set.add(item);
      if (set.size > size) todo.push(previous);
    }
  }
  const part = (set, letter) => [...set].filter((item) => item.startsWith(letter)).map((item) => item.slice(2)).sort();
  return new Map(
    [...live].map(([id, set]) => [
      id,
      { values: part(set, "v "), visited: part(set, "n "), taken: part(set, "t "), used: part(set, "u ") }
    ])
  );
}
function stateNames(story3) {
  return namesFrom(liveAt(story3));
}
var weightAt = ({ values, visited, taken, used }) => 1 + Math.floor(Math.max(0, values.length + visited.length + taken.length + used.length - 50) / 10);
var lean = (state, { visited, taken, used }) => {
  state.visited = new Set(visited.filter((one) => state.visited.has(one)));
  state.taken = new Set(taken.filter((one) => state.taken.has(one)));
  state.used = new Set(used.filter((one) => state.used.has(one)));
};
function namesFrom(live) {
  return (id, state, options) => {
    const { values, visited, taken, used } = live.get(id);
    let out = `${id}|`;
    for (const { option, locked } of options) if (!locked) out += `${option.id},`;
    out += "|";
    for (const item of values) out += `${String(state.values[item])},`;
    for (const item of visited) out += state.visited.has(item) ? "1" : "0";
    for (const item of taken) out += state.taken.has(item) ? "1" : "0";
    for (const item of used) out += state.used.has(item) ? "1" : "0";
    return out;
  };
}
function* starts(story3, live) {
  yield {};
  const carried = Object.entries(story3.variables ?? {}).filter(
    ([id, variable]) => (variable.carry === "in" || variable.carry === "both") && live.values.includes(id)
  );
  if (!carried.length) return;
  const choices = carried.map(([, variable]) => valuesOf(variable));
  const at = choices.map(() => 0);
  for (; ; ) {
    yield Object.fromEntries(carried.map(([id], index) => [id, choices[index][at[index]]]));
    let digit = at.length - 1;
    while (digit >= 0 && ++at[digit] === choices[digit].length) at[digit--] = 0;
    if (digit < 0) return;
  }
}
function valuesOf(variable) {
  if (variable.type === "bool") return [false, true];
  if (variable.type === "enum") return variable.values;
  return Array.from({ length: variable.max - variable.min + 1 }, (_, index) => variable.min + index);
}
var STUCK = 0;
var NONE = -1;
function walkPaths(story3, limit, ends = false) {
  const live = liveAt(story3, ends);
  const nameOf2 = namesFrom(live);
  const index = /* @__PURE__ */ new Map();
  const nodeOf = [""];
  const quiet = [NONE];
  const back = [[]];
  const edges = [];
  const [begins, until] = [[0], [0]];
  const [remarks, handed] = [[], []];
  const loose = /* @__PURE__ */ new Set();
  const goals = /* @__PURE__ */ new Set();
  const goalsByFallback = /* @__PURE__ */ new Set();
  const arrivals = /* @__PURE__ */ new Set();
  const unasked = [];
  const first = /* @__PURE__ */ new Set();
  const queue = [];
  const urgent = [];
  let head = 0;
  let complete = true;
  let weight = 0;
  const over = new Set(Object.keys(story3.nodes).filter((id) => story3.nodes[id].kind === "ending"));
  for (const id of over) for (const { to } of links(story3.nodes[id])) if (to !== void 0 && hasOwn(story3.nodes, to)) over.add(to);
  const entered = /* @__PURE__ */ new Set();
  const stoppedAt = /* @__PURE__ */ new Set();
  const taken = /* @__PURE__ */ new Set();
  const cases = /* @__PURE__ */ new Set();
  const instant = /* @__PURE__ */ new Set();
  const nothingToTake = /* @__PURE__ */ new Set();
  const unknown2 = (from) => {
    if (from !== NONE) {
      goals.add(from);
      goalsByFallback.add(from);
      arrivals.add(from);
      loose.add(from);
    }
    return NONE;
  };
  const go = (state, to, from, place, { byFallback = true, isQuiet = false } = {}) => {
    let reached2 = state;
    const stop = settle(story3, state, to, ends ? (before) => reached2 = before : void 0);
    for (const step of stop.steps) {
      if (step.kind === "node") entered.add(step.node);
      else if (step.kind === "only") taken.add(`${step.node}.${step.option}`);
      else cases.add(`${step.node}#${step.case}`);
    }
    let target;
    if (stop.problem) {
      if (stop.problem.code === "no_link") return unknown2(from);
      (stop.problem.code === "instant_loop" ? instant : nothingToTake).add(stop.problem.node);
      target = STUCK;
    } else {
      const id = stop.node;
      stoppedAt.add(id);
      const open = stop.options.flatMap((item) => item.locked ? [] : [item.option.id]);
      const node = story3.nodes[id];
      const said2 = ends && node.kind === "ending" && !isSetback(node) ? remarksAt(node, reached2) : null;
      const name = nameOf2(id, state, stop.options) + (said2 === null ? "" : `|${said2}`);
      const known2 = index.get(name);
      if (known2 === void 0 && weight >= limit) {
        complete = false;
        return unknown2(from);
      }
      target = known2 ?? nodeOf.length;
      if (known2 === void 0) {
        index.set(name, target);
        weight += weightAt(live.get(id));
        lean(state, live.get(id));
        nodeOf.push(id);
        quiet.push(NONE);
        back.push([]);
        if (said2 !== null) {
          remarks[target] = said2;
          handed[target] = out.map((one) => String(state.values[one])).join();
        }
        (isQuiet ? urgent : queue).push({ at: target, state, open });
      }
    }
    if (from !== NONE) {
      back[target].push({ from, byFallback });
      edges.push({ from, to: target, place });
    } else first.add(target);
    return target;
  };
  const expand = (pending) => {
    begins[pending.at] = edges.length;
    goAhead(pending);
    until[pending.at] = edges.length;
  };
  const goAhead = ({ at, state, open }) => {
    const id = nodeOf[at];
    const node = story3.nodes[id];
    const place = `/nodes/${id}`;
    if (over.has(id)) {
      goals.add(at);
      goalsByFallback.add(at);
    }
    if (node.kind === "scene") {
      quiet[at] = go(state, node.next, at, `${place}/next`, { isQuiet: true });
      return;
    }
    if (node.kind === "ending") {
      if (!isSetback(node)) arrivals.add(at);
      if (node.after !== void 0) go(state, node.after, at, `${place}/after`);
      return;
    }
    const follow = (name, from, isQuiet, byFallback = true) => {
      const copy = copyState(state);
      taken.add(`${id}.${name}`);
      const reached2 = go(copy, take(story3, copy, id, name), at, from, { byFallback, isQuiet });
      if (isQuiet) quiet[at] = reached2;
      if (isQuiet || isExtension(node) && byFallback) unasked.push({ to: reached2, place: from });
    };
    if (isExtension(node)) {
      for (const [name, outcome2] of Object.entries(node.outcomes)) {
        const byFallback = name === node.fallback.outcome;
        if (outcome2.to !== void 0) follow(name, pointer(`${place}/outcomes`, name), false, byFallback);
      }
      return;
    }
    const choice = node;
    const atTimeUp2 = pickAtTimeUp(choice);
    choice.options.forEach((option, position) => {
      if (open.includes(option.id)) follow(option.id, `${place}/options/${position}`, option.id === atTimeUp2);
    });
    if (choice.timeout) follow(TIMEOUT, `${place}/timeout`, atTimeUp2 === TIMEOUT);
  };
  const out = Object.entries(story3.variables ?? {}).flatMap(([id, variable]) => handsOn(variable) ? [id] : []);
  let tries = 0;
  for (const handed2 of starts(story3, live.get(story3.start))) {
    tries += 1;
    if (tries > limit) complete = false;
    if (!complete) break;
    go(firstState(story3, handed2), story3.start, NONE, "/start", { isQuiet: true });
    while (urgent.length || head < queue.length) {
      if (urgent.length) expand(urgent.pop());
      else {
        const next = queue[head];
        queue[head] = null;
        head += 1;
        expand(next);
      }
    }
    head = queue.length = 0;
  }
  return {
    nodeOf,
    edges,
    begins,
    until,
    remarks,
    handed,
    loose,
    complete,
    states: index.size,
    quiet,
    back,
    goals,
    goalsByFallback,
    arrivals,
    unasked,
    first,
    over,
    entered,
    stoppedAt,
    taken,
    cases,
    instant,
    nothingToTake
  };
}
var remarksAt = ({ remarks = [] }, state) => remarks.flatMap((remark, index) => !remark.if || judge(remark.if, state) ? [index] : []).slice(0, LIMITS.remarksShown).join();
function walkStory(story3, limit = LIMITS.states) {
  if (!hasStart(story3)) return { findings: [], states: 0, complete: true };
  const paths = walkPaths(story3, limit);
  const { nodeOf, quiet, back, edges, goals, goalsByFallback, arrivals, unasked, first, over, complete } = paths;
  const { entered, stoppedAt, taken, cases, instant, nothingToTake } = paths;
  const findings = [];
  const say2 = (level, code, place, params, fix) => findings.push(finding(story3, level, code, place, params, fix));
  const before = (targets, onlyFallback) => {
    const good = new Set(targets);
    const todo = [...targets];
    while (todo.length) {
      for (const { from, byFallback } of back[todo.pop()]) {
        if (good.has(from) || onlyFallback && !byFallback) continue;
        good.add(from);
        todo.push(from);
      }
    }
    return good;
  };
  const lost = (targets, onlyFallback) => {
    const good = before(targets, onlyFallback);
    const places = new Set(
      edges.filter(({ from, to }) => good.has(from) && !good.has(to) && !over.has(nodeOf[from])).map(({ place }) => place)
    );
    if ([...first].some((state) => !good.has(state))) places.add("/start");
    return places;
  };
  const dead = lost(goals, false);
  for (const place of dead) say2("error", "dead_end", place);
  for (const place of lost(goalsByFallback, true)) if (!dead.has(place)) say2("error", "dead_end_fallback", place);
  for (const id of quietLoops(quiet, first).map((state) => nodeOf[state])) say2("error", "never_ends", `/nodes/${id}`);
  for (const id of instant) say2("error", "instant_loop", `/nodes/${id}`);
  for (const id of nothingToTake) say2("error", "no_option", `/nodes/${id}`);
  const changed = (inside) => new Set(
    Object.entries(story3.nodes).filter(([id, { kind }]) => (over.has(id) && kind !== "ending") === inside).flatMap(([, node]) => changesOf(node).map((change) => change.set ?? change.add))
  );
  const [during, afterwards] = [changed(false), changed(true)];
  for (const [id, variable] of Object.entries(story3.variables ?? {})) {
    if (handsOn(variable) && afterwards.has(id) && !during.has(id)) say2("warning", "after_only", `/variables/${id}`, { name: id });
  }
  const walls = /* @__PURE__ */ new Set();
  for (const { to, place } of unasked) {
    let at = to;
    for (const met = /* @__PURE__ */ new Set(); at > STUCK && story3.nodes[nodeOf[at]].kind === "scene" && !met.has(at); at = quiet[at]) met.add(at);
    if (at > STUCK && isSetback(story3.nodes[nodeOf[at]])) walls.add(place);
  }
  for (const place of walls) say2("warning", "setback_by_default", place);
  const arrive2 = before(arrivals, false);
  const caught = new Set([...before(goals, false)].filter((at) => !arrive2.has(at)));
  if ([...first].some((at) => caught.has(at))) say2("warning", "setback_only", "/start");
  else
    for (const id of new Set([...caught].map((at) => nodeOf[at])))
      if (story3.nodes[id].kind === "choice") say2("warning", "setback_only", `/nodes/${id}`);
  if (!complete) say2("warning", "not_fully_checked", "", { limit });
  else {
    let same = sameEitherWay(story3, paths);
    if (same.length && endsDiffer(story3)) same = sameEitherWay(story3, walkPaths(story3, limit, true));
    for (const id of same) say2("warning", "same_either_way", `/nodes/${id}`);
    for (const [id, node] of Object.entries(story3.nodes)) {
      const place = `/nodes/${id}`;
      if (!entered.has(id)) {
        say2("warning", node.kind === "ending" ? "ending_unreachable" : "never_shown", place);
        continue;
      }
      if (node.kind === "choice") {
        if (!stoppedAt.has(id) && !nothingToTake.has(id)) say2("warning", "always_skipped", place);
        node.options.forEach((option, position) => {
          if (!taken.has(`${id}.${option.id}`)) say2("warning", "never_available", `${place}/options/${position}`);
        });
      } else if (node.kind === "branch") {
        node.cases.forEach((_, position) => {
          const at = `${place}/cases/${position}`;
          if (!cases.has(`${id}#${position}`)) say2("warning", "never_taken", at, { number: position + 1 }, [{ op: "remove", path: at }]);
        });
      }
    }
  }
  return { findings: sortFindings(findings), states: paths.states, complete };
}
var endsDiffer = (story3) => Object.values(story3.variables ?? {}).some(handsOn) || Object.values(story3.nodes).some((node) => node.kind === "ending" && node.remarks?.some((remark) => remark.if));
var hasStart = (story3) => story3.start !== void 0 && hasOwn(story3.nodes, story3.start);
function changesOf(node) {
  if (node.kind === "scene" || node.kind === "ending") return node.do ?? [];
  if (node.kind === "choice") return [...node.options, node.timeout].flatMap((path) => path?.do ?? []);
  return isExtension(node) ? Object.values(node.outcomes).flatMap((path) => path.do ?? []) : [];
}
function quietLoops(quiet, first) {
  const loops = [];
  const run = quiet.map(() => 0);
  let runs2 = 0;
  for (const start of first) {
    runs2 += 1;
    let at = start;
    while (at > STUCK && run[at] === 0) {
      run[at] = runs2;
      at = quiet[at];
    }
    if (at > STUCK && run[at] === runs2) loops.push(at);
  }
  return loops;
}
function packageGaps(story3) {
  return sortFindings([
    ...textGaps(story3),
    ...captionGaps(story3),
    ...lineGaps(story3, "pictures", "picture_unused"),
    ...lineGaps(story3, "sounds", "sound_unused"),
    ...musicGaps(story3),
    ...story3.notes !== void 0 && story3.credits?.remix !== true ? [finding(story3, "warning", "notes_closed", "/notes")] : []
  ]);
}
function textGaps(story3) {
  const primary = (tag) => tag.toLowerCase().split("-")[0];
  const others = (story3.languages.text ?? []).filter((tag) => primary(tag) !== primary(story3.languages.default));
  if (!others.length) return [];
  const texts = Object.entries(story3.nodes).flatMap(([id, node]) => {
    const at = pointer("/nodes", id);
    if (node.kind === "scene") return [[`${at}/text`, node.text]];
    if (node.kind === "ending")
      return [
        [`${at}/title`, node.title],
        [`${at}/summary`, node.summary]
      ];
    if (node.kind !== "choice") return [];
    const { prompt, options } = node;
    return [
      [`${at}/prompt`, prompt],
      ...options.map((option, index) => [`${at}/options/${index}/label`, option.label])
    ];
  });
  const says = (text2, tag) => pickText(text2, story3.languages.default, tag).trim() !== "";
  const lacks = (text2, tag) => says(text2) && (pickLanguage(text2, story3.languages.default, tag) === story3.languages.default || !says(text2, tag));
  return others.flatMap((language) => {
    const missing = texts.filter(([, text2]) => lacks(text2, language));
    return missing.length ? [finding(story3, "warning", "text_gap", missing[0][0], { language, count: missing.length })] : [];
  });
}
function lineGaps(story3, what, code) {
  const findings = [];
  for (const [id, list] of Object.entries(story3[what] ?? {})) {
    const { text: text2 } = story3.nodes[id];
    const texts = typeof text2 === "object" ? Object.entries(text2) : [[story3.languages.default, text2 ?? ""]];
    for (const [language, words2] of texts) {
      const lines2 = Math.max(1, linesOf(words2).length);
      const index = list.findIndex((item) => (item.from ?? 1) > lines2);
      if (index >= 0)
        findings.push(finding(story3, "warning", code, `${pointer(`/${what}`, id)}/${index}`, { language, from: list[index].from, lines: lines2 }));
    }
  }
  return findings;
}
function musicGaps(story3) {
  return Object.entries(story3.nodes).flatMap(([id, node]) => {
    const name = node.kind === "scene" ? node.music : void 0;
    if (!story3.music || name === void 0 || name === SILENCE || hasOwn(story3.music, name)) return [];
    return [finding(story3, "warning", "music_missing", `${pointer("/nodes", id)}/music`, { music: name })];
  });
}
function captionGaps(story3) {
  const clips = Object.entries(story3.clips ?? {});
  const languages = new Set(clips.flatMap(([, clip]) => Object.keys(clip.captions ?? {})));
  const findings = [];
  for (const [id, clip] of clips) {
    const node = story3.nodes[id];
    const text2 = node?.kind === "scene" ? node.text : void 0;
    if (!languages.size && Object.values(typeof text2 === "object" ? text2 : { text: text2 ?? "" }).some(
      (words2) => linesOf(words2, namesIn(story3)).some((line) => line.name !== "")
    )) {
      findings.push(finding(story3, "warning", "caption_none", pointer("/clips", id)));
    }
    for (const language of languages) {
      if (!hasOwn(clip.captions ?? {}, language)) {
        findings.push(finding(story3, "warning", "caption_gap", `${pointer("/clips", id)}/captions`, { language }));
      }
    }
  }
  return findings;
}

// plugins/story/studio/features/story/core/routes.ts
var ROUTE_CAP = 256;
var STOP_BUDGET = 5e4;
var SEARCH_LIMIT = 1e4;
var LENGTH_LIMIT = 500;
function look(story3, state, to) {
  let before;
  const next = copyState(state);
  const stop = settle(story3, next, to, (saved) => before = saved);
  return { stop, state: next, before };
}
function beginning(story3, handed) {
  return look(story3, firstState(story3, handed), story3.start);
}
function waysOn(story3, stop) {
  const node = story3.nodes[stop.node];
  if (node.kind === "scene") return [null];
  if (node.kind === "ending") return [];
  if (isExtension(node)) return [node.fallback.outcome];
  const ways = stop.options.flatMap((item) => item.locked ? [] : [item.option.id]);
  return node.timeout ? [...ways, TIMEOUT] : ways;
}
function likelyWays(story3, stop) {
  const first = story3.nodes[stop.node].default ?? TIMEOUT;
  const ways = waysOn(story3, stop);
  return ways.includes(first) ? [first, ...ways.filter((way) => way !== first)] : ways;
}
function goOn(story3, ahead, pick) {
  const id = ahead.stop.node;
  const node = story3.nodes[id];
  if (pick === null) return look(story3, ahead.state, node.kind === "scene" ? node.next : void 0);
  const state = copyState(ahead.state);
  return look(story3, state, take(story3, state, id, pick));
}
function* explore(story3, from) {
  const name = stateNames(story3);
  const keyOf = ({ stop, state }) => stop.node === null ? null : name(stop.node, state, stop.options);
  const seen = /* @__PURE__ */ new Set();
  let round3 = [{ ahead: from, picks: [] }];
  while (round3.length) {
    const later2 = [];
    const [waits2, comes] = [/* @__PURE__ */ new Set(), /* @__PURE__ */ new Set()];
    for (let index = 0; index < round3.length; index += 1) {
      const one = round3[index];
      round3[index] = null;
      const { ahead, picks } = one;
      const key = keyOf(ahead);
      if (key === null || seen.has(key)) continue;
      if (seen.size >= SEARCH_LIMIT) return;
      seen.add(key);
      yield one;
      const choice = story3.nodes[ahead.stop.node].kind === "choice";
      const [line, there] = choice ? [later2, comes] : [round3, waits2];
      for (const pick of likelyWays(story3, ahead.stop)) {
        const next = goOn(story3, ahead, pick);
        const known2 = keyOf(next);
        if (known2 === null || seen.has(known2) || there.has(known2)) continue;
        there.add(known2);
        line.push({ ahead: next, picks: choice ? [...picks, pick] : picks });
      }
    }
    round3 = later2;
  }
}
function clipSeconds(clips, id) {
  const clip = clips ? own(clips, id) : void 0;
  return clip && isFiniteNumber(clip.seconds) && clip.seconds > 0 ? clip.seconds : null;
}
function opensAt(story3, scene, length, next) {
  const choice = next === null ? void 0 : story3.nodes[next];
  const node = story3.nodes[scene];
  if (choice?.kind !== "choice" || !hasTimer(choice) || node.kind === "scene" && node.choiceAt === "end") return length;
  return Math.max(0, length - choice.timer);
}
function secondsAhead(story3, clips, from, picks = [], scene = null, told = null) {
  let ahead = from;
  let before = scene;
  let taken = 0;
  let total = 0;
  for (let stops = 0; stops < LENGTH_LIMIT; stops += 1) {
    const id = ahead.stop.node;
    if (id === null) return null;
    const node = story3.nodes[id];
    if (node.kind === "ending") return total;
    let pick = null;
    if (node.kind === "choice") {
      const choice = node;
      if (hasTimer(choice)) total += choice.timer - (before ? before.length - opensAt(story3, before.id, before.length, id) : 0);
      else if (told) total += told(id) ?? 0;
      else return null;
      pick = picks[taken++] ?? choice.default ?? TIMEOUT;
      before = null;
    } else {
      const clip = clipSeconds(clips, id);
      const length = clip ?? told?.(id) ?? null;
      if (length === null) return null;
      total += length;
      before = node.kind === "scene" && clip !== null ? { id, length } : null;
      if (isExtension(node)) pick = node.fallback.outcome;
    }
    ahead = goOn(story3, ahead, pick);
  }
  return null;
}
function routePicks(story3, key) {
  return routeSteps(story3, key) && splitKey(key);
}
function splitKey(key) {
  return key === "_" ? [] : key.split("-");
}
function routeSteps(story3, key) {
  const picks = splitKey(key);
  const steps = [];
  let taken = 0;
  let ahead = beginning(story3);
  const add = ({ stop }) => {
    for (const step of stop.steps) {
      if (step.kind === "node") steps.push({ node: step.node });
      else if (step.kind === "only") steps[steps.length - 1] = { node: step.node, option: step.option, only: true };
    }
  };
  for (let stops = 0; stops < SEARCH_LIMIT; stops += 1) {
    add(ahead);
    const id = ahead.stop.node;
    if (id === null) return null;
    const { kind } = story3.nodes[id];
    if (kind === "ending") return taken === picks.length ? steps : null;
    const ways = waysOn(story3, ahead.stop);
    const pick = kind === "choice" ? picks[taken++] : ways[0];
    if (pick === void 0 || !ways.includes(pick)) return null;
    if (pick !== null) steps[steps.length - 1].option = pick;
    ahead = goOn(story3, ahead, pick);
  }
  return null;
}
function tellingSeconds(story3, voices = {}) {
  const say2 = (text2) => pickText(text2, story3.languages.default);
  return (id) => {
    const node = story3.nodes[id];
    if (isExtension(node)) return readingSeconds(say2(node.fallback.text));
    if (node.kind === "choice") return readingSeconds([node.prompt, ...node.options.map((option) => option.label)].map(say2).join(""));
    if (node.kind !== "scene") return 0;
    if (own(story3.studio?.clips ?? {}, id)?.source) return null;
    const lines2 = linesOf(say2(node.text));
    const said2 = own(own(voices, id) ?? {}, story3.languages.default) ?? {};
    if (!lines2.length) return readingSeconds(say2(node.title));
    return lines2.reduce(
      (sum, line) => sum + (own(said2, line.whole) === void 0 ? readingSeconds(line.whole) : said2[line.whole] + AFTER_VOICE_SECONDS),
      0
    );
  };
}
var hundredths = (seconds2) => seconds2 === null ? null : Math.floor(seconds2 * 100 + 0.5) / 100;
function enumerateRoutes(story3, clips, voices) {
  const routes = [];
  const told = clips ? tellingSeconds(story3, voices) : null;
  const routeOf = (picks, nodes, endingId) => ({
    key: picks.length ? picks.join("-") : "_",
    nodes,
    endingId,
    seconds: hundredths(secondsAhead(story3, clips, beginning(story3), picks, null, told))
  });
  if (hasLoop(story3)) {
    const found = /* @__PURE__ */ new Set();
    for (const { ahead, picks } of explore(story3, beginning(story3))) {
      const id = ahead.stop.node;
      if (story3.nodes[id].kind !== "ending" || found.has(id)) continue;
      found.add(id);
      const key = picks.length ? picks.join("-") : "_";
      routes.push(
        routeOf(
          picks,
          routeSteps(story3, key).map((step) => step.node),
          id
        )
      );
    }
    const order = Object.keys(story3.nodes);
    routes.sort((a, b) => order.indexOf(a.endingId) - order.indexOf(b.endingId));
    return { routes: routes.slice(0, ROUTE_CAP), capped: routes.length > ROUTE_CAP, loops: true };
  }
  const passed = (ahead) => ahead.stop.steps.flatMap((step) => step.kind === "node" ? [step.node] : []);
  const first = beginning(story3);
  const todo = [{ ahead: first, picks: [], nodes: passed(first) }];
  for (let stops = 0; todo.length; stops += 1) {
    if (stops >= STOP_BUDGET) return { routes, capped: true, loops: false };
    const { ahead, picks, nodes } = todo.pop();
    const id = ahead.stop.node;
    if (id === null) continue;
    const { kind } = story3.nodes[id];
    if (kind === "ending") {
      if (routes.length === ROUTE_CAP) return { routes, capped: true, loops: false };
      routes.push(routeOf(picks, nodes, id));
      continue;
    }
    for (const pick of waysOn(story3, ahead.stop).reverse()) {
      const next = goOn(story3, ahead, pick);
      todo.push({ ahead: next, picks: kind === "choice" ? [...picks, pick] : picks, nodes: [...nodes, ...passed(next)] });
    }
  }
  return { routes, capped: false, loops: false };
}
function storyStats(story3, clips, routeSet = enumerateRoutes(story3, clips)) {
  const kinds = Object.values(story3.nodes).map((node) => isExtension(node) ? "extension" : node.kind);
  const count = (kind) => kinds.filter((item) => item === kind).length;
  const setbacks = new Set(Object.keys(story3.nodes).filter((id) => isSetback(story3.nodes[id])));
  const whole = routeSet.routes.filter((route) => !setbacks.has(route.endingId));
  const seconds2 = whole.flatMap((route) => route.seconds === null ? [] : [route.seconds]);
  const known2 = !routeSet.loops && seconds2.length > 0 && seconds2.length === whole.length;
  return {
    scenes: count("scene"),
    choices: count("choice"),
    branches: count("branch"),
    endings: count("ending") - setbacks.size,
    extensions: count("extension"),
    routes: routeSet.routes.length,
    routesCapped: routeSet.capped,
    loops: routeSet.loops,
    minSeconds: known2 ? Math.min(...seconds2) : null,
    maxSeconds: known2 ? Math.max(...seconds2) : null
  };
}

// plugins/story/studio/features/story/core/weight.ts
var WORK = 3e6;
var TooMuch = class extends Error {
};
function weigh(story3, clips, voices, limit = LIMITS.states) {
  const choices = Object.keys(story3.nodes).filter((id) => story3.nodes[id].kind === "choice");
  const nothing = { choices: choices.map((node) => ({ node })), sameLast: [] };
  const paths = hasStart(story3) ? walkPaths(story3, limit, true) : null;
  if (!paths?.complete) return nothing;
  let left = WORK;
  const spend = (much) => {
    left -= much;
    if (left < 0) throw new TooMuch();
  };
  try {
    const { kinds, kindOf } = kindsOf(story3, paths, spend);
    const behind2 = comparer(story3, kinds, spend);
    const long = timer(story3, kinds, clips, voices);
    const open = unsure(paths);
    const picks = new Map(choices.map((id) => [id, /* @__PURE__ */ new Map()]));
    paths.nodeOf.forEach((id, at) => {
      const known2 = picks.get(id);
      if (!known2) return;
      if (open.has(at)) picks.set(id, null);
      const to = waysFrom(paths, at).map((one) => kindOf[one.to]);
      if (to.length > 1) known2.set([...new Set(to)].join(), [...new Set(to)]);
    });
    return {
      choices: choices.map((id) => ({ node: id, ...weightOf(story3, id, [...picks.get(id)?.values() ?? []], kinds, behind2, long) })),
      sameLast: sameLast(story3, paths)
    };
  } catch (error) {
    if (error instanceof TooMuch || error instanceof RangeError) return nothing;
    throw error;
  }
}
function weightOf(story3, node, picks, kinds, { ahead, compare }, long) {
  if (!picks.length) return {};
  const places = (ids) => Object.keys(story3.nodes).filter((id) => ids.has(id));
  const place = (all) => new Set(all.map((kind) => kinds[kind].node)).size === 1 && !all.some((kind) => kinds[kind].more) ? { meets: kinds[all[0]].node } : {};
  if (picks.every((to) => to.length === 1)) return { same: true, ...place(picks.flat()) };
  const found = nothingYet();
  const seen = /* @__PURE__ */ new Set();
  for (const to of picks) to.forEach((a, index) => to.slice(index + 1).forEach((b) => compare(a, b, false, found, seen)));
  found.later.delete(node);
  for (const id of found.later) found.endings.delete(id);
  if (sizeOf(found))
    return {
      ...found.later.size && { later: places(found.later) },
      ...found.next && { next: true },
      ...found.endings.size && { endings: places(found.endings) }
    };
  let seconds2 = 0;
  const meets = [];
  for (const to of picks) {
    const common = to.map((from) => ahead(from).kinds).reduce((all, more) => new Set([...all].filter((kind) => more.has(kind))));
    const longest = long(common);
    for (const from of to) {
      const most = longest(from);
      seconds2 = seconds2 === null || most === null ? null : Math.max(seconds2, most);
      const way = /* @__PURE__ */ new Set([from]);
      for (const kind of way)
        if (common.has(kind)) meets.push(kind);
        else for (const next of kinds[kind].ways) way.add(next.to);
    }
  }
  return { seconds: seconds2 ? Math.round(seconds2 * 10) / 10 : null, ...place(meets) };
}
function kindsOf(story3, paths, spend) {
  const { nodeOf, remarks, handed } = paths;
  const first = new Map(twins(story3));
  const lookOf = (id) => first.get(id) ?? id;
  const ways = nodeOf.map((_, at) => at ? waysFrom(paths, at) : []);
  const numbered = (names) => {
    const numbers = /* @__PURE__ */ new Map();
    for (const name of names) if (!numbers.has(name)) numbers.set(name, numbers.size);
    return { of: names.map((name) => numbers.get(name)), size: numbers.size };
  };
  let now = numbered(nodeOf.map((id, at) => [lookOf(id), remarks[at], handed[at], ...ways[at].map(({ way }) => way)].join("|")));
  for (let before = 0; now.size > before; ) {
    before = now.size;
    spend(nodeOf.length);
    now = numbered(now.of.map((kind, at) => [kind, ...ways[at].map(({ to }) => now.of[to])].join()));
  }
  const kinds = [];
  now.of.forEach((kind, at) => {
    if (kinds[kind] && kinds[kind].node !== nodeOf[at]) kinds[kind].more = true;
    kinds[kind] ??= {
      node: nodeOf[at],
      look: lookOf(nodeOf[at]),
      place: at && story3.nodes[nodeOf[at]].kind === "scene" ? lookOf(nodeOf[at]) : nodeOf[at],
      remarks: remarks[at] ?? "",
      handed: handed[at] ?? "",
      ways: ways[at].map(({ way, to }) => ({ way, to: now.of[to] }))
    };
  });
  return { kinds, kindOf: now.of };
}
var nothingYet = () => ({ later: /* @__PURE__ */ new Set(), endings: /* @__PURE__ */ new Set(), next: false });
var sizeOf = ({ later: later2, endings, next }) => later2.size + endings.size + Number(next);
function comparer(story3, kinds, spend) {
  const kept2 = /* @__PURE__ */ new Map();
  const ahead = (from) => {
    const known2 = kept2.get(from);
    if (known2) return known2;
    const all = { kinds: /* @__PURE__ */ new Set([from]), places: /* @__PURE__ */ new Map(), endings: [] };
    for (const kind of all.kinds) {
      const { place, ways } = kinds[kind];
      if (!all.places.get(place)?.push(kind)) all.places.set(place, [kind]);
      for (const { to } of ways) all.kinds.add(to);
    }
    all.endings = [...all.places.keys()].filter((id) => story3.nodes[id].kind === "ending");
    spend(all.kinds.size);
    kept2.set(from, all);
    return all;
  };
  const meetings = (from, { places }) => {
    const seen = /* @__PURE__ */ new Set([from]);
    const met = [];
    for (const kind of seen)
      if (places.has(kinds[kind].place)) met.push(kind);
      else for (const { to } of kinds[kind].ways) seen.add(to);
    spend(seen.size);
    return met;
  };
  const compare = (a, b, met, found, seen) => {
    const name = (a * kinds.length + b) * 2 + Number(met);
    if (a === b || seen.has(name)) return;
    seen.add(name);
    spend(1);
    const [one, other] = [kinds[a], kinds[b]];
    const [mine, theirs] = [ahead(a), ahead(b)];
    const together = one.look === other.look;
    const ends = met || together ? found.later : found.endings;
    for (const id of mine.endings) if (!theirs.places.has(id)) ends.add(id);
    for (const id of theirs.endings) if (!mine.places.has(id)) ends.add(id);
    if (together) {
      const sameWays = one.ways.length === other.ways.length && one.ways.every(({ way }, index) => way === other.ways[index].way);
      if (one.remarks !== other.remarks || !sameWays) found.later.add(one.node);
      if (one.handed !== other.handed) found.next = true;
      for (const { way, to } of one.ways) {
        const there = other.ways.find((like) => like.way === way);
        if (there) compare(to, there.to, true, found, seen);
      }
      return;
    }
    const sides = [
      { from: a, ...one, theirs },
      { from: b, ...other, theirs: mine }
    ];
    if (met) {
      const own2 = sides.filter(({ place, theirs: theirs2 }) => !theirs2.places.has(place));
      for (const { node } of own2.length ? own2 : sides) found.later.add(node);
    }
    for (const { from, theirs: theirs2 } of sides)
      for (const kind of meetings(from, theirs2)) {
        const others = theirs2.places.get(kinds[kind].place);
        if (others.includes(kind)) continue;
        if (others.length === 1) {
          compare(kind, others[0], true, found, seen);
          continue;
        }
        let least = between(kind, others[0]);
        for (const like of others.slice(1))
          if (sizeOf(least) > 1 && sizeOf(between(kind, like)) < sizeOf(least)) least = between(kind, like);
        for (const id of least.later) found.later.add(id);
        found.next ||= least.next;
      }
  };
  const tried = /* @__PURE__ */ new Map();
  const between = (a, b) => {
    const name = `${a} ${b}`;
    if (!tried.has(name)) {
      const found = nothingYet();
      tried.set(name, found);
      compare(a, b, true, found, /* @__PURE__ */ new Set());
    }
    return tried.get(name);
  };
  return { ahead, compare };
}
function timer(story3, kinds, clips, voices) {
  const told = clips ? tellingSeconds(story3, voices) : null;
  return (common) => {
    const kept2 = /* @__PURE__ */ new Map();
    const longest = (from) => {
      if (common.has(from)) return 0;
      if (kept2.has(from)) return kept2.get(from);
      kept2.set(from, null);
      const { node, ways } = kinds[from];
      const own2 = secondsOf(node, ways.length && !common.has(ways[0].to) ? kinds[ways[0].to].node : null);
      const rest = own2 === null ? [null] : ways.map(({ to }) => longest(to));
      const most = rest.some((one) => one === null) ? null : own2 + Math.max(0, ...rest);
      kept2.set(from, most);
      return most;
    };
    return longest;
  };
  function secondsOf(id, next) {
    const node = story3.nodes[id];
    if (node.kind === "choice") return hasTimer(node) ? node.timer : null;
    if (node.kind !== "scene") return null;
    const clip = clipSeconds(clips, id);
    return clip === null ? told?.(id) ?? null : opensAt(story3, id, clip, next);
  }
}
function lastOf(story3, id) {
  const { clips, pictures } = story3;
  const file = clips && hasOwn(clips, id) ? clips[id].file : pictures && hasOwn(pictures, id) ? pictures[id].at(-1)?.file : void 0;
  if (file === void 0) return null;
  return typeof file === "string" ? contentOf(story3)(file) : JSON.stringify(file);
}
function sameLast(story3, { nodeOf, back }) {
  const last = /* @__PURE__ */ new Map();
  nodeOf.forEach((id, at) => {
    if (at === 0 || story3.nodes[id].kind !== "ending" || isSetback(story3.nodes[id])) return;
    const seen = last.get(id) ?? /* @__PURE__ */ new Set();
    last.set(id, seen);
    const before = /* @__PURE__ */ new Set([at]);
    for (const state of before)
      for (const { from } of back[state])
        if (story3.nodes[nodeOf[from]].kind === "scene") seen.add(lastOf(story3, nodeOf[from]));
        else before.add(from);
    if (!seen.size) seen.add(null);
  });
  return Object.keys(story3.nodes).filter(
    (id) => [...last.get(id) ?? [null]].every(
      (picture) => picture !== null && [...last].some(([other, pictures]) => other !== id && pictures.has(picture))
    )
  );
}

// plugins/story/studio/features/story/core/said.ts
var ROOM = 56;
var ASIDE2 = /\uff08[^\uff08\uff09]*\uff09|\([^()]*\)/g;
var PHRASE = /.*?(?:[\u3002\uff01\uff1f\u2026\uff1b\uff0c\u3001]+[\u201d\u2019\u300d\u300f\uff09"']*|[.!?,;:]+[\u201d\u2019)"']*(?= )|$) */gu;
var width = (text2) => Array.from(text2).reduce((sum, char) => sum + (wide(char) ? 2 : 1), 0);
var spoken = (words2) => words2.replace(ASIDE2, " ").split(" ").filter(Boolean).join(" ");
function phrases(words2) {
  const out = [];
  for (const [phrase] of words2.matchAll(PHRASE)) {
    if (!phrase) continue;
    const last = out.at(-1);
    if (last !== void 0 && width((last + phrase).trimEnd()) <= ROOM) out[out.length - 1] = last + phrase;
    else out.push(phrase);
  }
  return out.map((phrase) => phrase.trim()).filter(Boolean);
}
var number = (value, other) => typeof value === "number" && Number.isFinite(value) ? value : other;
function segments(timeline) {
  const shots = [];
  const sounds = [];
  let seen = false;
  const tracks = timeline?.tracks;
  for (const track of Array.isArray(tracks) ? tracks : []) {
    if (track.kind === "visual" && seen) continue;
    if (track.kind === "visual") seen = true;
    let at = 0;
    for (const clip of track.clips ?? []) {
      const start = track.kind === "visual" ? at : number(clip.start, 0);
      at = start + (number(clip.outPoint, 0) - number(clip.inPoint, 0)) / (number(clip.speed, 1) || 1);
      (track.kind === "visual" ? shots : sounds).push({ asset: clip.resource?.asset?.assetId ?? "", start, end: at });
    }
  }
  return { shots, sounds };
}
function fromShots(shots, parts) {
  const runs2 = [];
  for (const { asset, start, end: end2 } of shots) {
    const part = parts.find((entry) => entry.assets.includes(asset));
    const last = runs2.at(-1);
    if (last && part && last.part === part) last.end = end2;
    else runs2.push({ part, start, end: end2 });
  }
  const spans = [];
  for (const { part, start, end: end2 } of runs2) {
    const on = spans.length && part?.on || 0;
    const all = (part?.lines ?? []).reduce((sum, value) => sum + value, on);
    if (!part || !all) continue;
    let at = start;
    if (on) spans[spans.length - 1].end = at = start + (end2 - start) * on / all;
    for (const value of part.lines) spans.push({ start: at, end: at += (end2 - start) * value / all });
  }
  return spans;
}
function spread(lines2, seconds2) {
  const all = lines2.reduce((sum, line) => sum + readingSeconds(line.whole), 0);
  let at = 0;
  return lines2.flatMap((line) => {
    const start = at;
    at += seconds2 * readingSeconds(line.whole) / all;
    return line.name ? [{ start, end: at }] : [];
  });
}
var round = (seconds2) => Math.floor(seconds2 * 1e3 + 0.5) / 1e3;
function cuesOf(lines2, spans, seconds2) {
  return lines2.flatMap((line, index) => {
    const parts = phrases(spoken(line.words));
    const all = parts.reduce((sum, part) => sum + width(part), 0);
    const { start, end: end2 } = spans[index];
    const length = Math.min(end2, seconds2) - start;
    let at = start;
    return parts.flatMap((text2) => {
      const from = at;
      at += length * width(text2) / all;
      return round(at) > round(from) ? [{ start: round(from), end: round(at), text: text2 }] : [];
    });
  });
}
function saidCaptions(text2, own2, { seconds: seconds2, timeline, parts = [], voices = {}, names }) {
  const texts = typeof text2 === "object" ? text2 : { [own2]: text2 ?? "" };
  const { shots, sounds } = segments(timeline);
  const said2 = Object.fromEntries(
    Object.entries(texts).map(([language, words2]) => [language, linesOf(words2, names).filter((line) => line.name !== "")])
  );
  const heard = (language) => (said2[language] ?? []).flatMap((line) => {
    const asset = voices[language]?.[line.whole];
    return asset && sounds.find((sound) => sound.asset === asset) || [];
  });
  const known2 = fromShots(shots, parts);
  const out = {};
  for (const [language, lines2] of Object.entries(said2)) {
    if (!lines2.length) continue;
    const spans = [heard(language), heard(own2), known2].find((found2) => found2.length === lines2.length) ?? spread(linesOf(texts[language], names), seconds2);
    const found = cuesOf(lines2, spans, seconds2);
    if (found.length) out[language] = found;
  }
  return out;
}

// plugins/story/studio/features/story/core/look.ts
var COLOUR = String.raw`(?:#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([\d.,%\s/deg]{3,60}\)|[a-z]{3,24})`;
var ONE = new RegExp(`^${COLOUR}$`, "i");
var LENGTH = String.raw`-?[\d.]{1,8}(?:em|px|%|cqmin|cqh|vh)?`;
var SHADOW = new RegExp(String.raw`^(?:none|(?:${LENGTH}\s+){2,4}${COLOUR}(?:\s*,\s*(?:${LENGTH}\s+){2,4}${COLOUR}){0,7})$`, "i");
var FILL = new RegExp(
  String.raw`^linear-gradient\((?:-?[\d.]{1,6}deg\s*,\s*|to [a-z ]{3,12}\s*,\s*)?${COLOUR}(?:\s+[\d.]{1,6}%)?(?:\s*,\s*${COLOUR}(?:\s+[\d.]{1,6}%)?){1,8}\)$`,
  "i"
);
var FONT = /^[\p{L}\p{N}\s"',._-]{1,200}$/u;
var text = (value, rule) => typeof value === "string" && value.length <= 400 && rule.test(value.trim()) ? value.trim() : void 0;
var within = (value, least, most) => isFiniteNumber(value) && value >= least && value <= most ? value : void 0;
function safeLook(value) {
  if (!isObject(value)) return null;
  const { edge, place } = value;
  const share = (one) => within(one, -0.5, 1.5);
  const at = isObject(place) && share(place.left) !== void 0 && within(place.width, 0.05, 1) !== void 0 && (share(place.top) !== void 0 || share(place.bottom) !== void 0) ? {
    left: place.left,
    width: place.width,
    ...share(place.top) !== void 0 ? { top: place.top } : { bottom: place.bottom },
    ...place.middle === true ? { middle: true } : {}
  } : void 0;
  const width3 = Array.isArray(edge) ? within(edge[0], 0, 0.5) : void 0;
  const line = Array.isArray(edge) ? text(edge[1], ONE) : void 0;
  const all = {
    scale: within(value.scale, 0.2, 5),
    color: text(value.color, ONE),
    fill: text(value.fill, FILL),
    font: text(value.font, FONT),
    weight: within(value.weight, 100, 1e3),
    italic: typeof value.italic === "boolean" ? value.italic : void 0,
    underline: typeof value.underline === "boolean" ? value.underline : void 0,
    spacing: within(value.spacing, -0.5, 2),
    leading: within(value.leading, 0.6, 4),
    align: ["left", "center", "right"].find((one) => one === value.align),
    edge: width3 && line ? [width3, line] : void 0,
    box: text(value.box, ONE),
    shadow: text(value.shadow, SHADOW),
    place: at
  };
  const kept2 = Object.fromEntries(Object.entries(all).filter(([, one]) => one !== void 0));
  return Object.keys(kept2).length ? kept2 : null;
}

// plugins/story/studio/features/story/core/cut.ts
var plain2 = (value) => Array.isArray(value) ? value.map(plain2) : isObject(value) ? Object.keys(value).sort().map((key) => [key, plain2(value[key])]) : value;
function short(text2) {
  let [a, b] = [3735928559, 1103547991];
  for (let at = 0; at < text2.length; at += 1) {
    a = Math.imul(a ^ text2.charCodeAt(at), 2654435761);
    b = Math.imul(b ^ text2.charCodeAt(at), 1597334677);
  }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
  b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
var clipsIn = (source) => source ? [source.item, ...source.more ?? []] : [];
var wordsIn = (story3, id, language) => pickText(story3.nodes[id]?.text, story3.languages.default, language);
function cutMark(story3, id, { language = story3.languages.default, music = false } = {}) {
  const text2 = wordsIn(story3, id, language);
  const clip = story3.studio.clips[id] ?? {};
  const voices = clip.voices?.[language] ?? {};
  const name = story3.nodes[id].music;
  return short(
    JSON.stringify(
      plain2([
        text2,
        clip.pictures ?? [],
        clip.sounds ?? [],
        linesOf(text2).map(({ whole }) => voices[whole] ?? null),
        music && name ? story3.studio.music?.[name]?.item ?? null : null,
        ...clip.source?.more?.length ? [clipsIn(clip.source)] : []
      ])
    )
  );
}
function cutState(story3, id) {
  const cut = story3.nodes[id]?.kind === "scene" ? story3.studio.clips[id]?.cut : void 0;
  return !cut ? null : cut.of === cutMark(story3, id, cut) ? "now" : "old";
}
var cutOf = (story3, id) => cutState(story3, id) === "now" ? story3.studio.clips[id].cut : null;
var inLook = (cues, all) => cues.map(({ look: look2, ...cue }) => {
  const own2 = { ...safeLook(all), ...safeLook(look2) };
  return Object.keys(own2).length ? { ...cue, look: own2 } : cue;
});
function clipCaptions(story3, id) {
  if (cutOf(story3, id)) return cutCaptions(story3, id);
  const { said: said2, look: look2 } = story3.studio.clips[id]?.source ?? {};
  return said2 ? Object.fromEntries(Object.entries(said2).map(([language, cues]) => [language, inLook(cues, look2)])) : null;
}
function wordsOps(story3, id, language, n, text2) {
  const { source } = story3.studio.clips[id] ?? {};
  const cut = cutOf(story3, id);
  const now = clipCaptions(story3, id)?.[language]?.[n];
  if (!now || now.text === text2) return [];
  const changed = (cues, at) => cues.flatMap((cue, m) => m !== at ? [cue] : text2.trim() ? [{ ...cue, text: text2 }] : []);
  const ops = [];
  const said2 = source?.said?.[language];
  if (source && said2) {
    const near = (cue) => Math.abs(cue.start - now.start);
    const at = said2.indexOf(said2.filter((cue) => cue.text === now.text).sort((a, b) => near(a) - near(b))[0]);
    if (at >= 0) ops.push({ op: "bindScene", node: id, source: { ...source, said: { ...source.said, [language]: changed(said2, at) } } });
  }
  if (cut?.captions && language === cut.language) ops.push({ op: "setCut", node: id, cut: { ...cut, captions: changed(cut.captions, n) } });
  else if (cut?.said?.[language])
    ops.push({ op: "setCut", node: id, cut: { ...cut, said: { ...cut.said, [language]: changed(cut.said[language], n) } } });
  return ops;
}
function clipHeard(story3, id) {
  const { language, music } = cutOf(story3, id) ?? story3.studio.clips[id]?.source ?? {};
  return { ...language ? { language } : {}, ...music ? { music } : {} };
}
function cutCaptions(story3, id) {
  const cut = story3.studio.clips[id]?.cut;
  if (!cut || cut.burnt) return {};
  const text2 = story3.nodes[id].text ?? "";
  const texts = typeof text2 === "string" ? { [story3.languages.default]: text2 } : text2;
  const out = {};
  const dressed = (cues) => inLook(cues, cut.look);
  for (const [language, cues] of Object.entries(cut.said ?? {})) if (cues.length) out[language] = dressed(cues);
  if (cut.captions?.length) out[cut.language] = dressed(cut.captions);
  for (const [language, words2] of Object.entries(texts)) {
    if (out[language] || language === cut.language && cut.captions) continue;
    const lines2 = linesOf(words2, namesIn(story3));
    if (lines2.length !== cut.times.length) {
      const found2 = saidCaptions({ [language]: words2 }, language, { seconds: cut.seconds, names: namesIn(story3) })[language];
      if (found2) out[language] = dressed(found2);
      continue;
    }
    const shown = lines2.flatMap(
      (line, at) => isSeen(line.whole) ? [] : [
        {
          line: language === cut.language && cut.words?.[at + 1] !== void 0 ? { ...line, words: cut.words[at + 1] } : line,
          span: { start: cut.times[at][0], end: cut.times[at][1] }
        }
      ]
    ).filter(({ line }) => line.words.trim());
    const found = cuesOf(
      shown.map((one) => one.line),
      shown.map((one) => one.span),
      cut.seconds
    );
    if (found.length) out[language] = dressed(found);
  }
  return out;
}

// plugins/story/studio/features/story/core/moving.ts
var SPARE = 2;
function pictureSeconds(story3, id, lengths) {
  const language = story3.languages.default;
  const said2 = own(own(lengths ?? {}, id) ?? {}, language) ?? {};
  const lines2 = linesOf(pickText(story3.nodes[id].text, language)).map(({ whole }) => {
    const voice = own(said2, whole);
    return voice === void 0 ? { part: readingSeconds(whole), all: readingSeconds(whole) } : { part: voice, all: voice + AFTER_VOICE_SECONDS };
  });
  const before = (line) => lines2.slice(0, line).reduce((sum, { all }) => sum + all, 0);
  const starts2 = (own(story3.studio.clips, id)?.pictures ?? []).map(
    ({ from = 1, at = 0 }) => before(from - 1) + at * (lines2[from - 1]?.part ?? 0)
  );
  return starts2.map((start, index) => Math.max(0, (starts2[index + 1] ?? before(lines2.length)) - start));
}
function longPictures(story3, id, films2 = [], lengths) {
  const tenth = (value) => Math.round(value * 10) / 10;
  const stands = films2.some((seconds2) => seconds2 !== null) ? pictureSeconds(story3, id, lengths) : [];
  const { pictures = [], voices = {} } = own(story3.studio.clips, id) ?? {};
  const lines2 = linesOf(pickText(story3.nodes[id].text, story3.languages.default));
  const says = ({ video, from = 1 }) => video !== void 0 && own(own(voices, story3.languages.default) ?? {}, lines2[from - 1]?.whole ?? "") === clipSound(video).voice;
  return films2.flatMap(
    (seconds2, index) => seconds2 !== null && !(pictures[index] && says(pictures[index])) && stands[index] > 0 && seconds2 > 2 * stands[index] && seconds2 - stands[index] > SPARE ? [{ number: index + 1, seconds: tenth(seconds2), shown: tenth(stands[index]) }] : []
  );
}

// plugins/story/speak.mjs
var TONGUES = ["en", "zh", "ja", "ko", "es"];
var tongueOf = (tag) => {
  const first = String(tag ?? "").toLowerCase().split(/[-_]/)[0];
  return TONGUES.find((one) => one === first) ?? "en";
};
var by = (tag, words2) => words2[tongueOf(tag)] ?? words2.en;

// plugins/story/studio/features/story/core/notes.ts
var EN = {
  f: { child: "a girl", young: "a young woman", middle: "a woman", old: "an old woman" },
  m: { child: "a boy", young: "a young man", middle: "a man", old: "an old man" }
};
var ZH = {
  f: { child: "女孩", young: "年轻女人", middle: "女人", old: "老年女人" },
  m: { child: "男孩", young: "年轻男人", middle: "男人", old: "老年男人" }
};
var JA = {
  f: { child: "女の子", young: "若い女性", middle: "女性", old: "年配の女性" },
  m: { child: "男の子", young: "若い男性", middle: "男性", old: "年配の男性" }
};
var KO = {
  f: { child: "여자아이", young: "젊은 여자", middle: "여자", old: "나이 든 여자" },
  m: { child: "남자아이", young: "젊은 남자", middle: "남자", old: "나이 든 남자" }
};
var ES = {
  f: { child: "una niña", young: "una mujer joven", middle: "una mujer", old: "una mujer mayor" },
  m: { child: "un niño", young: "un hombre joven", middle: "un hombre", old: "un hombre mayor" }
};
function voiceInWords({ sex, age, how }, language) {
  const of = by(language, { zh: ZH, en: EN, ja: JA, ko: KO, es: ES })[sex];
  return [of?.[age] ?? of?.middle, how?.trim()].filter(Boolean).join(by(language, { zh: "：", en: ": ", ja: "：" }));
}
var narratorIn = (language) => by(language, { zh: "旁白", en: "Narrator", ja: "語り", ko: "해설", es: "Narración" });
function voiceFromWords(said2) {
  const sex = /\b(?:wom[ae]n|girl|female|lady|mujer|niña)\b|女|여자/i.test(said2) ? "f" : /\b(?:m[ae]n|boy|male|hombre|niño)\b|男|남자/i.test(said2) ? "m" : null;
  if (!sex) return null;
  const age = /\b(?:girl|boy|child|niñ[ao])\b|孩|の子|아이/i.test(said2) ? "child" : /\b(?:elderly|old (?:wom[ae]n|m[ae]n|lady)|mayor)\b|老|年配|나이 든/i.test(said2) ? "old" : /\b(?:young|joven)\b|年轻|若い|젊은/i.test(said2) ? "young" : "middle";
  const [, who = said2, how = ""] = /^(.*?)(?:: |：)(.*)$/s.exec(said2) ?? [];
  return { sex, age, how: who === EN[sex][age] || who === ZH[sex][age] ? how : said2 };
}
function withNotes(story3) {
  const { x, ...rest } = story3;
  if (story3.notes !== void 0 || !isObject(x) || !isObject(x.again)) return story3;
  const { again, ...others } = x;
  const { style, truth, narrator, voices, people: people2 } = again;
  const own2 = story3.languages?.default;
  const spoken2 = (name) => {
    const all = Object.entries(voices ?? {}).flatMap(
      ([language, said2]) => said2[name] ? [[language, { service: said2[name].via, id: said2[name].id }]] : []
    );
    return all.length ? { voices: Object.fromEntries(all) } : {};
  };
  const cast = [
    ...(people2 ?? []).map(({ name, kind, look: look2, voice, about, you, picture, sheet }) => ({
      name,
      ...kind === "place" || kind === "thing" ? { kind } : {},
      ...you ? { you } : {},
      ...about ? { about } : {},
      ...look2 ? { look: look2 } : {},
      ...picture ? { picture } : {},
      ...voice ? { voice: voiceInWords(voice, own2) } : {},
      ...spoken2(name),
      ...sheet ? { x: { sheet } } : {}
    })),
    ...narrator ? [{ name: narratorIn(own2), kind: "narrator", voice: voiceInWords(narrator, own2), ...spoken2("") }] : []
  ];
  return {
    ...rest,
    ...Object.keys(others).length ? { x: others } : {},
    notes: { ...truth ? { truth } : {}, ...style ? { style } : {}, cast }
  };
}

// plugins/story/studio/features/story/core/upgrade.ts
function fromFile(raw) {
  if (!isObject(raw) || raw.format !== FORMAT || raw.formatVersion !== FORMAT_VERSION) return raw;
  const { x, ...story3 } = raw;
  const { studio, ...notes } = isObject(x) ? x : {};
  return {
    ...story3,
    format: STORY_FORMAT,
    formatVersion: STORY_FORMAT_VERSION,
    ...Object.keys(notes).length ? { x: notes } : {},
    ...studio === void 0 ? {} : { studio }
  };
}
function isNewer(raw) {
  return isObject(raw) && Number(raw.formatVersion) > (raw.format === STORY_FORMAT ? STORY_FORMAT_VERSION : FORMAT_VERSION);
}
function forFile(value) {
  if (!isObject(value) || value.format !== STORY_FORMAT || value.formatVersion !== STORY_FORMAT_VERSION) return value;
  const { studio, x, ...story3 } = value;
  return {
    ...story3,
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    x: { ...isObject(x) ? x : {}, ...studio === void 0 ? {} : { studio } }
  };
}
var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function shortId(value) {
  return typeof value === "string" && UUID_PATTERN.test(value) ? `p${value.replaceAll("-", "").slice(0, 31)}` : value;
}
function withoutNulls(value) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null && item !== void 0));
}
function renamed(value, names) {
  const out = {};
  for (const [key, item] of Object.entries(withoutNulls(value))) {
    const name = key in names ? names[key] : key;
    if (name !== null) out[name] = item;
  }
  return out;
}
function upgradeNodes(nodes) {
  if (!isObject(nodes)) return nodes;
  const waits2 = (id) => {
    const node = typeof id === "string" ? nodes[id] : void 0;
    return isObject(node) && node.kind === "choice" && node.timing === "hold";
  };
  return Object.fromEntries(
    Object.entries(nodes).map(([id, node]) => {
      if (!isObject(node)) return [id, node];
      if (node.kind === "scene") {
        const scene = renamed(node, { placeholder: "text", source: null, captions: null, subtitles: null });
        return [id, waits2(node.next) ? { ...scene, choiceAt: "end" } : scene];
      }
      if (node.kind === "choice") {
        const choice = renamed(node, { timerSeconds: "timer", timing: null });
        if (Array.isArray(choice.options))
          choice.options = choice.options.map((option) => isObject(option) ? withoutNulls(option) : option);
        return [id, choice];
      }
      const ending = withoutNulls(node);
      if (ending.hidden === false) delete ending.hidden;
      return [id, ending];
    })
  );
}
function upgradeHead(raw) {
  const withShortId = (value) => "id" in value ? { ...value, id: shortId(value.id) } : value;
  const { series, episode } = withoutNulls({ series: raw.series, episode: raw.episode });
  const { language, ...rest } = isObject(episode) ? withoutNulls(episode) : {};
  return withoutNulls({
    series: isObject(series) ? withShortId(series) : series,
    episode: isObject(episode) ? withShortId(rest) : episode,
    languages: { default: language ?? DEFAULT_LANGUAGE }
  });
}
function withoutDrafts(story3) {
  const without = (value, ...names) => isObject(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => !names.includes(key))) : value;
  const node = (value) => {
    if (!isObject(value)) return value;
    if (value.kind === "choice" && value.timer === null) return without(value, "timer");
    if (typeof value.kind !== "string" || !value.kind.includes(".")) return value;
    const { fallback } = value;
    return {
      ...without(value, "onTimeout"),
      ...isObject(fallback) && { fallback: { ...without(fallback, "clip"), text: fallback.text ?? value.title ?? "" } }
    };
  };
  return {
    ...story3,
    ...isObject(story3.languages) && { languages: without(story3.languages, "spoken") },
    ...isObject(story3.credits) && { credits: without(story3.credits, "lines") },
    ...isObject(story3.nodes) && { nodes: Object.fromEntries(Object.entries(story3.nodes).map(([id, value]) => [id, node(value)])) }
  };
}
function inShares(pictures, text2) {
  const lines2 = linesOf(text2);
  const last = (from) => Math.max(...pictures.map((picture) => (picture.from ?? 1) === from ? picture.at ?? 0 : 0));
  let before = { from: 0, at: 0 };
  return pictures.map((picture) => {
    const { from = 1, at } = picture;
    if (!at) return picture;
    const line = lines2[from - 1];
    const share = Math.min(0.98, at / Math.max(readingSeconds(line ? line.name + line.words : ""), last(from) + 1.5));
    before = { from, at: Math.round(Math.max(share, before.from === from ? before.at + 1e-3 : 0) * 1e3) / 1e3 };
    return { ...picture, at: before.at };
  });
}
function withParents(story3) {
  const { x, ...rest } = story3;
  if (story3.parents !== void 0 || !isObject(x) || !Array.isArray(x.from)) return story3;
  const language = isObject(story3.languages) ? String(story3.languages.default) : "";
  const nodes = Object.entries(isObject(story3.nodes) ? story3.nodes : {});
  const optionAt = (words2) => {
    for (const [id, node] of nodes) {
      if (!isObject(node) || node.kind !== "choice" || !Array.isArray(node.options) || ![node.title, node.prompt].some((text2) => pickText(text2, language) === words2))
        continue;
      const last = node.options.at(-1);
      return isObject(last) ? `${id}.${String(last.id)}` : void 0;
    }
    return void 0;
  };
  const parents = x.from.filter(isObject).filter((one) => typeof one.title === "string").map(({ storyId, title, by: by2, at }, index, all) => {
    const option = optionAt(at);
    const options = index === all.length - 1 && Array.isArray(x.ways) ? x.ways : option && [option];
    return withoutNulls({ storyId, title, author: by2, options });
  });
  const { from: _from, ...notes } = x;
  return { ...rest, ...Object.keys(notes).length ? { x: notes } : {}, ...parents.length ? { parents } : {} };
}
function upgradeManifest(raw) {
  return withFields(withNotes(withParents(fromDraft(raw))));
}
function withFields(story3) {
  const moved = (one, names) => {
    if (!isObject(one) || !isObject(one.x)) return one;
    const { x, ...rest } = one;
    const notes = { ...x };
    for (const [note, read2] of Object.entries(names)) {
      const found = notes[note] === void 0 ? null : read2(notes[note]);
      if (!found) continue;
      delete notes[note];
      if (rest[found[0]] === void 0) rest[found[0]] = found[1];
    }
    return { ...rest, ...Object.keys(notes).length ? { x: notes } : {} };
  };
  const length = (value) => isFiniteNumber(value) && value > 0;
  const looks = (value) => {
    const { all, own: own2 } = isObject(value) ? value : {};
    const one = safeLook(all);
    const single = Object.entries(isObject(own2) ? own2 : {}).flatMap(([n, look2]) => safeLook(look2) ? [[n, safeLook(look2)]] : []);
    return one || single.length ? ["captionLook", { ...one ? { all: one } : {}, ...single.length ? { own: Object.fromEntries(single) } : {} }] : null;
  };
  const maps = Object.fromEntries(
    Object.entries({
      clips: (clip) => moved(clip, {
        spoken: (tag) => isLanguageTag(tag) ? ["spoken", tag] : null,
        music: (is) => is === true ? ["music", true] : null,
        captions: looks
      }),
      pictures: (list) => Array.isArray(list) ? list.map((one) => moved(one, { stays: (seconds2) => length(seconds2) && seconds2 < LIMITS.stays ? ["stays", seconds2] : null })) : list
    }).flatMap(([field, change]) => {
      const map = story3[field];
      return isObject(map) ? [[field, Object.fromEntries(Object.entries(map).map(([id, one]) => [id, change(one)]))]] : [];
    })
  );
  return moved(
    { ...story3, ...maps },
    {
      seconds: (span) => Array.isArray(span) && span.length === 2 && span.every(length) && span[0] <= span[1] ? ["seconds", span] : null
    }
  );
}
function fromDraft(raw) {
  const clips = isObject(raw.clips) ? raw.clips : {};
  const pictures = isObject(raw.pictures) ? raw.pictures : {};
  const lists = Object.values(pictures).filter(Array.isArray);
  const draft = Object.values(clips).some((clip) => isObject(clip) && Array.isArray(clip.levels)) || lists.flat().some((picture) => isObject(picture) && Number(picture.at) > 1);
  if (!draft) return withoutDrafts(raw);
  const language = isObject(raw.languages) ? String(raw.languages.default) : "";
  const textOf = (id) => pickText(isObject(raw.nodes) && isObject(raw.nodes[id]) ? raw.nodes[id].text : void 0, language);
  return {
    ...withoutDrafts(raw),
    clips: Object.fromEntries(
      Object.entries(clips).map(([id, clip]) => {
        if (!isObject(clip) || !Array.isArray(clip.levels)) return [id, clip];
        const { levels, captions, ...rest } = clip;
        const level = levels.find((item) => item.codecs === void 0);
        const files = Array.isArray(captions) ? Object.fromEntries(captions.map((item) => [item.lang, item.file])) : captions;
        return [id, { ...rest, file: level?.file, ...files === void 0 ? {} : { captions: files } }];
      })
    ),
    ...raw.pictures === void 0 ? {} : {
      pictures: Object.fromEntries(
        Object.entries(pictures).map(([id, list]) => [id, Array.isArray(list) ? inShares(list, textOf(id)) : list])
      )
    }
  };
}
function upgradeStory(file) {
  const raw = fromFile(file);
  if (!isObject(raw) || raw.format !== STORY_FORMAT) return raw;
  if (raw.formatVersion === 2) {
    const clips2 = isObject(raw.studio) && isObject(raw.studio.clips) ? Object.values(raw.studio.clips) : [];
    const timed = clips2.some(
      (clip) => isObject(clip) && Array.isArray(clip.pictures) && clip.pictures.some((picture) => isObject(picture) && Boolean(picture.at))
    );
    return timed ? raw : { ...withoutDrafts(raw), formatVersion: STORY_FORMAT_VERSION };
  }
  if (raw.formatVersion !== 1) return withParents(raw);
  const { format, formatVersion: _version, series, episode, nodes, layout, playtest, extensions, ...rest } = withoutNulls(raw);
  const clips = {};
  for (const [id, node] of isObject(nodes) ? Object.entries(nodes) : []) {
    if (!isObject(node) || node.kind !== "scene") continue;
    const { source, captions, subtitles } = withoutNulls(node);
    const clip = withoutNulls({ source, captions, subtitles });
    if (Object.keys(clip).length) clips[id] = clip;
  }
  const out = withoutNulls({
    format,
    formatVersion: STORY_FORMAT_VERSION,
    ...upgradeHead({ series, episode }),
    ...rest,
    // `start`, and whatever does not belong here
    nodes: upgradeNodes(nodes),
    studio: {
      clips,
      layout: layout ?? {},
      playtest: isObject(playtest) ? { routes: {}, ...withoutNulls(playtest) } : playtest ?? { routes: {} }
    }
  });
  if (extensions !== void 0 && !(isObject(extensions) && !Object.keys(extensions).length)) out.x = extensions;
  return out;
}

// plugins/story/studio/features/story/core/speakers.ts
var LONG = 8;
var LONG_WORDS = 5;
var MORE = 4;
var width2 = (text2) => Array.from(text2).filter(wide).length;
var words = (text2) => text2.split(" ").filter(Boolean).length;
var nameOf = (speaker2) => speaker2.replace(/ ?[(（][^)）]*[)）]$/u, "").trim();
function textIn(story3, id, language) {
  const node = own(story3.nodes, id);
  const text2 = node?.kind === "scene" ? node.text : void 0;
  return (typeof text2 === "object" && text2 !== null ? own(text2, language) : language === story3.languages.default ? text2 : void 0) ?? "";
}
function people(story3, id) {
  const x = own(story3.nodes, id)?.x;
  return typeof x === "object" && x !== null && Array.isArray(x.people) ? x.people.filter((name) => typeof name === "string") : [];
}
function isDoubtful(story3, id, language, speaker2) {
  if (story3.people) return false;
  const name = nameOf(speaker2);
  const long = width2(name);
  if (long < MORE + 2 && words(name) < LONG_WORDS || people(story3, id).includes(name)) return false;
  const times = /* @__PURE__ */ new Map();
  for (const other of Object.keys(story3.nodes))
    for (const line of linesOf(textIn(story3, other, language)))
      if (line.name) times.set(nameOf(line.name), (times.get(nameOf(line.name)) ?? 0) + 1);
  if ((times.get(name) ?? 0) > 1) return false;
  if (long >= LONG || words(name) >= LONG_WORDS) return true;
  return [...times.keys()].some(
    (other) => other !== name && Array.from(other).length > 1 && name.includes(other) && !name.endsWith(other) && long - width2(other) >= MORE
  );
}
function doubts(story3, id) {
  const node = own(story3.nodes, id);
  const text2 = node?.kind === "scene" ? node.text : void 0;
  if (text2 === void 0) return [];
  const several = typeof text2 === "object" && text2 !== null;
  return (several ? Object.keys(text2) : [story3.languages.default]).flatMap((language) => {
    const written = textIn(story3, id, language);
    return linesOf(written, namesIn(story3)).filter((line) => line.name && isDoubtful(story3, id, language, line.name)).map((line) => {
      const stop = wide(Array.from(line.words)[0]) || wide(Array.from(line.name).at(-1)) ? "。" : ". ";
      const at = written.indexOf(line.whole);
      const value = `${written.slice(0, at)}${line.name}${stop}${line.words}${written.slice(at + line.whole.length)}`;
      return {
        language,
        name: nameOf(line.name),
        words: line.words,
        fix: { op: "replace", path: `/nodes/${id}/text${several ? `/${language}` : ""}`, value }
      };
    });
  });
}
var BEGINS = /^((?:[^\p{P}\p{S}]|[-.'\u2018\u2019\u2010\u2013\u00b7\u30fb\u05be\u05f3\u05f4&/]){1,40}?)\s*(?:[(\uff08][^()\uff08\uff09]*[)\uff09])?\s*(?:\uff1a\s*|:\s+|:(?![\p{N}/]))(?=[^\s"'\u2018\u201a\u201c\u201e\u00ab\u2039\u300a\u300c\u300e])/u;
var beginsWith = (whole) => {
  const name = BEGINS.exec(whole)?.[1].trim() ?? "";
  return /\p{L}/u.test(name) ? name : "";
};
function textsOf(story3) {
  return Object.entries(story3.nodes).flatMap(([id, node]) => {
    const text2 = node.kind === "scene" ? node.text : void 0;
    const place = `${pointer("/nodes", id)}/text`;
    if (typeof text2 !== "object") return text2 ? [{ id, language: story3.languages.default, place, text: text2 }] : [];
    return Object.entries(text2).map(([language, words2]) => ({ id, language, place: pointer(place, language), text: words2 }));
  });
}
function whoSpeaks(story3) {
  const found = /* @__PURE__ */ new Map();
  for (const { text: text2 } of textsOf(story3))
    for (const { name } of linesOf(text2, namesIn(story3))) if (name) found.set(nameOf(name), (found.get(nameOf(name)) ?? 0) + 1);
  return found;
}
var unknownIn = /* @__PURE__ */ new WeakMap();
function unknown(story3) {
  const had = unknownIn.get(story3);
  if (had) return had;
  const names = namesIn(story3);
  const met = /* @__PURE__ */ new Map();
  for (const { place, text: text2 } of textsOf(story3))
    for (const line of linesOf(text2, names)) {
      const begins = line.name ? "" : beginsWith(line.whole);
      if (!begins) continue;
      const one = met.get(begins) ?? { place, times: 0, name: linesOf(line.whole)[0].name !== "" };
      met.set(begins, { ...one, times: one.times + 1 });
    }
  const found = new Map(
    [...met].filter(([begins, { times, name }]) => name || times > 1 || words(begins) < LONG_WORDS && width2(begins) < LONG).map(([begins, { place }]) => [begins, place])
  );
  unknownIn.set(story3, found);
  return found;
}
function saidIn(story3) {
  if (story3.people) return story3.people;
  const sure = textsOf(story3).flatMap(
    ({ id, language, text: text2 }) => linesOf(text2).flatMap(({ name }) => name && !isDoubtful(story3, id, language, name) ? [nameOf(name)] : [])
  );
  return [...new Set(sure)].map((name) => ({ name }));
}
function withNames(people2, names) {
  let list = people2;
  for (const name of names.map((one) => nameOf(one).trim()))
    if (name && !linesOf(`${name}: x`, namesIn({ people: list }))[0].name) list = [...list, { name }];
  return list;
}
var peopleWith = (story3, names) => withNames(saidIn(story3), names);
function maybeSaidBy(story3, whole) {
  const begins = linesOf(whole, namesIn(story3))[0]?.name ? "" : beginsWith(whole.trim());
  return begins && unknown(story3).has(begins) ? begins : "";
}
function unknownSpeakers(story3) {
  const all = unknown(story3);
  if (!all.size) return [];
  const fix = [{ op: "add", path: "/people", value: peopleWith(story3, [...all.keys()]) }];
  return [...all].map(([name, place]) => finding(story3, "warning", "speaker_unknown", place, { name }, fix));
}

// plugins/story/studio/features/story/core/voicing.ts
var TONES = { "?": "?", "？": "?", "!": "!", "！": "!" };
var speaker = ({ name }) => name.replace(/ ?[(（][^)）]*[)）]$/u, "").trim().toLowerCase();
var letters = ({ words: words2 }) => words2.replace(/\uff08[^\uff08\uff09]*\uff09|\([^()]*\)/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
var said = (line) => `${speaker(line)}
${letters(line)}`;
var tone = ({ words: words2 }) => [...new Set(Array.from(words2).flatMap((sign) => TONES[sign] ?? []))].join("");
var read = (story3, whole) => linesOf(whole, namesIn(story3))[0] ?? { name: "", words: "", whole };
function lines(story3, id, language) {
  const node = own(story3.nodes, id);
  const text2 = node?.kind === "scene" ? node.text : void 0;
  const mine = typeof text2 === "object" && text2 !== null ? own(text2, language) : language === story3.languages.default ? text2 : void 0;
  const seen = /* @__PURE__ */ new Set();
  return linesOf(mine ?? "", namesIn(story3)).filter(({ whole }) => !isSeen(whole) && !seen.has(whole) && seen.add(whole));
}
function voicesOf(story3, id, language) {
  const clip = own(story3.studio.clips, id);
  return clip?.source ? {} : own(clip?.voices ?? {}, language) ?? {};
}
function earlierVoices(story3, id, language) {
  const voices = voicesOf(story3, id, language);
  const known2 = new Map(
    Object.keys(voices).reverse().map((words2) => [said(read(story3, words2)), words2])
  );
  return Object.fromEntries(
    lines(story3, id, language).flatMap(
      (line) => !Object.hasOwn(voices, line.whole) && letters(line) && known2.has(said(line)) ? [[line.whole, known2.get(said(line))]] : []
    )
  );
}
function isHeard(story3, id, words2) {
  return Object.keys(own(story3.studio.clips, id)?.voices ?? {}).some(
    (language) => Object.hasOwn(voicesOf(story3, id, language), words2) && (lines(story3, id, language).some(({ whole }) => whole === words2) || Object.values(earlierVoices(story3, id, language)).includes(words2))
  );
}
function narrated(story3, language) {
  return Object.keys(story3.nodes).some((id) => Object.keys(voicesOf(story3, id, language)).some((words2) => !read(story3, words2).name));
}
function unvoiced(story3, id, language, reads2) {
  const voices = voicesOf(story3, id, language);
  if (!Object.keys(voices).length) return [];
  const old = earlierVoices(story3, id, language);
  const aloud = reads2 ?? narrated(story3, language);
  return lines(story3, id, language).filter(
    (line) => !Object.hasOwn(voices, line.whole) && letters(line) && (line.name && !isDoubtful(story3, id, language, line.name) || aloud) && !(Object.hasOwn(old, line.whole) && tone(line) === tone(read(story3, old[line.whole])))
  ).map(({ whole }) => whole);
}
var VOICE_BITS = 8e4;
function voicesIn({ nodes, languages, voices = {}, pictures = {}, files = [] }) {
  const long = new Map(files.map(({ path, bytes, seconds: seconds2 }) => [path, seconds2 ?? bytes * 8 / VOICE_BITS]));
  const language = languages.default;
  return Object.fromEntries(
    Object.entries(nodes).flatMap(([id, node]) => {
      if (node.kind !== "scene") return [];
      const said2 = own(own(voices, id) ?? {}, language) ?? [];
      const films2 = own(pictures, id) ?? [];
      const lines2 = linesOf(pickText(node.text, language)).flatMap(({ whole }, at) => {
        const file = said2[at];
        const voice = file && long.get(file) || 0;
        const film = Math.max(0, ...films2.map(({ from = 1, stays = 0 }) => from === at + 1 ? stays - AFTER_VOICE_SECONDS : 0));
        return voice || film ? [[whole, Math.max(voice, film)]] : [];
      });
      return lines2.length ? [[id, { [language]: Object.fromEntries(lines2) }]] : [];
    })
  );
}

// plugins/story/studio/features/story/core/project.ts
var SUBTITLE_FILE_PATTERN = /^[0-9a-f]{32}$/;
var TIMESTAMP_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,9})?(?:Z|[+-][0-9]{2}:[0-9]{2})$/;
var ROUTE_KEY_PATTERN = /^(?:_|[a-z][a-z0-9_]{0,31}(?:-[a-z][a-z0-9_]{0,31})*)$/;
var UNFINISHED = /* @__PURE__ */ new Set([
  "shape_unknown_field",
  "shape_story_id",
  "shape_own_parent",
  "shape_text_default",
  "shape_text_length",
  "shape_start",
  "shape_link_missing",
  "shape_link_unknown",
  "shape_options",
  "shape_timer",
  "shape_timer_path",
  "shape_default",
  "shape_unknown_pick",
  "shape_unknown_outcome",
  "shape_config",
  "shape_message_place",
  "shape_after_kind",
  "shape_after_entry"
]);
var PLAYABLE = /* @__PURE__ */ new Set([
  "shape_unknown_field",
  "shape_text_default",
  "shape_text_length",
  "shape_link_missing",
  "shape_link_unknown"
]);
function isArea(value) {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(isFiniteNumber)) return false;
  const [left, top, width3] = value;
  return width3 >= 0.2 && width3 <= 1 && [left, top].every((side) => side >= 0 && side <= 1 - width3 + 1e-6);
}
function openStory(raw) {
  const doc = upgradeStory(raw);
  if (!isObject(doc)) return { ok: false, findings: [finding(doc, "error", "shape_type", "", { field: "", expected: "object" })] };
  if (doc.format !== STORY_FORMAT) return { ok: false, findings: [finding(doc, "error", "shape_format", "/format")] };
  if (doc.formatVersion !== STORY_FORMAT_VERSION) return { ok: false, findings: [finding(doc, "error", "shape_format", "/formatVersion")] };
  const findings = documentFindings(doc).filter((item) => !UNFINISHED.has(item.code));
  if (findings.length) return { ok: false, findings };
  const studio = isObject(doc.studio) ? doc.studio : {};
  const playtest = isObject(studio.playtest) ? studio.playtest : {};
  const complete = {
    ...doc,
    studio: { ...studio, clips: studio.clips ?? {}, layout: studio.layout ?? {}, playtest: { ...playtest, routes: playtest.routes ?? {} } }
  };
  return { ok: true, story: complete };
}
function documentFindings(doc) {
  const { studio, ...body } = doc;
  return sortFindings([...checkShape({ ...body, format: FORMAT, formatVersion: FORMAT_VERSION }), ...studioFindings(doc, studio)]);
}
function problemsAt(story3, ids) {
  const pick = (map) => Object.fromEntries(ids.flatMap((id) => hasOwn(map, id) ? [[id, map[id]]] : []));
  const { music, cover, quiet, clips, layout } = story3.studio;
  const part = {
    ...story3,
    nodes: pick(story3.nodes),
    studio: { clips: pick(clips), layout: pick(layout), ...music && { music }, ...cover && { cover }, ...quiet && { quiet } }
  };
  return documentFindings(part).filter((item) => !UNFINISHED.has(item.code));
}
function studioFindings(doc, studio) {
  const found = [];
  const say2 = (code, place, params, fix) => void found.push(finding(doc, code === "shape_unknown_field" ? "warning" : "error", code, place, params, fix));
  const field = (place) => place.slice(place.lastIndexOf("/") + 1);
  const object = (value, place, known2) => {
    if (value === void 0) return void 0;
    if (!isObject(value)) return void say2("shape_type", place, { field: field(place), expected: "object" });
    for (const key of known2 ? Object.keys(value) : []) {
      const at = pointer(place, key);
      if (!known2.includes(key)) say2("shape_unknown_field", at, { field: key }, [{ op: "remove", path: at }]);
    }
    return value;
  };
  const byNode = (value, place, visit) => {
    for (const [id, item] of Object.entries(object(value, place) ?? {})) {
      if (!ID_PATTERN.test(id)) say2("shape_id", pointer(place, id), { id });
      visit(item, pointer(place, id));
    }
  };
  const canvasItem = (value, place) => {
    if (typeof value !== "string" || !value) say2("shape_type", place, { field: "item", expected: "string" });
  };
  const items = (value, place) => {
    if (value !== void 0 && !Array.isArray(value)) say2("shape_type", place, { field: field(place), expected: "list" });
    else for (const [n, item] of (value ?? []).entries()) canvasItem(item, `${place}/${n}`);
  };
  const canvasPicture = (value, place) => {
    canvasItem(value.item, `${place}/item`);
    for (const [tag, item] of Object.entries(object(value.items, `${place}/items`) ?? {})) {
      const at = pointer(`${place}/items`, tag);
      if (!isLanguageTag(tag)) say2("shape_language", at, { language: tag });
      canvasItem(item, at);
    }
  };
  const oneOf = (value, place, allowed) => {
    if (!allowed.includes(value)) say2("shape_value", place, { field: field(place), allowed: allowed.join(", ") });
  };
  for (const { place, broken } of unstorable(studio)) {
    if (broken === "text") say2("shape_encoding", `/studio${place}`);
    else say2("shape_type", `/studio${place}`, { field: field(place), expected: broken });
  }
  const parts = object(studio, "/studio", ["clips", "layout", "music", "cover", "quiet", "playtest"]);
  if (!parts || found.length) return found;
  byNode(parts.clips, "/studio/clips", (value, place) => {
    const clip = object(value, place, ["source", "aside", "captions", "subtitles", "pictures", "sounds", "voices", "cut"]);
    const cues = (value2, at) => value2 !== void 0 && !(Array.isArray(value2) && value2.every((one) => isObject(one) && isFiniteNumber(one.start) && isFiniteNumber(one.end) && typeof one.text === "string")) && say2("shape_type", at, { field: "captions", expected: "list" });
    const tongues2 = (value2, at) => {
      for (const [tag, list] of Object.entries(object(value2, at) ?? {})) {
        if (!isLanguageTag(tag)) say2("shape_language", pointer(at, tag), { language: tag });
        cues(list, pointer(at, tag));
      }
    };
    for (const part of ["source", "aside"]) {
      const at = `${place}/${part}`;
      const source = object(clip?.[part], at, ["type", "item", "more", "said", "look", "language", "music"]);
      if (!source) continue;
      tongues2(source.said, `${at}/said`);
      if (source.language !== void 0 && !isLanguageTag(source.language))
        say2("shape_language", `${at}/language`, { language: String(source.language) });
      oneOf(source.type, `${at}/type`, SOURCE_TYPES);
      canvasItem(source.item, `${at}/item`);
      items(source.more, `${at}/more`);
    }
    const cut = object(clip?.cut, `${place}/cut`, [
      "item",
      "of",
      "language",
      "seconds",
      "times",
      "words",
      "music",
      "captions",
      "said",
      "look",
      "burnt",
      "takes"
    ]);
    if (cut) {
      items(cut.takes, `${place}/cut/takes`);
      canvasItem(cut.item, `${place}/cut/item`);
      if (!isFiniteNumber(cut.seconds)) say2("shape_type", `${place}/cut/seconds`, { field: "seconds", expected: "number" });
      if (!Array.isArray(cut.times) || !cut.times.every((one) => Array.isArray(one) && one.length === 2 && one.every(isFiniteNumber)))
        say2("shape_type", `${place}/cut/times`, { field: "times", expected: "list" });
      cues(cut.captions, `${place}/cut/captions`);
      tongues2(cut.said, `${place}/cut/said`);
    }
    if (clip?.captions !== void 0) oneOf(clip.captions, `${place}/captions`, CAPTION_MODES);
    const { pictures } = clip ?? {};
    if (pictures !== void 0 && !Array.isArray(pictures)) say2("shape_type", `${place}/pictures`, { field: "pictures", expected: "list" });
    let before = null;
    (Array.isArray(pictures) ? pictures : []).forEach((item, at) => {
      const picture = object(item, `${place}/pictures/${at}`, ["item", "items", "video", "from", "at", "dissolve", "alt", "area"]);
      if (!picture) return;
      canvasPicture(picture, `${place}/pictures/${at}`);
      if (picture.video !== void 0) canvasItem(picture.video, `${place}/pictures/${at}/video`);
      const { from = 1, at: late = 0, dissolve } = picture;
      if (dissolve !== void 0 && typeof dissolve !== "boolean")
        say2("shape_type", `${place}/pictures/${at}/dissolve`, { field: "dissolve", expected: "boolean" });
      if (picture.area !== void 0 && !isArea(picture.area))
        say2("shape_type", `${place}/pictures/${at}/area`, { field: "area", expected: "list" });
      if (!isFiniteNumber(late)) return say2("shape_type", `${place}/pictures/${at}/at`, { field: "at", expected: "number" });
      const wrong = isWhole(from) ? misplaced([from, late], at === 0 ? null : before) : "line";
      if (wrong)
        say2(
          "shape_picture_from",
          wrong === "at" && picture.at !== void 0 ? `${place}/pictures/${at}/at` : `${place}/pictures/${at}/from`
        );
      else before = [from, late];
    });
    const { sounds } = clip ?? {};
    if (sounds !== void 0 && !Array.isArray(sounds)) say2("shape_type", `${place}/sounds`, { field: "sounds", expected: "list" });
    (Array.isArray(sounds) ? sounds : []).forEach((item, index) => {
      const at = `${place}/sounds/${index}`;
      const sound = object(item, at, ["item", "from", "at", "loop"]);
      if (!sound) return;
      canvasItem(sound.item, `${at}/item`);
      if (sound.loop !== void 0 && typeof sound.loop !== "boolean")
        say2("shape_type", `${at}/loop`, { field: "loop", expected: "boolean" });
      if (sound.from !== void 0 && !(isWhole(sound.from) && sound.from >= 1)) say2("shape_sound_from", `${at}/from`);
      else if (sound.at !== void 0 && !isShare(sound.at)) say2("shape_sound_from", `${at}/at`);
    });
    for (const [tag, lines2] of Object.entries(object(clip?.voices, `${place}/voices`) ?? {})) {
      const at = pointer(`${place}/voices`, tag);
      if (!isLanguageTag(tag)) say2("shape_language", at, { language: tag });
      for (const [words2, item] of Object.entries(object(lines2, at) ?? {})) canvasItem(item, pointer(at, words2));
    }
    const files = Object.entries(object(clip?.subtitles, `${place}/subtitles`) ?? {});
    if (files.length > SUBTITLES_MAX)
      say2("shape_limit", `${place}/subtitles`, { field: "subtitles", count: files.length, limit: SUBTITLES_MAX });
    const seen = /* @__PURE__ */ new Set();
    for (const [tag, item] of files) {
      const at = pointer(`${place}/subtitles`, tag);
      if (!isLanguageTag(tag) || seen.has(tag.toLowerCase())) say2("shape_language", at, { language: tag });
      seen.add(tag.toLowerCase());
      const file = object(item, at, ["file", "name"]);
      if (!file) continue;
      if (typeof file.file !== "string" || !SUBTITLE_FILE_PATTERN.test(file.file))
        say2("shape_type", `${at}/file`, { field: "file", expected: "string" });
      if (file.name !== void 0 && (typeof file.name !== "string" || textLength(file.name) > SUBTITLE_NAME_MAX)) {
        say2("shape_type", `${at}/name`, { field: "name", expected: "string" });
      }
    }
  });
  byNode(parts.music, "/studio/music", (value, place) => {
    const sound = object(value, place, ["item"]);
    if (sound) canvasItem(sound.item, `${place}/item`);
  });
  const cover = object(parts.cover, "/studio/cover", ["item", "items", "node"]);
  if (cover?.node === void 0) cover && canvasPicture(cover, "/studio/cover");
  else if (typeof cover.node !== "string" || cover.item !== void 0 || cover.items !== void 0)
    say2("shape_type", "/studio/cover/node", { field: "node", expected: "string" });
  if (parts.quiet !== void 0 && !Array.isArray(parts.quiet)) say2("shape_type", "/studio/quiet", { field: "quiet", expected: "list" });
  (Array.isArray(parts.quiet) ? parts.quiet : []).forEach((item, index) => canvasItem(item, `/studio/quiet/${index}`));
  byNode(parts.layout, "/studio/layout", (value, place) => {
    const point = object(value, place, ["x", "y"]);
    for (const axis of point ? ["x", "y"] : []) {
      if (!isFiniteNumber(point[axis])) say2("shape_type", `${place}/${axis}`, { field: axis, expected: "number" });
    }
  });
  const routes = object(object(parts.playtest, "/studio/playtest", ["routes"])?.routes, "/studio/playtest/routes");
  for (const [key, at] of Object.entries(routes ?? {})) {
    const place = pointer("/studio/playtest/routes", key);
    if (!ROUTE_KEY_PATTERN.test(key)) say2("shape_id", place, { id: key });
    if (typeof at !== "string" || !TIMESTAMP_PATTERN.test(at)) say2("shape_type", place, { field: key, expected: "string" });
  }
  return found;
}
function waysKey(story3) {
  const nodes = Object.entries(story3.nodes).map(([id, node]) => {
    const { title: _title, text: _text, music: _music, prompt: _prompt, summary: _summary, x: _x, options, ...ways } = node;
    return [
      id,
      ways,
      Array.isArray(options) ? options.map(({ label: _label, notice: _notice, x: _mark, ...option }) => option) : options
    ];
  });
  return JSON.stringify([story3.start, story3.variables, nodes, twins(story3)]);
}
function playProblems(story3) {
  return documentFindings(story3).filter((item) => !PLAYABLE.has(item.code));
}
function validateStory(story3, options = {}) {
  const form = documentFindings(story3);
  const playable = form.every((item) => PLAYABLE.has(item.code));
  const walked = !playable ? [] : options.walk ? options.walk(story3) : walkStory(story3, options.states).findings;
  const untested = playable ? untestedRoutes(story3, options.routes ?? enumerateRoutes(story3, options.clips, options.lost?.lengths)) : [];
  const gaps = packageGaps(packaged(story3, options.lost ?? null));
  const unknown2 = story3.people ? unknownSpeakers(story3) : [];
  return sortFindings([...form, ...walked, ...untested, ...gaps, ...unknown2, ...clipFindings(story3, options)]);
}
function packaged(story3, lost) {
  const told = Object.entries(story3.studio.clips).filter(
    ([id, clip]) => clip.pictures?.length && !clip.source && own(story3.nodes, id)?.kind === "scene"
  );
  const music = Object.entries(story3.studio.music ?? {}).filter(([name]) => !lost?.music.includes(name));
  return {
    ...story3,
    pictures: Object.fromEntries(told.map(([id, clip]) => [id, clip.pictures])),
    sounds: Object.fromEntries(told.flatMap(([id, clip]) => clip.sounds ? [[id, clip.sounds]] : [])),
    music: Object.fromEntries(music)
  };
}
function validate(raw, options = {}) {
  const opened = openStory(raw);
  return opened.ok ? validateStory(opened.story, options) : opened.findings;
}
function untestedRoutes(story3, { routes }) {
  const missing = routes.filter((route) => !hasOwn(story3.studio.playtest.routes, route.key));
  return missing.map(({ key }) => finding(story3, "warning", "route_untested", "", { route: key }));
}
function clipFindings(story3, { clips = null, lost = null, mode = "edit" }) {
  const found = [];
  const clipLevel = mode === "publish" ? "error" : "warning";
  for (const [id, node] of Object.entries(story3.nodes)) {
    const place = pointer("/nodes", id);
    if (node.kind === "choice" && !isExtension(node)) {
      node.options.forEach((option, index) => {
        if (isBlankText(option.label)) found.push(finding(story3, "error", "label_empty", `${place}/options/${index}/label`));
      });
    }
    for (const { fix, ...doubt } of doubts(story3, id)) found.push(finding(story3, "warning", "name_doubtful", fix.path, doubt, [fix]));
    const source = own(story3.studio.clips, id)?.source;
    if (!source && own(story3.studio.clips, id)?.pictures?.length) {
      for (const at of own(lost?.pictures ?? {}, id) ?? [])
        found.push(finding(story3, clipLevel, "picture_missing", place, { number: at + 1 }));
      for (const long of longPictures(story3, id, own(lost?.films ?? {}, id), lost?.lengths))
        found.push(finding(story3, "warning", "picture_long", place, { ...long }));
      for (const at of own(lost?.sounds ?? {}, id) ?? []) found.push(finding(story3, "warning", "sound_missing", place, { number: at + 1 }));
      for (const words2 of own(lost?.voices ?? {}, id) ?? [])
        if (isHeard(story3, id, words2)) found.push(finding(story3, "warning", "voice_missing", place, { words: words2 }));
      for (const language of Object.keys(own(story3.studio.clips, id)?.voices ?? {}))
        for (const words2 of unvoiced(story3, id, language)) found.push(finding(story3, "warning", "voice_none", place, { words: words2, language }));
      continue;
    }
    if (!source) {
      if (cutOf(story3, id)) continue;
      const level = node.kind === "scene" && !isBlankText(node.text) ? "warning" : clipLevel;
      if (node.kind === "scene") found.push(finding(story3, level, "scene_no_clip", place, { reason: "no_source" }));
      continue;
    }
    const clip = clips === null ? void 0 : own(clips, id);
    if (!clip) found.push(finding(story3, clipLevel, "scene_no_clip", place, { reason: clips === null ? "unknown" : "missing" }));
    else {
      if (clip.stale === true) found.push(finding(story3, clipLevel, "scene_stale", place));
      if (clipAspectMismatch(story3.episode.aspect, clip)) {
        found.push(
          finding(story3, clipLevel, "clip_aspect", place, { width: clip.width, height: clip.height, aspect: story3.episode.aspect })
        );
      }
    }
  }
  return found;
}
function voiceLines(text2, defaultLanguage, language) {
  const words2 = typeof text2 === "object" ? own(text2, language) : language === defaultLanguage ? text2 : void 0;
  return linesOf(words2 ?? "").map((line) => line.whole);
}
function isBlankText(text2) {
  return text2 === void 0 || (typeof text2 === "string" ? isBlank(text2) : Object.values(text2).some(isBlank));
}
function clipAspectMismatch(aspect, clip) {
  const { width: width3, height } = clip;
  if (!isFiniteNumber(width3) || !isFiniteNumber(height) || width3 <= 0 || height <= 0) return false;
  if (aspect === "16:9") return height > width3;
  if (aspect === "9:16") return width3 > height;
  return false;
}

// plugins/story/studio/features/story/core/ops.ts
var OP_FIELDS = {
  init: { series: "object!", episode: "object!" },
  addNode: { id: "string", node: "object!", clip: "object", at: "object" },
  addScene: { id: "string", title: "any", text: "any", source: "object", next: "string", at: "object" },
  addChoice: { id: "string", title: "any", prompt: "any", timer: "any", default: "string", options: "list", at: "object" },
  addEnding: { id: "string", title: "any", hidden: "any", at: "object" },
  removeNode: { id: "string!" },
  setField: { node: "string", option: "string", field: "string!", value: "any?!" },
  connect: { from: "string!", option: "string", to: "string!" },
  disconnect: { from: "string!", option: "string" },
  addOption: { node: "string!", option: "string", label: "any", to: "string", index: "integer" },
  removeOption: { node: "string!", option: "string!" },
  setDefault: { node: "string!", option: "string?!" },
  moveNodes: { positions: "object!" },
  bindScene: { node: "string!", source: "object?!", aside: "object?" },
  setCut: { node: "string!", cut: "object?!" },
  setSubtitle: { node: "string!", language: "string!", value: "object?!" },
  setPictures: { node: "string!", pictures: "list?!" },
  setSounds: { node: "string!", sounds: "list?!" },
  setVoice: { node: "string!", language: "string!", words: "string!", item: "string?!" },
  setMusic: { music: "string!", item: "string?!" },
  setCover: { cover: "object?!" },
  setQuiet: { items: "list?!" },
  markRouteTested: { route: "string!", at: "string?!" },
  replace: { story: "any?!" }
};
var OP_NAMES = Object.keys(OP_FIELDS);
var OP_ERROR_CODES = [
  "op_invalid",
  "op_unknown",
  "story_missing",
  "story_exists",
  "story_invalid",
  "node_exists",
  "node_missing",
  "node_kind",
  "option_missing",
  "option_exists",
  "options_full",
  "id_invalid",
  "field_unknown",
  "link_missing",
  "route_unknown",
  "too_many_nodes"
];
var STORY_FIELDS = [
  "start",
  "people",
  "series",
  "series.title",
  "episode.title",
  "episode.number",
  "episode.aspect",
  "episode.synopsis",
  "episode.genre",
  "episode.next",
  "languages.default",
  "languages.text",
  "credits.author",
  "credits.url",
  "credits.remix",
  "credits.license",
  "credits.ai",
  "url"
];
var VARIABLES = "variables.";
function opError(code, params = {}) {
  return { ok: false, error: { code, params } };
}
function invalid(path, reason) {
  return opError("op_invalid", { path, reason });
}
function fits(value, type) {
  if (type === "any") return true;
  if (type === "object") return isObject(value);
  if (type === "list") return Array.isArray(value);
  if (type === "integer") return isFiniteNumber(value) && Number.isInteger(value);
  return typeof value === "string";
}
function parseOp(raw) {
  if (!isObject(raw)) return invalid("", "type");
  const broken = unstorable(raw).map(({ place, broken: what }) => ({ path: place, reason: what === "text" ? "encoding" : "type" })).sort((a, b) => compareText(a.path, b.path));
  if (broken.length) return opError("op_invalid", broken[0]);
  if (raw.op === void 0) return invalid("/op", "required");
  if (typeof raw.op !== "string") return invalid("/op", "type");
  if (!hasOwn(OP_FIELDS, raw.op)) return opError("op_unknown", { op: raw.op });
  const fields = OP_FIELDS[raw.op];
  const unknown2 = Object.keys(raw).filter((key) => key !== "op" && !hasOwn(fields, key)).sort(compareText);
  if (unknown2.length) return invalid(pointer("", unknown2[0]), "unknown_key");
  const op = { op: raw.op };
  for (const [key, rule] of Object.entries(fields)) {
    const value = raw[key];
    const [type] = rule.split(/[?!]/);
    if (value === void 0 || value === null && !rule.includes("?")) {
      if (rule.endsWith("!")) return invalid(`/${key}`, value === void 0 ? "required" : "type");
      continue;
    }
    if (value !== null && !fits(value, type)) return invalid(`/${key}`, "type");
    op[key] = cloneJson(value);
  }
  if (op.op === "markRouteTested") {
    if (!ROUTE_KEY_PATTERN.test(op.route)) return invalid("/route", "pattern");
    if (op.at !== null && !TIMESTAMP_PATTERN.test(op.at)) return invalid("/at", "pattern");
  }
  return { ok: true, op };
}
function parseOps(raw) {
  if (!Array.isArray(raw)) return invalid("", "type");
  const ops = [];
  for (let index = 0; index < raw.length; index += 1) {
    const parsed = parseOp(raw[index]);
    if (!parsed.ok) return { ok: false, error: { ...parsed.error, index } };
    ops.push(parsed.op);
  }
  return { ok: true, ops };
}
function completeOp(op, newId) {
  if (op.op !== "init") return op;
  const fresh = () => shortId(newId());
  return { ...op, series: { ...op.series, id: op.series.id ?? fresh() }, episode: { ...op.episode, id: op.episode.id ?? fresh() } };
}
var PREFIX = { scene: "s", choice: "c", branch: "b", ending: "e" };
function nextNodeId(story3, kind) {
  for (let n = 1; ; n += 1) {
    const id = `${PREFIX[kind] ?? "x"}${n}`;
    if (!hasOwn(story3.nodes, id)) return id;
  }
}
function copyStory(story3) {
  const { clips, layout, playtest } = story3.studio;
  return {
    ...story3,
    nodes: { ...story3.nodes },
    studio: { ...story3.studio, clips: { ...clips }, layout: { ...layout }, playtest: { ...playtest, routes: { ...playtest.routes } } }
  };
}
function withField(value, field, item) {
  const out = { ...value };
  if (item === null || item === void 0) delete out[field];
  else out[field] = item;
  return out;
}
function withAt(value, path, item) {
  const [key, ...rest] = path.slice(1).split("/");
  const name = key.replaceAll("~1", "/").replaceAll("~0", "~");
  if (!rest.length) return withField(value, name, item);
  const inner = withAt(value[name], `/${rest.join("/")}`, item);
  if (Array.isArray(value)) return value.map((old, index) => String(index) === name ? inner : old);
  return { ...value, [name]: inner };
}
function setClip(story3, id, field, value) {
  const clip = withField(own(story3.studio.clips, id) ?? {}, field, value);
  if (Object.keys(clip).length) story3.studio.clips[id] = clip;
  else delete story3.studio.clips[id];
}
function kept(story3, ids) {
  const [problem] = problemsAt(story3, ids);
  return problem ? opError("op_invalid", { ...problem.params, path: problem.place, reason: problem.code }) : { ok: true, story: story3 };
}
function nodeAt(story3, id, expected) {
  const node = own(story3.nodes, id);
  if (!node) return opError("node_missing", { node: id });
  if (expected !== void 0 && node.kind !== expected) return opError("node_kind", { node: id, kind: node.kind, expected });
  return { node };
}
function addNode(story3, op) {
  const id = op.id ?? nextNodeId(story3, op.node.kind);
  if (!ID_PATTERN.test(id)) return opError("id_invalid", { id });
  if (hasOwn(story3.nodes, id)) return opError("node_exists", { node: id });
  if (Object.keys(story3.nodes).length >= LIMITS.nodes) return opError("too_many_nodes", { limit: LIMITS.nodes });
  const next = copyStory(story3);
  next.nodes[id] = op.node;
  if (op.clip && Object.keys(op.clip).length) next.studio.clips[id] = op.clip;
  if (op.at) next.studio.layout[id] = op.at;
  return kept(next, [id]);
}
function newOptions(node, items) {
  if (!items.every(isObject)) return invalid("/options", "type");
  if (items.length > LIMITS.options) return opError("options_full", { node, limit: LIMITS.options });
  const used = new Set(items.flatMap((item) => item.id === void 0 ? [] : [item.id]));
  return {
    options: items.map((item) => {
      const id = item.id ?? OPTION_IDS.find((letter) => !used.has(letter));
      used.add(id);
      return { ...item, id, label: item.label ?? "" };
    })
  };
}
function setVariable(story3, id, value) {
  if (!ID_PATTERN.test(id)) return opError("id_invalid", { id });
  const next = copyStory(story3);
  next.variables = withField(story3.variables ?? {}, id, value);
  if (!Object.keys(next.variables).length) delete next.variables;
  return kept(next, Object.keys(story3.nodes));
}
function setStoryField(story3, field, value) {
  if (field.startsWith(VARIABLES)) return setVariable(story3, field.slice(VARIABLES.length), value);
  if (!STORY_FIELDS.includes(field)) return opError("field_unknown", { field, kind: "story" });
  const path = `/${field.replace(".", "/")}`;
  const [part] = field.split(".");
  const next = copyStory(story3);
  if (part === "series") next.series ??= {};
  if (part === "credits") next.credits ??= {};
  return kept(withAt(next, path, value), []);
}
function setField(story3, op) {
  if (op.node === void 0) {
    return op.option === void 0 ? setStoryField(story3, op.field, op.value) : invalid("/option", "not_allowed");
  }
  const found = nodeAt(story3, op.node, op.option === void 0 ? void 0 : "choice");
  if ("error" in found) return found;
  const next = copyStory(story3);
  const { node } = found;
  if (op.option !== void 0) {
    const index = node.options.findIndex((item) => item.id === op.option);
    if (index < 0) return opError("option_missing", { node: op.node, option: op.option });
    if (op.field === "id" || !fieldsOf("option").includes(op.field)) return opError("field_unknown", { field: op.field, kind: "option" });
    next.nodes[op.node] = withAt(node, `/options/${index}/${op.field}`, op.value);
  } else if (node.kind === "scene" && op.field === "captions") setClip(next, op.node, "captions", op.value);
  else if (fieldsOf(node.kind).includes(op.field)) next.nodes[op.node] = withField(node, op.field, op.value);
  else return opError("field_unknown", { field: op.field, kind: node.kind });
  return kept(next, [op.node]);
}
function linkOf(story3, from, option) {
  const found = nodeAt(story3, from);
  if ("error" in found) return found;
  const { node } = found;
  if (node.kind === "ending") return opError("node_kind", { node: from, kind: "ending", expected: "scene|choice|branch" });
  const list = links(node);
  if (option === void 0) return node.kind === "scene" ? list[0] : invalid("/option", "required");
  if (node.kind === "scene") return invalid("/option", "not_allowed");
  return list.find((link) => link.name === option) ?? opError("option_missing", { node: from, option });
}
function unlinked(story3, id) {
  const next = copyStory(story3);
  if (next.start === id) delete next.start;
  for (const [other, node] of Object.entries(next.nodes)) {
    for (const link of links(node)) if (link.to === id) next.nodes[other] = withAt(next.nodes[other], link.path, null);
  }
  return next;
}
function applyChecked(story3, op) {
  if (op.op === "init") {
    if (story3) return opError("story_exists");
    const { series, episode } = op;
    const unknown2 = [
      ...Object.keys(series).flatMap((key) => ["id", "title"].includes(key) ? [] : [pointer("/series", key)]),
      ...Object.keys(episode).flatMap((key) => ["id", "title", "number", "aspect"].includes(key) ? [] : [pointer("/episode", key)])
    ];
    if (unknown2.length) return invalid(unknown2[0], "unknown_key");
    const made = emptyStory(
      { ...series, id: series.id },
      { ...episode, id: episode.id, number: episode.number ?? 1, aspect: episode.aspect ?? "9:16" }
    );
    return kept(made, []);
  }
  if (op.op === "replace") {
    if (op.story === null) return { ok: true, story: null };
    const opened = openStory(op.story);
    return opened.ok ? opened : opError("story_invalid", { issues: opened.findings });
  }
  if (!story3) return opError("story_missing");
  switch (op.op) {
    case "addNode":
      return typeof op.node.kind === "string" ? addNode(story3, op) : invalid("/node/kind", "required");
    case "addScene": {
      const node = { kind: "scene", title: op.title ?? "", text: op.text, next: op.next };
      return addNode(story3, {
        id: op.id,
        node: withoutUndefined(node),
        clip: op.source ? { source: op.source } : void 0,
        at: op.at
      });
    }
    case "addChoice": {
      const built = newOptions(op.id ?? nextNodeId(story3, "choice"), op.options ?? []);
      if ("error" in built) return built;
      const node = {
        kind: "choice",
        title: op.title ?? "",
        prompt: op.prompt,
        timer: op.timer,
        default: op.default,
        options: built.options
      };
      return addNode(story3, { id: op.id, node: withoutUndefined(node), at: op.at });
    }
    case "addEnding": {
      const node = { kind: "ending", title: op.title ?? "", hidden: op.hidden || void 0 };
      return addNode(story3, { id: op.id, node: withoutUndefined(node), at: op.at });
    }
    case "removeNode": {
      if (!hasOwn(story3.nodes, op.id)) return opError("node_missing", { node: op.id });
      const next = unlinked(story3, op.id);
      for (const map of [next.nodes, next.studio.clips, next.studio.layout]) delete map[op.id];
      return { ok: true, story: next };
    }
    case "setField":
      return setField(story3, op);
    case "connect":
    case "disconnect": {
      const link = linkOf(story3, op.from, op.option);
      if ("error" in link) return link;
      if (op.op === "connect" && !hasOwn(story3.nodes, op.to)) return opError("node_missing", { node: op.to });
      if (op.op === "disconnect" && link.to === void 0) {
        return opError("link_missing", op.option === void 0 ? { node: op.from } : { node: op.from, option: op.option });
      }
      const next = copyStory(story3);
      next.nodes[op.from] = withAt(story3.nodes[op.from], link.path, op.op === "connect" ? op.to : null);
      return { ok: true, story: next };
    }
    case "addOption": {
      const found = nodeAt(story3, op.node, "choice");
      if ("error" in found) return found;
      const options = [...found.node.options];
      if (options.length >= LIMITS.options) return opError("options_full", { node: op.node, limit: LIMITS.options });
      const taken = (id2) => options.some((option) => option.id === id2);
      const id = op.option ?? OPTION_IDS.find((letter) => !taken(letter));
      if (taken(id)) return opError("option_exists", { node: op.node, option: id });
      const index = op.index ?? options.length;
      if (index < 0 || index > options.length) return invalid("/index", "range");
      options.splice(index, 0, withoutUndefined({ id, label: op.label ?? "", to: op.to }));
      const next = copyStory(story3);
      next.nodes[op.node] = withField(found.node, "options", options);
      return kept(next, [op.node]);
    }
    case "removeOption": {
      const found = nodeAt(story3, op.node, "choice");
      if ("error" in found) return found;
      const { options } = found.node;
      const left = options.filter((option) => option.id !== op.option);
      if (left.length === options.length) return opError("option_missing", { node: op.node, option: op.option });
      const next = copyStory(story3);
      next.nodes[op.node] = withField(found.node, "options", left);
      return { ok: true, story: next };
    }
    case "setDefault": {
      const found = nodeAt(story3, op.node, "choice");
      if ("error" in found) return found;
      if (op.option !== null && !found.node.options.some((option) => option.id === op.option)) {
        return opError("option_missing", { node: op.node, option: op.option });
      }
      const next = copyStory(story3);
      next.nodes[op.node] = withField(found.node, "default", op.option);
      return { ok: true, story: next };
    }
    case "moveNodes": {
      const next = copyStory(story3);
      for (const [id, point] of Object.entries(op.positions)) {
        if (point === null) delete next.studio.layout[id];
        else if (!hasOwn(story3.nodes, id)) return opError("node_missing", { node: id });
        else next.studio.layout[id] = point;
      }
      return kept(next, Object.keys(op.positions));
    }
    case "setMusic": {
      const next = copyStory(story3);
      next.studio = withField(
        next.studio,
        "music",
        withField(story3.studio.music ?? {}, op.music, op.item === null ? null : { item: op.item })
      );
      if (!Object.keys(next.studio.music).length) delete next.studio.music;
      return kept(next, []);
    }
    case "setCover":
    case "setQuiet": {
      const next = copyStory(story3);
      next.studio = op.op === "setCover" ? withField(next.studio, "cover", op.cover) : withField(next.studio, "quiet", op.items?.length ? op.items : null);
      return kept(next, []);
    }
    case "bindScene":
    case "setCut":
    case "setPictures":
    case "setSounds":
    case "setSubtitle":
    case "setVoice": {
      const found = nodeAt(story3, op.node, op.op === "setPictures" && own(story3.nodes, op.node)?.kind === MESSAGE ? MESSAGE : "scene");
      if ("error" in found) return found;
      const next = copyStory(story3);
      if (op.op === "bindScene") {
        setClip(next, op.node, "source", op.source);
        if (op.aside !== void 0) setClip(next, op.node, "aside", op.aside);
      } else if (op.op === "setCut") setClip(next, op.node, "cut", op.cut);
      else if (op.op === "setPictures") setClip(next, op.node, "pictures", op.pictures?.length ? op.pictures : null);
      else if (op.op === "setSounds") setClip(next, op.node, "sounds", op.sounds?.length ? op.sounds : null);
      else if (op.op === "setVoice") {
        const all = own(story3.studio.clips, op.node)?.voices ?? {};
        const voices = withField(own(all, op.language) ?? {}, op.words, op.item);
        const left = withField(all, op.language, Object.keys(voices).length ? voices : null);
        setClip(next, op.node, "voices", Object.keys(left).length ? left : null);
      } else {
        const files = withField(own(story3.studio.clips, op.node)?.subtitles ?? {}, op.language, op.value);
        setClip(next, op.node, "subtitles", Object.keys(files).length ? files : null);
      }
      return kept(next, [op.node]);
    }
    case "markRouteTested": {
      const next = copyStory(story3);
      if (op.at === null) delete next.studio.playtest.routes[op.route];
      else if (routeSteps(story3, op.route) === null) return opError("route_unknown", { route: op.route });
      else next.studio.playtest.routes[op.route] = op.at;
      return { ok: true, story: next };
    }
  }
}
function withoutUndefined(value) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== void 0));
}
function sameRoute(before, after, key) {
  const [was, is] = [routeSteps(before, key), routeSteps(after, key)];
  if (was === null || is === null) return was === is;
  return deepEqual(was, is) && was.every(
    ({ node }) => deepEqual(before.nodes[node], after.nodes[node]) && deepEqual(own(before.studio.clips, node), own(after.studio.clips, node))
  );
}
function applyParsed(story3, op) {
  const result = applyChecked(story3, op);
  if (!result.ok || op.op === "init" || op.op === "replace" || !story3 || !result.story) return result;
  const { routes } = result.story.studio.playtest;
  if (op.op !== "moveNodes") {
    for (const key of Object.keys(routes)) if (!sameRoute(story3, result.story, key)) delete routes[key];
  }
  return result;
}
function applyOp(story3, op) {
  const parsed = parseOp(op);
  return parsed.ok ? applyParsed(story3, parsed.op) : parsed;
}
function applyOps(story3, ops) {
  let current2 = story3;
  for (let index = 0; index < ops.length; index += 1) {
    const result = applyOp(current2, ops[index]);
    if (!result.ok) return { ok: false, error: { ...result.error, index } };
    current2 = result.story;
  }
  return { ok: true, story: current2 };
}
function changedKeys(before, after) {
  const keys = /* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => !deepEqual(own(before, key), own(after, key)));
}
function undoOptions(node, before, after) {
  const ops = [];
  const has = (list, id) => list.some((option) => option.id === id);
  const left = after.filter((option) => has(before, option.id)).map((option) => option.id);
  const stays = before.filter((option) => has(after, option.id)).map((option) => option.id);
  if (!deepEqual(left, stays)) return [{ op: "setField", node, field: "options", value: cloneJson(before) }];
  for (const { id } of after) if (!has(before, id)) ops.push({ op: "removeOption", node, option: id });
  before.forEach((option, index) => {
    const now = after.find((item) => item.id === option.id);
    if (!now) ops.push({ op: "addOption", node, option: option.id, label: option.label, index });
    for (const field of changedKeys(option, now ?? { id: option.id, label: option.label })) {
      ops.push({ op: "setField", node, option: option.id, field, value: cloneJson(option[field]) ?? null });
    }
  });
  return ops;
}
function undoClip(node, before, after) {
  return changedKeys(before, after).flatMap((field) => {
    if (field === "source" || field === "aside")
      return [{ op: "bindScene", node, source: before.source ?? null, aside: before.aside ?? null }];
    if (field === "captions") return [{ op: "setField", node, field, value: before.captions ?? null }];
    if (field === "cut") return [{ op: "setCut", node, cut: cloneJson(before.cut) ?? null }];
    if (field === "voices") {
      const [was2, is2] = [before.voices ?? {}, after.voices ?? {}];
      return changedKeys(was2, is2).flatMap((language) => {
        const [old, now] = [own(was2, language) ?? {}, own(is2, language) ?? {}];
        return changedKeys(old, now).map((words2) => ({ op: "setVoice", node, language, words: words2, item: own(old, words2) ?? null }));
      });
    }
    if (field === "pictures") return [{ op: "setPictures", node, pictures: cloneJson(before.pictures) ?? null }];
    if (field === "sounds") return [{ op: "setSounds", node, sounds: cloneJson(before.sounds) ?? null }];
    const [was, is] = [before.subtitles ?? {}, after.subtitles ?? {}];
    return changedKeys(was, is).map((language) => ({ op: "setSubtitle", node, language, value: own(was, language) ?? null }));
  });
}
function undoOps(before, after) {
  const whole = [{ op: "replace", story: cloneJson(before) }];
  if (!before || !after) return whole;
  const ops = [];
  let current2 = after;
  const run = (more) => {
    const result = applyOps(current2, more);
    if (!result.ok) return false;
    ops.push(...more);
    current2 = result.story;
    return true;
  };
  const gone = Object.keys(after.nodes).filter((id) => own(before.nodes, id)?.kind !== after.nodes[id].kind);
  if (!run(gone.map((id) => ({ op: "removeNode", id })))) return whole;
  if (!run(undoContent(before, current2))) return whole;
  const marks = before.studio.playtest.routes;
  const changed = changedKeys(marks, current2.studio.playtest.routes).sort(compareText);
  if (!run(changed.map((route) => ({ op: "markRouteTested", route, at: own(marks, route) ?? null })))) return whole;
  return deepEqual(current2, before) ? ops : whole;
}
function undoContent(before, after) {
  const [old, now] = [before.variables ?? {}, after.variables ?? {}];
  const variables = (ids) => ids.map((id) => ({ op: "setField", field: VARIABLES + id, value: cloneJson(own(old, id)) ?? null }));
  const differ = changedKeys(old, now);
  const ops = variables(differ.filter((id) => hasOwn(old, id)));
  for (const [id, node] of Object.entries(before.nodes)) {
    if (hasOwn(after.nodes, id)) continue;
    const clip = own(before.studio.clips, id);
    const at = own(before.studio.layout, id);
    ops.push({ op: "addNode", id, node: cloneJson(node), ...clip && { clip: cloneJson(clip) }, ...at && { at } });
  }
  const read2 = (story3, field) => {
    const [part, key] = field.split(".");
    const value = story3[part];
    return (key === void 0 ? value : value?.[key]) ?? null;
  };
  for (const field of STORY_FIELDS) {
    if (!deepEqual(read2(before, field), read2(after, field))) ops.push({ op: "setField", field, value: cloneJson(read2(before, field)) });
  }
  const [sounds, sound] = [before.studio.music ?? {}, after.studio.music ?? {}];
  for (const music of changedKeys(sounds, sound)) ops.push({ op: "setMusic", music, item: own(sounds, music)?.item ?? null });
  if (!deepEqual(before.studio.cover, after.studio.cover)) ops.push({ op: "setCover", cover: cloneJson(before.studio.cover) ?? null });
  if (!deepEqual(before.studio.quiet, after.studio.quiet)) ops.push({ op: "setQuiet", items: cloneJson(before.studio.quiet) ?? null });
  const both = Object.keys(before.nodes).filter((id) => hasOwn(after.nodes, id));
  for (const id of both) {
    const [was, is] = [before.nodes[id], after.nodes[id]];
    for (const field of changedKeys(was, is)) {
      if (field === "options") ops.push(...undoOptions(id, was.options, is.options));
      else ops.push({ op: "setField", node: id, field, value: cloneJson(own(was, field)) ?? null });
    }
    ops.push(...undoClip(id, own(before.studio.clips, id) ?? {}, own(after.studio.clips, id) ?? {}));
  }
  const moved = changedKeys(before.studio.layout, after.studio.layout).filter((id) => both.includes(id));
  if (moved.length)
    ops.push({ op: "moveNodes", positions: Object.fromEntries(moved.map((id) => [id, own(before.studio.layout, id) ?? null])) });
  ops.push(...variables(differ.filter((id) => !hasOwn(old, id))));
  return ops;
}
function invertOp(story3, op) {
  const result = applyOp(story3, op);
  return result.ok ? { ok: true, ops: undoOps(story3, result.story) } : result;
}

// plugins/story/studio/features/story/core/own.ts
var isFilm = (item) => /\.(?:mp4|mov|webm|m4v)$/i.test(item);
function clipSound(item) {
  const key = short(item.replace(/-from-\d+(?=\.mp4$)/, ""));
  return { voice: `assets/audio/own/voice-${key}.m4a`, noise: `assets/audio/own/sound-${key}.m4a`, first: `assets/image/first-${key}.jpg` };
}
function apartNames(names) {
  const met = /* @__PURE__ */ new Map();
  return names.map((name) => {
    if (names.indexOf(name) === names.lastIndexOf(name)) return name;
    met.set(name, (met.get(name) ?? 0) + 1);
    return `${name} ${met.get(name)}`;
  });
}
var lineAt = (story3, id, line, language = story3.languages.default) => linesOf(textIn2(story3, id, language))[line - 1]?.whole;
var textIn2 = (story3, id, language) => {
  const text2 = story3.nodes[id].text;
  return typeof text2 === "object" ? text2[language] ?? "" : language === story3.languages.default ? pickText(text2, language) : "";
};
var films = (story3, id) => new Map((story3.studio.clips[id]?.pictures ?? []).filter((one) => isFilm(one.item)).map((one) => [one.item, one]));
var tongues = (story3, id) => {
  const text2 = story3.nodes[id].text;
  return typeof text2 === "object" ? Object.keys(text2) : [story3.languages.default];
};
function withClipSounds(story3, ops) {
  const nodes = new Set(
    ops.flatMap((op) => op.op === "setPictures" || op.op === "setField" && op.field === "text" && op.node ? [op.node] : []).filter((id) => story3.nodes[id]?.kind === "scene" && films(story3, id).size)
  );
  if (!nodes.size) return ops;
  const done = applyOps(story3, ops);
  if (!done.ok || !done.story) return ops;
  const next = done.story;
  const more = [];
  for (const id of nodes) {
    if (next.nodes[id]?.kind !== "scene") continue;
    const now = films(next, id);
    let sounds = next.studio.clips[id]?.sounds ?? [];
    for (const [item, was] of films(story3, id)) {
      const { voice, noise } = clipSound(item);
      const is = now.get(item);
      const line = is?.from ?? 1;
      for (const language of tongues(next, id)) {
        const before = lineAt(story3, id, was.from ?? 1, language);
        const after = is && lineAt(next, id, line, language);
        const voices = next.studio.clips[id]?.voices?.[language] ?? {};
        if (before === void 0 || before === after || voices[before] !== voice) continue;
        more.push({ op: "setVoice", node: id, language, words: before, item: null });
        if (after && voices[after] !== voice) more.push({ op: "setVoice", node: id, language, words: after, item: voice });
      }
      if ((was.from ?? 1) !== line || !is)
        sounds = sounds.flatMap(
          ({ from = 1, ...one }) => one.item !== noise ? [{ ...one, ...from > 1 ? { from } : {} }] : is ? [{ ...one, ...line > 1 ? { from: line } : {} }] : []
        );
    }
    if (JSON.stringify(sounds) !== JSON.stringify(next.studio.clips[id]?.sounds ?? []))
      more.push({ op: "setSounds", node: id, sounds: sounds.length ? sounds : null });
  }
  return more.length ? [...ops, ...more] : ops;
}

// plugins/story/studio/features/story/core/layout.ts
var LAYOUT_DEFAULTS = {
  columnWidth: 320,
  rowHeight: 200,
  nodeWidth: 280,
  nodeHeight: 160
};
function layers(story3) {
  const ids = Object.keys(story3.nodes).sort(compareText);
  const rank = /* @__PURE__ */ new Map();
  const finished = [];
  const dagEdges = /* @__PURE__ */ new Map();
  const onStack = /* @__PURE__ */ new Set();
  const walk = (root) => {
    const frames = [];
    const enter = (id) => {
      rank.set(id, rank.size);
      onStack.add(id);
      dagEdges.set(id, []);
      frames.push({ id, next: successors(story3, id), at: 0 });
    };
    enter(root);
    while (frames.length) {
      const frame = frames[frames.length - 1];
      if (frame.at < frame.next.length) {
        const next = frame.next[frame.at];
        frame.at += 1;
        if (onStack.has(next)) continue;
        dagEdges.get(frame.id).push({ next, after: rank.size - 0.5 });
        if (!rank.has(next)) enter(next);
        continue;
      }
      frames.pop();
      onStack.delete(frame.id);
      finished.push(frame.id);
    }
  };
  if (story3.start !== void 0 && hasOwn(story3.nodes, story3.start)) walk(story3.start);
  for (const id of ids) if (!rank.has(id)) walk(id);
  const column = /* @__PURE__ */ new Map();
  for (const id of finished.slice().reverse()) {
    const current2 = column.get(id) ?? 0;
    column.set(id, current2);
    for (const { next } of dagEdges.get(id) ?? []) column.set(next, Math.max(column.get(next) ?? 0, current2 + 1));
  }
  const byColumn = [];
  for (const id of ids) (byColumn[column.get(id)] ??= []).push({ id, at: rank.get(id) });
  for (const [id, ways] of dagEdges)
    for (const { next, after } of ways)
      for (let between = column.get(id) + 1; between < column.get(next); between += 1)
        if (!byColumn[between].some((one) => one.id === null)) byColumn[between].push({ id: null, at: after });
  return byColumn.map((list) => list.sort((a, b) => a.at - b.at).map((one) => one.id));
}
function autoLayout(story3, options = {}) {
  const columnWidth = options.columnWidth ?? LAYOUT_DEFAULTS.columnWidth;
  const rowHeight = options.rowHeight ?? LAYOUT_DEFAULTS.rowHeight;
  const origin = options.origin ?? { x: 0, y: 0 };
  const positions = {};
  layers(story3).forEach(
    (list, index) => list.forEach((id, row) => {
      if (id !== null) positions[id] = { x: origin.x + index * columnWidth, y: origin.y + row * rowHeight };
    })
  );
  return positions;
}
function resolveLayout(story3, options = {}) {
  const rowHeight = options.rowHeight ?? LAYOUT_DEFAULTS.rowHeight;
  const width3 = options.nodeWidth ?? LAYOUT_DEFAULTS.nodeWidth;
  const height = options.nodeHeight ?? LAYOUT_DEFAULTS.nodeHeight;
  const positions = {};
  const placed = [];
  const missing = [];
  for (const id of Object.keys(story3.nodes).sort(compareText)) {
    const stored = own(story3.studio.layout, id);
    if (stored) {
      positions[id] = { x: stored.x, y: stored.y };
      placed.push(stored);
    } else missing.push(id);
  }
  if (!missing.length) return positions;
  const auto = autoLayout(story3, options);
  missing.sort((a, b) => auto[a].x - auto[b].x || auto[a].y - auto[b].y || compareText(a, b));
  const overlaps = (point) => placed.some((other) => Math.abs(other.x - point.x) < width3 && Math.abs(other.y - point.y) < height);
  for (const id of missing) {
    const point = { ...auto[id] };
    while (overlaps(point)) point.y += rowHeight;
    positions[id] = point;
    placed.push(point);
  }
  return positions;
}

// plugins/story/studio/i18n/messages/en-US/story.ts
var story = {
  "story.finding.shape_format": 'This is not an interactive story of format version 1: `format` must be "interactive-story" and `formatVersion` 1.',
  "story.finding.shape_type": "`{field}` has the wrong type; it must be: {expected}.",
  "story.finding.shape_encoding": "This text contains a broken character that cannot be saved.",
  "story.finding.shape_size": "The manifest is {bytes} bytes; at most {limit} are allowed.",
  "story.finding.shape_depth": "Something here lies more than {limit} levels deep.",
  "story.finding.shape_required": "`{field}` is missing.",
  "story.finding.shape_unknown_field": "The format has no field `{field}` here; players ignore it.",
  "story.finding.shape_value": "`{field}` must be one of: {allowed}.",
  "story.finding.shape_limit": "`{field}` holds {count} entries; at most {limit} are allowed.",
  "story.finding.shape_id": "“{id}” is not a valid id: start with a small letter, then small letters, digits or _, 32 characters at most.",
  "story.finding.shape_story_id": "“{id}” is not a valid story id: 4 to 64 small letters and digits.",
  "story.finding.shape_own_parent": "This is the `storyId` of a story it was made from (`parents`). A story of its own needs one of its own: take this one out, and packing makes another.",
  "story.finding.shape_language": "“{language}” is not a language code (examples: en, zh-CN, pt-BR).",
  "story.finding.shape_url": "This has to be an address that begins with https:// (at most {limit} characters).",
  "story.finding.shape_text_default": "This text is missing in the default language ({language}).",
  "story.finding.shape_text_length": "This text has {length} characters; at most {limit} are allowed here.",
  "story.finding.shape_range": "`min` ≤ `initial` ≤ `max` must hold, with `min` and `max` at most {limit} apart.",
  "story.finding.shape_enum": "An enum needs 2 to {limit} different values, and `initial` must be one of them.",
  "story.finding.shape_start": "The story starts with an ending.",
  "story.finding.shape_kind": "There is no node kind “{kind}”: use scene, choice, branch or ending; an extension has a dot in its name.",
  "story.finding.shape_link_missing": "This leads nowhere yet: `{field}` must name the next node.",
  "story.finding.shape_link_unknown": "This leads to “{to}”, which does not exist.",
  "story.finding.shape_options": "A choice has 1 to {limit} options; this one has {count}.",
  "story.finding.shape_option_place": "`place` is the middle of the button on the picture: two numbers from 0 to 1, from the left and from the top.",
  "story.finding.shape_reserved_id": "“{id}” is a word of the format and cannot be a name here.",
  "story.finding.shape_duplicate_id": "Two options of this choice have the id “{id}”.",
  "story.finding.shape_timer": "The timer must be a whole number of seconds from {min} to {max}; leave it out to wait for the viewer.",
  "story.finding.shape_timer_path": "With a timer, a choice needs either a `default` option or a `timeout` path, not both; without a timer it has no `timeout`.",
  "story.finding.shape_default": "“{default}” cannot be the default: it must be an option of this choice without a condition.",
  "story.finding.shape_condition": "This is not a condition: write exactly one of all, any, not, visited, picked, or var with either `value` or `other`; lists may not be empty.",
  "story.finding.shape_condition_size": "This condition is too large: at most {levels} levels and {parts} parts.",
  "story.finding.shape_operator": "“{operator}” only works with int variables; “{variable}” is not one.",
  "story.finding.shape_compare": "“{variable}” and “{other}” cannot be compared: they need the same type and the same values.",
  "story.finding.shape_unknown_variable": "There is no variable “{variable}”.",
  "story.finding.shape_unknown_pick": "“{pick}” is not an option, a time-out or an outcome of this story.",
  "story.finding.shape_variable_value": "This value does not fit the variable “{variable}”.",
  "story.finding.shape_change": "A change is either `set` with `to`, or `add` with `by`.",
  "story.finding.shape_outcomes": "An extension node needs at least one outcome.",
  "story.finding.shape_unknown_outcome": "“{outcome}” is not one of the outcomes of this node.",
  "story.finding.shape_config": "This does not follow the rules of {kind}.",
  "story.finding.shape_message_place": "A character's message comes after an ending; put this node behind one with `after`.",
  "story.finding.shape_setback": "A setback sends the viewer back to the choice, so it cannot have “{field}”.",
  "story.finding.shape_next": "`next` names the episode that goes on from this ending, so the ending needs `continues`.",
  "story.finding.shape_after_kind": "A {kind} cannot come after an ending; only branches and extension nodes can.",
  "story.finding.shape_after_entry": "“{to}” belongs to what runs after an ending; nothing else may lead there.",
  "story.finding.shape_place": "“{path}” is in the wrong place: a file like this lies in {folder} and ends in {endings}.",
  "story.finding.shape_path": "“{path}” is not a valid file name in a package.",
  "story.finding.shape_path_twice": "“{path}” is listed twice (upper and lower case count as the same).",
  "story.finding.shape_file_missing": "“{path}” is used but not listed in `files`.",
  "story.finding.shape_file_size": "“{path}” is too large: at most {limit} bytes.",
  "story.finding.shape_hash": "`sha256` must be 64 small hexadecimal digits.",
  "story.finding.shape_seconds": "This is no length: more than 0 seconds, at most 600 for `stays`, and the shortest path before the longest.",
  "story.finding.shape_picture_scene": "Pictures belong to a scene, or to a message as the face of who writes it; “{id}” is neither.",
  "story.finding.shape_picture_from": "The first picture comes with the beginning of line 1, and each one after it later: with a later line (`from`), or later in the same line (`at`, the share of the line that is over by then, 0 to 1).",
  "story.finding.shape_sound_scene": "Sounds belong to a scene, and “{id}” is none.",
  "story.finding.shape_sound_from": "A sound comes with a line, counted from 1 (`from`), or a share of that line later (`at`, 0 to 1).",
  "story.finding.shape_voice_scene": "Voices belong to the lines of a scene, and “{id}” is none.",
  "story.finding.shape_voice_lines": "There are {voices} voices for {language}, but the text has {lines} lines in it: one entry for each line, null where nobody speaks.",
  "story.finding.dead_end": "From here no ending can be reached any more.",
  "story.finding.dead_end_fallback": "In a player without this extension, no ending can be reached from here.",
  "story.finding.never_ends": "A viewer who does nothing stays in this loop for ever.",
  "story.finding.instant_loop": "The story loops here without showing anything.",
  "story.finding.no_option": "A viewer can get here with nothing to choose: add an option without a condition.",
  "story.finding.never_shown": "No viewer ever gets here.",
  "story.finding.never_available": "No viewer can ever take this option.",
  "story.finding.never_taken": "Case {number} of this branch is never the one chosen.",
  "story.finding.ending_unreachable": "No viewer ever reaches this ending.",
  "story.finding.always_skipped": "This choice is never shown: there is always only one option, and a timer.",
  "story.finding.after_only": "“{name}” goes on to the next episode, but only what comes after an ending changes it. Whoever does not open that hands on the value from before.",
  "story.finding.setback_by_default": "This is what happens when nobody picks, and it ends in a dead end before the next choice: whoever only watches is stopped here.",
  "story.finding.setback_only": "A viewer can come here with only dead ends ahead, and then going back to the last choice does not help.",
  "story.finding.same_either_way": "Every option leads to the same, and nothing asks for the pick later.",
  "story.finding.caption_none": "Somebody speaks in this video, and it has no captions.",
  "story.finding.caption_gap": "Captions in {language} are missing here; other scenes have them.",
  "story.finding.picture_unused": "This picture never comes: it waits for line {from}, and the text has {lines} in {language}.",
  "story.finding.sound_unused": "This sound is never heard: it waits for line {from}, and the text has {lines} in {language}.",
  "story.finding.music_missing": "There is no sound for the music “{music}”; it stays silent there.",
  "story.finding.text_gap": "{count} texts are not in “{language}”, the first of them here; viewers who read that language see the original.",
  "story.finding.speaker_unknown": "“{name}” looks like somebody who speaks, but the line is read as nobody's. If somebody says it, `people` has to name them; if nobody does, set what follows the colon in quotation marks.",
  "story.finding.notes_closed": "`notes` hold the truth behind the story, and `credits.remix` does not say that others may write on in it. Packing leaves them out.",
  "story.finding.not_fully_checked": "The story has more than {limit} situations; the check stopped there.",
  "story.finding.label_empty": "This option has no text yet.",
  "story.finding.name_doubtful": "“{name}” speaks only this once: is it a person, or a sentence? A sentence ends with a full stop, not with a colon.",
  "story.finding.scene_no_clip": "This scene has no video.",
  "story.finding.scene_stale": "This scene changed after its video was made; render it again.",
  "story.finding.clip_aspect": "The video is {width}×{height}, but the episode is {aspect}.",
  "story.finding.picture_missing": "Picture {number} of this scene is no longer on the canvas.",
  "story.finding.picture_long": "Moving picture {number} of this scene lasts {seconds} s, but is on screen for {shown} s only: most of it is never seen.",
  "story.finding.sound_missing": "Sound {number} of this scene is no longer on the canvas; it stays silent there.",
  "story.finding.voice_missing": "The voice of “{words}” is no longer on the canvas; the line is read without it.",
  "story.finding.voice_none": "Nobody says “{words}” yet: this line is new or was changed, and the other lines here have voices.",
  "story.finding.route_untested": "The path {route} has not been played to its ending since it last changed."
};

// plugins/story/studio/i18n/messages/zh-CN/story.ts
var story2 = {
  "story.finding.shape_format": '文件不是第 1 版互动故事格式：format 应为 "interactive-story"，formatVersion 应为 1。',
  "story.finding.shape_type": "`{field}` 类型错误，应为：{expected}。",
  "story.finding.shape_encoding": "此段文字包含无法保存的损坏字符。",
  "story.finding.shape_size": "清单文件为 {bytes} 字节，上限 {limit}。",
  "story.finding.shape_depth": "嵌套超过 {limit} 层。",
  "story.finding.shape_required": "缺少 `{field}`。",
  "story.finding.shape_unknown_field": "格式中此位置没有 `{field}`，播放器会忽略它。",
  "story.finding.shape_value": "`{field}` 只能为：{allowed}。",
  "story.finding.shape_limit": "`{field}` 有 {count} 项，最多 {limit} 项。",
  "story.finding.shape_id": "“{id}” 不是有效标识：须以小写字母开头，仅含小写字母、数字和 _，最多 32 个字符。",
  "story.finding.shape_story_id": "“{id}” 不是有效的故事标识：须为 4 到 64 个小写字母或数字。",
  "story.finding.shape_own_parent": "此 `storyId` 属于原作（见 `parents`）。改编的故事须有自己的标识：删除此行，打包时将自动生成。",
  "story.finding.shape_language": "“{language}” 不是语言代码（例如 en、zh-CN、pt-BR）。",
  "story.finding.shape_url": "须为以 https:// 开头的网址（最多 {limit} 个字符）。",
  "story.finding.shape_text_default": "此段文字缺少默认语言（{language}）版本。",
  "story.finding.shape_text_length": "此段文字有 {length} 个字符，上限 {limit} 个。",
  "story.finding.shape_range": "须满足 min ≤ initial ≤ max，且 min 与 max 最多相差 {limit}。",
  "story.finding.shape_enum": "enum 变量须有 2 到 {limit} 个不同的值，initial 须为其中之一。",
  "story.finding.shape_start": "故事的开头是结局。",
  "story.finding.shape_kind": "没有 “{kind}” 类型的节点：可使用 scene、choice、branch、ending；扩展玩法的名称中含一个点。",
  "story.finding.shape_link_missing": "未连接下一个节点（{field}）。",
  "story.finding.shape_link_unknown": "此处指向 “{to}”，但该节点不存在。",
  "story.finding.shape_options": "一个选择须有 1 到 {limit} 个选项，此处有 {count} 个。",
  "story.finding.shape_option_place": "place 为按钮中心在画面上的位置：两个 0 到 1 的数，依次为距左侧和距顶部的比例。",
  "story.finding.shape_reserved_id": "“{id}” 是格式的保留词，不能用作名称。",
  "story.finding.shape_duplicate_id": "此选择中有两个选项的标识均为 “{id}”。",
  "story.finding.shape_timer": "倒计时须为 {min} 到 {max} 的整数秒；如不限时，请省略。",
  "story.finding.shape_timer_path": "有倒计时的选择须设置默认选项 default 或超时去向 timeout，且只能设置一个；没有倒计时则不能设置 timeout。",
  "story.finding.shape_default": "“{default}” 不能作为默认选项：默认选项须为此选择中不带条件的选项。",
  "story.finding.shape_condition": "条件无效：只能使用 all、any、not、visited、picked 之一，或 var 加 value 或 other；列表不能为空。",
  "story.finding.shape_condition_size": "条件过大：最多 {levels} 层、{parts} 个部分。",
  "story.finding.shape_operator": "“{operator}” 仅适用于 int 变量，“{variable}” 不是 int 变量。",
  "story.finding.shape_compare": "“{variable}” 与 “{other}” 无法比较：类型和可选值须一致。",
  "story.finding.shape_unknown_variable": "变量 “{variable}” 不存在。",
  "story.finding.shape_unknown_pick": "“{pick}” 不是此故事中的选项、超时或结果。",
  "story.finding.shape_variable_value": "该值不适用于变量 “{variable}”。",
  "story.finding.shape_change": "一项变化须为 set 加 to，或 add 加 by。",
  "story.finding.shape_outcomes": "扩展玩法须至少有一个结果。",
  "story.finding.shape_unknown_outcome": "“{outcome}” 不是此节点的结果。",
  "story.finding.shape_config": "不符合 {kind} 的规则。",
  "story.finding.shape_message_place": "角色发来的消息须位于结局之后：使用结局的 after 连接到此处。",
  "story.finding.shape_setback": "此处为死路，观众将返回上一个选择，因此不能包含 “{field}”。",
  "story.finding.shape_next": "next 指定此结局之后的下一集，因此该结局须有 continues。",
  "story.finding.shape_after_kind": "结局之后不能连接 {kind}，只能连接 branch 和扩展玩法。",
  "story.finding.shape_after_entry": "“{to}” 仅在结局之后运行，其他位置不能连接到它。",
  "story.finding.shape_place": "“{path}” 位置错误：此类文件须位于 {folder}，且以 {endings} 结尾。",
  "story.finding.shape_path": "“{path}” 不是包内有效的文件名。",
  "story.finding.shape_path_twice": "“{path}” 重复列出（不区分大小写）。",
  "story.finding.shape_file_missing": "使用了 “{path}”，但未在 files 中列出。",
  "story.finding.shape_file_size": "“{path}” 过大，上限 {limit} 字节。",
  "story.finding.shape_hash": "sha256 须为 64 位小写十六进制数字。",
  "story.finding.shape_seconds": "长度无效：须大于 0 秒，`stays` 最多 600，最短路线须写在最长路线之前。",
  "story.finding.shape_picture_scene": "图片只能用于场景，或作为角色消息的头像；“{id}” 两者都不是。",
  "story.finding.shape_picture_from": "第一张图片从第 1 行开始显示，后续图片须依次更晚：从更靠后的行（from）开始，或在同一行中更晚（at，此行朗读进度，0 到 1）。",
  "story.finding.shape_sound_scene": "音效只能用于场景，“{id}” 不是场景。",
  "story.finding.shape_sound_from": "音效从指定行开始（from，从 1 计数），也可在该行朗读到一定进度时（at，0 到 1）播放。",
  "story.finding.shape_voice_scene": "配音只能用于场景的台词，“{id}” 不是场景。",
  "story.finding.shape_voice_lines": "{language} 有 {voices} 条配音，但文字有 {lines} 行：每行对应一项，无人说话处填写 null。",
  "story.finding.dead_end": "由此处无法到达任何结局。",
  "story.finding.dead_end_fallback": "播放器不支持此扩展玩法时，由此处无法到达任何结局。",
  "story.finding.never_ends": "观众不做选择时，故事会在此处无限循环。",
  "story.finding.instant_loop": "故事会在此处循环，且没有任何画面。",
  "story.finding.no_option": "观众到达此处时可能没有可选选项：请添加一个不带条件的选项。",
  "story.finding.never_shown": "观众无法到达此处。",
  "story.finding.never_available": "此选项永远不可选。",
  "story.finding.never_taken": "此分支的第 {number} 种情况永远不会触发。",
  "story.finding.ending_unreachable": "观众无法到达此结局。",
  "story.finding.always_skipped": "此选择不会出现：始终只有一个可选选项，且有倒计时。",
  "story.finding.after_only": "“{name}” 会带入下一集，但仅在结局之后的部分修改。未打开该部分的观众，带入的是原值。",
  "story.finding.setback_by_default": "观众未选择时将进入此路线，但它在下一个选择之前就到达死路：只看不选的观众将停在此处。",
  "story.finding.setback_only": "观众到达此处时，前方可能只有死路，返回上一个选择也无法继续。",
  "story.finding.same_either_way": "各选项的后续内容相同，且后文未再使用此选择。",
  "story.finding.caption_none": "此视频中有人说话，但没有字幕。",
  "story.finding.caption_gap": "此处缺少 {language} 字幕，其他场景已有。",
  "story.finding.picture_unused": "此图片不会显示：它从第 {from} 行开始，而 {language} 的文字只有 {lines} 行。",
  "story.finding.sound_unused": "此音效不会播放：它从第 {from} 行开始，而 {language} 的文字只有 {lines} 行。",
  "story.finding.music_missing": "音乐 “{music}” 未生成，该处为静音。",
  "story.finding.text_gap": "{count} 处文字缺少 {language} 版本，此处为第一处；使用该语言的观众将看到原文。",
  "story.finding.speaker_unknown": "“{name}”可能是说话的人物，但此行未归属任何人。如为人物台词，请将名字写入 `people`；否则请为冒号后的文字加引号。",
  "story.finding.notes_closed": "`notes` 包含故事真相，而 `credits.remix` 未允许他人续写。打包时不会包含它。",
  "story.finding.not_fully_checked": "故事的情况超过 {limit} 种，检查在此停止。",
  "story.finding.label_empty": "此选项未填写文字。",
  "story.finding.name_doubtful": "“{name}”仅出现一次：是人物还是普通句子？普通句子请以句号结尾，不用冒号。",
  "story.finding.scene_no_clip": "此场景缺少视频。",
  "story.finding.scene_stale": "此场景在合成视频后已修改，需要重新合成。",
  "story.finding.clip_aspect": "视频为 {width}×{height}，本集为 {aspect}。",
  "story.finding.picture_missing": "此场景的第 {number} 张图片已不在画布上。",
  "story.finding.picture_long": "本场第 {number} 张动态图片时长 {seconds} 秒，仅显示 {shown} 秒，大部分内容不会显示。",
  "story.finding.sound_missing": "此场景的第 {number} 个音效已不在画布上，将不会播放。",
  "story.finding.voice_missing": "“{words}” 的配音已不在画布上，此行将没有声音。",
  "story.finding.voice_none": "“{words}” 未配音：此句为新增或已修改，本场其他台词均已配音。",
  "story.finding.route_untested": "路线 {route} 修改后尚未试玩至结局。"
};

// plugins/story/studio/features/story/core/playback.ts
var PLAYBACK_EPSILON = 1e-6;
var EPS = PLAYBACK_EPSILON;
var FORCED_WAIT_SECONDS = 3;
var WORDS_GO_SECONDS = 0.4;
var TRAVEL_LIMIT = 1e4;
var PLAYED_EXTENSIONS = { [MESSAGE]: 1 };
function emit(d, event) {
  d.effects.push({ type: "emit", event });
}
function say(d, text2) {
  return pickText(text2, d.story.languages.default, d.options.language);
}
function clipOf(d, id) {
  const clip = own(d.clips, id);
  return clip && isFiniteNumber(clip.seconds) && clip.seconds > 0 ? { seconds: clip.seconds, ...clip.url ? { url: clip.url } : {} } : null;
}
function handedOut(d) {
  const out = {};
  for (const [id, variable] of Object.entries(d.story.variables ?? {})) {
    if (variable.carry === "out" || variable.carry === "both") out[id] = d.rules.values[id];
  }
  return out;
}
function picturesOf(d, id) {
  const pictures = own(d.options.pictures ?? {}, id);
  return pictures?.length ? pictures : null;
}
function lastIndex(log, passes) {
  let index = log.length - 1;
  while (index >= 0 && !passes(log[index])) index -= 1;
  return index;
}
function lastEntry(d, passes) {
  return d.log[lastIndex(d.log, passes)];
}
function current(d) {
  return lastEntry(d, (entry) => !entry.done && entry.node === d.node);
}
function amend(d, entry, fields) {
  const index = entry ? d.log.lastIndexOf(entry) : -1;
  if (index >= 0) d.log = d.log.map((item, at) => at === index ? { ...item, ...fields } : item);
}
function record(d, entry) {
  d.log = [...d.log, { done: true, seconds: 0, skipped: false, partial: false, ...entry }];
  d.structural = true;
}
function pass(d, stop, skipped = false) {
  for (const step of stop.node === null ? stop.steps : stop.steps.slice(0, -1)) {
    if (step.kind === "node") {
      if (!skipped) emit(d, { name: "node", id: step.node });
    } else if (step.kind === "case") record(d, { node: step.node, kind: "branch", case: step.case, skipped });
    else {
      record(d, { node: step.node, kind: "choice", option: step.option, by: "only", skipped });
      if (!skipped) emit(d, { name: "pick", choice: step.node, option: step.option, by: "only", ms: 0 });
    }
  }
}
function fail(d, code, node) {
  d.phase = "error";
  d.error = { code, node, findings: [] };
  d.open = null;
  d.structural = true;
  d.effects.push({ type: "stop" });
  emit(d, { name: "error", code });
}
function arrive(d, ahead, at = 0, picture = "cut") {
  const { stop } = ahead;
  d.rules = ahead.state;
  d.ahead = null;
  d.structural = true;
  if (stop.problem?.code === "no_link") return fail(d, "shape_link_missing", stop.steps.at(-1)?.node ?? d.node);
  if (stop.problem) return fail(d, stop.problem.code, stop.problem.node);
  const id = stop.node;
  const node = d.story.nodes[id];
  d.node = id;
  d.position = 0;
  d.open = null;
  emit(d, { name: "node", id });
  if (node.kind === "scene") return startScene(d, id, node, at, ahead.before);
  if (picture === "last") showLastScene(d);
  if (node.kind === "choice") return openChoice(d, id, stop.options, null);
  if (node.kind === "ending") return end(d, id, node, ahead.before);
  startExtension(d, id, node);
}
function show(d, id, node, clip, from, loop = false) {
  d.token += 1;
  const text2 = say(d, isExtension(node) ? node.fallback.text : node.kind === "scene" ? node.text : void 0);
  const pictures = !clip && node.kind === "scene" ? picturesOf(d, id) : null;
  d.screen = {
    node: id,
    kind: clip ? "clip" : pictures ? "pictures" : "card",
    ...clip?.url ? { url: clip.url } : {},
    seconds: clip?.seconds ?? 0,
    token: d.token,
    held: false,
    title: isExtension(node) ? "" : say(d, node.title),
    text: text2,
    lines: pictures ? linesOf(text2, namesIn(d.story)) : [],
    line: 0,
    picture: null,
    voice: null
  };
  if (pictures) turnTo(d, pictures, from);
  else d.goesOnIn = untilRead(d);
  if (clip) d.effects.push({ type: "play", node: id, ...clip.url ? { url: clip.url } : {}, from, token: d.token, loop });
  else d.effects.push({ type: "card", node: id, token: d.token });
}
function turnTo(d, pictures, line) {
  const screen = d.screen;
  const at = Math.max(0, Math.min(Math.floor(line), screen.lines.length - 1));
  const again = at < screen.line && (pictures[pictureAt(pictures, at)].from ?? 1) === at + 1;
  d.lineSeconds = 0;
  d.lineShare = 0;
  const { text: text2 } = d.story.nodes[screen.node];
  const voices = own(own(d.options.voices ?? {}, screen.node) ?? {}, pickLanguage(text2, d.story.languages.default, d.options.language));
  d.screen = { ...screen, line: at, picture: behind(d, pictures, at, 0, again), voice: voices?.[at] ?? null };
  d.goesOnIn = d.screen.voice === null ? untilRead(d) : null;
  soundsBetween(d, -1, 0);
}
function behind(d, pictures, line, share, again = false) {
  const place = pictureAt(pictures, line, share + EPS);
  const { picture } = d.screen;
  if (picture && place === d.place && !again) return picture;
  const { url, video, alt, dissolve = false } = pictures[place];
  d.place = place;
  if (video) d.turns += 1;
  return { url, alt: say(d, alt), dissolve, ...video && { video, turn: d.turns } };
}
function soundsBetween(d, before, now) {
  const { node, line } = d.screen;
  for (const { url, from = 1, at = 0, loop } of own(d.options.sounds ?? {}, node) ?? []) {
    if (!loop && from === line + 1 && at > before + EPS && at <= now + EPS) d.effects.push({ type: "sound", url });
  }
}
function onLine(d, dt, heard) {
  const { screen } = d;
  const pictures = screen?.kind === "pictures" ? picturesOf(d, screen.node) : null;
  if (!screen || !pictures) return;
  d.lineSeconds += dt;
  const line = screen.lines[screen.line];
  const share = screen.voice ? heard ?? 0 : d.lineSeconds / readingSeconds(line ? line.name + line.words : "");
  const before = d.lineShare;
  d.lineShare = Math.max(before, Math.min(1, share));
  if (d.lineShare === before) return;
  soundsBetween(d, before, d.lineShare);
  const picture = behind(d, pictures, screen.line, d.lineShare);
  if (picture !== screen.picture) d.screen = { ...screen, picture };
}
function untilRead(d) {
  const { screen } = d;
  if (!screen || screen.kind === "clip") return null;
  const line = screen.lines[screen.line];
  if (!d.auto && !(screen.kind === "pictures" && line && isSeen(line.words))) return null;
  return Math.max(
    filmLeft(d),
    screen.kind === "card" ? cardSeconds(`${screen.title}${screen.text}`) : readingSeconds(line ? `${line.name}${line.words}` : "")
  );
}
function filmLeft(d, whole) {
  const { screen } = d;
  const pictures = screen?.kind === "pictures" ? picturesOf(d, screen.node) : null;
  if (!screen || !pictures) return 0;
  const line = screen.lines[screen.line];
  const ends = pictures.flatMap(
    ({ from = 1, at = 0, stays }) => stays && from === screen.line + 1 ? [stays + at * (whole ?? readingSeconds(line ? line.name + line.words : ""))] : []
  );
  return ends.length ? Math.max(0, Math.max(...ends) - d.lineSeconds) : 0;
}
function startScene(d, id, node, at, before) {
  const clip = clipOf(d, id);
  d.ahead = look(d.story, d.rules, node.next);
  d.phase = clip ? "scene" : "card";
  d.length = clip?.seconds ?? 0;
  d.mediaOver = false;
  d.position = clip ? Math.max(0, Math.min(at, d.length)) : 0;
  record(d, { node: id, kind: "scene", done: false, seconds: d.position, partial: d.position > EPS, before });
  show(d, id, node, clip, clip ? d.position : at);
  if (clip) sceneTime(d, d.position);
}
function turn(d, by2) {
  const { screen } = d;
  const pictures = screen?.kind === "pictures" ? picturesOf(d, screen.node) : null;
  if (screen && pictures && screen.lines[screen.line + by2]) turnTo(d, pictures, screen.line + by2);
  else if (by2 === 1) endScene(d);
  else return false;
  return true;
}
function runs(d, node) {
  return d.options.extensions?.[node.kind] === node.version;
}
function startExtension(d, id, node) {
  record(d, { node: id, kind: "extension", done: false });
  if (runs(d, node)) {
    d.phase = "extension";
    return void d.effects.push({ type: "stop" });
  }
  const clip = clipOf(d, id);
  d.phase = clip ? "scene" : "card";
  d.length = clip?.seconds ?? 0;
  d.mediaOver = false;
  show(d, id, node, clip, 0);
}
function showLastScene(d) {
  const last = lastEntry(d, (entry) => entry.kind === "scene");
  if (!last) {
    d.screen = null;
    return void d.effects.push({ type: "clear" });
  }
  const clip = clipOf(d, last.node);
  const before = [...d.effects];
  show(d, last.node, d.story.nodes[last.node], clip, clip ? 0 : Infinity);
  d.effects = [...before, ...d.effects.slice(before.length).filter(({ type }) => type !== "sound")];
  const pictures = d.screen.kind === "pictures" ? picturesOf(d, last.node) : null;
  d.screen = { ...d.screen, held: true, ...pictures ? { picture: behind(d, pictures, d.screen.line, 1) } : {} };
  if (clip)
    d.effects.splice(-1, 1, { type: "still", node: last.node, ...clip.url ? { url: clip.url } : {}, at: clip.seconds, token: d.token });
}
function openChoice(d, id, options, openAt) {
  d.open = { id, options, used: 0, openAt: openAt ?? 0 };
  d.structural = true;
  record(d, { node: id, kind: "choice", done: false });
  emit(d, { name: "choice", id });
  if (openAt === null) holdChoice(d);
}
function holdChoice(d) {
  const { id } = d.open;
  d.phase = "choice";
  d.node = id;
  d.structural = true;
  const loop = clipOf(d, id);
  if (loop) return show(d, id, d.story.nodes[id], loop, 0, true);
  if (d.screen) d.screen = { ...d.screen, held: true };
  d.effects.push({ type: "stop" });
}
function play(d, seconds2) {
  d.played += Math.max(0, Math.min(seconds2, d.length) - d.position);
  sceneTime(d, seconds2);
}
function sceneTime(d, seconds2) {
  d.position = Math.min(seconds2, d.length);
  const id = d.node;
  const stop = d.ahead?.stop;
  if (stop?.problem?.code === "no_option" && d.position >= opensAt(d.story, id, d.length, stop.problem.node) - EPS) return endScene(d);
  if (!d.open && stop?.node && d.story.nodes[stop.node].kind === "choice") {
    const openAt = opensAt(d.story, id, d.length, stop.node);
    if (openAt < d.length - EPS && d.position >= openAt - EPS) {
      d.rules = d.ahead.state;
      pass(d, stop);
      emit(d, { name: "node", id: stop.node });
      openChoice(d, stop.node, stop.options, openAt);
    }
  }
  if (d.open) {
    d.open = { ...d.open, used: Math.max(0, d.position - d.open.openAt) };
    if (d.open.used >= waits(d) - EPS) return timeUp(d);
  }
  if (d.position >= d.length - EPS) endScene(d);
}
function endScene(d) {
  const id = d.node;
  const entry = current(d);
  amend(d, entry, { done: true, seconds: d.position });
  d.structural = true;
  const pictures = d.screen?.kind === "pictures" ? picturesOf(d, id) : null;
  if (pictures) d.screen = { ...d.screen, picture: behind(d, pictures, d.screen.line, 1) };
  if (entry?.kind === "extension") return outcome(d, id, d.story.nodes[id].fallback.outcome, true);
  if (d.open) return holdChoice(d);
  const ahead = d.ahead;
  pass(d, ahead.stop);
  arrive(d, ahead);
}
function waits(d) {
  const node = d.story.nodes[d.open.id];
  return hasTimer(node) ? node.timer : forcedPick(d) === null ? Infinity : FORCED_WAIT_SECONDS;
}
function forcedPick(d) {
  if (!d.forcedPicks || !d.open) return null;
  const taken = shownPicks(d.log);
  if (taken.some((pick2, index) => pick2 !== d.forcedPicks[index])) return null;
  const pick = d.forcedPicks[taken.length];
  const node = d.story.nodes[d.open.id];
  const possible = pick === TIMEOUT ? node.timeout !== void 0 : d.open.options.some((item) => !item.locked && item.option.id === pick);
  return possible ? pick : null;
}
function atTimeUp(d) {
  const node = d.story.nodes[d.open.id];
  return forcedPick(d) ?? (hasTimer(node) ? node.default ?? TIMEOUT : null);
}
function timeUp(d) {
  const forced = forcedPick(d) !== null;
  resolve(d, atTimeUp(d), forced ? "forced" : "time");
}
function resolve(d, option, by2) {
  const { id, used } = d.open;
  emit(d, { name: "pick", choice: id, option, by: by2 === "viewer" ? "viewer" : "time", ms: Math.round(used * 1e3) });
  if (d.phase === "scene") amend(d, current(d), { done: true, seconds: d.position });
  amend(
    d,
    lastEntry(d, (entry) => entry.node === id),
    { done: true, option, by: by2 }
  );
  const node = d.story.nodes[id];
  const notice = say(d, node.options.find((item) => item.id === option)?.notice);
  if (notice) d.effects.push({ type: "notice", text: notice });
  leave(d, id, option);
}
function outcome(d, id, name, fallback) {
  amend(
    d,
    lastEntry(d, (entry) => entry.node === id),
    { done: true, option: name }
  );
  const rules = copyState(d.rules);
  take(d.story, rules, id, name);
  emit(d, { name: "outcome", node: id, outcome: name, fallback, variables: handedOut({ ...d, rules }) });
  leave(d, id, name);
}
function leave(d, id, name) {
  const rules = copyState(d.rules);
  const to = take(d.story, rules, id, name);
  d.open = null;
  if (d.ending) {
    d.ending = { ...d.ending, after: null };
    d.structural = true;
    return to === void 0 ? void 0 : offer(d, look(d.story, rules, to), true);
  }
  const ahead = look(d.story, rules, to);
  if (d.screen) d.screen = { ...d.screen, held: true };
  pass(d, ahead.stop);
  arrive(d, ahead);
}
function remarksOf(d, { remarks = [] }, reached2) {
  return remarks.filter((remark) => !remark.if || judge(remark.if, reached2)).slice(0, LIMITS.remarksShown).map(({ by: by2, text: text2 }) => ({ by: say(d, by2), text: say(d, text2) }));
}
function end(d, id, node, reached2 = d.rules) {
  record(d, { node: id, kind: "ending" });
  d.phase = "ended";
  d.ending = {
    id,
    title: say(d, node.title),
    summary: say(d, node.summary),
    author: say(d, node.author),
    hidden: node.hidden === true,
    setback: isSetback(node),
    continues: node.continues === true,
    next: node.continues && (node.next ?? d.story.episode.next) || null,
    remarks: remarksOf(d, node, reached2),
    after: null,
    talk: []
  };
  if (d.screen) d.screen = { ...d.screen, held: true };
  d.effects.push({ type: "stop" });
  emit(d, {
    name: "end",
    ending: id,
    ...isSetback(node) ? { setback: true } : {},
    picks: picksOf(d),
    variables: handedOut(d),
    ms: Math.round(d.played * 1e3)
  });
  if (node.after !== void 0) offer(d, look(d.story, d.rules, node.after), false);
}
function offer(d, ahead, open) {
  const id = ahead.stop.node;
  const node = id === null ? void 0 : d.story.nodes[id];
  if (id === null || !node || !isExtension(node)) return;
  const text2 = say(d, node.fallback.text);
  const own2 = runs(d, node);
  if (!open && !text2 && !own2) return;
  const name = own2 && node.kind === MESSAGE ? messageOf(d, id, node).character : say(d, node.title);
  d.ahead = ahead;
  d.ending = { ...d.ending, after: { node: id, name, text: text2, own: own2, open: false } };
  if (open) enterAfter(d);
}
function enterAfter(d) {
  const { stop, state } = d.ahead;
  const id = stop.node;
  const node = d.story.nodes[id];
  pass(d, stop);
  d.rules = state;
  d.ahead = null;
  emit(d, { name: "node", id });
  record(d, { node: id, kind: "extension", done: false });
  const { after, talk } = d.ending;
  d.ending = {
    ...d.ending,
    after: { ...after, open: true },
    talk: after.own && node.kind === MESSAGE ? [...talk, messageOf(d, id, node)] : talk
  };
  if (!after.text && !after.own) outcome(d, id, node.fallback.outcome, true);
}
function messageOf(d, node, { config = {} }) {
  const words2 = (value) => say(d, value);
  const replies = config.replies ?? [];
  return {
    node,
    character: words2(config.character),
    message: words2(config.message),
    replies: replies.map(({ id, label }) => ({ id, label: words2(label) })),
    picked: null,
    answer: ""
  };
}
function replied(d, id, name) {
  const last = d.ending?.talk.at(-1);
  if (!last || last.node !== id || last.picked !== null) return;
  const { replies = [] } = d.story.nodes[id].config;
  const answer = say(d, replies.find((reply) => reply.id === name)?.answer);
  d.ending = { ...d.ending, talk: [...d.ending.talk.slice(0, -1), { ...last, picked: name, answer }] };
}
function shownPicks(log) {
  return log.flatMap((entry) => entry.kind === "choice" && entry.done && entry.by !== "only" ? [entry.option] : []);
}
function picksOf(d) {
  const picks = {};
  for (const entry of d.log) if (entry.kind === "choice" && entry.done) picks[entry.node] = entry.option;
  return picks;
}
function elapsedOf(log) {
  return log.reduce((sum, entry) => sum + entry.seconds, 0);
}
function reset(d, log, rules) {
  d.log = log;
  d.rules = copyState(rules);
  d.ending = null;
  d.error = null;
  d.open = null;
  d.ahead = null;
  d.structural = true;
}
function targetOf(start) {
  if ("node" in start) return { node: start.node, at: isFiniteNumber(start.at) ? start.at : 0, secondsBefore: null };
  return { node: start.choice, at: 0, secondsBefore: Math.max(0, start.secondsBefore) };
}
function reached(story3, ahead, target) {
  const id = ahead.stop.node;
  if (id === target.node) return true;
  const node = id === null ? void 0 : story3.nodes[id];
  if (target.secondsBefore === null || node?.kind !== "scene") return false;
  return look(story3, ahead.state, node.next).stop.node === target.node;
}
function findPicks(story3, from, target) {
  for (const { ahead, picks } of explore(story3, from)) if (reached(story3, ahead, target)) return picks;
  return null;
}
function travel(d, from, picks, target) {
  let ahead = from;
  let taken = 0;
  for (let guard = 0; guard < TRAVEL_LIMIT; guard += 1) {
    pass(d, ahead.stop, true);
    const id = ahead.stop.node;
    if (id === null) return false;
    const node = d.story.nodes[id];
    if (taken === picks.length && reached(d.story, ahead, target)) {
      let { at } = target;
      if (id !== target.node) {
        const next = look(d.story, ahead.state, node.kind === "scene" ? node.next : void 0);
        const clip = clipOf(d, id);
        at = clip ? opensAt(d.story, id, clip.seconds, next.stop.node) - target.secondsBefore : Infinity;
      }
      arrive(d, ahead, at, "last");
      return true;
    }
    const pick = node.kind === "choice" ? picks[taken++] ?? null : waysOn(d.story, ahead.stop)[0];
    if (pick === void 0 || node.kind === "choice" && !waysOn(d.story, ahead.stop).includes(pick)) return false;
    const seconds2 = clipOf(d, id)?.seconds ?? 0;
    if (node.kind === "scene") record(d, { node: id, kind: "scene", seconds: seconds2, skipped: true, before: ahead.before });
    else record(d, { node: id, kind: node.kind === "choice" ? "choice" : "extension", option: pick, by: "seek", skipped: true });
    ahead = goOn(d.story, ahead, pick);
  }
  return false;
}
function begin(d, start) {
  const first = firstState(d.story, d.options.handed);
  reset(d, [], first);
  d.played = 0;
  const from = look(d.story, first, d.story.start);
  if (start !== "beginning") {
    const target = targetOf(start);
    if (start.picks) {
      if (travel(d, from, start.picks, target)) return true;
      reset(d, [], first);
      d.effects = [];
    }
    const onRoute = d.forcedPicks ? picksUntil(d.story, d.options.forcedRoute, target.node) : null;
    const picks = onRoute ?? findPicks(d.story, from, target);
    if (picks && travel(d, from, picks, target)) return true;
    reset(d, [], first);
    d.effects = [];
    pass(d, from.stop);
    arrive(d, from);
    return false;
  }
  pass(d, from.stop);
  arrive(d, from);
  return true;
}
function picksUntil(story3, key, node) {
  const steps = routeSteps(story3, key) ?? [];
  const at = steps.findIndex((step) => step.node === node);
  if (at < 0) return null;
  return steps.slice(0, at).flatMap((step) => story3.nodes[step.node].kind === "choice" && !step.only ? [step.option] : []);
}
function goto(d, start) {
  if (start === "beginning") return begin(d, start);
  const target = targetOf(start);
  if (!own(d.story.nodes, target.node)) return false;
  if (start.picks) {
    const { played } = d;
    const arrived = begin(d, start);
    d.played = start.played ?? played;
    return arrived;
  }
  const last = lastIndex(d.log, (entry) => entry.node === target.node);
  const scene = last < 0 ? -1 : lastIndex(d.log.slice(0, last + 1), (entry) => entry.before !== void 0);
  if (last >= 0 && scene < 0) {
    const first = firstState(d.story, d.options.handed);
    const picks = shownPicks(d.log.slice(0, last));
    reset(d, [], first);
    if (travel(d, look(d.story, first, d.story.start), picks, target)) return true;
  }
  if (scene >= 0) {
    const entry = d.log[scene];
    const picks = d.log.slice(scene, last).flatMap((item) => item.kind === "choice" && item.by !== "only" ? [item.option] : []);
    reset(d, d.log.slice(0, scene), entry.before);
    if (travel(d, look(d.story, d.rules, entry.node), picks, target)) return true;
  }
  const here = lastEntry(d, (entry) => !entry.done && entry.kind === "scene");
  if (d.ahead && here && !d.open) {
    const picks = findPicks(d.story, d.ahead, target);
    if (picks) {
      const { ahead } = d;
      amend(d, here, { done: true, partial: true, seconds: d.length });
      reset(d, d.log, d.rules);
      if (travel(d, ahead, picks, target)) return true;
    }
  }
  return begin(d, start);
}
function placeOf({ phase, ending, log: whole, played }) {
  const log = ending?.setback ? whole.slice(0, Math.max(0, lastIndex(whole, isPick))) : whole;
  const at = lastIndex(log, (entry) => entry.kind === "scene" && !entry.done);
  const scene = at < 0 ? lastIndex(log, (entry) => entry.kind === "scene") : at;
  if (scene < 0 || phase === "ended" && !ending?.setback || !log.slice(0, scene).some((entry) => entry.kind === "scene" || entry.kind === "choice"))
    return null;
  return { node: log[scene].node, picks: shownPicks(log.slice(0, scene)), played };
}
function lastChoice(log) {
  return log[lastIndex(log, isPick)]?.node ?? null;
}
function isPick(entry) {
  return entry.kind === "choice" && entry.done && entry.by !== "only";
}
function leadsTo(story3, node, picks, handed) {
  const d = draftOf(null, createPlayback(story3, null, { handed }).internal);
  return own(story3.nodes, node) !== void 0 && travel(d, look(story3, d.rules, story3.start), picks, { node, at: 0, secondsBefore: null });
}
function createPlayback(story3, clips, options = {}) {
  const forcedPicks = typeof options.forcedRoute === "string" ? routePicks(story3, options.forcedRoute) : null;
  const machine = {
    story: story3,
    clips: clips ?? {},
    options,
    forcedPicks,
    rules: firstState(story3, options.handed),
    log: [],
    ahead: null,
    length: 0,
    mediaOver: false,
    open: null,
    token: 0,
    played: 0,
    auto: options.auto === true,
    goesOnIn: null,
    lineSeconds: 0,
    lineShare: 0,
    place: 0,
    turns: 0
  };
  const d = draftOf(null, machine);
  if (options.problems?.length) {
    d.phase = "error";
    d.error = { code: options.problems[0].code, node: options.problems[0].node ?? null, findings: options.problems };
  }
  return finish(d, null);
}
function draftOf(state, machine) {
  return {
    ...machine,
    log: machine.log,
    phase: state?.phase ?? "idle",
    node: state?.node ?? null,
    position: state?.position ?? 0,
    screen: state?.screen ?? null,
    ending: state?.ending ?? null,
    error: state?.error ?? null,
    effects: [],
    structural: state === null
  };
}
function stepPlayback(state, event) {
  const same = { state, effects: [] };
  if (state.error?.findings.length) return same;
  const d = draftOf(state, state.internal);
  const mine = (token) => d.phase === "scene" && (token === void 0 || token === d.token);
  switch (event.type) {
    case "restart":
      begin(d, d.options.start ?? "beginning");
      break;
    case "goto":
      goto(d, event.start);
      break;
    case "seek": {
      if (!mine(void 0) || d.open || !isFiniteNumber(event.at)) return same;
      const at = Math.max(0, Math.min(event.at, d.ahead ? opensAt(d.story, d.node, d.length, d.ahead.stop.node) : d.length));
      const node = d.story.nodes[d.node];
      d.mediaOver = false;
      show(d, d.node, node, clipOf(d, d.node), at);
      sceneTime(d, at);
      break;
    }
    case "mediaTime":
      if (!mine(event.token) || d.mediaOver || !isFiniteNumber(event.seconds)) return same;
      play(d, Math.max(0, event.seconds));
      break;
    case "mediaEnded":
      if (!mine(event.token) || d.mediaOver) return same;
      d.mediaOver = true;
      if (d.screen) d.screen = { ...d.screen, held: true };
      if (d.length - d.position <= EPS) sceneTime(d, d.length);
      break;
    case "tick":
      if (!isFiniteNumber(event.dt) || !(event.dt > 0) || !tick(d, event.dt, event.heard)) return same;
      break;
    case "pick": {
      const { open } = d;
      if (!open || open.used < PICK_GUARD_SECONDS - EPS) return same;
      if (!open.options.some((item) => !item.locked && item.option.id === event.optionId)) return same;
      resolve(d, event.optionId, "viewer");
      break;
    }
    case "next":
      if (d.phase === "card") turn(d, 1);
      else if (d.ending?.after?.open && !d.ending.after.own) {
        const { node } = d.ending.after;
        outcome(d, node, d.story.nodes[node].fallback.outcome, true);
      } else return same;
      break;
    case "previous":
      if (d.phase !== "card" || !turn(d, -1)) return same;
      break;
    case "open":
      if (!d.ending?.after || d.ending.after.open) return same;
      enterAfter(d);
      break;
    case "voice": {
      const { screen } = d;
      if (d.phase !== "card" || !screen?.voice || event.line !== screen.line || (event.token ?? screen.token) !== screen.token) return same;
      if (event.ended) onLine(d, 0, 1);
      else d.screen = { ...screen, voice: null };
      d.goesOnIn = event.ended ? Math.max(AFTER_VOICE_SECONDS, filmLeft(d, d.lineSeconds)) : untilRead(d);
      break;
    }
    case "auto":
      if (event.on === d.auto) return same;
      d.auto = event.on;
      if (d.phase === "card" && !d.screen?.voice) d.goesOnIn = untilRead(d);
      break;
    case "outcome": {
      const id = d.phase === "extension" ? d.node : d.ending?.after?.open && d.ending.after.own ? d.ending.after.node : null;
      if (id === null || !pathOf(d.story.nodes[id], event.outcome)) return same;
      replied(d, id, event.outcome);
      outcome(d, id, event.outcome, false);
      break;
    }
    default:
      return same;
  }
  return { state: finish(d, state), effects: d.effects };
}
function tick(d, dt, heard) {
  if (d.phase === "scene" && d.mediaOver) play(d, d.position + dt);
  else if (d.phase === "card" || d.phase === "extension") {
    d.position += dt;
    d.played += dt;
    amend(d, current(d), { seconds: d.position });
    if (d.phase === "card") onLine(d, dt, heard);
    if (d.phase === "card" && d.goesOnIn !== null) {
      d.goesOnIn = Math.max(0, d.goesOnIn - dt);
      if (d.goesOnIn <= EPS) turn(d, 1);
    }
  } else if (d.phase === "choice") {
    const left = waits(d) - d.open.used;
    const used = Math.min(dt, left);
    d.played += used;
    d.open = { ...d.open, used: d.open.used + used };
    const entry = current(d);
    amend(d, entry, { seconds: entry.seconds + used });
    if (d.open.used >= waits(d) - EPS) {
      timeUp(d);
      if (dt - used > EPS) tick(d, dt - used);
    }
  } else return false;
  return true;
}
function finish(d, prev) {
  if (d.phase === "scene") amend(d, current(d), { seconds: d.position });
  const elapsed = elapsedOf(d.log);
  const { phase, node, position, screen, ending, error, effects: _effects, structural, ...machine } = d;
  const picks = shownPicks(d.log);
  return {
    phase,
    node,
    position,
    screen,
    choice: openChoiceOf(d),
    ending,
    error,
    preload: structural || !prev ? preloadOf(d) : prev.preload,
    routeKey: picks.length ? picks.join("-") : phase === "ended" ? "_" : "",
    log: d.log,
    forced: forcedOf(d, picks),
    elapsed,
    total: structural || !prev || prev.total === null ? totalOf(d, elapsed) : prev.total,
    played: d.played,
    music: structural || !prev ? musicOf(d) : prev.music,
    auto: d.auto,
    goesOnIn: d.phase === "card" ? d.goesOnIn : null,
    fading: d.phase === "card" && wordsGo(d),
    values: d.rules.values,
    internal: machine
  };
}
function wordsGo({ goesOnIn, screen, ahead, clips }) {
  const next = ahead?.stop.node;
  return goesOnIn !== null && goesOnIn <= WORDS_GO_SECONDS && screen?.kind === "pictures" && !screen.lines[screen.line + 1] && next != null && clipOf({ clips }, next) !== null;
}
function openChoiceOf(d) {
  if (!d.open) return null;
  const node = d.story.nodes[d.open.id];
  const timed = hasTimer(node);
  return {
    id: d.open.id,
    title: say(d, node.title),
    prompt: say(d, node.prompt),
    options: d.open.options.map(({ option, locked }, index) => ({
      id: option.id,
      label: say(d, option.label),
      number: index + 1,
      locked,
      lockedText: locked ? say(d, option.lockedText) : "",
      ...option.place && { place: option.place }
    })),
    timed,
    timeoutId: atTimeUp(d),
    forced: forcedPick(d) !== null,
    secondsLeft: timed ? Math.max(0, node.timer - d.open.used) : 0,
    totalSeconds: timed ? node.timer : 0,
    mode: d.phase === "scene" ? "overlay" : "hold"
  };
}
function forcedOf(d, picks) {
  const key = d.options.forcedRoute;
  if (typeof key !== "string") return null;
  if (!d.forcedPicks) return { key, status: "invalid" };
  return { key, status: picks.every((pick, index) => pick === d.forcedPicks[index]) ? "following" : "left" };
}
function musicOf(d) {
  const said2 = lastEntry(d, ({ node }) => own(d.story.nodes, node)?.music !== void 0);
  const name = said2 && d.story.nodes[said2.node].music;
  return name === void 0 || name === SILENCE ? null : name;
}
function preloadOf(d) {
  const found = [];
  const add = (id) => {
    if (id !== null && (clipOf(d, id) || picturesOf(d, id)) && id !== d.screen?.node && !found.includes(id)) found.push(id);
  };
  const at = d.open ? openStop(d) : d.phase === "scene" || d.phase === "card" ? d.ahead : null;
  if (!at?.stop.node) return found;
  add(at.stop.node);
  if (d.story.nodes[at.stop.node].kind !== "choice") return found;
  const ways = likelyWays(d.story, at.stop);
  const forced = forcedPick(d);
  for (const pick of forced === null ? ways : [forced, ...ways.filter((way) => way !== forced)]) add(goOn(d.story, at, pick).stop.node);
  return found;
}
function totalOf(d, elapsed) {
  if (d.phase === "ended") return elapsed;
  if (d.phase !== "scene" && d.phase !== "choice") return null;
  const shown = shownPicks(d.log);
  const picks = forcedOf(d, shown)?.status === "following" ? d.forcedPicks.slice(shown.length) : [];
  let left = d.length - d.position;
  let after;
  if (d.open) {
    if (!hasTimer(d.story.nodes[d.open.id])) return null;
    left = waits(d) - d.open.used;
    after = secondsAhead(d.story, d.clips, goOn(d.story, openStop(d), atTimeUp(d)), picks.slice(1));
  } else {
    const id = d.node;
    const node = d.story.nodes[id];
    after = isExtension(node) ? secondsAhead(
      d.story,
      d.clips,
      goOn(d.story, { stop: { node: id, options: [], steps: [] }, state: d.rules }, node.fallback.outcome),
      picks
    ) : secondsAhead(d.story, d.clips, d.ahead, picks, { id, length: d.length });
  }
  return after === null ? null : elapsed + left + after;
}
function openStop(d) {
  return { stop: { node: d.open.id, options: d.open.options, steps: [] }, state: d.rules };
}

// plugins/story/studio/features/story/model/graphView.ts
function viewKind(node) {
  return isExtension(node) ? "extension" : node.kind;
}

// plugins/story/studio/features/story/model/memory.ts
var LIST_MAX = LIMITS.enumValues;

// plugins/story/studio/features/story/model/storyText.ts
function plain3(story3, text2) {
  return pickText(text2, story3.languages.default);
}
function linkNames(node) {
  return links(node).flatMap((link) => link.name === void 0 ? [] : [link.name]);
}

// plugins/story/studio/features/story/board/places.ts
var UNIT = 6;
var SCENE_W = 1160;
var COVER_H = 840;
var SCENE_H = 680;
var WORDS_H = 400;
var CHOICE_W = 1e3;
var RULES_W = 860;
var PICTURE = { width: 104, wide: 220, gap: 9 };
var INNER = SCENE_W - 60;
var BLOCK_GAP = 26;
var ROW_GAP_IN = 18;
var HEAD = 72;
var FOOT = 52;
var AFTER = { head: 49, row: 52, across: 3 };
var SAID = 46;
var WORDS = 25;
var SCRIPT = { who: 168, tools: 190, words: 24, row: 36, pad: 16, gap: 4 };
var GAP = { x: 150, y: 80, line: 260 };
var LEGIBLE = 0.15;
var VIEW = 2.5;
var later = (line) => Math.max(1, Math.round(readingSeconds(line) / VIEW));
var PLANNED = /^assets\/image\/[a-z][a-z0-9_]*-p[0-9a-z][0-9a-z_-]*?-[0-9a-f]{8}/;
var OPEN = /^(?:（待编写）|（还没写）|（まだ書かれていません）|\((?:not written yet|아직 쓰지 않음|aún sin escribir)\) )/;
var HALF_A_MINUTE = Array.from({ length: 8 }, () => ({ name: "", words: "一".repeat(19), whole: "一".repeat(12) }));
var wordsWidth = (text2) => [...text2].reduce((sum, char) => sum + (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(char) ? 16.4 : 8.4), 0);
function rowsOf(story3, id) {
  const { blocks, height, words: words2 } = linesRoom(story3, id);
  return { blocks, height: Math.max(words2 ? WORDS_H : SCENE_H, height) };
}
function afterRoom(story3, id) {
  const next = story3.nodes[id].next;
  const to = next !== void 0 && Object.hasOwn(story3.nodes, next) ? story3.nodes[next] : void 0;
  const ways = to?.kind === "choice" ? to.options.length + (to.timeout ? 1 : 0) + 1 : 1;
  return AFTER.head + Math.ceil(ways / AFTER.across) * AFTER.row;
}
function linesRoom(story3, id) {
  const text2 = plain3(story3, story3.nodes[id].text);
  const lines2 = linesOf(text2, namesIn(story3));
  const pictures = story3.studio.clips[id]?.pictures ?? [];
  const wide2 = story3.episode.aspect === "16:9";
  if (story3.studio.clips[id]?.source || !lines2.length && !pictures.length && cutOf(story3, id))
    return { ...filled([], () => 0, wide2), height: 0 };
  const after = afterRoom(story3, id);
  const now = filled(lines2, (_line, at) => pictures.filter((one) => (one.from ?? 1) === at + 1).length, wide2);
  now.height += after;
  const words2 = lines2.length > 0 && !pictures.length;
  if (!lines2.length || pictures.length && !pictures.some(({ item }) => PLANNED.test(item))) return now;
  const open = OPEN.test(text2);
  const drawn = Object.values(story3.studio.clips).some((clip) => clip.pictures?.some(({ item }) => PLANNED.test(item)));
  if (!drawn && !open) return { ...now, words: words2 };
  const then = filled(open ? HALF_A_MINUTE : lines2, (line) => drawn ? later(line.whole) : 0, wide2);
  then.height += after;
  return pictures.length || open ? { blocks: now.blocks, height: Math.max(now.height, then.height) } : then;
}
function filled(lines2, pictures, landscape) {
  const [w, shape] = landscape ? [PICTURE.wide, 9 / 16] : [PICTURE.width, 16 / 9];
  const all = lines2.length ? lines2 : [{ words: "", whole: "" }];
  const counts = all.map(pictures);
  if (!counts.some(Boolean)) return script(all);
  const cells = all.map((line, at) => {
    const count = counts[at];
    const said2 = wordsWidth(line.words);
    const text2 = Math.max(208, Math.min(520, said2 + 10 > 520 ? said2 / 2 + 30 : said2 + 10));
    return { count, said: said2, text: text2, width: Math.min(INNER, Math.max(text2, count * (w + PICTURE.gap) + 34)) };
  });
  const rows = [];
  let room = 0;
  for (const cell of cells) {
    if (!rows.length || room + BLOCK_GAP + cell.width > INNER) rows.push([cell]), room = cell.width;
    else rows[rows.length - 1].push(cell), room += BLOCK_GAP + cell.width;
  }
  let height = HEAD + FOOT + ROW_GAP_IN * (rows.length - 1);
  const blocks = rows.flatMap((row, index) => {
    const wide2 = (k2) => row.map((cell) => Math.min(INNER, Math.max(cell.text, cell.count * (w * k2 + PICTURE.gap) + (cell.count ? 34 : 0))));
    const total = (k2) => wide2(k2).reduce((sum, one) => sum + one, BLOCK_GAP * (row.length - 1));
    let k = 1;
    const most = rows.length === 1 && !landscape ? 1.7 : 1.35;
    while (k < most && total(k + 0.02) <= INNER) k += 0.02;
    const widths = wide2(k);
    const more = index && index === rows.length - 1 ? 0 : Math.max(0, INNER - total(k)) / row.length;
    const made = row.map((cell, at) => {
      const width3 = Math.floor(widths[at] + more);
      const picture = Math.floor(w * k);
      const perRow = Math.max(1, Math.floor((width3 + PICTURE.gap) / (picture + PICTURE.gap)));
      return {
        width: width3,
        picture,
        height: SAID + Math.max(1, Math.ceil(cell.said / (width3 - 4))) * WORDS + (cell.count ? Math.ceil(cell.count / perRow) * (picture * shape + PICTURE.gap) : 0)
      };
    });
    height += Math.max(...made.map((block) => block.height));
    return made;
  });
  return { blocks, height: Math.round(height) };
}
function script(lines2) {
  const room = INNER - SCRIPT.who - SCRIPT.tools;
  const blocks = lines2.map(({ words: words2 }) => {
    const rows = Math.max(1, Math.ceil(wordsWidth(words2) * (SCRIPT.words / 16) / room));
    return { width: INNER, picture: 0, height: rows * SCRIPT.row + SCRIPT.pad };
  });
  const height = HEAD + FOOT + blocks.reduce((sum, one) => sum + one.height + SCRIPT.gap, 0);
  return { blocks, height: Math.round(height) };
}
function cardSize(story3, id) {
  const node = story3.nodes[id];
  const kind = viewKind(node);
  if (kind === "scene") return { width: SCENE_W, height: COVER_H };
  if (kind === "ending") return { width: Math.min(1500, 210 + Math.max(3, wordsWidth(plain3(story3, node.title)) / 16) * 122), height: 200 };
  const rows = linkNames(node).length;
  if (kind === "choice") return { width: CHOICE_W, height: 226 + rows * 158 };
  return { width: RULES_W, height: Math.max(300, 130 + rows * 78) };
}
function nearBox(story3, id, box) {
  if (viewKind(story3.nodes[id]) !== "scene") return box;
  const { height } = rowsOf(story3, id);
  return { ...box, y: box.y + (box.height - height) / 2, height };
}
var ABOVE = 760;
var FACE = { width: 380, height: 560, gap: 34 };
var LOOSE = { width: 230, height: 390, gap: 26, before: 220 };
var MOST = 8;
var AREA = { width: 1052, height: 724 };
function tidyBoard(story3, area = AREA) {
  const columns = layers(story3);
  const column = Object.fromEntries(columns.flatMap((ids, at) => ids.flatMap((id) => id === null ? [] : [[id, at]])));
  const size = Object.fromEntries(Object.keys(story3.nodes).map((id) => [id, cardSize(story3, id)]));
  const ends = Object.keys(story3.nodes).flatMap(
    (id) => successors(story3, id).map((next) => ({ from: column[id], to: column[next], next }))
  );
  const high1 = (id) => id === null ? COVER_H : size[id].height;
  const drawn = columns.map((ids, at) => {
    return {
      ids,
      width: Math.max(...ids.map((id) => id === null ? 0 : size[id].width)) + GAP.x,
      height: ids.reduce((sum, id) => sum + high1(id) + GAP.y, -GAP.y),
      /** How badly a new line would begin here: links from before that lead past it, and a choice cut off its scene. */
      cut: 2 * new Set(ends.filter(({ from, to }) => Math.min(from, to) < at && Math.max(from, to) >= at).map(({ next }) => next)).size + (viewKind(story3.nodes[ids.find((id) => id !== null)]) === "scene" ? 0 : 1)
    };
  });
  const wide2 = (line) => line.reduce((sum, column2) => sum + column2.width, -GAP.x);
  const high = (line) => Math.max(...line.map((column2) => column2.height));
  let best = [drawn];
  let largest = 0;
  for (let count = 1; count <= Math.min(12, drawn.length); count += 1) {
    const lines2 = [];
    let from = 0;
    for (let left = count; left > 1 && from < drawn.length - 1; left -= 1) {
      const share = wide2(drawn.slice(from)) / left;
      const price = (to2) => drawn[to2].cut + 5 * Math.abs(wide2(drawn.slice(from, to2)) - share) / share;
      let to = from + 1;
      for (let at = from + 1; at < drawn.length; at += 1) if (price(at) < price(to)) to = at;
      lines2.push(drawn.slice(from, to));
      from = to;
    }
    lines2.push(drawn.slice(from));
    const zoom = Math.min(
      area.width / Math.max(...lines2.map(wide2)),
      area.height / (ABOVE + lines2.reduce((sum, line) => sum + high(line) + GAP.line, -GAP.line))
    );
    if (zoom > largest * (best.length < lines2.length ? 1.06 : 1)) [largest, best] = [zoom, lines2];
    if (count === 1 && zoom >= LEGIBLE) break;
  }
  const places = {};
  let top = 0;
  for (const line of best) {
    const middle = top + high(line) / 2;
    let x = 0;
    for (const { ids, height, width: width3 } of line) {
      let y = middle - height / 2;
      for (const id of ids) {
        if (id !== null) places[id] = { x: Math.round(x), y: Math.round(y) };
        y += high1(id) + GAP.y;
      }
      x += width3;
    }
    top += high(line) + GAP.line;
  }
  return places;
}
function apart2(places, size, held = []) {
  const next = {};
  const done = [];
  const order = Object.keys(places).sort(
    (a, b) => Number(held.includes(b)) - Number(held.includes(a)) || places[a].y - places[b].y || places[a].x - places[b].x
  );
  for (const id of order) {
    const { width: width3, height } = size(id);
    const at = { x: places[id].x, y: places[id].y, width: width3, height };
    for (let moved = true; moved; ) {
      moved = false;
      for (const other of done) {
        if (at.x >= other.x + other.width + 24 || at.x + at.width + 24 <= other.x || at.y >= other.y + other.height + 24 || at.y + at.height + 24 <= other.y)
          continue;
        at.y = other.y + other.height + 60;
        moved = true;
      }
    }
    done.push(at);
    next[id] = { x: at.x, y: at.y };
  }
  return next;
}
var round2 = (all) => {
  const [x, y] = [Math.min(...all.map((one) => one.x)), Math.min(...all.map((one) => one.y))];
  return {
    ...{ x, y },
    width: Math.max(...all.map((one) => one.x + one.width)) - x,
    height: Math.max(...all.map((one) => one.y + one.height)) - y
  };
};
function storyRoom(story3, who = 0, places = boardPlaces(story3)) {
  const cards = Object.entries(places).map(([id, at]) => ({ id, ...at, ...cardSize(story3, id) }));
  if (!cards.length) return [];
  const plot = round2(cards);
  const open = cards.map(({ id, ...card }) => nearBox(story3, id, card)).filter(({ y, height }) => y < plot.y || y + height > plot.y + plot.height);
  const row = Math.max(MOST, who) * (FACE.width + FACE.gap) + LOOSE.before + MOST * (LOOSE.width + LOOSE.gap);
  return [{ x: plot.x, y: plot.y - ABOVE - 100, width: Math.max(plot.width, row), height: ABOVE }, plot, ...open];
}
function roomBeside(taken, { width: width3, height }) {
  const [GAP2, NEAR, NAME] = [160, 100, 60];
  const spots = taken.slice(1).flatMap((one) => [
    { x: one.x + one.width + GAP2, y: one.y },
    { x: one.x, y: one.y + one.height + GAP2 + NAME }
  ]).filter(
    ({ x, y }) => taken.every(
      (one) => x >= one.x + one.width + NEAR || one.x >= x + width3 + NEAR || y >= one.y + one.height + NEAR || one.y >= y + height + NEAR
    )
  ).map((at) => {
    const all = round2([...taken, { ...at, width: width3, height }]);
    return { ...at, price: Math.max(all.width / AREA.width, all.height / AREA.height) };
  });
  const least = Math.min(...spots.map((one) => one.price)) * 1.001;
  const [best] = spots.filter((one) => one.price <= least).sort((a, b) => a.y - b.y || a.x - b.x);
  return best ? { x: best.x, y: best.y } : { x: 0, y: 0 };
}
var SHOTS = { pad: 52, under: 70, edge: 32 };
function closedUp(nodes) {
  const tops = {};
  let [foot, ends, up] = [SHOTS.pad, -Infinity, 0];
  for (const { id, y, height } of nodes.toSorted((a, b) => a.y - b.y)) {
    if (y >= ends) up = Math.max(0, y - foot);
    tops[id] = y - up;
    ends = Math.max(ends, y + height);
    foot = ends - up + SHOTS.under;
  }
  return { tops, foot, height: foot - SHOTS.under + SHOTS.edge };
}
function boardPlaces(story3) {
  const known2 = Object.keys(story3.studio.layout).filter((id) => Object.hasOwn(story3.nodes, id));
  const missing = Object.keys(story3.nodes).length - known2.length;
  const sizes = Object.fromEntries(Object.keys(story3.nodes).map((id) => [id, cardSize(story3, id)]));
  if (!known2.length) return tidyBoard(story3);
  let placed = story3;
  if (missing) {
    const layout = Object.fromEntries(known2.map((id) => [id, story3.studio.layout[id]]));
    for (let found = true; found; ) {
      found = false;
      for (const id of Object.keys(story3.nodes)) {
        if (Object.hasOwn(layout, id)) continue;
        const before = Object.keys(layout).find((other) => successors(story3, other).includes(id));
        const after = successors(story3, id).find((other) => Object.hasOwn(layout, other));
        if (before !== void 0) layout[id] = { x: layout[before].x + (sizes[before].width + GAP.x) / UNIT, y: layout[before].y };
        else if (after !== void 0) layout[id] = { x: layout[after].x - (sizes[id].width + GAP.x) / UNIT, y: layout[after].y };
        else continue;
        found = true;
      }
    }
    placed = { ...story3, studio: { ...story3.studio, layout } };
  }
  const all = resolveLayout(placed, { columnWidth: (SCENE_W + GAP.x) / UNIT, rowHeight: 240, nodeWidth: SCENE_W / UNIT, nodeHeight: 200 });
  return apart2(Object.fromEntries(Object.entries(all).map(([id, at]) => [id, { x: at.x * UNIT, y: at.y * UNIT }])), (id) => sizes[id]);
}

// plugins/story/studio/features/story/player/vtt.ts
var TIMING = /^((?:\d+:)?\d{2}:\d{2}\.\d{3})[ \t]+-->[ \t]+((?:\d+:)?\d{2}:\d{2}\.\d{3})(?:[ \t].*)?$/;
var ENTITIES = { amp: "&", lt: "<", gt: ">", nbsp: " ", lrm: "‎", rlm: "‏" };
function seconds(stamp) {
  const parts = stamp.split(":");
  const [whole, millis] = parts.pop().split(".");
  const minutes = Number(parts.pop());
  const hours = parts.length ? Number(parts.pop()) : 0;
  return (hours * 36e5 + minutes * 6e4 + Number(whole) * 1e3 + Number(millis)) / 1e3;
}
function plain4(line) {
  return line.replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_match, name) => ENTITIES[name]);
}
function parseVtt(source) {
  const text2 = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const lines2 = text2.split("\n");
  if (!/^WEBVTT(?:[ \t].*)?$/.test(lines2[0] ?? "")) return null;
  const cues = [];
  let index = 1;
  while (index < lines2.length && lines2[index] !== "") index += 1;
  while (index < lines2.length) {
    while (index < lines2.length && lines2[index] === "") index += 1;
    const block = [];
    while (index < lines2.length && lines2[index] !== "") block.push(lines2[index++]);
    if (!block.length) break;
    if (/^(?:NOTE|STYLE|REGION)(?:[ \t]|$)/.test(block[0])) continue;
    const at = block[0].includes("-->") ? 0 : 1;
    const timing = TIMING.exec(block[at] ?? "");
    if (!timing) continue;
    const start = seconds(timing[1]);
    const end2 = seconds(timing[2]);
    const body = block.slice(at + 1).map(plain4);
    if (!(end2 > start) || !body.some((line) => line.trim() !== "")) continue;
    cues.push({ start, end: end2, text: body.join("\n") });
  }
  return cues;
}

// plugins/story/studio/features/story/player/pages.ts
var HUES = [222, 262, 338, 18, 95, 168, 200];
var hueOf = (name) => HUES[Array.from(name).reduce((sum, sign) => (sum * 31 + sign.codePointAt(0)) % 9973, 7) % HUES.length];

// plugins/story/src/core.ts
var findingText = (finding2, language = "en") => String((/^zh(?![a-z])/i.test(language) ? story2 : story)[`story.finding.${finding2.code}`] ?? finding2.code).replace(
  /\{(\w+)\}/g,
  (whole, name) => String(finding2.params?.[name] ?? whole)
);

// plugins/story/studio/features/story/player/languages.ts
function likely(tag) {
  try {
    return new Intl.Locale(tag).maximize();
  } catch {
    return null;
  }
}
function nearest(wanted, offered) {
  for (const one of wanted) {
    const me = likely(one);
    if (!me) continue;
    const same = (fits2) => offered.find((tag) => {
      const other = likely(tag);
      return other !== null && fits2(other);
    });
    const found = offered.find((tag) => tag.toLowerCase() === one.toLowerCase()) ?? same((other) => other.language === me.language && other.script === me.script) ?? same((other) => other.language === me.language);
    if (found) return found;
  }
  return null;
}
function tonguesOf({ episode, nodes }) {
  const texts = Object.values(nodes).flatMap((node) => {
    const { title, text: text2, prompt, summary, options } = node;
    return [title, text2, prompt, summary, ...(options ?? []).map((option) => option.label)];
  });
  return [...new Set([episode.title, ...texts].flatMap((text2) => typeof text2 === "object" ? Object.keys(text2) : []))];
}
var toldIn = (story3, reads2) => nearest(reads2, [story3.languages.default, ...story3.languages.text ?? tonguesOf(story3)]) ?? story3.languages.default;

// story-kit/src/say.mjs
var KIT = {
  en: {
    newer: "This story is written in version {version} of the format; this kit reads version 1. A newer kit reads it.",
    shape_name_twice: "“{name}” stands here twice, first on line {first}. A program that reads the file sees only one of the two: give one another name, or take it out.",
    near: " Did you mean “{near}”?",
    missing: "{path} is not there",
    kind: "{path} is not {what}",
    late: "{path} has its index at the end, so it starts late on the web. ffmpeg can move it: ffmpeg -i yours -c copy -movflags +faststart new.mp4",
    changed: "{path} has changed since `files` was written: take `files` out, or pack the story again",
    jpg: "a JPEG picture",
    png: "a PNG picture",
    webp: "a WebP picture",
    mp4: "an MP4 video; ffmpeg makes one: ffmpeg -i yours -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4",
    m4a: "an M4A sound; ffmpeg makes one: ffmpeg -i yours -c:a aac new.m4a",
    vtt: "WebVTT captions",
    error: "error  ",
    warning: "warning",
    line: "line {n}  ",
    guessed: "Who speaks, judging by the form of the names (`people` would settle it): {names}",
    paste: "Who speaks, for you to paste into the story; leave out anyone who is not a person:",
    good: "Every path through it reaches an ending",
    partly: "So far as it was looked at, every path reaches an ending. It is too large for all of it"
  },
  zh: {
    newer: "此故事使用格式的第 {version} 版，本工具只能读取第 1 版。请使用更新的版本。",
    shape_name_twice: "“{name}” 在此出现两次，第一次在第 {first} 行。程序读取时只会看到其中一个：请将其中一个改名或删除。",
    near: "是否应为 “{near}”？",
    missing: "找不到 {path}",
    kind: "{path} 不是{what}",
    late: "{path} 的索引位于文件末尾，在网上播放时开始较慢。可用 ffmpeg 移动：ffmpeg -i 原文件 -c copy -movflags +faststart new.mp4",
    changed: "{path} 在写入 `files` 之后有改动：请删除 `files`，或重新打包",
    jpg: " JPEG 图片",
    png: " PNG 图片",
    webp: " WebP 图片",
    mp4: " MP4 视频，可用 ffmpeg 转换：ffmpeg -i 原文件 -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4",
    m4a: " M4A 声音，可用 ffmpeg 转换：ffmpeg -i 原文件 -c:a aac new.m4a",
    vtt: " WebVTT 字幕",
    error: "错误",
    warning: "提醒",
    line: "第 {n} 行  ",
    guessed: "根据写法判断的说话者（可用 `people` 写明）：{names}",
    paste: "以下为说话者，可直接粘贴到故事中；请去掉不是人物的条目：",
    good: "每条路线都能到达结局",
    partly: "已检查的部分中，每条路线都能到达结局。故事过大，未能全部检查"
  }
};
var tongue = (language) => /^zh(?![a-z])/i.test(language ?? "") ? "zh" : "en";
var fill = (text2, values = {}) => text2.replace(/\{(\w+)\}/g, (whole, name) => String(values[name] ?? whole));
function sentence({ code, params = {} }, language = "en", story3 = null) {
  const kit = KIT[tongue(language)];
  if (code === "shape_format" && isNewer(story3)) return fill(kit.newer, { version: story3.formatVersion });
  if (code === "file") return fill(kit[params.wrong], { ...params, what: kit[params.what] });
  return (kit[code] ? fill(kit[code], params) : findingText({ code, params }, tongue(language))) + (params.near ? fill(kit.near, params) : "");
}

// story-kit/src/lines.mjs
function readPlaces(text2) {
  const found = /* @__PURE__ */ new Map();
  const twice = [];
  let at = 0;
  let line = 1;
  const skip = () => {
    while (at < text2.length && /[\s,:]/.test(text2[at])) {
      if (text2[at] === "\n") line += 1;
      at += 1;
    }
  };
  const word = () => {
    const from = at;
    at += 1;
    while (text2[at] !== '"') at += text2[at] === "\\" ? 2 : 1;
    at += 1;
    return JSON.parse(text2.slice(from, at));
  };
  const value = (place) => {
    skip();
    if (!found.has(place)) found.set(place, line);
    if (text2[at] === '"') word();
    else if (text2[at] === "{") {
      at += 1;
      for (skip(); text2[at] !== "}"; skip()) {
        const here = line;
        const inner = `${place}/${word().replaceAll("~", "~0").replaceAll("/", "~1")}`;
        if (found.has(inner)) {
          twice.push({ place: inner, line: here, first: found.get(inner) });
          for (const below of [...found.keys()]) if (below.startsWith(`${inner}/`)) found.delete(below);
        }
        found.set(inner, here);
        value(inner);
      }
      at += 1;
    } else if (text2[at] === "[") {
      at += 1;
      let n = 0;
      for (skip(); text2[at] !== "]"; skip()) {
        value(`${place}/${n}`);
        n += 1;
      }
      at += 1;
    } else while (at < text2.length && !/[\s,\]}]/.test(text2[at])) at += 1;
  };
  value("");
  const lineOf = (place) => {
    for (let up = place; ; up = up.slice(0, up.lastIndexOf("/"))) {
      if (found.has(up)) return found.get(up);
      if (!up) return 1;
    }
  };
  return { lineOf, twice };
}
export {
  AFTER_VOICE_SECONDS,
  ASPECTS,
  CAPTION_MODES,
  DEFAULT_LANGUAGE,
  FINDING_CODES,
  LAYOUT_DEFAULTS,
  LIMITS,
  MESSAGE,
  OPTION_IDS,
  OP_ERROR_CODES,
  OP_NAMES,
  ROUTE_CAP,
  SEEN_SECONDS,
  SHAPE_CODES,
  SHOTS,
  SILENCE,
  SOURCE_TYPES,
  STORY_FIELDS,
  STORY_FORMAT,
  STORY_FORMAT_VERSION,
  SUBTITLES_MAX,
  SUBTITLE_NAME_MAX,
  TIMEOUT,
  TIMER_SECONDS,
  apartNames,
  applyOp,
  applyOps,
  asRead,
  autoLayout,
  beginning,
  captionOrder,
  checkShape,
  clipAspectMismatch,
  clipCaptions,
  clipHeard,
  clipSeconds,
  clipSound,
  clipsIn,
  cloneJson,
  closedUp,
  completeOp,
  createPlayback,
  cutCaptions,
  cutMark,
  cutOf,
  cutState,
  deepEqual,
  earlierVoices,
  emptyStory,
  enumerateRoutes,
  explore,
  findingText,
  forFile,
  fromFile,
  goOn,
  hasLoop,
  hasPictures,
  hasTimer,
  hueOf,
  inLanguage,
  invertOp,
  isAddress,
  isDoubtful,
  isExtension,
  isFilm,
  isLanguageTag,
  isNewer,
  isPackagePath,
  isSeen,
  isSetback,
  judge,
  lastChoice,
  layers,
  leadsTo,
  linesOf,
  links,
  maybeSaidBy,
  namesIn,
  narrated,
  narratorIn,
  nearest,
  nextNodeId,
  openStory,
  overPicture,
  packageGaps,
  parseOp,
  parseOps,
  parseVtt,
  people,
  peopleWith,
  pickLanguage,
  pickText,
  pictureAt,
  pictureSeconds,
  placeOf,
  playProblems,
  reachable,
  readPlaces,
  readingSeconds,
  resolveLayout,
  roomBeside,
  routeSteps,
  safeLook,
  saidCaptions,
  sentence,
  shownLine,
  sortFindings,
  nameOf as speakerOf,
  stepPlayback,
  storyRoom,
  storyStats,
  successors,
  summarizeFindings,
  toldIn,
  tongues,
  undoOps,
  unknownSpeakers,
  unquoted,
  unvoiced,
  upgradeManifest,
  validate,
  validateStory,
  voiceFromWords,
  voiceInWords,
  voiceLines,
  voicesIn,
  walkStory,
  waysKey,
  waysOn,
  weigh,
  whoSpeaks,
  withClipSounds,
  withNames,
  wordsOps,
  wordsUnder
};
