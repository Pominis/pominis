/**
 * Looking for changes made elsewhere (the assistant, the command line, another
 * window): at once, then every 15 s, and every 3 s while an assistant is
 * answering in the project's chat. Never two reads at a time, none while the
 * window is hidden. Pure apart from the timer it is given.
 */
export const WATCH_MS = 15_000;
export const WATCH_BUSY_MS = 3_000;

export function watchElsewhere(
  read: () => Promise<unknown>,
  options: { assistantBusy: boolean; hidden: () => boolean; every?: (run: () => void, ms: number) => () => void },
): { look(): void; stop(): void } {
  const every =
    options.every ??
    ((run, ms) => {
      const timer = setInterval(run, ms);
      return () => clearInterval(timer);
    });
  let reading = false;
  const look = () => {
    if (reading || options.hidden()) return;
    reading = true;
    void read()
      .catch(() => {}) // the next look tries again
      .finally(() => {
        reading = false;
      });
  };
  const stop = every(look, options.assistantBusy ? WATCH_BUSY_MS : WATCH_MS);
  look();
  return { look, stop };
}
