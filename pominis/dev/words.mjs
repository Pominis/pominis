/**
 * What the Studio says in one language and not in another: node pominis/dev/words.mjs. Ours stand in Chinese and English where they are used and in Japanese,
 * Korean and Spanish beside it or in a file of their own (plugins/story/speak.mjs); a sentence somebody has added in two languages only is said in English
 * in the others until it stands there, too, and this names it. Read from the sources, nothing is run.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const store = join(root, 'node_modules/.pnpm');
const ts = createRequire(import.meta.url)(
  join(
    store,
    readdirSync(store).find((one) => one.startsWith('typescript@')),
    'node_modules/typescript',
  ),
);
const OTHERS = ['ja', 'ko', 'es'];
const parsed = new Map();
const source = (file) => {
  if (!parsed.has(file))
    parsed.set(file, ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return parsed.get(file);
};
const each = (node, see) => {
  see(node);
  ts.forEachChild(node, (one) => each(one, see));
};
const nameOf = (one) => (one.name && (ts.isStringLiteralLike(one.name) || ts.isIdentifier(one.name)) ? one.name.text : null);
/** Its keys, those of an object in it with the way there. */
const keysOf = (object, under = '') =>
  object.properties.flatMap((one) => {
    const name = nameOf(one);
    if (name === null) return [];
    const inner = literal(one.initializer);
    return inner ? keysOf(inner, `${under}${name}.`) : [`${under}${name}`];
  });
const literal = (node) => {
  let now = node;
  while (now && (ts.isAsExpression(now) || ts.isSatisfiesExpression?.(now) || ts.isParenthesizedExpression(now))) now = now.expression;
  return now && ts.isObjectLiteralExpression(now) ? now : null;
};
const constant = (file, name) => {
  let found = null;
  each(source(file), (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText() === name) found ??= literal(node.initializer);
  });
  return found;
};
const part = (object, name) => literal(object?.properties.find((one) => nameOf(one) === name)?.initializer);
/** Every table: where its English stands, and where the others are. */
const PAGE = 'plugins/story/src/';
const TABLES = [
  ...[
    ['around', 'i18n.ts', 'AROUND'],
    ['making', 'makingWords.ts', 'EN'],
    ['sound', 'makingWords.ts', 'SOUND_EN'],
    ['share', 'share.tsx', 'EN'],
    ['publish', 'publish.tsx', 'EN'],
    ['cutting', 'cutting.tsx', 'EN'],
    ['auto', 'auto.tsx', 'EN'],
    ['settings', 'settings.tsx', 'EN'],
    ['models', 'models.tsx', 'WORDS'],
    ['whatif', 'whatif.tsx', 'WORDS'],
    ['tongues', 'tongues.tsx', 'EN'],
    ['version', 'version.tsx', 'WORDS'],
  ].map(([name, file, what]) => ({ name, file: PAGE + file, what, words: `${PAGE}words/` })),
  ...[
    ['first', 'FirstPage.tsx'],
    ['key', 'OneKey.tsx'],
    ['version', 'Version.tsx'],
    ['stage', 'Stage.tsx'],
    ['mine', 'MyStories.tsx'],
  ].map(([name, file]) => ({ name, file: `pominis/page/${file}`, what: 'WORDS', words: 'pominis/page/words/' })),
];
/** { file, line, what, lacks }: a sentence, and the languages it does not stand in. */
export function missing() {
  const found = [];
  for (const { name, file, what, words } of TABLES) {
    const table = constant(file, what);
    const english = part(table, 'en') ?? table;
    for (const tongue of OTHERS) {
      const have = new Set(keysOf(part(constant(`${words}${tongue}.ts`, tongue), name) ?? { properties: [] }));
      for (const key of keysOf(english)) if (!have.has(key)) found.push({ file, what: `${name}.${key}`, lacks: [tongue] });
    }
  }
  const files = ['plugins/story', 'pominis/page', 'pominis/web', 'pominis/money'].flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
      .filter(
        (one) =>
          one.isFile() &&
          /\.(ts|tsx|mjs)$/.test(one.name) &&
          !/\/(node_modules|test|dist|words|messages)(\/|$)/.test(one.parentPath) &&
          !/^(core|theirs|table|rules)\.mjs$/.test(one.name),
      )
      .map((one) => relative(root, join(one.parentPath, one.name))),
  );
  for (const file of files)
    if (/\ben\b/.test(readFileSync(join(root, file), 'utf8')))
      each(source(file), (node) => {
        if (!ts.isCallExpression(node)) return;
        const object = node.arguments.map(literal).find((one) => one && part_(one, 'zh') && part_(one, 'en'));
        if (!object) return;
        if (object.properties.some(ts.isSpreadAssignment)) return;
        const english = part_(object, 'en').initializer?.getText() ?? '';
        const lacks = OTHERS.filter((one) => !part_(object, one));
        if (lacks.length && /[a-z]{2}/i.test(english.replace(/\$\{[^}]*\}|^\w+ \?/g, '')))
          found.push({
            file,
            line: source(file).getLineAndCharacterOfPosition(node.getStart()).line + 1,
            what: english.slice(0, 80),
            lacks,
          });
      });
  return found;
}
const part_ = (object, name) => object.properties.find((one) => nameOf(one) === name);

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = missing();
  for (const { file, line, what, lacks } of all) console.log(`${file}${line ? `:${line}` : ''} ${what}: not in ${lacks.join(', ')}`);
  console.log(all.length ? `${all.length} sentences are said in English there` : 'every sentence stands in all five languages');
}
