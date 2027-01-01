/** REUSE.toml, read for rights.mjs and for the kit's test (story-kit/test/source.test.mjs). */
/** As much of TOML as REUSE.toml needs: tables, texts, lists of texts. */
export function rules(text) {
  const out = [];
  let list = null;
  const bare = (line) => line.replace(/^((?:[^"#]|"[^"]*")*)#.*$/, '$1').trim();
  for (const line of text.split('\n').map(bare)) {
    if (!line) continue;
    if (line === '[[annotations]]') out.push({});
    else if (list) {
      list.push(...[...line.matchAll(/"([^"]*)"/g)].map((hit) => hit[1]));
      if (line.endsWith(']')) list = null;
    } else {
      const [, key, value] = /^([\w-]+)\s*=\s*(.*)$/.exec(line) ?? [];
      if (!key || !out.length) continue;
      const texts = [...value.matchAll(/"([^"]*)"/g)].map((hit) => hit[1]);
      out.at(-1)[key] = texts;
      if (value.startsWith('[') && !value.endsWith(']')) list = texts;
    }
  }
  return out.map((one) => ({
    paths: one.path,
    whose: one['SPDX-FileCopyrightText'],
    licence: one['SPDX-License-Identifier'][0],
    fits: new RegExp(
      `^(?:${one.path
        .map((path) =>
          path
            .split(/(\*\*|\*)/)
            .map((part) => (part === '**' ? '.*' : part === '*' ? '[^/]*' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
            .join(''),
        )
        .join('|')})$`,
    ),
    files: 0,
    bytes: 0,
  }));
}

/** The licence of a file: of several rules that fit it the last one counts. */
export const licenceOf = (all, name) => all.findLast((one) => one.fits.test(name))?.licence ?? null;
