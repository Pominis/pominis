/**
 * Who is who, for whoever writes on in a story that has left the Studio: how everybody looks and sounds, what each wants and the truth behind it.
 * It goes along in the package as `notes` (section 9 of the format), and when the package is brought back the same people can be drawn and heard
 * at once. Whoever opens the file as text can read all of it, the secret, too: it goes along only when others may write an ending of their own
 * (`credits.remix`, leave.mjs).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { narratorIn, pickText, upgradeManifest, voiceFromWords, voiceInWords } from './core.mjs';

const LOOKS = 'story/looks.json';
const CAST = 'story/cast.json';
const OUTLINE = 'story/outline.json';
const PLANS = 'story/pictures';
const read = async (root, file) => {
  try {
    const one = JSON.parse(await readFile(join(root, file), 'utf8'));
    return one && typeof one === 'object' ? one : null;
  } catch {
    return null;
  }
};
const text = (value, most = 2000) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : undefined);
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Before what a picture shows, when only a part of it is seen. */
export const NEARER = { zh: '近看：', en: 'Closer: ' };
/** What the maker of a story knows and a viewer does not: { premise, truth, you, about: { name: words } }. */
export async function cardsOf(root) {
  const [outline, looks] = await Promise.all([read(root, OUTLINE), read(root, LOOKS)]);
  const people = [outline?.people, looks?.looks].flatMap((list) => (Array.isArray(list) ? list.filter(plain) : []));
  return {
    premise: text(outline?.premise ?? looks?.premise),
    truth: text(outline?.truth ?? looks?.truth),
    you: people.find((one) => one.you)?.name ?? null,
    about: Object.fromEntries(
      people
        .filter((one) => text(one.about))
        .map((one) => [one.name, text(one.about)])
        .reverse(),
    ),
  };
}
const noted = (x) => (Object.keys(x).length ? { x } : {});
/** What goes along, in the story's own `language`: { notes, faces: { name: file }, shows: { "s1.2": what the picture was to show } }; null where nobody has said who is who, or not everybody is agreed. */
export async function leaves(root, language) {
  const [looks, cast, cards] = await Promise.all([read(root, LOOKS), read(root, CAST), cardsOf(root)]);
  const list = (Array.isArray(looks?.looks) ? looks.looks : []).filter((one) => plain(one) && text(one.name));
  if (!list.length || !cast) return null;
  const faces = {};
  for (const { name, kind } of list)
    if (kind !== 'voice') {
      const mine = cast.people?.[name];
      if (!mine?.agreed || !existsSync(join(root, mine.picture))) return null;
      faces[name] = mine.picture;
    }
  const spoken = (name) => {
    const all = Object.entries(plain(cast.voices) ? cast.voices : {}).flatMap(([language, voices]) => {
      const { via, id, name: called, agreed } = voices?.[name] ?? {};
      return agreed ? [[language, { service: via, id, ...(called && called !== id ? { name: called } : {}) }]] : [];
    });
    return all.length ? { voices: Object.fromEntries(all) } : {};
  };
  /** What that service is told of who speaks, their age and how (pominis/money/sound.mjs `mannerOf`): without it the mother of 71 sounds like 28 in the next line somebody writes for her. */
  const manner = (name) => {
    const all = Object.entries(plain(cast.voices) ? cast.voices : {}).flatMap(([language, voices]) =>
      voices?.[name]?.agreed && text(voices[name].manner) ? [[language, text(voices[name].manner, 500)]] : [],
    );
    return all.length ? { manner: Object.fromEntries(all) } : {};
  };
  const shows = {};
  for (const name of await readdir(join(root, PLANS)).catch(() => []))
    for (const one of (await read(root, `${PLANS}/${name}`))?.pictures ?? [])
      if (text(one?.prompt)) shows[`${name.slice(0, -5)}.${one.id}`] = text(one.prompt.replaceAll('@', '').replace(/\s+/g, ' '), 200); // `alt` of the format: what a picture shows
  return {
    faces,
    shows,
    notes: {
      ...(cards.truth ? { truth: cards.truth } : {}),
      ...(text(looks.style) ? { style: text(looks.style) } : {}),
      cast: [
        ...list.map(({ name, kind, look, voice, of }) => ({
          name,
          ...(kind === 'place' || kind === 'thing' ? { kind } : {}),
          ...(cards.you === name ? { you: true } : {}),
          ...(cards.about[name] ? { about: cards.about[name] } : {}),
          ...(text(look) ? { look: text(look) } : {}),
          ...(plain(voice) ? { voice: voiceInWords(voice, language) } : {}),
          ...spoken(name),
          ...noted({
            ...(faces[name] && (!cast.people[name].brought || cast.people[name].sheet) ? { sheet: true } : {}), // a face and a whole figure on one picture
            ...(text(of) ? { of: text(of, 40) } : {}), // the same one as they are later
            ...manner(name),
          }),
        })),
        ...(plain(looks.narrator)
          ? [
              {
                name: narratorIn(language),
                kind: 'narrator',
                voice: voiceInWords(looks.narrator, language),
                ...spoken(''),
                ...noted(manner('')),
              },
            ]
          : []),
      ],
    },
  };
}
/** The people of a package as the Studio keeps them, by file; null: it has none. It comes from anybody: only files of the package are taken for faces, and words only as words. */
export function peopleOf(manifest, base) {
  const { notes, files = [], languages, episode } = upgradeManifest(manifest);
  if (!plain(notes)) return null;
  const say = (value, most) => text(pickText(typeof value === 'string' || plain(value) ? value : '', languages.default), most);
  const there = new Set(files.map((one) => one.path));
  const cast = (Array.isArray(notes.cast) ? notes.cast : []).flatMap((one) =>
    plain(one) && say(one.name, 40) ? [{ ...one, name: say(one.name, 40) }] : [],
  );
  const narrator = cast.find((one) => one.kind === 'narrator');
  const people = cast.filter((one) => one.kind !== 'narrator').slice(0, 40);
  if (!people.length) return null;
  const face = ({ picture }) => (typeof picture === 'string' && there.has(picture) ? picture : null);
  const sound = (one) => voiceFromWords(say(one?.voice) ?? '');
  const premise = say(episode.synopsis);
  const voices = {};
  for (const one of cast)
    for (const [tag, { service, id, name } = {}] of Object.entries(plain(one.voices) ? one.voices : {}))
      if (text(service, 60) && text(id, 120))
        (voices[tag] ??= {})[one === narrator ? '' : one.name] = {
          via: text(service, 60),
          id: text(id, 120),
          name: text(name, 80) ?? id,
          gender: sound(one)?.sex ?? '',
          age: '',
          ...(text(one.x?.manner?.[tag], 500) ? { manner: text(one.x.manner[tag], 500).replace(/[[\]\s]+/g, ' ') } : {}), // it is said beside the words, never as one of them
          agreed: true,
        };
  const looks = {
    style: say(notes.style) ?? '',
    ...(premise ? { premise } : {}),
    ...(say(notes.truth) ? { truth: say(notes.truth) } : {}),
    looks: people.map((one) => ({
      name: one.name,
      kind: one.kind ?? (say(one.look) || face(one) ? 'person' : 'voice'),
      ...(say(one.look) ? { look: say(one.look) } : {}),
      ...(sound(one) ? { voice: sound(one) } : {}),
      ...(say(one.about) ? { about: say(one.about) } : {}),
      ...(one.you === true ? { you: true } : {}),
      ...(people.some(({ name, x }) => name === one.x?.of && !x?.of) ? { of: one.x.of } : {}),
    })),
    ...(sound(narrator) ? { narrator: sound(narrator) } : {}),
  };
  const known = {
    people: Object.fromEntries(
      people
        .filter(face)
        .map((one) => [
          one.name,
          { picture: base + one.picture, agreed: true, brought: true, ...(one.x?.sheet === true ? { sheet: true } : {}), earlier: [] },
        ]),
    ),
    voices,
  };
  return { [LOOKS]: looks, [CAST]: known };
}
/** They are written where the story lies; `how`: over nothing that is there, if not said otherwise. */
export async function arrives(root, manifest, base, how = { flag: 'wx' }) {
  const files = peopleOf(manifest, base);
  if (!files) return;
  await mkdir(join(root, 'story'), { recursive: true });
  for (const [file, value] of Object.entries(files)) await writeFile(join(root, file), `${JSON.stringify(value, null, 1)}\n`, how);
}
