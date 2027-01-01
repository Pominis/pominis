/**
 * Pominis Studio in an ordinary browser tab: OpenFilm's Studio and its app's agents in one plain Node process, no Electron.
 * The chat's record (chat-ipc.mjs), the agents' turns (local-agents-ipc.mjs) and the roster (agent-roster.mjs) are the
 * app's own files as they are; `ipcMain` is this file's, over HTTP and a WebSocket (ipc.js is the page's side).
 *
 *   pominis/dev.sh        needs the built page (pominis/build.sh)
 *
 * What may leave for OpenFilm's servers is their free library, when somebody opens it, and nothing else (quiet.mjs).
 */
import { DESK, handsOf } from './tab/hands.mjs';
import { unasked } from './quiet.mjs';
import { signedIn } from './met.mjs';
import { DESKTOP } from './shut.mjs';
import './trash.mjs';
import { Server, createServer } from 'node:http';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStudio } from '../../packages/openfilm/studio/server/server.mjs';
import { desktopAccount } from '../../packages/openfilm/studio/server/account.mjs';
import { acceptWebSocket } from '../../packages/openfilm/studio/server/websocket.mjs';
import { closeBrowsers } from '../../packages/openfilm/src/browser.mjs';
import { recordProblem } from '../../packages/openfilm/src/problems.mjs';
import { readPreferences, registerChatIpc, writePreferences } from '../../apps/desktop/src/chat-ipc.mjs';
import { firstMessageOf } from '../../apps/desktop/src/first-message.mjs';
import { createChatDrafts } from '../../apps/desktop/src/chat-drafts.mjs';
import { registerLocalAgentIpc } from '../../apps/desktop/src/local-agents-ipc.mjs';
import { AGENT_IDS, createRoster } from '../../apps/desktop/src/agent-roster.mjs';
import { createOpenFilmAgent } from '../../apps/desktop/src/openfilm-agent.mjs';
import {
  closeEverySession,
  listAgents,
  localAgent,
  openAgentInstaller,
  openAgentSignIn,
  setChosenPaths,
  signOutAgent,
} from '../../apps/desktop/src/agents.mjs';
import { installOpenfilmCommand } from '../../apps/desktop/src/openfilm-command.mjs';
import { readSessions, saveSessions } from '../../apps/desktop/src/chat-store.mjs';
import { navigationSessions } from '../../apps/desktop/src/session-navigation.mjs';
import { BRAND } from '../brand.mjs';
import { registerPlugins } from './plugins.mjs';
import { layShelf } from './shelf.mjs';
import { whenGone } from './stays.mjs';
import { stayAwake } from './awake.mjs';
import { OUT } from './out.mjs';
import { AT, openDesk } from './tab/desk.mjs';
import { cancelSignIn } from '../../packages/openfilm/studio/server/sign-in.mjs';
import { SELF, turnsEnd } from './turns.mjs';
import { busy } from '../money/story.mjs';
import { unfinished } from '../money/ledger.mjs';
import * as till from '../money/till.mjs';
import { actOnChatFile } from '../../apps/desktop/src/chat-file.mjs';
import { SMALL } from '../money/turns.mjs';
import { bring, collect, waiting } from './collected.mjs';
import { by } from '../../plugins/story/speak.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.OPENFILM_STUDIO_PORT ?? 4899);
const HOME = process.env.OPENFILM_HOME;
const DATA = join(HOME, 'web');
const IPC = `http://127.0.0.1:${PORT + 6}`;
const log = (line) => process.stdout.write(line.endsWith('\n') ? line : `${line}\n`);
mkdirSync(DATA, { recursive: true });
let told = { key: null };
let enters = '';

