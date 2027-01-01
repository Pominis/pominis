/** The app's first module, before anything of OpenFilm's (rules.mjs puts it at the head of their main.mjs): what may leave for their servers (../web/quiet.mjs), and the same said to the Studio's process and to what an assistant runs. */
import '../web/quiet.mjs';

/* the same folder for all of them, also where a module of theirs asks for it by itself */
if (process.env.POMINIS_HOME) process.env.OPENFILM_HOME = process.env.POMINIS_HOME;
else delete process.env.OPENFILM_HOME;

/** Programs that run on the app's own Node read no archive: a file of ours is named where it lies beside it. */
const onDisk = (path) => path.replace(/([\\/])app\.asar(?=[\\/])/, '$1app.asar.unpacked');
const TRY = process.env.POMINIS_UNSEEN; // for tests (../dev/try-app.sh): it runs, nothing appears, and stand-ins of the services may be named; else the Studio takes keys and addresses from its settings only
const passed = (name) =>
  /^OPENFILM_(NO_\w+|API_URL|LIBRARY_URL|COMMUNITY_\w+|EXAMPLES_INDEX|SKILLS_INDEX)$|^POMINIS_SERVICE$/.test(name) ||
  (TRY && /^(OPENROUTER|ELEVENLABS)_API_KEY$|^OPENFILM_(OPENROUTER|ELEVENLABS)_URL$/.test(name));
export const CLOSED = Object.fromEntries(
  Object.entries(process.env)
    .filter(([name]) => passed(name))
    .map(([name, value]) => [name, onDisk(value)]),
);
if (TRY) await import('./unseen.mjs');
