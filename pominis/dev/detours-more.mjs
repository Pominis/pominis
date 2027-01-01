/** What a story needs to go on: its next episode, somebody who changes, what a pick does later, whether a choice matters, its people among the subjects. (walk.mjs) */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const MORE_DETOURS = ['episode', 'changed', 'later', 'weight', 'subjects'];

export function moreDetours({ page, id, words, say, shot, pause, until, get, zh, origin, root }) {
  const ask = (path, body, method = 'POST') =>
    page.evaluate(
      async ([p, b, m]) =>
        (await fetch(p, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) })).json(),
      [path, body, method],
    );
  const at = () => /projects\/([^/?]+)/.exec(page.url())?.[1];
  const storyOf = async (project) => (await get(`/api/plugins/story/projects/${project}/story`)).story;
  /** The example as it came, a project of its own. */
  const example = async () => {
    await page.goto(origin);
    await id('first-idea').waitFor();
    const language = zh ? 'zh' : 'en';
    const had = (await ask('/api/plugins/story/sample', { language })).project.id;
    await ask(`/api/projects/${had}`, undefined, 'DELETE').catch(() => {});
    return (await ask('/api/plugins/story/sample', { language })).project.id;
  };
  const open = async (project) => {
    const to = `${origin}/projects/${project}?view=story`;
    await page.goto(to).catch(() => page.goto(to)); // the page was on its way somewhere itself
    await page.locator('[data-workbench-tab=story]').click();
    await pause(1800);
  };
  return {
    async episode() {
      const one = await example();
      await page.reload();
      const card = page.locator(`[data-browser-item="project:${one}"]`);
      await card.waitFor();
      await pause(800);
      await card.click({ button: 'right' });
      const row = page.getByRole('menuitem', { name: zh ? '下一集' : 'Next episode' });
      if (!say(await until(async () => row.count(), 6000), "episode: OpenFilm's menu of a project has it, behind Duplicate")) return;
      await pause(400);
      await shot('episode-menu');
      await row.click();
      say(
        await until(async () => (await id('first-after').count()) && (await words(id('first-after'))), 8000),
        'episode: the box on the first page is set to go on from that story',
        await words(id('first-page')),
      );
      await shot('episode-box');
      await id('next-by-hand').click();
      await page.waitForURL(/projects\//, { timeout: 30000 });
      const two = await until(async () => at() !== one && at(), 20000);
      await pause(2500);
      await shot('episode-empty');
      const now = await storyOf(one);
      const ends = Object.values(now.nodes).filter((node) => node.kind === 'ending');
      say(
        ends.every((node) => node.setback || node.continues) && now.episode.next && now.episode.number === 1,
        'episode: every ending of the first one leads on',
      );
      await page.locator('[data-testid=add-scene]').click();
      const begun = await until(() => storyOf(two), 15000);
      const known = Object.entries(begun?.variables ?? {});
      say(
        begun?.storyId === now.episode.next &&
          begun.episode.number === 2 &&
          known.length > 0 &&
          known.every(([, thing]) => thing.carry === 'in'),
        'episode: the first card laid by hand makes episode 2, which remembers how the first one ended',
        known.map(([name]) => name).join(', '),
      );
      await page.keyboard.press('Escape');
      await pause(1500);
      const people = await page.locator('.react-flow__node-person').count();
      say(people >= 4, 'episode: its people and places are there, with their faces', people);
      const chip = id('story-checks-chip');
      say(!/[2-9]/.test(await words(chip)), 'episode: what the first one leaves behind is no problem of the second', await words(chip));
      if (await chip.count()) {
        await chip.click();
        await pause(700);
        await shot('episode-checks');
        await page.keyboard.press('Escape');
      }
      await shot('episode-people');
      // what an ending hands on stands in its settings, and one that is made a dead end hands on nothing
      await open(one);
      const [end] = Object.entries(now.nodes).find(([, node]) => node.kind === 'ending');
      await page.locator(`.react-flow__node[data-id="${end}"]`).click();
      await id('card-settings').click();
      const hands = page.locator('.ps-field', { hasText: zh ? '到达此结局时' : 'At this ending,' });
      say(await until(async () => hands.count(), 8000), 'episode: an ending says what the next one will know', await words(hands));
      await shot('episode-ending');
      await page
        .locator('.ps-toggle-row', { hasText: zh ? '设为死路' : 'This is a dead end' })
        .first()
        .click();
      const dead = await until(async () => (await storyOf(one)).nodes[end].setback && (await storyOf(one)).nodes[end], 8000);
      say(dead && !dead.do && !dead.continues, 'episode: it can still be made a dead end', JSON.stringify(dead));
      await page.keyboard.press('Escape');
      await page.keyboard.press('Meta+z');
      say(
        await until(async () => (await storyOf(one)).nodes[end].do?.length && (await storyOf(one)).nodes[end].continues, 8000),
        'episode: ⌘Z, and it leads on again',
      );
      await page.keyboard.press('Escape');
      // from the first one ⌘K leads there now
      await page.keyboard.press('Meta+k');
      await pause(900);
      await page.keyboard.type(zh ? '下一集' : 'Next episode');
      await pause(900);
      await shot('episode-search');
      await page.keyboard.press('Enter');
      say(await until(async () => at() === two, 15000), 'episode: ⌘K in the first one leads to the second');
      // by the assistant, with a wish
      await ask(`/api/projects/${two}`, undefined, 'DELETE');
      await until(async () => at() !== two, 8000); // the page leaves by itself what is gone
      await pause(800);
      await open(one);
      await page.evaluate(
        (say_) =>
          window.dispatchEvent(
            new CustomEvent('pominis:next', { detail: { project: /projects\/([^/?]+)/.exec(location.href)[1], say: say_ } }),
          ),
        zh ? '第二天早上，他在站台上找到一只鞋' : 'The next morning he finds a shoe on the platform',
      );
      await id('first-after').waitFor();
      await pause(600);
      await shot('episode-wish');
      await id('first-go').click();
      await page.waitForURL(/projects\//, { timeout: 30000 });
      const three = await until(async () => at() !== one && at(), 20000);
      const drawn = await until(async () => (await get(`/api/plugins/story/projects/${three}/story/progress`)).outline?.ready, 90000);
      say(drawn, 'episode: with a sentence and one press its assistant writes the outline of episode 2');
      await pause(800);
      await shot('episode-outline');
      await ask(`/api/plugins/story/projects/${three}/story/agree`, {});
      const second = await until(() => storyOf(three), 15000);
      say(
        second?.episode.number === 2 && second.series?.id === (await storyOf(one)).series.id,
        'episode: agreed to, it is episode 2 of the same series',
        JSON.stringify([second?.series, second?.episode]),
      );
      // both in one file: an ending leads from one to the other
      await ask(`/api/plugins/story/projects/${three}/story/put`, {
        operations: Object.entries(second.nodes).flatMap(([node, { kind }]) =>
          kind === 'scene'
            ? [{ op: 'setField', node, field: 'text', value: zh ? '（站台上有一只鞋。）' : '(A shoe lies on the platform.)' }]
            : [],
        ),
        person: true,
      });
      await open(one);
      await page.locator('[data-plugin-tool$=":share"]').first().click();
      say(
        await until(async () => id('share-along').count(), 20000),
        'episode: Share says that the next one goes along',
        await words(id('share-along')),
      );
      await shot('episode-share');
      await id('share-make').click();
      const file = await id('share')
        .locator('.pof-sh-ways code[title]')
        .first()
        .getAttribute('title', { timeout: 120000 })
        .catch(() => null);
      if (!say(file, 'episode: one file with both')) return;
      const to = join(root, '.dev/walk/episodes');
      rmSync(to, { recursive: true, force: true });
      mkdirSync(to, { recursive: true });
      execFileSync('/usr/bin/unzip', ['-q', file, '-d', to]);
      await page.goto(`file://${join(to, readdirSync(to)[0], 'index.html')}`);
      await page.locator('.pw-start').click();
      const link = page.locator('a.pw-button-primary');
      const over = await until(async () => {
        if (await link.count()) return true;
        const option = page.locator('.psp-choice-slot button').first();
        if (await option.count()) await option.click({ timeout: 2000 }).catch(() => {});
        else await page.keyboard.press('ArrowRight');
        return null;
      }, 120000);
      await shot('episode-end');
      if (
        !say(
          over,
          'episode: opened from the disk, its ending offers the next one',
          over ? await link.innerText() : await words(page.locator('body')),
        )
      )
        return;
      await link.click();
      const said = await until(
        async () => /episode-2/.test(page.url()) && (await page.locator('.pw-start').count()) && words(page.locator('body')),
        15000,
      );
      say(said, 'episode: one press, and episode 2 begins', said);
      await shot('episode-two');
    },
    async changed() {
      const one = await example();
      const { path } = (await get('/api/projects')).projects.find((each) => each.id === one);
      const [file, who] = [join(path, 'story/looks.json'), zh ? '女人' : 'WOMAN'];
      const looks = JSON.parse(readFileSync(file, 'utf8'));
      const later = zh ? `${who} · 第二天` : `${who}, the next day`;
      const look = zh
        ? '还是她，第二天早上：头发散下来，黑色大衣，左手缠着纱布。'
        : 'The same woman the next morning: hair down, a black coat, her left hand bandaged.';
      if (
        !say(
          looks.looks.some((each) => each.name === who),
          'changed: she is one of the people',
          looks.looks.map((each) => each.name).join(', '),
        )
      )
        return;
      writeFileSync(file, JSON.stringify({ ...looks, looks: [...looks.looks, { name: later, of: who, kind: 'person', look }] }));
      await open(one);
      const card = page.locator(`.react-flow__node[data-id="person:${later}"]`);
      say(await until(async () => card.count(), 15000), 'changed: the second look has its card among the people', await words(card));
      await ask(`/api/pominis/making/${one}/draw`, { what: 'looks' });
      const face = async () => (await get(`/api/pominis/making/${one}/pictures`)).looks.find((each) => each.name === later);
      const made = await until(async () => (await face())?.picture && face(), 60000);
      say(made && made.of === who, 'changed: drawn with one press, from her face', made?.picture);
      await ask(`/api/pominis/making/${one}/faces`, { names: [later] });
      await pause(1200);
      const asks = id('story-checks-chip');
      if (!say(!(await asks.count()), 'changed: nobody has to decide anything for that', await words(asks))) {
        await asks.click();
        await pause(600);
        await shot('changed-checks');
        await page.keyboard.press('Escape');
      }
      await shot('changed-people');
      await page.evaluate(() => window.dispatchEvent(new Event('pominis:people')));
      say(
        await until(async () => page.locator('.react-flow__node-person').count(), 8000),
        'changed: on the board it stands beside her',
        await words(page.locator('.react-flow__node-person').first()),
      );
      await shot('changed-page');
      await page.keyboard.press('Escape');
    },
    async later() {
      await page.goto(origin);
      await id('first-idea').waitFor();
      const { project: made } = await ask('/api/projects', { name: 'later' });
      mkdirSync(join(made.path, 'story/episode'), { recursive: true });
      const door = JSON.parse(readFileSync(join(root, 'story-kit/examples/the-door/story.json'), 'utf8'));
      door.nodes.seen.cases.push({ if: { picked: 'ask.open' }, to: 'dark' }); // a thing with a name is asked for there, and now a pick without one
      writeFileSync(join(made.path, 'story/episode/manifest.json'), JSON.stringify(door));
      await open(made.id);
      const mark = page.locator('.react-flow__node-choice .ps-mark', { hasText: zh ? /后续 \d 处使用/ : /Counts later/ });
      if (
        !say(
          await until(async () => mark.count(), 10000),
          'later: an option says that it counts later, and how often',
          await mark.allInnerTexts(),
        )
      )
        return;
      say(
        (await mark.first().getAttribute('title')).length > 8,
        'later: and where, when one points at it',
        await mark.first().getAttribute('title'),
      );
      const card = page.locator('.react-flow__node-choice', { hasText: zh ? /后续 \d 处使用/ : /Counts later/ }).first();
      const at = await card.boundingBox();
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await page.keyboard.down('Control'); // two fingers apart
      for (let n = 0; n < 20 && !(await card.evaluate((one) => one.getBoundingClientRect().width > 400)); n += 1)
        await page.mouse.wheel(0, -10), await pause(120);
      await page.keyboard.up('Control');
      await pause(700);
      say(
        await mark
          .first()
          .evaluate((one) =>
            [...one.querySelectorAll('span:not(.sr-only)')].every(
              (word) => word.clientHeight > 0 && word.scrollHeight <= word.clientHeight + 1,
            ),
          ),
        'later: it can be read where one reads the options',
      );
      await shot('later-card');
      await card.click({ position: { x: 14, y: 14 } });
      await pause(700);
      await id('card-settings').click();
      const places = page.locator('[data-testid^=later-] .ps-place');
      say(await until(async () => places.count(), 8000), 'later: its settings list the places', await places.allInnerTexts());
      await shot('later-settings');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Meta+k');
      await pause(800);
      await page.keyboard.type(zh ? '故事变量' : 'Story variables');
      await pause(700);
      await page.keyboard.press('Enter');
      say(
        await until(async () => id('memory-deeds').count(), 10000),
        'later: what conditions ask for without a name stands among what the story remembers',
        await words(id('memory-deeds')),
      );
      await shot('later-memory');
      await page.keyboard.press('Escape');
    },
    /** A small story with one choice of each weight: for nothing, for a moment, for later, for the ending. */
    async weight() {
      await page.goto(origin);
      await id('first-idea').waitFor();
      const t = (chinese, english) => (zh ? chinese : english);
      const { project: made } = await ask('/api/projects', { name: 'weight' });
      mkdirSync(join(made.path, 'story/episode'), { recursive: true });
      const scene = (title, text, next) => ({ kind: 'scene', title, text, next });
      const choice = (title, ...options) => ({
        kind: 'choice',
        title,
        prompt: title,
        options: options.map((one, n) => ({ id: 'ab'[n], ...one })),
      });
      const nodes = {
        s1: scene(t('末班车', 'The last train'), t('站台上只剩你和她。', 'Nobody is left on the platform but you and her.'), 'c1'),
        c1: choice(
          t('她问你冷不冷', 'Are you cold?'),
          { label: t('有一点', 'A little'), to: 's2' },
          { label: t('还好', 'Not really'), to: 's2' },
        ),
        s2: scene(t('两头都黑', 'Dark both ways'), t('站台的两头都看不见。', 'You cannot see either end of the platform.'), 'c2'),
        c2: choice(
          t('往哪头走', 'Which end?'),
          { label: t('往钟那边', 'Towards the clock'), to: 's3' },
          { label: t('往楼梯那边', 'Towards the stairs'), to: 's4' },
        ),
        s3: scene(t('钟停了', 'The clock has stopped'), t('钟停在十二点差一刻。', 'It says a quarter to twelve.'), 's5'),
        s4: scene(t('楼梯锁了', 'The stairs are locked'), t('铁门上挂着锁。', 'There is a chain on the gate.'), 's5'),
        s5: scene(t('一张车票', 'One ticket'), t('地上有一张撕成两半的车票。', 'A ticket lies there, torn in two.'), 'c3'),
        c3: choice(
          t('车票给谁', 'Who keeps it?'),
          { label: t('一人一半', 'Half each'), to: 's6' },
          { label: t('自己收着', 'Keep it'), to: 's6' },
        ),
        s6: scene(t('灯来了', 'Lights'), t('隧道里亮起来。', 'The tunnel is getting brighter.'), 'c4'),
        c4: choice(
          t('车门开了', 'The doors open'),
          { label: t('自己上车', 'Get on alone'), to: 's7' },
          { label: t('把两半拼起来', 'Put the halves together'), to: 's8', if: { picked: 'c3.a' } },
        ),
        s7: scene(t('车开了', 'It leaves'), t('她站在原地。', 'She stays where she is.'), 'e1'),
        s8: scene(t('两个人的票', 'A ticket for two'), t('检票的人看了很久。', 'The guard looks at it for a long time.'), 'e2'),
        e1: { kind: 'ending', title: t('末班车开走了', 'The train is gone') },
        e2: { kind: 'ending', title: t('另外半块', 'The other half') },
      };
      const manifest = {
        format: 'interactive-story',
        formatVersion: 1,
        storyId: 'weightwalk',
        episode: { title: t('半张车票', 'Half a ticket'), aspect: '9:16' },
        languages: { default: t('zh-CN', 'en') },
        people: [],
        start: 's1',
        nodes,
        clips: {},
        files: [],
      };
      writeFileSync(join(made.path, 'story/episode/manifest.json'), JSON.stringify(manifest));
      await open(made.id);
      for (const [node, what, wanted] of [
        [
          'c1',
          'one that changes nothing',
          /各选项的后续内容相同，且后文未再使用此选择|leads to the same, and nothing asks for the pick later/,
        ],
        ['c2', 'one for a moment, with its seconds', /仅影响随后约 \d+ 秒的内容，之后剧情相同|about the next \d+ s differ/],
        [
          'c3',
          'one that comes back, and where',
          /影响后续剧情：选择「车门开了」、结局「另外半块」|Affects the story later: the choice “The doors open”, the ending “The other half”/,
        ],
        [
          'c4',
          'one that decides the ending',
          /决定能否到达：结局「末班车开走了」、结局「另外半块」|whether one can reach the ending “The train is gone”/,
        ],
      ]) {
        const card = page.locator(`.react-flow__node[data-id="${node}"]`);
        await card.waitFor();
        await card.click({ position: { x: 14, y: 14 } });
        await pause(600);
        await id('card-settings').click();
        await until(async () => id('story-weight').count(), 6000);
        const said = await words(id('story-weight'));
        say(wanted.test(said), `weight: ${what}`, said);
        await id('story-weight')
          .scrollIntoViewIfNeeded()
          .catch(() => {});
        await pause(300);
        await shot(`weight-${node}`);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await pause(400);
      }
      if (
        say(
          await id('story-checks-chip').count(),
          'weight: the one that changes nothing is a question for the maker',
          await words(id('story-checks-chip')),
        )
      ) {
        await id('story-checks-chip').click();
        await pause(800);
        say(
          /各选项的后续内容相同|leads to the same/.test(await words(page.locator('.ps-checks'))),
          'weight: and says so',
          await words(page.locator('.ps-checks')),
        );
        await shot('weight-checks');
        await page.keyboard.press('Escape');
      }
      await page.locator('[data-plugin-tool$=":share"]').first().click();
      await id('share').waitFor();
      say(
        await until(async () => id('share-same').count(), 15000),
        'weight: before the story goes out it is said once more',
        await words(id('share-truth')),
      );
      say(
        (await id('share-truth').getAttribute('data-tone')) !== 'stop' &&
          !(await id('share-make')
            .isDisabled()
            .catch(() => true)),
        'weight: and keeps nothing at home',
      );
      await shot('weight-share');
      await page.keyboard.press('Escape');
    },
    async subjects() {
      const one = await example();
      const names = JSON.parse(
        readFileSync(join((await get('/api/projects')).projects.find((each) => each.id === one).path, 'story/looks.json'), 'utf8'),
      ).looks;
      await open(one);
      await page
        .getByRole('button', { name: zh ? '主体库' : 'Subjects', exact: true })
        .first()
        .click();
      const cards = page.getByRole('dialog').locator('button.group\\/char');
      const seen = await until(async () => (await cards.count()) >= 6 && cards.allInnerTexts(), 10000);
      say(seen, "subjects: OpenFilm's page has everybody of the story", seen && seen.join(', ').replace(/\n/g, ' '));
      say(
        await until(
          async () => cards.locator('img').evaluateAll((all) => all.length >= 6 && all.every((one) => one.naturalWidth > 0)),
          15000,
        ),
        'subjects: each with their face',
      );
      await shot('subjects');
      const her = cards.filter({ hasText: zh ? '女人' : 'WOMAN' }).first();
      await her.click();
      await pause(400);
      await shot('subjects-one');
      const before = await page.locator('.react-flow__node-file').count();
      await page.getByRole('button', { name: zh ? '添加到画布' : 'Add to canvas', exact: true }).click();
      say(
        await until(async () => (await page.locator('.react-flow__node-file').count()) > before, 10000),
        'subjects: one press, and her picture lies on the board',
        names.length,
      );
      await pause(900);
      await shot('subjects-laid');
    },
  };
}
