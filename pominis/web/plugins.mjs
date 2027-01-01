/**
 * Plugins in the browser version: OpenFilm's own two doors for them, registered as its Mac app registers them. skills-ipc.mjs: an address or a
 * folder looked at first, then kept. connectors.mjs: a service signed in to once and reached by every assistant. Only what the app asks
 * Electron for is asked of the page here (ipc.js): a folder, whose files are sent because a browser tells nobody a path; a yes or a no; a
 * window for a sign-in.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';
import { createConnectors, registerConnectorsIpc } from '../../apps/desktop/src/connectors.mjs';
import { registerSkillsIpc } from '../../apps/desktop/src/skills-ipc.mjs';
import { addConnector, listConnectors } from '../../packages/openfilm/src/connector-list.mjs';
import { mySkillsDir } from '../../packages/openfilm/src/skills.mjs';
import { asker } from './allow.mjs';

const MOST = 20 * 1024 * 1024; // as much as OpenFilm takes of a plugin from a list
/** `say({ en, zh, … })`: in the language the page shows. Answers what the assistants' sessions are given (`skills` of registerLocalAgentIpc). */
export function registerPlugins(ipcMain, { trusted, log, dataDir, broadcast, anybody, projects, refreshSkills, say }) {
  const mine = mySkillsDir();
  const prefsHome = process.env.OPENFILM_SHARED_HOME || process.env.OPENFILM_HOME;
  /* a yes or a no, asked on every page that is open; the first answer counts, and nobody there is a no */
  const { ask, answer } = asker({ broadcast, anybody });
  ipcMain.handle('pominis:answer', (event, { id, at }) => {
    if (trusted(event)) answer(id, at);
  });
  /* a folder chosen or dropped on the page, as a folder of the Studio's own until it is kept or let go */
  const brought = join(dataDir, 'brought');
  rmSync(brought, { recursive: true, force: true });
  ipcMain.handle('pominis:folder', (event, { files }) => {
    if (!trusted(event)) throw new Error('not the page');
    if (files.reduce((sum, one) => sum + one.bytes.length, 0) > MOST)
      throw new Error(
        say({
          en: 'This folder is too large for a plugin (20 MB).',
          zh: '文件夹过大，插件上限为 20 MB。',
          ja: 'このフォルダはプラグインとしては大きすぎます（20 MB）。',
          ko: '플러그인으로 쓰기에는 폴더가 너무 큽니다(20 MB).',
          es: 'Esta carpeta es demasiado grande para un plugin (20 MB).',
        }),
      );
    rmSync(brought, { recursive: true, force: true });
    const at = join(brought, randomUUID());
    for (const { path, bytes } of files) {
      const to = join(at, normalize(path));
      if (!to.startsWith(at + sep)) throw new Error('not a name of a file');
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, bytes);
    }
    return join(at, files[0].path.split('/')[0]);
  });
  registerSkillsIpc(ipcMain, {
    trusted,
    projects,
    dataDir,
    mine,
    prefsHome,
    reveal: () => {},
    pickFolder: async () => null,
    refreshSkills,
    log,
  });

  const connectors = createConnectors({
    dataDir,
    seal: (text) => Buffer.from(text),
    unseal: (data) => data.toString(),
    log,
    openExternal: (url) => broadcast('pominis:open', { url }),
    defs: () =>
      listConnectors({ home: prefsHome, mine }).map(({ id, title, url, headers, asks, local }) => ({
        id,
        title,
        ...(local ? { local } : { url, ...(headers ? { headers } : {}), ...(asks ? { asks } : {}) }),
      })),
    onChange: () => {
      void connectors.states().then((states) => broadcast('desktop:connectors', states));
    },
    env: () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(OPENFILM|POMINIS)_|KEY|TOKEN|SECRET/.test(name))),
    confirmLocal: async ({ app, consent, command, installs }) =>
      (await ask({
        message: say({
          en: `Connect ${app}?`,
          zh: `连接 ${app}？`,
          ja: `${app} に接続しますか？`,
          ko: `${app}에 연결할까요?`,
          es: `¿Conectar ${app}?`,
        }),
        detail: [say({ ...consent, en: consent?.en, zh: consent?.['zh-CN'] ?? consent?.en }), command.slice(0, 400), installs]
          .filter(Boolean)
          .join('\n\n'),
        buttons: [
          say({ en: 'Connect', zh: '连接', ja: '接続', ko: '연결', es: 'Conectar' }),
          say({ en: 'Not now', zh: '暂不连接', ja: 'あとで', ko: '나중에', es: 'Ahora no' }),
        ],
      })) === 0,
  });
  registerConnectorsIpc(ipcMain, connectors, {
    trusted,
    log,
    add: (given) => {
      const added = addConnector(given, { mine });
      void connectors.states().then((states) => broadcast('desktop:connectors', states));
      return added;
    },
  });
  let connectorsFor = (servers) => connectors.forSession(servers);
  return {
    skills: { dataDir, mine, prefsHome, connectorsFor },
    close: () => connectors.close(),
  };
}
