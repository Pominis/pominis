/** The walk of pominis/dev/walk.sh (it starts everything this needs). Every line it prints is something a person would notice. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detours } from './detours.mjs';
import { CUT_DETOURS, cutDetours } from './detours-cut.mjs';
import { FILM_DETOURS, filmDetours } from './detours-film.mjs';
import { UNDO_DETOURS, undoDetours } from './detours-undo.mjs';
import { FIRST_DETOURS, firstDetours } from './detours-first.mjs';
import { onwardDetours } from './detours-onward.mjs';
import { MORE_DETOURS, moreDetours } from './detours-more.mjs';
import { EYE_DETOURS, eyeDetours } from './detours-eye.mjs';
import { UPDATE_DETOURS, updateDetours } from './detours-update.mjs';
import { BRAND } from '../brand.mjs';
import { NEWS } from '../news.mjs';
import { readsIn, storyIn, tongueDetours, TONGUES } from './detours-tongue.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.OPENFILM_STUDIO_PORT);
const origin = `http://127.0.0.1:${PORT}`;
const service = `http://127.0.0.1:${process.env.POMINIS_STAND_IN ?? PORT + 20}`;
const other = TONGUES.find((one) => process.argv.includes(one)); // Japanese, Korean or Spanish: `steps`, `auto` and `tongue`
const zh = !other && !process.argv.includes('en');
const tongue = other ?? (zh ? 'zh' : 'en');
const PARTS = [
  'steps',
  'auto',
  'first',
  'second',
  'doors',
  'outline',
  'speak',
  'plugin',
  'typed',
  'board',
  'places',
  'cut',
  'play',
  'share',
  'home',
  'export',
  'words',
  'rescue',
  'windows',
  ...CUT_DETOURS,
  ...FILM_DETOURS,
  ...MORE_DETOURS,
  ...UNDO_DETOURS,
  ...FIRST_DETOURS,
  ...EYE_DETOURS,
  ...UPDATE_DETOURS,
];
const ALONE = ['key', 'tongue', 'onward'];
/* only when they are named: `key` and `onward` in a Studio of its own (walk.sh) */ const asked = process.argv
  .slice(2)
  .filter((one) => [...PARTS, ...ALONE].includes(one));
const parts = asked.length ? asked : PARTS;
const { chromium } = createRequire(join(root, 'apps/desktop/package.json'))('playwright-core');
const shells = process.env.PLAYWRIGHT_BROWSERS_PATH;
const shell = readdirSync(shells)
  .filter((one) => one.startsWith('chromium_headless_shell-'))
  .sort()
  .at(-1);
