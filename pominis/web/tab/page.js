/**
 * The maker's tab at work (after ipc.js, before the page): it takes what the Studio lays down for it (desk.mjs) and does it in frames under the film's name,
 * a process of their own in the browser, so the page beside it stays quick. A film that is drawn stands small in the corner: a browser paints only what
 * is there to be seen, and only in a tab that is in front.
 */
(() => {
  const { work: at, call, tell: ask, hear } = window.openfilmWeb;
  if (!at) return;
  const WORDS = {
    en: {
      draw: 'Drawing your film in this tab',
      wait: 'Waiting: come back to this tab and it goes on',
      back: 'Come back to go on',
      ready: 'Your film is ready',
      leave: 'A film is being drawn in this tab.',
      cannot:
        'This browser cannot draw films. Open the Studio in Chrome or Edge (version 157 or later) for this; everything else works here.',
      get: 'Get Chrome',
      ok: 'OK',
    },
    'zh-CN': {
      draw: '正在此标签页中渲染影片',
      wait: '已暂停，返回此标签页后继续',
      back: '返回后继续渲染',
      ready: '渲染完成',
      leave: '此标签页正在渲染影片。',
      cannot: '当前浏览器不支持渲染影片。请使用 Chrome 或 Edge（157 或更高版本）打开 Studio 完成此步骤，其他功能可在此使用。',
      get: '下载 Chrome',
      ok: '知道了',
    },
    ja: {
      draw: 'このタブで映像を描いています',
      wait: '待機中：このタブに戻ると続きます',
      back: '戻ると再開します',
      ready: 'できあがりました',
      leave: 'このタブで映像を描いています。',
      cannot:
        'このブラウザーでは映像を書き出せません。この操作は Chrome か Edge（157 以降）でスタジオを開いてください。ほかはここで使えます。',
      get: 'Chrome を入手',
      ok: 'OK',
    },
    ko: {
      draw: '이 탭에서 영상을 그리는 중',
      wait: '대기 중: 이 탭으로 돌아오면 계속됩니다',
      back: '돌아오면 이어집니다',
      ready: '완성됐습니다',
      leave: '이 탭에서 영상을 그리고 있습니다.',
      cannot:
        '이 브라우저에서는 영상을 만들 수 없습니다. 이 작업은 Chrome 또는 Edge(157 이상)에서 스튜디오를 열어 주세요. 나머지는 여기서 됩니다.',
      get: 'Chrome 받기',
      ok: '확인',
    },
    es: {
      draw: 'Dibujando tu película en esta pestaña',
      wait: 'En espera: vuelve a esta pestaña y continúa',
      back: 'Vuelve para seguir',
      ready: 'Tu película está lista',
      leave: 'Se está dibujando una película en esta pestaña.',
      cannot:
        'Este navegador no puede dibujar películas. Abre el Studio en Chrome o Edge (versión 157 o posterior) para esto; lo demás funciona aquí.',
      get: 'Descargar Chrome',
      ok: 'Entendido',
    },
  };
  const say = (name) =>
    (WORDS[document.documentElement.lang] ??
      WORDS[document.documentElement.lang.split('-')[0]] ??
      (/^zh/.test(document.documentElement.lang) ? WORDS['zh-CN'] : WORDS.en))[name];
  /* ── what this browser can ── */
  const encodes = async (codec, more) =>
    typeof VideoEncoder === 'function' &&
    Boolean(
      (await VideoEncoder.isConfigSupported({ codec, width: 1920, height: 1080, bitrate: 8e6, framerate: 30, ...more }).catch(() => null))
        ?.supported,
    );
  const speaks = async (codec) =>
    typeof AudioEncoder === 'function' &&
    Boolean(
      (await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }).catch(() => null))
        ?.supported,
    );
  const paints =
    'drawElementImage' in CanvasRenderingContext2D.prototype &&
    'requestPaint' in HTMLCanvasElement.prototype &&
    'moveBefore' in Element.prototype;
  const can = Promise.all([
    encodes('avc1.640028'),
    encodes('hvc1.1.6.L120.B0'),
    encodes('vp09.00.41.08'),
    speaks('mp4a.40.2'),
    speaks('opus'),
  ]).then(([avc, hevc, vp9, aac, opus]) => ({ paint: paints && avc, avc, hevc, vp9, aac, opus }));

  /* ── a film cannot be drawn here: said when somebody asks for one, before anything begins ── */
  const DRAWS = /^\/api\/plugins\/(?:film\/projects\/[^/]+\/exports|story\/projects\/[^/]+\/scenes\/[^/]+\/cut\/use)$/;
  const send = window.fetch;
  const tell = () => {
    const box = Object.assign(document.createElement('dialog'), { className: 'pominis-ask' });
    box.append(Object.assign(document.createElement('p'), { textContent: say('cannot') }));
    const button = (text, onclick) =>
      box.append(Object.assign(document.createElement('button'), { type: 'button', textContent: text, onclick }));
    button(say('get'), () => open('https://www.google.com/chrome/', '_blank', 'noopener'));
    button(say('ok'), () => box.remove());
    box.oncancel = () => box.remove();
    document.body.append(box);
    box.showModal();
  };
  /* ── what is finished comes to the maker's own computer: by itself, and again by the sign that shows a file in its folder at home ── */
  const MADE = /^\/api\/plugins\/film\/projects\/([^/]+)\/exports(?:\/([^/]+)\/(reveal|open|again))?$/;
  const bring = async (project, job, look = false) => {
    const files = await call('pominis:made', [{ project: decodeURIComponent(project), job: decodeURIComponent(job) }]).catch(() => []);
    for (const [n, file] of files.entries()) {
      if (n) await new Promise((r) => setTimeout(r, 600)); // a browser takes several files one after the other
      const link = Object.assign(document.createElement('a'), {
        href: `${at.film}${file}${look ? '?look' : ''}`,
        download: look ? undefined : '',
        target: look ? '_blank' : '',
        rel: 'noopener',
      });
      document.body.append(link);
      link.click();
      link.remove();
      if (look) break;
    }
    return files.length;
  };
  /** The exports this page has asked for, looked after until each is done. */
  const waited = new Map();
  const after = async () => {
    for (const project of new Set(waited.values())) {
      const said = await send(`/api/plugins/film/projects/${project}/exports?view=queue`)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);
      for (const one of said?.exports ?? []) {
        if (!waited.has(one.id) || !/^(done|failed|cancelled)$/.test(one.status)) continue;
        waited.delete(one.id);
        if (one.status === 'done') void bring(project, one.id);
      }
    }
    if (waited.size) setTimeout(after, 1200);
  };
  window.fetch = async function (input, init) {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (method === 'POST' && url.origin === location.origin && DRAWS.test(url.pathname) && !(await can).paint) {
      const asked = typeof init?.body === 'string' ? init.body : '';
      if (!/"kind":"(?:subtitles|project)"/.test(asked)) {
        tell();
        return Response.json({ error: say('cannot'), code: 'browser' }, { status: 409 });
      }
    }
    const [, project, job, what] = (method === 'POST' && url.origin === location.origin && MADE.exec(url.pathname)) || [];
    if (what === 'reveal' || what === 'open')
      return (await bring(project, job, what === 'open'))
        ? Response.json({})
        : Response.json({ error: 'that export is not there any more' }, { status: 404 });
    const res = await send.call(this, input, init);
    if (project && res.ok)
      void res
        .clone()
        .json()
        .then((said) => {
          const begun = waited.size === 0;
          for (const one of said.exports ?? [said.export]) if (one?.id) waited.set(one.id, project);
          if (begun && waited.size) setTimeout(after, 800);
        })
        .catch(() => {});
    return res;
  };

  /* ── the works ── */
  const going = new Map();
  /* somebody in another tab sees this one's name: how far it is, that it waits for them, that it is done */
  let named = null;
  let ready = false;
  const name = () => {
    const film = [...going.values()].find((one) => one.paint && !one.beside);
    const words =
      document.visibilityState === 'visible'
        ? null
        : film
        ? film.stands
          ? `❚❚ ${say('back')}`
          : `${Math.round((film.part ?? 0) * 100)}%`
        : ready
        ? `✓ ${say('ready')}`
        : null;
    if (words === null) {
      if (named !== null) document.title = named;
      named = null;
      ready = false;
      return;
    }
    named ??= document.title;
    document.title = `${words} · ${named}`;
  };
  let shelf = null; // where what is drawn stands
  const SMALL = 200;
  /** A scene as somebody has cut it is drawn by itself (plugins/story/takeover.mjs): nobody has asked for it, so it stands there a point wide, and the page says how far it is where one waits for it. */
  const QUIET = /\/timelines\/[^/]+-drawn\//;
  const showQuiet = (one) => {
    const { w, h } = one.stage;
    one.card = document.createElement('div');
    one.card.style.cssText =
      'position:fixed;right:0;bottom:0;width:2px;height:2px;overflow:hidden;z-index:2147483000;pointer-events:none;opacity:.01';
    one.frame.style.cssText = `border:0;width:${w}px;height:${h}px;transform-origin:0 0;transform:scale(${2 / Math.max(w, h)})`;
    one.card.append(one.frame);
    one.tell = ({ part, hidden }) => {
      if (part !== undefined) one.part = part;
      one.stands = hidden;
      name();
    };
    document.body.append(one.card);
  };
  const show = (one) => {
    if (QUIET.test(one.film)) return showQuiet(one);
    if (!shelf) {
      shelf = document.createElement('div');
      shelf.dataset.testid = 'draw-in-tab';
      shelf.style.cssText = `position:fixed;right:16px;bottom:16px;z-index:2147483000;width:${SMALL}px;padding:0;border-radius:8px;overflow:hidden;background:#16161a;color:#f2f2f4;font:12px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px #0008;pointer-events:none`;
      document.body.append(shelf);
    }
    const { w, h } = one.stage;
    const k = SMALL / Math.max(w, h * (w > h ? 1 : 1.6));
    const box = document.createElement('div');
    box.style.cssText = `position:relative;width:${SMALL}px;height:${h * k}px;overflow:hidden;background:#000`;
    one.frame.style.cssText = `position:absolute;left:${
      (SMALL - w * k) / 2
    }px;top:0;border:0;width:${w}px;height:${h}px;transform-origin:0 0;transform:scale(${k})`;
    const line = document.createElement('div');
    line.style.cssText = 'height:3px;background:#fff2';
    const done = document.createElement('div');
    done.style.cssText = 'height:3px;width:0;background:#f2f2f4;transition:width .4s';
    line.append(done);
    const words = document.createElement('div');
    words.style.cssText = 'padding:7px 10px 8px';
    words.textContent = say('draw');
    box.append(one.frame);
    one.card = document.createElement('div');
    one.card.append(box, line, words);
    one.tell = ({ part, hidden }) => {
      if (part !== undefined) {
        done.style.width = `${Math.round(part * 100)}%`;
        one.part = part;
      }
      one.stands = hidden;
      words.textContent = say(hidden ? 'wait' : 'draw');
      name();
    };
    shelf.append(one.card);
  };
  const away = (one) => {
    going.delete(one.id);
    clearInterval(one.look);
    one.card?.remove();
    if (shelf && !shelf.childElementCount) {
      shelf.remove();
      shelf = null;
    }
  };
  let bench = null;
  const benched = () =>
    (bench ??= new Promise((ready) => {
      const frame = Object.assign(document.createElement('iframe'), { src: `${at.small}bench`, tabIndex: -1, ariaHidden: 'true' });
      frame.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
      const heard = ({ source, data }) => {
        if (source !== frame.contentWindow || data?.source !== 'pominis-work' || !data.ready) return;
        removeEventListener('message', heard);
        ready(frame);
      };
      addEventListener('message', heard);
      document.body.append(frame);
    }));
  addEventListener('message', ({ data, origin }) => {
    if (data?.source !== 'pominis-work' || !data.id || ![at.film, at.small].some((one) => one.startsWith(`${origin}/`))) return;
    const one = going.get(data.id);
    if (!one) return;
    if (data.over) {
      away(one);
      if (one.paint && !one.beside && !data.failed) ready = true;
      name();
      void look();
    } else one.tell?.(data);
  });
  /** How many of each kind at once: a film alone, small things beside one another. */
  const room = () => {
    const all = [...going.values()];
    return {
      film: !all.some((one) => one.paint && !one.beside),
      look: all.filter((one) => one.beside).length < 3,
      small: all.filter((one) => !one.paint).length < 3,
    };
  };
  /* asked through the line that is open anyway: the six requests a browser has for one address may all be waiting for this very work */
  let number = 0;
  const asking = new Map();
  const taken = (what) =>
    new Promise((done) => {
      const take = ++number;
      if (!ask(JSON.stringify({ take, ...what }))) return void done(null);
      asking.set(take, done);
      setTimeout(() => asking.delete(take) && done(null), 8000);
    });
  hear('pominis:work:given', ({ take, work }) => {
    asking.get(take)?.(work);
    asking.delete(take);
  });
  window.openfilmWeb.open = () => void look();
  let looking = false;
  let again = false;
  async function look() {
    if (looking) return void (again = true);
    looking = true;
    try {
      const able = await can;
      if (!document.body) await new Promise((ok) => addEventListener('DOMContentLoaded', ok, { once: true }));
      for (;;) {
        again = false;
        const { film, look, small } = room();
        if (document.visibilityState !== 'visible') tellAway(); // also after the line was made anew
        if (!film && !look && !small) break;
        const seen = document.visibilityState === 'visible';
        const one = await taken({ can: { ...able, paint: able.paint && film, look: able.paint && look }, seen, small, busy: !film });
        if (!one) {
          if (again) continue;
          break;
        }
        going.set(one.id, one);
        if (one.kind === 'look') {
          /* pages that are photographed: a browser paints what is on the screen, so they stand there, a point wide */
          one.card = document.createElement('div');
          one.card.style.cssText =
            'position:fixed;right:0;bottom:0;width:2px;height:2px;overflow:hidden;z-index:2147483000;pointer-events:none;opacity:.01';
          one.card.append(
            Object.assign(document.createElement('iframe'), {
              src: at.film + one.film,
              tabIndex: -1,
              ariaHidden: 'true',
              style: 'border:0;width:4096px;height:4096px;transform-origin:0 0;transform:scale(.0005)',
            }),
          );
          document.body.append(one.card);
        } else if (one.film) {
          one.frame = Object.assign(document.createElement('iframe'), { src: at.film + one.film, tabIndex: -1 });
          show(one);
        } else
          void benched().then((frame) =>
            frame.contentWindow.postMessage({ source: 'pominis-page', id: one.id, kind: one.kind, spec: one.spec }, at.small),
          );
      }
    } catch {
      /* the Studio is away: the next word of it brings us back */
    } finally {
      looking = false;
    }
  }
  hear('pominis:work', () => void look());
  /** The list knows whether this tab is in front: in the background it is silent for long, and keeps what it has begun. */
  const tellAway = () => ask(JSON.stringify({ away: document.visibilityState !== 'visible' }));
  document.addEventListener('visibilitychange', () => {
    tellAway();
    name();
    if (document.visibilityState === 'visible') void look();
  });
  void look();
  setInterval(() => going.size === 0 && void look(), 15_000);
  /* closed or loaded again: what is begun is given back at once */
  addEventListener('pagehide', () => {
    for (const { id } of going.values()) navigator.sendBeacon(`${at.film}${id}/back`, '{"why":"its page is closed"}');
  });
  addEventListener('beforeunload', (event) => {
    if ([...going.values()].some((one) => one.paint && !one.beside)) {
      event.preventDefault();
      event.returnValue = say('leave');
    }
  });
})();
