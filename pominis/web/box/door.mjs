/**
 * The one way from a command in the box (box.mjs) to the Studio. The key that lies in the Studio's `run.json` opens every project there is, and no command sees it: here it is added, outside of the
 * box, to what a command of this conversation asks for this project, and nothing else is passed on. OpenFilm 0.6.1 had keys for one conversation in its server (`agentSessions`), and took them out with
 * the box; so the same is kept here, before the server, without a line of it changed.
 *
 * Open: the actions of the plugins that come with the Studio, and those that reach a service (`spend`, `send`), which the server checks; media for this project (`media get`) and what it costs; what the
 * person has changed meanwhile, and which files an action wrote. A plugin somebody else made runs in the box itself. A file an action is given lies in this project.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { isAbsolute, normalize, relative } from 'node:path';

const MOST = 8 << 20;
const PERSON = 'only the person does this, in Studio: it is their security or their money. Tell them what to do and why';
class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const same = (given, key) => {
  const [a, b] = [Buffer.from(String(given ?? '')), Buffer.from(key)];
  return a.length === b.length && timingSafeEqual(a, b);
};
const real = (path) => {
  try {
    return typeof path === 'string' && isAbsolute(path) ? realpathSync(path) : null;
  } catch {
    return null;
  }
};
async function bodyOf(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MOST) throw new Refused(413, 'too much');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    const said = text ? JSON.parse(text) : {};
    if (said && typeof said === 'object' && !Array.isArray(said)) return said;
  } catch {
    /* below */
  }
  throw new Refused(400, 'an object in JSON, please');
}

/** The paths an action's own description names, held to the project by the rules of the editor, links followed (OpenFilm 0.6.1, `checkActionPaths`). */
export function checkPaths(root, value, schema, inside) {
  if (Array.isArray(value) && schema?.items) {
    for (const item of value) checkPaths(root, item, schema.items, inside);
  } else if (value && typeof value === 'object' && schema?.properties) {
    for (const [key, item] of Object.entries(value))
      if (Object.hasOwn(schema.properties, key)) checkPaths(root, item, schema.properties[key], inside);
  } else if (typeof value === 'string' && (schema?.format === 'project-file' || schema?.format === 'project-output')) {
    if (value.startsWith('~')) throw new Refused(403, 'Use a path inside the current project.');
    const rel = isAbsolute(value) ? relative(root, value) : value;
    if (!rel || normalize(rel) === '.') return;
    try {
      inside(root, rel, { read: schema.format === 'project-file' });
    } catch (error) {
      throw new Refused(403, error.message);
    }
  }
}

