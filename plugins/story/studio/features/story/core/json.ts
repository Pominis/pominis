/**
 * JSON helpers shared by the story core. Maps keyed by user data (node ids,
 * extension keys) are read through `hasOwn` / `own` so that ids such as
 * "constructor" never resolve to Object.prototype members, and copies are made
 * with data properties so that a "__proto__" key stays plain data.
 */
import type { JsonObject } from "./format.ts";

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** The own property `key`, or undefined. */
export function own<T>(target: Record<string, T>, key: string): T | undefined {
  return hasOwn(target, key) ? target[key] : undefined;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Deep copy of JSON data (plain objects, arrays, primitives). */
export function cloneJson<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item)) as T;
  if (isObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneJson(item)])) as T;
  }
  return value;
}

/** Structural equality of JSON data; object key order is ignored. */
export function deepEqual(a: unknown, b: unknown): boolean {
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

/** RFC 6901 JSON Pointer of `key` below `base` ("" is the document root). */
export function pointer(base: string, key: string | number): string {
  return `${base}/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`;
}

// The same character set is spelled out in the Python validator, so "blank" means the same thing on both sides.
const BLANK = /^[ \t\n\v\f\r\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$/;

export function isBlank(value: string): boolean {
  return BLANK.test(value);
}

/** Ordinal string comparison (stable across languages for ASCII ids). */
export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// A UTF-16 surrogate without its partner: valid in a JS string and as a JSON escape, but not storable as UTF-8.
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

/**
 * Values no file can hold, anywhere in `value`: numbers that are not finite
 * (`1e999` parses to Infinity), text or keys with half a character, and an
 * object that contains itself. Iterative, so deep nesting cannot overflow the
 * stack. `levels`: what lies deeper is not looked at, and said once (`depth`):
 * a reader in another language may not survive it.
 */
export function unstorable(value: unknown, levels = Infinity): Array<{ place: string; broken: "number" | "text" | "tree" | "depth" }> {
  const found: Array<{ place: string; broken: "number" | "text" | "tree" | "depth" }> = [];
  const open = new Set<object>(); // the objects one is in: as many as levels
  const stack: Array<{ value: unknown; place: string } | { leave: object }> = [{ value, place: "" }];
  while (stack.length) {
    const item = stack.pop()!;
    if ("leave" in item) {
      open.delete(item.leave);
      continue;
    }
    const { value: current, place } = item;
    if (typeof current === "number") {
      if (!Number.isFinite(current)) found.push({ place, broken: "number" });
    } else if (typeof current === "string") {
      if (LONE_SURROGATE.test(current)) found.push({ place, broken: "text" });
    } else if (typeof current === "object" && current !== null) {
      if (open.has(current)) {
        found.push({ place, broken: "tree" });
        continue;
      }
      if (open.size >= levels) {
        if (!found.some(({ broken }) => broken === "depth")) found.push({ place, broken: "depth" });
        continue;
      }
      open.add(current);
      stack.push({ leave: current });
      for (const [key, child] of Object.entries(current)) {
        const at = pointer(place, key);
        if (LONE_SURROGATE.test(key)) found.push({ place: at, broken: "text" });
        stack.push({ value: child, place: at });
      }
    }
  }
  return found;
}
