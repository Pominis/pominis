/** What stands in an address, in letters. An address may hold anything: what cannot be read is no name, and no fault either. */
export const plainly = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return '';
  }
};
