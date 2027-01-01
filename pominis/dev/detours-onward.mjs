/**
 * Everything handed over to a writer that speaks too early (stand-in/writer.mjs): where its turn has ended and the step that is open is its own, the Studio says "go on" itself, once
 * for each (plugins/story/src/auto.tsx `useOnward`). And where it must not: after a stop, by our button or by the box's own, after words of the person's own or with some begun in the
 * box, after an error, and while pictures are made. Step by step there is a card, and nothing is said.   pominis/dev/walk.sh zh onward
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function onwardDetours({ page, id, words, say, shot, pause, until, get, zh, origin, service }) {
  const GO = zh ? '继续' : 'Go on';
  const control = (value) => fetch(`${service}/control`, { method: 'POST', body: JSON.stringify(value) });
  const box = () => page.locator('[data-prompt-editor]').last();
  const own = () => page.locator('[data-composer-action]').last();
  const folder = async () => (await get('/api/projects')).projects.find((one) => page.url().includes(one.id)).path;
  /** What was said in this project, in order, as OpenFilm keeps it. */
  const turns = async () => {
    const dir = join(await folder(), '.openfilm/chat/turns');
    return readdirSync(dir)
      .filter((one) => one.endsWith('.json'))
      .map((one) => JSON.parse(readFileSync(join(dir, one), 'utf8')).turn)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  };
  const gone = async () => (await turns()).filter((one) => one.prompt?.trim() === GO).length;
  const working = () => page.evaluate(() => Object.values(window.pominisWorking ?? {}).some(Boolean));
  /** Nobody works and nothing is said, for so long that it would have been. */
  const still = async (ms = 7000) => {
    let since = Date.now();
    let was = -1;
    return until(async () => {
      const now = (await working()) ? -1 : (await turns()).length;
      if (now !== was || now === -1) {
        was = now;
        since = Date.now();
      }
      return Date.now() - since > ms;
    }, 240000);
  };
  const begin = async (idea, way) => {
    await page.goto(origin);
    await id('first-idea').waitFor();
    await until(async () => !(await id('no-ai').count()), 15000);
    await id('first-idea').fill('');
    await id('first-idea').click();
    await page.keyboard.type(idea);
    await page.getByRole('radio', { name: (zh ? ['分步创作', '自动创作'] : ['Step by step', 'Automatic'])[way], exact: true }).click();
    await id('first-go').click();
    await page.waitForURL(/projects\//, { timeout: 30000 });
    await until(working, 20000);
  };
  const halted = async () =>
    `${await id('auto')
      .getAttribute('data-state', { timeout: 2000 })
      .catch(() => 'none')}: ${await words(id('auto'))}`;
  return {
    async onward() {
      await control({ time: [300, 900], writer: { slow: 0 }, poor: false });
      await page.goto(origin);
      await id('no-ai').locator('button').first().click();
      await id('one-key').waitFor();
      await id('one-key-field').fill('stand-in-key');
      await id('one-key-go').click();
      await until(async () => !(await id('one-key').count()), 20000);

      await begin(zh ? '婚礼前十分钟，有人塞给我一封信' : 'A piano tuner finds money taped behind the hammer', 1);
      const over = await until(
        async () => (await page.locator('[data-testid=next][data-kind=done]').count()) && !(await working()),
        240000,
      );
      await still();
      const said = await turns();
      say(
        over,
        'onward: a writer that stops after every step comes to the end, without a press',
        `${said.map((one) => one.prompt?.slice(0, 12)).join(' > ')}`,
      );
      const many = await gone();
      const { went, looked } = JSON.parse(readFileSync(join(await folder(), '.openfilm/story-mode.json'), 'utf8'));
      say(
        many === Object.values(went).reduce((sum, { times }) => sum + times, 0) && went.scenes && went.faces,
        'onward: "go on" stands in the chat as often as the steps were gone on with, the last two for the scenes and the people',
        Object.keys(went).join(', '),
      );
      say(
        Object.keys(looked.scenes ?? {}).length < 8,
        'onward: then it is over, whatever was looked at',
        `${Object.keys(looked.scenes ?? {}).length} scenes looked at`,
      );
      await shot('onward-end');
      await page.reload();
      await pause(3000);
      await still();
      say((await gone()) === many, 'onward: loaded anew, nothing is said again');

      const idea = zh ? '电梯停在一层不存在的楼' : 'The lift stops at a floor that is not there';
      await control({ writer: { slow: 2500 } });
      await begin(idea, 1);
      await until(async () => existsSync(join(await folder(), 'story/outline.json')), 40000);
      await id('auto-stop').click();
      await until(async () => !(await working()), 20000);
      await pause(6000);
      say((await gone()) === 0 && !(await working()), 'onward: our "stop" is a stop', await halted());
      await control({ writer: { slow: 300 } });
      await id('auto-go').click();
      await until(working, 10000);
      await page.locator('[data-workbench-tab=play]').click();
      say(
        await until(async () => (await gone()) >= 3, 60000),
        'onward: the card goes on, and from there it goes on by itself again, also while another tab is open',
        String(await gone()),
      );
      await page.locator('[data-workbench-tab=story]').click();
      await control({ writer: { slow: 2500 } });
      await until(working, 20000);
      await pause(600);
      const before = await gone();
      await own().click();
      await until(async () => !(await working()), 20000);
      await pause(6000);
      say((await gone()) === before && !(await working()), "onward: the stop of OpenFilm's own box is one, too", await halted());
      await shot('onward-stopped');

      await begin(idea, 1);
      await box().click();
      await page.keyboard.type(zh ? '等一下，我想' : 'Wait, I would');
      await until(async () => !(await working()), 60000);
      await pause(6000);
      say(
        (await gone()) === 0 && !(await working()),
        'onward: with something begun in the box nothing is said',
        `${await words(box())} · ${await halted()}`,
      );
      await page.keyboard.type(zh ? '问问：主角叫什么？' : ' ask: what is her name?');
      await page.keyboard.press('Enter');
      await until(working, 10000);
      await until(async () => !(await working()), 60000);
      await pause(6000);
      say((await gone()) === 0 && !(await working()), 'onward: nor after words of their own', await halted());

      await control({ writer: { slow: 0 }, poor: true });
      await id('auto-go').click();
      await until(working, 10000);
      await until(async () => !(await working()), 60000);
      await pause(6000);
      say((await gone()) === 1 && !(await working()), 'onward: nor after an account that is empty', await halted());
      await shot('onward-poor');

      await control({ poor: false, time: [9000, 9500] });
      await begin(idea, 1);
      const drawing = await until(async () => {
        const now = /projects\/([^/?]+)/.exec(page.url())[1];
        return !(await working()) && (await get(`/api/pominis/making/${now}/pictures`)).run?.state === 'running' && (await gone());
      }, 120000);
      await pause(4000);
      say(drawing && (await gone()) === drawing && !(await working()), 'onward: while pictures are made it waits', await halted());
      await id('auto-stop').click();
      await pause(14000);
      say((await gone()) === drawing && !(await working()), 'onward: and a making that was stopped is a stop', await halted());
      await control({ time: [300, 900] });

      await begin(idea, 0);
      await id('outline-go').waitFor({ timeout: 60000 });
      await control({ writer: { slow: 1200 } });
      await id('outline-go').click();
      await until(working, 10000);
      const root = await folder();
      await until(async () => !/〔/.test(readFileSync(join(root, 'story/story.json'), 'utf8')), 60000);
      await own().click();
      await until(async () => !(await working()), 20000);
      say(
        await until(() => id('halted').count(), 15000),
        'onward: step by step the card says that the people are open',
        await words(id('halted')),
      );
      await pause(4000);
      say((await gone()) === 0, 'onward: and nothing is said by itself');
      await shot('onward-steps');
      await control({ writer: { slow: 0 } });
      await id('halted-go').click();
      say(await until(async () => (await gone()) === 1, 10000), 'onward: its button goes on');
      if (await working()) await own().click(); // a writer that is left at work would begin a Studio of its own
      await until(async () => !(await working()), 20000);
    },
  };
}
