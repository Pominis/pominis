/** The notes of our version (../news.mjs) in the place of OpenFilm's (lib/whats-new.ts), for its own dialog and its own rule: said once after an update, never to who has just come. */
import { NEWS } from '../news.mjs';
import * as theirs from '../../packages/openfilm/studio/ui/src/lib/whats-new.ts';
export { WHATS_NEW_EVENT, compareVersions } from '../../packages/openfilm/studio/ui/src/lib/whats-new.ts';
export type { NoteKind, ReleaseNotes } from '../../packages/openfilm/studio/ui/src/lib/whats-new.ts';
export const RELEASE = NEWS as theirs.ReleaseNotes;
export const releaseNotes = (version: string) => theirs.releaseNotes(version, RELEASE);