const inside = join(
  shells,
  shell,
  readdirSync(join(shells, shell)).find((one) => one.startsWith('chrome-headless-shell-')),
  'chrome-headless-shell',
);
const browser = await chromium.launch({
  executablePath: inside,
  args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({
  viewport: zh ? { width: 1440, height: 900 } : { width: 1280, height: 720 },
  colorScheme: 'dark',
  locale: { zh: 'zh-CN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', es: 'es-ES' }[tongue],
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
await page.addInitScript(() => {
  window.walkHeard = new Set();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...given) {
    window.walkHeard.add(this.currentSrc || this.src);
    return play.apply(this, given);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...given) {
    window.walkHeard.add(this.buffer?.length);
    return start.apply(this, given);
  };
});
/** What a page asks for by itself, and a browser has not got (for a Studio that does not say so itself). */ const QUIET =
  /^desktop:(conversations:(switching|publish)|windows:(title|list)|theme|language|zoom|take-link|update-(state|check)|capture|browser:(state|place)|agents:(usage|model-refresh|report)|pick-files|tabs:(list|report|retitle))$/;
const errors = [];
let walking = ''; // the part, so that an error of the page says when it came
/** OpenFilm's player says so in a frame nobody sees when a film is written while it reads it, and is loaded again. */
const PASSING = /^film\.html:1: a film runs no script/;
page.on('pageerror', (e) => {
  const said = `${walking} at ${page.url().replace(origin, '')}: ${String(e.message).slice(0, 200)}`;
  if (PASSING.test(e.message)) console.log(`    passing: ${said}`);
  else errors.push(said);
});
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const t0 = Date.now();
let bad = 0;
let n = 0;
const say = (ok, what, more = '') => {
  if (!ok) bad += 1;
  console.log(
    `${ok ? 'ok ' : 'BAD'} ${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s  ${what}${
      more === '' ? '' : `: ${String(more).replace(/\s+/g, ' ').slice(0, 220)}`
    }`,
  );
  return ok;
};
/** In one of the three every picture is read, too (detours-tongue.mjs). */
const read = async (name) => {
  const at_ = project();
  const { projects = [] } = await get('/api/projects');
  const folder = join(projects.find((one) => one.id === at_)?.path ?? root, 'story');
  // what is the story's own: its plan, its people, its words
  const plans = existsSync(folder)
    ? readdirSync(folder)
        .filter((one) => one.endsWith('.json'))
        .map((one) => readFileSync(join(folder, one), 'utf8'))
    : [];
  const known = `${plans.join(' ').replaceAll('\\n', ' ')} ${JSON.stringify([storyIn(tongue), projects.map((one) => one.name), IDEA])}`;
  const { cut, strange } = await readsIn(page, tongue, known);
  if (cut.length || other) say(!cut.length || !other, `${name}: no sign is cut off`, cut.join(' ; '));
  if (strange.length) console.log(`    ${name}: in another language: ${strange.join(' ; ').slice(0, 900)}`);
};
const pathOf = (name) => join(root, '.dev/walk', `${tongue}-${String((n += 1)).padStart(2, '0')}-${name}.jpg`);
const shot = async (name) => {
  await page.screenshot({ path: pathOf(name), type: 'jpeg', quality: 80 }).catch(() => {});
  if (other || walking === 'tongue')
    await read(name).catch((e) => console.log(`    ${name} was not read: ${String(e.message).slice(0, 120)}`));
};
const id = (name) => page.locator(`[data-testid=${name}]`);
const words = async (what) =>
  (
    await what
      .first()
      .innerText({ timeout: 1500 })
      .catch(() => '')
  ).replace(/\n+/g, ' | ');
const get = async (path) => {
  const said = await page.evaluate(async (p) => (await fetch(p)).json(), path);
  if (said?.story?.x?.studio) said.story.studio = said.story.x.studio;
  return said;
};
let at = null;
const project = () => {
  const now = /projects\/([^/?]+)/.exec(page.url())?.[1];
  if (now && page.url().includes('view=story')) at = now;
  return at ?? now;
};
/* in Cut the address names the scene's own time line */ const story = async () =>
  (await get(`/api/plugins/story/projects/${project()}/story`)).story;
/** What a card is called where one points at it: by its name, in the story's own language. */
const calledIn = ({ nodes, languages }, node) => {
  const { title, prompt } = nodes[node];
  const name = title || prompt;
  return typeof name === 'string' ? name : name?.[languages.default] ?? '';
};
const until = async (test, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(250)) {
    const now = await test().catch(() => null);
    if (now) return now;
  }
  return null;
};
const settle = async (mode) => {
  await page.evaluate(
    ([l, m]) => {
      localStorage.setItem('openfilm.language', l);
      localStorage.setItem('pominis.mode', m);
    },
    [zh ? 'zh-CN' : tongue, mode],
  );
  await page.goto(origin);
  await id('first-idea').waitFor();
  await pause(800);
};
const tab = async (name) => {
  await page.locator(`[data-workbench-tab=${name}]`).click();
  await pause(1200);
};
/* the longer story of the two, a visual novel, has everything that is walked through here; a series that is filmed: detours-first.mjs `kind` */
const IDEA = other
  ? {
      ja: 'ビジュアルノベル：結婚式の十分前、知らない人から手紙を渡された',
      ko: '비주얼 노벨: 결혼식 10분 전, 누군가 내게 편지를 건넸다',
      es: 'Una novela visual: diez minutos antes de la boda, alguien me da una carta',
    }[other]
  : zh
  ? '一部视觉小说：婚礼前十分钟，有人塞给我一封信'
  : 'A visual novel: a piano tuner finds money taped behind the hammer';

/** A project with this story in it. */
async function made(name, text) {
  const { project: one } = await page.evaluate(
    async (n) =>
      (
        await fetch('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n }) })
      ).json(),
    name,
  );
  mkdirSync(join(one.path, 'story/episode'), { recursive: true });
  writeFileSync(join(one.path, 'story/episode/manifest.json'), text);
  return one.id;
}
/** What came from the free library: it lies in the story, its maker is named, and another of it is one press. */
async function sounds() {
  const heard = async () => Object.values((await story()).studio.clips).flatMap((clip) => clip.sounds ?? []);
  const list = await heard();
  say(
    list.some((one) => one.loop) && list.some((one) => !one.loop),
    'sounds: places and noises lie in the story, nobody was asked',
    list.length,
  );
  if (!say(await id('pieces-open').count(), 'sounds: the card leads to the list')) return;
  await id('pieces-open').click();
  await id('sound-list').waitFor();
  const made = await page.locator('[data-piece][data-state=made]').count();
  say(made >= 4, 'sounds: each has a name and whose it is', await words(page.locator('[data-piece][data-state=made]')));
  await shot('sounds');
  const other = page.locator('[data-testid^=piece-other-]').first();
  const was = await other.innerText();
  await other.click();
  const now = await until(async () => {
    const text = await other.innerText();
    return text !== was && text;
  }, 15000);
  say(now, 'sounds: another one is a press', `${was} > ${now}`);
  await id('face-close').click();
}
const WALKS = {
  async steps() {
    await settle('steps');
    const all = await page.locator('body').innerText();
    say((await page.title()) === 'Pominis Studio' && !/OpenFilm/.test(all), 'first page, our name only', await page.title());
    await shot('first');
    await id('first-idea').click();
    await page.keyboard.type(IDEA);
    await id('first-go').click();
    for (const [what, sign] of [
      ['outline-go', 'the outline stands, the assistant waits for a yes'],
      ['draw-looks', 'the story is written, the people are offered with their price'],
      ['draw-sample', 'the people are there, the first scene is offered'],
      ['draw-all', 'the first scene is there, the rest is offered'],
    ]) {
      const there = await page.waitForSelector(`[data-testid=${what}]:not([disabled])`, { timeout: 120000 }).catch(() => null);
      await pause(700);
      await shot(what);
      if (!say(there, `step by step: ${sign}`, await words(id('next')))) return;
      await there.click();
    }
    say(
      await page.waitForSelector('[data-testid=next][data-kind=done]', { timeout: 150000 }).catch(() => null),
      'step by step: everything is made',
      await words(id('next')),
    );
    await pause(1000);
    await shot('all');
    await sounds();
  },
  async auto() {
    await settle('auto');
    await id('first-idea').click();
    await page.keyboard.type(IDEA);
    await id('first-go').click();
    const seen = [];
    const done = await until(async () => {
      const now = (await words(id('auto'))).split(' | ')[0];
      if (now && now !== seen.at(-1)) {
        seen.push(now);
        if (seen.length < 9) await shot('auto');
      }
      return !(await id('auto').count()) && (await page.locator('[data-testid=next][data-kind=done]').count());
    }, 200000);
    say(seen.length > 2, 'handed over: the card says where it is', seen.join(' > '));
    say(done, 'handed over: everything is made without a press', await words(id('next')));
    // what was opened stands in the turn's log; two were drawn once more since, and those it has not seen again
    const { path: at } = (await get('/api/projects')).projects.find((one) => page.url().includes(one.id));
    const scenes = Object.values(JSON.parse(readFileSync(join(at, 'story/story.json'), 'utf8')).nodes).filter(
      (one) => one.kind === 'scene',
    );
    const had = Object.keys(JSON.parse(readFileSync(join(at, '.openfilm/story-mode.json'), 'utf8')).looked.scenes ?? {}).length;
    say(had === scenes.length, 'handed over: every scene was opened', `${had} of ${scenes.length}`);
    if (!other) say(/AI 检查|AI check/.test(await words(id('next'))), 'handed over: the card offers to look at what it has not seen');
    await shot('auto-end');
    // the answer points at the first scene: the link is one, and shows it
    const link = page.getByText(zh ? '从头看' : 'play it', { exact: true }).last();
    say(
      (await link.count()) &&
        !(await page
          .locator('[role=alert]')
          .filter({ hasText: /无法读取|not in this project|不在/ })
          .count()),
      'handed over: what the answer points at is a link that opens',
    );
  },
  async board() {
    await tab('story');
    const count = () => page.locator('.react-flow__node[data-id]').count();
    const nodes = Object.keys((await story()).nodes);
    const drawn = await page.evaluate(
      (ids) => ids.filter((one) => document.querySelector(`.react-flow__node[data-id="${CSS.escape(one)}"]`)).length,
      nodes,
    );
    say(drawn === nodes.length, 'board: every scene, choice and ending has its card', `${drawn} of ${nodes.length}`);
    const shares = await id('ending-odds').allInnerTexts();
    say(
      shares.length > 1 && Math.abs(shares.reduce((sum, one) => sum + parseInt(one, 10), 0) - 100) < 4,
      'board: each ending says how many would come to it',
      shares.join(', '),
    );
    await shot('board');
    const first = nodes.find((one) => /^s/.test(one));
    const card = page.locator(`.react-flow__node[data-id="${first}"]`);
    const wide = async () => (await card.boundingBox())?.width ?? 0;
    const far = await wide();
    await card.dblclick();
    await pause(1800);
    const near = await wide();
    say(near > far * 1.5, 'board: a double press goes into a scene', `${Math.round(far)} to ${Math.round(near)} px wide`);
    await shot('near');
    await page.keyboard.press('Escape');
    await pause(1500);
    const back = await wide();
    say(back < near / 1.3, 'board: Escape comes out again', `${Math.round(back)} px`);
    const laid = async () => JSON.stringify((await story()).studio.layout?.[first] ?? null);
    const lay = await laid();
    const box = await card.boundingBox();
    await page.mouse.move(box.x + 12, box.y + 6);
    await page.mouse.down();
    await page.mouse.move(box.x + 52, box.y + 66, { steps: 8 });
    await page.mouse.up();
    say(await until(async () => (await laid()) !== lay, 6000), 'board: a card moved by hand stays there', `${lay} to ${await laid()}`);
    await page.keyboard.press('Meta+z');
    say(await until(async () => (await laid()) === lay, 6000), 'board: ⌘Z puts it back', await laid());
    await page.keyboard.press('Escape');
    const tools = await page.locator('.pominis-tool').count();
    say(tools >= 3, 'board: our kinds stand in the row of tools', tools);
    const was = await count();
    const spot = await page.evaluate(() => {
      const pane = document.querySelector('.react-flow__pane').getBoundingClientRect();
      for (let y = pane.top + 60; y < pane.bottom - 160; y += 24)
        for (let x = pane.left + 60; x < pane.right - 320; x += 32) {
          let free = true;
          for (const [a, b] of [
            [0, 0],
            [-20, 0],
            [20, 0],
            [0, 20],
            [0, -20],
          ])
            if (!document.elementFromPoint(x + a, y + b)?.classList.contains('react-flow__pane')) free = false;
          if (free) return { x, y };
        }
      return null;
    });
    if (say(spot, 'board: an empty place to press')) {
      await page.mouse.dblclick(spot.x, spot.y);
      await pause(700);
      const rows = await page.locator('.of-menu button').allInnerTexts();
      say(
        rows
          .slice(0, 3)
          .join(' ')
          .match(zh ? /场景.*选择.*结局/s : /Scene.*Choice.*Ending/s),
        'board: a double press on it offers ours first, then theirs',
        rows.join(', '),
      );
      await shot('menu');
      await page
        .locator('.of-menu button', { hasText: zh ? '场景' : 'Scene' })
        .first()
        .click();
      await pause(1500);
      const more = await count();
      say(more === was + 1, 'board: a scene is laid there', `${was} to ${more} cards`);
      await page.keyboard.press('Escape');
      await page
        .locator('.react-flow__pane')
        .click({ position: { x: 8, y: 8 } })
        .catch(() => {});
      await page.keyboard.press('Meta+z');
      await pause(1500);
      say((await count()) === was, 'board: ⌘Z takes it back', await count());
    }
  },
  async places() {
    await tab('story');
    // words that wait in the box keep the scene they were said to
    await page.locator('[data-prompt-editor]').last().click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await pause(900);
    const name = (await story()).episode.title;
    const search = async (what) => {
      await page.keyboard.press('Meta+k');
      await pause(900);
      await page.keyboard.type(what);
      await pause(600);
      await page.keyboard.press('Enter');
      await pause(1300);
    };
    const gone = async (what) => {
      await page.keyboard.press('Escape');
      await pause(700);
      return !(await page.locator(what).count());
    };
    const here = await page
      .locator('[data-testid=story-page] button:visible, [data-testid=status] button:visible, .react-flow ~ * button:visible')
      .count();
    say(
      !(await page.locator('.pb-corner').count()) && (await id('tidy').count()) === 1,
      'places: nothing of ours stands on the board beside its rows of signs',
      `${here} buttons`,
    );
    await page.locator('[data-plugin-settings=story]').click();
    await pause(900);
    say((await id('story-title').inputValue()) === name, 'places: the wheel opens the settings of the story', name);
    await shot('settings');
    const other = `${name} ·`;
    await id('story-title').fill(other);
    await until(async () => (await get('/api/projects')).projects.some((one) => one.name === other), 8000);
    say(
      (await get('/api/projects')).projects.some((one) => one.name === other),
      'places: a new name is the name of the project, everywhere',
    );
    await id('story-title').fill(name);
    await until(async () => !(await get('/api/projects')).projects.some((one) => one.name === other), 8000);
    say(await gone('[data-testid=story-settings-page]'), 'places: Escape closes them');
    await search(zh ? '故事变量' : 'variables');
    const memory = id('memory');
    say(
      (await memory.count()) === 1 && (await page.locator('.react-flow__node').first().isVisible()) && (await gone('[data-testid=memory]')),
      'places: ⌘K opens what the story remembers, beside the board, Escape closes it',
    );
    if (Object.keys((await story()).variables ?? {}).length) {
      const press = async (what) => {
        await what.click();
        await pause(500);
      };
      await press(page.locator('[data-plugin-settings=story]'));
      await press(id('settings-memory'));
      await pause(500);
      const shut = memory.locator('button[aria-expanded=false]'); // one thing alone is open by itself
      if (!(await memory.locator('.ps-place').count())) await press(shut.first());
      const uses = await memory.locator('.ps-place').allInnerTexts();
      await shot('memory');
      await press(memory.locator('.ps-place').first());
      await pause(900);
      say(
        uses.length && (await memory.count()) === 1 && !/^(整个故事|The whole story)?$/.test(await words(id('chosen'))),
        'places: from the wheel to a card that uses a thing, and what is remembered stays open beside it',
        `${uses.join(', ')} > ${await words(id('chosen'))}`,
      );
      const name_ = memory.locator('.ps-thing-body input').first();
      const kept = await name_.inputValue();
      const named = async () => Object.values((await story()).variables).some((one) => one.x?.name === `${kept} 2`);
      await name_.fill(`${kept} 2`);
      say(await until(named, 6000), 'places: and is renamed where it stands', `${kept} 2`);
      await name_.fill(kept);
      await until(async () => !(await named()), 6000);
      await gone('[data-testid=memory]');
      await page.locator('.react-flow__pane').click({ position: { x: 8, y: 8 } });
    }
    await page.keyboard.press('Meta+k');
    await pause(900);
    const said = await page.locator('[data-search-palette]').innerText();
    say(!/openfilm|生成图片和配音|Make pictures/i.test(said), 'places: ⌘K orders no pictures and names no command');
    await gone('[data-search-palette]');
    await page.keyboard.press('Meta+f');
    await pause(1200);
    const rows = page.locator('.pb-list [class*=overflow-y-auto] > button');
    const cards = Object.entries((await story()).nodes);
    say(
      (await rows.count()) >= cards.length,
      "places: ⌘F shows the story's cards in OpenFilm's list of what is on the board",
      await rows.count(),
    );
    const [told, node] = cards.filter(([, one]) => one.kind === 'scene').at(-1);
    const text = typeof node.text === 'string' ? node.text : node.text[(await story()).languages.default];
    await page.keyboard.type(text.split('\n').at(-1).slice(-9));
    await pause(500);
    say(
      (await rows.count()) && (await rows.first().innerText()).startsWith(calledIn(await story(), told)),
      'places: words of a line find its scene there',
      await words(rows),
    );
    await rows.first().click();
    await pause(1500);
    say(
      (await words(id('chosen'))).startsWith(calledIn(await story(), told)),
      'places: and a press goes into it',
      await words(id('chosen')),
    );
    await page.locator('.pb-list input').focus();
    await shot('list');
    await gone('.pb-list');
    await gone('.nothing');
    const library = page.locator('[data-page-front] [data-workspace-library]').first();
    const shelf_ = page.locator('.openfilm-composer-tool[aria-pressed]').last();
    await shelf_.click();
    const used = library.locator('[data-media-path*="/s"][data-media-path*="-p"]');
    const there = await until(() => used.count(), 8000);
    const sceneOf = (path) => /\/(s\d+)-p/.exec(path)?.[1];
    const order = await used.evaluateAll((all) => all.map((one) => /\/(s\d+)-p/.exec(one.dataset.mediaPath)?.[1]).filter(Boolean));
    say(
      there && order.filter((n, at) => n !== order[at - 1]).length === new Set(order).size,
      "places: in OpenFilm's library a file is called by its scene and place, and those of a scene stand together",
      `${order.join(' ')} | ${(await words(used)).slice(0, 120)}`,
    );
    await shot('library');
    if (there) {
      // one that is in view: the list draws more rows as it is moved
      const path = await used.nth(Math.min(2, there - 1)).getAttribute('data-media-path');
      const one = library.locator(`[data-media-path="${path}"]`);
      const of = sceneOf(path) && calledIn(await story(), sceneOf(path));
      await one.click();
      await pause(1800);
      say(of && (await words(id('chosen'))).startsWith(of), 'places: a press on it leads there', `${of} > ${await words(id('chosen'))}`);
    }
    await shelf_.click();
    await gone('.nothing');
    await gone('.nothing');
    // what opens at a card is OpenFilm's pop-over: whole in the window, at its card when the board moves, open while one speaks
    const [asks] = cards.find(([, one]) => one.kind === 'choice') ?? [];
    if (asks) {
      await page.locator(`.react-flow__node[data-id="${asks}"]`).click({ position: { x: 20, y: 8 } });
      await pause(700);
      await page
        .locator('.pb-float.is-bare')
        .getByRole('button', { name: zh ? '全部设置' : /settings/i })
        .first()
        .click();
      await pause(600);
      const box = page.locator('[data-popover-panel] .is-settings');
      const measure = async () => {
        const [one, card_] = [await box.boundingBox(), await page.locator(`.react-flow__node[data-id="${asks}"]`).boundingBox()];
        const [board, tools] = [await page.locator('.ps-board').boundingBox(), await page.locator('.pominis-tool').first().boundingBox()];
        return (
          one && {
            wide: Math.round(one.width),
            away: Math.round(one.y - card_.y),
            whole: one.x >= board.x && one.y >= board.y && one.x + one.width <= board.x + board.width && one.y + one.height <= tools.y,
          }
        );
      };
      const before = await measure();
      await page.mouse.move(200, 400);
      await page.mouse.wheel(0, 60);
      await pause(500);
      const after = await measure();
      await page.locator('[data-prompt-editor]').last().click();
      await pause(300);
      say(
        before?.whole && after?.whole && after.wide === before.wide && (await box.count()),
        "places: a choice's settings are whole on the board, above the tools, go along with their card and stay while one speaks",
        JSON.stringify([before, after]),
      );
      await page.keyboard.press('Escape');
      await pause(500);
      say(
        !(await box.count()) && (await words(id('chosen'))).startsWith(calledIn(await story(), asks)),
        'places: Escape closes them, the choice stays chosen',
      );
      await page.locator('.react-flow__pane').click({ position: { x: 8, y: 8 } });
    }
    await id('models').click();
    await pause(900);
    say((await id('model-image').count()) === 1, "places: the models stand on OpenFilm's pop-over");
    await shot('models');
    say(await gone('[data-testid=models-panel]'), 'places: Escape closes it');
  },
  async words() {
    // a story in words alone, as one has it before anything is drawn
    const door = readFileSync(join(root, 'story-kit/examples/the-door/story.json'), 'utf8');
    const opened = async (name, text) => {
      const { project: made } = await page.evaluate(
        async (name) =>
          (
            await fetch('/api/projects', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ name }),
            })
          ).json(),
        name,
      );
      mkdirSync(join(made.path, 'story/episode'), { recursive: true });
      writeFileSync(join(made.path, 'story/episode/manifest.json'), text);
      await page.goto(`${origin}/projects/${made.id}?view=story`);
      await page.locator('.react-flow__node').first().waitFor();
      await pause(1500);
    };
    await opened('words', door);
    say(!(await id('story-checks-chip').count()), 'words: our own example lacks nothing', await words(id('status')));
    await tab('cut');
    const clock = page.locator('[data-viewer-timecode]');
    const lasts = await until(async () => {
      const [min, sec] =
        /(\d+):(\d+)(?:[.:]\d+)?$/
          .exec((await words(clock)).trim())
          ?.slice(1)
          .map(Number) ?? [];
      return min * 60 + sec > 2 && min * 60 + sec;
    }, 20000);
    say(lasts, 'words: in 剪辑 a scene has the time its words need, and they stand on a ground', await words(clock));
    await shot('words-cut');
    await WALKS.export(); // and it becomes a film like any other
    await tab('story');
    await tab('play');
    await id('play-start').click();
    await pause(1200);
    const at = () => page.locator('.psp-stage').innerText();
    const card = page.locator('.psp-card');
    await card.waitFor();
    const first = await at();
    await shot('words');
    await page.keyboard.press('ArrowRight');
    await pause(900);
    const next = await at();
    say(next !== first, 'words: the arrow goes on', next);
    await page.locator('.pof-play aside p button').first().click();
    await card.waitFor();
    await until(async () => (await at()) === first, 6000);
    const box = await page.locator('.psp-stage').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + 24);
    await pause(900);
    say((await at()) !== first, 'words: a press beside the button does, too');

    const long = JSON.parse(door);
    long.nodes.hall.text += `${'\nADA: Nobody answers.'.repeat(30)}\nThe very last line.`;
    await opened('long words', JSON.stringify(long));
    await tab('play');
    await id('play-start').click();
    await card.waitFor();
    const last = page.getByText('The very last line.');
    const there = () =>
      last.evaluate((line) => {
        const [one, page_] = [line, line.closest('.psp-card-body')].map((it) => it.getBoundingClientRect());
        return one.top >= page_.top && one.bottom <= page_.bottom;
      });
    const begun = await there();
    let turns = 0;
    let seenIt = false;
    while (turns < 12 && (await last.count()) && !(await page.locator('.psp-option').count())) {
      seenIt = await there();
      await page.keyboard.press('ArrowRight');
      await pause(900);
      turns += 1;
    }
    say(
      !begun && seenIt && turns > 2 && turns < 12,
      'words: a long scene is turned page by page, and its last line was there before the question',
      turns,
    );
    await shot('long-words');
  },
  async cut() {
    await tab('story');
    const first = Object.keys((await story()).nodes).find((one) => /^s/.test(one));
    const pictures = async () => (await story()).studio.clips[first].pictures.length;
    const choose = async () => {
      await page.locator(`.react-flow__node[data-id="${first}"]`).click();
      await pause(700);
    };
    await choose();
    await id('scene-cut').first().click();
    const scene = page.locator(`[data-cut-scene="${first}"][aria-selected=true]`).first();
    say(
      await scene.waitFor({ timeout: 30000 }).then(
        () => true,
        () => false,
      ),
      'cut: the scene opens as a time line, the others stand above it',
      await page.locator('[data-cut-scene]').count(),
    );
    await pause(2500);
    await shot('cut');
    const all = page.locator('[data-block-id]');
    const clips = () => all.count();
    const was = await clips();
    say(was > 5, 'cut: pictures, words and sounds lie on it', was);
    const third = page.locator('[data-block-title^="第 "][data-block-title*="张图"], [data-block-title^="Picture "]').nth(2);
    const box = await third.boundingBox();
    const ruler = await page.getByText('00:10', { exact: true }).first().boundingBox();
    await page.mouse.click(box.x + box.width / 2, ruler.y + ruler.height / 2);
    await pause(600);
    await page.keyboard.press('Meta+b');
    await pause(1500);
    say(
      (await clips()) > was,
      'cut: ⌘B divides at the playhead',
      `${was} to ${await clips()}, at ${await words(page.locator('[data-viewer-timecode]'))}`,
    );
    await shot('divided');
    await page.keyboard.press('Meta+z');
    await pause(1500);
    say((await clips()) === was, 'cut: ⌘Z joins it again', await clips());
    const had = await pictures();
    await third.click();
    await pause(400);
    await page.keyboard.press('Backspace');
    await pause(2500);
    say((await clips()) < was, 'cut: a picture is taken out', `${was} to ${await clips()}`);
    await shot('taken-out');
    await tab('story');
    // the scene as it was cut is what a viewer sees, without a press for it: its pictures on the board stay
    await pause(1500);
    await choose();
    const kept = page.locator('[data-testid=scene-cut].is-quiet').first();
    say(
      await kept.waitFor({ timeout: 110000 }).then(
        () => true,
        () => false,
      ),
      'cut: back on the board the scene is the one that was cut',
      `${await words(kept)}, ${had} to ${await pictures()} pictures`,
    );
    await shot('kept');
    const back = await get(`/api/plugins/story/projects/${project()}/scenes/${first}/cut/back`).catch((error) => ({
      error: String(error),
    }));
    console.log(
      '      the cut:',
      JSON.stringify({ job: back.job, changed: back.changed, same: back.same, made: back.made, ops: back.ops?.length }),
    );
    await shot('home');
  },
  async play() {
    await tab('play');
    const start = id('play-start');
    await start.waitFor();
    await until(async () => start.isEnabled());
    await start.click();
    let picked = 0;
    await pause(2500);
    await shot('playing');
    const end = await until(async () => {
      const option = page.locator('.psp-choice-slot button');
      if (await option.count()) {
        await pause(500);
        if (!picked) await shot('choice');
        await option
          .first()
          .click({ timeout: 2000 })
          .then(
            () => {
              picked += 1;
            },
            () => {},
          );
        await pause(600);
        return null;
      }
      if (await page.locator('.psp-end, .psp-ending, [data-testid=playtest-restart]').count()) return true;
      await page.keyboard.press('ArrowRight');
      return null;
    }, 90000);
    say(picked > 0, 'play: a choice can be pressed', `${picked} pressed`);
    say(end, 'play: an ending is reached');
    const heard = await page.evaluate(() => window.walkHeard.size);
    say(heard > 3, 'play: voices and music are heard', heard);
    await shot('ending');
    const door = page.locator('.psp-door');
    const asked_ = (await words(door)).split(' | ').at(-1);
    if (!say(asked_, 'play: the end leads on to an ending not seen yet, in the words of its choice', asked_)) return;
    await door.click();
    const marked = await until(
      async () =>
        (await page.locator('.psp-choice-slot .psp-prompt').count()) && {
          asked: (await words(page.locator('.psp-choice-slot .psp-prompt'))).replace(/ \| /g, ''),
          before: await page.locator('.psp-option-before').count(),
          of: await page.locator('.psp-choice-slot .psp-option').count(),
        },
      15000,
    );
    say(
      marked && marked.asked === asked_.replace(/ \| /g, '') && marked.before === 1,
      'play: there the option picked before says so',
      JSON.stringify(marked),
    );
    await shot('door');
    const wish = id('whatif-say');
    await until(async () => {
      if (await wish.count()) return true;
      const option = page.locator('.psp-choice-slot button');
      if (await option.count()) {
        await pause(500);
        await option
          .last()
          .click({ timeout: 2000 })
          .catch(() => {});
        await pause(600);
        return null;
      }
      await page.keyboard.press('ArrowRight');
      return null;
    }, 90000);
    if (!say(await wish.count(), 'play: at an ending one can write what one would have wanted', (await words(id('whatif'))).slice(0, 160)))
      return;
    const count = (now) => Object.values(now.nodes).reduce((sum, node) => sum + (node.options?.length ?? 0), 0);
    const had = count(await story());
    await wish.fill(zh ? '如果我自己去说' : 'What if I say it myself');
    await shot('whatif');
    await wish.press('Enter');
    const made = await until(async () => {
      const now = await story();
      const fresh = Object.keys(now.nodes)
        .filter((one) => now.nodes[one].kind === 'scene')
        .at(-1);
      return (
        count(now) === had + 1 &&
        now.studio.clips[fresh]?.pictures?.length &&
        Object.keys(now.studio.clips[fresh].voices ?? {}).length &&
        fresh
      );
    }, 90000);
    say(made, 'play: the story has one more path, drawn and spoken', made);
    const card = await until(
      async () => /(?:in the story now|已生成)/.test(await words(id('whatif'))) && (await words(id('whatif'))),
      10000,
    );
    say(card, 'play: the end card says that it is there', card);
    await shot('whatif-there');
    say(
      await until(async () => await page.getByText(zh ? '去看看' : 'See it', { exact: true }).count(), 30000),
      'play: the chat leads there',
    );
    await shot('whatif-made');
    await id('whatif-play').click();
    const from = await until(async () => (await id('play-from').count()) && (await words(id('play-from'))), 10000);
    say(from, 'play: and one press on the card plays it', from);
  },
  async share() {
    await tab('story');
    await page.locator('[data-plugin-tool$=":share"]').first().click();
    await id('share').waitFor();
    const whose = id('share-whose').locator('textarea').first();
    await whose.waitFor();
    const me = zh ? '小林' : 'Ada';
    await whose.fill(me);
    await whose.press('Enter');
    const said = await until(async () => {
      const { maker } = await get(`/api/plugins/story/projects/${project()}/share`);
      return maker.author === me && maker;
    }, 15000);
    say(
      said && said.remix && !said.url,
      'share: whose it is is asked in three lines, others may write their own ending unless one says no',
      JSON.stringify(said),
    );
    await pause(600);
    await shot('share');
    if (await id('share-make').count()) await id('share-make').click();
    const file = await id('share')
      .locator('.pof-sh-ways code[title]')
      .first()
      .getAttribute('title', { timeout: 120000 })
      .catch(() => null);
    say(
      file && existsSync(file) && statSync(file).size > 50000,
      'share: a file is made',
      file && `${file.split('/').at(-1)}, ${statSync(file).size >> 10} KB`,
    );
    await shot('shared');
    if (file) {
      const names = readFileSync(file).toString('latin1');
      say(/index\.html/.test(names) && /manifest\.json/.test(names), 'share: a player and the story are in it');
    }
    await id('share-to-film').click();
    say(
      await id('way-clip').count(),
      'share: a film of fifteen seconds up to the first choice is offered, too',
      await words(id('way-clip')),
    );
    await shot('clip');
    /** What one presses there, and the foot of the window. */
    const inSight = (what) =>
      page.evaluate((one) => {
        const [box, press] = ['[role=dialog][aria-modal=true]', `[data-testid=${one}]`].map((of) =>
          document.querySelector(of)?.getBoundingClientRect(),
        );
        return box && press && { foot: Math.round(box.bottom), press: Math.round(press.bottom) };
      }, what);
    const film = await inSight('way-video');
    say(film && film.press <= film.foot, 'share: however many ways there are, the button for the film is in sight', JSON.stringify(film));
    await page.keyboard.press('Escape');
    await id('share-phone').waitFor();
    const seen = await inSight('share-phone');
    say(
      seen && seen.press <= seen.foot,
      "share: Escape goes back; it stands in OpenFilm's window, all it offers in sight",
      JSON.stringify(seen),
    );
    await page.keyboard.press('Escape');
    await pause(400);
    say(!(await id('share').count()), 'share: and closes it');
  },
  async home() {
    // somebody else opens the file, writes an ending to it and sends it back
    const mine = project();
    const to = (one, path) => `/api/plugins/story/projects/${one}${path}`;
    const post = (path, body) =>
      page.evaluate(
        async ([p, b]) =>
          (await fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(),
        [path, body],
      );
    const made = async (one) => {
      await post(to(one, '/share/make'), { for: 'file' });
      return until(async () => {
        const now = await get(to(one, '/share'));
        return now.job?.state === 'made' && now.file?.path;
      }, 90000);
    };
    const file = await made(mine);
    const send = async (alone) => {
      await page.goto(origin);
      const box = page.locator('input[type=file][accept*=zip]').first();
      await box.waitFor({ state: 'attached' });
      await pause(900);
      await box.setInputFiles(alone);
    };
    await send(file);
    await page.waitForURL(/projects\//, { timeout: 30000 });
    const theirs = /projects\/([^/?]+)/.exec(page.url())[1];
    if (!say(theirs !== mine, 'home: the file opens as a story of its own')) return;
    const other = zh ? '阿明' : 'Ming';
    await post(to(mine, '/share/maker'), { name: other });
    const { story: had, revision } = await get(to(theirs, '/story'));
    const choice = Object.keys(had.nodes).find((one) => had.nodes[one].kind === 'choice' && had.nodes[one].options.length < 6);
    const label = zh ? '谁也不说' : 'Say nothing to anyone';
    await post(to(theirs, '/story/apply'), {
      expectedRevision: revision,
      operations: [
        { op: 'addNode', id: 'e90', node: { kind: 'ending', title: label } },
        { op: 'addNode', id: 's90', node: { kind: 'scene', title: label, text: label, next: 'e90' } },
        { op: 'addOption', node: choice, option: 'h', label, to: 's90' },
      ],
    });
    const whose = (await get(to(theirs, '/share'))).maker;
    say(whose.author === other && whose.from?.author, 'home: changed, it is theirs and names whose it was', JSON.stringify(whose));
    const back = await made(theirs);
    await post(to(mine, '/share/maker'), { name: zh ? '小林' : 'Ada' });
    await send(back);
    const ask = page.locator('[role=dialog][aria-modal=true]');
    await ask.waitFor({ timeout: 30000 }).catch(() => {});
    const asked_ = await words(ask);
    say(asked_.includes(other) && asked_.includes(label), 'home: sent back, it says what is new and by whom', asked_);
    await shot('version');
    await ask.locator('button').last().click();
    await page.waitForURL(new RegExp(`projects/${mine}`), { timeout: 30000 }).catch(() => {});
    await page.locator('.react-flow__node[data-id]').first().waitFor();
    await pause(1500);
    const now = (await get(to(mine, '/story'))).story;
    const taken = now.nodes[choice]?.options.find((one) => one.label === label);
    say(
      taken && now.nodes[now.nodes[taken.to].next].author === other,
      "home: one press, and it is in one's own story, with their name",
      taken && JSON.stringify(now.nodes[now.nodes[taken.to].next]),
    );
    await shot('home-taken');

    // the same by somebody who has no Studio: the project packed by the kit, his ending written with the kit alone, sent as a file and as a story.json
    const kit = (...given) => execFileSync(process.execPath, [join(root, 'story-kit/kit.mjs'), ...given], { encoding: 'utf8' });
    const at = join(root, '.dev/walk/kit');
    rmSync(at, { recursive: true, force: true });
    mkdirSync(at, { recursive: true });
    const { path: folder } = (await get('/api/projects')).projects.find((one) => one.id === mine);
    kit('pack', folder, join(at, 'story.zip'));
    execFileSync('/usr/bin/unzip', ['-q', join(at, 'story.zip'), '-d', join(at, 'bo')]);
    const inside = join(at, 'bo', readdirSync(join(at, 'bo'))[0], 'episode');
    const { storyId, files: _files, ...told } = JSON.parse(readFileSync(join(inside, 'manifest.json'), 'utf8'));
    say(
      told.notes?.truth && told.notes.cast.length > 2,
      'home: who is who and the truth are in the file',
      told.notes?.cast.map((one) => one.name).join(', '),
    );
    const bos = zh ? '走出去' : 'Walk out';
    const third = Object.keys(told.nodes).find((one) => told.nodes[one].kind === 'choice' && told.nodes[one].options.length < 6);
    told.nodes[third].options.push({ id: 'z', label: bos, to: 'z1' });
    Object.assign(told.nodes, { z1: { kind: 'scene', title: bos, text: bos, next: 'z2' }, z2: { kind: 'ending', title: bos } });
    told.parents = [{ storyId, title: told.episode.title, author: told.credits.author, options: [`${third}.z`] }];
    told.credits = { ...told.credits, author: 'Bo' };
    writeFileSync(join(inside, 'manifest.json'), JSON.stringify(told));
    kit('pack', inside, join(at, 'bo.zip'));
    const { files: _none, clips: _clips, pictures: _p, voices: _v, sounds: _s, music: _m, cover: _c, notes: _n, ...plain } = told;
    writeFileSync(join(at, 'story.json'), JSON.stringify(plain));
    for (const [what, sent] of [
      ['packed by the kit', 'bo.zip'],
      ['as a story.json', 'story.json'],
    ]) {
      await send(join(at, sent));
      await ask.waitFor({ timeout: 30000 }).catch(() => {});
      const said = await words(ask);
      say(
        said.includes('Bo') && said.includes(bos),
        `home: an ending written with the kit alone, ${what}, is known by the right story`,
        said,
      );
      await shot('version-by-kit');
      if (sent === 'bo.zip') await page.keyboard.press('Escape');
      else await ask.locator('button').last().click();
      await pause(800);
    }
    await page.waitForURL(new RegExp(`projects/${mine}`), { timeout: 30000 }).catch(() => {});
    const { nodes } = (await get(to(mine, '/story'))).story;
    say(
      Object.values(nodes).some((one) => one.author === 'Bo'),
      'home: and is in it, with his name',
    );
    await send(join(root, 'story-kit/examples/the-door/story.json'));
    await page.waitForURL((url) => /projects\//.test(url.pathname) && !url.pathname.includes(mine), { timeout: 30000 }).catch(() => {});
    await page.locator('.react-flow__node[data-id]').first().waitFor();
    await pause(1500);
    const opened = await page.locator('.react-flow__node[data-id]').count();
    say(opened >= 8, 'home: a plain story.json of the open format opens, too', `${opened} cards`);
    await shot('plain-story');
    await page.goto(`${origin}/projects/${mine}?view=story`); // what follows needs a story with pictures
    await page.locator('.react-flow__node[data-id]').first().waitFor();
  },
  async export() {
    await tab('cut');
    await pause(1500);
    await page
      .locator(`[data-titlebar] button[aria-label="${zh ? '导出' : 'Export'}"]`)
      .first()
      .click();
    await page.locator('[data-export-backdrop]').waitFor();
    await pause(1500);
    await shot('export');
    const out = process.env.OPENFILM_EXPORTS;
    const films = () => (existsSync(out) ? readdirSync(out, { recursive: true }).filter((one) => /(^|\/)[^.][^/]*\.mp4$/.test(one)) : []);
    const was = new Set(films());
    await page
      .locator('[data-export-backdrop] footer button, [data-export-backdrop] button', { hasText: zh ? /^导出/ : /^Export/ })
      .last()
      .click();
    const film = await until(async () => {
      const one = films().find((x) => !was.has(x));
      return one && (statSync(join(out, one), { throwIfNoEntry: false })?.size ?? 0) > 20000 && one;
    }, 170000);
    await pause(1500);
    say(film, 'export: a scene becomes a film', film && `${film}, ${statSync(join(out, film)).size >> 10} KB`);
    await shot('exported');
  },
};
Object.assign(
  WALKS,
  undoDetours({ page, id, words, say, shot, pause, until, get, story, project, settle, zh, origin }),
  firstDetours({ page, id, words, say, shot, pause, until, get, project, settle, zh, origin }),
  eyeDetours({ page, id, words, say, shot, pause, until, zh, origin, root }),
  updateDetours({
    page,
    id,
    words,
    say,
    pathOf,
    pause,
    until,
    zh,
    origin,
    version: BRAND.version,
    notes: NEWS.notes[zh ? 'zh-CN' : 'en'].map((one) => one.text),
  }),
  onwardDetours({ page, id, words, say, shot, pause, until, get, zh, origin, service }),
  tongueDetours({ page, id, words, say, shot, pause, until, get, tab, settle, tongue, origin, make: made }),
  filmDetours({ page, id, words, say, shot, pause, until, story, zh, origin, service }),
  moreDetours({ page, id, words, say, shot, pause, until, get, zh, origin, root }),
  cutDetours({ page, id, say, shot, pause, until, get, story, project, settle, tab, zh, origin, folder: join(root, '.dev/walk/own') }),
  detours({ page, context, id, words, say, shot, pause, until, get, story, project, tab, settle, zh, origin, service }),
);
await fetch(`${service}/control`, { method: 'POST', body: JSON.stringify({ time: [300, 900], rates: {}, limit: 0, never: '' }) }).catch(
  () => {},
);
await page.goto(/http:\/\/127\.0\.0\.1:\d+\/open\S+/.exec(readFileSync(join(root, '.dev/walk/studio.log'), 'utf8'))[0]);
await page.evaluate((l) => localStorage.setItem('openfilm.language', l), zh ? 'zh-CN' : tongue);
if (!parts.some((one) => ['key', 'onward'].includes(one))) {
  const own = () =>
    page.evaluate(async () => (await window.openfilmNative.agents.list()).find((one) => one.id === 'claude')?.account?.email);
  say((await until(own, 20000)) === 'ada@example.invalid', "the assistant has the person's own sign-in", await own());
}

for (const part of parts) {
  walking = part;
  try {
    if (
      !['steps', 'auto', 'first', 'key', 'tongue', 'onward', ...EYE_DETOURS, ...UPDATE_DETOURS, ...FILM_DETOURS, ...MORE_DETOURS].includes(
        part,
      ) &&
      !project()
    ) {
      const list = (await get('/api/projects')).projects ?? [];
      if (!list.length) throw new Error('no story yet: walk "auto" first');
      await page.goto(`${origin}/projects/${list[0].id}`);
      await pause(3500);
    }
    await WALKS[part]();
  } catch (e) {
    say(false, `${part} stopped at ${page.url().replace(origin, '')}`, e.message);
    await shot(`${part}-stopped`);
    await page.keyboard.press('Escape').catch(() => {});
  }
}
say(!errors.length, 'no error in the page', [...new Set(errors)].join(' ; '));
/* a press that asks the program for something nobody answers looks dead (web/server.mjs) */
const dead = Object.entries(
  await page
    .evaluate(async (at) => await (await fetch(at, { credentials: 'include' })).json(), `http://127.0.0.1:${PORT + 6}/calls`)
    .catch(() => ({})),
)
  .filter(([channel, one]) => !(one.known ?? (one.here || QUIET.test(channel))))
  .map(([channel]) => channel);
say(!dead.length, 'nothing one pressed was left without an answer', dead.join(', '));
const bills = await (await fetch(`${service}/bills`)).json().catch(() => []);
console.log(
  `${bad ? `${bad} BAD` : 'all as it should be'}, ${bills.length} orders at the stand-in, ${Math.round((Date.now() - t0) / 1000)} s`,
);
await browser.close();
process.exit(bad ? 1 : 0);
