// The part of try-app.sh that looks: through the page of the running app, as a person would, and into what it wrote.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BRAND } from '../brand.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const [home] = process.argv.slice(2);
const shots = join(root, '.dev/try-app');
mkdirSync(shots, { recursive: true });
const { chromium } = createRequire(join(root, 'apps/desktop/package.json'))('playwright-core');
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
let bad = 0;
const say = (ok, what, more = '') => {
  if (!ok) bad += 1;
  console.log(`${ok ? 'ok ' : 'BAD'} ${what}${more === '' ? '' : `: ${String(more).replace(/\s+/g, ' ').slice(0, 300)}`}`);
  return ok;
};
const until = async (test, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(200)) {
    const now = await test().catch(() => null);
    if (now) return now;
  }
  return null;
};
const data = join(home, 'Library/Application Support', BRAND.name);
const log = () => {
  try {
    return readFileSync(join(data, 'logs/studio.log'), 'utf8');
  } catch {
    return '';
  }
};
/** Who the app says it is: its own file, with the addresses it was built with. */
const { BRAND: brand } = await import(
  pathToFileURL(join(root, '.dev/app/try/Pominis Studio.app/Contents/Resources/app.asar.unpacked/node_modules/openfilm/pominis/brand.mjs'))
    .href
);
say(brand.service && brand.site && brand.community, 'it knows our addresses', [brand.site, brand.service, brand.community].join(' '));
const SHORT = process.env.POMINIS_TRY === 'short'; // without making a story
const CDP = 'http://127.0.0.1:4729';
if (!say(await until(async () => (await fetch(`${CDP}/json/version`)).ok, 40000), 'the app runs')) {
  console.log(readFileSync(join(shots, 'app.log'), 'utf8').slice(-3000));
  process.exit(1);
}
const browser = await chromium.connectOverCDP(CDP);
const pages = () =>
  browser
    .contexts()
    .flatMap((one) => one.pages())
    .filter((one) => one.url().startsWith(`http://127.0.0.1:${BRAND.app.port}/`));
const page = await until(async () => pages()[0], 40000);
if (!say(page, "the window has the Studio's page", page?.url().replace(/key=[^&]+/, 'key=…'))) {
  console.log(log().slice(-3000));
  process.exit(1);
}
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.setDefaultTimeout(20000);
const shot = async (name) => {
  await page
    .screenshot({ path: join(shots, `${name}.jpg`), type: 'jpeg', quality: 85, timeout: 8000 })
    .catch((error) => console.log(`    no picture: ${error.message.split('\n')[0]}`));
};
await page
  .getByTestId('first-idea')
  .waitFor()
  .catch(() => {});
await pause(1500);
const words = await page
  .locator('body')
  .innerText()
  .catch(() => '');
say(/Pominis/.test(await page.title()) && words && !/OpenFilm/.test(words), 'the first page, our name only', words.slice(0, 160));
await shot('first');
const lang = await page.evaluate(() => document.documentElement.lang);
say(['en', 'zh-CN', 'ja', 'ko', 'es'].includes(lang), 'the language of this computer until somebody chooses', lang);
// built without an address for newer versions it never looks for one; with one it looks, and in here, without a network, nobody answers
const looks = Boolean(brand.app.updates);
const ask = () =>
  page.evaluate(async () => ({ ...(await window.openfilmNative.hello()), update: await window.openfilmNative.updateState() }));