/** studio: () => the Studio that runs ({ origin, key }), or null. conversation: whose commands these are. */
export async function openDoor({ studio, conversation }) {
  const keys = new Map(); // each key and the one project it opens
  async function goesTo(req, url, folder) {
    const [, head, ...rest] = url.pathname.split('/').slice(1).map(decodeURIComponent);
    const way = `${req.method} ${head}`;
    const mine = (path) => {
      if (real(path) !== folder) throw new Refused(403, PERSON);
      return folder;
    };
    if (way === 'GET kept' && !rest.length)
      return {
        path: ['kept'],
        query: { folder: mine(url.searchParams.get('folder')), agent: conversation ? `app:${conversation}` : 'pid:unknown' },
      };
    if (way === 'POST kept' && rest.join() === 'said') return { path: ['kept', 'said'], body: { id: (await bodyOf(req)).id } };
    if (way === 'POST touched' && !rest.length) {
      const { folder: of, session, paths } = await bodyOf(req);
      if (session !== conversation) throw new Refused(403, PERSON);
      return { path: ['touched'], body: { folder: mine(of), session, paths } };
    }
    if (way === 'GET get' && !rest.length)
      return {
        path: ['get'],
        query: Object.fromEntries(
          ['verb', 'web'].flatMap((name) => (url.searchParams.has(name) ? [[name, url.searchParams.get(name)]] : [])),
        ),
      };
    if (way === 'POST get' && ['quote', 'library'].includes(rest.join())) return { path: ['get', rest[0]], body: await bodyOf(req) };
    if (way === 'POST get' && ['', 'pending', 'recover'].includes(rest.join())) {
      const body = await bodyOf(req);
      return { path: ['get', ...rest], body: { ...body, folder: mine(body.folder), yes: false } };
    }
    if (head === 'actions' && !url.searchParams.has('project')) {
      const query = { folder: mine(url.searchParams.get('folder')) };
      if (req.method === 'GET' && !rest.length) return { path: ['actions'], query };
      if (req.method === 'POST' && (rest.length === 2 || rest.length === 3)) {
        const [{ actionTable, externalAction, inputProblems }, { inside }] = await Promise.all([
          import('../../../packages/openfilm/src/actions.mjs'),
          import('../../../packages/openfilm/studio/server/project-paths.mjs'),
        ]);
        const [plugin, name] = [rest.slice(0, -1).join('/'), rest.at(-1)];
        const action = (await actionTable({ project: folder })).find(
          (one) => one.plugin === plugin && one.name === name && one.where !== 'terminal',
        );
        if (!action) throw new Refused(404, 'no such action, or its plugin is off');
        if (!action.own && !externalAction(action)) throw new Refused(403, PERSON);
        const input = (await bodyOf(req)).input ?? {};
        const problems = inputProblems(action, input);
        if (problems.length) throw new Refused(400, problems.join('\n'));
        checkPaths(folder, input, action.input, inside);
        return { path: ['actions', ...rest], query, body: { input } };
      }
    }
    throw new Refused(403, PERSON);
  }

  const server = createServer(async (req, res) => {
    const say = (status, error) => {
      if (!res.headersSent) res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error }));
    };
    try {
      const url = new URL(req.url, 'http://door');
      const health = req.method === 'GET' && url.pathname === '/api/health';
      const folder = health ? null : [...keys].find(([key]) => same(req.headers['x-studio-key'], key))?.[1];
      if (!health && !folder) throw new Refused(401, 'not a command of this conversation');
      let to;
      try {
        to = health ? { path: ['health'] } : await goesTo(req, url, folder);
      } catch (error) {
        throw error instanceof URIError ? new Refused(400, 'no such address') : error;
      }
      const run = await studio();
      if (!run) throw new Refused(503, 'The Studio is not running.');
      const at = new URL(`/api/${to.path.map(encodeURIComponent).join('/')}`, run.origin);
      for (const [name, value] of Object.entries(to.query ?? {})) at.searchParams.set(name, value);
      const body = to.body && Buffer.from(JSON.stringify(to.body));
      const on = request(
        at,
        {
          method: req.method,
          headers: {
            ...(health
              ? {}
              : { 'x-studio-key': run.key, ...(/^[\w:.-]{1,120}$/.test(conversation) ? { 'x-openfilm-session': conversation } : {}) }),
            ...(body ? { 'content-type': 'application/json', 'content-length': body.length } : {}),
          },
        },
        (answer) => {
          res.writeHead(answer.statusCode, { 'content-type': answer.headers['content-type'] ?? 'application/json' });
          answer.pipe(res);
        },
      );
      on.on('error', () => say(502, 'The Studio did not answer.'));
      res.once('close', () => on.destroy()); // a command that was stopped stops what it asked for
      on.end(body);
    } catch (error) {
      say(error instanceof Refused ? error.status : 500, error.message);
    }
  });
  server.requestTimeout = 0;
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', done);
  });
  server.unref();
  const { port } = server.address();
  return {
    port,
    /** What a command of this project is told of the Studio, in the form of its run.json. */
    key(cwd) {
      const folder = realpathSync(cwd);
      const had = [...keys].find(([, one]) => one === folder)?.[0];
      const key = had ?? randomBytes(32).toString('base64url');
      keys.set(key, folder);
      return { origin: `http://127.0.0.1:${port}`, pagesOrigin: `http://127.0.0.1:${port}`, key, keyKind: 'agent' };
    },
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
