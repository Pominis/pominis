/** Whether anybody can write with the person, from OpenFilm's roster of assistants (useAssistant.ts asks it). */
export interface One {
  id: string;
  name: string;
  shown: boolean;
  status: string;
  account?: object | null;
  installing?: boolean;
}
const there = (list: readonly One[]) => list.filter((one) => one.shown && one.status === 'ready');
/**
 * Whom one has to ask first, when nobody else is sure. Codex is listed as ready without anybody knowing whether it is signed in; Claude Code as
 * not connected until somebody presses there, although it answers. `fresh`: nobody has chosen yet, so Claude Code may be used without a press.
 */
export const unsureOf = (list: readonly One[], fresh = true): string[] =>
  there(list).some((one) => one.account || one.id !== 'codex')
    ? []
    : [...there(list), ...(fresh ? list.filter((one) => one.id === 'claude' && one.shown && one.status === 'off') : [])].map(
        (one) => one.id,
      );
/** Whether Claude Code is connected without a press: only where nobody else can write. Where several can, OpenFilm's own order says who begins. */
export const claudeAlone = (list: readonly One[], can: Readonly<Record<string, boolean>>, fresh = true): boolean =>
  fresh &&
  can.claude === true &&
  list.some((one) => one.id === 'claude' && one.status === 'off') &&
  there(list).every((one) => can[one.id] === false);
/** Who writes, as the chat picks them (OpenFilm's `currentAgent`): the one picked last while they are there, else the first that is. */
export const writerOf = (list: readonly One[], picked = 'claude'): One | null =>
  there(list).find((one) => one.id === picked) ?? there(list)[0] ?? null;
/** `can`: what those answered. Null: not known yet, nothing is said. */
export function canWrite(list: readonly One[] | null, can: Readonly<Record<string, boolean>>, fresh = true): boolean | null {
  if (!list) return null;
  const unsure = unsureOf(list, fresh);
  if (there(list).some((one) => !unsure.includes(one.id)) || unsure.some((id) => can[id])) return true;
  const asking = list.some(
    (one) =>
      (['claude', 'codex', 'openfilm'].includes(one.id) && one.status === 'checking') ||
      (one.id === 'openfilm' && one.status === 'offline'),
  ); // the account's is asked again by itself when it was not reached
  return asking || unsure.some((id) => can[id] === undefined) ? null : false;
}
