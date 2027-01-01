// pominis/dev/sandbox.sh run node pominis/dev/names.mjs: names our pages use and nobody made (esbuild builds them all the same, and the page
// goes blank when one presses there). TypeScript is asked for this one thing only, file by file, so it takes seconds and little memory.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES, ruled as made } from '../page/rules.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const store = join(root, 'node_modules/.pnpm');
const ts = createRequire(import.meta.url)(
  join(
    store,
    readdirSync(store).find((one) => one.startsWith('typescript@')),
    'node_modules/typescript',
  ),
);
const files = ['plugins/story/src', 'plugins/story/studio', 'pominis/page'].flatMap((dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile() && /\.tsx?$/.test(one.name) && !/node_modules/.test(one.parentPath))
    .map((one) => join(one.parentPath, one.name)),
);
const options = {
  noEmit: true,
  noResolve: true,
  skipLibCheck: true,
  jsx: ts.JsxEmit.ReactJSX,
  allowImportingTsExtensions: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  types: [],
};
/* their files as our rules make them: a rule may use names of theirs around it (window.mjs, useCanvas), which they may call something else one day */
const ruled = new Map();
for (const rule of RULES)
  if (/\.tsx?$/.test(rule.file)) {
    const file = join(root, rule.file);
    ruled.set(file, made(ruled.get(file) ?? readFileSync(file, 'utf8'), rule));
  }
const byRule = (file, name) =>
  RULES.some((rule) => join(root, rule.file) === file && new RegExp(`\\b${name}\\b`).test(rule.to ?? rule.first));
const host = ts.createCompilerHost(options);
const read = host.getSourceFile;
host.getSourceFile = (file, target, ...rest) =>
  ruled.has(file) ? ts.createSourceFile(file, ruled.get(file), target, true) : read.call(host, file, target, ...rest);
const program = ts.createProgram([...files, ...ruled.keys()], options, host);
const missing = [];
for (const file of [...files, ...ruled.keys()])
  for (const one of program.getSemanticDiagnostics(program.getSourceFile(file))) {
    if (![2304, 2552, 18004].includes(one.code)) continue;
    const called = /'([\w$]+)'/.exec(ts.flattenDiagnosticMessageText(one.messageText, ' '))?.[1];
    if (ruled.has(file) && !byRule(file, called)) continue;
    const at = one.file.getLineAndCharacterOfPosition(one.start);
    const said = ts.flattenDiagnosticMessageText(one.messageText, ' ');
    if (!/'(process|JSX|NodeJS|React)'/.test(said)) missing.push(`${relative(root, file)}:${at.line + 1} ${said}`);
  }
// and what one of our files takes from another that does not give it
const gives = new Map();
const exported = (file) => {
  if (!gives.has(file)) {
    const source = program.getSourceFile(file);
    const names = new Set();
    let all = !source;
    source?.forEachChild((node) => {
      if (ts.isExportDeclaration(node)) {
        if (!node.exportClause) all = true;
        else if (ts.isNamedExports(node.exportClause)) node.exportClause.elements.forEach((one) => names.add(one.name.text));
        else names.add(node.exportClause.name.text);
      } else if (node.modifiers?.some((one) => one.kind === ts.SyntaxKind.ExportKeyword)) {
        if (node.declarationList) {
          const add = (name) => (ts.isIdentifier(name) ? names.add(name.text) : name.elements.forEach((one) => one.name && add(one.name)));
          node.declarationList.declarations.forEach((one) => add(one.name));
        } else if (node.name) names.add(node.name.text);
      }
    });
    gives.set(file, { names, all });
  }
  return gives.get(file);
};
for (const file of files)
  program.getSourceFile(file).forEachChild((node) => {
    if (!ts.isImportDeclaration(node) || !node.importClause?.namedBindings || !ts.isNamedImports(node.importClause.namedBindings)) return;
    const from = node.moduleSpecifier.text;
    if (!from.startsWith('.')) return;
    const host = from.endsWith('/host.ts') && file.includes('/studio/');
    const { names, all } = exported(host ? join(root, 'plugins/story/src/host.ts') : join(dirname(file), from));
    if (all) return;
    for (const one of node.importClause.namedBindings.elements)
      if (!node.importClause.isTypeOnly && !one.isTypeOnly && !names.has((one.propertyName ?? one.name).text))
        missing.push(`${relative(root, file)} takes ${(one.propertyName ?? one.name).text} from ${from}, which has none`);
  });
// and a text that is asked for by its name and stands in no catalogue: the person would read the name
const texts = new Set();
for (const file of files.filter((one) => /\/i18n\/messages\/en-US\//.test(one))) {
  const see = (node) => {
    if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)) texts.add(node.name.text);
    ts.forEachChild(node, see);
  };
  see(program.getSourceFile(file));
}
for (const key of Object.keys(JSON.parse(readFileSync(join(root, 'plugins/story/player/words/en.json'), 'utf8'))))
  texts.add(`story.player.${key}`);
for (const file of files.filter((one) => /plugins\/story/.test(one))) {
  const asks = (text, node) => {
    if (/^[a-z]\w*(\.[\w-]+)+$/i.test(text) && !texts.has(text))
      missing.push(
        `${relative(root, file)}:${
          program.getSourceFile(file).getLineAndCharacterOfPosition(node.pos).line + 1
        } asks for the text ${text}, which nobody has written`,
      );
  };
  const see = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(t|tNow)$/.test(node.expression.text) && node.arguments[0]) {
      const ask = (one) => {
        if (ts.isStringLiteralLike(one)) asks(one.text, one);
        else if (ts.isConditionalExpression(one)) {
          ask(one.whenTrue);
          ask(one.whenFalse);
        }
      };
      ask(node.arguments[0]);
    }
    ts.forEachChild(node, see);
  };
  see(program.getSourceFile(file));
}
console.log(
  missing.length ? missing.join('\n') : `${files.length} files of ours and ${ruled.size} of theirs with our rules, every name is there`,
);
process.exit(missing.length ? 1 : 0);
