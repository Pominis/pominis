/**
 * A scene of the example becomes a film, by OpenFilm's own nodes and buttons: the shots are laid with one press, made with the next, go to their lines and play.
 * One whole way through the story does, from the line at the foot: three sums, the dearest last, and one "Make all" for its scenes, which says its sum.
 * And by hand, as one may do it on the canvas: a picture drawn out of its line, the plus beside it, a video with the line in its words. And a video for a scene of
 * pictures, asked for in the scene. (walk.mjs)
 */
import { enumerateRoutes } from '../../plugins/story/core.mjs';

export const FILM_DETOURS = ['film', 'series', 'way', 'byhand', 'onepicture', 'scenevideo'];

export function filmDetours({ page, id, words, say, shot, pause, until, story, zh, origin, service }) {
  const card = (node) => page.locator(`.react-flow__node[data-id="${node}"]`);
  const bills = async () => (await (await fetch(`${service}/bills`)).json()).filter((one) => one.kind === 'video').length;
  const clip = async () => (await story()).studio.clips.s1;
  let at = '';
  /** The example as it came: one that an earlier walk has made a film of goes to the bin first. */
  const open = async () => {
    await page.goto(origin);
    await id('first-idea').waitFor();
    at = await page.evaluate(
      async (language) => {
        const ask = async (path, method, body) =>
          (await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();
        const lay = async () => (await ask('/api/plugins/story/sample', 'POST', { language })).project.id;
        const had = await lay();
        await ask(`/api/projects/${had}`, 'DELETE').catch(() => {});
        return lay();
      },
      zh ? 'zh' : 'en',
    );
    await page.goto(`${origin}/projects/${at}?view=story`);
    await page.locator('[data-workbench-tab=story]').click();
    await card('s1').waitFor();
    await pause(1500);
  };
  const near = async () => {
    for (let n = 0; n < 2; n += 1) await page.keyboard.press('Escape'), await pause(700);
    const line = card('s1').locator('[data-line] textarea').first();
    for (let n = 0; n < 4 && !(await line.isVisible().catch(() => false)); n += 1) {
      await card('s1').dblclick({ position: { x: 14, y: 14 } });
      await pause(1800);
    }
  };
  /** How far the voice of each line is ahead of the picture that moves with it, in milliseconds, from their own clocks while the scene plays; and two looks at the picture under the choice. */
  const played = async () => {
    await page.evaluate(() => {
      window.walkLips = {};
      const on = (window.walkOn = (window.walkOn ?? 0) + 1);
      const look = () => {
        if (window.walkOn !== on) return;
        const voice = window.walkVoice;
        const film = document.querySelector('.psp-picture[data-moving]:not([data-ahead]) video[data-seen]');
        if (voice && film && !voice.paused && !film.paused && !film.ended && film.currentTime > 0.15 && voice.currentTime > 0.15) {
          const file = decodeURI(film.currentSrc.split('/').pop().split('?')[0]);
          const from = Number(/-from-(\d+)\.mp4$/.exec(file)?.[1] ?? 0) / 1000;
          (window.walkLips[file] ??= []).push(Math.round((voice.currentTime - from - film.currentTime) * 1000));
        }
        requestAnimationFrame(look);
      };
      look();
    });
    const asked = await until(async () => (await page.locator('.psp-choice-slot button').count()) > 0, 60000);
    const lips = await page.evaluate(() =>
      Object.entries(window.walkLips).map(([file, all]) => {
        const sorted = all.toSorted((a, b) => a - b);
        return [file, sorted[sorted.length >> 1], sorted.length];
      }),
    );
    return { asked, lips };
  };
  return {
    async film() {
      await page.addInitScript(() => {
        const { play } = HTMLMediaElement.prototype;
        HTMLMediaElement.prototype.play = function (...given) {
          if (this instanceof HTMLAudioElement) window.walkVoice = this;
          return play.apply(this, given);
        };
      });
      await open();
      await near();
      const button = card('s1').locator('[data-testid=scene-film]');
      const offered = await until(async () => (await button.count()) && (await words(button)), 30000);
      say(
        /3/.test(offered ?? '') && /\$0\.\d\d/.test(offered),
        'film: a scene says how many shots it is as a film, and about how much',
        offered,
      );
      say(!/\d\/\d/.test(await words(id('step-film'))), 'film: nothing is counted before that', await words(id('step-film')));
      await shot('film-offered');
      const [paid, was] = [await bills(), await clip()];
      await button.click();
      const all = page.getByRole('button', { name: zh ? '全部生成' : 'Make all', exact: true });
      say(
        await until(async () => (await card('film-s1').count()) && (await all.first().isVisible()), 15000),
        "film: one press, and the shots lie on the board with OpenFilm's own button over them",
      );
      say(
        await until(
          async () => /衔接不连贯|does not match the still scenes/.test(await words(page.locator('.fixed > .fixed[role=status]'))),
          5000,
        ),
        'film: one scene alone, and one sentence says how that looks',
        await words(page.locator('.fixed > .fixed[role=status]')),
      );
      await pause(1800);
      say((await bills()) === paid, 'film: nothing was paid for that');
      const sum = async () => words(id('make-sum'));
      say(await until(async () => /\$0\.75/.test(await sum()), 8000), 'film: "Make all" says what it will come to', await sum());
      say(
        (await page.locator('.react-flow__node[data-id^="film-s1-"]').count()) === 12,
        'film: three rows of words with their recording, picture and video',
      );
      say(/0\/9/.test(await words(id('step-film'))), 'film: from now on the line at the foot counts', await words(id('step-film')));
      await page.keyboard.press('Escape');
      await pause(300);
      await page.keyboard.press('Escape');
      await pause(1500);
      const lie = await page.evaluate(() => {
        const all = [...document.querySelectorAll('.react-flow__node')]
          .filter(({ dataset }) => /^film-s\w+$|^(person|place|loose):|^[a-z]+\d+$/.test(dataset.id))
          .map((node) => ({ id: node.dataset.id, ...JSON.parse(JSON.stringify(node.getBoundingClientRect())) }));
        const on = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        return { count: all.length, on: all.flatMap((a, n) => all.slice(n + 1).flatMap((b) => (on(a, b) ? [`${a.id} on ${b.id}`] : []))) };
      });
      say(
        lie.count > 20 && !lie.on.length,
        'film: they lie beside the story and its people, nothing on anything',
        lie.on.join(', ') || lie.count,
      );
      await shot('film-beside');
      await card('film-s1').locator('.cv-group-head').first().click();
      await shot('film-laid');
      await all.first().click();
      const done = await until(async () => {
        const { voices, pictures } = await clip();
        return Object.values(voices[zh ? 'zh' : 'en']).filter((one) => one.includes('/own/voice-')).length === 3 && pictures;
      }, 90000);
      say(done && (await bills()) === paid + 3, 'film: made side by side, all three are at their lines');
      say(
        done &&
          JSON.stringify(done.map(({ item, from, at: when }) => [item, from, when])) ===
            JSON.stringify(was.pictures.map(({ item, from, at: when }) => [item, from, when])),
        'film: every other picture is where it was',
      );
      await pause(2500);
      await shot('film-made');
      say(/1\/9/.test(await words(id('step-film'))), 'film: one scene of nine', await words(id('step-film')));
      // one step back and on again
      const count = async () => Object.values((await clip()).voices[zh ? 'zh' : 'en']).filter((one) => one.includes('/own/voice-')).length;
      await page.locator('[data-studio-canvas]').first().focus();
      await page.keyboard.press('Meta+z');
      const less = await until(async () => (await count()) === 2, 15000);
      await page.keyboard.press('Meta+Shift+z');
      say(!(await id('story-checks-chip').count()), 'film: nothing of it asks for a decision', await words(id('status')));
      say(
        less && (await until(async () => (await count()) === 3, 15000)),
        'film: ⌘Z takes one shot back from its line, and it comes again',
      );
      await near();
      await pause(1500);
      say(await until(async () => !(await button.count()), 8000), 'film: the button is gone when nothing is left to do');
      await shot('film-scene');
      await card('s1').locator('[data-testid=play]').click();
      await page.locator('.psp-stage').waitFor();
      const start = id('play-start');
      if (await start.isVisible().catch(() => false)) await start.click();
      const { asked, lips } = await played();
      const spoken = lips.filter(([file]) => !/^[0-9a-f]{12}\.mp4$/.test(file));
      say(
        spoken.length === 3 && spoken.every(([, off]) => Math.abs(off) <= 80),
        'film: voice and lips begin together, also where the picture comes later in its line',
        spoken.map(([file, off]) => `${off} ms ${/-from-/.test(file) ? '(later)' : ''}`).join(', '),
      );
      const over = await until(async () => page.locator('.psp-picture[data-over]').count(), 12000);
      const still = async () =>
        page.locator('.psp-pictures').evaluate((one) => getComputedStyle(one.querySelector('[data-over]')).transform);
      const one = over && (await still());
      await pause(3000);
      say(asked && over && one !== (await still()), 'film: the clip has ended, and the picture goes on moving while the choice waits');
      await shot('film-choice');
    },
    /** A new series from its first sentence to a film: its storyboard is called one, and one press more leads to its video, with a price; nothing is filmed before "Make all". */
    async series() {
      await page.goto(origin);
      await page.evaluate(() => localStorage.setItem('pominis.mode', 'steps'));
      await page.goto(origin);
      await id('first-idea').fill(zh ? '灯塔看守人收到姐姐的信' : 'A lighthouse keeper gets a letter from her sister');
      await id('first-go').click();
      const first = await bills();
      for (const what of ['outline-go', 'draw-looks', 'draw-sample', 'draw-all']) {
        const there = await page.waitForSelector(`[data-testid=${what}]:not([disabled])`, { timeout: 120000 }).catch(() => null);
        if (!there) return say(false, `series: ${what} is there`, await words(id('next')));
        await pause(500);
        await there.click();
      }
      const last = id('next');
      const go = page.locator('[data-testid=next][data-kind=done] [data-testid=to-video]:not([disabled])');
      await until(async () => (await go.count()) && /\$/.test(await words(go)), 150000);
      await pause(2500); // as long as a hand takes: the last voices are measured when everything is made, and the sum follows
      say(
        /分镜已完成|Storyboard complete/.test(await words(last)),
        'series: its pictures and voices are a storyboard, and no finished work',
        await words(last),
      );
      say((await go.getAttribute('class')) === 'is-go', 'series: the first button turns it into video, with its price', await words(go));
      say((await bills()) === first, 'series: nothing was filmed on the way there');
      await shot('series-board');
      await go.click();
      const them = page.locator('[data-testid=make-them], [data-testid=make-sum]').first();
      say(
        await until(async () => them.isVisible(), 20000),
        "series: the shots lie on the board, with OpenFilm's own button",
        await words(them),
      );
      const dollars = (text) => /\$([\d.]+)/.exec(text)?.[1];
      const [button, sum] = [dollars(await words(go)), await until(async () => dollars(await words(them)), 10000)];
      say(button === sum, 'series: for the sum that stood on the button', `${button} ${sum}`);
      say((await bills()) === first, 'series: which has made nothing yet');
      await shot('series-laid');
      const shots = await page.locator('.react-flow__node[data-id^="film-s"][data-id$="-video"]').count();
      await id('make-them').click();
      say(
        await until(async () => /已完成|Done/.test(await words(last)) && !/分镜已完成|Storyboard/.test(await words(last)), 200000),
        'series: once one way through it is video it is done',
        await words(last),
      );
      await shot('series-done');
      say((await bills()) === first + shots, 'series: each shot was made once', `${(await bills()) - first} of ${shots}`);
      /* the path that is video, played from its beginning: every picture that is seen moves */
      const { nodes, studio, ...told } = await story();
      const isScene = (one) => nodes[one].kind === 'scene';
      const path = enumerateRoutes({ ...told, nodes, studio }).routes.find((one) =>
        one.nodes.filter(isScene).every((one) => studio.clips[one]?.pictures?.every(({ video }) => video)),
      );
      if (!path) return say(false, 'series: every picture of one path moves');
      const picks = path.key.split('-');
      await id('next-play').first().click();
      await page.evaluate(() => {
        window.walkSeen = { stills: [], films: [] };
        const look = () => {
          for (const one of document.querySelectorAll('.psp-pictures > .psp-picture:not([data-ahead])')) {
            const still = one.tagName === 'IMG';
            const file = decodeURI((still ? one.src : one.querySelector('video')?.src ?? '').split('/').pop().split('?')[0]);
            const list = window.walkSeen[still ? 'stills' : 'films'];
            if (file && list.at(-1) !== file) list.push(file);
          }
          requestAnimationFrame(look);
        };
        look();
      });
      const choices = path.nodes.filter((one) => nodes[one].kind === 'choice');
      for (const [n, one] of choices.entries()) {
        const slot = page.locator('.psp-choice[data-state=open] .psp-option');
        if (!(await until(async () => (await slot.count()) > 0, 90000))) return say(false, `series: ${one} is asked`);
        if (!n) await shot('series-asked');
        const pick = slot.nth(nodes[one].options.findIndex((option) => option.id === picks[n]));
        /* a press in the very first moment is none: an answer comes under a finger that was on its way elsewhere */
        await until(async () => (await pick.click({ timeout: 1000 }).catch(() => {}), await pause(700), !(await slot.count())), 8000);
      }
      const { title } = nodes[path.endingId];
      const over = await until(async () => (await words(page.locator('.pof-phone'))).includes(title), 90000);
      const { stills, films } = await page.evaluate(() => window.walkSeen);
      const all = path.nodes.filter(isScene).flatMap((one) => studio.clips[one].pictures);
      say(over && !stills.length, 'series: that path is played to its ending, and no still picture is seen on it', JSON.stringify(stills));
      say(films.length === all.length, 'series: every clip of it was seen', `${films.length} of ${all.length}`);
      await shot('series-played');
    },
    async way() {
      await open();
      const row = (name) => page.locator(`#ctxmenu-${name}`);
      const dollars = (text) => Number(/\$([\d.]+)/.exec(text)?.[1]);
      say(
        /转为视频|Convert to video/.test(await words(id('film-ways'))),
        'way: a finished storyboard has it at its foot',
        await words(id('film-ways')),
      );
      await id('film-ways').click();
      await until(async () => row('all').count(), 30000);
      const rows = await Promise.all(['scene', 'way', 'all'].map((name) => words(row(name))));
      const sums = rows.map(dollars);
      say(sums[0] < sums[1] && sums[1] < sums[2], 'way: this scene, one whole way, everything, the dearest last', rows.join(' / '));
      await shot('way-menu');
      const [paid, was] = [await bills(), await story()];
      await row('way').click();
      const them = id('make-them');
      say(
        await until(async () => them.isVisible(), 20000),
        'way: its scenes lie on the board, chosen together, with one "Make all" over them',
      );
      const same = await until(async () => dollars(await words(them)) === sums[1] && (await words(them)), 10000);
      say(same, 'way: which says the same sum', same || (await words(them)));
      say((await bills()) === paid, 'way: nothing was paid for that');
      await pause(900);
      await shot('way-laid');
      const count = Number(/(\d+)/.exec(rows[1].replace(/^[^|]*\|/, ''))?.[1]);
      await them.click();
      const own = async () => {
        const { clips } = (await story()).studio;
        return Object.entries(clips).filter(([, { voices }]) =>
          Object.values(voices?.[zh ? 'zh' : 'en'] ?? {}).some((one) => one.includes('/own/voice-')),
        ).length;
      };
      const groups = await page
        .locator('.react-flow__node[data-id^="film-s"]')
        .evaluateAll((all) => all.filter(({ dataset }) => /^film-s\d+$/.test(dataset.id)).length);
      say(
        await until(async () => (await own()) >= groups && (await bills()) === paid + count, 180000),
        'way: made with that press, every scene of it has its films',
        `${await own()} scenes, ${(await bills()) - paid} of ${count} shots`,
      );
      await pause(2500);
      await shot('way-made');
      say(new RegExp(`${await own()}/`).test(await words(id('step-film'))), 'way: the foot counts them', await words(id('step-film')));
      say(Object.keys((await story()).nodes).length === Object.keys(was.nodes).length, 'way: nothing else of the story has changed');
      await page.keyboard.press('Meta+k');
      await page.keyboard.type(zh ? '转为视频' : 'Convert to video');
      await pause(700);
      await page.keyboard.press('Enter');
      say(await until(async () => row('all').count(), 30000), 'way: ⌘K opens it, too');
      const after = await words(row('all'));
      say(dollars(after) < sums[2], 'way: what is made is not offered again', `${rows[2]} > ${after}`);
      await page.keyboard.press('Escape');
      await page.goto(origin);
      await id('first-idea').waitFor();
      await page.locator(`[data-browser-item="project:${at}"]`).click({ button: 'right' });
      await page.getByRole('menuitem', { name: zh ? '转为视频' : 'Convert to video' }).click();
      say(await until(async () => row('all').count(), 40000), "way: and so does a project's menu on the shelf");
      await page.keyboard.press('Escape');
    },
    async byhand() {
      await open();
      await near();
      const [scene, before] = [card('s1'), await clip()];
      const [at_, line] = zh ? ['zh', '到您家，还有两盏灯。今晚要关一盏。'] : ['en', 'Two lights left before yours. One goes off tonight.'];
      const spoken = async () => Object.entries((await clip()).voices[at_]).find(([whole]) => whole.endsWith(line))?.[1];
      const [box, frame, view] = [
        await scene.locator('[data-line="2"] [data-picture-of]').last().boundingBox(),
        await scene.boundingBox(),
        page.viewportSize(),
      ];
      // drawn out of the frame, onto the bare board
      const free = { x: Math.max(24, frame.x - 16), y: Math.min(view.height - 150, box.y + 60) };
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let n = 1; n <= 12; n += 1) await page.mouse.move(from.x + ((free.x - from.x) * n) / 12, from.y + ((free.y - from.y) * n) / 12);
      await page.mouse.up();
      const lies = page.locator('.react-flow__node-file').last();
      const out = await until(async () => (await clip()).pictures.length === before.pictures.length - 1 && (await lies.count()), 10000);
      if (!say(out, 'byhand: a picture drawn out of its line lies on the board')) return;
      await page.keyboard.press('Escape');
      await pause(1200);
      const lying = await lies.boundingBox();
      await page.mouse.move(lying.x + lying.width / 2, lying.y + lying.height / 2);
      await lies.locator('.react-flow__handle-right[data-handleid=out]').click({ force: true });
      const menu = page.locator('[data-canvas-add-menu]');
      await menu.waitFor();
      await menu.getByText(zh ? '视频' : 'Video', { exact: true }).click();
      const field = page.getByPlaceholder(zh ? /描述镜头/ : /Describe how the camera/);
      await field.waitFor();
      await field.fill(zh ? `老人慢慢俯下身，低声说：“${line}”` : `The old man bends down and says quietly: “${line}”`);
      say(/9:16/.test(await page.locator('body').innerText()), 'byhand: a new video stands upright, as the story does');
      await shot('byhand-asked');
      const paid = await bills();
      await page.keyboard.press('Meta+Enter');
      const came = await until(async () => /\/own\/voice-/.test((await spoken()) ?? '') && spoken(), 60000);
      const { pictures } = await clip();
      say(
        came && (await bills()) === paid + 1 && pictures.length === before.pictures.length && /-from-\d+\.mp4$/.test(pictures[3].video),
        'byhand: the plus beside it, a video, the line in its words, the button: it stands at its line again, and speaks',
        pictures[3].video,
      );
      await field.click();
      await page.keyboard.press('End');
      await page.keyboard.type(zh ? '，然后不动。' : ' Then he is still.');
      await page.keyboard.press('Meta+Enter');
      const other = await until(async () => (await spoken()) !== came && spoken(), 60000);
      say(other, 'byhand: made once more, the newer one plays');
      const stack = page.locator('.react-flow__node:not(.react-flow__node-scene) button[aria-expanded]').first();
      await stack.click();
      await page
        .getByTitle(zh ? /第 1 版/ : /Version 1 of 2/)
        .first()
        .click();
      say(
        await until(async () => (await spoken()) === came, 20000),
        'byhand: the older version, chosen on its node, is the one that plays',
      );
      await shot('byhand-version');
    },
    async onepicture() {
      await open();
      await near();
      const scene = card('s1');
      const before = await clip();
      await scene.locator('[data-line="4"] [data-picture-of]').last().click(); // the box on her knees
      const move = id('picture-move');
      const offered = await until(async () => (await move.count()) && (await words(move)), 20000);
      say(/\$0\.\d\d/.test(offered ?? ''), 'onepicture: 添加动态 says what it costs', offered);
      await shot('onepicture-bar');
      const paid = await bills();
      await move.click();
      const video = page.locator('.react-flow__node[data-id^="film-s1-"][data-id$="-video"]');
      say(await until(async () => video.count(), 15000), 'onepicture: it lies on the board, words, picture and video');
      const make = page.getByRole('button', { name: zh ? '生成' : 'Make', exact: true }).last();
      await until(async () => make.isVisible().catch(() => false), 10000);
      await pause(1500);
      const [button, board] = [await make.boundingBox(), await page.locator('[data-studio-canvas]').first().boundingBox()];
      say(
        button &&
          button.x + button.width < board.x + board.width &&
          button.y + button.height < board.y + board.height &&
          (await bills()) === paid,
        "onepicture: OpenFilm's own panel is open on it, whole on the board, and nothing was paid",
      );
      await shot('onepicture-panel');
      await make.click();
      const film = await until(async () => {
        const { pictures } = await clip();
        const one = pictures.find(
          ({ item, video: now }, n) => now && now !== before.pictures[n]?.video && item === before.pictures[n].item,
        );
        return one && one.video;
      }, 60000);
      say(film && (await bills()) === paid + 1, 'onepicture: made, it moves at its line', film);
      // from the board to Cut: it arrives at the end of the scene, where OpenFilm's own film beside the scenes would be empty
      await video.click({ button: 'right', position: { x: 40, y: 60 } });
      await page.getByRole('menuitem', { name: zh ? '加到时间轴' : 'Add to the timeline' }).click();
      const name = film.split('/').pop().replace('.mp4', '');
      say(
        await until(async () => page.locator('[data-page-front]').getByText(name).count(), 30000),
        'onepicture: 加到时间轴 brings it to the end of the scene that 剪辑 opens',
      );
      await shot('onepicture-cut');
    },
    async scenevideo() {
      await open();
      await near();
      const paid = await bills();
      await card('s1').getByTestId('form-film').click();
      await page
        .locator('.pb-ways-in')
        .getByRole('button', { name: zh ? 'AI 生成视频' : 'Generate video', exact: true })
        .click();
      const video = page.locator('.react-flow__node[data-id^="film-s1-"][data-id$="-video"]');
      const came = await until(async () => (await video.count()) && (await video.getAttribute('data-id')), 15000);
      say(came, 'scenevideo: the card lies on the board as a shot of the scene does');
      if (!came) return;
      const part = (what) => page.locator(`.react-flow__node[data-id="${came.replace(/video$/, what)}"]`);
      const { item } = (await clip()).pictures[0];
      const told = (await part('words').innerText()).trim();
      say(
        (await part('picture').innerHTML()).includes(item.split('/').pop().slice(0, 12)) && told.length > 10,
        'scenevideo: it begins with the first picture of the scene, and with what happens there',
        told,
      );
      const make = page.getByRole('button', { name: zh ? '生成' : 'Make', exact: true }).last();
      await until(async () => make.isVisible().catch(() => false), 10000);
      await pause(1500);
      const boxes = await page.evaluate(
        (ids) => ids.map((id) => document.querySelector(`.react-flow__node[data-id="${id}"]`).getBoundingClientRect().toJSON()),
        [came, ...Object.keys((await story()).nodes)],
      );
      const [lies, ...cards] = boxes;
      say(
        !cards.some((one) => lies.left < one.right && one.left < lies.right && lies.top < one.bottom && one.top < lies.bottom) &&
          (await bills()) === paid,
        'scenevideo: it lies over no card of the story, and nothing was paid',
      );
      await shot('scenevideo-panel');
      await make.click();
      const film = await until(async () => (await clip()).source?.item, 60000);
      say(film && (await bills()) === paid + 1, 'scenevideo: made, it is the video of the scene', film);
      await shot('scenevideo-made');
    },
  };
}
