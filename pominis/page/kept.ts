/**
 * Files a guest has chosen or let go on the first page, kept in this browser while they sign in, for the page that goes on with them is another one
 * (../web/in.js). Taken once, and only by the way back from signing in; whoever comes otherwise finds nothing: somebody else may sit here then.
 */
import type { Dropped } from '../../plugins/story/src/dropped.ts';
import type { Kind } from './home/things.ts';

export interface Kept {
  /** The script in the box. */ script?: File | null;
  /** The pictures beside the words. */ pictures?: File[];
  /** Given in the window of the library (home/Library.tsx): files of theirs, and somebody made of a picture. */ mine?: {
    files?: File[];
    subject?: { name: string; kind: Kind; about: string; picture: File };
  };
  /** Clips, or a story: what was let go or chosen goes its way by itself. */ given?: readonly Dropped[];
}
const NAME = 'pominis.kept';
const HOUR = 3_600_000;
const within = <T>(how: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((done, fail) => {
    const opens = indexedDB.open(NAME, 1);
    opens.onupgradeneeded = () => opens.result.createObjectStore(NAME);
    opens.onerror = () => fail(opens.error);
    opens.onsuccess = () => {
      const all = opens.result.transaction(NAME, how);
      const asked = work(all.objectStore(NAME));
      const over = (end: () => void) => () => (opens.result.close(), end());
      all.oncomplete = over(() => done(asked.result));
      all.onabort = over(() => fail(all.error));
    };
  });
/** Resolved also when this browser keeps nothing (a private window, a full disk): then only the words are there afterwards. */
export const keepFiles = (files: Kept): Promise<unknown> =>
  within('readwrite', (at) => at.put({ ...files, at: Date.now() }, 0)).catch(() => {});
export async function takeFiles(): Promise<Kept> {
  const kept = await within<(Kept & { at: number }) | undefined>('readonly', (at) => at.get(0)).catch(() => undefined);
  if (kept) await within('readwrite', (at) => at.clear()).catch(() => {});
  return kept && Date.now() - kept.at < HOUR ? kept : {};
}
