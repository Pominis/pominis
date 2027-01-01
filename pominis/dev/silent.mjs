/** For silent.sh: `node silent.mjs <the Studio's log> <what was heard>`. A line for each thing looked at, "ok" or "BAD". */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const [log, heardIn] = process.argv.slice(2);
const store = join(root, 'node_modules/.pnpm');
const { chromium } = createRequire(import.meta.url)(
  join(
    store,
    readdirSync(store).find((one) => one.startsWith('playwright-core@')),
    'node_modules/playwright-core',
  ),
);
/** A browser Playwright keeps, else the Chrome of this computer. */
const kept = [process.env.POMINIS_ALSO && join(process.env.POMINIS_ALSO, 'browsers'), join(root, '.dev/box/browsers')]
  .filter((one) => one && existsSync(one))
  .flatMap((folder) => readdirSync(folder, { recursive: true }).map((name) => join(folder, name)))
  .find((name) => /(?:chrome-headless-shell|\/Chromium)$/.test(name));
const args = ['--mute-audio', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch(kept ? { executablePath: kept, args } : { channel: 'chrome', headless: true, args });
let bad = 0;
const say = (good, what, more = '') => {
  if (!good) bad += 1;
  console.log(`${good ? 'ok ' : 'BAD'} ${what}${good || !more ? '' : `: ${more}`}`);
};
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 810 } });
const HERE = /^(?:https?|wss?):\/\/(?:127\.0\.0\.1|localhost)(?::|\/|$)|^(?:data|blob|about|chrome):/;
const asked = [];
context.on('request', (one) => HERE.test(one.url()) || asked.push(`${one.method()} ${one.url()}`));
const page = await context.newPage();
page.setDefaultTimeout(20_000);
page.on('websocket', (one) => HERE.test(one.url()) || asked.push(`socket ${one.url()}`));
/** What the page asked its own Studio for that may lead out: the free library. */
const wanted = [];
context.on(
  'request',
  (one) =>
    /\/api\/(?:library(?:\?|\/(?:file|fetch|pages|packs))|get\/)/.test(one.url()) &&
    wanted.push(`the page: ${one.method()} ${one.url().replace(/^\w+:\/\/[^/]+/, '')}`),
);
const heard = () => [...asked, ...readFileSync(heardIn, 'utf8').split('\n').filter(Boolean)];
const quiet = (what) => {
  const now = heard();
  say(!now.length, `${what}: nobody is asked`, `\n      ${[...new Set([...now, ...wanted])].slice(0, 12).join('\n      ')}`);
};
const pause = (ms) => page.waitForTimeout(ms);
const words = () => page.locator('body').innerText();
try {
  await pause(3000);
  quiet('the start');
  await page.goto(/http:\S+open\?ticket=\S+/.exec(readFileSync(log, 'utf8'))[0]);
  await page.locator('[data-testid=first-idea]').waitFor();
  await pause(8000);
  quiet('the first page');
  for (const name of ['Assets', 'Plugins', 'Home']) {
    const place = { name, exact: true };
    await page.getByRole('button', place).or(page.getByRole('link', place)).filter({ visible: true }).first().click();
    await pause(3000);
    quiet(name);
    if (name === 'Assets') await page.keyboard.press('Escape'); // a window over the page
  }
  await page.getByText('One Light Goes Off', { exact: true }).first().click();
  await page.waitForURL(/view=story/);
  await pause(8000);
  quiet('the board of the example');
  await page.getByText('Play', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Start watching' }).click();
  await pause(5000);
  quiet('the player');
  await page.goto(new URL('/', page.url()).href);
  await page.locator('[data-testid=first-idea]').waitFor();
  await pause(12_000);
  quiet('home again, and a while');

  /* and what needs somebody, when somebody asks */
  const offer = page.locator('[data-testid=community-offer]');
  if (process.platform !== 'darwin')
    say(true, 'what needs somebody is not pressed here: only the sandbox of a Mac has no way out, and somebody would answer');
  else if (await offer.count()) {
    await offer.getByRole('button').click();
    await offer.getByText('cannot be reached right now').waitFor();
    say(true, 'the community, asked for: that nobody answers is said in words');
    await page.locator('[data-testid=sign-in], [data-testid=first-sign-in]').first().click();
    await page.locator('.pmb-away, .pmh-wrong').first().waitFor();
    say(/cannot be reached right now/.test(await words()), 'signing in: the same');
    const hosts = new Set(
      heard().map((one) =>
        one
          .split('\t')[0]
          .replace(/^the name /, '')
          .replace(/:\d+$/, ''),
      ),
    );
    say(hosts.size === 1, `asked for all this time: ${[...hosts].join(', ')}, and nobody else`);
    await page.locator('[data-testid=first-idea]').fill('It goes on');
    say(true, 'and the first page takes one’s words as before');
  } else say(true, 'this Studio was built without a community: there is nothing to press');
} catch (error) {
  const shown = join(root, '.dev/box/tmp/silent.png');
  await page.screenshot({ path: shown }).catch(() => {});
  say(false, 'the walk', `${error.message.split('\n')[0]} (${shown})`);
}
await browser.close();
process.exit(bad ? 1 : 0);
