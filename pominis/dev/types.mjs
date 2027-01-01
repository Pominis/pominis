// pominis/dev/sandbox.sh run node pominis/dev/types.mjs: the type check of our pages (pominis/tsconfig.json), as the build sees them: their
// files as our rules make them, and the parts of our page that plugins/story/build.mjs puts in place of others. Only our files are judged.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES, ruled as made } from '../page/rules.mjs';
import { OURS, inPlace } from '../../plugins/story/places.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const store = join(root, 'node_modules/.pnpm');
const ts = createRequire(import.meta.url)(
  join(
    store,
    readdirSync(store).find((one) => one.startsWith('typescript@')),
    'node_modules/typescript',
  ),
);
const at = join(root, 'pominis/tsconfig.json');
const { options, fileNames } = ts.parseJsonConfigFileContent(
  ts.readConfigFile(at, ts.sys.readFile).config,
  ts.sys,
  dirname(at),
  undefined,
  at,
);
const ruled = new Map();
for (const rule of RULES)
  if (/\.tsx?$/.test(rule.file)) {
    const file = join(root, rule.file);
    ruled.set(file, made(ruled.get(file) ?? readFileSync(file, 'utf8'), rule));
  }
const host = ts.createCompilerHost(options);
const read = host.getSourceFile;
host.getSourceFile = (file, target, ...rest) =>
  ruled.has(file) ? ts.createSourceFile(file, ruled.get(file), target, true) : read.call(host, file, target, ...rest);
const beside = join(root, 'packages/openfilm/studio/ui/src/pominis.ts'); // a package our page takes is the one of theirs
const cache = ts.createModuleResolutionCache(root, (one) => one, options);
const CHAT = join(root, 'apps/desktop/chat/src/');
host.resolveModuleNameLiterals = (names, from, redirected, now) =>
  names.map(({ text }) => {
    if (text.startsWith('@/') && from.startsWith(CHAT)) text = `./${relative(dirname(from), join(CHAT, text.slice(2)))}`; // `@/` is the tree of the file that says it, as their build has it (apps/desktop/shell/vite.config.ts)
    const ours = OURS[text.replace(/^ours:/, '')];
    const place = text.startsWith('ours:') ? ours : inPlace(text, from);
    const whole = /^(?:\.\.\/)+(pominis\/.+\.mjs)$/.exec(text)?.[1]; // links.ts stands in place of a file of theirs, and leads on from there
    if (whole && from.startsWith(join(root, 'pominis/page')))
      return { resolvedModule: { resolvedFileName: join(root, whole), extension: ts.Extension.Mjs } };
    if (place) return { resolvedModule: { resolvedFileName: place, extension: ts.Extension[/x$/.test(place) ? 'Tsx' : 'Ts'] } };
    const found = ts.resolveModuleName(text, from, now, host, cache, redirected);
    const { resolvedModule } =
      found.resolvedModule || text.startsWith('.') ? found : ts.resolveModuleName(text, beside, now, host, cache, redirected);
    if (!resolvedModule) return found;
    // a package named by its folder: what it needs itself lies beside where it really is, else all of it would pass as `any`
    return { resolvedModule: { ...resolvedModule, resolvedFileName: ts.sys.realpath(resolvedModule.resolvedFileName) } };
  });
const mine = (file) => /^(plugins\/story|pominis|story-kit)\//.test(relative(root, file));
const program = ts.createProgram(
  fileNames.filter((one) => existsSync(one)),
  options,
  host,
);
const files = program.getSourceFiles().filter((one) => mine(one.fileName) || ruled.has(one.fileName));
const wrong = [
  ...program.getOptionsDiagnostics(),
  ...files.flatMap((one) =>
    [...program.getSyntacticDiagnostics(one), ...program.getSemanticDiagnostics(one)].filter(
      ({ code }) => mine(one.fileName) || code !== 6133, // what a rule of ours leaves without use in a file of theirs is no fault
    ),
  ),
];
for (const one of wrong) {
  const place = one.file && one.file.getLineAndCharacterOfPosition(one.start);
  console.log(
    `${one.file ? `${relative(root, one.file.fileName)}:${place.line + 1}` : 'config'} TS${one.code} ${ts
      .flattenDiagnosticMessageText(one.messageText, ' ')
      .slice(0, 400)}`,
  );
}
console.log(wrong.length ? `${wrong.length} types are wrong` : `${files.length} files, every type holds`);
if (wrong.length) process.exitCode = 1;
