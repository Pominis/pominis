/**
 * The detours of the walk (walk.mjs), which goes straight on and begins each story at an address it has typed, so a dead shelf would pass it unseen.
 * Here one does what a person does besides: begins in every way there is, begins a second story from the list of projects, opens an old one,
 * plays before anything is drawn, opens the outline and wants to leave it, points at a scene and speaks, opens a plugin,
 * has a damaged file, writes in two windows, and begins without an AI. An editor's stand in detours-cut.mjs.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enumerateRoutes } from '../../plugins/story/core.mjs';

/** What the stand-in for the assistant was told (stand-in/bin/claude). */
const LOG = fileURLToPath(new URL('../../.dev/box/tmp/standin.jsonl', import.meta.url));
export const DETOURS = ['first', 'second', 'doors', 'outline', 'speak', 'plugin', 'typed', 'rescue', 'windows'];

export function detours({ page, context, id, words, say, shot, pause, until, get, story, project, tab, settle, zh, origin, service }) {
  const seen = async (what, ms = 12000) =>
    what
      .first()
      .waitFor({ timeout: ms })
      .then(
        () => true,
        () => false,
      );
  const projects = async () => (await get('/api/projects')).projects.filter((one) => !one.missing);
  const text = () => page.locator('body').innerText();
  const card = (node, on = page) => on.locator(`.react-flow__node[data-id="${node}"]`);
  const scenes = async () =>
    Object.entries((await story()).nodes)
      .filter(([, node]) => node.kind === 'scene')
      .map(([node]) => node);
  /** The list of projects, by the way a person has: the home, and "All" beside "My projects". */
  const shelf = async () => {
    await page.goto(origin);
    await box.waitFor();
    await page.locator('.pmh-all').click();
    await page.locator('[data-projects-new]').waitFor();
    await pause(700);
  };
  /** The list at the left put away again: beside it a small window shows less of the board and of a time line. */
  const fold = async () => {
    if (await page.locator('[data-project-sidebar]').count()) await page.locator('[data-project-sidebar-trigger]').first().click();
    await pause(500);
  };
  const board = async (of, on = page) => {
    await on.goto(`${origin}/projects/${of}?view=story`);
    const own = on.locator('[data-workbench-tab=story]');
    await own.waitFor();
    await on.waitForTimeout(600);
    if ((await own.getAttribute('aria-selected')) !== 'true') await own.click();
    /* it opens on the page one was on last */ await on.locator('.react-flow__node').first().waitFor();
    await on.waitForTimeout(1500);
  };
  /** A story of one's own with everything in it, the one that is open if it is one: what somebody comes back to. The example has no outline. */
  const finished = async () => {
    /* every scene drawn: in one that has only its first, a path stops at words that wait for a press */
    const whole = async (one) => {
      if (!(await get(`/api/plugins/story/projects/${one}/story/progress`)).outline?.value) return false;
      const { nodes = {}, studio } = (await get(`/api/plugins/story/projects/${one}/story`)).story ?? {};
      const scenes = Object.keys(nodes).filter((id) => nodes[id].kind === 'scene');
      return scenes.length > 5 && scenes.every((id) => studio?.clips?.[id]?.pictures?.length);
    };
    for (const one of [project(), ...(await projects()).map(({ id: other }) => other)]) if (one && (await whole(one))) return one;
    throw new Error('needs a finished story: walk "auto" first');
  };
  /** What stands in the message box taken out: words not sent stay, over a reload too, and so do those of a turn that was taken back. */
  const empty = async () => {
    await page.locator('[data-prompt-editor]').last().click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await pause(900);
  };
  const speak = async (what) => {
    await empty();
    await page.keyboard.type(what);
    await page.keyboard.press('Enter');
  };
  const quiet = () => page.evaluate((at) => !window.pominisWorking?.[at], project());
  const box = id('first-idea');
  const atBox = () => until(async () => box.evaluate((one) => document.activeElement === one), 8000);
  const way = (which) =>
    page.getByRole('radio', { name: (zh ? ['分步创作', '自动创作'] : ['Step by step', 'Automatic'])[which], exact: true });
  const example = page.locator('[data-browser-item]').filter({ hasText: zh ? '示例' : 'Example' });
  const settings = page.locator('[aria-labelledby=settings-title]');
  /** The menu beside "New project", and one of its ways. (A menu goes when the list behind it is read again: pressed once more then, as one would.) */
  const ways = async () => {
    const menu = page.locator('[role=menu]');
    for (let n = 0; n < 3 && !(await menu.count()); n += 1) {
      await page.locator('[data-projects-new] button').nth(1).click();
      await pause(700);
    }
    return menu.last();
  };
  const choose = async (what) => (await ways()).getByRole('menuitem', { name: what }).click();
  /** A file let go over the page, somewhere beside the box. */
  const drop = (name, type, body) =>
    page.evaluate(
      ([n, t, b]) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File([b], n, { type: t }));
        const on = document.querySelector('[data-chat-home] [data-home-mode=story]');
        for (const kind of ['dragenter', 'dragover', 'drop'])
          on.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer }));
      },
      [name, type, body],
    );
  const SCRIPT = [1, 2, 3, 4, 5, 6]
    .map((n) =>
      zh ? `第${n}场 琴房 夜\n林远：你听见了吗？\n老周：什么都没有。` : `SCENE ${n}. MUSIC ROOM, NIGHT\nANNA\nDid you hear that?`,
    )
    .join('\n\n');

  return {
    /** The first page: OpenFilm's own with our box on it, the page of projects behind it, and every way to begin from there. */
    async first() {
      await settle('steps');
      say(!/key=/.test(page.url()), 'first: the address holds no key', page.url().replace(/key=\w+/, 'key=…'));
      const docked = () => page.locator('header[data-titlebar][data-sidebar-docked]').count();
      const ways_ = await page.locator('[data-chat-home] [data-home-mode]').count();
      say((await box.isVisible()) && ways_ === 3, "first: the box stands on OpenFilm's first page, under its three ways", ways_);
      say(await docked(), 'first: the list at the left is open');
      await shot('first-page');
      if (await docked()) {
        await page.locator('[data-project-sidebar-trigger]').first().click();
        await page.goto(origin);
        await box.waitFor();
        say(!(await docked()), 'first: who closes the list keeps it closed');
        await page.locator('[data-testid=rail-open]').click(); // folded, its signs alone: ours opens it
      }
      const top = await box.boundingBox();
      const size = page.viewportSize();
      await page.setViewportSize({ width: 1280, height: 430 });
      await page.locator('[data-testid=home-mine]').scrollIntoViewIfNeeded();
      say(((await box.boundingBox())?.y ?? top.y) < top.y - 20, 'first: the box goes up with the page as one scrolls');
      await page.setViewportSize({ width: 820, height: 720 });
      await pause(500);
      const over = await page.evaluate(() => {
        const page_ = document.querySelector('[data-chat-home]') ?? document.body;
        return page_.scrollWidth - page_.clientWidth;
      });
      say(over <= 0 && (await box.isVisible()), 'first: in a narrow window nothing stands over the edge', `${over} px`);
      await shot('first-narrow');
      await page.setViewportSize(size);

      await shelf();
      say((await until(() => example.count(), 8000)) === 1, 'first: the example lies on the shelf and says that it is one');
      await shot('shelf-first');
      if (!say(await example.count(), 'first: the example can be pressed')) return;
      const count = (await projects()).length;
      await example.locator('img').click();
      const start = id('play-start');
      if (!say(await seen(start, 20000), 'first: one press and it opens to be played', page.url().replace(origin, ''))) return;
      await until(() => start.isEnabled());
      await start.click();
      say(await until(() => page.locator('.psp-stage :is(.psp-picture, video)').count(), 12000), 'first: and plays');
      await shot('example-plays');
      await tab('story');
      say(await seen(page.locator('.react-flow__node'), 20000), 'first: its board is the tab beside it');
      say((await projects()).length === count, 'first: it is there once, not anew with each press', count);

      await shelf();
      const listed = (await (await ways()).innerText()).split('\n').filter(Boolean);
      say(listed.length >= 4, 'first: the other ways to begin stand in the menu beside "New project"', listed.join(', '));
      await page.keyboard.press('Escape');
      await choose(zh ? '空白画布' : 'Empty board');
      say(
        await until(async () => /projects\//.test(page.url()) && page.locator('.react-flow__pane').count(), 20000),
        'first: an empty board opens',
      );
      await shelf();
      const asks = page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
      await choose(zh ? '从剧本开始' : 'From a script');
      const chooser = await asks;
      if (say(chooser, 'first: "From a script" asks for the file')) {
        await chooser.setFiles({ name: 'tuner.md', mimeType: 'text/markdown', buffer: Buffer.from(SCRIPT) });
        say(await until(async () => /projects\//.test(page.url()), 20000), 'first: and a story begins from it');
      }
      await settle('steps');
      await drop('tuner.txt', 'text/plain', SCRIPT);
      say(await until(async () => /projects\//.test(page.url()), 20000), 'first: a script let go anywhere on the page does the same');
      await settle('steps');
      await drop('song.mp3', 'audio/mpeg', 'x');
      say(await seen(page.locator('[data-chat-home] [role=alert]'), 5000), 'first: a file nobody can read is said to be one');

      await shelf();
      const ask = async (what) => {
        await page
          .locator('[data-projects-new]')
          .focus()
          .catch(() => {});
        await page.keyboard.press('Meta+k');
        await pause(700);
        await page.keyboard.type(what);
        await pause(700);
        await page.keyboard.press('Enter');
      };
      await page.locator('[data-projects-new-folder]').click();
      await pause(700);
      await page.keyboard.press('Enter');
      const drawer = page.locator('[data-browser-item^="folder:"]').first();
      await drawer.dblclick({ position: { x: 40, y: 40 } });
      say(
        !(await box.isVisible()) && (await page.locator('[data-project-starts]').count()) === 1,
        'first: a folder of the shelf shows what is in it, without the box',
      );
      await ask(zh ? '新建项目' : 'New project');
      say(await atBox(), 'first: "New project" leads out of it, to the box');
      await ask(zh ? '新对话' : 'New chat');
      const chat = page.locator('[data-chat-home] [data-home-mode=chat]');
      say(
        await until(
          async () =>
            (await chat.getAttribute('aria-selected')) === 'true' || (await box.evaluate((one) => document.activeElement === one)),
          8000,
        ),
        'first: "New chat" leads to a box of the first page',
      );

      await shelf();
      const key = await example.getAttribute('data-browser-item');
      await example.scrollIntoViewIfNeeded();
      await pause(600);
      const bin = page.getByRole('menuitem', { name: zh ? /删除|回收|废纸篓/ : /Delete|Bin|Trash/ }).last();
      for (let n = 0; n < 3 && !(await bin.count()); n += 1) {
        await example.click({ button: 'right' });
        await pause(500);
      }
      await bin.click();
      await page.locator('[role=dialog][aria-modal=true] button').last().click();
      say(
        await until(async () => !(await page.locator(`[data-browser-item="${key}"]`).count()), 10000),
        'first: the example goes to the bin like any story',
      );
      await shelf();
      await pause(2500);
      say(!(await example.count()) && (await projects()).length > 0, 'first: and stays away', (await projects()).length);
      await choose(zh ? /示例|例子/ : /example/i);
      say(await seen(start, 20000), 'first: the menu still has it for who asks');
    },

    /** A second story, begun where the first one lies; and played as soon as it has words. */
    async second() {
      await shelf();
      const had = (await projects()).length;
      await page.locator('[data-start=new]').first().click();
      const there = say(await atBox(), 'second: "New project" on the shelf leads to the box');
      await shot('new-project');
      await fold();
      say((await projects()).length === had, 'second: no empty project is left behind', `${had} to ${(await projects()).length}`);
      if (!there) await settle('steps');
      await way(0).click();
      await box.click();
      await page.keyboard.type(zh ? '一个调音师在琴键后面发现一沓钱' : 'Ten minutes before the wedding, someone hands me a letter');
      await id('first-go').click();
      const go = (what, ms = 90000) => page.waitForSelector(`[data-testid=${what}]:not([disabled])`, { timeout: ms }).catch(() => null);
      const outline = await go('outline-go');
      if (!say(outline, 'second: its outline stands', (await projects()).length)) return;
      say(!(await page.locator('.pof-paper form').count()), "second: one box to write in beside the outline, the chat's");
      await shot('second-outline');
      await outline.click();
      const looks = await go('draw-looks');
      if (!say(looks, 'second: the story is written')) return;
      await tab('play');
      await until(() => id('play-start').isEnabled());
      await id('play-start').click();
      say(await seen(page.locator('.psp-card')), 'second: it plays in words before anything is drawn');
      await shot('in-words');
      await looks.click();
      const sample = await go('draw-sample');
      if (!say(sample, 'second: the people are drawn while one plays')) return;
      await sample.click();
      if (!say(await go('draw-all'), 'second: the first scene is made')) return;
      await id('next-play').click();
      say(
        await until(
          async () =>
            (await page.locator('.psp-stage .psp-picture').count()) &&
            !(await page.locator('.psp-stage > .psp-card, .psp-stage .psp-card:visible').count()),
          10000,
        ),
        'second: who presses "See the first scene" sees its pictures, not its words',
      );
      await shot('first-scene-seen');
    },

    /** The shelf and the search: an old story is one press away, with its picture. (A menu goes when the list behind it is read again: pressed once more then, as one would.) */
    async doors() {
      const list = await projects();
      const at = await finished();
      const name = list.find((one) => one.id === at).name;
      const others = list.filter((one) => one.id !== at && !one.example && !/^(Untitled|未命名)/.test(one.name));
      const told = [];
      for (const one of others) if ((await get(`/api/plugins/story/projects/${one.id}/story/progress`)).outline?.value) told.push(one);
      const old = told.find((one) => one.name !== name) ?? told[0];
      if (!old) throw new Error('needs two stories: walk "second" first');
      await board(at);
      await shelf();
      const pictures = await until(async () => {
        const wide = await page
          .locator('[data-browser-item^="project:"] img')
          .evaluateAll((all) => all.filter((one) => one.naturalWidth > 0).length);
        return wide > 0 && wide;
      }, 8000);
      say(
        pictures,
        'doors: a story lies on the shelf with a picture of its own',
        `${pictures ?? 0} of ${await page.locator('[data-browser-item^="project:"]').count()}`,
      );
      await shot('shelf');
      const list_ = await (await ways()).innerText();
      say(!/社区|同款|ommunity|emix/.test(list_), 'doors: no way to begin that leads nowhere', list_);
      await page.keyboard.press('Escape');
      await page.locator(`[data-browser-item="project:${old.id}"]`).click();
      await pause(300);
      if (!page.url().includes(old.id))
        await page
          .locator(`[data-browser-item="project:${old.id}"]`)
          .dblclick()
          .catch(() => {});
      say(
        (await until(async () => page.url().includes(old.id), 10000)) &&
          (await seen(page.locator('.react-flow__node, [data-testid=outline-page], [data-testid=play-start], .psp-stage'), 15000)), // where one was last
        'doors: a press on an old story opens it',
        `${old.name}, on ${await page
          .locator('[data-workbench-tab][aria-selected=true]')
          .first()
          .getAttribute('data-workbench-tab', { timeout: 2000 })
          .catch(() => page.url())}`,
      );
      await pause(1500);
      await page.keyboard.press('Meta+k');
      await pause(900);
      const last = page.url();
      const sought = old.name === name ? list.find((one) => one.example)?.name ?? name : name; // another one than the one that is open
      await page.keyboard.type(sought);
      await pause(900);
      await page.keyboard.press('Enter');
      say(
        await until(async () => page.url() !== last && list.some((one) => one.name === sought && page.url().includes(one.id)), 10000),
        'doors: ⌘K finds a story and opens it',
        sought,
      );
      await seen(page.locator('.react-flow__node'));
      const before = (await projects()).length;
      await page.keyboard.press('Meta+k');
      await pause(700);
      await page.keyboard.type(zh ? '新建项目' : 'New project');
      await pause(700);
      await page.keyboard.press('Enter');
      say(
        (await atBox()) && (await projects()).length === before,
        'doors: "New project" in ⌘K inside a story puts the cursor in the box, and makes no empty one',
      );
      await fold();
    },

    /** The outline of a finished story: read, and left again by every way one would try. */
    async outline() {
      await board(await finished());
      const paper = id('outline-page');
      const open = async () => {
        if (!(await paper.count())) await id('outline-open').click();
        await pause(500);
        return paper.count();
      };
      const shut = async (how) => {
        if (!(await open())) return false;
        await how();
        await pause(600);
        const left = !(await paper.count());
        if (!left) {
          await page.keyboard.press('Escape');
          await pause(400);
        }
        return left;
      };
      say(await open(), 'outline: a press on its step opens it');
      await shot('outline');
      say(await shut(() => page.locator('[data-workbench-tab=story]').click()), 'outline: the tab "Story" leads back to the board');
      say(await shut(() => id('outline-open').click()), 'outline: a second press on its step does, too');
      say(
        await shut(() =>
          id('over-close')
            .click({ timeout: 1500 })
            .catch(() => {}),
        ),
        'outline: and there is a button that says so',
      );
      await id('outline-open').click();
      await pause(400);
      await id('people-open').click();
      await pause(500);
      say(await page.locator('.react-flow__node-person').count(), 'outline: from the outline to the people on the board is one press');
      await page.keyboard.press('Escape');
      await pause(400);
    },

    /** The heart of it: point at a scene and say what one wants. */
    async speak() {
      await board(await finished());
      const [, second = 's1'] = await scenes();
      const before = JSON.stringify((await story()).nodes);
      const lines = JSON.stringify((await story()).nodes[second]);
      await card(second).click();
      await pause(700);
      const now_ = await story();
      const title = now_.nodes[second].title;
      const called = typeof title === 'string' ? title : title[now_.languages.default];
      say((await words(id('chosen'))).includes(called), 'speak: the scene one has pressed is named in the message box', called);
      await speak(zh ? '再紧张一点，她没有时间了。' : 'Make it more nervous. She has no time.');
      await until(async () => !(await quiet()), 8000);
      await until(quiet, 40000);
      await pause(1500);
      const after = (await story()).nodes;
      const others = Object.keys(after).filter((one) => JSON.stringify(after[one]) !== JSON.stringify(JSON.parse(before)[one]));
      const wrong = /替身出错|The stand-in failed|Cannot read/.exec(await text())?.[0];
      say(!wrong, 'speak: the answer is no error', wrong ?? '');
      say(
        JSON.stringify(after[second]) !== lines && others.length === 1,
        'speak: that scene has changed, and nothing else',
        others.join(', '),
      );
      await shot('spoken');
      // what was changed stands in one place, under the answer: a press leads there from every tab, Undo takes back that and nothing else
      const [first] = await scenes();
      const changed = id('changed-show').last();
      const led = [];
      for (const from of [() => card(first).click({ position: { x: 6, y: 6 } }), () => tab('play')]) {
        await from();
        await pause(700);
        await changed.click();
        led.push(await until(async () => (await words(id('chosen'))).includes(called) && second, 8000));
      }
      say(
        led.every((one) => one === second),
        'speak: a press on the line under the answer shows that scene, from 试玩, too',
        led.join(', '),
      );
      // both pages of ours bring a sheet of styles: the card has to look the same whichever came last
      const look = () =>
        page.evaluate(() => {
          const box = document.querySelector('.pom-next:not(.is-small)');
          if (!box) return null;
          const { height, backgroundColor } = getComputedStyle(box);
          return `${Math.round(parseFloat(height))} px on ${backgroundColor}`;
        });
      const was = await look();
      await tab('play');
      await pause(1200);
      await tab('story');
      await pause(900);
      const now = await look();
      say(was && now === was, 'speak: the card above the box is as it was, also when 试玩 was open meanwhile', `${was} > ${now}`);
      await shot('card');
      const linesOf = async (of) => (typeof of.text === 'string' ? of.text : of.text[(await story()).languages.default]).split('\n');
      const [old, new_] = [await linesOf(JSON.parse(lines)), await linesOf((await story()).nodes[second])];
      const theirs = new_.findIndex((one, n) => one !== old[n]);
      const own = theirs > 1 ? 0 : new_.length - 1;
      await card(second).dblclick();
      await pause(1800);
      await card(second)
        .locator(`[data-line="${own + 1}"] textarea`)
        .fill(zh ? '（我自己写的。）' : '(I wrote this.)');
      await page.keyboard.press('Tab');
      await pause(1500);
      await page
        .locator('[data-file-changes] button', { hasText: zh ? '撤销' : 'Undo' })
        .last()
        .click();
      await page.locator('[role=alertdialog] button').last().click();
      const undone = await until(async () => (await linesOf((await story()).nodes[second]))[theirs] === old[theirs], 10000);
      const left = await linesOf((await story()).nodes[second]);
      say(
        undone && /我自己写的|I wrote this/.test(left[own]),
        'speak: Undo there takes it back, and what one has written since stays',
        left[own],
      );
      await pause(900);
      say(!(await page.locator('.ps-changed-tag, .pb-labels .is-new').count()), 'speak: no card says any more that it was changed');
      // out of the scene again, as the next one finds it
      await page.locator('.react-flow__pane').click({ position: { x: 6, y: 6 } });
      await page.keyboard.press('Escape');
      await pause(1200);
    },

    /** The example of a plugin (pominis/examples): its tab, also when the project opens on it, and coming from Cut. */
    async plugin() {
      await board(await finished());
      const at = fileURLToPath(new URL('../examples/story-numbers/', import.meta.url));
      const files = readdirSync(at).map((name) => [name, readFileSync(join(at, name)).toString('base64')]);
      const kept = await page.evaluate(async (all) => {
        // brought in and allowed by the calls the window makes for it; the presses are tried in web/test/plugins.test.mjs
        const ask = async (channel, value) =>
          (
            await (
              await fetch(
                `${window.openfilmWeb.base}/ipc/${encodeURIComponent(channel)}?tab=${sessionStorage.getItem('openfilm.tab')}&lang=en`,
                { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify([value]) },
              )
            ).json()
          ).value;
        const folder = await ask('pominis:folder', {
          files: all.map(([name, $bytes]) => ({ path: `story-numbers/${name}`, bytes: { $bytes } })),
        });
        const look = await ask('desktop:skills:preview', { folder });
        const done = await ask('desktop:skills:commit', { id: look.id });
        if (!done?.ok) return JSON.stringify(done);
        const { skills } = await (await fetch('/api/skills')).json();
        const uid = skills.find((one) => one.name === 'story-numbers')?.uid;
        const said = await fetch(`/api/skills/${encodeURIComponent(uid)}/runs`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ on: true }),
        });
        return said.ok || said.status;
      }, files);
      if (!say(kept === true, 'plugin: the example is brought in', kept === true ? '' : kept)) return;
      const own = page
        .locator('[data-workbench-tabs] [role=tab], [data-workbench-tab]')
        .filter({ hasText: zh ? '数字' : 'Numbers' })
        .first();
      const shown = () =>
        until(async () => {
          const said = await page
            .locator('.story-numbers:visible')
            .innerText({ timeout: 800 })
            .catch(() => '');
          return /1/.test(said) && said.replace(/\s+/g, ' ').slice(0, 90);
        }, 9000);
      await page.reload();
      await pause(2500);
      if (!say(await seen(own), 'plugin: it has a tab')) return;
      await own.click();
      const first = await shown();
      const rows = await page.locator('.story-numbers:visible table').first().locator('tbody tr').count();
      const { routes } = enumerateRoutes(await story(), {});
      say(first && rows === routes.length, `plugin: it counts the paths as the Studio does, ${rows} and ${routes.length}`, first);
      await shot('plugin');
      await page.reload();
      const again = await shown();
      say(again, 'plugin: a project that opens on it shows it, too', again);
      // from a scene's time line, which is another project to it, before it was seen anywhere else
      await board(await finished());
      await tab('cut');
      await seen(page.locator('[data-cut-scene]'), 20000);
      await pause(1500);
      await own.click();
      const after = await shown();
      say(
        after === first,
        'plugin: and coming from 剪辑 it is still this story',
        after || (await words(page.locator('.story-numbers'))).slice(0, 120),
      );
      await shot('plugin-after-cut');
    },

    /** What OpenFilm's chat, canvas and list of projects can do since December 23, in this Studio: words not sent yet, a comment on an answer, a picture for other stories, the way to GitHub, a time line without its picture. */
    async typed() {
      const at = await finished();
      await board(at);
      await page.keyboard.press('Escape');
      await pause(900);
      const box = page.locator('[data-prompt-editor]').last();
      const inBox = async () => (await box.innerText()).trim();
      /* OpenFilm's list marks a draft no more since 0.6.1: one goes back to the conversation itself, which lies under its project */
      const title = (await page.locator('[data-conversation-new]').locator('xpath=../..').locator('button').first().innerText()).trim();
      const before = page.locator(`[data-navigation-project-group="${at}"]`).getByText(title, { exact: true });
      const begun = zh ? '第一场再慢一点' : 'The first scene a little slower';
      await empty();
      await page.keyboard.type(begun);
      await pause(900);
      await page.reload();
      await box.waitFor();
      say(
        await until(async () => (await inBox()) === begun, 9000),
        'typed: what was not sent stands in the box after a reload',
        await inBox(),
      );
      if (!(await page.locator('[data-project-sidebar]').count())) await page.locator('[data-project-sidebar-trigger]').first().click();
      await shot('draft');
      await page.locator('[data-conversation-new]').click();
      await pause(1200);
      const fresh = await inBox();
      await before.first().click();
      say(
        fresh !== begun && (await until(async () => (await inBox()) === begun, 6000)),
        'typed: another conversation begins with an empty box, and this one has kept its words',
      );
      await fold();
      await empty();
      await page.reload();
      await box.waitFor();
      await pause(2500);
      say((await inBox()) !== begun, 'typed: taken out of the box it is gone for good', await inBox());

      // a passage of an answer, with a comment sent at once: what is chosen on the board goes with it
      const [first] = await scenes();
      await page.goto(`${origin}/projects/${at}?view=story&scene=${first}`); // the board keeps its place while the list at its left folds: the first scene may stand over the edge
      await card(first).waitFor();
      await pause(1500);
      if ((await words(id('chosen'))) === (zh ? '整个故事' : 'The whole story')) await card(first).click({ position: { x: 20, y: 8 } });
      await pause(600);
      const chosen = await words(id('chosen'));
      const passage = page.locator('[data-role=assistant] [data-selection-anchor=text]').last();
      await passage.scrollIntoViewIfNeeded();
      const where = await passage.boundingBox();
      await page.mouse.move(where.x + 2, where.y + 9);
      await page.mouse.down();
      await page.mouse.move(where.x + 64, where.y + 9, { steps: 6 });
      await page.mouse.up();
      const bar = id('chat-selection-toolbar');
      if (say(await seen(bar, 5000), 'typed: a passage of an answer that is marked can be commented on', await words(bar))) {
        await shot('quote');
        await page.locator('[data-selection-action=quote]').click();
        const comment = zh ? '这里说的是哪一场？' : 'Which scene is this about?';
        const sent = () => (existsSync(LOG) ? readFileSync(LOG, 'utf8') : '').split('\n').filter((one) => one.includes('chat_references'));
        const had = sent().length; // the log goes on from walk to walk
        await id('quote-input').fill(comment);
        await shot('comment');
        await id('quote-input').press('Meta+Enter'); // sent at once; "Done" lays it onto the message
        const told = await until(async () => {
          const all = sent();
          return all.length > had && all.at(-1).includes(comment) && all.at(-1);
        }, 20000);
        say(
          told && told.includes(`#scene=${first}`),
          'typed: the assistant is told the passage, the comment and the scene that is chosen',
          chosen,
        );
        await until(quiet, 60000);
        await pause(800);
        await shot('commented');
      }

      // a picture goes into the library, from the canvas as from a scene
      const saved = (await get('/api/locations')).saved.path;
      const inLibrary = () => (existsSync(saved) ? readdirSync(saved, { recursive: true }).map((one) => one.split('/').at(-1)) : []);
      const row = page.getByRole('menuitem', { name: zh ? /存入资产|保存到资产/ : 'Save to Library' });
      /* the same file a second time is the copy that lies there already: so its name is looked for, and what the page says */
      const keep = async (what, on, file) => {
        const name = file.split('/').at(-1);
        await on.click({ button: 'right' });
        await pause(600);
        await shot('save');
        if (say(await row.count(), `typed: ${what}: the menu offers the library`)) await row.click();
        const told = await seen(page.getByText(zh ? /已存入资产|已保存到资产/ : /Saved to Library/), 9000);
        say(told && inLibrary().includes(name), `typed: ${what}: a copy lies there, and it is said`, name);
        await page
          .getByText(zh ? /已存入资产|已保存到资产/ : /Saved to Library/)
          .waitFor({ state: 'detached', timeout: 12000 })
          .catch(() => {});
      };
      await card(first).dblclick();
      await pause(1800);
      const one = card(first).locator('[data-picture-of]').nth(1);
      const [, nth] = (await one.getAttribute('data-picture-of')).split('.');
      await keep('a picture in a scene', one, (await story()).studio.clips[first].pictures[Number(nth)].item);
      await page.keyboard.press('Escape');
      await pause(1500);
      const picture = Object.values((await story()).studio.clips).flatMap((clip) => clip.pictures ?? [])[0].item;
      const lying = await page.evaluate((path) => {
        const { canvas } = window.pominisBoard;
        canvas.file(path, { x: 0, y: -900 }, { w: 190, h: 338 });
        return canvas.nodes.length;
      }, picture);
      const loose = page.locator('.react-flow__node-file').last();
      if (say(await seen(loose, 6000), 'typed: a picture lies on the board', lying)) {
        await page.keyboard.press('Meta+f');
        await pause(900);
        await page.locator('.pb-list [class*=overflow-y-auto] > button').last().click();
        await page.keyboard.press('Escape');
        await pause(1500);
        await keep('a picture on the board', loose, picture);
        await loose.click();
        await page.keyboard.press('Backspace');
      }

      // a project without its preview: Cut opens at once, and shows the picture when it is asked to
      await shelf();
      const without = page.getByRole('menuitem', { name: zh ? '跳过预览打开' : 'Open without preview' });
      for (let n = 0; n < 3 && !(await without.count()); n += 1) {
        await page.locator(`[data-browser-item="project:${at}"]`).click({ button: 'right' });
        await pause(700);
      }
      await without.click();
      await until(async () => page.url().includes(at), 10000);
      await page.locator('[data-workbench-tab=cut]').waitFor();
      await pause(1500);
      await tab('cut');
      const off = page.locator('[data-preview-paused]:visible');
      if (say(await seen(off, 20000), 'typed: opened without preview, 剪辑 says so', await words(off))) {
        await shot('paused');
        await page.locator('[data-resume-preview]:visible').click();
        await pause(1500);
        await page.reload();
        await page.locator('[data-workbench-tab=cut]').waitFor();
        await pause(4000);
        say(!(await off.count()), 'typed: switched on again it stays on');
      }
      await tab('story');
      await page.keyboard.press('Escape'); // from Cut one comes back into its scene
      await fold();
    },

    /** Somebody has edited story.json and broken it. */
    async rescue() {
      const at = await finished();
      await board(at);
      const { path } = (await projects()).find((one) => one.id === at);
      const file = join(path, 'story/story.json');
      const whole = readFileSync(file, 'utf8');
      try {
        await page.goto(origin);
        await pause(500);
        writeFileSync(file, whole.slice(0, Math.floor(whole.length * 0.6)));
        await page.goto(`${origin}/projects/${at}?view=story`);
        let thought = false;
        const button = page.locator('.ps-state-card button');
        const said = await until(async () => {
          thought ||= Boolean(await id('outline-waiting').count());
          return button.count();
        }, 20000);
        await pause(4500);
        thought ||= Boolean(await id('outline-waiting').count());
        say(said, 'rescue: a damaged file is said to be one', await words(page.locator('.ps-state-card')));
        say(!thought, 'rescue: nobody is told that an outline is being thought of');
        await shot('damaged');
        await button.first().click();
        const window_ = page.locator('[role=dialog]:has([data-history-close])');
        if (!say(await seen(window_, 5000), 'rescue: its button opens the versions')) return;
        const rows = window_.locator('[data-history-version]');
        const many = await until(async () => {
          const n = await window_.locator('aside button, li button, [aria-pressed]').count();
          return n > 3 && n;
        }, 6000);
        await pause(1200);
        await shot('versions');
        say(
          !/No saved versions|没有已保存的版本|暂无已保存的版本|还没有保存/.test(await window_.innerText()),
          'rescue: versions were saved without being asked for',
          many ?? (await rows.count()),
        );
        const list = window_.locator('button[aria-pressed]').filter({ hasText: /\d:\d\d/ });
        let good = false;
        for (let n = 0; n < Math.min(6, await list.count()) && !good; n += 1) {
          await list.nth(n).click();
          good = Boolean(await until(() => page.locator('[data-testid=version][data-state=ok]').count(), 5000));
        }
        if (!say(good, 'rescue: a version shows the story it holds', (await words(id('version'))).slice(0, 120))) return;
        await shot('version');
        const shown = /\d+[^\d\n|]*·[^\n|]*/.exec(await id('version').innerText())?.[0] ?? '';
        const holds = (shown.match(/\d+/g) ?? []).join(' ');
        let back = '';
        await window_
          .getByRole('button', { name: zh ? /恢复此版本/ : /Restore this version/ })
          .last()
          .click();
        await pause(700);
        const sure = page
          .locator('[role=dialog], [role=alertdialog]')
          .last()
          .getByRole('button', { name: zh ? /恢复/ : /restore/i })
          .last();
        if (await sure.count()) await sure.click().catch(() => {});
        say(
          await until(async () => {
            try {
              const all = Object.values(JSON.parse(readFileSync(file, 'utf8')).nodes);
              back = ['scene', 'choice', 'ending'].map((kind) => all.filter((one) => one.kind === kind).length).join(' ');
              return holds && back === holds;
            } catch {
              return false;
            }
          }, 15000),
          'rescue: and brings that version back: as many scenes, choices and endings as it said',
          `${shown} > ${back}`,
        );
        await page.keyboard.press('Escape');
        await pause(800);
        say(
          await seen(page.locator('.react-flow__node'), 8000),
          'rescue: the board has it again',
          await page.locator('.react-flow__node[data-id]').count(),
        );
        await shot('rescued');
      } finally {
        let ok = false;
        try {
          ok = Boolean(JSON.parse(readFileSync(file, 'utf8')).nodes);
        } catch {
          /* still damaged */
        }
        if (!ok && existsSync(path)) writeFileSync(file, whole);
      }
    },

    /** The very first start, and a writer without an AI on the computer: one key, tried at once, and then everything works. Walked in a Studio of its own that has no key and no assistant (walk.sh). */
    async key() {
      const control = (value) => fetch(`${service}/control`, { method: 'POST', body: JSON.stringify(value) });
      await page.goto(origin);
      if (!say(await seen(box), 'key: without an AI the first page is the same')) return;
      say(
        (await until(() => example.count(), 8000)) && (await projects()).length === 1,
        'key: at the first start the example lies on the shelf',
        await words(example),
      );
      await shot('first-start');
      const line = await words(id('no-ai'));
      say(line, 'key: one quiet line says that no AI is there', line);
      const idea = zh ? '婚礼前十分钟，有人塞给我一封信' : 'A piano tuner finds money taped behind the hammer';
      await drop('tuner.txt', 'text/plain', SCRIPT);
      say(await seen(id('one-key'), 5000), 'key: a script without an AI opens the settings');
      await page.keyboard.press('Escape');
      say(/tuner\.txt/.test(await words(id('mode-how'))), 'key: and is not forgotten', await words(id('mode-how')));
      await page.goto(origin);
      await box.click();
      await page.keyboard.type(idea);
      await way(1).click();
      await id('first-go').click();
      if (
        !say(
          await seen(id('one-key'), 5000),
          'key: "Start" opens the settings, and one key for everything stands first',
          await words(id('one-key')),
        )
      )
        return;
      await shot('settings');
      const connect = async (key) => {
        await id('one-key-field').fill(key);
        await id('one-key-go').click();
        return until(
          async () => (await words(page.locator('[data-testid=one-key] [role=alert]'))) || (!(await settings.count()) && 'in'),
          20000,
        );
      };
      const wrong = await connect('sk-or-wrong');
      say(wrong && wrong !== 'in', 'key: a wrong one is said to be wrong', wrong);
      await shot('wrong-key');
      await control({ poor: true });
      const poor = await connect('stand-in-key');
      say(/credit|余额/.test(poor ?? ''), 'key: one without credit, too', poor);
      await control({ poor: false });
      await page.reload();
      await box.waitFor();
      const kept = async () => (await box.evaluate((one) => one.value)) === idea && (await way(1).getAttribute('aria-checked')) === 'true';
      say(await until(kept, 5000), 'key: after a reload the sentence is there, and the way chosen');
      await id('no-ai').locator('button').click();
      await id('one-key').waitFor();
      say((await connect('stand-in-key')) === 'in', 'key: the right one closes the settings');
      await pause(1500);
      say(
        (await kept()) && !(await id('no-ai').count()) && (await projects()).length === 1,
        'key: the sentence waits for "Start", nothing begins by itself',
        await words(id('mode-how')),
      );
      await shot('key-in');
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('openfilm:open-settings', { detail: 'agents' })));
      say(await seen(id('one-key'), 5000), 'key: and the key can be found there afterwards', await words(id('one-key')));
      await shot('settings-after');
      await page.keyboard.press('Escape');
      await way(0).click();
      await id('first-go').click();
      for (const [what, sign] of [
        ['outline-go', 'the outline is written with it'],
        ['draw-looks', 'the story, too, and the people are offered with their price'],
        ['draw-sample', 'they are drawn and heard'],
        ['draw-all', 'and so is the first scene'],
      ]) {
        const there = await page.waitForSelector(`[data-testid=${what}]:not([disabled])`, { timeout: 90000 }).catch(() => null);
        if (!say(there, `key: ${sign}`, (await words(id('next'))).slice(0, 160))) {
          await shot('key-stopped');
          return;
        }
        await pause(400);
        if (what === 'draw-looks') {
          /* the service is gone again: the card leads to OpenFilm's own card for it with one press, and the price is back once it has the key */
          await page.evaluate(() => fetch('/api/providers/openrouter/key', { method: 'DELETE' }));
          await page.reload();
          if (
            !say(
              await seen(id('service-connect'), 20000),
              'key: a story without a picture service says so',
              (await words(id('next'))).slice(0, 160),
            )
          )
            return;
          await id('service-connect').click();
          const card = page.locator('[role=dialog][aria-label=OpenRouter]');
          if (!say(await seen(card, 6000), "key: one press opens OpenFilm's card for the service", await words(card))) return;
          await shot('service');
          await card.getByRole('button', { name: zh ? '连接' : 'Connect', exact: true }).click();
          await card.locator('input[type=password]').fill('stand-in-key');
          await page.keyboard.press('Enter');
          await until(async () => /••••|stand|-key/.test(await words(card)), 8000);
          for (let n = 0; n < 4 && (await page.locator('[role=dialog]').count()); n += 1) {
            await page.keyboard.press('Escape');
            await pause(500);
          }
          const again = await page.waitForSelector('[data-testid=draw-looks]:not([disabled])', { timeout: 20000 }).catch(() => null);
          if (!say(again, 'key: and the pictures are offered with their price again')) {
            await shot('key-stopped');
            return;
          }
          await again.click();
        } else if (what !== 'draw-all') await there.click();
      }
      await shot('key-story');
      const [written, bills] = await Promise.all(['written', 'bills'].map(async (what) => (await fetch(`${service}/${what}`)).json()));
      const steps = written.filter((one) => one.tools);
      say(
        steps.length > 5 && steps.every((one) => one.cached),
        'key: what was read before is not paid again with each step',
        `${steps.length} steps, ${steps.filter((one) => one.cached).length} ask for it, ${steps[0]?.model}`,
      );
      say(
        ['image', 'voice'].every((kind) => bills.some((one) => one.kind === kind)) && bills.every((one) => /\//.test(one.model)),
        'key: pictures and voices came from the same key',
        [...new Set(bills.map((one) => `${one.kind}: ${one.model}`))].join(', '),
      );
    },

    /** The same story in two windows, both written in at the same moment. */
    async windows() {
      const at = await finished();
      await board(at);
      const [first] = await scenes();
      const other = await context.newPage();
      other.setDefaultTimeout(15000);
      await board(at, other);
      const line = (on, n) => card(first, on).locator(`[data-line="${n}"] textarea`);
      for (const on of [page, other]) {
        await card(first, on).dblclick();
        await on.waitForTimeout(1200);
      }
      const now = async () => {
        const { text: said } = (await story()).nodes[first];
        return (typeof said === 'string' ? said : said[(await story()).languages.default]).split('\n');
      };
      let lost = 0;
      for (let round = 1; round <= 4; round += 1) {
        const mine = [`(Left ${round}.)`, `(Right ${round}.)`];
        await Promise.all([line(page, 1).fill(mine[0]), line(other, 3).fill(mine[1])]);
        await Promise.all([page, other].map((on) => on.keyboard.press('Tab').catch(() => {})));
        await pause(3500);
        const said = await now();
        lost += mine.filter((one) => !said.includes(one)).length;
      }
      say(lost === 0, 'windows: both write at once and nobody loses a word', `${lost} of 8 lost`);
      await Promise.all([line(page, 2).fill('(One says this.)'), line(other, 2).fill('(The other says that.)')]);
      await pause(3500);
      const said = (await now())[1];
      const [here, there] = await Promise.all([page, other].map((on) => on.locator('body').innerText()));
      const loser = said.includes('One')
        ? { on: 'the right one', text: there, words: 'The other says that' }
        : { on: 'the left one', text: here, words: 'One says this' };
      const winner = said.includes('One') ? here : there;
      say(
        [loser.text, winner].some((one) => /same line|同一句/.test(one)),
        'windows: the same line in both: it is said, with the words that did not stay',
        `${said} stands`,
      );
      await shot('windows');
      await other.close();
    },
  };
}
