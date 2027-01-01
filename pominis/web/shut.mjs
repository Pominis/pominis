/**
 * What of OpenFilm needs a computer of one's own, and so stands online with "In the desktop app" in the place of its button (../page/DesktopMark.tsx). Nothing is
 * left out: whoever looks for it finds it, and what it is. out.mjs refuses what the page would not ask for any more.
 *
 *   what                                           why not here
 *   assistants installed on the machine            Claude Code, Codex … are programs with a sign-in of their maker's on that machine
 *   Blender, DaVinci Resolve, After Effects,
 *   Unity and every other app OpenFilm drives,
 *   the Browser, the computer itself               the program itself, open on the person's screen
 *   local models, ComfyUI, a service at an http
 *   address or in one's own net                    they run on the person's graphics card, behind their own router
 *   the machine's folders, "show in folder",
 *   another place for the projects                 online a project lies in one's Studio; files go up and down by the browser
 *   diagnostics, updates, a proxy for GitHub       about the program on that machine
 *   Avatar                                        a presenter is filmed by a service with a key of one's own
 *   works that start a program of their own        `desktop` in ../plugins.json: Python with its packages, a Chrome that draws, an encoder
 *
 *   services with a key of one's own               online one makes with Pominis, out of the credits
 *
 * What one signs in to (Notion, Figma …) works here: the online Studio's server keeps the sign-in, outside of the Studio.
 */
import { readFileSync } from 'node:fs';
import { PLUGINS } from '../../packages/openfilm/src/plugins.mjs';
import { OUT } from './out.mjs';

const { skills } = JSON.parse(readFileSync(new URL('../plugins.json', import.meta.url), 'utf8'));
/** Whose it is and its name; the page says it at each (`openfilmWeb.desktop`). */
export const DESKTOP = OUT
  ? [
      'browser',
      'avatar', // a presenter who speaks what is written: no model our service offers does it yet, and a key of one's own is for one's own computer
      ...PLUGINS.filter((one) => one.local || Object.values(one.mcpServers ?? {}).some(({ url }) => url?.startsWith('http:'))).map(
        ({ id }) => id,
      ),
    ]
      .map((id) => `openfilm/${id}`)
      .concat(skills.filter((one) => one.desktop).map((one) => `${one.owner}/${one.name}`))
  : [];
