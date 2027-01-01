/** What a frame of ours says to the list of works (../tab/desk.mjs), which lies under the same name. */
export const AT = '/-/work/';
/** The work was given to somebody else, or stopped: what was begun here ends. */
export class Gone extends Error {}
export async function post(path, body, tries = 5) {
  for (let n = 1; ; n++) {
    let res = null;
    try {
      res = await fetch(AT + path, {
        method: 'POST',
        body: body instanceof Uint8Array || body instanceof Blob ? body : JSON.stringify(body),
      });
    } catch (error) {
      if (n >= tries) throw error;
    }
    if (res?.ok) return res.json();
    if (res?.status === 410) throw new Gone('gone');
    if (res && res.status < 500) throw new Error((await res.json().catch(() => ({}))).error ?? `the Studio answered ${res.status}`);
    if (n >= tries) throw new Error('the Studio does not answer');
    await new Promise((r) => setTimeout(r, 300 * 2 ** n));
  }
}
