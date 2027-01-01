/** A published episode (format version 1) as our Studio's document: what it says of files becomes `studio`, by the files' paths from `base`. */
import { cutMark, linesOf, parseVtt, pickText, upgradeManifest } from './core.mjs';
/** What our packing command wrote into every story until 23 December 2026: it is nobody's. */
const NOBODY = 'aaaaaaaaaa';
const own = (file, base, language) => base + (typeof file === 'string' ? file : file[language] ?? Object.values(file)[0]);
/** The captions a package has, by their names in it. `read(name)`: a file of it as text. */
export async function textsOf(manifest, read) {
  const names = Object.values(manifest.clips ?? {}).flatMap(({ captions }) => Object.values(captions ?? {}));
  return new Map(await Promise.all([...new Set(names)].map(async (name) => [name, await read(name)])));
}
/** What is said in a clip that came, as the story keeps it: { said, look }. A look of one line's own stands with the line, in the language that is spoken. */
export function saidOf({ captions = {}, captionLook = {}, spoken }, texts, language) {
  const cues = (file, own) => (parseVtt(texts.get(file) ?? '') ?? []).map((cue, n) => (own?.[n + 1] ? { ...cue, look: own[n + 1] } : cue));
  const said = Object.fromEntries(
    Object.entries(captions).flatMap(([tag, file]) =>
      texts.has(file) ? [[tag, cues(file, tag === (spoken ?? language) ? captionLook.own : null)]] : [],
    ),
  );
  return { ...(Object.keys(said).length ? { said } : {}), ...(captionLook.all ? { look: captionLook.all } : {}) };
}
/** `texts`: its captions (`textsOf`). */
export function fromPackage(manifest, base, texts = new Map()) {
  const m = upgradeManifest(manifest);
  const {
    format: _f,
    formatVersion: _v,
    clips: films = {},
    pictures = {},
    music = {},
    sounds = {},
    voices = {},
    files: _files,
    notes: _notes /* in files of their own (again.mjs) */,
    seconds: _long /* measured again when it leaves */,
    cover,
    nodes,
    ...rest
  } = m;
  if (rest.storyId === NOBODY) delete rest.storyId;
  const language = m.languages.default;
  const at = (one) => ({ ...(one.from !== undefined ? { from: one.from } : {}), ...(one.at !== undefined ? { at: one.at } : {}) });
  /** What viewers of another language see: their film, where the picture moves for them (somebody speaks in it), else their picture. */
  const others = ({ file, video }) =>
    Object.fromEntries(
      Object.entries({ ...(typeof file === 'object' ? file : {}), ...(typeof video === 'object' ? video : {}) })
        .filter(([tag]) => tag !== language)
        .map(([tag, name]) => [tag, base + name]),
    );
  const clips = {};
  const clip = (id) => (clips[id] ??= {});
  for (const [id, one] of Object.entries(films))
    if (one.spoken && pictures[id])
      clip(id).cut = {
        item: base + one.file,
        of: '',
        language: one.spoken,
        seconds: one.seconds,
        times: [],
        ...(one.music ? { music: true } : {}),
        ...(one.captionLook?.all ? { look: one.captionLook.all } : {}),
      };
    else {
      const words = saidOf(one, texts, language);
      const silent = !words.said && !one.captions && linesOf(pickText(nodes[id]?.text, language) ?? '').length; // its text stands under it only where the film says so
      clip(id).source = {
        type: 'video',
        item: base + one.file,
        ...(silent ? { said: {} } : words),
        ...(one.spoken ? { language: one.spoken } : {}),
        ...(one.music ? { music: true } : {}),
      };
    }
  for (const [id, list] of Object.entries(pictures))
    clip(id).pictures = list.map((p) => ({
      item: own(p.stays && p.video ? p.video : p.file, base, language),
      ...at(p),
      ...(p.video && !p.stays ? { video: own(p.video, base, language) } : {}),
      ...(p.dissolve ? { dissolve: true } : {}),
      ...(p.alt ? { alt: p.alt } : {}),
      ...(typeof p.file === 'object' || typeof p.video === 'object' ? { items: others(p) } : {}),
    }));
  for (const [id, list] of Object.entries(sounds))
    clip(id).sounds = list.map((s) => ({ item: base + s.file, ...at(s), ...(s.loop ? { loop: true } : {}) }));
  for (const [id, spoken] of Object.entries(voices))
    clip(id).voices = Object.fromEntries(
      Object.entries(spoken).map(([tag, list]) => {
        const text = nodes[id].text;
        const lines = (typeof text === 'string' ? text : text[tag])
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        return [tag, Object.fromEntries(list.flatMap((file, i) => (file ? [[lines[i], base + file]] : [])))];
      }),
    );
  const story = {
    format: 'pominis.story',
    formatVersion: 3,
    ...rest,
    nodes,
    studio: {
      clips,
      layout: {},
      playtest: { routes: {} },
      music: Object.fromEntries(Object.entries(music).map(([name, one]) => [name, { item: base + one.file }])),
      ...(cover
        ? { cover: { item: own(cover, base, language), ...(typeof cover === 'object' ? { items: others({ file: cover }) } : {}) } }
        : {}),
    },
  };
  for (const [id, one] of Object.entries(clips)) if (one.cut) one.cut.of = cutMark(story, id, one.cut);
  return story;
}
