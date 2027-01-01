/**
 * Plays a story as fixtures/cases.json tells it: inputs with times in, events with times out. The clock moves in small steps, as a real
 * player's does, and only the clock moves a playing clip. A player of your own needs the same around its engine.
 */
import { createPlayback, lastChoice, leadsTo, overPicture, placeOf, stepPlayback } from '../core.mjs';

const STEP = 0.05; // `step` in the options: another one
const PATIENCE = 60; // nothing more is expected this long after the last input

export function playStory(story, seconds, inputs, { step: tick = STEP, ...options } = {}) {
  const clips = Object.fromEntries(Object.entries(seconds).map(([id, length]) => [id, { seconds: length }]));
  let state = createPlayback(story, clips, options);
  let now = 0;
  let place = null;
  let spot = null; // the scene in pictures that is on, and its line
  let voice = null;
  const events = [];
  const shows = [];
  const reads = [];
  const music = [];
  const sounds = [];
  const moves = [];
  const send = (event) => {
    const result = stepPlayback(state, event);
    const before = state;
    state = result.state;
    const time = Math.round(now * 100) / 100;
    if (state.phase === 'card' && state.screen?.kind === 'pictures' && state.screen !== before.screen) {
      const { node, lines, line, picture } = state.screen;
      shows.push([time, node, line + 1, lines[line]?.name ?? '', lines[line]?.words ?? '', picture.url]);
      const { name, words } = overPicture(lines[line] ?? { name: '', words: '' });
      reads.push([name, words]);
      spot = { node, line };
    }
    const moving = state.screen?.picture;
    if (moving?.turn !== undefined && moving.turn !== before.screen?.picture?.turn) moves.push([time, moving.url]);
    if (state.music !== before.music) music.push([time, state.music]);
    const here = placeOf(state);
    if (here?.node !== place?.node || here?.picks.length !== place?.picks.length) place = here;
    for (const effect of result.effects)
      if (effect.type === 'emit') events.push([time, effect.event.name, ...told(effect.event)]);
      else if (effect.type === 'sound') sounds.push([time, effect.url]);
  };
  const pass = (dt) => {
    // the voice that is heard: its address says how long it is
    const { screen } = state;
    if (state.phase !== 'card' || !screen?.voice) voice = null;
    else if (voice?.of !== `${screen.token}:${screen.line}`)
      voice = { of: `${screen.token}:${screen.line}`, left: Number(screen.voice), all: Number(screen.voice) };
    if (state.phase === 'scene') send({ type: 'mediaTime', seconds: state.position + dt, token: state.screen.token });
    else send({ type: 'tick', dt, ...(voice && { heard: Math.min(1, 1 - (voice.left - dt) / voice.all) }) });
    if (voice && voice.left > 0) {
      voice.left -= dt;
      if (voice.left <= 1e-9) {
        voice.left = 0;
        send({ type: 'voice', line: screen.line, ended: true, token: screen.token });
      }
    }
  };
  const until = (time) => {
    while (now < time - 1e-9) {
      const dt = Math.min(tick, time - now);
      now += dt;
      pass(dt);
    }
  };
  send({ type: 'restart' });
  for (const input of inputs) {
    until(input.at);
    if (input.pick !== undefined) send({ type: 'pick', optionId: input.pick });
    if (input.continue) send({ type: 'next' });
    if (input.previous) send({ type: 'previous' });
    if (input.open) send({ type: 'open' });
    if (input.outcome !== undefined) send({ type: 'outcome', outcome: input.outcome });
    if (input.seek !== undefined) send({ type: 'seek', at: input.seek });
    if (input.back !== undefined) send({ type: 'goto', start: { node: input.back } });
    if (input.again) send({ type: 'goto', start: { choice: lastChoice(state.log), secondsBefore: 0 } });
    if (input.resume) {
      state = createPlayback(story, clips, options);
      const { node, picks, played } = place ?? { node: spot?.node, picks: [], played: 0 };
      const kept = input.resume === 'line' && spot?.node === node && node ? { node, picks, played, at: spot.line } : place;
      voice = null;
      send(kept && leadsTo(story, kept.node, kept.picks, options.handed) ? { type: 'goto', start: kept } : { type: 'restart' });
    } // another day: only `place` was kept, and by a player that goes on at the very line that line
  }
  const last = inputs.at(-1)?.at ?? 0;
  while (now < last + PATIENCE && state.phase !== 'ended' && state.phase !== 'error') until(now + 1);
  return { events, shows, reads, music, sounds, moves, state };
}

const comes = (map = {}) =>
  Object.fromEntries(
    Object.entries(map).map(([id, lines]) => [
      id,
      lines.map((when, n) => ({ ...(Array.isArray(when) ? { from: when[0], at: when[1] } : { from: when }), url: String(n + 1) })),
    ]),
  );
const each = (map, make) => Object.fromEntries(Object.entries(map ?? {}).map(([key, value]) => [key, make(value, key)]));
/** A play as the fixtures write it (fixtures/README.md): their pictures, sounds and voices are numbers and seconds, and what comes out has the names they have there. */
export function playCase(story, { seconds, pictures, moving, stays, sounds, voices }, { input, handed, known, language, auto, step }) {
  const { state, ...heard } = playStory(story, seconds, input, {
    step,
    handed,
    extensions: known,
    language,
    auto,
    pictures: each(comes(pictures), (list, id) =>
      list.map((picture, at) => ({
        ...picture,
        ...(moving?.[id]?.includes(at + 1) && { video: `${picture.url}.mp4` }),
        ...(stays?.[id]?.[at + 1] && { stays: stays[id][at + 1] }),
      })),
    ),
    sounds: comes(sounds),
    voices: each(voices, (tags) => each(tags, (list) => list.map((length) => (length === null ? null : String(length))))),
  });
  return {
    ...heard,
    remarks: state.ending?.remarks?.map(({ by, text }) => [by, text]) ?? [],
    under: state.screen?.picture?.url ?? null,
    last: heard.events.at(-1),
  };
}

function told(event) {
  if (event.name === 'node' || event.name === 'choice') return [event.id];
  if (event.name === 'pick') return [event.choice, event.option, event.by, event.ms];
  if (event.name === 'outcome') return [event.node, event.outcome, event.fallback, event.variables];
  if (event.name === 'end') return [event.ending, event.picks, event.variables, event.ms, ...(event.setback ? ['setback'] : [])];
  return [event.code];
}
