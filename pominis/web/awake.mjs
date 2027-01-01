/**
 * The Mac does not go to sleep while an assistant works, a film is drawn or pictures and voices are made: a sleeping Mac breaks the turn. The rule is
 * OpenFilm's own (keep-awake.mjs of its app), with macOS's `caffeinate` where the app has Electron; it ends with this process, whatever happens.
 * The screen goes dark as ever, and a closed lid still sleeps.
 */
import { spawn } from 'node:child_process';
import { keepAwake, watchExportActivity } from '../../apps/desktop/src/keep-awake.mjs';

/** `making()`: whether pictures, voices or music are on their way. Gives what OpenFilm's Studio and its assistants are to tell: { working, event, close }. */
export function stayAwake({ making, log = () => {}, program = '/usr/bin/caffeinate', every = 5000 }) {
  let one = null;
  const blocker = {
    start: () => {
      const held = {
        child: process.platform === 'darwin' ? spawn(program, ['-i', '-w', String(process.pid)], { stdio: 'ignore' }) : null,
        on: true,
      };
      held.child?.on('error', (error) => {
        log(`awake: ${error.message}\n`);
      });
      held.child?.on('exit', () => {
        held.on = false;
      });
      one = held;
      return 1;
    },
    stop: () => {
      one?.child?.kill();
      one = null;
    },
    isStarted: () => one?.on === true,
  };
  const awake = keepAwake(blocker, (on) => log(`${on ? 'awake while something is made' : 'nothing is made: the Mac may sleep'}\n`));
  const look = setInterval(() => awake.set(making(), 'making'), every);
  look.unref();
  return {
    working: (folders) => awake.set(folders.length > 0),
    event: watchExportActivity((active) => awake.set(active, 'export')),
    close: () => {
      clearInterval(look);
      blocker.stop();
    },
  };
}
