/**
 * Story is OpenFilm's canvas with kinds of ours on it: scenes, choices, endings, people. The canvas stays as it is (its notes, groups, pictures
 * and videos being made, characters, templates, history, uploads, keys); at one place, the `ReactFlow` it draws with, the story page
 * (plugins/story) comes between: it adds its cards and lines to theirs and takes what happens to its own. What is ours is never in the
 * canvas's file: the cards are made from story.json.
 *
 * The rules in window.mjs put these calls into plugins/canvas while the page is built; the story page speaks with `window.pominisBoard`.
 */
import * as React from 'react';
import { Diamond, Flag, Loader2, PanelTop, Play, Puzzle, Split, User, Workflow } from 'lucide-react';
import { Cost } from './Cost.tsx';
import { useVideo, videoHere } from './video.ts';
import { sumOf, type Run } from './cards.tsx';
import { by } from './tongue.ts';
import { takeFirst } from './home/first.ts';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
type Point = { x: number; y: number };
/** What their canvas can do for the story page, said at every drawing of it. */
export interface Canvas {
  project: string;
  ready: boolean;
  nodes: readonly { id: string; type?: string; selected?: boolean; data: any; position: Point }[];
  add(kind: string, at: Point): string;
  file(path: string, at: Point, size?: { w: number; h: number }): void;
  menu(x: number, y: number): void;
  library(which: 'characters' | 'styles' | 'effects'): void;
  upload(at: Point): void;
  made(): void;
  /** One step back or on; false: there was none. */ step(back: boolean): boolean;
  clear(): void;
  pick(ids: readonly string[]): void;
  remove(ids: readonly string[]): void;
  /** Makes what a group has to make; `only`: nothing is made, and which nodes that would be is said. */
  makeAll(group: string, only?: boolean): Promise<string[]>;
  /** What a card asks a service for as it stands. */ runOf?(id: string): Run | null;
  /** The card and its box are brought whole onto the screen. */ keep?(id: string): void;
  person(name: string, path: string, wide: boolean): string | null;
  /** One of its own tools at a clip that lies there, opened. */ clipTool?(id: string, path: string, tool: string): void;
}
interface Shared {
  /** The name of their canvas's element, once its module is there. */ element(): Promise<string>;
  /** Their copy of @xyflow/react: our cards are drawn with it, or they would not belong to the same board. */ lib: any;
  Story: React.ComponentType<any> | null;
  canvas: Canvas | null;
  /** Their window of styles, opened for something of the story; null: one has closed it. */ choose?(
    which: 'styles',
  ): Promise<Chosen | null>;
  /** True: this key was the story's. */ keys?(event: KeyboardEvent): boolean;
  /** Groups of shots that "Make all" was pressed for and whose turn has not come. */ waits?: readonly string[];
  changed?(): void;
  added?(ids: readonly string[]): void;
  /** Where our cards stand: what is laid down keeps clear of them. */ boxes?(): Taken[];
  /** Where something large goes, beside the story and what lies there (plugins/story, board/places.ts). */ room?(
    size: Size,
    theirs: readonly Taken[],
  ): Point | null;
  /** What the row of tools at the foot and the bar at the corner add for a story. */ tools?: {
    /** `at`: the place on the board where it was asked for. */ add(kind: Kind, at?: Point): void;
    /** One is drawn over the board, at this place of the screen; null: no more. The line it would go into shows it. */ over(
      kind: Kind,
      at: Point | null,
    ): void;
    /** And let go there: into the line under it, else where it is. */ drop(kind: Kind, at: Point): void;
    tidy(): void;
    off: boolean;
    /** There is no story yet: the first card makes it. */ empty: boolean;
  } | null;
  /** Their list while it is open. */ list?: { close(): void } | null;
  /** What the story adds to it, and says of the project's files in their library (Material.tsx). */ listed?: Listed | null;
  /** These cards as one scene, when all of them are clips. */ oneScene?: ((ids: readonly string[]) => (() => void) | null) | null;
}
type Row = { id: string; kind: string; name: string; note: string; cover: string | null };
export interface Listed {
  project: string;
  rows: readonly Row[];
  /** Its pictures lie, others stand. */ wide: boolean;
  show(id: string): void;
  /** Where the story uses a file, in a few words; null: nowhere. */ said(path: string): string | null;
  /** More words a search finds it by. */ words(path: string): string;
  /** What it is called by its place in the story, the words it stands at, and its rank among the files; null: it has no place. */
  called(path: string): { name: string; under: string; order: number } | null;
  /** To its place in the scene; `heard`: it is a sound, and played, or stopped. */ go(path: string, heard: boolean): void;
}
type Kind = 'scene' | 'choice' | 'ending';
type Size = { w: number; h: number };
type Taken = Point & Size;
let found: (tag: Promise<string>) => void;
const tag = new Promise<string>((done) => {
  found = done;
});
const shared: Shared = ((window as { pominisBoard?: Shared }).pominisBoard ??= {
  element: () => tag,
  lib: null,
  Story: null,
  canvas: null,
});
/** Where OpenFilm would keep its canvas ready under another workbench: here the story page puts it in, once. */
export const boardAt = (made: Promise<string>) => found(made);

