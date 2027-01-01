/**
 * Whose Studio this is and where its buttons lead: the one place for it. What is empty has no button and is asked for nothing; what gets
 * an address here has its button back, under our name and to that address (page/rules.mjs reads it while the page is built, web/quiet.mjs
 * when the Studio starts). None of these addresses is ever OpenFilm's, but the free library's.
 */
/**
 * `own`: the address that stands here for everybody. POMINIS_SERVICE, POMINIS_COMMUNITY and POMINIS_SITE say another one, `none` that there is none, while the page is built and
 * when it starts. In the page the Studio's server says them (web/server.mjs). None of them is asked for anything before a person asks (web/met.mjs).
 */
const tried = (name, own = '') => {
  const said = globalThis.process?.env?.[name] ?? globalThis.openfilmWeb?.addresses?.[name] ?? own;
  return said === 'none' ? '' : said;
};
export const BRAND = {
  name: 'Pominis Studio',
  command: 'pominis', // what an assistant types: OpenFilm's program under our name (app/names.mjs)
  maker: 'Pominis',
  version: '0.1.0', // ours, of the app and under About; OpenFilm's own stands in packages/openfilm and in the licences
  // the app people download (dev/app.sh): nothing of it is ever OpenFilm's, somebody may have both
  app: {
    id: 'com.pominis.studio',
    link: 'pominis-studio' /* pominis-studio:// */,
    port: 4717 /* and the two after it; from the terminal +6, too */,
    home: '.pominis-studio' /* settings and keys, in the person's folder */,
    folder: 'Pominis Studio' /* projects, skills: in Movies or Videos */,
    page: 'https://pominis.com', // who makes it, as an installer and a service signed in to are told
    downloads: '', // where its newest files lie, such as https://github.com/<who>/<what>/releases/latest/download (app/install.sh reads them from there)
    updates: tried('POMINIS_UPDATES'), // where a newer version is looked for; empty: the app never looks. For good once a version is out: what is out there knows no other
  },
  // links: the menu under the name, and Settings
  site: tried('POMINIS_SITE', 'https://pominis.com'), // our website: a story's page is <site>/w/<its number>, whoever made it <site>/w/by/<their name>
  docs: 'https://github.com/Pominis/pominis#documentation',
  repository: 'https://github.com/Pominis/pominis' /* the star */,
  feedback: 'https://github.com/Pominis/pominis/issues/new/choose',
  discussions: 'https://github.com/Pominis/pominis/discussions',
  discord: '',
  // services that speak as OpenFilm's do (its paths, `/v1/…`)
  service: tried('POMINIS_SERVICE', 'https://api.pominis.com'), // account and credits: signing in, topping up, their media and agent
  community: tried('POMINIS_COMMUNITY', 'https://api.pominis.com'), // sharing, profiles, comments, notices, films and posts of others, counts
  // lists
  library: 'https://openfilm.dev/library', // sounds, music, stickers, effects …: OpenFilm's, free, each with its own licence. A copy of ours: its address here
  plugins: 'plugins.json', // the list of plugins (PLUGINS.md): a file of this folder, or an https address
};
