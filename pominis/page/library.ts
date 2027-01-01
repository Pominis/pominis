let once: Promise<void> | null = null;
/** Somebody has the free library, or something of it, on the screen: the Studio may read its list now (../web/quiet.mjs), and what was read before is read again. */
export const opened = (again: () => void) => (once ??= fetch('/api/library?open').then(again, again));
