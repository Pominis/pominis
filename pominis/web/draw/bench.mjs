/**
 * The frame in which the maker's tab works for the Studio (../tab/page.js opens it). A film's own page (`?draw=<its name in the list>`) draws and encodes
 * itself. The empty page `bench` does everything that needs no page (media.mjs), in threads of its own, three at a time: there a picture is written at once,
 * where a page waits up to a second for a quiet moment.
 */
import { film } from './film.mjs';
import { look, write } from './look.mjs';
import { media } from './media.mjs';
import { AT, Gone, post } from './desk.mjs';

/** One work from its beginning to the word that it is done. `up`: tells the page that shows it. */
async function work(id, run, up = () => {}) {
  let alive = true;
  let told = 0;
  const say = (what) => {
    /* a word is a request: at most two a second, but for what is said once */
    if (!what.said?.phase && what.said?.hidden === undefined && Date.now() - told < 450) return Promise.resolve();
    told = Date.now();
    if (what.said?.hidden !== undefined || what.part !== undefined) up({ id, part: what.part, hidden: Boolean(what.said?.hidden) });
    return post(`${id}/part`, what, 2).catch((error) => {
      if (error instanceof Gone) alive = false;
    });
  };
  /* a word every few seconds, also while nothing is finished: the list gives a silent tab's work to another */
  const beat = setInterval(() => say({}), 5000);
  let look;
  const gone = new Promise((_ok, no) => {
    look = setInterval(() => alive || no(new Gone('gone')), 300);
  });
  try {
    const done = await Promise.race([run(say), gone]);
    console.debug('done', JSON.stringify({ ...done, words: undefined }));
    await post(`${id}/done`, done);
    up({ id, over: true });
  } catch (error) {
    const lost = error instanceof Gone;
    if (!lost) await post(`${id}/failed`, { error: String(error?.message ?? error), code: error?.code }).catch(() => {});
    up({ id, over: true, failed: lost ? undefined : String(error?.message ?? error) });
  } finally {
    clearInterval(beat);
    clearInterval(look);
  }
}

if (typeof document === 'undefined') {
  addEventListener(
    'message',
    ({ data }) => void (data.picture ? write(data.picture, data.port) : work(data.id, (say) => media(data, say), postMessage)),
  );
} else {
  const up = (what) => parent.postMessage({ source: 'pominis-work', ...what }, '*');
  const id = new URL(location.href).searchParams.get('draw');
  if (id) {
    const wanted = async () => {
      const res = await fetch(`${AT}${id}/spec`);
      if (!res.ok) throw new Gone('gone');
      return res.json();
    };
    void work(id, async (say) => (/\/look$/.test(location.pathname) ? look({ id }) : film({ id, ...(await wanted()) }, say)), up);
  } else if (/\/bench$/.test(location.pathname)) {
    const idle = [];
    const hand = () => {
      const one = new Worker(new URL('draw.js', location.href), { type: 'module' });
      one.onmessage = ({ data }) => {
        up(data);
        if (data.over) idle.push(one);
      };
      one.onerror = (event) => {
        if (one.id) up({ id: one.id, over: true, failed: event.message });
      };
      return one;
    };
    addEventListener('message', ({ data }) => {
      if (data?.source !== 'pominis-page' || !data.id) return;
      const one = idle.pop() ?? hand();
      one.id = data.id;
      one.postMessage(data);
    });
    up({ ready: true });
  }
}
