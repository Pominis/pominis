/**
 * What a check can say. Codes and places are the stable contract; the sentences
 * are in the page's own catalogues (`story.finding.<code>`), in five languages.
 *
 * `place` is a JSON Pointer to the exact spot ("/nodes/c1/options/0/to"), so a
 * program can act on it; `node` and `option` name the same spot for people.
 * `fix`, where one exists, is a JSON Patch (RFC 6902) that removes the finding.
 */
import { compareText, isObject, own } from "./json.ts";
import { TIMEOUT } from "./format.ts";

/** Rules of sections 2 to 5 of the format: one code each. All are errors but `shape_unknown_field`: it is a slip of the pen, or a field of a newer story, which players ignore. */
export const SHAPE_CODES = [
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
  "shape_voice_lines",
] as const;

/** What the walk over every state finds (section 7), errors first. */
export const WALK_ERRORS = ["dead_end", "dead_end_fallback", "never_ends", "instant_loop", "no_option"] as const;
export const WALK_WARNINGS = [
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
  "not_fully_checked",
] as const;

/** What only the Studio asks for before publishing; not part of the format. */
export const STUDIO_CODES = [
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
  "route_untested",
] as const;

export const FINDING_CODES = [...SHAPE_CODES, ...WALK_ERRORS, ...WALK_WARNINGS, ...STUDIO_CODES] as const;
export type FindingCode = (typeof FINDING_CODES)[number];
export type FindingLevel = "error" | "warning";

export interface Patch {
  op: "add" | "remove" | "replace";
  path: string;
  value?: unknown;
}

export interface Finding {
  code: FindingCode;
  level: FindingLevel;
  place: string;
  node?: string;
  /** Option id, outcome id or "timeout". */
  option?: string;
  params?: Record<string, unknown>;
  fix?: Patch[];
}

function unescape(part: string): string {
  return part.replaceAll("~1", "/").replaceAll("~0", "~");
}

/** The node, and the option or outcome, that a place lies in; "/start" is the node the story starts with. */
function locate(doc: unknown, place: string): { node?: string; option?: string } {
  const [, top, id, list, key] = place.split("/");
  if (place === "/start" && isObject(doc) && typeof doc.start === "string") return { node: doc.start };
  if (!["nodes", "clips", "pictures", "sounds", "voices"].includes(top) || id === undefined) return {};
  const node = unescape(id); // clips, pictures, sounds and voices have the id of their node
  if (top !== "nodes") return { node };
  if (list === TIMEOUT) return { node, option: TIMEOUT };
  if (key === undefined || (list !== "options" && list !== "outcomes")) return { node };
  if (list === "outcomes") return { node, option: unescape(key) };
  const nodes = isObject(doc) && isObject(doc.nodes) ? doc.nodes : {};
  const found = own(nodes, node);
  const option = isObject(found) && Array.isArray(found.options) ? found.options[Number(key)] : undefined;
  return isObject(option) && typeof option.id === "string" ? { node, option: option.id } : { node };
}

export function finding(
  doc: unknown,
  level: FindingLevel,
  code: FindingCode,
  place: string,
  params?: Record<string, unknown>,
  fix?: Patch[],
): Finding {
  const out: Finding = { code, level, place, ...locate(doc, place) };
  if (params && Object.keys(params).length) out.params = params;
  if (fix) out.fix = fix;
  return out;
}

/** The rules of the form first, then errors, then the order of the codes, then the place. */
export function sortFindings(findings: readonly Finding[]): Finding[] {
  const rank = (item: Finding) => {
    const at = FINDING_CODES.indexOf(item.code);
    return (item.level === "error" || at < SHAPE_CODES.length ? 0 : 1000) + at;
  };
  const detail = (item: Finding) => String(item.params?.route ?? item.params?.words ?? item.params?.language ?? "");
  return [...findings].sort((a, b) => rank(a) - rank(b) || compareText(a.place, b.place) || compareText(detail(a), detail(b)));
}

export function summarizeFindings(findings: readonly Finding[]): { errors: number; warnings: number } {
  const errors = findings.filter((item) => item.level === "error").length;
  return { errors, warnings: findings.length - errors };
}