let native = await ask();
await until(async () => !['idle', 'checking'].includes((native = await ask()).update?.status), 20000);
say(
  native.version === BRAND.version && native.update?.status === (looks ? 'error' : 'off'),
  looks ? 'it says its version and looks for a newer one, which nobody answers in here' : 'it says its version and never looks for another',
  JSON.stringify({ version: native.version, update: native.update?.status, ffmpeg: native.ffmpeg }),
);
let agents = [];
await until(async () => {
  agents = await page.evaluate(() => window.openfilmNative.agents.list());
  return !agents.some((one) => one.status === 'checking');
}, 60000);
say(
  agents.length > 3 && agents.some((one) => one.id === 'openfilm') === Boolean(brand.service),
  'the assistants of this computer are offered, and ours where there is an account for it',
  agents
    .filter((one) => one.status !== 'not-found' && one.status !== 'missing')
    .map((one) => `${one.id} ${one.status}`)
    .join(', '),
);
console.log(
  `    ${log()
    .split('\n')
    .filter((line) => /^launch:/.test(line))
    .join('\n    ')}`,
);
/* the stand-in is Claude Code here; another one of this computer's (found, and signed in to nothing in here) steps back */
const chosen = await page.evaluate(async () => {
  const { agents } = window.openfilmNative;
  for (const one of await agents.list()) if (one.status === 'ready' && one.id !== 'claude') await agents.disconnect(one.id);
  const said = await agents.connect('claude');
  return said?.ok === false ? said : (await agents.list()).find((one) => one.id === 'claude').status;
});
say(
  await until(
    async () => (await page.evaluate(() => window.openfilmNative.agents.list())).find((one) => one.id === 'claude').status === 'ready',
    20000,
  ),
  'an assistant is connected with a press',
  JSON.stringify(chosen),
);
const own = () => page.evaluate(async () => (await window.openfilmNative.agents.list()).find((one) => one.id === 'claude').account?.email);
say((await until(own, 20000)) === 'ada@example.invalid', "with the person's own sign-in", await own());
await page.evaluate(() => localStorage.setItem('pominis.mode', 'steps'));
let story = null;
if (!SHORT) {
  await page.getByTestId('first-idea').click();
  await page.keyboard.type('A piano tuner finds money taped behind the hammer');
  await page.getByTestId('first-go').click();
  story = await until(async () => pages().find((one) => /\/projects\//.test(one.url())), 40000);
}
if (!SHORT && say(story, 'an idea opens a story in a tab of its own')) {
  story.setDefaultTimeout(20000);
  story.on('pageerror', (error) => errors.push(error.message));
  const outline = await story.waitForSelector('[data-testid=outline-go]:not([disabled])', { timeout: 120000 }).catch(() => null);
  say(outline, "the assistant beside it has written the outline with the app's own command");
  await pause(1500);
  await story
    .screenshot({ path: join(shots, 'story.jpg'), type: 'jpeg', quality: 85, timeout: 8000 })
    .catch((error) => console.log(`    no picture: ${error.message.split('\n')[0]}`));
  const tabs = await story.locator('[data-workbench-tabs] [role=tab]').allInnerTexts();
  say(['Story Cut Play', '故事 剪辑 试玩'].includes(tabs.slice(0, 3).join(' ')), 'the three tabs', tabs.join(' '));
  const seen = (name) => story.screenshot({ path: join(shots, `${name}.jpg`), type: 'jpeg', quality: 85, timeout: 8000 }).catch(() => {});
  for (const step of ['outline-go', 'draw-looks', 'draw-sample', 'draw-all']) {
    const there = await story.waitForSelector(`[data-testid=${step}]:not([disabled])`, { timeout: 150000 }).catch(() => null);
    if (!say(there, `step by step: ${step}`)) break;
    await pause(500);
    await there.click();
  }
  say(
    await story.waitForSelector('[data-testid=next][data-kind=done]', { timeout: 400000 }).catch(() => null),
    'the story has its pictures and voices',
    (
      await story
        .getByTestId('next')
        .first()
        .innerText()
        .catch(() => '')
    ).slice(0, 120),
  );
  await pause(1500);
  await seen('board');
  say(
    /keeping the computer awake/.test(log()),
    'the computer stays awake for it, and may sleep afterwards',
    (await until(async () => /the computer may sleep/.test(log()), 20000)) ? '' : 'it does not sleep again',
  );
  await story.locator('[data-workbench-tab=cut]').click();
  say(await until(async () => (await story.locator('[data-block-id]').count()) > 5, 60000), 'Cut has a scene on its time line');
  await pause(2500);
  await seen('cut');
  await story.locator('[data-workbench-tab=play]').click();
  await story
    .getByTestId('play-start')
    .waitFor()
    .catch(() => {});
  await pause(1500);
  await story
    .getByTestId('play-start')
    .click()
    .catch(() => {});
  await pause(4000);
  say((await story.locator('.psp-stage, .psp-root, video, .psp-choice-slot').count()) > 0, 'Play plays it');
  await seen('play');
}
/* ── "New project" inside a project, and the finished story to look at first ── */
if (story) {
  const list = async () => (await page.evaluate(async () => (await (await fetch('/api/projects')).json()).projects)).length;
  const before = await list();
  await story.locator('[data-workbench-tab=story]').click();
  await pause(800);
  await story.keyboard.press('Meta+k');
  await pause(700);
  await story.keyboard.type(lang === 'zh-CN' ? '新建项目' : 'New project');
  await pause(700);
  await story.keyboard.press('Enter');
  const box = story.getByTestId('first-idea');
  say(
    await until(() => box.evaluate((one) => document.activeElement === one), 15000),
    '"New project" inside a project puts the cursor in the box',
  );
  say((await list()) === before, 'and makes no empty one', `${before} projects`);
}
{
  await page
    .getByText(/^(One Light Goes Off|关一盏灯|CHARGE: Your Move|CHARGE · 你来选)$/)
    .first()
    .click();
  const sample = await until(async () => pages().find((one) => /\/projects\//.test(one.url()) && one.url() !== story?.url()), 40000);
  if (say(sample, 'the example on the shelf opens in a tab of its own')) {
    sample.on('pageerror', (error) => errors.push(error.message));
    await sample.locator('[data-workbench-tab=play]').click({ timeout: 40000 });
    await sample
      .getByTestId('play-start')
      .click({ timeout: 40000 })
      .catch(() => {});
    say(
      await until(async () => (await sample.locator('.psp-stage .psp-picture, .psp-stage video').count()) > 0, 20000),
      'and plays with its pictures',
    );
    await sample.screenshot({ path: join(shots, 'sample.jpg'), type: 'jpeg', quality: 85, timeout: 8000 }).catch(() => {});
  }
}
const folder = join(home, 'Movies', BRAND.app.folder, 'Projects');
say(existsSync(folder) && readdirSync(folder).length > 0, 'projects lie in a folder of our own', folder.slice(home.length));
if (bad) console.log(log().split('\n').slice(-25).join('\n').slice(-2500));
say(
  existsSync(join(home, BRAND.app.home, 'run.json')) && !existsSync(join(home, '.openfilm')) && !existsSync(join(home, 'Movies/OpenFilm')),
  "settings, too, and OpenFilm's folders are not touched",
  readdirSync(home).join(' '),
);
const asks = [...new Set([...log().matchAll(/not called: (\S+)/g)].map((m) => m[1]))];
console.log(`    wished for at OpenFilm's servers and not let out: ${asks.join(' ') || 'nothing'}`);
say(!errors.length, 'no error in the page', errors.join(' | '));
const unseen = readFileSync(join(shots, 'app.log'), 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('unseen:'));
console.log(`    kept to itself: ${[...new Set(unseen)].join(' / ') || 'nothing'}`);
await browser.close();
console.log(bad ? `${bad} BAD` : 'all as it should be');
process.exit(bad ? 1 : 0);
