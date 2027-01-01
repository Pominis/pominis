/** What is typed in the sharing window is saved when one leaves its field, which is the very press that sends the story off: that one waits for it. */
let last: Promise<unknown> = Promise.resolve();
export function saving<T>(work: Promise<T>): Promise<T> {
  last = Promise.allSettled([last, work]);
  return work;
}
export const saved = (): Promise<unknown> => last;
