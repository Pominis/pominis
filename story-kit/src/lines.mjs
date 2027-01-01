/**
 * Positions in the text of a file, which parsing loses. The text must be valid JSON. Returns { lineOf, twice }.
 *   lineOf("/nodes/hall/next") → 19, the line of that place, or of its nearest parent if it does not exist;
 *   twice → [{ place, line, first }], names that occur twice in one object, with both lines. A JSON parser keeps only one of them, usually the last.
 */
export function readPlaces(/** @type {string} */ text) {
  /** @type {Map<string, number>} */
  const found = new Map();
  /** @type {{ place: string, line: number, first: number }[]} */
  const twice = [];
  let at = 0;
  let line = 1;
  const skip = () => {
    while (at < text.length && /[\s,:]/.test(text[at])) {
      if (text[at] === '\n') line += 1;
      at += 1;
    }
  };
  const word = () => {
    const from = at;
    at += 1;
    while (text[at] !== '"') at += text[at] === '\\' ? 2 : 1;
    at += 1;
    return JSON.parse(text.slice(from, at));
  };
  const value = (place) => {
    skip();
    if (!found.has(place)) found.set(place, line);
    if (text[at] === '"') word();
    else if (text[at] === '{') {
      at += 1;
      for (skip(); text[at] !== '}'; skip()) {
        const here = line;
        const inner = `${place}/${word().replaceAll('~', '~0').replaceAll('/', '~1')}`;
        if (found.has(inner)) {
          twice.push({ place: inner, line: here, first: found.get(inner) });
          for (const below of [...found.keys()]) if (below.startsWith(`${inner}/`)) found.delete(below); // what counts is the last one
        }
        found.set(inner, here);
        value(inner);
      }
      at += 1;
    } else if (text[at] === '[') {
      at += 1;
      let n = 0;
      for (skip(); text[at] !== ']'; skip()) {
        value(`${place}/${n}`);
        n += 1;
      }
      at += 1;
    } else while (at < text.length && !/[\s,\]}]/.test(text[at])) at += 1;
  };
  value('');
  const lineOf = (/** @type {string} */ place) => {
    for (let up = place; ; up = up.slice(0, up.lastIndexOf('/'))) {
      if (found.has(up)) return found.get(up);
      if (!up) return 1;
    }
  };
  return { lineOf, twice };
}
