/**
 * The player in a real browser, as a viewer and as somebody with a page of their own have it:
 *
 *     KIT_BROWSER=chrome node --test test/page.test.mjs        (or firefox, webkit)
 *
 * It drives the browser on this computer with playwright-core, which is no part of the kit (`npm install playwright-core`), without a window and without a
 * sound. Without KIT_BROWSER nothing of this runs.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, createReadStream, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { take } from '../where.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '..');
const which = process.env.KIT_BROWSER;
const HOW = {
  chrome: ['chromium', { channel: 'chrome', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] }],
  firefox: ['firefox', { channel: 'moz-firefox', firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 0 } }],
  webkit: ['webkit', {}],
};
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.vtt': 'text/vtt',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4',
};
/** A web space with this folder on it, as any of them answers. */
const serve = (folder) =>
  new Promise((done) => {
    const server = createServer((req, res) => {
      let path = join(folder, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
      const facts = (at) => statSync(at, { throwIfNoEntry: false });
      if (facts(path)?.isDirectory()) path = join(path, 'index.html');
      const size = facts(path)?.size;
      if (size === undefined) return res.writeHead(404).end();
      const [, a, b] = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '') ?? [];
      const [from, to] = [Number(a ?? 0), b ? Math.min(Number(b), size - 1) : size - 1];
      res.writeHead(a ? 206 : 200, {
        'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
        'accept-ranges': 'bytes',
        'content-length': to - from + 1,
        ...(a && { 'content-range': `bytes ${from}-${to}/${size}` }),
      });
      createReadStream(path, { start: from, end: to })
        .on('error', () => res.destroy())
        .pipe(res);
    });
    server.listen(0, '127.0.0.1', () =>
      done({ address: `http://127.0.0.1:${server.address().port}`, close: () => (server.closeAllConnections(), server.close()) }),
    );
  });

const skip = !HOW[which] && 'KIT_BROWSER=chrome, firefox or webkit runs it';
let browser;
let site;
let work;
before(async () => {
  if (skip) return;
  work = mkdtempSync(join(tmpdir(), 'page-'));
  const [name, how] = HOW[which];
  browser = await take('playwright-core')[name].launch({ headless: true, ...how });
  site = await serve(kit);
});
after(async () => {
  await browser?.close();
  site?.close();
  if (work) rmSync(work, { recursive: true, force: true });
});

const LAMP = 'player/?story=../examples/harbour/1/story.json';
const OPEN = '.psp-choice[data-state=open] .psp-option';
/** A visit: { page, asked, wrong }: every address that was asked for, and every error of the page. `there`: what is waited for. */
async function visit(address, more = {}, there = '.pw-start') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', ...more });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const [asked, wrong] = [[], []];
  page.on('request', (one) => asked.push(one.url()));
  page.on('pageerror', (one) => wrong.push(String(one)));
  await page.goto(/^\w+:/.test(address) ? address : `${site.address}/${address}`);
  await page.locator(there).first().waitFor();
  return { page, asked, wrong, end: () => context.close() };
}
/** On through the lines until something is asked. */
async function on(page) {
  for (let n = 0; n < 40 && !(await page.locator(OPEN).count()); n += 1) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
  }
  await page.locator(OPEN).first().waitFor();
  await page.waitForTimeout(450); // a choice ignores the first moment
}
const answer = (page, words) => page.locator(OPEN).filter({ hasText: words }).click();
const film = (page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll('.psp-media video')]
        .map((one) => ({ at: one.currentTime, runs: !one.paused, rate: one.playbackRate, name: one.src.split('/').at(-1) }))
        .find((one) => one.runs) ?? null,
  );
/** To the clip of the first episode, whose choice opens over its end. */
async function toTheFog(page) {
  await page.locator('.pw-start').click();
  await on(page);
  await answer(page, 'Go up');
  await on(page);
  await answer(page, 'The matches');
  await on(page);
  await answer(page, 'Shield');
  await page.waitForFunction(() => [...document.querySelectorAll('.psp-media video')].some((one) => one.currentTime > 0.2));
}

