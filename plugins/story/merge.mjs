/**
 * Three versions of a story made one: field by field, pictures by their place, and the lines of a text one by one, so that taking the
 * assistant's turn back leaves what somebody else changed in the same scene. Where both changed the same thing, ours stays (`clash`), and
 * `lost` are the lines of theirs that are not in it then: whoever wrote them is to hear of it.
 */
import { forFile, fromFile } from './core.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What turns the lines `from` into `to`: [first line, line after the last, what stands there instead], from the longest rows of lines both have. */
function changes(from, to) {
  const table = Array.from({ length: from.length + 1 }, () => new Uint16Array(to.length + 1));
  for (let i = from.length - 1; i >= 0; i -= 1)
    for (let j = to.length - 1; j >= 0; j -= 1)
      table[i][j] = from[i] === to[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < from.length || j < to.length) {
    if (i < from.length && j < to.length && from[i] === to[j]) {
      i += 1;
      j += 1;
      continue;
    }
    const [a, c] = [i, j];
    while (i < from.length || j < to.length) {
      if (i < from.length && j < to.length && from[i] === to[j]) break;
      if (j >= to.length || (i < from.length && table[i + 1][j] >= table[i][j + 1])) i += 1;
      else j += 1;
    }
    out.push([a, i, to.slice(c, j)]);
  }
  return out;
}
/** The lines of a text two people have changed, also when one of them put a line in or took one out. Two lines put in at the same place both stay. */
function lines(base, ours, theirs, clash) {
  const mine = changes(base, ours);
  const yours = changes(base, theirs);
  const taken = [];
  for (const [from, to, instead] of yours) {
    const against = mine.filter(([a, b]) => (from === to || a === b ? from < b && a < to : a < to && from < b));
    if (!against.length) {
      taken.push([from, to, instead, 1]);
      continue;
    }
    if (
      against.every(([, , other]) => instead.every((line) => other.includes(line))) &&
      against.length === 1 &&
      same(against[0], [from, to, instead])
    )
      continue; // both did the same
    clash(instead.filter((line) => !ours.includes(line)));
  }
  const all = [...mine.map((one) => [...one, 0]), ...taken].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[3] - b[3]);
  const out = [];
  let at = 0;
  for (const [from, to, instead] of all) {
    out.push(...base.slice(at, Math.max(at, from)), ...instead);
    at = Math.max(at, to);
  }
  return [...out, ...base.slice(at)];
}

export function mergeStory(base, ours, theirs) {
  let clash = false;
  const lost = [];
  const one = (b, o, t) => {
    if (same(o, t) || same(t, b)) return o;
    if (same(o, b)) return t;
    if ([b, o, t].every(plain))
      return Object.fromEntries(
        [...new Set([...Object.keys(o), ...Object.keys(t)])].flatMap((key) => {
          const v = one(b[key], o[key], t[key]);
          return v === undefined ? [] : [[key, v]];
        }),
      );
    if ([b, o, t].every((v) => typeof v === 'string') && [b, o, t].some((v) => v.includes('\n')))
      return lines(...[b, o, t].map((v) => v.split('\n')), (gone) => {
        clash = true;
        lost.push(...gone.filter((line) => line.trim()));
      }).join('\n');
    if ([b, o, t].every(Array.isArray) && b.length === o.length && o.length === t.length) return b.map((_, i) => one(b[i], o[i], t[i]));
    clash = true;
    if (typeof t === 'string' && t.trim()) lost.push(t.trim());
    return o;
  };
  try {
    /* one of them may be older than the form a story has in its file today */
    return { text: `${JSON.stringify(forFile(one(...[base, ours, theirs].map((v) => fromFile(JSON.parse(v))))), null, 1)}\n`, clash, lost };
  } catch {
    return null;
  }
}
