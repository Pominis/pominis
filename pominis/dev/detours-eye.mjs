/** Ours to the eye (walk.mjs): `eye` goes through what one meets besides the story, the menu under the name, every page of the settings, plugins, connectors, the library, ⌘K, and what an assistant reads, and looks for a name that is not ours; the licences are where it stands. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
export const EYE_DETOURS = ['eye'];

export function eyeDetours({ page, id, words, say, shot, pause, until, zh, origin, root }) {
  const theirs = /.{0,40}(?<![\w./-])open ?film(?![\w/-]).{0,40}/i;
  /** All a person can read in what is open, with what a pointer or a reader for the blind is told. */
  const seen = () =>
    page.evaluate(() => {
      const said = [document.title, document.body.innerText];
      for (const one of document.querySelectorAll('[title],[aria-label],[placeholder],[alt]'))
        for (const name of ['title', 'aria-label', 'placeholder', 'alt']) said.push(one.getAttribute(name) ?? '');
      return said.join('\n');
    });
  const clean = async (where) => {
    const found = theirs.exec(await seen());
    return say(!found, `eye: ${where}, our name only`, found?.[0] ?? '');
  };
  return {
    async eye() {
      await page.goto(origin);
      await id('first-idea').waitFor();
      await pause(1500);
      await clean('the first page');
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('openfilm:open-settings', { detail: 'general' })));
      const window_ = page.locator('[role=dialog]').first();
      await window_.waitFor();
      const places = window_.locator('nav button, aside button').filter({ has: page.locator('svg') });
      const many = await places.count();
      for (let n = 0; n < many; n += 1) {
        const name = (await places.nth(n).innerText()).trim();
        if (!name) continue;
        await places.nth(n).click();
        await pause(700);
        await clean(`Settings, ${name}`);
      }
      await places.first().click();
      await pause(500);
      const open = id('licences-open');
      await open.scrollIntoViewIfNeeded();
      say(/Pominis Studio 0\.\d/.test(await window_.innerText()), 'eye: About says which Studio this is');
      await shot('eye-about');
      await open.click();
      const list = id('licences').locator('details');
      say(await until(async () => (await list.count()) > 100, 8000), 'eye: the licences of everything in it', await list.count());
      const one = list.filter({ hasText: /^OpenFilm \d/ }).first();
      await one.locator('summary').click();
      const text = await one.locator('pre').innerText();
      say(
        text.startsWith(readFileSync(join(root, 'packages/openfilm/LICENSE'), 'utf8').trim()),
        "eye: OpenFilm's among them, its copyright and licence whole",
        text.slice(0, 60),
      );
      await one.scrollIntoViewIfNeeded();
      await shot('eye-licences');
      await page.keyboard.press('Escape');
      await pause(300);
      say((await id('licences').count()) === 0 && (await window_.count()) === 1, 'eye: Escape closes them alone');
      await page.keyboard.press('Escape');
      await pause(500);
      // plugins and connectors, one page of each
      await page.keyboard.press('Meta+k');
      await pause(600);
      await clean('⌘K');
      await page.keyboard.type(zh ? '插件' : 'Plugins');
      await pause(600);
      await page.keyboard.press('Enter');
      await pause(2500);
      await clean('Plugins');
      await shot('eye-plugins');
      for (const name of zh ? ['剪辑', 'Blender', 'Notion'] : ['Cut', 'Blender', 'Notion']) {
        const card = page.locator('button, [role=button], a').filter({ hasText: new RegExp(`^${name}`) });
        if (!(await card.count())) continue;
        await card.last().click();
        await pause(1500);
        await clean(`the page of ${name}`);
        await shot(`eye-${name}`);
        await page.goBack().catch(() => {});
        await pause(900);
      }
      // what an assistant is told, with the very program it runs
      const bin = join(root, '.dev/box/data/home/web/bin');
      const run = (...args) =>
        execFileSync(join(bin, args.shift()), args, {
          encoding: 'utf8',
          env: { ...process.env, OPENFILM_AGENT: 'app:walk', OPENFILM_RUN: 'pominis' },
        });
      const prompt = run('pominis');
      say(
        /^# Pominis Studio\n/.test(prompt) && !theirs.test(prompt),
        'eye: an assistant is told where it is by our name',
        theirs.exec(prompt)?.[0] ?? '',
      );
      const skills = run('pominis', 'skill', 'story', 'canvas', 'cut', 'film', 'media');
      say(
        /pominis canvas apply/.test(skills) && !theirs.test(skills),
        'eye: and by every skill, which teach our command',
        theirs.exec(skills)?.[0] ?? `${skills.length >> 10} KB`,
      );
      say(run('openfilm', 'story', '--help') === run('pominis', 'story', '--help'), 'eye: what an older conversation says still works');
    },
  };
}
