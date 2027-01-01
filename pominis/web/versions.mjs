/**
 * Versions are saved by themselves from the first start on. OpenFilm leaves that off, and then somebody whose story file is damaged finds
 * nothing behind the clock (the button "Open versions" of the story page leads there). What is saved, when, and the switch in the window of
 * versions are OpenFilm's (studio/server/auto-versions.mjs); this turns it on once, and who turns it off afterwards has chosen.
 *
 * Read by ../money/routes.mjs, which the Studio loads before it looks at its preferences, in the browser version and in the app.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { studioHome } from '../../packages/openfilm/studio/server/projects.mjs';
import { writePrefs } from '../../packages/openfilm/studio/server/prefs.mjs';

export function versionsOn(home = studioHome()) {
  const told = join(home, 'pominis-versions');
  if (existsSync(told)) return false;
  try {
    mkdirSync(home, { recursive: true });
    writePrefs({ autoVersions: true });
    writeFileSync(told, 'Turned on once, at the first start; the switch in the window of versions holds since.\n');
    return true;
  } catch {
    return false;
  } // nothing can be written: as it was
}
versionsOn();
