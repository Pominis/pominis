/** POMINIS_UNSEEN=1, for tests (../dev/try-app.sh): the app runs as ever and shows nothing: no window, no dialog, no notice, no other program, no sign in the Dock, and it does not become the program for its links. What it would have shown is said on the console. */
import { BaseWindow, BrowserWindow, Notification, app, dialog, shell } from 'electron';

const said = (what, ...more) => {
  console.log(`unseen: ${[what, ...more.map((one) => (typeof one === 'string' ? one : JSON.stringify(one)))].join(' ')}`);
};
for (const Kind of [BaseWindow, BrowserWindow])
  for (const what of ['show', 'showInactive', 'focus', 'moveTop', 'maximize', 'restore', 'setFullScreen', 'flashFrame'])
    Kind.prototype[what] = () => {
      if (what === 'show') said('window');
    };
// a page in a window that is never shown is given no frames, and the app waits for two before it raises the page (page-presentation.mjs)
app.on('web-contents-created', (_event, contents) => {
  contents.on('dom-ready', () => {
    contents
      .executeJavaScript(
        'window.requestAnimationFrame = (tell) => setTimeout(() => tell(performance.now()), 16); window.cancelAnimationFrame = (id) => clearTimeout(id); 0',
      )
      .catch(() => {});
  });
});
app.focus = () => {};
app.setAsDefaultProtocolClient = () => true;
app.removeAsDefaultProtocolClient = () => true;
app.dock?.hide();
if (app.dock) {
  app.dock.bounce = () => 0;
  app.dock.show = async () => {};
}
dialog.showMessageBox = async (...given) => {
  const { message, detail, cancelId, buttons } = given.at(-1);
  said('dialog', message, detail ?? '');
  return { response: cancelId ?? buttons?.length - 1 ?? 0, checkboxChecked: false };
};
for (const what of ['showOpenDialog', 'showSaveDialog'])
  dialog[what] = async () => {
    said(what);
    return { canceled: true, filePaths: [] };
  };
dialog.showErrorBox = (...given) => said('error', ...given);
Notification.isSupported = () => false;
shell.openExternal = async (url) => said('open', url);
shell.openPath = async (path) => {
  said('open', path);
  return '';
};
shell.showItemInFolder = (path) => said('show', path);
