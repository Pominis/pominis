/**
 * The window's bridge in an ordinary browser tab: Electron's `ipcRenderer` over HTTP and one WebSocket, so the app's own
 * preload (src/preload.cjs) runs here as it is and the page finds the same `openfilmNative`. Loaded before the page.
 * The tab's id outlives a reload, as a window's webContents does: a turn running is taken up again.
 */
(() => {
  const { base, preload, online, guest } = window.openfilmWeb;
  document.documentElement.toggleAttribute('data-online', Boolean(online));
  document.documentElement.toggleAttribute('data-guest', Boolean(guest));
  /* the language somebody comes in from the website, which has no other way to say it */
  {
    const at = new URL(location.href);
    const lang = { zh: 'zh-CN', en: 'en', ja: 'ja', ko: 'ko', es: 'es' }[at.searchParams.get('lang')];
    if (at.searchParams.has('lang')) {
      at.searchParams.delete('lang');
      history.replaceState(history.state, '', at);
    }
    if (lang) localStorage.setItem('openfilm.language', lang);
  }
  /* online one signs in over the page one is on (in.js) and goes on where one was; whatever somebody presses who is not signed in leads there */
  let signIn = (back = location.pathname + location.search, ready = null, press = null) => window.openfilmWeb.enter(back, ready, press);
  /* a browser says "Failed to fetch" (Chrome), "Load failed" (Safari) or a sentence about a resource (Firefox) when the Studio does not answer: wherever an error is shown, it stands there in words */
  {
    const ask = window.fetch;
    const LOST = {
      zh: '与 Studio 的连接中断，请稍后重试。',
      ja: 'Studio との接続が切れました。少し待ってからもう一度お試しください。',
      ko: 'Studio와의 연결이 끊겼습니다. 잠시 후 다시 시도하세요.',
      es: 'Se ha perdido la conexión con el Studio. Inténtalo de nuevo en un momento.',
    };
    window.fetch = (...args) =>
      ask(...args).catch((error) => {
        if (error instanceof TypeError && /failed to fetch|load failed|networkerror/i.test(error.message))
          error = new TypeError(
            LOST[document.documentElement.lang.slice(0, 2)] ?? 'The connection to the Studio was lost. Try again in a moment.',
            { cause: error },
          );
        throw error;
      });
  }
  /* a project that was asked for and is not here; one that is thrown away while it is open is another matter */
  let lost = null;
  if (online) {
    window.openfilmWeb.signIn = signIn;
    const ask = window.fetch;
    window.fetch = async (...args) => {
      const [what, how] = args;
      /* signing out is this browser's: somebody may sit at another one, and their Studio keeps its key */
      if (how?.method === 'DELETE' && String(what?.url ?? what).endsWith('/api/providers/openfilm/key')) {
        await ask(`/-/out${(await window.openfilmWeb.leaves()) ? '?both=1' : ''}`, { method: 'POST' });
        window.openfilmWeb.left();
        localStorage.removeItem('pominis.idea'); // what they had begun to write is nobody else's
        location.assign('/');
        return new Response('{}', { headers: { 'content-type': 'application/json' } });
      }
      const res = await ask(...args);
      const read = !how?.method && /^\/api\/projects\/([^/]+)$/.exec(new URL(what?.url ?? what, location.href).pathname);
      if (read) lost = res.status === 404 ? read[1] : null;
      const where = res.headers.get('x-pominis-in');
      if (!where) return res;
      const press = { path: new URL(what?.url ?? what, location.href).pathname, method: how?.method, body: how?.body };
      if (window.openfilmWeb.noted(press)) return window.openfilmWeb.refused();
      if (where !== 'press' || window.openfilmWeb.pressed(press)) signIn(where === 'home' ? '/' : undefined, null, press);
      await window.openfilmWeb.over?.();
      return window.openfilmWeb.refused();
    };
  }
  /* this browser is let in by its cookie from now on: the key that let it in does not stay in the address, where it would let in whoever copies it */
  {
    const at = new URL(location.href);
    if (at.searchParams.has('key')) {
      at.searchParams.delete('key');
      history.replaceState(history.state, '', at);
    }
  }
  const tab = sessionStorage.getItem('openfilm.tab') ?? crypto.randomUUID();
  sessionStorage.setItem('openfilm.tab', tab);
  const listeners = new Map();
  /* the conversation a page is opened on, told before the page listens: given to it once it is there */
  const FIRST = 'desktop:conversations:select';
  const early = [];
  const loaded = new Promise((done) => {
    addEventListener('load', () => setTimeout(done, 0));
  });
  const bytes = (v) => {
    let s = '';
    for (let i = 0; i < v.length; i += 32768) s += String.fromCharCode(...v.subarray(i, i + 32768));
    return btoa(s);
  };
  const pack = (v) => {
    if (v instanceof ArrayBuffer) v = new Uint8Array(v);
    if (v instanceof Uint8Array) return { $bytes: bytes(v) };
    if (Array.isArray(v)) return v.map(pack);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) : v;
  };
  const call = async (channel, args) => {
    const res = await fetch(`${base}/ipc/${encodeURIComponent(channel)}?tab=${tab}&lang=${document.documentElement.lang}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(args.map(pack)),
    });
    const said = await res.json();
    if (said.code === 'sign-in' && channel === 'desktop:local-agents:start') return { ok: false, error: said.error }; // a guest's message: said in the chat
    if (!res.ok) throw new Error(`Error invoking remote method '${channel}': ${said.error}`);
    return said.value ?? null;
  };
  /* a folder for a plugin: chosen, or dropped on their dialog for it. A browser tells no path, so its files are sent (plugins.mjs) */
  let dropped = [];
  addEventListener(
    'drop',
    (event) => {
      dropped = event.target.closest?.('[role=dialog]')
        ? [...event.dataTransfer.items].map((one) => one.webkitGetAsEntry?.()).filter((one) => one?.isDirectory)
        : [];
    },
    true,
  );
  const chosen = () =>
    new Promise((done) => {
      const input = Object.assign(document.createElement('input'), { type: 'file', webkitdirectory: true });
      input.onchange = () => done([...input.files].map((file) => [file.webkitRelativePath, file]));
      input.oncancel = () => done(null);
      input.click();
    });
  const inside = async (entry) => {
    if (entry.isFile) return [[entry.fullPath.slice(1), await new Promise((done, fail) => entry.file(done, fail))]];
    const all = [];
    const reader = entry.createReader();
    for (;;) {
      const some = await new Promise((done, fail) => reader.readEntries(done, fail));
      if (!some.length) return all;
      for (const one of some) if (!/^(\.git|node_modules)$/.test(one.name)) all.push(...(await inside(one)));
    }
  };
  const brought = async (name) => {
    const all = (name === null ? await chosen() : await inside(dropped.find((one) => `dropped:${one.name}` === name)))?.filter(
      ([path]) => !/(^|\/)(\.git|node_modules|\.DS_Store)(\/|$)/.test(path),
    );
    if (!all?.length) return null;
    return call('pominis:folder', [
      {
        files: await Promise.all(
          all.map(async ([path, file]) => ({
            path,
            bytes: file.size > 2e7 ? new Uint8Array(2e7 + 1) : new Uint8Array(await file.arrayBuffer()),
          })),
        ),
      },
    ]);
  };
  /* what the Mac app asks in a window of the system: a question on the page; the first page that answers counts */
  const asking = new Map();
  const question = ({ id, message, detail, buttons }, say = (given) => call('pominis:answer', [given])) => {
    const box = Object.assign(document.createElement('dialog'), { className: 'pominis-ask' });
    const add = (tag, text, more) => box.append(Object.assign(document.createElement(tag), { textContent: text, ...more }));
    add('h2', message);
    add('p', detail);
    const at = (n) => {
      void say({ id, at: n });
      box.remove();
      asking.delete(id);
    };
    buttons.forEach((text, n) => add('button', text, { type: 'button', onclick: () => at(n) }));
    box.oncancel = () => at(buttons.length - 1);
    asking.set(id, box);
    document.body.append(box);
    box.showModal();
  };
  const ours = {
    'pominis:ask': question,
    'pominis:asked': ({ id }) => {
      asking.get(id)?.remove();
      asking.delete(id);
    },
    'pominis:in': () => {
      if (document.visibilityState === 'visible') signIn();
    },
    /* `here`: every page hears it, and the one somebody is at opens it (signing in, topping up) */
    'pominis:open': ({ url, here }) => {
      if (here && !document.hasFocus()) return;
      const tab = open(/\/account\/connect\?/.test(url) ? `${url}&lang=${document.documentElement.lang}` : url); // signing in from a Studio on one's own computer
      if (tab) tab.opener = null;
    },
  };
  /* where the app shows a project's tab, or closes it, a browser goes there in this one */
  const go = (to) => {
    if (location.pathname !== to) location.assign(to);
  };
  const here = () => decodeURIComponent(/^\/projects\/([^/]+)/.exec(location.pathname)?.[1] ?? '');
  /* "Open without preview": the app remembers it with its tab, a browser with its own, until the preview is switched on again */
  const PAUSED = 'openfilm.paused';
  const paused = () => here() !== '' && sessionStorage.getItem(PAUSED) === here();
  const TABS = {
    'desktop:tabs:new': ({ projectId, withoutPreview }) => {
      if (!projectId) return;
      if (withoutPreview) sessionStorage.setItem(PAUSED, projectId);
      else if (projectId !== here()) sessionStorage.removeItem(PAUSED);
      if (withoutPreview && projectId === here()) for (const fn of listeners.get('desktop:pause-preview') ?? []) fn({});
      go(`/projects/${encodeURIComponent(projectId)}`);
    },
    'desktop:tabs:open': ({ to }) => {
      if (/^\/projects\/[\w-]+$/.test(to) && (document.hasFocus() || !here())) go(to);
    }, // `openfilm open`, heard by every window: the one somebody is at, or one with nothing in it
    'desktop:tabs:report': ({ gone }) => {
      if (gone && !(lost && lost === here() && window.openfilmWeb.lost(lost))) go('/');
    },
  };
  /* In the app an answer and a message go one way and arrive in the order they were said. Here an answer comes over HTTP and a message over the line, and a busy page
     may read the answer last although the message was said after it: whoever asked for the assistants while theirs was being looked for then had "looking" for good.
     Every change of the list is said, so the newest that was said since somebody asked is the answer. */
  const NEWS = new Map([['desktop:agents:list', { channel: 'desktop:agents', times: 0, value: null }]]);
  const newest = async (channel, args) => {
    const news = NEWS.get(channel);
    const { times } = news;
    const answer = await call(channel, args);
    return news.times > times ? news.value : answer;
  };
  let line = null; // what this page tells the Studio without a request (tab/page.js)
  const connect = () => {
    const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/events?tab=${tab}`);
    socket.onopen = () => {
      line = socket;
      window.openfilmWeb.open?.();
    };
    socket.onmessage = ({ data }) => {
      const { channel, value } = JSON.parse(data);
      for (const news of NEWS.values()) if (news.channel === channel) Object.assign(news, { value, times: news.times + 1 });
      if (channel === 'desktop:projects:gone' && value.includes(here())) return go('/');
      if (ours[channel]) ours[channel](value);
      else if (channel === FIRST && !listeners.get(channel)?.size) early.push(value);
      else for (const fn of [...(listeners.get(channel) ?? [])]) fn({}, value);
    };
    socket.onclose = () => setTimeout(connect, 1000);
  };
  connect();
  /* for what the tab does itself (tab/page.js, after this file) */
  Object.assign(window.openfilmWeb, {
    call,
    tell: (text) => line?.readyState === 1 && (line.send(text), true),
    hear: (channel, fn) => (ours[channel] = fn),
  });
  /* online OpenFilm's window has nothing of the machine it stands on: what has no host there leaves its place out by itself (shut.mjs) */
  const away = ({ agents }) => ({
    revealPath: undefined,
    agents: {
      ...agents,
      refresh: undefined,
      checkUpdates: undefined,
      install: undefined,
      locate: undefined,
      diagnose: undefined,
      copyReport: undefined,
      mcp: undefined,
      localServices: undefined,
      modelsAt: undefined,
    },
  });
  /* what OpenFilm does with a browser of its own inside its window (the pages of other platforms, pages of the web kept among the assets, what its extension for Chrome brings): a page in somebody's browser has none */
  /* a link in an answer to a file or a scene of the project: the server says whether it is there, the Studio beside the chat shows it (theirs opens a tab of its own browser) */
  const chatFile = (path, action) => {
    if (action === 'open') return Promise.resolve(window.openfilmDesktop.openInStudio(encodeURI(path))).then(() => true);
    const id = /^\/projects\/([^/]+)/.exec(location.pathname)?.[1];
    return action === 'check' && id ? call('desktop:chat-file', [{ projectId: decodeURIComponent(id), path }]) : Promise.resolve(false);
  };
  const ELECTRONS = { chatFile, social: undefined, sites: undefined, web: undefined, extension: undefined, library: undefined };
  const electron = {
    contextBridge: {
      exposeInMainWorld: (name, api) => {
        window[name] =
          name === 'openfilmNative'
            ? { ...api, pickFolder: undefined, pickFiles: undefined, ...ELECTRONS, ...(online ? away(api) : {}) }
            : api;
      },
    }, // no window of the system for files and folders: what OpenFilm does in a browser takes its place
    ipcRenderer: {
      invoke: (channel, ...args) => {
        if (TABS[channel])
          return call(channel, args).then((said) => {
            TABS[channel](args[0] ?? {});
            return said;
          });
        if (NEWS.has(channel)) return newest(channel, args);
        if (channel === 'desktop:hello') return call(channel, args).then((said) => ({ ...said, previewPaused: paused() }));
        const folder = channel === 'desktop:skills:preview' ? args[0]?.folder : undefined;
        if (folder === null || (typeof folder === 'string' && folder.startsWith('dropped:')))
          return brought(folder).then((path) => (path ? call(channel, [{ folder: path }]) : { ok: false, cancelled: true }));
        /* a conversation of another project: the app opens a tab for it, a browser goes there, and the conversation is told to that page */
        const id = channel === 'desktop:conversations:open' ? args[0]?.projectId : null;
        const at = id && `/projects/${encodeURIComponent(id)}`;
        if (!at || location.pathname === at) return call(channel, args);
        return call(channel, [{ ...args[0], away: true }]).then((done) => {
          location.assign(at);
          return done;
        });
      },
      send: (channel, ...args) => {
        if (channel === 'desktop:preview-resumed') return sessionStorage.removeItem(PAUSED);
        void call(channel, args).catch(() => {});
      },
      on: (channel, fn) => {
        if (!listeners.has(channel)) listeners.set(channel, new Set());
        listeners.get(channel).add(fn);
        if (channel === FIRST)
          loaded.then(() => {
            for (const value of early.splice(0)) fn({}, value);
          });
      },
      removeListener: (channel, fn) => {
        listeners.get(channel)?.delete(fn);
      },
    },
    webFrame: { getZoomFactor: () => 1 },
    webUtils: { getPathForFile: (file) => (dropped.some((one) => one.name === file.name) ? `dropped:${file.name}` : '') },
  };
  const platform = /Mac/.test(navigator.platform) ? 'darwin' : /Win/.test(navigator.platform) ? 'win32' : 'linux';
  new Function('require', 'process', preload)(() => electron, { platform: 'web', isMainFrame: true, argv: [], host: platform });
})();