export function StoryFlow({
  Flow,
  lib,
  project,
  ...theirs
}: {
  Flow: React.ComponentType<any>;
  lib: unknown;
  project: string;
  [name: string]: unknown;
}) {
  shared.lib = lib;
  const { Story } = shared;
  const video = useVideo();
  return Story && !video ? React.createElement(Story, { Flow, theirs, project }) : React.createElement(Flow, theirs);
}
/** A change of theirs that can be taken back: so that ⌘Z takes back what was done last, theirs or ours. */
export const boardChanges = () => shared.changed?.();
export const storyKeys = (event: KeyboardEvent) =>
  !(event.key === 'Escape' && document.querySelector('[data-project-sidebar]:not([data-docked])')) && Boolean(shared.keys?.(event)); // it is the bar's that lies over the board
export const boardAdded = (ids: readonly string[]) => shared.added?.(ids);
export const storyBoxes = (): Taken[] => shared.boxes?.() ?? [];
/** Room for something large (a template, a character): without a story where they lay it. */
export const storySpot = (w: number, h: number, theirs: readonly Taken[]): Point | null => shared.room?.({ w, h }, theirs) ?? null;
export function useCanvas(canvas: Canvas): void {
  const now = React.useRef(canvas);
  now.current = canvas;
  React.useLayoutEffect(() => {
    shared.canvas = now.current;
  });
  React.useEffect(() => {
    window.dispatchEvent(new Event('pominis:canvas'));
  }, [canvas.nodes, canvas.ready]);
  /* what somebody has pressed for on the first page (home/first.ts): there as soon as the board is */
  React.useEffect(() => {
    if (!canvas.ready) return;
    const first = takeFirst(canvas.project);
    if (!first) return;
    const middle = { x: 0, y: 0 };
    if (first.add) now.current.add(first.add, middle);
    if (!first.path) return;
    now.current.file(first.path, middle);
    let left = 40;
    const soon = window.setInterval(() => {
      const node = now.current.nodes.find((one) => one.type === 'file' && one.data.path === first.path);
      if (!node && (left -= 1) > 0) return;
      window.clearInterval(soon);
      if (node && first.tool) now.current.clipTool?.(node.id, first.path!, first.tool);
    }, 250);
  }, [canvas.ready, canvas.project]);
  React.useEffect(
    () => () => {
      shared.canvas = null;
    },
    [],
  );
}
/** A card of their window of styles (46, each a picture), by the name it has there and its words for a model. */
export interface Chosen {
  id: string;
  name: string;
  words: string;
}
let chosen: ((one: Chosen | null) => void) | null = null;
shared.choose = (which) =>
  new Promise((done) => {
    if (!shared.canvas) {
      done(null);
      return;
    }
    chosen?.(null);
    chosen = done;
    shared.canvas.library(which);
  });
