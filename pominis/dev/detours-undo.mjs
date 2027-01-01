/**
 * The way back of what an AI has changed (walk.mjs, part `back`): sixteen things asked of a finished story, one after the other, and each time the line with
 * "Undo" has to stand under the answer; every second one is taken back from the board with ⌘Z. Then a story the AI made alone, taken back whole, and once more
 * after somebody has written in it. `broken`: turns that do not come to their end (the window closed, loaded again, Stop, killed, an error), each with its way back, and
 * a small one after it with its own. On 2af94ee2 they had none, and took it from every later turn. On 12fdc242 six of the sixteen had no line, ⌘Z did nothing, and a story of the AI's own was torn in two.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const UNDO_DETOURS = ['back', 'broken', 'whole'];

export function undoDetours({ page, id, words, say, shot, pause, until, get, story, project, settle, zh, origin }) {
  const projects = async () => (await get('/api/projects')).projects.filter((one) => !one.missing);
  const quiet = () => page.evaluate((at) => !window.pominisWorking?.[at], project());
  const undo = page.locator('[data-file-changes] button', { hasText: zh ? /^撤销$/ : /^Undo$/ });
  const ask = page.locator('[role=alertdialog]');
  const folder = async () => (await projects()).find((one) => one.id === project()).path;
  /** The files of the story, as they lie on the disk; and how many pictures and sounds there are. */
  const files = async () => {
    const at = join(await folder(), 'story');
    return existsSync(at)
      ? Object.fromEntries(
          readdirSync(at, { recursive: true })
            .filter((one) => /\.(json|txt)$/.test(one) && !/cast\.json$/.test(one))
            .sort()
            .map((one) => [one, readFileSync(join(at, one), 'utf8')]),
        )
      : {};
  };
  const media = async () =>
    readdirSync(join(await folder(), 'assets'), { recursive: true }).filter((one) => /\.(png|jpg|mp3|wav|m4a)$/.test(one)).length;
  const differ = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((one) => a[one] !== b[one]);
  const send = async (what) => {
    const box = page.locator('[data-prompt-editor]').last();
    for (let n = 0; n < 4 && (await box.innerText()).trim() !== what; n += 1) {
      await box.click();
      await page.keyboard.press('Meta+a');
      await page.keyboard.press('Backspace');
      await pause(150); // typed in the same moment, faster than anybody can, the first letter is lost
      await page.keyboard.type(what);
      await pause(300);
    }
    await box.click(); // the same words may stand there already, given back by "Undo"
    await page.keyboard.press('Enter');
  };
  const speak = async (what) => {
    await send(what);
    await until(async () => !(await quiet()), 8000);
    await until(quiet, 60000);
  };
  const open = async (of) => {
    await page.goto(`${origin}/projects/${of}?view=story`);
    await page.locator('[data-workbench-tab=story]').click();
    await page.locator('.react-flow__node').first().waitFor();
    await pause(1500);
    await page.keyboard.press('Escape'); // out of a scene that another part left open
    await pause(900);
    await page.locator('.react-flow__pane').click({ position: { x: 8, y: 8 } }); // nothing is chosen: a wish is about the scene it names
    await pause(300);
  };
  const finished = async () => {
    for (const one of [project(), ...(await projects()).map(({ id: other }) => other)]) {
      if (!one || !(await get(`/api/plugins/story/projects/${one}/story/progress`)).outline?.value) continue;
      const clips = (await get(`/api/plugins/story/projects/${one}/story`)).story?.studio?.clips ?? {};
      if (Object.values(clips).filter((clip) => clip.pictures?.length).length > 5) return one;
    }
    throw new Error('needs a finished story: walk "auto" first');
  };
  let asked = '';
  const nodes = () => page.locator('.react-flow__node[data-id]').count();
  /** ⌘Z with the hand on the board, and yes to what is asked. */
  const onBoard = async () => {
    await page.locator('.react-flow__pane').click({ position: { x: 8, y: 8 } });
    await page.keyboard.press('Meta+z');
    if (
      !(await until(
        () =>
          ask
            .locator('button:not([disabled])')
            .last()
            .evaluate((one) => one === document.activeElement),
        4000,
      ))
    )
      return false;
    asked = await words(ask);
    await page.keyboard.press('Enter');
    return true;
  };
  return {
    async back() {
      await open(await finished());
      const S = (n) => (zh ? `第 ${n} 场` : `scene ${n}`);
      const tighter = (n) => [zh ? `${S(n)}再紧一点` : `Make ${S(n)} tenser`, 'tighter'];
      const anew = (n) => [zh ? `重写${S(n)}` : `Rewrite ${S(n)}`, 'written anew'];
      const pick = [zh ? '加一个选项' : 'Add one more option', 'one more option'];
      const drawn = (n, m) => [
        `${zh ? '运行' : 'run'}: pominis story redraw s${n} ${m} --how "${zh ? '再暗一点' : 'darker'}"`,
        'drawn again',
      ];
      const all = [
        ...[tighter(1), tighter(2), tighter(3), anew(2), pick, drawn(4, 1), tighter(4), anew(3)],
        ...[drawn(2, 1), tighter(5), pick, tighter(6), anew(4), drawn(3, 1), tighter(7), anew(1)],
      ];
      const lines = [];
      const backs = [];
      for (const [n, [what, kind]] of all.entries()) {
        const before = await files();
        await speak(what);
        const changed = await until(async () => differ(before, await files()).length, 6000);
        const there = await until(async () => (await undo.count()) === 1 && (await undo.isVisible()), 6000);
        lines.push(Boolean(there && changed));
        if (!there || !changed) console.log(`    ${n + 1} ${kind}: ${changed ? 'no way back under the answer' : 'nothing changed'}`);
        if (n === 0) await shot('back-line');
        if (n % 2 === 0) continue;
        const pictures = await media();
        const pressed = await onBoard();
        const again = async () => !differ(before, await files()).length;
        let same = pressed && (await until(again, 9000));
        await pause(2500);
        same &&= await again(); // and the Studio leaves it so
        backs.push(Boolean(same) && (await media()) >= pictures);
        console.log(`    ${n + 1} ${kind}: ${asked}`);
        if (!same)
          console.log(`    ${n + 1} ${kind}: ⌘Z ${pressed ? `left other: ${differ(before, await files()).join(', ')}` : 'did nothing'}`);
      }
      const of = (list) => `${list.filter(Boolean).length} of ${list.length}`;
      say(lines.every(Boolean), 'back: under every answer that changed the story stands "Undo"', of(lines));
      say(backs.every(Boolean), 'back: ⌘Z on the board takes the same thing back, all its files as they were, no picture gone', of(backs));
      await shot('back-end');
    },
    async broken() {
      await open(await finished());
      const end = page.locator('[data-file-changes]').last();
      const after = {
        closed: async () => {
          await page.goto('about:blank');
          await pause(19000); // a tab that is gone is given up after a quarter of a minute
          await open(at);
        },
        'loaded again': async () => {
          await page.reload();
          await until(async () => !(await quiet()), 15000);
        },
        stopped: async () => page.locator(`button[aria-label="${zh ? '停止任务' : 'Stop task'}"]`).click(),
        killed: async () => {},
        'ended in an error': async () => {},
      };
      const at = project();
      const wish = { killed: zh ? '然后被杀掉' : 'and be killed', 'ended in an error': zh ? '然后出错' : 'and fail then' };
      const ways = Object.entries(after).flatMap(([name, how], n) => [
        [n, name, how, false],
        [n, name, how, true],
      ]);
      for (const [n, name, how, small] of ways) {
        const before = await files();
        const S = zh
          ? `第 ${n + 2} 场再紧一点，${wish[name] ?? '再慢慢想'}`
          : `Make scene ${n + 2} tenser, ${wish[name] ?? 'and think it over'}`;
        await send(S);
        await until(async () => differ(before, await files()).length, 20000);
        await pause(1500);
        await how();
        await until(quiet, 40000);
        const line = await until(async () => (await end.isVisible()) && (await undo.last().isVisible()), 24000);
        say(line, `broken: ${name}, the change has its line and "Undo"`);
        if (!small) await shot(`broken-${n + 1}`);
        if (!line) continue;
        await pause(1500);
        const since = small ? await files() : before;
        /** The scenes and choices, and every other file: a voice the Studio had still to put at the first change may come meanwhile. */
        const told = (all) => ({ ...all, 'story.json': JSON.stringify(JSON.parse(all['story.json']).nodes) });
        const other = async () => (small ? differ(told(since), told(await files())) : differ(since, await files()));
        if (small) {
          await speak(zh ? '第 6 场再紧一点' : 'Make scene 6 tenser');
          await until(async () => undo.count(), 8000);
        }
        const pressed = await onBoard();
        await until(async () => !(await other()).length, 9000);
        await pause(1500);
        const left = await other();
        say(
          pressed && !left.length && asked.includes(small ? 'S6' : `S${n + 2}`),
          `broken: ${name}, ${small ? 'and a small change after it is taken back alone' : 'and it is taken back'}`,
          `${asked}${left.length ? ` (left other: ${left.join(', ')})` : ''}`,
        );
        await open(at);
      }
    },
    async whole() {
      for (const wrote of [false, true]) {
        await settle('auto');
        await id('first-idea').click();
        await page.keyboard.type(zh ? '电梯停在一层不存在的楼' : 'The elevator stops at a floor that does not exist');
        await id('first-go').click();
        await until(async () => !(await id('auto').count()) && (await page.locator('[data-testid=next][data-kind=done]').count()), 200000);
        await until(quiet, 20000);
        await pause(3000);
        const had = await files();
        const pictures = await media();
        if (wrote) {
          await page.locator('.react-flow__node[data-id=s1]').dblclick();
          await pause(1800);
          await page.locator('.react-flow__node[data-id=s1] [data-line="1"] textarea').fill(zh ? '（我自己写的。）' : '(I wrote this.)');
          await page.keyboard.press('Tab');
          await pause(2500);
          await page.keyboard.press('Escape');
          await pause(900);
        }
        const name = wrote ? 'whole, after somebody has written in it' : 'whole';
        if (!say(await until(() => undo.count(), 6000), `${name}: a story the AI made alone has its way back, too`)) continue;
        await undo.last().click();
        await ask.waitFor();
        await until(async () => (await words(ask)).length > 30, 5000);
        await pause(400);
        await shot(wrote ? 'whole-ask-wrote' : 'whole-ask');
        const said = await words(ask);
        await ask.locator('button').last().click();
        await pause(5000);
        const left = await files();
        const gone = Object.keys(had).filter((one) => !(one in left));
        say(
          gone.length === 0 || gone.length === Object.keys(had).length,
          `${name}: its files go together or not at all`,
          `${gone.length} of ${Object.keys(had).length} gone; asked: ${said}`,
        );
        if (wrote) say(/我自己写的|I wrote this/.test(left['story.json'] ?? ''), `${name}: what somebody wrote is there`);
        say((await media()) >= pictures, `${name}: what was drawn and spoken stays as files`, `${pictures} > ${await media()}`);
        say(
          gone.length ? !(await story()) && !(await nodes()) : (await nodes()) > 5,
          `${name}: the board shows that`,
          `${await nodes()} cards`,
        );
        await shot(wrote ? 'whole-after-wrote' : 'whole-after');
      }
    },
  };
}
