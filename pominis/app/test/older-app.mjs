/**
 * An app that is out there, as far as its updates go: OpenFilm's own updates.mjs with the very electron-updater of the app, on the system that is named, in a
 * plain Node: Electron is not here, what they ask of it (its version, a way to the network, the Mac's own installer up to the point where it would install) is
 * answered below. Says each state in a line of JSON. Nothing is installed.   node older-app.mjs '{"platform":"darwin","arch":"arm64","version":"0.1.0","resources":"…","data":"…"}'
 */
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { registerHooks } from 'node:module';
import { join } from 'node:path';

const { platform, arch, version, resources, data, appImage } = JSON.parse(process.argv[2]);
Object.defineProperty(process, 'platform', { value: platform });
Object.defineProperty(process, 'arch', { value: arch });
Object.defineProperty(process, 'resourcesPath', { value: resources });
if (appImage) process.env.APPIMAGE = appImage;

const app = Object.assign(new EventEmitter(), {
  isPackaged: true,
  getVersion: () => version,
  getName: () => 'Pominis Studio',
  getPath: () => data,
  getAppPath: () => resources,
  whenReady: async () => {},
  getPreferredSystemLanguages: () => ['en'],
  quit: () => {},
});
/** The Mac's own (Squirrel.Mac): it fetches the file from the updater and would look at the signature, then install; here it ends with the file. */
const autoUpdater = Object.assign(new EventEmitter(), {
  setFeedURL(feed) {
    this.feed = feed;
  },
  async checkForUpdates() {
    try {
      const { url } = await (await fetch(this.feed.url, { headers: this.feed.headers })).json();
      const { byteLength } = await (await fetch(url)).arrayBuffer();
      console.log(JSON.stringify({ handed: byteLength }));
      this.emit('update-downloaded');
    } catch (error) {
      this.emit('error', error);
    }
  },
  quitAndInstall: () => console.log(JSON.stringify({ installs: true })),
});
globalThis.electronStandIn = {
  app,
  autoUpdater,
  BrowserWindow: class {},
  dialog: { showMessageBox: async () => ({ response: 0 }) },
  nativeTheme: {},
  net: { request: ({ session: _session, redirect: _redirect, ...options }) => http.request(options), fetch: (...given) => fetch(...given) },
  powerMonitor: new EventEmitter(),
  session: { fromPartition: () => ({}) },
  shell: { openExternal: async (url) => console.log(JSON.stringify({ opens: url })) },
};
registerHooks({
  resolve: (name, context, next) => (name === 'electron' ? { url: 'stand-in:electron', shortCircuit: true } : next(name, context)),
  load: (url, context, next) =>
    url === 'stand-in:electron'
      ? {
          format: 'commonjs',
          source: `module.exports = globalThis.electronStandIn; ${Object.keys(globalThis.electronStandIn)
            .map((one) => `exports.${one} = module.exports.${one}`)
            .join(';')}`,
          shortCircuit: true,
        }
      : next(url, context),
});
const { startUpdates } = await import('../../../apps/desktop/src/updates.mjs');
const say = (state) => console.log(JSON.stringify(state));
const updates = startUpdates({
  dataDir: data,
  productName: 'Pominis Studio',
  getWindow: () => null,
  onState: say,
  prepareRestart: async () => ({ ok: true }),
  beforeInstall: async () => {},
});
const end = () => process.exit(0);
setTimeout(end, 25000).unref();
if (updates.snapshot().status === 'off') {
  say(updates.snapshot());
  end();
}
await updates.check();
const over = () =>
  ['current', 'error', 'ready'].includes(updates.snapshot().status) ||
  (updates.snapshot().manual && updates.snapshot().status === 'available');
while (!over()) await new Promise((done) => setTimeout(done, 50));
// "Restart" where that ends with the stand-in: the Mac's own installer, or the page of a Linux package; the others would start what they have fetched
if (['ready', 'available'].includes(updates.snapshot().status) && (platform === 'darwin' || updates.snapshot().manual))
  await updates.restart();
end();
