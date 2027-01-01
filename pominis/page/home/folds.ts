/**
 * The bar at the left folds and unfolds, and all of it moves together: its edge, its words, its signs (bar.css, by `data-folds`) and the page beside it (here).
 * The times are YouTube's: 0.3 s for what moves; a word that goes is gone sooner, before the edge comes to it. The window is laid out once, as it is going to be,
 * and then every part goes there from where it stood; the open bar, which is gone by then, is shown on as a picture of itself until it has folded.
 * It is still while a page loads, on a telephone, and for whoever has asked their computer for less motion.
 */
import { FOLDED } from './side.ts';

const MOVES = { duration: 300, easing: 'cubic-bezier(0.17, 0.17, 0.1, 1)', fill: 'backwards' } as const;
/** The last word is there. */
const WORDS = 460;
const still = () => document.visibilityState !== 'visible' || innerWidth <= 760 || matchMedia('(prefers-reduced-motion: reduce)').matches;

const BAR = "[data-project-sidebar]:not([data-folds='out'])";
/** What is laid out beside the bar: a page of the window, the panes of a project, the chat. */
const PAGES = '[data-side-page-host], #of-chat, .workspace-shell :is([data-host-panel]:not([inert]), [data-block][style*="left:"])';
/** What stands in the line above them, each at a place of its own. */
const PARTS = '[data-titlebar] :is([data-side-steps], [data-workbench-tabs], [data-chat-header])';

interface Stood {
  /** beside the page, over it, or its signs alone */
  way: 'docked' | 'over' | 'folded';
  wide: number;
  /** where the bar ends on the screen, also in the middle of a motion */
  edge: number;
  lined: boolean;
  places: Map<HTMLElement, DOMRect>;
}
const every = (what: string) => [...document.querySelectorAll<HTMLElement>(what)];
/** The open bar, with the row over it. */
const parts = () => every(`${BAR}, [data-corner][data-docked]:not([data-folds='out'])`);
const cutOf = (bar: HTMLElement) => Number(/^inset\(\S+ ([\d.]+)px/.exec(getComputedStyle(bar).clipPath)?.[1] ?? 0);
function look(): Stood {
  const bar = document.querySelector<HTMLElement>(BAR);
  const seen = bar ?? document.querySelector<HTMLElement>('[data-project-sidebar]');
  const wide = seen?.getBoundingClientRect().width ?? FOLDED;
  return {
    way: !bar ? 'folded' : bar.dataset.docked === undefined ? 'over' : 'docked',
    wide,
    edge: seen ? wide - cutOf(seen) : FOLDED,
    lined: !bar || Number.parseFloat(getComputedStyle(bar).borderRightWidth) > 0,
    places: new Map(every(`${PAGES}, ${PARTS}`).map((one) => [one, one.getBoundingClientRect()])),
  };
}
/** A picture of what is about to go: nobody can press it, and nobody is told of it. */
function pictureOf(one: HTMLElement): HTMLElement {
  const copy = one.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.ariaHidden = 'true';
  copy.style.position = 'fixed';
  copy.style.borderRightWidth = getComputedStyle(one).borderRightWidth;
  for (const named of [copy, ...copy.querySelectorAll('[id], [data-testid]')])
    for (const name of ['id', 'data-testid']) named.removeAttribute(name);
  copy.querySelector('[data-side-steps]')?.remove(); // they stay
  const list = '[data-project-navigator] > div > :first-child';
  const down = one.querySelector(list)?.parentElement?.scrollTop;
  if (down) copy.querySelector<HTMLElement>(list)?.style.setProperty('margin-top', `${-down}px`); // as far down as it was
  const fold = copy.querySelector('[data-project-sidebar-trigger]');
  fold?.removeAttribute('data-project-sidebar-trigger');
  fold?.classList.add('pmb-fold');
  return copy;
}

let asked = false;
let ends = () => {};
/** `change` folds the bar or unfolds it, or opens it over the page or shuts it there: what is on the screen goes from the one to the other. */
export function folds(change: () => void) {
  if (asked || still()) return change();
  asked = true;
  const was = look();
  const pictures = parts().map(pictureOf);
  change();
  const goes = (left: number) => {
    const is = look();
    if (is.way === was.way && left) return void requestAnimationFrame(() => goes(left - 1)); // not drawn yet
    asked = false;
    if (is.way === was.way) return;
    ends();
    plays(was, look(), pictures);
  };
  requestAnimationFrame(() => goes(10));
}
/** The same for the bar over the page; where it is shut already there is nothing to move. */
export const foldsOver = (open: boolean, change: () => void) =>
  open || document.querySelector(`${BAR}:not([data-docked])`) ? folds(change) : change();

function plays(was: Stood, is: Stood, pictures: HTMLElement[]) {
  const header = document.querySelector<HTMLElement>('header[data-titlebar]');
  const running: Animation[] = [];
  const put: HTMLElement[] = [];
  const draw = (name: string) => {
    const one = document.createElement('i');
    one.className = name;
    put.push(one);
    header?.append(one);
    return one;
  };
  for (const [one, at] of is.places) {
    const from = was.places.get(one);
    if (!from?.width || !at.width || (from.left === at.left && from.width === at.width)) continue;
    const by = from.left - at.left;
    if (one.matches(PARTS)) running.push(one.animate({ translate: [`${by}px`, '0'] }, MOVES));
    else {
      const edge = one.style.left ? 'left' : 'marginLeft';
      const to = Number.parseFloat(getComputedStyle(one)[edge]);
      const wide = one.style.width ? { width: [`${from.width}px`, `${at.width}px`] } : {};
      running.push(one.animate({ [edge]: [`${to + by}px`, `${to}px`], ...wide }, MOVES));
    }
  }
  const out = is.edge < was.edge;
  const moving = out ? pictures : is.edge > was.edge ? parts() : [];
  if (out) {
    put.push(...pictures);
    header?.append(...pictures);
  }
  for (const one of moving) {
    const { wide } = out ? was : is;
    for (const [name, to] of Object.entries({ '--edge': was.edge, '--cut': wide - was.edge, '--cut-end': wide - is.edge }))
      one.style.setProperty(name, `${to}px`);
    one.dataset.folds = out ? 'out' : 'in';
  }
  if (moving.length) {
    const line = { translate: [`${was.edge - 1}px`, `${is.edge - 1}px`], opacity: [Number(was.lined), Number(is.lined)] };
    running.push(draw('pmb-edge').animate(line, { ...MOVES, fill: 'both' }));
  }
  if ((was.way === 'over') !== (is.way === 'over')) {
    if (header) header.dataset.veils = '';
    running.push(draw('pmb-veil').animate({ opacity: is.way === 'over' ? [0, 1] : [1, 0] }, { ...MOVES, fill: 'both' }));
  }
  const last = setTimeout(() => ends(), out ? MOVES.duration : WORDS);
  ends = () => {
    ends = () => {};
    clearTimeout(last);
    for (const one of running) one.cancel();
    for (const one of put) one.remove();
    for (const one of moving) {
      delete one.dataset.folds;
      for (const name of ['--edge', '--cut', '--cut-end']) one.style.removeProperty(name);
    }
    delete header?.dataset.veils;
  };
}
