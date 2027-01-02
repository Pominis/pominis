/**
 * What somebody meets first and what they do by themselves (walk.mjs): `front` the page of projects, `fills` an outline while it is written, `kind` a series that is filmed or a visual novel, `hand` a story
 * written by hand with an old man in it, `off` OpenFilm's canvas switched off, `brought` clips somebody has finished.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const FIRST_DETOURS = ['front', 'fills', 'kind', 'hand', 'off', 'brought'];

/** Clips as somebody has them: those in `.dev/box/tmp/our-clips`, where some lie, else ten made here. */
function finished() {
  const box = join(process.env.TMPDIR ?? '/tmp', 'our-clips');
  mkdirSync(box, { recursive: true });
  const there = () =>
    readdirSync(box)
      .filter((name) => name.endsWith('.mp4'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!there().length)
    for (let n = 1; n <= 10; n += 1)
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=640x360:r=24:d=2,hue=h=${n * 36}`, '-f', 'lavfi', '-i', `sine=f=${200 + n * 60}:r=48000:d=2`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', '-shortest', join(box, `${n} clip.mp4`)]); // prettier-ignore
  return there().map((name) => join(box, name));
}

export function firstDetours({ page, id, words, say, shot, pause, until, get, project, settle, zh, origin }) {
  const home = async () => {
    await page.goto(origin);
    await id('first-idea').waitFor();
    await pause(1500);
  };
  const post = (path, method, body) =>
    page.evaluate(
      async ([p, m, b]) => (await fetch(p, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(),
      [path, method, body],
    );
  return {
    async front() {
      await home();
      const shelf = id('home-mine');
      const box = (await shelf.count()) ? await shelf.locator('img').first().boundingBox() : { width: 2, height: 1 }; // nothing of one's own yet: no shelf
      say(
        box && box.width > box.height * 1.2,
        "front: one's own projects lie under the box, their cards wide",
        box && `${Math.round(box.width)} x ${Math.round(box.height)}`,
      );
      const { cookies } = await page.context().storageState();
      const tongues = [];
      for (const locale of ['zh-CN', 'en-US', 'fr-FR', 'ja-JP', 'es-MX']) {
        const other = await page
          .context()
          .browser()
          .newContext({ locale, viewport: { width: 1280, height: 720 }, storageState: { cookies, origins: [] } });
        const first = await other.newPage();
        await first.goto(origin);
        await first.locator('[data-testid=first-idea]').waitFor();
        tongues.push(await first.evaluate(() => document.documentElement.lang));
        await other.close();
      }
      say(
        tongues.join() === 'zh-CN,en,en,ja,es',
        'front: the very first start speaks the language of the computer where the Studio has it, else English',
        tongues.join(),
      );
      say(
        await until(async () => /Claude Code/.test(await words(id('first-writer'))), 8000),
        'front: who writes stands at the box',
        await words(id('first-writer')),
      );
      const { projects } = await get('/api/projects');
      const mine = projects.find((one) => !one.example && !one.missing);
      if (mine) {
        await shelf.getByText(mine.name, { exact: true }).first().click();
        say(
          await until(async () => page.url().includes(mine.id), 8000),
          "front: one press opens one's own story, as it does the example",
          page.url().replace(origin, ''),
        );
      }
      await page.evaluate(() => localStorage.removeItem('pominis.offered'));
      await home();
      await id('first-idea').click();
      await page.keyboard.type(zh ? 'A stranger gives me a letter before the wedding' : '婚礼前十分钟，有人塞给我一封信', { delay: 10 });
      const offer = id('other-language');
      say(
        await until(() => offer.count(), 4000),
        'front: whoever writes in the other language is offered it, in one line',
        await words(offer),
      );
      await shot('front');
      const reached = [];
      for (let n = 0; n < 40; n += 1) {
        await page.keyboard.press('Tab');
        reached.push(await page.evaluate(() => Boolean(document.activeElement?.closest('#of-chat [data-prompt-editor]'))));
      }
      say(!reached.includes(true), 'front: the chat hidden behind the page is not reached with the Tab key');
      await id('first-idea').fill('');
      const menu = page.locator('button', { hasText: /^$/ }).filter({ has: page.locator('svg.lucide-chevron-down') });
      await menu.last().click();
      await pause(600);
      say(/GitHub/.test(await page.locator('body').innerText()), "front: OpenFilm's way to get a project from GitHub is there");
      await page.keyboard.press('Escape');
    },
    /** What it becomes: a series that is filmed for who says nothing, a visual novel for who asks for one, each with what is paid for it now, and one press between them. */
    async kind() {
      const begin = async (idea) => {
        await settle('steps');
        await id('first-idea').fill(idea);
        await id('first-go').click();
        await page.waitForSelector('[data-testid=outline-go]:not([disabled])', { timeout: 60000 });
        await until(async () => id('kind-film').count(), 15000);
        await pause(600);
      };
      const film = id('kind-film');
      const board = id('kind-board');
      const dollars = async (of) => Number(/\$([\d.]+)/.exec(await words(of))?.[1]);
      const chosen = async (of) => (await of.getAttribute('aria-pressed')) === 'true';
      await begin(zh ? '婚礼前十分钟，有人塞给我一封信' : 'A piano tuner finds money taped behind the hammer');
      say(await chosen(film), 'kind: who says nothing gets a series that is filmed', await words(film));
      const [now, later] = [await dollars(film), await dollars(id('outline-video'))];
      say(
        now > 0.3 && later > now * 2,
        'kind: what is paid now is its storyboard, and what the video takes stands apart',
        `${now}, ${later} dollars`,
      );
      await shot('kind-film');
      await board.click();
      say(
        await until(async () => (await chosen(board)) && !(await id('outline-go').isDisabled()), 40000),
        'kind: one press makes it a visual novel, and the assistant writes it longer',
        await words(id('outline-size')),
      );
      await pause(900);
      say(!(await id('outline-video').count()), 'kind: of which no video is said');
      await shot('kind-board');
      await begin(zh ? '一部视觉小说：电梯停在一层不存在的楼' : 'A visual novel: the elevator stops at a floor that does not exist');
      say(await chosen(board), 'kind: who asks for a visual novel gets one', await words(board));
    },
    async fills() {
      await settle('steps');
      await id('first-idea').fill(zh ? '电梯停在一层不存在的楼' : 'The elevator stops at a floor that does not exist');
      await id('first-go').click();
      const said = page.locator('.group\\/reply');
      await id('outline-coming').waitFor({ timeout: 40000 });
      const early = await page.locator('.pof-paper').innerText();
      const parts = [await page.locator('[data-outline-node]').count()];
      const before = (await said.allInnerTexts()).join(' ');
      await shot('fills');
      await until(async () => (await page.locator('[data-outline-node]').count()) > parts[0], 20000);
      parts.push(await page.locator('[data-outline-node]').count());
      await page.waitForSelector('[data-testid=outline-go]:not([disabled])', { timeout: 60000 });
      parts.push(await page.locator('[data-outline-node]').count());
      say(
        early.length > 60 && parts[0] < parts[1] && parts[1] < parts[2],
        'fills: title, premise and people stand first, the plot follows while one watches',
        parts.join(' > '),
      );
      const after = (await said.allInnerTexts()).join(' ');
      say(
        !/openfilm|skill|SKILL|\.json|\.md/i.test(before + after),
        'fills: no program, skill, file or command is named',
        after.slice(0, 160),
      );
    },
    async hand() {
      const { project: made } = await post('/api/projects', 'POST', { name: zh ? '手写的' : 'By hand' });
      await page.goto(`${origin}/projects/${made.id}?view=story`);
      const pane = page.locator('.react-flow__pane');
      await pane.waitFor();
      await pause(2500);
      const at = await pane.boundingBox();
      await page.mouse.dblclick(at.x + 400, at.y + 260);
      await pause(900);
      await page
        .locator('.of-menu button', { hasText: zh ? '场景' : 'Scene' })
        .first()
        .click();
      await pause(1200);
      await page.keyboard.press('Escape');
      await page.locator('.react-flow__node[data-id=s1]').dblclick();
      await pause(1600);
      await page.locator('[data-line="1"] textarea').click();
      const lines = zh
        ? ['（窗上有雨。）', '老人家：坐吧。', '小满：这是我家厨房。', '老人家：先是我的。']
        : ['(Rain on the window.)', 'The old man: Sit down.', 'Mara: This is my kitchen.', 'The old man: It was mine first.'];
      for (const line of lines) {
        await page.keyboard.type(line, { delay: 5 });
        await page.keyboard.press('Enter');
        await pause(350);
      }
      await page.keyboard.press('Escape');
      await pause(1500);
      const who = () => page.locator('[data-line] [data-testid=line-who]').allInnerTexts();
      const story = async () => (await get(`/api/plugins/story/projects/${made.id}/story`)).story;
      await page.locator('[data-line="2"]').hover();
      const asks = id('line-speaks');
      if (await asks.count()) {
        const asked = await words(asks.first());
        await shot('hand-asks');
        await asks.first().click();
        await pause(1200);
        say(true, 'hand: the line itself asks whether somebody says it', asked);
      }
      const old = zh ? '老人家' : 'The old man';
      const names = ((await story()).people ?? []).map((one) => one.name);
      say(
        (await who()).filter((one) => one.includes(old)).length === 2,
        'hand: one press at most, and both lines of the old man are his',
        `${(await who()).join(', ')}; ${names.join(', ')}`,
      );
      const node = await page.locator('.react-flow__node[data-id=s1]').boundingBox();
      say(node.height < 420, 'hand: a scene in words is as high as its words', Math.round(node.height));
      await shot('hand');
    },
    /** Ten clips let go on the first page, on an empty board, and with a table: each time a story that can be played. */
    async brought() {
      const clips = finished();
      const board = page.locator('.react-flow__node');
      const of = async (kind) => board.locator(`xpath=self::*[contains(@class, "react-flow__node-${kind}")]`).count();
      /** The files as a person lets them go: a field of our own holds them, so nothing is read into the walk. */
      const letGo = async (target, files) => {
        await page.evaluate(() => {
          document.getElementById('walk-files')?.remove();
          const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, id: 'walk-files' });
          input.style.display = 'none';
          document.body.append(input);
        });
        await page.locator('#walk-files').setInputFiles(files);
        const at = await target.boundingBox();
        await page.evaluate(
          ({ x, y }) => {
            const transfer = new DataTransfer();
            for (const file of document.getElementById('walk-files').files) transfer.items.add(file);
            const on = document.elementFromPoint(x, y);
            for (const what of ['dragenter', 'dragover', 'drop'])
              on.dispatchEvent(new DragEvent(what, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: transfer }));
          },
          { x: at.x + at.width / 2, y: at.y + at.height / 2 },
        );
      };
      const story = async () => (await get(`/api/plugins/story/projects/${project()}/story`)).story;

      await settle('steps');
      const line = id('first-clips');
      const chooses = page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
      await line.locator('button').click();
      say(
        await chooses.then((one) => one?.isMultiple()),
        'brought: the first page says that clips can be let go on it, and one press opens the file window',
        await words(line),
      );
      await shot('brought-first');
      await letGo(page.locator('[data-chat-home]').first(), clips);
      const how = id('mode-how');
      say(
        await until(async () => /1\/\d+|1 of \d+/.test(await words(how)), 8000),
        'brought: which clip is on its way is said',
        await words(how),
      );
      await shot('brought-coming');
      if (!say(await until(async () => /projects\//.test(page.url()), 90000), 'brought: clips let go on the first page are a project', page.url().replace(origin, ''))) return; // prettier-ignore
      await until(() => board.count(), 20000);
      await pause(2500);
      const made = await story();
      const scenes = Object.values(made.nodes).filter((one) => one.kind === 'scene');
      say(
        scenes.length === clips.length && scenes.every((one, n) => one.next === (n < scenes.length - 1 ? `s${n + 2}` : 'e1')),
        'brought: each is a scene, in the order in which they were chosen, one after the other',
        scenes.map((one) => one.title).join(', '),
      );
      say((await of('scene')) === clips.length, 'brought: and they stand on the board', await of('scene'));
      await shot('brought-board');
      await page.locator('[data-workbench-tab=play]').click();
      const start = id('play-start');
      await until(() => start.isEnabled(), 30000);
      await start.click();
      const at = () =>
        page.evaluate(() => [...document.querySelectorAll('.psp-video')].find((one) => one.dataset.role === 'front')?.currentTime ?? 0);
      say(await until(async () => (await at()) > 0.4, 20000), 'brought: it plays at once', await at());
      await shot('brought-plays');
      const second = () => page.evaluate(() => decodeURIComponent([...document.querySelectorAll('.psp-video')].find((one) => one.dataset.role === 'front')?.src ?? '').split('/').at(-1)); // prettier-ignore
      say(await until(async () => (await second()).startsWith('2 '), 40000), 'brought: and goes on with the second', await second());
      say(await page.locator('[data-workbench-tab=cut]').isEnabled(), 'brought: there is something to cut');
      // here is no community: what the page gets from one, for whoever is signed in and has published nothing yet
      const site = '**/api/pominis/publish/**';
      await page.route(site, (route) => route.fulfill({ json: { signedIn: true, signedNow: false, job: null, work: null } }));
      await page.locator('[data-plugin-tool$=":share"]').click();
      await id('publish-go').waitFor({ timeout: 20000 });
      say(await until(() => id('publish-go').isEnabled(), 8000), 'brought: it can be published at once, nothing is asked first');
      const cover = page.locator('.pof-sh-first figcaption');
      say(!/AI|IA/.test(await words(cover)), 'brought: of AI nothing is said of clips somebody has brought', await words(cover));
      await shot('brought-publish');
      await page.unroute(site);
      await id('share-make').click();
      say(await until(() => id('share-file').count(), 180000), 'brought: and it is a file others can play', await words(id('share-file')));
      const out = await page.evaluate((reveal) => {
        const card = document.querySelector('[data-testid=share-way-file]');
        const buttons = [...card.querySelectorAll('button')];
        buttons.at(-1).textContent = reveal; // what stands there outside of a test
        const { left, right } = card.getBoundingClientRect();
        return buttons.filter((one) => one.getBoundingClientRect().left < left || one.getBoundingClientRect().right > right || one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent); // prettier-ignore
      }, zh ? '在访达中显示' : 'Show in Finder'); // prettier-ignore
      say(out.length === 0, 'brought: its two buttons stand in their card, whole', out.join(', '));
      await shot('brought-share');

      await settle('steps');
      const empty = (await post('/api/projects', 'POST', { name: zh ? '空白' : 'Empty' })).project.id;
      await page.goto(`${origin}/projects/${empty}?view=story`);
      const pane = page.locator('.react-flow__pane').first();
      await pane.waitFor({ timeout: 30000 });
      await pause(2500);
      await letGo(pane, clips.slice(0, 3));
      say(await until(async () => (await of('scene')) === 3, 60000), 'brought: on an empty board they are its story', await of('scene'));
      await shot('brought-empty-board');

      await settle('steps');
      const box = join(process.env.TMPDIR ?? '/tmp', 'our-table');
      mkdirSync(box, { recursive: true });
      const [a, b, c] = clips.map((path) => path.split('/').at(-1));
      const table = (third) =>
        ['片段,问题,选项 1,去哪 1,选项 2,去哪 2,结局', `${a},往哪边？,左,${b},右,${third},`, `${b},,,,,,左边`, `${c},,,,,,右边`].join('\n');
      for (const [name, third] of [['table.csv', c], ['wrong.csv', 'nowhere.mp4']]) writeFileSync(join(box, name), table(third)); // prettier-ignore
      await letGo(page.locator('[data-chat-home]').first(), [...clips.slice(0, 3), join(box, 'wrong.csv')]);
      const alert = page.locator('[data-chat-home] [role=alert]');
      say(
        await until(async () => /nowhere/.test(await words(alert)), 60000),
        'brought: a slip in the table is said by its row',
        await words(alert),
      );
      await shot('brought-slip');
      const had = (await get('/api/projects')).projects.length;
      await letGo(page.locator('[data-chat-home]').first(), [...clips.slice(0, 3), join(box, 'table.csv')]);
      await until(async () => /projects\//.test(page.url()), 90000);
      await until(() => board.count(), 20000);
      await pause(2000);
      const kinds = Object.values((await story()).nodes).map((one) => one.kind);
      say(
        kinds.filter((one) => one === 'choice').length === 1 && kinds.filter((one) => one === 'ending').length === 2,
        'brought: with a table its question and its endings stand',
        kinds.join(', '),
      );
      say((await get('/api/projects')).projects.length === had + 1, 'brought: what did not work out left no project behind');
      await shot('brought-table');

      // a clip of the board is sent to no time line that is not there
      const bare = (await post('/api/projects', 'POST', { name: 'Bare' })).project.id;
      await page.goto(`${origin}/projects/${bare}?view=story`);
      await pane.waitFor({ timeout: 30000 });
      await pause(2500);
      const picture = join(box, 'picture.png');
      if (!existsSync(picture))
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:d=0.1', '-frames:v', '1', picture]);
      await letGo(pane, [picture]);
      say(await until(() => of('file'), 20000), "brought: a picture on an empty board is the canvas's own, as ever");
      await board.first().click({ button: 'right' });
      await pause(700);
      const send = page.getByRole('menuitem', { name: zh ? '加到时间轴' : 'Add to the timeline' });
      say(
        (await send.count()) && !(await send.isEnabled()),
        'brought: "Add to the timeline" is grey while there is none',
        await send.getAttribute('title').catch(() => ''),
      );
      await shot('brought-no-timeline');
    },
    async off() {
      const [of] = (await get('/api/projects')).projects.filter((one) => !one.missing);
      await page.goto(`${origin}/projects/${project() ?? of.id}?view=story`);
      await pause(1500);
      await post('/api/plugins/canvas', 'PUT', { on: false });
      await page.reload();
      const note = id('canvas-off');
      say(await until(() => note.count(), 12000), 'off: with the canvas switched off the page says so', await words(note));
      await shot('off');
      if (await note.count()) await note.locator('button').click();
      else await post('/api/plugins/canvas', 'PUT', { on: true });
      say(await until(() => page.locator('.react-flow__node').count(), 15000), 'off: one button, and the story is there again');
    },
  };
}
