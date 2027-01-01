/**
 * What a newer OpenFilm would cost, before anything of it runs: `git fetch upstream --tags`, then
 *   node pominis/dev/update.mjs [version]       a tag, a commit or a branch of theirs; without a word their newest commit (upstream/main)
 * It reads git and our own rules, no code of theirs, and takes seconds. "BAD" is to be repaired, "read" to be read before the new code is started
 * even in the sandbox. Then: a working tree and a branch, git merge <version>, pominis/dev/link.sh (or install), build.sh light, test.sh, their-tests.sh,
 * walk.sh. OPENFILM_BASE: the version we stand on, when git cannot say it (going to an older one).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OURS, RULES as PAGE, holds, ruled } from '../page/rules.mjs';
import { RULES as APP } from '../app/rules.mjs';
import { RULES as NAMES } from '../app/names.mjs';
/** The rules of the page, of our name (../app/names.mjs) and of the app (../app/rules.mjs) that stand on files of theirs. */
const RULES = [...PAGE, ...NAMES, ...APP.filter((rule) => !rule.file.startsWith('plugins/story/') && !/pominis/.test(rule.from ?? ''))];
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const git = (...args) => {
  try {
    return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    return e.status === 1 ? String(e.stdout ?? '') : null;
  }
};
const to = git('rev-parse', '--verify', '-q', `${process.argv[2] ?? 'upstream/main'}^{commit}`)?.trim();
if (!to) {
  console.log(`no such version: ${process.argv[2] ?? 'upstream/main'} (git fetch upstream?)`);
  process.exit(2);
}
const base = git('rev-parse', '-q', '--verify', `${process.env.OPENFILM_BASE ?? git('merge-base', 'HEAD', to).trim()}^{commit}`).trim();
let bad = 0;
const say = (ok, what, list = []) => {
  if (ok === false) bad += list.length || 1;
  console.log(
    `${ok === false ? 'BAD ' : ok === null ? 'read' : 'ok  '} ${what}${
      list.length ? `\n${list.map((one) => `       ${String(one).slice(0, 230)}`).join('\n')}` : ''
    }`,
  );
};
const files = new Map();
const at = (file, ref = to) => {
  const key = `${ref}:${file}`;
  if (!files.has(key)) files.set(key, git('show', key));
  return files.get(key);
};
const lines = (text) =>
  String(text ?? '')
    .split('\n')
    .filter(Boolean);
const code = ['*.mjs', '*.js', '*.cjs', '*.ts', '*.tsx', '*.sh', ':!*test*', ':!*/bench-*'];

// ── how far ──
const tag = (ref) => git('describe', '--tags', '--always', ref).trim();
const commits = lines(git('log', '--format=%h %s', `${base}..${to}`));
if (base === to) {
  console.log(`nothing newer: we stand on ${tag(base)}`);
  process.exit(0);
}
console.log(`${tag(base)} -> ${tag(to)}, ${commits.length} commits, ${git('diff', '--shortstat', base, to).trim()}`);

// ── to be read before it runs ──
const manifests = lines(git('diff', '--name-only', base, to, '--', '*package.json'));
const json = (file, ref) => {
  try {
    return JSON.parse(at(file, ref)) ?? {};
  } catch {
    return {};
  }
};
const INSTALL = ['preinstall', 'install', 'postinstall', 'prepare', 'prepublish', 'prepack'];
const deps = (one) => ({ ...one.dependencies, ...one.optionalDependencies, ...one.devDependencies });
const scripts = manifests.flatMap((f) =>
  INSTALL.flatMap((s) =>
    json(f, base).scripts?.[s] === json(f, to).scripts?.[s] ? [] : [`${f} ${s}: ${json(f, to).scripts?.[s] ?? '(gone)'}`],
  ),
);
say(scripts.length ? null : true, scripts.length ? 'scripts that run at install' : 'no new script runs at install', scripts);
const packages = (ref) =>
  new Set(
    [
      ...(at('pnpm-lock.yaml', ref) ?? '')
        .split(/^packages:$/m)
        .at(-1)
        .split(/^snapshots:$/m)[0]
        .matchAll(/^ {2}'?([^\s'].*?)'?:$/gm),
    ].map((m) => m[1]),
  );
