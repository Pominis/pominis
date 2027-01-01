/**
 * The player a story takes along when it leaves (pack/offline.mjs), in dist/: one plain script with its styles in it, because a page opened from a disk may
 * load no modules; the page; and the licences of what is in it. ../build.mjs makes it for the Studio.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** `esbuild`: the program itself. `beside`: a file beside whose packages React and React DOM lie. */
export async function buildPlayer({ esbuild, beside }) {
  const react = createRequire(beside);
  const dist = join(here, "dist");
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(join(dist, "assets"), { recursive: true });
  const built = await esbuild.build({
    bundle: true,
    format: "iife",
    logLevel: "warning",
    minify: true,
    charset: "utf8",
    legalComments: "none",
    nodePaths: [join(dirname(beside), "node_modules")],
    entryPoints: [join(here, "main.tsx")],
    jsx: "automatic",
    target: ["es2022", "safari16", "chrome105"],
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
    outfile: join(dist, "index.js"),
  });
  const text = `(()=>{const s=document.createElement("style");s.textContent=${JSON.stringify(
    built.outputFiles.find((f) => f.path.endsWith(".css")).text,
  )};document.head.append(s)})();\n${built.outputFiles.find((f) => f.path.endsWith(".js")).text}`;
  const name = `index-${createHash("sha256").update(text).digest("hex").slice(0, 8)}.js`;
  writeFileSync(join(dist, "assets", name), text);
  writeFileSync(
    join(dist, "index.html"),
    readFileSync(join(here, "index.html"), "utf8")
      .replace('    <script type="module" src="./src/main.tsx"></script>\n', "")
      .replace("<title></title>\n", `<title></title>\n    <script defer src="./assets/${name}"></script>\n`),
  );
  const dom = react.resolve("react-dom/package.json");
  const licence = (name, folder) =>
    `${name} ${JSON.parse(readFileSync(join(folder, "package.json"), "utf8")).version}\n\n${readFileSync(
      join(folder, "LICENSE"),
      "utf8",
    ).trim()}\n`;
  writeFileSync(
    join(dist, "LICENSES.txt"),
    [
      readFileSync(join(here, "LICENCE.txt"), "utf8").trim() + "\n",
      `Material Symbols (Google): the signs on the buttons\n\n${readFileSync(join(here, "MATERIAL-SYMBOLS-LICENCE.txt"), "utf8").trim()}\n`,
      licence("react", dirname(react.resolve("react/package.json"))),
      licence("react-dom", dirname(dom)),
      licence("scheduler", dirname(createRequire(dom).resolve("scheduler/package.json"))),
    ].join(`\n${"-".repeat(72)}\n\n`),
  );
}
