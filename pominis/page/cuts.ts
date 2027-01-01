/**
 * Between OpenFilm's cutter and ours: a list of cuts (plugins/story/src/cutlist.tsx) is laid by the editor that shows the time line (a rule in window.mjs puts this in).
 */
type Edit = (ops: never[], label?: string) => Promise<string | null>;
const editors = new Map<string, Edit>();
/** The editor of a time line's page, as it is now. */
export const layHere = (page: string, edit: Edit): void => void editors.set(page, edit);
/** Null: it is laid, one step for ⌘Z; else why not. */
(window as { pominisLay?: (page: string, ops: never[]) => Promise<string | null> }).pominisLay = async (page, ops) =>
  (await editors.get(page)?.(ops, 'plugin.cut.history.stepPaste')) ?? (editors.has(page) ? null : 'this time line is not open');
