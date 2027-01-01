/**
 * OpenFilm keeps where one has been in its window itself (lib/side-history.ts: ⌘[ and ⌘]), for an app has no "back" of a browser. In a browser one has, and
 * it led out of the Studio from any of its pages. So each place is a step of the browser's, too: "back" leads to the one before, and a page loaded anew, or
 * come back to from a project, stands where it stood.
 */
import type { SideSpot } from '../../packages/openfilm/studio/ui/src/lib/side-history.ts';
import { online } from './online.ts';

const MARK = 'pominisSpot';
const marked = (state: unknown = window.history.state) => (state as Record<string, SideSpot | undefined> | null)?.[MARK];
/** Until then where the page says it is belongs to the step it is on: it is only getting there. */
let settles = typeof window === 'undefined' ? 0 : Date.now() + 2500;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The page says where it is now. */
export function stands(spot: SideSpot) {
  if (!online()) return;
  const was = marked();
  if (same(was, spot)) return;
  const state = { ...window.history.state, [MARK]: spot };
  if (!was || Date.now() < settles) window.history.replaceState(state, '');
  else window.history.pushState(state, '');
}
/** `show`: leads the window to a place without a step of its own. Gives where it stood before it was loaded anew, once there is a window to lead. */
export function backWay(show: (spot: SideSpot) => void): () => void {
  if (typeof window === 'undefined' || !online()) return () => {};
  const go = (spot: SideSpot) => {
    settles = Date.now() + 1200;
    show(spot);
  };
  window.addEventListener('popstate', ({ state }) => {
    const spot = marked(state);
    if (spot) go(spot);
  });
  let was = marked();
  return () => {
    const spot = was;
    was = undefined;
    if (spot && spot.page !== 'home' && spot.page !== 'chat') go(spot);
  };
}
