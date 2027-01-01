/**
 * Every turn of an assistant comes to its end. When the assistant is done, OpenFilm's page has the files compared (apps/desktop chat-ipc.mjs
 * `changes`): that keeps them for "Undo" and ends the turn in the Studio's journal. A page that was closed, loaded again or is elsewhere does
 * not do it, and neither does a Studio that is shut. Then a change has no way back, and the journal takes the turn for one still at work: each
 * later one in that project counts as one of two at once, whose files nobody can tell apart. So here, once for each turn:
 *
 *   over    the assistant is done, in whatever way (answered, stopped, killed, an error, its page gone): the page has a moment for it, then it is done here
 *   close   the Studio goes: the same before it does
 *   late    a Studio that was killed or lost its power could not: how the story was when the turn began lies in the project, and is compared when
 *           its chat is opened next
 *
 * Used by the browser version (server.mjs) and by the app (../app/rules.mjs).
 */
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { flushRunningTurn, loadChat, saveTurn } from '../../apps/desktop/src/chat-store.mjs';
import { keepTurn, turnsKept } from '../../packages/openfilm/studio/server/history-turns.mjs';
import { ownChange } from '../../packages/openfilm/studio/server/turn-journal.mjs';
import { PERSON, RECORD, heldTurns } from '../../plugins/story/hands.mjs';

/** Where the app keeps what a running turn found (apps/desktop file-changes.mjs `holdDir`). */
const holdDir = (dir, id) => (/^[\w:-]{1,120}$/.test(id) ? join(dir, '.openfilm/cache/turn-files', id.replace(/:/g, '-')) : null);
/** What stands for the page where the Studio itself asks. */
export const SELF = { sender: { id: 'studio', live: null } };
const KEPT = 60;
/** The assistant's program is gone, and what OpenFilm holds of it answers nothing more: closed, so that the next message begins a new one, which knows the conversation. */
const DEAD = /process exited unexpectedly|Session not found/i;
const TEXT_MAX = 1 << 20;

/** The texts of the story as they are now, by their path in the project. */
async function texts(dir) {
  const out = {};
  const names = existsSync(join(dir, 'story')) ? readdirSync(join(dir, 'story'), { recursive: true }) : [];
  for (const name of names.filter((one) => /\.(json|txt)$/.test(one) && !/(^|\/)\./.test(one)).sort()) {
    const text = await readFile(join(dir, 'story', name), 'utf8').catch(() => null);
    if (text !== null && text.length <= TEXT_MAX) out[`story/${name}`] = text;
  }
  return out;
}
/** What a turn has changed, in the chat's record of it: its line, and the "Undo" there, are read from that. */
async function say(dir, id, files) {
  await flushRunningTurn(dir, id);
  const entry = loadChat(dir).turns.find((one) => one.turn.id === id);
  if (entry && files?.length && !entry.turn.fileChanges) saveTurn(dir, { turn: { ...entry.turn, fileChanges: files }, items: entry.items });
}

const AT_WORK = new Set(['generating', 'failing', 'canceling']); // OpenFilm's ACTIVE_STATUSES (chat/src/lib/local-agent-run.ts)
/** How a turn ended that no page has seen the end of: else the chat's record says "at work", and the next page reads that as a Studio that was closed on it. */
export async function endedAlone(dir, id, said) {
  await flushRunningTurn(dir, id);
  const entry = loadChat(dir).turns.find((one) => one.turn.id === id);
  if (!entry || !AT_WORK.has(entry.turn.status)) return;
  const how =
    said?.ok === false
      ? { status: 'error', error: String(said.error ?? '') }
      : { status: said?.stopReason === 'cancelled' ? 'cancelled' : 'ready' };
  saveTurn(dir, { turn: { ...entry.turn, ...how }, items: entry.items });
}

