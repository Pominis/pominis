#!/usr/bin/env node
// openfilm cartoon-3d-short <command>
//   new [--force]        copy the kit into this project (kit/), then write the pages and film.html (as `pages --write`)
//   pages [--write]      (re)write short.html (the whole short, one page); with --write, also film.html (the short
//                        and the sound clips it finds in assets/); without it, print what film.html would hold
//   sound                check sound/timeline.py against kit/story.js, run sound/mix.py (SFX + score + mix), then
//                        rewrite film.html with the stems (as `pages --write`)
//   kenney <zip|folder>… take the Kenney models the kit uses out of the Nature Kit / Fantasy Town Kit downloads, into
//                        this project and into ~/.cartoon-3d-short/kenney, which every later `new` copies from
//   check                say what the project is missing (kit, Kenney models, voice, words, sound)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import os from "node:os";

const PLUGIN = process.env.OPENFILM_PLUGIN || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT = process.env.OPENFILM_PROJECT || process.cwd();
// the Kenney models are kept once for every project on this computer, outside the skill's folder (changing that folder
// would make OpenFilm ask again whether to trust the skill)
const KCACHE = process.env.CARTOON_KENNEY || path.join(os.homedir(), ".cartoon-3d-short", "kenney");
const [cmd = "help", ...args] = process.argv.slice(2);
const flag = (f) => args.includes(f);
const say = (...a) => console.log(...a);

const KENNEY = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "tree-high-round", "tree", "plant_bushLarge", "plant_bushDetailed",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass", "lily_large", "lantern", "cart", "stall-red",
  "stall-green", "stall-bench", "banner-red", "banner-green", "windmill", "canoe"];

const copyDir = (a, b, { skip = [] } = {}) => {
  fs.mkdirSync(b, { recursive: true });
  for (const e of fs.readdirSync(a, { withFileTypes: true })) {
    if (skip.includes(e.name)) continue;
    const s = path.join(a, e.name), d = path.join(b, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
};

const r3 = (x) => Math.round(x * 1000) / 1000;

async function story() {
  const file = path.join(PROJECT, "kit", "story.js");
  if (!fs.existsSync(file)) throw new Error("No kit/story.js in this project: run `new` first.");
  return import(pathToFileURL(file).href + "?v=" + fs.statSync(file).mtimeMs);
}

async function pages() {
  const { TOTAL, FPS } = await story();
  // one page for the whole short (kit/short.js says why): cuts, crossfades and the flash are drawn inside it
  fs.writeFileSync(path.join(PROJECT, "short.html"), `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1080, height=1920">
<script type="importmap">{ "imports": { "three": "./kit/vendor/three.module.js", "three/examples/jsm/": "./kit/vendor/jsm/", "postprocessing": "./kit/vendor/postprocessing.js" } }</script>
</head>
<body>
<script type="module">
import { short } from "./kit/short.js";
window.film = short();
</script>
</body>
</html>
`);
  const has = (f) => fs.existsSync(path.join(PROJECT, f));
  const len = r3(TOTAL / FPS);
  const tracks = [`<section>\n  <iframe id="short" src="short.html#t=0,${len}"></iframe>\n</section>`];
  // the voice as the mix set its level (sound/mix.py), else the recording as it is
  const voice = has("assets/sound/stem_voice.wav") ? "assets/sound/stem_voice.wav" : ["wav", "mp3", "m4a"].map((e) => `assets/voice.${e}`).find(has);
  if (voice) tracks.push(`<section>\n  <audio id="voice" src="${voice}"></audio>\n</section>`);
  if (has("assets/sound/stem_sfx.wav")) tracks.push(`<section>\n  <audio id="sfx" src="assets/sound/stem_sfx.wav"></audio>\n</section>`);
  if (has("assets/sound/stem_music.wav")) tracks.push(`<section>\n  <audio id="music" src="assets/sound/stem_music.wav"></audio>\n</section>`);
  const film = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1080, height=1920">
</head>
<body>
${tracks.join("\n")}
</body>
</html>
`;
  if (flag("--write")) {
    fs.writeFileSync(path.join(PROJECT, "film.html"), film);
    say(`Wrote short.html and film.html (${len} s).`);
  } else {
    say(`Wrote short.html (${len} s). film.html left as it is; its tracks from kit/story.js and assets/ would be:\n`);
    say(tracks.join("\n"));
  }
}

/** a zip opened into a folder: tar (bsdtar on macOS and Windows 10+), else unzip, else PowerShell */
function unzip(zip, into) {
  const ways = [["tar", ["-xf", zip, "-C", into]], ["unzip", ["-q", "-o", zip, "-d", into]],
    ["powershell", ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${into.replace(/'/g, "''")}' -Force`]]];
  for (const [exe, a] of ways) { try { execFileSync(exe, a, { stdio: "ignore" }); return; } catch { /* next */ } }
  throw new Error(`Could not open ${zip}: unzip it and give the folder instead.`);
}