test(
  'from the cover to the ending and into the next episode, which knows how this one ended; nothing leaves the page',
  { skip },
  async () => {
    const { page, asked, wrong, end } = await visit(`${LAMP}&next=../examples/harbour/2/story.json`);
    assert.match(await page.locator('.pw-cover').innerText(), /The Harbour[^]*The Lamp[^]*By Pominis/);
    await page.locator('.pw-start').click();
    assert.match(await page.locator('.psp-line-text').innerText(), /An hour before midnight/);
    await on(page);
    assert.equal(await page.locator('.psp-option[data-locked=true]').count(), 1, 'one of them is locked, and says why');
    await answer(page, 'Ask who');
    await page.locator('.psp-notice').filter({ hasText: 'He will remember that' }).waitFor();
    await on(page);
    assert.equal(await page.locator(OPEN).count(), 2, 'what was asked is not asked twice');
    await answer(page, 'Go up');
    await on(page);
    const spots = await page.locator('.psp-option[data-place]').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().x));
    assert.equal(spots.length, 2, 'the options stand on the picture');
    await answer(page, 'The matches');
    await on(page);
    await answer(page, 'Shield');
    await page.waitForFunction(() => [...document.querySelectorAll('.psp-media video')].some((one) => one.currentTime > 1.5));
    await page.locator('.psp-caption').filter({ hasText: 'Hello?' }).waitFor();
    await page.locator(OPEN).first().waitFor();
    await page.waitForTimeout(450);
    assert.ok(await film(page), 'the clip plays on under the question');
    await answer(page, 'to the right');
    await page.locator('.pw-end').waitFor();
    assert.match(await page.locator('.pw-end').innerText(), /To be continued[^]*He is home[^]*You asked for his name/i);
    await page.locator('.pw-end a', { hasText: 'Next episode' }).click();
    await page.locator('.pw-start').click();
    assert.match(await page.locator('.psp-line-text').innerText(), /Two boats at the quay/);
    await on(page);
    assert.equal(await page.locator('.psp-option[data-locked=true]').count(), 0, 'he trusts one enough');
    assert.deepEqual(
      asked.filter((one) => !one.startsWith(site.address) && !/^(data|blob):/.test(one)),
      [],
    );
    assert.deepEqual(wrong, []);
    await end();
  },
);
test('by the keyboard alone: begin, read, choose, stand still, faster; and a screen reader hears what is asked', { skip }, async () => {
  const { page, end } = await visit(LAMP, { viewport: { width: 1280, height: 720 } });
  await page.keyboard.press('Enter');
  await page.locator('.psp-line-text').waitFor();
  assert.equal(await page.locator('.psp-line-text').getAttribute('aria-live'), 'polite');
  await on(page);
  assert.equal(await page.locator('[role=slider] :is(button, a, input)').count(), 0, 'what lies in a slider nobody hears of');
  const group = page.getByRole('group', { name: 'Your choice' });
  assert.ok(await group.getByRole('button', { name: /Go up to the lamp/ }).count());
  await page.keyboard.press('ArrowUp');
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Go up/);
  await page.keyboard.press('Enter');
  await on(page);
  await page.keyboard.press('1');
  await on(page);
  await page.keyboard.press('1');
  await page.waitForFunction(() => [...document.querySelectorAll('.psp-media video')].some((one) => one.currentTime > 0.2));
  await page.keyboard.press('Shift+>');
  assert.equal((await film(page)).rate, 1.25);
  await page.keyboard.press('k');
  await page.waitForTimeout(200);
  assert.equal(await film(page), null);
  await page.locator('.pw-cc:not(.pw-map)').focus(); // whoever has just turned the captions on
  await page.keyboard.press('k');
  await page.waitForTimeout(400);
  assert.equal((await film(page))?.rate, 1.25, "the keys are the player's wherever the focus is");
  await end();
});
test('whoever does nothing: time takes the answer that is marked, or the path for being too late', { skip }, async () => {
  const { page, end } = await visit(LAMP);
  await page.locator('.pw-start').click();
  await on(page);
  await answer(page, 'Go up');
  await on(page);
  await answer(page, 'The matches');
  await on(page);
  await page.locator('.psp-card, .psp-line-text').filter({ hasText: 'By the time the third match burns' }).waitFor({ timeout: 6000 });
  await page.waitForTimeout(800); // right after an answer a tap is taken for part of it
  await page.keyboard.press('Space');
  await page.locator('.pw-end').waitFor({ timeout: 20_000 });
  assert.match(await page.locator('.pw-end').innerText(), /A light, far out/);
  await end();
});
test('a path that breaks off leads back to the choice; what was seen is on the map, and another day goes on there', { skip }, async () => {
  const { page, end } = await visit(LAMP);
  await page.locator('.pw-start').click();
  await on(page);
  await answer(page, 'Go up');
  await on(page);
  await answer(page, 'The oil');
  await page.locator('.pw-end').waitFor();
  assert.match(await page.locator('.pw-end').innerText(), /^Dead end/i);
  await page.locator('.pw-end-actions button', { hasText: 'Story map' }).click();
  await page.getByText('The lamp room').first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.pw-end-actions button').first().click();
  await on(page);
  await page.reload();
  await page.locator('.pw-start', { hasText: 'Continue' }).click();
  await on(page);
  assert.equal(await page.locator(OPEN).filter({ hasText: 'The matches' }).count(), 1);
  await end();
});
test(
  'a clip that does not come is said and asked for again, by itself when the network is back; pictures and sounds that lack stop nobody',
  { skip },
  async () => {
    const { page, wrong, end } = await visit(LAMP);
    const context = page.context();
    await context.route(/fog\.mp4/, (route) => route.abort());
    await context.route(/\.(jpg|m4a)$/, (route) => route.fulfill({ status: 404, body: '' }));
    await page.locator('.pw-start').click();
    await on(page);
    await answer(page, 'Go up');
    await on(page);
    await answer(page, 'The matches');
    await on(page);
    await answer(page, 'Shield');
    await page.locator('.psp-error-load').waitFor();
    await context.unroute(/fog\.mp4/);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForFunction(() => [...document.querySelectorAll('.psp-media video')].some((one) => one.currentTime > 0.2));
    assert.deepEqual(wrong, []);
    await end();
  },
);
test('a page nobody looks at stands still, and goes on where it was', { skip }, async () => {
  const { page, end } = await visit(LAMP);
  await toTheFog(page);
  const turn = (state) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await turn('hidden');
  await page.waitForTimeout(300);
  assert.equal(await film(page), null);
  await turn('visible');
  await page.locator('.psp-center').click();
  await page.waitForTimeout(500);
  assert.ok((await film(page)).at > 0.2);
  await end();
});
test("on a stranger's page: one line shows it, and the page hears what the viewer does", { skip }, async () => {
  const stranger = join(work, 'site');
  cpSync(join(kit, 'examples/the-door'), join(work, 'mine'), { recursive: true }); // `pack` writes a storyId into it
  execFileSync(process.execPath, [join(kit, 'kit.mjs'), 'pack', join(work, 'mine'), join(stranger, 'door')], { stdio: 'pipe' });
  const [line] = /<iframe src="door\/".*<\/iframe>/.exec(readFileSync(join(kit, 'GUIDE.md'), 'utf8'));
  writeFileSync(
    join(stranger, 'index.html'),
    `<!doctype html><title>Mine</title>${line}<script>heard=[];const frame=document.querySelector("iframe");addEventListener("message",(event)=>{if(event.source===frame.contentWindow&&event.data?.format==="interactive-story")heard.push(event.data)})</script>`,
  );
  const mine = await serve(stranger);
  const context = await browser.newContext({ viewport: { width: 800, height: 700 }, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(mine.address);
  const frame = page.frameLocator('iframe');
  await frame.locator('.pw-start').click();
  await frame.locator('.psp-card button', { hasText: 'Continue' }).click();
  await page.waitForTimeout(500);
  await frame.locator(OPEN).filter({ hasText: 'Light the lamp first' }).click();
  await frame.locator('.psp-card button', { hasText: 'Continue' }).click();
  await frame.locator('.pw-end').waitFor();
  const heard = await page.evaluate(() => heard.map((one) => [one.name, one.id ?? one.option ?? one.ending ?? '', one.formatVersion]));
  assert.deepEqual([heard[0][0], heard.at(-1)[0], ...new Set(heard.map((one) => one[2]))], ['ready', 'end', 1]);
  assert.ok(heard.some(([name]) => name === 'choice') && heard.some(([name]) => name === 'pick'));
  await context.close();
  mine.close();
});
test('round and round in a story of clips: however many questions were answered, the page keeps a handful of films', { skip }, async () => {
  const option = (id, to) => ({ id, label: id, to });
  const nodes = {
    s1: { kind: 'scene', next: 'c1' },
    c1: { kind: 'choice', timer: 9, default: 'on', options: [option('on', 'c2'), option('end', 'e1')] },
    c2: { kind: 'choice', options: [option('again', 's1'), option('end', 'e1')] },
    e1: { kind: 'ending', title: 'End' },
  };
  const story = {
    format: 'interactive-story',
    formatVersion: 1,
    storyId: 'round1',
    episode: { title: 'Round', aspect: '9:16' },
    languages: { default: 'en' },
    start: 's1',
    nodes,
  };
  const { page, wrong, end } = await visit(LAMP);
  const at = (path) => (url) => url.pathname.endsWith(path); // the address of the page names the story, too
  await page.route(at('/round/story.json'), (route) =>
    route.fulfill({ json: { ...story, clips: { s1: { file: 'clips/fog.mp4', seconds: 9 } } } }),
  );
  await page.route(at('/round/clips/fog.mp4'), (route) =>
    route.fulfill({ path: join(kit, 'examples/harbour/1/clips/fog.mp4'), contentType: 'video/mp4' }),
  );
  await page.goto(`${site.address}/player/?story=../examples/round/story.json`);
  await page.locator('.pw-start').click();
  for (let n = 0; n < 24; n += 1) {
    await page
      .locator(OPEN)
      .filter({ hasText: n % 2 ? 'again' : 'on' })
      .waitFor();
    await page.waitForTimeout(700);
    await page.mouse.move(100 + n, 600); // the bar is looked at
    await page.locator(OPEN).first().click();
  }
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.psp-dot:not([data-comes])').count(), 24);
  const films = await page.evaluate(() => document.querySelectorAll('video').length);
  assert.ok(films < 20, `${films} films in the page`);
  assert.ok(await film(page), 'and it plays on');
  assert.deepEqual(wrong, []);
  await end();
});
test('on a phone, upright and on its side: nothing is wider than the page, and every answer is as high as a finger', { skip }, async () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    const { page, end } = await visit(LAMP, { viewport, hasTouch: true, ...(which !== 'firefox' && { isMobile: true }) });
    await page.locator('.pw-start').tap();
    await on(page);
    const small = await page
      .locator('.psp-option')
      .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().height)).filter((height) => height < 44));
    assert.deepEqual(small, [], JSON.stringify(viewport));
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
    );
    await end();
  }
});
test('whoever wants less motion sees pictures that stand', { skip }, async (t) => {
  const { page, end } = await visit(LAMP, { reducedMotion: 'reduce' });
  if (!(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)))
    return end().then(() => t.skip('this browser cannot be asked for less motion from outside'));
  await page.locator('.pw-start').click();
  await page.waitForTimeout(900);
  const moves = () => page.evaluate(() => [...document.querySelectorAll('.psp-stage img')].map((one) => getComputedStyle(one).transform));
  const first = await moves();
  assert.ok(first.length);
  await page.waitForTimeout(900);
  assert.deepEqual(await moves(), first);
  await end();
});
test('words that look like code are words, on the page and in a page that is one file', { skip }, async () => {
  const wild = '</script><img src=x onerror="hacked=1"><!-- \u2028 ${`${1}`}';
  const story = {
    ...{
      format: 'interactive-story',
      formatVersion: 1,
      storyId: 'wild1',
      episode: { title: wild, aspect: '9:16', synopsis: wild },
      languages: { default: 'en' },
      start: 's1',
    },
    nodes: {
      s1: { kind: 'scene', title: wild, text: wild, next: 'c1' },
      c1: { kind: 'choice', prompt: wild, options: [{ id: 'a', label: wild, to: 'e1' }] },
      e1: { kind: 'ending', title: wild, summary: wild },
    },
    credits: { author: wild, sources: [{ name: wild, url: 'javascript:hacked=1' }] },
  };
  writeFileSync(join(work, 'wild.json'), JSON.stringify(story));
  execFileSync(process.execPath, [join(kit, 'kit.mjs'), 'pack', join(work, 'wild.json'), join(work, 'wild.html')], { stdio: 'pipe' });
  const { page, wrong, end } = await visit(pathToFileURL(join(work, 'wild.html')).href);
  assert.match(await page.locator('.pw-cover').innerText(), /<\/script><img src=x/);
  await page.locator('.pw-start').click();
  await page.locator('.psp-card button').last().click();
  await page.locator(OPEN).first().waitFor();
  await page.waitForTimeout(450);
  await page.locator(OPEN).first().click();
  await page.locator('.pw-end').waitFor();
  assert.equal(
    await page.evaluate(() => ('hacked' in window ? 1 : 0) + document.querySelectorAll('[onerror], a[href^="javascript"]').length),
    0,
  );
  assert.deepEqual(wrong, []);
  await end();
});
test(
  'try.html from a disk: a story is written, checked and played, a slip is named with its line, and the page it saves is one the kit reads',
  { skip },
  async () => {
    const { page, wrong, asked, end } = await visit(pathToFileURL(join(kit, 'try.html')).href, {}, '#says p');
    const cover = page.frameLocator('#player').locator('.pw-cover');
    await cover.getByText('Three slow knocks').waitFor();
    const change = (from, to) =>
      page.locator('#story').evaluate(
        (box, [a, b]) => {
          box.value = box.value.replace(a, b);
          box.dispatchEvent(new Event('input'));
        },
        [from, to],
      );
    await change('"next": "ask"', '"next": "aks"');
    await page.locator('#says button', { hasText: /line 12.*Did you mean “ask”/s }).click();
    assert.match(await page.evaluate(() => document.getSelection().toString() || document.activeElement.value), /"next": "aks"/);
    assert.equal(await page.locator('#page').isDisabled(), true, 'what cannot be played is not saved as a page');
    await change('"next": "aks"', '"next": "ask"');
    await change('Three slow knocks, long', 'Four </script> knocks, long');
    await cover.getByText('Four </script> knocks').waitFor();
    const [saved] = await Promise.all([page.waitForEvent('download'), page.locator('#page').click()]);
    await saved.saveAs(join(work, 'saved.html'));
    const said = execFileSync(process.execPath, [join(kit, 'kit.mjs'), 'check', join(work, 'saved.html')], { encoding: 'utf8' });
    assert.match(said, /The door: 3 scenes[^]*reaches an ending\./);
    assert.deepEqual(
      asked.filter((one) => !/^(file|data|blob|about):/.test(one)),
      [],
    );
    assert.deepEqual(wrong, []);
    await end();
  },
);
test('from a disk, by a double click: a series in one folder, without any server', { skip }, async () => {
  const folder = join(work, 'harbour');
  execFileSync(
    process.execPath,
    [join(kit, 'kit.mjs'), 'pack', ...['1', '2'].map((one) => join(kit, 'examples/harbour', one)), '--out', folder],
    { stdio: 'pipe' },
  );
  const { page, wrong, asked, end } = await visit(pathToFileURL(join(folder, 'index.html')).href);
  await toTheFog(page);
  await page.locator('.pw-end').waitFor({ timeout: 25_000 });
  await page.locator('.pw-end a', { hasText: 'Next episode' }).click();
  await page.waitForURL(/episode-2\/index\.html/);
  await page.locator('.pw-start').click();
  await page.locator('.psp-card, .psp-line-text').first().waitFor();
  assert.deepEqual(
    asked.filter((one) => !/^(file|data|blob):/.test(one)),
    [],
  );
  assert.deepEqual(wrong, []);
  await end();
});