const [had, has] = [packages(base), packages(to)];
const fresh = [...has].filter((one) => !had.has(one));
const named = manifests.flatMap((f) =>
  Object.entries(deps(json(f, to)))
    .filter(([name]) => !(name in deps(json(f, base))) && !/^workspace:/.test(deps(json(f, to))[name]))
    .map(([name, v]) => `${f}: ${name} ${v}`),
);
say(
  fresh.length ? null : true,
  fresh.length ? `${fresh.length} packages to download (pominis/dev/link.sh own)` : 'no package to download: link.sh is enough',
  [...named, ...(fresh.length ? [fresh.slice(0, 12).join(', ')] : [])],
);
const addresses = (ref) =>
  new Set(
    lines(git('grep', '-hoE', 'https?://[A-Za-z0-9._-]+', ref, '--', ...code, '*.json', ':!pnpm-lock.yaml')).map((one) =>
      one.replace(/^.*?(https?:)/, '$1'),
    ),
  );
const [knew, knows] = [addresses(base), addresses(to)];
const calls = [...knows].filter((one) => !knew.has(one));
say(calls.length ? null : true, calls.length ? 'new addresses in the code' : 'no new address', calls.length ? [calls.join(' ')] : []);
const legal = lines(
  git('diff', '--stat', base, to, '--', '*LICENSE*', '*TRADEMARK*', '*NOTICE*', '.npmrc', 'patches', 'pnpm-workspace.yaml'),
);
say(
  legal.length ? null : true,
  legal.length ? 'licence, trademark or install settings changed' : 'licence, trademark and install settings as before',
  legal.slice(0, -1),
);
const starts = lines(git('diff', '-U0', base, to, '--', ...code)).filter(
  (one) =>
    /^\+(?!\+)/.test(one) &&
    /(?<![.\w])(spawn|exec|execFile|execSync|spawnSync|execFileSync|fork)\(|\beval\(|new Function\(|homedir\(\)/.test(one) &&
    !/\(['"]ff(mpeg|probe)['"]/.test(one),
);
say(
  starts.length ? null : true,
  `${starts.length} new lines that start a program (ffmpeg aside), run text as code or look into the home folder`,
  starts.slice(0, 40).map((one) => one.slice(1).trim()),
);

// ── what merges and what does not ──
const merged = git('merge-tree', '--write-tree', '--name-only', `--merge-base=${base}`, 'HEAD', to) ?? '';
const DOOR = /\b(README(\.zh-CN)?|CONTRIBUTING|SECURITY|CODE_OF_CONDUCT)\.md$/;
/* the front door is ours and stays so (CHANGES.md) */ const all = lines(merged).filter((one) => one.startsWith('CONFLICT'));
const clash = all.filter((one) => !DOOR.test(one));
if (all.length > clash.length)
  say(
    null,
    'the front door: ours stay (git checkout --ours, CHANGES.md)',
    all.filter((one) => DOOR.test(one)),
  );
say(clash.length === 0, clash.length ? 'conflicts' : 'git merges without a conflict', clash);
const marked = lines(git('grep', '-l', 'pominis:', 'HEAD', '--', 'apps', 'packages', 'plugins', ':!plugins/story', ':!plugins/play')).map(
  (one) => one.slice(5),
);
const both = lines(git('diff', '--name-only', base, to, '--', ...marked));
if (both.length) say(null, 'files in which we have changed a line and they others', both);

// ── the rules of the page and of the app ──
const words = (text) => new Set(text.match(/[\w$.]{3,}|[\u4e00-\u9fff]+/g) ?? []);
const nearest = (text, from) => {
  const want = words(from);
  let best = [0, 'nothing like it'];
  text.split('\n').forEach((line, n) => {
    let hit = 0;
    const got = words(line);
    for (const one of want) if (got.has(one)) hit += 1;
    if (hit > best[0]) best = [hit, `now line ${n + 1}: ${line.trim().slice(0, 190)}`];
  });
  return best[1];
};
const texts = new Map();
const lost = [];
for (const rule of RULES) {
  if (!texts.has(rule.file)) texts.set(rule.file, at(rule.file));
  const text = texts.get(rule.file);
  if (text === null) {
    lost.push(`${rule.file} is gone (${(rule.from ?? rule.first).slice(0, 60)})`);
    continue;
  }
  if (!holds(text, rule)) {
    lost.push(`${rule.file}: ${JSON.stringify(rule.from.slice(0, 130))}`, `    ${nearest(text, rule.from)}`);
    continue;
  }
  texts.set(rule.file, ruled(text, rule));
}
say(
  !lost.length,
  lost.length
    ? 'rules of the page and the app that no longer find their text (each with the line it may be now)'
    : `all ${RULES.length} rules of the page and the app find their text`,
  lost,
);
if (lost.length) bad -= lost.filter((one) => one.startsWith('    ')).length;
/* A rule may find its text and no longer do its work, because the lines beside it are others: once what is chosen on the board would have stayed out of every message, and nothing would have said so */
const beside = RULES.flatMap((rule) => {
  const text = at(rule.file);
  const from = rule.first === undefined && text ? text.indexOf(rule.from) : -1;
  if (from < 0) return [];
  const line = text.slice(0, from).split('\n').length;
  const last = line + rule.from.trimEnd().split('\n').length - 1;
  const theirs = [...git('diff', '-U0', base, to, '--', rule.file).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)];
  return theirs.some(([, n, many]) => Number(n) <= last + 2 && line <= Number(n) + Number(many ?? 1) + 1)
    ? [`${rule.file} line ${line}: ${rule.from.trim().split('\n')[0].slice(0, 110)}`]
    : [];
});
if (beside.length) say(null, 'rules that find their text, beside lines that are new: do they still do their work?', beside);
const replaced = Object.keys(OURS).filter((file) => at(file, base) !== at(file));
if (replaced.length)
  say(
    null,
    'files we replace whole, changed by them: what is new in them we do not have',
    replaced.map((file) => `${file}: ${git('diff', '--shortstat', base, to, '--', file).trim()}`),
  );

// ── what our own files take from theirs ──
const own = ['pominis/page', 'pominis/web', 'pominis/money', 'plugins/story', 'plugins/play'].flatMap((dir) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter(
      (one) =>
        one.isFile() &&
        /\.(tsx?|mjs|css)$/.test(one.name) &&
        !/node_modules|\/dist|\/test/.test(one.parentPath) &&
        !/^(core|parts)\.mjs$|^rules\.mjs$|^window\.mjs$/.test(one.name),
    )
    .map((one) => posix.join(one.parentPath.slice(root.length + 1), one.name)),
);
const mine = own.map((file) => [file, readFileSync(join(root, file), 'utf8')]);
const doors = json('packages/openfilm/package.json', to).exports ?? {};
const page = Object.fromEntries(
  [
    ...(at('packages/openfilm/studio/ui/workbenches.ts') ?? '').matchAll(
      /^ {2}'(openfilm\/studio[^']*)': \['[^']*', at\('\.\/([^']+)'\)/gm,
    ),
  ].map((m) => [m[1], `studio/ui/${m[2]}`]),
);
/* what the page itself gives its plugins */ const door = (name) => {
  if (page[name]) return page[name];
  for (const [key, value] of Object.entries(doors)) {
    const target = typeof value === 'string' ? value : value?.default ?? value?.import;
    if (`openfilm${key.slice(1)}` === name) return target;
    const star = key.indexOf('*');
    if (star > 0 && name.startsWith(`openfilm${key.slice(1, star)}`))
      return target?.replace('*', name.slice(`openfilm${key.slice(1, star)}`.length));
  }
  return null;
};
const gives = (file, seen = new Set()) => {
  const names = new Set();
  if (seen.has(file)) return names;
  seen.add(file);
  const text = at(file);
  if (text === null) return null;
  for (const m of text.matchAll(
    /^export\s+(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:const|let|var|function\*?|class|interface|type|enum)\s+([\w$]+)/gm,
  ))
    names.add(m[1]);
  for (const m of text.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const one of m[1].replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').split(','))
      names.add(
        one
          .trim()
          .split(/\s+as\s+/)
          .at(-1)
          .replace(/^type\s+/, ''),
      );
  for (const m of text.matchAll(/^export\s+(?:const|let)\s+\{([^}]*)\}/gm))
    for (const one of m[1].split(',')) names.add(one.split(':').at(-1).trim());
  for (const m of text.matchAll(/^export\s+\*\s+from\s+['"]([^'"]+)['"]/gm)) {
    const next = m[1].startsWith('.')
      ? posix.join(posix.dirname(file), m[1])
      : m[1].startsWith('@/')
      ? `packages/openfilm/studio/ui/src/${m[1].slice(2)}`
      : null;
    if (!next) {
      names.add('*');
      continue;
    }
    const deep = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => gives(next + end, seen)).find(Boolean);
    if (deep) for (const one of deep) names.add(one);
    else names.add('*');
  }
  return names;
};
const missing = [];
let taken = 0;
for (const [file, text] of mine)
  for (const m of text.matchAll(/^import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/gm)) {
    const from = m[2].startsWith('openfilm/')
      ? door(m[2]) && posix.join('packages/openfilm', door(m[2]))
      : /^\.\.\/.*(packages|apps|plugins)\/(?!story|play)/.test(m[2])
      ? posix.join(posix.dirname(file), m[2])
      : undefined;
    if (from === undefined) continue;
    const there = from && gives(from);
    if (!there) {
      missing.push(`${file}: ${m[2]} is gone`);
      continue;
    }
    for (const one of m[1]
      .split(',')
      .map(
        (x) =>
          x
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0],
      )
      .filter(Boolean)) {
      taken += 1;
      if (!there.has(one) && !there.has('*')) missing.push(`${file}: ${m[2]} has no ${one} any more`);
    }
  }