/**
 * `wait`: how long a page that is there, and one that is not, has for it.
 * `till`: { begins, ends } of ../money/till.mjs, where the account's assistant is asked through it; `tongue`: the language the page shows.
 */
export function turnsEnd({ log = () => {}, wait = { here: 20_000, gone: 1200 }, till = null, tongue = () => 'en' } = {}) {
  const open = new Map();
  const talks = new Map(); // by the key of an open assistant: the conversation as its program calls it
  const found = new Map();
  const asked = new Map();
  const seen = new Set();
  let compare = async () => null;
  let shut = async () => {};

  async function finish(id) {
    const turn = open.get(id);
    if (!turn) return;
    const alone = turn.said && !turn.sender?.live;
    await compare(SELF, { project: turn.dir, turnId: id, agent: turn.agent, session: turn.session });
    if (alone) await endedAlone(turn.dir, id, turn.said);
  }
  const over = (id) => {
    const turn = open.get(id);
    if (!turn) return;
    turn.running = false;
    clearTimeout(turn.timer);
    turn.timer = setTimeout(
      () => !turn.running && open.get(id) === turn && finish(id).catch((error) => log(`turn ${id}: ${error.message}`)),
      turn.sender?.live ? wait.here : wait.gone,
    );
    for (const other of turn.joined) over(other);
  };

  const around = {
    'desktop:chat:load': (work) => async (event, given) => {
      for (const { dir, running, sender } of open.values())
        if (running && dir === given.project && sender !== event.sender && !sender?.live) sender?.follow?.(event.sender);
      const said = await work(event, given); // it refuses a folder that is no project
      if (seen.has(given.project)) return said;
      seen.add(given.project);
      const late = await lateTurns(given.project).catch((error) => log(`turns of ${given.project}: ${error.message}`));
      return late?.length ? work(event, given) : said;
    },
    'desktop:chat:snapshot': (work) => async (event, given) => {
      const said = await work(event, given);
      const { project: dir, turnId: id, session } = given;
      found.delete(id);
      asked.delete(id);
      clearTimeout(open.get(id)?.timer);
      open.set(id, { dir, session, sender: event.sender, running: false, joined: new Set(), timer: null });
      event.sender?.once?.('destroyed', () => !open.get(id)?.running && over(id));
      const hold = holdDir(dir, id);
      if (hold && !existsSync(join(hold, RECORD)))
        await mkdir(hold, { recursive: true })
          .then(async () => writeFile(join(hold, RECORD), JSON.stringify({ turn: id, session, at: Date.now(), texts: await texts(dir) })))
          .catch((error) => log(`turn ${id}: ${error.message}`));
      return said;
    },
    'desktop:chat:changes': (work) => {
      compare = (event, given) => {
        const { project: dir, turnId: id } = given;
        if (!open.has(id) && asked.has(id)) return asked.get(id);
        clearTimeout(open.get(id)?.timer);
        open.delete(id);
        const answer = work(event, given).then(async (said) => {
          const hold = holdDir(dir, id);
          const over = said?.undoable || !said?.files?.length; // else the Studio could not keep it, and the next start does
          if (hold && over) await Promise.all([RECORD, PERSON].map((one) => rm(join(hold, one), { force: true })));
          if (said?.files?.length) {
            found.set(id, said.files);
            await say(dir, id, said.files).catch(() => {});
          }
          return said;
        });
        asked.set(id, answer);
        for (const list of [asked, found]) if (list.size > KEPT) list.delete(list.keys().next().value);
        return answer;
      };
      return (event, given) => compare(event, given);
    },
    /* a page that takes a turn up again keeps it without what it has changed */
    'desktop:chat:turn': (work) => (event, given) => {
      const files = found.get(given?.turn?.id);
      return work(event, files && !given.turn.fileChanges ? { ...given, turn: { ...given.turn, fileChanges: files } } : given);
    },
    'desktop:local-agents:start': (work) => async (event, given) => {
      const said = await work(event, given);
      if (said?.ok && said.info?.sessionId) talks.set(said.key, said.info.sessionId);
      return said;
    },
    'desktop:local-agents:prompt': (work) => async (event, given) => {
      const id = given?.meta?.turnId;
      const turn = open.get(id);
      if (turn) Object.assign(turn, { agent: given.meta.agent, running: true });
      const talk = talks.get(given?.key);
      if (till && talk && turn) await till.begins(talk, { id, root: turn.dir, text: String(given.text ?? ''), language: tongue() });
      try {
        const said = await work(event, given);
        if (turn) turn.said = said ?? {};
        if (said?.ok !== false || !DEAD.test(said.error)) return said;
        await shut(SELF, { key: given.key });
        return { ...said, sessionClosed: true };
      } finally {
        till?.ends(talk, id);
        over(id);
      }
    },
    'desktop:local-agents:close': (work) => {
      shut = work;
      return work;
    },
    /* a message put into the turn that runs has a turn of its own, and ends with it */
    'desktop:local-agents:steer': (work) => async (event, given) => {
      const said = await work(event, given);
      const into = [...open.values()].find((one) => one.running && one.sender === event.sender);
      if (said?.ok && into && open.has(given?.turnId)) into.joined.add(given.turnId);
      return said;
    },
  };

  const wrapped = (channel, work) => around[channel]?.(work) ?? work;
  return {
    around: wrapped,
    /** The app's own `ipcMain`, with this around what is registered there. */
    over: (ipcMain) => ({
      handle: (channel, work) => ipcMain.handle(channel, wrapped(channel, work)),
      on: (channel, work) => ipcMain.on(channel, work),
    }),
    /** The Studio goes, its assistants are closed. */
    close: () =>
      Promise.race([Promise.allSettled([...open.keys()].map(finish)), new Promise((done) => setTimeout(done, 8000))]).then(() => {
        for (const { timer } of open.values()) clearTimeout(timer);
      }),
  };
}

