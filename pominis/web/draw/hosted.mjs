/** Their page of a film (plugins/film/lib/host.mjs `FilmPage`) without the browser they open for it: the page is a frame in the maker's tab. What its `seek` reads of itself is here. */
export const asHosted = (FilmPage, page) =>
  Object.assign(Object.create(FilmPage.prototype), {
    page,
    context: {}, // no browser of the app's, which hands its pictures over another way
    problems: [],
    loading: new Map(),
    asked: 0,
    redrawn: [],
    onVideoNotShown: async () => false,
  });