/* ── the page: the app's own window, with the app's own preload run on ipc.js before it ── */
const dist = join(DATA, 'page');
rmSync(dist, { recursive: true, force: true });
cpSync(join(here, '../../apps/desktop/shell/dist'), dist, { recursive: true });
const head = `window.openfilmWeb=${JSON.stringify({
  base: OUT?.desk ?? IPC,
  online: Boolean(OUT),
  guest: process.env.POMINIS_GUEST === '1',
  desktop: DESKTOP,
  addresses: { POMINIS_SERVICE: BRAND.service, POMINIS_COMMUNITY: BRAND.community, POMINIS_SITE: BRAND.site },
  work: DESK && {
    film: `${OUT?.film ?? `http://localhost:${DESK.port}`}${AT}`,
    small: `${OUT?.more ?? `http://localhost:${DESK.port}`}${AT}`,
  },
  preload: readFileSync(join(here, '../../apps/desktop/src/preload.cjs'), 'utf8'),
}).replace(/</g, '\\u003c')};\n${readFileSync(join(here, 'ipc.js'), 'utf8')}${enters}${
  DESK ? readFileSync(join(here, 'tab/page.js'), 'utf8') : ''
}`;
const name = `web-${createHash('sha256').update(head).digest('hex').slice(0, 10)}.js`;
writeFileSync(join(dist, 'assets', name), head);
writeFileSync(
  join(dist, 'index.html'),
  readFileSync(join(dist, 'index.html'), 'utf8').replace(
    '<script type="module"',
    `<script src="/assets/${name}"></script>\n<script type="module"`,
  ),
);

/* ── ipcMain, and each tab as the `sender` the handlers know ── */
const handlers = new Map();
const turns = turnsEnd({ log, till, tongue: () => shown });
const ipcMain = {
  handle: (channel, fn) => {
    handlers.set(channel, turns.around(channel, fn));
  },
  on: (channel, fn) => {
    handlers.set(channel, fn);
  },
};
const tabs = new Map();
const GONE_MS = 15_000;
const STAYS_MS = 30 * 60_000; // so long an assistant goes on online with nobody there
function tabOf(id) {
  if (!tabs.has(id)) {
    const gone = new Set();
    const waiting = [];
    tabs.set(id, {
      id,
      live: null,
      destroyed: false,
      off: () => {},
      next: null,
      send(channel, value) {
        if (this.live) this.live({ channel, value });
        else if (this.next) this.next.send(channel, value);
        else waiting.push({ channel, value });
      },
      /* told to the page that comes next in this tab */
      later(channel, value) {
        waiting.push({ channel, value });
      },
      isDestroyed() {
        return this.destroyed;
      },
      once(_event, fn) {
        gone.add(fn);
      },
      /* its window was closed, and another one is open at the same project already: the turn goes on there, and ends with that one */
      follow(next) {
        if (this.live || this.next || this.destroyed) return;
        this.off();
        this.next = next;
        next.once('destroyed', () => this.next === next && this.end());
      },
      end() {
        this.destroyed = true;
        tabs.delete(id);
        desk?.gone(id);
        for (const fn of gone) fn();
      },
      connected(send) {
        this.off();
        this.next = null;
        this.live = send;
        for (const m of waiting.splice(0)) send(m);
      },
      /* a reload comes back within seconds; a tab closed does not: its sessions end then, as a window's do, and online when their work is done (stays.mjs) */
      left(send) {
        if (this.live !== send) return;
        this.live = null;
        this.off = whenGone({
          works: () => Boolean(OUT) && agents?.working().length > 0,
          end: () => this.end(),
          away: () => desk?.gone(id),
          every: GONE_MS,
          most: STAYS_MS,
        });
      },
    });
  }
  return tabs.get(id);
}
const broadcast = (channel, value) => {
  for (const tab of tabs.values()) tab.send(channel, value);
};
const trusted = (event) => event === SELF || tabs.has(event.sender?.id);

/* ── Studio ── */
let agents = null;
const awake = stayAwake({ making: busy, log: (line) => log(line) });
/* the key that says "this is the person" (it changes services, answers a question about money): new at each start and in this process only.
   What an earlier version kept in a file is deleted; run.json names the assistants' key, as in OpenFilm's Mac app */