/** One is picked, or the window closed: true when it was opened for the story, and no note is laid on the board. */
export function storyChose(one: { id: string; words: string } | null, name = ''): boolean {
  const done = chosen;
  chosen = null;
  done?.(one && { id: one.id, name, words: one.words });
  return done !== null;
}
/** The shape of the story on the board, for a video that is begun there; none without a story. */
export const storyShape = () => (window as { pominisStory?: { shape?: string | null } }).pominisStory?.shape ?? undefined;
/** Theirs in an ordinary video, which has their canvas as it is; a story has it not. */
export const inVideo = <P extends object>(Theirs: React.ComponentType<P>) =>
  function InVideo(props: P) {
    return useVideo() ? React.createElement(Theirs, props) : null;
  };

// ---------------------------------------------------------------- their "Make all"

/** What it comes to with the models the nodes have now, beside its name: nothing where a price is not published. */
export function MakeSum({ ids }: { ids: readonly string[] }) {
  const [sum, set] = React.useState<{ amount: number | null; currency: string } | null>(null);
  const groups = ids.join(' ');
  React.useEffect(() => {
    let soon = 0;
    let asked = '';
    const ask = async () => {
      const canvas = shared.canvas;
      if (!canvas) return;
      const open = (await Promise.all(groups.split(' ').map((id) => canvas.makeAll(id, true)))).flat();
      const runs = open.flatMap((id) => canvas.runOf?.(id) ?? []);
      const body = JSON.stringify(runs);
      if (body === asked) return;
      asked = body;
      const said = await sumOf(runs);
      if (asked === body) set(said);
    };
    const look = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(() => void ask().catch(() => {}), 250);
    };
    look();
    window.addEventListener('pominis:canvas', look);
    return () => {
      window.clearTimeout(soon);
      asked = '-';
      window.removeEventListener('pominis:canvas', look);
    };
  }, [groups]);
  return sum?.amount ? h('span', { 'data-testid': 'make-sum' }, h(Cost, { sum: sum.amount, currency: sum.currency })) : null;
}
/** It over several groups that are chosen together, as it stands over one: three of them at a time. For a story, where one way through it is a group for each scene. */
export function MakeThem({
  ids,
  use,
  look,
  word,
}: {
  ids: readonly string[];
  use(): { makesIn(id: string): number; busyIn(id: string): boolean; readOnly?: boolean };
  look: string;
  word: string;
}) {
  const board = use();
  const video = useVideo();
  const [going, setGoing] = React.useState(false);
  const groups = ids.filter((id) => board.makesIn(id));
  if (video || !groups.length || board.readOnly) return null;
  const make = async () => {
    const canvas = shared.canvas!; // it goes on when somebody looks elsewhere meanwhile
    const left = [...groups];
    const next = async () => {
      for (let id = left.shift(); id; id = left.shift()) await canvas.makeAll(id);
    };
    setGoing(true);
    shared.waits = left; // the card above the message box does not offer them once more (plugins/story/src/only.tsx `useOffers`)
    await Promise.all([next(), next(), next()]);
    delete shared.waits;
    setGoing(false);
  };
  const busy = going || groups.some((id) => board.busyIn(id));
  return h(
    'button',
    { type: 'button', className: look, disabled: busy, 'data-testid': 'make-them', onClick: () => void make() },
    h(busy ? Loader2 : Play, { size: busy ? 13 : 12, className: busy ? 'animate-spin' : undefined, 'aria-hidden': true }),
    word,
    h(MakeSum, { ids: groups }),
  );
}

// ---------------------------------------------------------------- their bars over a card