say(
  !missing.length,
  missing.length ? 'names our files take from theirs' : `all ${taken} names our files take from theirs are there`,
  missing,
);
const used = (what, ref) =>
  Boolean(
    git(
      'grep',
      '-lF',
      '-e',
      what,
      ref,
      '--',
      'packages/openfilm/studio/ui',
      'apps/desktop/shell',
      'apps/desktop/chat',
      'plugins/canvas',
      'plugins/cut',
    )?.trim(),
  );
const handles = [
  ...new Set(
    mine
      .filter(([file]) => /^pominis\/page|^plugins\/story\/src/.test(file))
      .flatMap(([file, text]) =>
        [...text.matchAll(/\[(data-[a-z-]+)/g)]
          .map((m) => m[1])
          .concat(file.endsWith('look.css') ? [...text.matchAll(/(--[a-z0-9-]+):/g)].map((m) => `var(${m[1]}`) : []),
      ),
  ),
];
const stand = handles.filter((one) => used(one, base));
const off = stand.filter((one) => !used(one, to));
say(
  !off.length,
  off.length
    ? 'handles and colours of their page we lean on, not there any more: nothing stops, it only looks or works wrong'
    : `all ${stand.length} handles and colours of their page we lean on are there`,
  off,
);
const quiet = readFileSync(join(root, 'pominis/web/quiet.mjs'), 'utf8');
const homes = (ref) =>
  new Set(
    lines(git('grep', '-hE', 'openfilm\\.(dev|ai|com)', ref, '--', 'packages', 'apps', ...code.slice(0, 5))).flatMap(
      (one) => one.match(/\bOPENFILM_[A-Z_]+/g) ?? [],
    ),
  );
const known = homes(base);
const doorsHome = [...homes(to)].filter((one) => !known.has(one) && !quiet.includes(one));
if (doorsHome.length) say(null, 'new switches for addresses of their servers: into pominis/web/quiet.mjs', doorsHome);
console.log(bad ? `\n${bad} to repair` : '\nnothing to repair here; what only a running page shows, pominis/dev/walk.sh shows');
process.exit(bad ? 1 : 0);