const key = told.key ?? randomBytes(24).toString('hex');
rmSync(join(HOME, 'key'), { force: true });
await layShelf(log);
await signedIn();
const agentSessions = new Map();
const studio = await unasked(() =>
  startStudio({
    port: PORT,
    advertise: true,
    keepKey: true,
    key,
    indexMedia: false,
    editorDir: dist,
    stays: true,
    /* a page of our service: signing in, topping up. The first look at the Studio itself is opened by whoever started it */
    openBrowser: (url) => {
      if (!BRAND.service || !url.startsWith(BRAND.service)) return;
      broadcast('pominis:open', { url, here: true });
    },
    onPluginEvent: awake.event,
    /* what a command of OpenFilm's assistant may ask of the Studio: its own project's things, while its turn runs */ agentSessions,
    working: () => agents?.working() ?? [],
    release: (folder) => agents?.release(folder),
    /* as their app does (main.mjs, answerStudio): the assistant the chat used last, else the first one that is ready */
    askAgent: async (text, signal, model, images, onText, how) => {
      const ready = offered(roster?.list() ?? []).flatMap((one) => (one.status === 'ready' ? [one.id] : []));
      const last = agents.lastAgent();
      const agent = model?.agent ?? (ready.includes(last) ? last : ready[0]);
      if (!ready.includes(agent)) throw Object.assign(new Error('No agent is connected.'), { code: 'no-agent' });
      return agents.ask(agent, text, signal, model?.options ?? (agent === 'openfilm' ? { model: SMALL } : undefined), images, onText, how);
    },
  }),
);
async function api(path, method = 'GET', body) {
  const res = await fetch(`${studio.origin}${path}`, {
    method,
    headers: { 'x-studio-key': studio.key, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const said = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(said?.error ?? `Studio answered ${res.status}`), said?.code ? { code: said.code } : {});
  return said;
}
const projects = async () => (await api('/api/projects')).projects;
const projectApi = async (dir) => {
  const found = (await projects()).find((p) => resolve(p.path) === resolve(dir));
  if (!found) throw Object.assign(new Error("not a project of Studio's"), { code: 'gone' });
  return `/api/projects/${encodeURIComponent(found.id)}`;
};
const turnApi = async (dir, id, what = '') => `${await projectApi(dir)}/history/turns/${encodeURIComponent(id)}${what}`;

/* ── the app's own handlers ── */
const { projectFiles } = registerChatIpc(ipcMain, {
  trusted,
  log,
  dataDir: DATA,
  tell: broadcast,
  reveal: () => {},
  projects: async () => (await projects()).map((p) => p.path),
  trash: async (path) => {
    rmSync(path, { recursive: true, force: true });
  },
  turns: {
    keep: async (dir, id, body) => api(await turnApi(dir, id), 'POST', body),
    undo: async (dir, id) => api(await turnApi(dir, id, '/undo'), 'POST'),
    list: async (dir) => (await api(`${await projectApi(dir)}/history/turns`)).turns,
    start: async (dir, id, session) => api(await turnApi(dir, id, '/start'), 'POST', session ? { session } : {}),
    end: async (dir, id) => api(await turnApi(dir, id, '/end'), 'POST', {}),
  },
});
let roster = null;
/** In the language the page shows (ipc.js says it with every call). */
let shown = 'en';
const say = (words) => by(shown, words);
/** The assistants offered: what OpenFilm offers, but for its own account and credits (../brand.mjs). POMINIS_AGENTS=claude: only these (the demo, whose assistant is a stand-in). */
const ONLY = process.env.POMINIS_AGENTS?.split(',');
const OFFERED = AGENT_IDS.filter((id) => (BRAND.service || id !== 'openfilm') && (!OUT || id !== 'byok') && (!ONLY || ONLY.includes(id))); // online no key of one's own (../page/ours.ts)
/** The person's own come first, their account's last: whoever has one of their own pays nothing here. */
const offered = (list) =>
  list
    ?.filter((one) => OFFERED.includes(one.id))
    .map((one) => (one.id === 'openfilm' ? { ...one, name: BRAND.maker } : one))
    .sort((a, b) => (a.id === 'openfilm') - (b.id === 'openfilm'));
const plugins = registerPlugins(ipcMain, {
  trusted,
  log,
  dataDir: DATA,
  broadcast,
  anybody: () => [...tabs.values()].some((tab) => tab.live),
  projects: async () => (await projects()).map((p) => p.path),
  refreshSkills: (agent) => agents?.refreshSkills(agent),
  say,
});
agents = registerLocalAgentIpc(ipcMain, {
  trusted,
  log,
  skills: { ...plugins.skills, projectFiles },
  agentWaitMinutes: () => readPreferences(DATA).agentWaitMinutes,
  /* online, and in the sandbox of our tests, the whole Studio is in a box already, and its assistant's commands go as before (../app/names.mjs, pi-shell) */
  studioAddress: () => (OUT || process.env.POMINIS_BOXED ? null : { origin: studio.origin, pagesOrigin: studio.pagesOrigin }),
  harness: async (id) => (id === 'byok' || (id === 'openfilm' && BRAND.service) ? roster?.harness(id) ?? null : null),
  onConnectionResult: (id, error) => roster?.recordConnectionResult(id, error),
  onTouch: ({ cwd, turnId, paths, call, ends, at }) => {
    void turnApi(cwd, turnId, '/touch')
      .then((p) => api(p, 'POST', { paths, call, ends, at }))
      .catch(() => {});
  },
  binDir: installOpenfilmCommand(DATA),
  onWorking: (folders) => {
    awake.working(folders);
    agentSessions.clear();
    for (const [one, what] of agents?.studioSessions() ?? []) agentSessions.set(one, what);
  },
  /* where the Studio's folders and its drawing browser are, and that OpenFilm's servers are closed (quiet.mjs) */
  env: {
    ...handsOf(),
    ...(process.env.POMINIS_BOXED ? { POMINIS_BOXED: '1' } : {}),
    ...(process.env.POMINIS_TRASH ? { OPENFILM_TRASH_DIR: process.env.POMINIS_TRASH } : {}),
    ...Object.fromEntries(
      Object.entries(process.env).filter(([k]) =>
        /^OPENFILM_(HOME|INSTALL_DIR|LIBRARY|SHARED_HOME|SKILLS|EXPORTS|STUDIO_PORT|NO_\w+|API_URL|LIBRARY_URL|COMMUNITY_\w+|EXAMPLES_INDEX|SKILLS_INDEX|OPENROUTER_URL)$|^(PLAYWRIGHT_BROWSERS_PATH|DO_NOT_TRACK|CLAUDE_CODE_TMPDIR)$/.test(
          k,
        ),
      ),
    ),
  },
});
/* OpenFilm's own assistant with the account at our service, for whoever has none of their own (as the app itself has it) */
const withAccount = BRAND.service && OFFERED.includes('openfilm');
/* it asks through our till: no turn takes more than what was said before */
const counter = withAccount
  ? await till.openTill({
      log,
      tell: process.env.POMINIS_TILL
        ? (turn, usage) => log(`till ${JSON.stringify({ at: new Date().toISOString(), turn: turn.id, most: turn.most, ...usage })}`)
        : undefined,
    })
  : null;
const accountAgent = withAccount
  ? createOpenFilmAgent({
      dataDir: DATA,
      readAccount: async (options) => ({ ...(await desktopAccount({ ...options, strict: true })), baseUrl: counter.base }),
      signIn: (options) => api('/api/providers/openfilm/sign-in', 'POST', options?.add ? { add: true } : {}),
      cancelSignIn: () => api('/api/providers/openfilm/sign-in/cancel', 'POST'),
      signOut: () => api('/api/providers/openfilm/key', 'DELETE'),
      closeSessions: () => agents?.closeAgent('openfilm'),
      refreshSessions: () => agents?.refreshSkills('openfilm'),
      onChange: () => broadcast('desktop:agents', offered(roster?.list())),
    })
  : null;
if (accountAgent) setInterval(() => void accountAgent.refresh(), 2000).unref();
roster = createRoster({
  ...(accountAgent ? { openfilm: accountAgent } : {}),
  dataDir: DATA,
  localAgents: ({ ids = OFFERED, ...how } = {}) => listAgents({ ...how, ids: ids.filter((id) => OFFERED.includes(id) && id !== 'byok') }),
  localAgent,
  usePaths: setChosenPaths,
  /* its maker's own sign-in opens in Terminal */
  openSignIn: (id) => openAgentSignIn(id, { track: true }),
  signOut: signOutAgent,
  openInstaller: openAgentInstaller,
  closeSessions: (id) => agents.closeAgent(id),
  resetAgent: (id) => agents.refreshSkills(id),
  seal: (text) => Buffer.from(text),
  unseal: (data) => data.toString(),
  catalog: () => undefined,
  updateState: () => undefined,
  onChange: (list) => broadcast('desktop:agents', offered(roster?.list() ?? list)),
});

/* ── what main.mjs answers itself, as far as one tab of one project needs it ── */
const layout = { chatOpen: true, chatWidth: 340 };
const answer = (channel, fn) => ipcMain.handle(channel, (event, ...args) => fn(args[0] ?? {}, event));
answer('desktop:hello', () => ({
  flavor: 'web',
  version: BRAND.version,
  ffmpeg: true,
  update: null,
  ...layout,
  chatMin: 340,
  studioMin: 640,
  fullScreen: false,
}));
answer('desktop:layout', (next) => {
  layout.chatOpen = next.chatOpen === true;
  if (Number.isFinite(next.chatWidth)) layout.chatWidth = next.chatWidth;
});
answer('desktop:app-focused', () => true);
answer('desktop:agents:list', () => {
  void roster.refresh();
  return offered(roster.list());
});
answer('desktop:agents:refresh', () => roster.recheck());
answer('desktop:agents:connect', ({ id }) => roster.connect(String(id)));
answer('desktop:agents:shown', ({ id, shown }) => {
  roster.setShown(String(id), shown === true);
  return { ok: true };
});
answer('desktop:agents:cancel-sign-in', async ({ id }) => (await roster.cancelSignIn(String(id))) ?? { ok: true });
answer('desktop:agents:disconnect', async ({ id }) => (await roster.disconnect(String(id))) ?? { ok: true });
answer('desktop:agents:install', ({ id }) => roster.install(String(id)));
answer('desktop:agents:switch-account', ({ id }) => roster.switchAccount(String(id)));
/* the own key, and a model on the person's own computer, which needs none (Ollama, LM Studio, vLLM: found by itself) */
answer('desktop:agents:own-model', ({ config }) => roster.saveOwnModel(config));
answer('desktop:agents:own-model-remove', ({ id }) => {
  roster.removeOwnModel(String(id));
  return { ok: true };
});
answer('desktop:agents:own-services', () => roster.localServices());
answer('desktop:agents:own-models-at', ({ format, baseUrl }) => roster.modelsAt({ format, baseUrl }));
/* what the tab does for the Studio (tab/desk.mjs): a page takes a work when it hears of one, and when it comes. It asks through its open line: of the six requests a browser
   has for one address all may be waiting for that very work */
const desk = DESK
  ? openDesk({ ...DESK, log, wake: (many) => broadcast('pominis:work', many), anybody: () => [...tabs.values()].some((tab) => tab.live) })
  : null;
/* whether nobody is there who could make a sound here in their tab: then what is paid for is ordered all the same, and its loudness waits (../money/story.mjs) */
if (desk) globalThis.pominisNobody = () => !desk.present(['aac']);
/* a finished export goes to the maker's own computer: where to fetch its files from (a folder as a ZIP), for ten minutes */
answer('pominis:made', async ({ project, job }) => {
  const { exports } = await api(`/api/plugins/film/projects/${encodeURIComponent(String(project))}/exports`);
  const one = exports.find((x) => x.id === job && x.status === 'done');
  return Promise.all((one?.outputs ?? []).map(async (path) => desk.give(statSync(path).isDirectory() ? await folderAsZip(path) : path)));
});
/* what somebody has typed and not sent, for each conversation: kept on this computer beside the projects, never in one */
const drafts = createChatDrafts(join(DATA, 'chat-drafts'), {
  onError: (code, projectId) => {
    log(`chat drafts: ${code}`);
    if (projectId) broadcast('desktop:chat:draft-error', projectId);
  },
});
answer('desktop:chat:drafts', ({ projectId }) => drafts.read(projectId));
answer('desktop:chat:draft', ({ projectId, sessionId, data, current }) => {
  if (current && !drafts.select(projectId, sessionId)) return false;
  return data === undefined || drafts.write(projectId, sessionId, data);
});
/** A folder an export has made, as one file beside it. */
async function folderAsZip(path) {
  const { zipFiles } = await import('../../packages/openfilm/studio/server/zip.mjs');
  const files = readdirSync(path, { recursive: true, withFileTypes: true }).filter((one) => one.isFile());
  await zipFiles(
    `${path}.zip`,
    files.map((one) => ({
      name: join(basename(path), relative(path, join(one.parentPath, one.name))),
      file: join(one.parentPath, one.name),
    })),
  );
  return `${path}.zip`;
}
const chatsOf = (p) => {
  const kept = readSessions(p.path);
  const writing = drafts.current(p.id);
  return { ...navigationSessions(kept.sessions, writing ?? kept.last), ...(writing ? { writing: true } : {}) };
};
answer('desktop:chat-file', async ({ projectId, path }) => {
  const project = (await projects()).find((one) => one.id === projectId);
  return project ? actOnChatFile(project, path, 'check', {}) : false;
});
answer('desktop:conversations:list', async ({ projectId }) => {
  const p = (await projects()).find((x) => x.id === projectId);
  return p ? chatsOf(p) : null;
});
answer('desktop:conversations:list-many', async ({ projectIds }) =>
  Object.fromEntries((await projects()).filter((p) => projectIds?.includes(p.id) && !p.missing).map((p) => [p.id, chatsOf(p)])),
);
answer('desktop:conversations:open', async ({ projectId, sessionId, message, away }, event) => {
  const first = sessionId === null ? firstMessageOf(typeof message === 'string' ? { text: message } : message) : null;
  event.sender[away ? 'later' : 'send']('desktop:conversations:select', { projectId, sessionId, ...(first ? { message: first } : {}) });
  return true;
});
answer('desktop:conversations:edit', async ({ projectId, sessionId, edit }, event) => {
  event.sender.send('desktop:conversations:edit', { projectId, sessionId, edit });
  return true;
});
answer('desktop:agents:automatic', ({ id }) => roster.useAutomatic(String(id)));
answer('desktop:agents:stop-install-check', ({ id }) => {
  roster.stopInstallCheck(String(id));
  return { ok: true };
});
answer('desktop:agents:diagnose', ({ id }) => roster.diagnose(String(id)));
/* a project is a tab in the app; a browser goes to it in the tab one is at (ipc.js does that). Here only what every window has to hear: which projects are gone, and which somebody took out of the list at the left */
const OFF = join(DATA, 'off-sidebar.json');
let off = [];
try {
  off = JSON.parse(readFileSync(OFF, 'utf8'));
} catch {
  /* none */
}
const listed = () => ({ tabs: [], offSidebar: off });
const setOff = (next) => {
  off = next;
  writeFileSync(OFF, JSON.stringify(off));
  broadcast('desktop:tabs', listed());
};
answer('desktop:tabs:list', () => ({ self: null, ...listed() }));
answer('desktop:tabs:new', ({ projectId }) => {
  if (off.includes(projectId)) setOff(off.filter((id) => id !== projectId));
  return { ok: true };
});
answer('desktop:tabs:open', () => ({ ok: true }));
answer('desktop:tabs:report', () => ({ ok: true }));
answer('desktop:tabs:retitle', () => ({ ok: true }));
answer('desktop:tabs:gone', ({ projectIds }) => {
  broadcast('desktop:projects:gone', projectIds);
  return { ok: true };
});
answer('desktop:tabs:remove-from-sidebar', ({ projectId }) => {
  setOff([...new Set([...off, String(projectId)])]);
  return { ok: true };
});
/* the app's own windows, Browser, updates and menus: there are none here, and nobody waits for an answer */
const EMPTY = {
  'desktop:windows:list': [],
  'desktop:browser:state': { tabs: [], downloads: [], bookmarks: [] },
  'desktop:pick-files': [],
  'desktop:local-agents:targets': [], // apps of the computer an assistant may use: none from a page
  'desktop:skills:elsewhere': [],
  ...Object.fromEntries(
    [
      'conversations:switching',
      'account-menu',
      'conversations:publish',
      'windows:title',
      'theme',
      'language',
      'zoom',
      'take-link',
      'update-state',
      'update-check',
      'capture',
      'browser:place',
      'agents:usage',
      'agents:model-refresh',
      'agents:report',
    ].map((name) => [`desktop:${name}`, null]),
  ),
};

/* ── the way in: Studio's own cookie, and only from Studio's own page ── */
const calls = new Map();
const cookieOf = (req) => new RegExp(`(?:^|;\\s*)openfilm_studio_${PORT}=([^;]+)`).exec(req.headers.cookie ?? '')?.[1];
const allowed = (req) => req.headers.origin === studio.origin && cookieOf(req) === studio.key;
const unpack = (v) =>
  v && typeof v === 'object'
    ? typeof v.$bytes === 'string'
      ? new Uint8Array(Buffer.from(v.$bytes, 'base64'))
      : Array.isArray(v)
      ? v.map(unpack)
      : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)]))
    : v;