/** A clip that lies there, or several that are chosen together, as a scene of the story. */
const AS_SCENE = { zh: '设为场景', en: 'Use as scene', ja: 'シーンにする', ko: '장면으로 사용', es: 'Usar como escena' };
export function OneScene({ ids, look }: { ids: readonly string[]; look: string }) {
  useTools();
  const make = useVideo() ? undefined : shared.oneScene?.(ids);
  if (!make) return null;
  return h(
    'button',
    { type: 'button', className: look, 'data-testid': 'one-scene', onClick: make },
    h(PanelTop, { size: 15, 'aria-hidden': true }),
    by(
      ids.length > 1
        ? { zh: '合并为一场', en: 'Merge into one scene', ja: '1 シーンに結合', ko: '한 장면으로 합치기', es: 'Unir en una escena' }
        : AS_SCENE,
    ),
  );
}
/** In a story a bar over a card stays on the board, whatever stands beside or above it: it moves along by as much as it would lie under it. `use`: their store of the board. */
export const Within = (given: { id: string; use(pick: (state: any) => string): string; children: React.ReactNode }) =>
  useVideo() ? h(React.Fragment, null, given.children) : h(Stays, given);
function Stays({ id, use, children }: { id: string; use(pick: (state: any) => string): string; children: React.ReactNode }) {
  const bar = React.useRef<HTMLDivElement>(null);
  const place = use((state) => {
    const at = state.nodeLookup.get(id)?.internals.positionAbsolute;
    return [...state.transform, state.width, at?.x, at?.y].join(' ');
  });
  const [size, setSize] = React.useState(0);
  React.useEffect(() => {
    const watch = new ResizeObserver(([one]) => setSize(Math.round(one.contentRect.width)));
    watch.observe(bar.current!);
    return () => watch.disconnect();
  }, []);
  React.useLayoutEffect(() => {
    const own = bar.current!;
    const look = () => {
      own.style.translate = '';
      const [box, room] = [own.getBoundingClientRect(), own.closest('.react-flow')?.getBoundingClientRect()];
      if (!room) return;
      const by = Math.max(room.left + 8 - box.left, Math.min(0, room.right - 8 - box.right));
      const down = Math.max(0, Math.min(room.top + 8 - box.top, box.height + 44)); // over the card's own head where there is no room above it, and no further than that
      if (by || down) own.style.translate = `${Math.round(by)}px ${Math.round(down)}px`;
    };
    look();
    const soon = requestAnimationFrame(look); // their bar takes its place a moment after the card
    return () => cancelAnimationFrame(soon);
  }, [place, size]);
  return h('div', { ref: bar }, children);
}
let pen: CanvasRenderingContext2D | null = null;
const wide = (text: string): number => {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return text.length * 8;
  pen.font = `14px ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width;
};
/** Of the tools on that bar those that have room on the board as wide as it is, in their order; the others stand under its "More". What leads to the time line stays. `clip`: a card that may be a scene, whose button comes first. */
export function barKeys<T extends { key: string; label: string; menu?: unknown; picker?: unknown }>(
  keys: readonly string[],
  tools: readonly T[],
  clip?: string,
): string[] {
  if (videoHere()) return [...keys];
  const board = document.querySelector('[data-studio-canvas]')?.getBoundingClientRect().width ?? Infinity;
  const of = (key: string) => {
    const one = tools.find((tool) => tool.key === key);
    return one ? wide(one.label) + 46 + (one.menu || one.picker ? 21 : 0) : 0;
  };
  const room = board - 16 - 12 - 47 - 9 - 5 * 38 - (clip && shared.oneScene?.([clip]) ? wide(by(AS_SCENE)) + 46 : 0); // its own edges, the chat's sign, the line, the five signs at its end
  const MORE = 90; // it is there as soon as one tool is not on the bar
  if (keys.reduce((sum, key) => sum + of(key), tools.some(({ key }) => !keys.includes(key)) ? MORE : 0) <= room) return [...keys];
  let left = room - MORE - (keys.includes('addToFilm') ? of('addToFilm') : 0);
  return keys.filter((key) => key === 'addToFilm' || (left -= of(key)) >= 0);
}

// ---------------------------------------------------------------- their row of tools at the foot, ours first

const h = React.createElement;
/** Beside theirs in the row, in the line and size theirs have there; in the menu, in the size of its rows. */
const TOOLS = [
  ['scene', { zh: '场景', en: 'Scene', ja: 'シーン', ko: '장면', es: 'Escena' }, PanelTop],
  ['choice', { zh: '选项', en: 'Choice', ja: '選択', ko: '선택', es: 'Decisión' }, Diamond],
  ['ending', { zh: '结局', en: 'Ending', ja: 'エンディング', ko: '엔딩', es: 'Final' }, Flag],
] as const;
function useTools() {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener('pominis:tools', draw);
    return () => window.removeEventListener('pominis:tools', draw);
  }, []);
  return useVideo() ? null : shared.tools ?? null;
}
/** A tool drawn out of the row goes where it is let go; a press alone is a press, as with all of them. */
function drawOut(kind: Kind, event: React.PointerEvent<HTMLElement>) {
  if (event.button) return;
  const [sign, from] = [event.currentTarget, { x: event.clientX, y: event.clientY }];
  let ghost: HTMLElement | null = null;
  const move = (now: PointerEvent) => {
    if (!ghost) {
      if (Math.hypot(now.clientX - from.x, now.clientY - from.y) < 7) return;
      ghost = sign.cloneNode(true) as HTMLElement;
      ghost.classList.add('pb-ghost');
      document.body.append(ghost);
    }
    ghost.style.transform = `translate(${now.clientX + 8}px, ${now.clientY + 8}px)`;
    shared.tools?.over(kind, { x: now.clientX, y: now.clientY });
  };
  const end = (now: PointerEvent | KeyboardEvent) => {
    if ('key' in now && now.key !== 'Escape') return;
    window.removeEventListener('pointermove', move);
    for (const what of ['pointerup', 'pointercancel', 'keydown'] as const) window.removeEventListener(what, end, true);
    if (!ghost) return;
    ghost.remove();
    shared.tools?.over(kind, null);
    // the press that has drawn it is none on the button
    const swallow = (click: MouseEvent) => (click.stopPropagation(), click.preventDefault());
    window.addEventListener('click', swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
    if (now.type === 'pointerup') shared.tools?.drop(kind, { x: (now as PointerEvent).clientX, y: (now as PointerEvent).clientY });
  };
  window.addEventListener('pointermove', move);
  for (const what of ['pointerup', 'pointercancel', 'keydown'] as const) window.addEventListener(what, end, true);
}
/** What a press does, and that a scene and a choice can be drawn onto a line. */
const hintOf = (kind: Kind, name: (typeof TOOLS)[number][1]) =>
  [
    by({
      zh: `添加${name.zh}`,
      en: `Add ${/^[aeiou]/i.test(name.en) ? 'an' : 'a'} ${name.en.toLowerCase()}`,
      ja: `${name.ja}を追加`,
      ko: `${name.ko} 추가`,
      es: `Añadir ${name.es.toLowerCase()}`,
    }),
    kind === 'ending'
      ? ''
      : by({
          zh: '拖到两场之间的连线上可插入其间',
          en: 'Drag it onto a line to put it in between',
          ja: '線の上にドラッグすると、その間に入ります',
          ko: '선 위로 끌면 그 사이에 들어갑니다',
          es: 'Arrástralo a una línea para ponerlo en medio',
        }),
  ]
    .filter(Boolean)
    .join('\n');
export function StoryTools({ line }: { line: React.ReactNode }) {
  const tools = useTools();
  if (!tools) return null;
  return h(
    React.Fragment,
    null,
    ...TOOLS.map(([kind, name, Sign]) =>
      h(
        'button',
        {
          key: kind,
          type: 'button',
          className: 'pominis-tool',
          title: hintOf(kind, name),
          'aria-label': by(name),
          disabled: tools.off,
          'data-testid': `add-${kind}`,
          onPointerDown: (event: React.PointerEvent<HTMLElement>) => tools.off || drawOut(kind, event),
          onClick: () => shared.tools?.add(kind),
        },
        h(Sign, { size: 20, strokeWidth: 1.75, 'aria-hidden': true }),
        by(name),
      ),
    ),
    line,
  );
}
/** The same three first in their menu of what to add (a double click on the board, `/`, Tab), laid down where it was opened. */
export const storyRows = (at: Point, done: () => void) =>
  !shared.tools || shared.tools.off || videoHere()
    ? []
    : TOOLS.map(([kind, name, Sign]) => ({
        key: `story:${kind}`,
        label: by(name),
        icon: h(Sign, { size: 17, 'aria-hidden': true }),
        run: () => {
          done();
          shared.tools?.add(kind, at);
        },
      }));
/** Two presses on a board with nothing on it lay down the first scene, as it says there; false: they open the menu, as ever. */
export const firstScene = (at: Point): boolean => {
  if (!shared.tools?.empty || shared.tools.off || videoHere()) return false;
  shared.tools.add('scene', at);
  return true;
};
/** Where the board ends at the right, on the screen. */
export const boardEdge = () => document.querySelector('[data-studio-canvas]')?.getBoundingClientRect().right || window.innerWidth;
/** Their first words on an empty board, until there is a story. */
export function untilStory<P extends object>(Theirs: React.ComponentType<P>) {
  return function UntilStory(props: P) {
    const tools = useTools();
    return tools?.empty || videoHere() ? h(Theirs, props) : null;
  };
}
/** Their list of what is on the board (the first sign in the corner, ⌘F), with the cards of the story first; the search has the cursor, Escape closes it. */
export function storyList<P extends { nodes: readonly unknown[]; onShow(id: string): void; onClose(): void }>(
  Theirs: React.ComponentType<P>,
) {
  return function StoryList(props: P) {
    useTools();
    const place = React.useRef<HTMLDivElement>(null);
    const close = React.useRef(props.onClose);
    close.current = props.onClose;
    React.useEffect(() => {
      const tell = () => window.dispatchEvent(new Event('pominis:list'));
      shared.list = { close: () => close.current() };
      tell();
      place.current?.querySelector('input')?.focus({ preventScroll: true });
      return () => {
        shared.list = null;
        tell();
      };
    }, []);
    const { rows = [], show } = shared.listed ?? {};
    return h(
      'div',
      {
        ref: place,
        className: 'pb-list',
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          props.onClose();
        },
      },
      h(Theirs, {
        ...props,
        nodes: [...rows.map((row) => ({ id: row.id, type: 'story', data: row })), ...props.nodes],
        onShow: (id: string) => (rows.some((row) => row.id === id) ? show?.(id) : props.onShow(id)),
      }),
    );
  };
}
const SIGNS: Record<string, typeof Flag> = { scene: PanelTop, choice: Diamond, branch: Split, ending: Flag, person: User };
/** One of those cards as a row of that list. */
export function storyRow(node: { type?: string; data: unknown }) {
  if (node.type !== 'story') return null;
  const { kind, name, note, cover } = node.data as Row;
  return {
    label: name,
    kind: note,
    icon: cover ? h('img', { src: cover, alt: '', className: 'h-full w-full object-cover' }) : h(SIGNS[kind] ?? Puzzle, { size: 15 }),
  };
}
/** Among the signs in the corner, beside the grid: the plot laid out anew. */
export function StoryTidy({ Hint, look }: { Hint: React.ComponentType<any>; /** The class of a sign there. */ look: string }) {
  const tools = useTools();
  if (!tools || tools.empty) return null;
  const name = by({ zh: '整理', en: 'Tidy up', ja: '整える', ko: '정리', es: 'Ordenar' });
  return h(
    Hint,
    { label: name, side: 'top' },
    h(
      'button',
      {
        type: 'button',
        'aria-label': name,
        disabled: tools.off,
        className: look,
        'data-testid': 'tidy',
        onClick: () => shared.tools?.tidy(),
      },
      h(Workflow, { size: 15, strokeWidth: 1.75, 'aria-hidden': true }),
    ),
  );
}