function kenney() {
  if (!args.length) throw new Error("Give the Kenney downloads: kenney <Nature Kit zip or folder> <Fantasy Town Kit zip or folder>");
  const into = [KCACHE];
  if (fs.existsSync(path.join(PROJECT, "kit"))) into.push(path.join(PROJECT, "kit", "kenney"));
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || process.env.TEMP || "/tmp"), "kenney-"));
  const found = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.glb$/i.test(e.name)) { const n = e.name.replace(/\.glb$/i, ""); if (KENNEY.includes(n) && !found.has(n)) found.set(n, p); } } };
  for (const a of args.filter((x) => !x.startsWith("--"))) {
    const p = path.resolve(a);
    if (fs.statSync(p).isDirectory()) walk(p);
    else { const d = path.join(tmp, path.basename(p)); fs.mkdirSync(d); unzip(p, d); walk(d); }
  }
  for (const dir of into) {
    fs.mkdirSync(dir, { recursive: true });
    for (const [n, p] of found) {
      fs.copyFileSync(p, path.join(dir, `${n}.glb`));
      const tex = path.join(path.dirname(p), "Textures"); // newer Kenney kits keep one shared colormap beside the models
      if (fs.existsSync(tex)) copyDir(tex, path.join(dir, "Textures"));
    }
    const present = KENNEY.filter((n) => fs.existsSync(path.join(dir, `${n}.glb`)));
    fs.writeFileSync(path.join(dir, "models.js"), "// Written by `openfilm cartoon-3d-short kenney`: the Kenney models present in this folder (world.js loads only these).\n"
      + `export const MODELS = ${JSON.stringify(present)};\n`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  const missing = KENNEY.filter((n) => !found.has(n));
  say(`Kenney models: ${found.size} of ${KENNEY.length} copied into ${into.join(" and ")}.` + (missing.length ? `\nNot found: ${missing.join(", ")}` : ""));
}

function check() {
  const has = (f) => fs.existsSync(path.join(PROJECT, f));
  const k = has("kit/kenney") ? KENNEY.filter((n) => has(`kit/kenney/${n}.glb`)).length : 0;
  const rows = [
    ["kit (kit/story.js)", has("kit/story.js")],
    [`Kenney models (${k}/${KENNEY.length})`, k === KENNEY.length],
    ["voice (assets/voice.wav or .mp3)", ["wav", "mp3", "m4a"].some((e) => has(`assets/voice.${e}`))],
    ["word times (assets/voice.vtt)", has("assets/voice.vtt")],
    ["sound stems (assets/sound/: the sound command)", ["voice", "sfx", "music"].every((n) => has(`assets/sound/stem_${n}.wav`))],
    ["short.html", has("short.html")],
    ["film.html", has("film.html")],
  ];
  for (const [n, ok] of rows) say(`${ok ? "ok     " : "missing"}  ${n}`);
}

// The sound's own Python: a virtual environment kept beside the Kenney models, so numpy and scipy never touch the
// system's Python (Homebrew and recent Linux refuse installs there: PEP 668 "externally-managed-environment").
// The skill never installs anything itself: the person makes this environment once (README.md).
const VENV = process.env.CARTOON_VENV || path.join(os.homedir(), ".cartoon-3d-short", "venv");
const VENV_PY = path.join(VENV, process.platform === "win32" ? "Scripts\\python.exe" : "bin/python");
const SYSTEM_PYS = [["python3", []], ["python", []], ["py", ["-3"]]];
const works = (exe, pre, code) => { try { execFileSync(exe, [...pre, "-c", code], { stdio: "ignore" }); return true; } catch { return false; } };

/** a Python 3 with numpy and scipy (the skill's own environment first), or null */
function python() {
  if (fs.existsSync(VENV_PY) && works(VENV_PY, [], "import numpy, scipy")) return [VENV_PY, []];
  for (const [exe, pre] of SYSTEM_PYS) if (works(exe, pre, "import numpy, scipy")) return [exe, pre];
  return null;
}

/** the shots of kit/story.js against sound/timeline.py's mirror of them: the sound must land on the picture's frames */
async function sameTimeline(py) {
  const { SHOTS, TOTAL, FPS, XFADE, FLASH_AT } = await story();
  const js = { TOTAL, FPS, FLASH: FLASH_AT, XFADE, SHOTS: Object.fromEntries(SHOTS.map((s) => [s.id, [s.a, s.b, s.light, s.crowd]])) };
  const out = execFileSync(py[0], [...py[1], "-c", "import json, timeline as T; print(json.dumps({'TOTAL': T.TOTAL, 'FPS': T.FPS, 'FLASH': round(T.FLASH * T.FPS), 'XFADE': T.XFADE, 'SHOTS': T.SHOTS}))"], { cwd: path.join(PROJECT, "sound"), encoding: "utf8" });
  const pyT = JSON.parse(out);
  const norm = (o) => JSON.stringify({ ...o, XFADE: Object.fromEntries(Object.entries(o.XFADE).map(([k, v]) => [String(k), v])), SHOTS: Object.fromEntries(Object.entries(o.SHOTS).map(([k, v]) => [String(k), v])) });
  return norm(js) === norm(pyT) ? null : `sound/timeline.py does not match kit/story.js:\n  story.js    ${norm(js)}\n  timeline.py ${norm(pyT)}`;
}

async function sound() {
  const py = python();
  if (!py) throw new Error(`No Python with numpy and scipy yet. The person sets it up once (README.md of this skill, "Before the first short"): its own environment in ${VENV}.`);
  const off = await sameTimeline(py);
  if (off) throw new Error(off + "\nMirror the shots, crossfades and flash in sound/timeline.py first (and every event time it derives from them).");
  execFileSync(py[0], [...py[1], "mix.py"], { cwd: path.join(PROJECT, "sound"), stdio: "inherit" });
  // film.html gets the stems only while it has no sound yet: once it has, its volumes and fades may be the person's
  const film = path.join(PROJECT, "film.html");
  if (!fs.existsSync(film) || !/<audio\b/.test(fs.readFileSync(film, "utf8"))) args.push("--write");
  else say("film.html already has sound clips: left as it is (the stems were rewritten in place).");
  await pages();
}

try {
  if (cmd === "new") {
    if (fs.existsSync(path.join(PROJECT, "kit")) && !flag("--force")) throw new Error("This project has a kit/ already (it may hold this film's own story): add --force to replace it.");
    copyDir(path.join(PLUGIN, "kit"), path.join(PROJECT, "kit"));
    if (fs.existsSync(KCACHE)) copyDir(KCACHE, path.join(PROJECT, "kit", "kenney")); // the models taken out once before
    copyDir(path.join(PLUGIN, "sound"), path.join(PROJECT, "sound"), { skip: ["__pycache__"] });
    if (!fs.existsSync(path.join(PROJECT, "SCRIPT.md"))) fs.copyFileSync(path.join(PLUGIN, "SCRIPT_example.md"), path.join(PROJECT, "SCRIPT.md"));
    args.push("--write");
    await pages();
    check();
    if (!python()) say(`missing  Python with numpy and scipy in ${VENV} (README.md of this skill, "Before the first short")`);
  } else if (cmd === "pages") await pages();
  else if (cmd === "kenney") kenney();
  else if (cmd === "sound") await sound();
  else if (cmd === "check") { check(); say(python() ? "ok       Python with numpy and scipy" : `missing  Python with numpy and scipy in ${VENV} (README.md of this skill, "Before the first short")`); }
  else say("openfilm cartoon-3d-short new | pages [--write] | sound | kenney <zip|folder>… | check");
} catch (e) {
  console.error(String(e.message || e));
  process.exit(1);
}