/** The turns nobody has ended in a project where no assistant is at work: what they did to the story is kept, without what somebody wrote there meanwhile. */
export async function lateTurns(dir) {
  const held = heldTurns(dir);
  if (!held.length) return [];
  const had = new Set((await turnsKept(dir)).map((one) => one.turn));
  const now = await texts(dir);
  const out = [];
  for (const hold of held) {
    const { turn, session, at, texts: was } = JSON.parse(await readFile(join(hold, RECORD), 'utf8'));
    const person = JSON.parse(await readFile(join(hold, PERSON), 'utf8').catch(() => '[]'));
    const files = [];
    for (const path of [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((one) => was[one] !== now[one])) {
      if (path in was) {
        await mkdir(dirname(join(hold, path)), { recursive: true });
        await writeFile(join(hold, path), was[path]);
      }
      files.push({ path, before: path in was ? { kind: 'text' } : null });
    }
    if (files.length && !had.has(turn)) {
      const own = (path) =>
        ownChange({
          path,
          now: now[path] ?? null,
          entries: [...person.map((one) => ({ ...one, person: true, turns: [] })), { path, at: Date.now(), person: false, turns: [turn] }],
          turn,
          turns: new Map([[turn, { at, touches: [] }]]),
        });
      const entry = loadChat(dir).turns.find((one) => one.turn.id === turn);
      const kept = await keepTurn(dir, turn, { agent: entry?.turn.localAgent?.id, session, files, own });
      const none = new Set((kept.own ?? []).filter((one) => one.as === 'none').map((one) => one.path));
      const changed = files.filter((one) => !none.has(one.path));
      await say(
        dir,
        turn,
        changed.map(({ path }) => ({ path, change: !(path in was) ? 'added' : path in now ? 'changed' : 'removed' })),
      );
      if (kept.files) out.push(turn);
    }
    await Promise.all([RECORD, PERSON].map((one) => rm(join(hold, one), { force: true })));
  }
  return out;
}
