/**
 * What a project opened from the first page begins with on its board: a card of OpenFilm's canvas (`add`: a voice), or a clip with one of the canvas's own
 * tools open at it (`path`, `tool`: somebody in it becomes somebody else). Written down as the project is made, done once as its board is there (../board.ts).
 */
export interface First {
  add?: string;
  path?: string;
  tool?: string;
}
const KEY = (project: string) => `pominis.first:${project}`;
export function firstThere(project: string, first: First): void {
  try {
    sessionStorage.setItem(KEY(project), JSON.stringify(first));
  } catch {
    /* the board is empty then */
  }
}
/** Taken once; null: nothing waits. */
export function takeFirst(project: string): First | null {
  try {
    const said = sessionStorage.getItem(KEY(project));
    if (said) sessionStorage.removeItem(KEY(project));
    return said ? (JSON.parse(said) as First) : null;
  } catch {
    return null;
  }
}
