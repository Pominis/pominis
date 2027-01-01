// story-kit/src/complete.mjs
function usedFiles(story) {
  const found = /* @__PURE__ */ new Set();
  const add = (file) => {
    if (typeof file === "string") found.add(file);
    else if (file && typeof file === "object") Object.values(file).forEach(add);
  };
  const each = (map, visit) => Object.values(map && typeof map === "object" ? map : {}).forEach(visit);
  add(story.cover);
  each(story.clips, (clip) => {
    add(clip?.file);
    add(clip?.captions);
  });
  each(
    story.pictures,
    (list) => Array.isArray(list) && list.forEach((one) => {
      add(one?.file);
      add(one?.video);
    })
  );
  each(story.music, (loop) => add(loop?.file));
  each(story.sounds, (list) => Array.isArray(list) && list.forEach((one) => add(one?.file)));
  if (Array.isArray(story.notes?.cast)) story.notes.cast.forEach((one) => add(one?.picture));
  each(story.voices, (languages) => each(languages, (lines) => Array.isArray(lines) && lines.forEach(add)));
  return [...found];
}
function idFrom(place) {
  let hash = 0xcbf29ce484222325n;
  for (const sign of place) hash = BigInt.asUintN(64, (hash ^ BigInt(sign.codePointAt(0))) * 0x100000001b3n);
  return Array.from({ length: 10 }, (_, at) => "abcdefghijklmnopqrstuvwxyz234567"[Number(hash >> BigInt(at * 5) & 31n)]).join("");
}
function completed(story, place, sizes = usedFiles(story).map((path) => ({ path, bytes: 1, sha256: "0".repeat(64) }))) {
  return { ...story, storyId: story.storyId ?? idFrom(place), clips: story.clips ?? {}, files: story.files ?? sizes };
}

// story-kit/src/open.mjs
var query = new URLSearchParams(location.search);
var asked = query.get("story") ?? "";
var address = new URL(/\.json$/.test(asked) ? asked : `${asked.replace(/\/?$/, "/")}manifest.json`, location.href);
var folder = new URL("./", address).href;
var say = (what) => console.error(`This story: ${what}`);
var get = async (url) => {
  const answer = await fetch(url, { cache: "no-cache" });
  if (!answer.ok) throw new Error(`${url} (${answer.status})`);
  return answer.text();
};
async function words() {
  const reads = query.get("lang") ?? navigator.language;
  try {
    const { language, script } = new Intl.Locale(reads).maximize();
    if (language === "en" || language === "zh" && script === "Hans") return {};
    const usual = new Intl.Locale(language).maximize().script === script;
    for (const tag of /* @__PURE__ */ new Set([usual ? language : `${language}-${script}`, reads])) {
      const answer = await fetch(new URL(`words/${tag}.json`, location.href));
      if (answer.ok) return { [tag]: await answer.json() };
    }
  } catch (error) {
    say(`words for ${reads}: ${error.message}`);
  }
  return {};
}
function episodes({ episode, nodes }) {
  const after = query.getAll("next");
  const names = [
    .../* @__PURE__ */ new Set([episode?.next, ...Object.values(nodes ?? {}).map((node) => node?.next && node.continues && node.next)])
  ].filter(Boolean);
  return Object.fromEntries(
    names.slice(0, after.length).map((name, n) => {
      const to = new URLSearchParams([["story", after[n]], ...names.length > 1 ? [] : after.slice(1).map((one) => ["next", one])]);
      if (query.get("lang")) to.set("lang", query.get("lang"));
      return [name, `?${to}`];
    })
  );
}
var spoken = words();
document.head.append(Object.assign(document.createElement("link"), { rel: "preload", as: "script", href: "./assets/index-8b32b691.js" }));
try {
  if (!asked) throw new Error("the address needs ?story=, the folder of a story or its .json file");
  const story = completed(JSON.parse(await get(address)), address.href);
  window.pominisEpisode = { folder, manifest: JSON.stringify(story), texts: {}, words: await spoken, beside: episodes(story) };
  document.head.append(Object.assign(document.createElement("script"), { src: "./assets/index-8b32b691.js" }));
} catch (error) {
  const chinese = /^zh/.test(query.get("lang") ?? navigator.language);
  const [title, why] = ["p", "small"].map((name) => document.createElement(name));
  title.textContent = chinese ? "\u8FD9\u4E2A\u6545\u4E8B\u73B0\u5728\u6253\u4E0D\u5F00\u3002" : "This story cannot be opened right now.";
  why.textContent = address.origin === location.origin ? error.message : `${address.origin} is another site; index.html beside this page says how to allow it`;
  say(why.textContent);
  const root = document.getElementById("root");
  root.style.cssText = "color:#ddd;font:17px/1.6 system-ui,sans-serif;padding:32vh 24px 0;text-align:center";
  why.style.cssText = "color:#888;word-break:break-word";
  root.append(title, why);
  if (parent !== window)
    parent.postMessage({ format: "interactive-story", formatVersion: 1, storyId: null, name: "error", code: "load" }, "*");
}
