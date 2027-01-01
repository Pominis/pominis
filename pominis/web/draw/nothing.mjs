/** What Node has and a browser has not, for the few lines of OpenFilm's files that name it while they are read (build.mjs). Nothing of it is used. */
const any = new Proxy(function () {}, {
  get: (_at, name) => (name === Symbol.toPrimitive ? () => '' : name === Symbol.iterator ? undefined : any),
  apply: () => any,
  construct: () => any,
});
export const Buffer = any;
export const process = { env: {}, platform: 'linux', arch: 'x64', versions: {} };
export const nowhere = () => 'http://nowhere/';
