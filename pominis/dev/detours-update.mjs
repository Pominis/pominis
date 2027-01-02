/**
 * A newer version of ours, as the window says it (walk.mjs): `updates`. What the app's own process does until then is tried without a window by
 * ../app/test/updates.test.mjs; here the states it told are said to the page, which is the app's.
 */
export const UPDATE_DETOURS = ['updates'];

export function updateDetours({ page, id, words, say, pathOf, pause, until, zh, origin, version, notes }) {
  const next = '9.8.7';
  return {
    async updates() {
      const other = await page.context().newPage();
      await other.addInitScript(
        ([now]) => {
          let real;
          const told = [];
          const state = {
            status: 'current',
            version: now,
            channel: 'stable',
            availableVersion: null,
            progress: 0,
            checkedAt: Date.now(),
            error: null,
            manual: false,
          };
          window.tellUpdate = (more) => {
            Object.assign(state, more);
            for (const one of told) one({ ...state });
          };
          Object.defineProperty(window, 'openfilmNative', {
            configurable: true,
            get: () => real,
            set: (native) => {
              real = {
                ...native,
                hello: async () => ({ ...(await native.hello()), update: { ...state } }),
                updateState: async () => ({ ...state }),
                checkForUpdate: async () => ({ ...state }),
                onUpdate: (listener) => {
                  told.push(listener);
                  return () => told.splice(told.indexOf(listener), 1);
                },
                restartToUpdate: async () => {
                  window.askedToRestart = true;
                  return { ok: true };
                },
              };
            },
          });
        },
        [version],
      );
      const tell = (more) => other.evaluate((one) => window.tellUpdate(one), more);
      await other.goto(origin);
      await other.locator('[data-testid=first-idea]').waitFor();
      await pause(1500);
      const card = other.locator('[data-update-notice]');
      await tell({ status: 'downloading', availableVersion: next, progress: 40 });
      await pause(400);
      say(!(await card.count()), 'updates: while it is fetched nobody is disturbed');
      await tell({ status: 'ready', availableVersion: next, progress: 100 });
      say(
        await until(async () => (zh ? /重启/ : /restart/i).test(await words(card)), 5000),
        'updates: once it is there, a card beside the projects says so and offers to start anew',
        await words(card),
      );
      await other.screenshot({ path: pathOf('update-ready'), type: 'jpeg', quality: 80 });
      await other.evaluate(() => window.dispatchEvent(new CustomEvent('openfilm:open-settings', { detail: 'general' })));
      const window_ = other.locator('[role=dialog]').first();
      await window_.waitFor();
      await other.locator('[data-testid=licences-open]').scrollIntoViewIfNeeded();
      const about = await window_.innerText();
      say(about.includes(`Pominis Studio ${version}`) && about.includes(next), 'updates: Settings, General, About says it, too');
      await other.screenshot({ path: pathOf('update-about'), type: 'jpeg', quality: 80 });
      await window_
        .getByRole('button', { name: zh ? /重启|重新启动/ : /restart/i })
        .first()
        .click();
      say(await other.evaluate(() => window.askedToRestart === true), 'updates: one press starts it anew');
      await other.evaluate(() => window.dispatchEvent(new CustomEvent('openfilm:whats-new')));
      const said = other.locator('[role=dialog]').filter({ hasText: notes[0] });
      say(await until(() => said.count(), 5000), 'updates: what is new are our own notes', (await words(said)).slice(0, 160));
      await other.screenshot({ path: pathOf('update-news'), type: 'jpeg', quality: 80 });
      await other.close();
      // who had an older version of ours is told once; who has just come is not
      await page.goto(origin);
      await id('first-idea').waitFor();
      await pause(1200);
      const news = page.locator('[role=dialog]').filter({ hasText: notes[0] });
      say(!(await news.count()), 'updates: who has just come is told nothing');
      const seen = (one) =>
        page.evaluate(
          async (v) =>
            (
              await fetch('/api/prefs', {
                method: 'PATCH',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ seenVersion: v }),
              })
            ).ok,
          one,
        );
      say(await seen('0.0.9'), 'updates: (an older version was here)');
      await page.goto(origin);
      await id('first-idea').waitFor();
      say(await until(() => news.count(), 6000), 'updates: after an update they are said once');
      await page.keyboard.press('Escape');
      await pause(600);
      await page.goto(origin);
      await id('first-idea').waitFor();
      await pause(1500);
      say(!(await news.count()), 'updates: and not again');
    },
  };
}
