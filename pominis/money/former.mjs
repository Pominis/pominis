/**
 * Somebody has another face or another voice since: which pictures and lines still have the one before, and the way back to it. Kept in the cast
 * (`story/cast.json`): with each person and each voice `last`, the one that was agreed to before; `shown` { picture key: { item, faces: { name: file } } } and
 * `spoke` { sound file: { name, language, id } }, written down in the moment of the change: only then is it known.
 */
import { lineOf } from '../../plugins/story/voices.mjs';

const FACE = ['picture', 'words', 'brought'];
const only = (one, names) => Object.fromEntries(names.filter((name) => one[name] !== undefined).map((name) => [name, one[name]]));
/** To be kept with whoever takes the place of `had`: the last one somebody said yes to. */
export const lastFace = (had) => (had?.agreed ? only(had, FACE) : had?.last);
const voiceOnly = ({ last: _last, tried: _tried, agreed: _agreed, ...voice }) => voice;
export const lastVoice = (had) => (had?.agreed ? voiceOnly(had) : had?.last);

/** Before a yes: what stands in the story now is of the one before. Answers with what has changed by it: [{ name, what: 'face' | a language }]. */
export function changing(cast, where, names) {
  const deeds = [];
  const wanted = (name) => !names || names.includes(name);
  for (const [name, one] of Object.entries(cast.people)) {
    if (!wanted(name) || one.agreed || !one.last || one.last.picture === one.picture) continue;
    deeds.push({ name, what: 'face' });
    for (const picture of where.about?.pictures.values() ?? []) {
      if (!picture.now || !picture.shows.includes(name)) continue;
      const had = cast.shown?.[picture.key];
      const faces = had?.item === picture.now ? had.faces : {};
      (cast.shown ??= {})[picture.key] = { item: picture.now, faces: { [name]: one.last.picture, ...faces } };
    }
  }
  for (const [language, mine] of Object.entries(cast.voices ?? {}))
    for (const [name, voice] of Object.entries(mine)) {
      if (!wanted(name) || voice.agreed || !voice.last || voice.last.id === voice.id) continue;
      deeds.push({ name, what: language });
      for (const line of where.sound?.lines ?? [])
        if (line.who === name && line.language === language && line.now && !lineOf(line.now))
          (cast.spoke ??= {})[line.now] ??= { name, language, id: voice.last.id };
    }
  return deeds;
}
/** Back to the one before, and by the same way forth again: both were agreed to. */
export function exchange(cast, { name, what }) {
  const mine = what === 'face' ? cast.people : cast.voices?.[what];
  const one = mine?.[name];
  if (!one?.last) return false;
  const now = what === 'face' ? only(one, FACE) : voiceOnly(one);
  const earlier = [...new Set([...(one.earlier ?? []), one.picture])].filter((path) => path && path !== one.last.picture);
  mine[name] = { ...one.last, agreed: true, last: now, ...(what === 'face' ? { earlier } : one.tried ? { tried: one.tried } : {}) };
  return true;
}
/** Who still has the one before, and where: { name: { pictures: [key], lines: [out] } }. */
export function former(cast, where) {
  const found = {};
  const of = (name) => (found[name] ??= { pictures: [], lines: [] });
  for (const [key, { item, faces }] of Object.entries(cast.shown ?? {})) {
    if (where.about?.pictures.get(key)?.now !== item) continue; // drawn anew since
    for (const [name, face] of Object.entries(faces)) {
      const one = cast.people[name];
      if (one?.agreed && one.picture !== face) of(name).pictures.push(key);
    }
  }
  for (const line of where.sound?.lines ?? []) {
    const voice = cast.voices?.[line.language]?.[line.who];
    if (!voice?.agreed || !line.now || !line.out || line.file) continue;
    const by = cast.spoke?.[line.now];
    if (by ? by.id !== voice.id : voice.last && line.state === 'old') of(line.who).lines.push(line.out);
  }
  return found;
}
