/**
 * Three more detours of the walk (walk.mjs), those of an editor: a caption changed in Cut, then its scene changed on the board; a clip of one's
 * own with music; and somebody with finished takes who cuts a scene and puts a choice between two. What becomes of each kind of work there is
 * measured in plugins/story/test/cut/cuts.test.mjs.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const CUT_DETOURS = ['caption', 'clip', 'takes'];

export function cutDetours({ page, id, say, shot, pause, until, get, story, project, settle, tab, zh, origin, folder }) {
  const cue = (n) => page.locator(`[data-block-id="cue:lines.vtt#l${n}"]`).first();
  const title = (n) => cue(n).getAttribute('data-block-title');
  const spoken = async () => (await page.locator('.fixed [role=status], .fixed[role=status]').allInnerTexts()).filter(Boolean).join(' ');
  /** A story of the walk that is drawn: any with pictures in its first scene. */
  const drawn = async () => {
    for (const one of (await get('/api/projects')).projects) {
      const now = (await get(`/api/plugins/story/projects/${one.id}/story`)).story;
      if (now?.studio?.clips?.s1?.pictures?.length) return one.id;
    }
    throw new Error('no story with pictures yet: walk "auto" first');
  };
  const board = async (at) => {
    await page.goto(`${origin}/projects/${at}?view=story`);
    await page.locator('[data-workbench-tab=story]').click();
    await page.locator('.react-flow__node').first().waitFor();
    await pause(1500);
  };
  const near = async (scene) => {
    const card = page.locator(`.react-flow__node[data-id="${scene}"]`);
    const open = card.locator('[data-line] textarea').first();
    for (let n = 0; n < 3 && !(await open.isVisible().catch(() => false)); n += 1) {
      await card.dblclick({ position: { x: 14, y: 14 } });
      await pause(1800);
    }
  };
  const cut = async (scene) => {
    await page.locator(`.react-flow__node[data-id="${scene}"] [data-testid=to-cut]`).click();
    await page.locator(`[data-cut-scene="${scene}"][aria-selected=true]`).first().waitFor({ timeout: 30000 });
    await cue(2).waitFor({ timeout: 30000 });
    await pause(1500);
  };
  /** Files let go on something, as from the Finder. */
  const drop = async (target, files) => {
    const { readFileSync } = await import('node:fs');
    const box = await target.boundingBox();
    const list = files.map(([file, type]) => ({ name: file.split('/').at(-1), type, data: readFileSync(file).toString('base64') }));
    await page.evaluate(
      async ({ x, y, list: all }) => {
        const transfer = new DataTransfer();
        for (const one of all)
          transfer.items.add(new File([Uint8Array.from(atob(one.data), (c) => c.charCodeAt(0))], one.name, { type: one.type }));
        const at = document.elementFromPoint(x, y);
        for (const what of ['dragenter', 'dragover', 'drop']) {
          at.dispatchEvent(new DragEvent(what, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: transfer }));
          await new Promise((done) => setTimeout(done, 150));
        }
      },
      { x: box.x + Math.min(30, box.width / 2), y: box.y + box.height / 2, list },
    );
  };

  return {
    /** Words of a caption changed, the scene changed elsewhere, Cut opened again. */
    async caption() {
      await board(await drawn());
      await near('s1');
      await cut('s1');
      const lines = await page.locator('[data-block-id^="cue:lines.vtt#l"]').evaluateAll((all) => all.map((one) => one.dataset.blockTitle));
      const said = lines.flatMap((words, n) => (words.trim() ? [n + 1] : []));
      if (!say(said.length > 1, 'caption: the words of the scene lie on the time line', said.length)) return;
      const [one, other] = said;
      const mine = zh ? '我改过的字幕' : 'My own words';
      await cue(one).click();
      const box = page.locator('[data-caption-basic] textarea');
      await box.fill(mine);
      await page.keyboard.press('Tab');
      await until(async () => (await title(one)) === mine, 6000);
      await tab('story');
      await near('s1');
      const field = page.locator(`.react-flow__node[data-id="s1"] [data-line="${other}"] textarea`).first();
      await field.click();
      const next = zh ? '这一句是后来改的。' : 'This line was changed later.';
      await field.fill(next);
      await page.keyboard.press('Tab');
      await pause(1800);
      await cut('s1');
      const words = await until(spoken, 6000);
      say(
        await until(async () => (await title(one)) === mine, 10000),
        'caption: changed in Cut it is still there after the scene has changed on the board',
        await title(one),
      );
      say(
        await until(async () => (await title(other)) === next, 6000),
        'caption: and so is what was changed on the board',
        await title(other),
      );
      say(/已合并|goes with it|still there/.test(words ?? ''), 'caption: one sentence says so', words);
      await shot('caption');
    },

    /** A clip from a telephone and music, let go on a scene of one's own. */
    async clip() {
      mkdirSync(folder, { recursive: true });
      const [film, music] = [join(folder, 'my-clip.mov'), join(folder, 'my-song.mp3')];
      const make = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
      if (!existsSync(film))
        make(
          '-f',
          'lavfi',
          '-i',
          'testsrc2=s=640x360:r=24:d=5',
          '-f',
          'lavfi',
          '-i',
          'sine=f=180:d=5',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          film,
        );
      if (!existsSync(music)) make('-f', 'lavfi', '-i', 'sine=f=220:d=30', music);
      const at = await drawn();
      await board(at);
      await near('s1');
      const clip = async () => (await story()).studio.clips.s1;
      const own = (one) => /my-clip.*\.mp4$/.test(one.item);
      await drop(page.locator('.react-flow__node[data-id="s1"] [data-line="2"]').first(), [[film, 'video/quicktime']]);
      say(
        await until(async () => (await clip()).pictures.some((one) => own(one) && one.from === 2), 60000),
        "clip: a clip of one's own let go on a line is there",
        await spoken(),
      );
      await shot('clip');
      await drop(page.locator('.react-flow__node[data-id="s1"] .pb-head').first(), [[music, 'audio/mpeg']]);
      say(
        await until(async () => {
          const now = await story();
          return /my-song/.test(now.studio.music?.[now.nodes.s1.music]?.item ?? '');
        }, 30000),
        'clip: music let go on the scene is its music',
        await spoken(),
      );
      await cut('s1');
      say(await page.locator('[data-block-title="my-clip"]').count(), 'clip: 剪辑 opens it', await page.locator('[data-block-id]').count());
      await shot('clip-cut');
    },

    /** Finished takes, one scene of twelve cuts by a list, a part marked with I and O, and a choice drawn onto a line. */
    async takes() {
      mkdirSync(folder, { recursive: true });
      const takes = ['9 night', '2 gate', '5 bridge'].map((name, n) => {
        const file = join(folder, `${name}.mp4`);
        if (!existsSync(file))
          execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=640x360:r=24:d=${6 + n}`, '-f', 'lavfi', '-i', `sine=f=${200 + 90 * n}:r=48000:d=${6 + n}`, '-vf', `hue=h=${n * 110}`, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', file]); // prettier-ignore
        return file;
      });
      await settle('steps');
      const chooses = page.waitForEvent('filechooser');
      await id('first-clips').locator('button').click();
      await (await chooses).setFiles(takes);
      const cards = page.locator('.react-flow__node-scene');
      await until(async () => (await cards.count()) === 3, 60000);
      await page.evaluate(() => {
        window.walkSaid = [];
        const hear = () => document.querySelectorAll('[role=status]').forEach((one) => window.walkSaid.push(one.innerText));
        new MutationObserver(hear).observe(document.body, { subtree: true, childList: true, characterData: true });
      });
      const at = project();
      const now = async () => (await get(`/api/plugins/story/projects/${at}/story`)).story;
      const { nodes } = await now();
      say(['night', 'gate', 'bridge'].every((name, n) => nodes[`s${n + 1}`].title === name), 'takes: they stand as they were chosen', Object.values(nodes).map((one) => one.title).join(', ')); // prettier-ignore
      await pause(2000);
      const blocks = page.locator('[data-block-id]');
      const open = async (scene) => {
        await page.locator(`.react-flow__node[data-id="${scene}"]`).click();
        await pause(700);
        await id('scene-cut').click();
        await page.locator(`[data-cut-scene="${scene}"][aria-selected=true]`).first().waitFor({ timeout: 30000 });
        await until(() => blocks.count(), 10000);
        await pause(1500);
      };
      await open('s2');
      say((await blocks.count()) === 1 && /gate/.test(await blocks.first().getAttribute('data-block-title')), 'takes: 剪辑 opens with the take on the time line', await blocks.count()); // prettier-ignore

      const list = [...Array(12)].map((_one, n) => [['9 night', '2 gate', '5 bridge'][n % 3], (n * 0.25).toFixed(2), `0:0${(n * 0.25 + 0.5).toFixed(2)}`].join(', ')); // prettier-ignore
      await page.locator('[data-plugin-tool$=":cut-list"]').first().click();
      const text = id('cut-list-text');
      await until(async () => /gate/.test(await text.inputValue()), 8000);
      say(/^2 gate\t0\t7/.test(await text.inputValue()), 'takes: the list opens with the scene as it is', await text.inputValue());
      const use = id('cut-list-use');
      await text.fill(`${list.join('\n')}\n8 nobody, 0, 1`);
      const slips = await until(async () => (await id('cut-list-found').locator('[data-wrong]').count()) === 1 && (await use.isDisabled()), 8000); // prettier-ignore
      say(slips, 'takes: a take nobody has is named, and nothing is cut before it is mended', await use.innerText());
      const inSight = () => page.evaluate(() => { const [one, all] = ['[data-wrong]', 'ol'].map((what) => document.querySelector(`.pof-list ${what}`).getBoundingClientRect()); return one.bottom <= all.bottom + 2; }); // prettier-ignore
      say(await until(inSight, 3000), 'takes: and it is in sight');
      await shot('takes-slip');
      await text.fill(list.join('\n'));
      await until(() => use.isEnabled(), 8000);
      await use.click();
      const done = () => id('cut-list-found').locator('i').first().innerText();
      say(await until(async () => (await done()) === '✓', 120000), 'takes: twelve cuts by one press, exported', await done());
      await shot('takes-list');
      await page.keyboard.press('Escape');
      const pane = async () => Math.round((await page.locator('.pominis-scenes').filter({ visible: true }).first().boundingBox()).y);
      const [cuts, high] = [await until(async () => (await blocks.count()) === 12 && 12, 8000), await pane()];
      say(cuts, 'takes: and they lie on the time line', await blocks.count());
      await page.locator('[data-lane-target]').first().click({ position: { x: 4, y: 4 } }).catch(() => {}); // prettier-ignore
      await page.keyboard.press('Meta+z');
      say(await until(async () => (await blocks.count()) === 1, 8000), 'takes: ⌘Z takes the list back', await blocks.count());
      await page.keyboard.press('Meta+Shift+z');
      say(await until(async () => (await blocks.count()) === 12, 8000), 'takes: and lays it again', await blocks.count());
      await tab('story');
      const card = page.locator('.react-flow__node[data-id="s2"] .pb-far');
      say(await until(async () => /\b6\b/.test(await card.locator('small').innerText()), 8000), 'takes: the map says how long the cut is', await card.innerText()); // prettier-ignore

      await open('s3');
      const inPoint = page.locator(`input[aria-label="${zh ? '入点' : 'In point'}"]`).last();
      await blocks.first().click();
      await inPoint.fill('2s');
      await page.keyboard.press('Enter');
      const long = () =>
        page
          .locator(`input[aria-label="${zh ? '时长' : 'Duration'}"]`)
          .last()
          .inputValue();
      say(await until(async () => /06:00/.test(await long()), 6000), 'takes: the in-point of a whole take is typed, and it begins later', await long()); // prettier-ignore
      await blocks.first().click();
      await page.keyboard.press('Backspace');
      await until(async () => (await blocks.count()) === 0, 6000);
      say((await pane()) === high, 'takes: the pane keeps its height when nothing lies on it', `${high} and ${await pane()}`);
      await page.getByRole('button', { name: zh ? '素材' : 'Assets', exact: true }).first().click(); // prettier-ignore
      const media = page.locator('[data-media-path$="9 night.mp4"]');
      if (!(await media.isVisible().catch(() => false))) await page.getByText('videos', { exact: true }).first().dblclick();
      await media.click();
      await page.locator('[data-source-action=mark-in]').waitFor();
      await pause(900);
      await page.keyboard.press('Space');
      const line = await page.locator('[role=slider][aria-valuemax]').filter({ visible: true }).first().boundingBox();
      for (const [share, key] of [[0.25, 'i'], [0.75, 'o']]) { await page.mouse.click(line.x + line.width * share, line.y + line.height / 2); await page.keyboard.press(key); await pause(200); } // prettier-ignore
      const [from, lane] = [await media.boundingBox(), await page.locator('[data-lane-target]').first().boundingBox()];
      await page.mouse.move(from.x + 50, from.y + 30);
      await page.mouse.down();
      await page.mouse.move(from.x + 30, from.y + 60, { steps: 4 });
      await page.mouse.move(lane.x + lane.width + 80, lane.y + lane.height / 2, { steps: 12 });
      await pause(400);
      await page.mouse.up();
      await until(() => blocks.count(), 8000);
      await page.keyboard.press('Escape');
      await blocks.first().click();
      await pause(600);
      say(/03:0\d$|02:2\d$/.test(await long()), 'takes: what was marked with I and O goes along when the take is dragged out of the list', await long()); // prettier-ignore
      await shot('takes-marked');

      // a scene that is not open is laid by the server; its way back is in the menu above its time line
      const seen = () => blocks.filter({ visible: true }).evaluateAll((all) => all.map((one) => one.dataset.blockTitle).join(', '));
      await page.locator('[data-plugin-tool$=":cut-list"]').first().click();
      await text.fill('s1, 2 gate, 0, 1\ns1, 5 bridge, 1, 2');
      await until(() => use.isEnabled(), 8000);
      await pause(500);
      await use.click();
      await until(async () => (await done()) === '✓', 120000);
      await page.keyboard.press('Escape');
      await page.locator('[data-cut-scene="s1"]').filter({ visible: true }).first().click();
      say(
        await until(async () => /gate.*bridge/.test(await seen()), 15000),
        'takes: a scene that was not open has its cuts, too',
        await seen(),
      );
      const bar = page.locator('[data-plugin-tool$=":use-cut"]').first();
      await until(async () => /✓/.test(await bar.innerText()), 10000);
      await bar.click();
      await page
        .locator('[role=menu]')
        .last()
        .getByText(/恢复上一条时间线|previous timeline/)
        .click();
      say(await until(async () => /^9 night[^,]*$/.test(await seen()), 10000), 'takes: and goes back to what it was', await seen());

      await tab('story');
      await pause(1200);
      const wire = await page.evaluate(() => {
        const path = document.querySelector('.react-flow__edge[data-id^="e:s1:"] path');
        const half = path.getPointAtLength(path.getTotalLength() / 2);
        const on = path.getScreenCTM();
        return { x: half.x * on.a + on.e, y: half.y * on.d + on.f };
      });
      const tool = await id('add-choice').boundingBox();
      await page.mouse.move(tool.x + tool.width / 2, tool.y + tool.height / 2);
      await page.mouse.down();
      await page.mouse.move(tool.x + 30, tool.y - 40, { steps: 5 });
      await page.mouse.move(wire.x + 2, wire.y + 10, { steps: 12 });
      await pause(200);
      say(await page.locator('.react-flow__edge[data-drop]').count(), 'takes: the line shows that it takes the choice');
      await shot('takes-drawn');
      await page.mouse.up();
      const between = await until(async () => {
        const all = (await now()).nodes;
        const one = all[all.s1.next];
        return one.kind === 'choice' && one.options.every((option) => option.to === 's2') && one;
      }, 8000);
      say(between, 'takes: the diamond drawn onto a line stands in between', JSON.stringify(between));
      await shot('takes-choice');
      const said = await page.evaluate(() => window.walkSaid.filter((one) => /已在别处修改|also changed elsewhere/.test(one)));
      say(!said.length, 'takes: nobody else is said to have changed the story', said[0]);
    },
  };
}