const door = createServer(async (req, res) => {
  const url = new URL(req.url, IPC);
  const reply = (status, body) => {
    res.writeHead(status, {
      'content-type': 'application/json',
      'access-control-allow-origin': studio.origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'content-type',
    });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return reply(200, {});
  if (url.pathname === '/open') {
    const good = ticket !== null && url.searchParams.get('ticket') === ticket;
    if (good) ticket = null;
    res.writeHead(302, {
      location: good ? `${studio.origin}/open?key=${studio.key}` : `${studio.origin}/`,
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
    });
    return res.end(); // used up: the browser it let in is in; another one reads how to get a new one
  }
  if (!allowed(req)) return reply(403, { error: 'not from Studio' });
  if (url.pathname === '/calls') return reply(200, Object.fromEntries(calls));
  const channel = plainly(url.pathname.replace(/^\/ipc\//, ''));
  const chunks = [];
  try {
    for await (const c of req) chunks.push(c);
  } catch {
    return res.destroy(); // whoever asked has gone in the middle of it
  }
  const fn = handlers.get(channel);
  /* a press that asks for something nobody here answers looks dead: said in the log, and the walk stops at it (../dev/walk.mjs) */
  const known = Boolean(fn) || channel in EMPTY;
  if (!known && !calls.has(channel)) log(`unanswered: ${channel}`);
  calls.set(channel, { n: (calls.get(channel)?.n ?? 0) + 1, here: Boolean(fn), known });
  if (!fn) return reply(200, { value: EMPTY[channel] ?? null });
  shown = url.searchParams.get('lang') || shown;
  try {
    reply(200, {
      value: await fn({ sender: tabOf(url.searchParams.get('tab')) }, ...unpack(JSON.parse(Buffer.concat(chunks).toString() || '[]'))),
    });
  } catch (e) {
    reply(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
door.on('upgrade', (req, socket) => {
  if (!allowed(req)) return void socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  const tab = tabOf(new URL(req.url, IPC).searchParams.get('tab'));
  const send = acceptWebSocket(
    req,
    socket,
    () => tab.left(send),
    (text) => desk?.asked(tab, text),
  );
  if (send) tab.connected(send);
});
/* a browser that is not let in reads how to get in, in place of theirs, which names a command nobody here has */
const LOCKED = readFileSync(join(here, 'locked.html'));
const emit = Server.prototype.emit;
Server.prototype.emit = function (what, req, res, ...rest) {
  /* while it is tried (../dev/sandbox.sh) no window of the system opens for files, as OpenFilm opens one: the page's own stands in */
  if (process.env.POMINIS_TRASH && what === 'request' && this.address()?.port === PORT && /^\/api\/pick-(files|folder)$/.test(req.url)) {
    res.writeHead(501, { 'content-type': 'application/json' });
    res.end('{"error":"chosen in the page"}');
    return true;
  }
  if (
    what !== 'request' ||
    this.address()?.port !== PORT ||
    req.headers['sec-fetch-dest'] !== 'document' ||
    cookieOf(req) === studio.key ||
    /[?&]key=/.test(req.url)
  )
    return emit.call(this, what, req, res, ...rest);
  res.writeHead(403, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(LOCKED);
  return true;
};
/* the way in: an address that works once and leads to the one with the key, so that what a window or a log shows is worth nothing afterwards */
let ticket = null;
const wayIn = () => {
  ticket = randomBytes(24).toString('hex');
  const address = `${IPC}/open?ticket=${ticket}`;
  log(`Pominis Studio is ready. Open in a browser (this address works once): ${address}`);
  globalThis.pominisReady?.(address); /* from a terminal: ../app/terminal.mjs */
};
door.listen(PORT + 6, '127.0.0.1', OUT ? undefined : wayIn);
/* what was being made when this Studio ended goes on now, and not only when somebody opens its project */
void unfinished().then(
  async (projects) => {
    for (const project of projects)
      await api(`/api/pominis/making/${encodeURIComponent(project)}`).catch((error) => log(`going on: ${error.message}`));
  },
  (error) => log(`going on: ${error.message}`),
);
/* so does what lay ready for a card of the canvas; the story's own things have gone on by then */
/* and for whoever opens the canvas again while something is being made (../money/routes.mjs) */
globalThis.pominisLeft = { waiting: (project) => waiting(project, api), bring: (project) => bring(project, api, log) };
const began = Date.now();
setTimeout(async () => {
  try {
    const come = await collect({ projects: await projects(), api, since: began, log });
    if (come) log(`${come} came that had been ordered before`);
  } catch (error) {
    log(`not looked for what was ordered: ${error.message}`); // never the end of a Studio: the next start looks again
  }
}, 20_000).unref();
let out = null;
if (process.stdin.isTTY) {
  log('Enter: a new address, for another browser. Ctrl-C: stop.');
  process.stdin.on('data', wayIn);
}
const stop = async () => {
  out?.close();
  counter?.close();
  desk?.close();
  drafts.flush();
  closeEverySession();
  await turns.close();
  await plugins.close();
  await studio.close().catch(() => {});
  process.exit(0);
};
/* as OpenFilm's own start has it (packages/openfilm/studio/server/main.mjs), whose place this file takes: what nobody waited for is written down and ends nothing */
process.on('uncaughtException', (error) => {
  console.error('uncaught:', error);
  recordProblem({ area: 'studio', step: 'uncaught', what: String(error?.message ?? error) });
  if (/playwright-core/.test(String(error?.stack ?? ''))) return void closeBrowsers();
  process.exit(1);
});
process.on('unhandledRejection', (error) => {
  console.error('unhandled rejection:', error);
  recordProblem({ area: 'studio', step: 'unhandled rejection', what: String(error?.message ?? error) });
});
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
