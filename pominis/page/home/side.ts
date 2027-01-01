/** The bar at the left has the measures of the platform's (bar.css): 240 wide, or folded to its signs. What OpenFilm calls put away is folded here. */
export const FOLDED = 72;
/** Nothing on a telephone, where the bar is a line above, nor in an editor's own window. */
export const foldedWidth = (windowWidth: number, own = false) => (own || windowWidth <= 760 ? 0 : FOLDED);
/** Open from the first start on where no project is, folded in a project and in a small window (a telephone's line above is the open one); after the first press as it was left. */
export const openAtFirst = () => !location.pathname.startsWith('/projects/') && (innerWidth >= 1200 || innerWidth <= 760);
