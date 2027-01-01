/**
 * Who decides on the way from an idea to a story. `steps`: the person, at three places (the outline, the people, the first scene). `auto`: the
 * assistant does all of it and looks itself, once at the people and once at the first scene. It is the same way with the same files; only what
 * is said to be next differs (plan.mjs `next`). Kept with the project in Studio's own folder: there it is known before there is a story, and
 * neither an older version of the story nor a turn taken back changes who decides.
 *
 *   { mode, at, video?, pictures?, went?: { step: { at, far, times } }, looked?: { looks?, sample?, scenes?: { id: views }, faces?: { name: pictures }, meet?: { id: words }, said?: { … } }, laid?: { … } }
 *   video: the project was begun as an ordinary video, on that page of the home;
 *   pictures: how many were spoken of when everything was handed over; looked: what has been in front of the assistant, scenes, people and the
 *   places where ways meet with how they stood then, and what it was given to think about once; went: the steps for which the Studio has said "go on" itself;
 *   laid: the sheets a command has laid out and nobody has opened yet (seen.mjs): { "scenes s1": { what, id, mark, files, at, first?, last } }
 */
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { seenOf } from './seen.mjs';

const FILE = '.openfilm/story-mode.json';
const MODES = ['steps', 'auto'];
const IN_CHAT = /^app:/.test(process.env.OPENFILM_AGENT ?? ''); // only there it is known what was opened
export async function readMode(root) {
  let how;
  try {
    const said = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    how = { looked: {}, went: {}, laid: {}, ...said, mode: MODES.includes(said?.mode) ? said.mode : 'steps' };
  } catch {
    return { mode: 'steps', looked: {}, went: {}, laid: {} };
  }
  for (const key of await seenOf(root, how.laid)) {
    const { what, id, mark, first } = how.laid[key];
    how.looked[what] = id ? { ...how.looked[what], [id]: mark } : new Date().toISOString();
    if (first) how.looked.sample = new Date().toISOString();
    delete how.laid[key];
  }
  return how;
}
async function write(root, value) {
  await mkdir(join(root, '.openfilm'), { recursive: true });
  const part = join(root, `${FILE}.${randomUUID().slice(0, 6)}`);
  await writeFile(part, JSON.stringify(value));
  await rename(part, join(root, FILE));
  return value;
}
/** The project was begun as an ordinary video: known to every browser and to the assistant (../../pominis/page/guidance.mjs). */
export const beginVideo = async (root) => void (await write(root, { ...(await readMode(root)), video: true }));
/** False: there is no such mode. */
export async function setMode(root, mode, { pictures } = {}) {
  if (!MODES.includes(mode)) return false;
  const was = await readMode(root);
  if (was.mode === mode) return true;
  await write(root, {
    ...was,
    mode,
    at: new Date().toISOString(),
    ...(mode === 'auto' && Number.isInteger(pictures) && pictures > 0 ? { pictures } : { pictures: undefined }),
  });
  return true;
}
/** "Go on", said by the Studio itself for this step (plan.mjs `openStep`): true once, whoever asks and however often, and once more when it has come further since (`far`). Only the person's own hand-over begins it anew. */
export async function goesOn(root, step, far) {
  const was = await readMode(root);
  const before = was.went[step];
  if (before && (far === undefined || before.far === undefined || before.far === far)) return false;
  await write(root, { ...was, went: { ...was.went, [step]: { at: new Date().toISOString(), far, times: (before?.times ?? 0) + 1 } } });
  return true;
}
/** The person hands everything over, by a press: what was said for the time before counts no more. */
export async function handedOver(root) {
  const was = await readMode(root);
  if (Object.keys(was.went).length) await write(root, { ...was, went: {} });
}
/**
 * A command lays sheets out: `looks` the people, `scenes` and `faces` one after the other, each with a `mark` of how it stands; `first`: it is the look at the first
 * scene. Looked at is what is opened then (`readMode`). What was not is asked for once more, and then no more (`last`): some assistants cannot, and nothing goes in circles.
 */
export async function layOut(root, { what, id = null, mark = '', files, first = false }) {
  const was = await readMode(root);
  const key = id ? `${what} ${id}` : what;
  const last = !IN_CHAT || was.laid[key]?.mark === mark;
  await write(root, { ...was, laid: { ...was.laid, [key]: { what, id, mark, files, first, last, at: Date.now() } } });
}
/** The scene that was laid out last and on which the assistant has not written its line yet: a file of its own, so that of five commands at once only one lays out. */
const LINE = '.openfilm/story-line.txt';
/** Takes the place for `scene`; or answers with the scene whose line comes first. That is said for half a minute, and once in any case, and then no more: nothing goes in circles. */
export async function lineFirst(root, scene) {
  const file = join(root, LINE);
  for (;;) {
    try {
      await writeFile(file, `${scene} ${Date.now()}`, { flag: 'wx' });
      return null;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const [id, at, asked] = (await readFile(file, 'utf8').catch(() => '')).split(' ');
    if (!at) await new Promise((done) => setTimeout(done, 20)); // another command is writing it
    else if (id === scene) return null;
    else if (!asked || Date.now() - at < 30_000) {
      await appendFile(file, ' asked');
      return id;
    } else await rm(file, { force: true });
  }
}
/** The line is written: on which scene. Null: none was asked for. */
export async function lineWritten(root) {
  const [id] = (await readFile(join(root, LINE), 'utf8').catch(() => '')).split(' ');
  await rm(join(root, LINE), { force: true });
  await write(root, await readMode(root)); // what was seen so far stays known when the chat with its log is thrown away
  return id || null;
}
/** Looked at, whatever a file says: the words where ways meet, what was said once. */
export async function lookedAt(root, what, id = null, mark = '') {
  const was = await readMode(root);
  await write(root, {
    ...was,
    looked: {
      ...was.looked,
      [what]: id === null ? new Date().toISOString() : { ...was.looked[what], ...(typeof id === 'object' ? id : { [id]: mark }) },
    },
  });
}
/** Another story takes the place of the one that was looked at; what was given to think about stays said. */
export async function unlook(root) {
  const was = await readMode(root);
  if (Object.keys({ ...was.looked, ...was.laid }).some((one) => one !== 'said'))
    await write(root, { ...was, looked: was.looked.said ? { said: was.looked.said } : {}, laid: {} });
  await rm(join(root, LINE), { force: true });
}
