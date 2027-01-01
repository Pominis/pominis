/**
 * core.d.mts: the types of what core.mjs promises (FUNCTIONS and VALUES of reference.mjs), made from the sources by the TypeScript compiler. It writes the declarations of
 * every module; then each promised name is followed to all it is made of, and these stand in one file, each once. The rest of core.mjs is the Studio's own and has no types.
 */
import { join } from 'node:path';
import { take } from './where.mjs';

const OPTIONS = (ts) => ({
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions: true,
  allowJs: true,
  strict: true,
  skipLibCheck: true,
  noLib: false,
  lib: ['lib.es2023.d.ts'],
  types: [],
});

/** `entry`: src/core.ts; `names`: what is promised. Gives the text of the file; a name that is not there, or two things of one name, stop the build. */
export function types(entry, names) {
  const ts = take('typescript');
  const written = new Map();
  const first = ts.createProgram([entry], { ...OPTIONS(ts), declaration: true, emitDeclarationOnly: true, outDir: join(entry, '..') });
  first.emit(undefined, () => {}, undefined, true, undefined); // reads all
  for (const source of first.getSourceFiles())
    if (!source.isDeclarationFile)
      first.emit(
        source,
        (_, text) =>
          written.set(
            source.fileName.replace(/\.(ts|mjs)$/, (_all, end) => (end === 'ts' ? '.d.ts' : '.d.mts')),
            text,
          ),
        undefined,
        true,
      );

  const host = ts.createCompilerHost(OPTIONS(ts));
  const { readFile, fileExists } = host;
  /** The declarations stand in for their sources, under the same names. */
  host.readFile = (name) => written.get(name) ?? readFile(name);
  host.fileExists = (name) =>
    written.has(name) || (!/\.(ts|mjs)$/.test(name) || /node_modules|\.d\.m?ts$/.test(name) ? fileExists(name) : false);
  host.getSourceFile = (name, how) => {
    const text = host.readFile(name);
    return text === undefined ? undefined : ts.createSourceFile(name, text, how, true);
  };
  host.resolveModuleNameLiterals = (literals, from) =>
    literals.map(({ text }) => {
      const at = join(from, '..', text).replace(/\.(ts|mjs)$/, (_all, end) => (end === 'ts' ? '.d.ts' : '.d.mts'));
      return {
        resolvedModule: written.has(at) ? { resolvedFileName: at, extension: at.endsWith('.mts') ? '.d.mts' : '.d.ts' } : undefined,
      };
    });
  const start = entry.replace(/\.ts$/, '.d.ts');
  const second = ts.createProgram([start], OPTIONS(ts), host);
  const checker = second.getTypeChecker();
  const out = new Map(); // the name → its statement
  const real = (symbol) => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
  const follow = (symbol) => {
    for (const declared of real(symbol).declarations ?? []) {
      if (!written.has(declared.getSourceFile().fileName)) continue; // of the language itself
      const node = ts.isVariableDeclaration(declared) ? declared.parent.parent : declared;
      if (!ts.isSourceFile(node.parent)) continue; // a field, a parameter: inside of something that is there already
      const { name } = real(symbol);
      const before = out.get(name);
      if (before === node) continue;
      if (before) throw new Error(`types: two things are called ${name}`);
      out.set(name, node);
      const look = (one) => {
        if (ts.isIdentifier(one)) {
          const found = checker.getSymbolAtLocation(one);
          if (found) follow(found);
        }
        ts.forEachChild(one, look);
      };
      look(node);
    }
  };
  const all = new Map(checker.getExportsOfModule(checker.getSymbolAtLocation(second.getSourceFile(start))).map((one) => [one.name, one]));
  for (const name of names) {
    if (!all.has(name)) throw new Error(`types: core.ts has no ${name}`);
    follow(all.get(name));
  }
  const text = [...out].map(([name, node]) => {
    const open = names.includes(name) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);
    const said = node
      .getFullText()
      .trim()
      .replace(
        /^(export )?(declare )?(?=(?:function|const|interface|type|class|enum) )|(?<=\*\/\s*)(export )?(declare )?(?=(?:function|const|interface|type|class|enum) )/m,
        '',
      );
    const [, remark = '', code] = /^((?:\/\*\*[^]*?\*\/\s*)?)([^]*)$/.exec(said);
    return `${remark}${open ? 'export ' : ''}${/^(interface|type) /.test(code) ? '' : 'declare '}${code}`;
  });
  return `/** The types of core.mjs, made from its sources by build.mjs. What is not named here may change. */\n${text.join(
    '\n',
  )}\nexport {};\n`;
}
