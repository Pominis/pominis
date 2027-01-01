/**
 * A tab was closed. In OpenFilm's app a window's assistant ends with its window; online somebody closes a tab, or loses the net, and expects to find
 * done what they had begun. So as long as an assistant works (`works`) the tab's sessions stay, at most `most`; the page that opens at the project
 * then takes the turn up (`follow` in server.mjs). `away` is told once that nobody is there any more to draw for it. Gives what calls it off.
 */
export function whenGone({ works, end, away = () => {}, every, most }) {
  const since = Date.now();
  let told = false;
  let timer = setTimeout(function look() {
    if (!works() || Date.now() - since >= most) return end();
    if (!told) away();
    told = true;
    timer = setTimeout(look, every);
  }, every);
  return () => clearTimeout(timer);
}
