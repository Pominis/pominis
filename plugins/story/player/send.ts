/**
 * The way home: the address a story has in its own file goes to a friend. Nothing is asked for here: a phone's own sharing gets it, elsewhere
 * the clipboard, and only once the viewer presses. A story without an address has neither the button nor the line (App.tsx).
 */

/** An address as one reads it. */
export const shownAddress = (url: string): string => url.replace(/^https:\/\/(?:www\.)?/, "").replace(/\/$/, "");

/** Whether this page stands at the address: then it leads nowhere new. */
export function isHere(url: string, page: string): boolean {
  const [one, other] = [url, page].map((text) => {
    const { origin, pathname } = new URL(text);
    return origin + pathname.replace(/index\.html$/, "");
  });
  return one === other;
}

async function copied(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // a page in a frame, or one without https, has no clipboard: the older way still works there
    const box = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
    box.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    const before = document.activeElement;
    document.body.append(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    return done;
  }
}

/** `closed`: the phone's own sharing was closed again, which was the viewer's wish. */
export type Sending = "sent" | "copied" | "closed" | "failed";

/** `text`: title and address in one line, for the clipboard. */
export async function send({ title, url, text }: { title: string; url: string; text: string }): Promise<Sending> {
  if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, url });
      return "sent";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "closed";
    }
  }
  return (await copied(text)) ? "copied" : "failed";
}
