/**
 * The Studio in Japanese, Korean and Spanish (walk.mjs): `pominis/dev/walk.sh ja steps tongue`. With one of these three every picture that is taken is read, too:
 * no sign is cut off, and nothing is said in English or Chinese but names, the story and what the assistant answers (the stand-in answers in English).
 * `tongue` opens a small story in that language and everything of it. In English or Chinese it tells what is cut there, to compare.
 */
export const TONGUES = ['ja', 'ko', 'es'];
const STORIES = {
  ja: [
    '扉',
    '真夜中を過ぎて、ゆっくり三回のノック。',
    ['アダ', '声'],
    '廊下',
    '屋根に雨の音。明かりは消えている。\nアダ：どなたですか。\n声：戻ってこいと言ったのは、あなたです。',
    '誰も呼んだ覚えはない。',
    '扉を開ける',
    '黙っている',
    '濡れた足跡',
    '扉は水を吸って重い。\n誰もいない。足跡は入ってくるだけで、出ていかない。',
    '暗がりの中',
    '来年もまた',
    '明かり',
  ],
  ko: [
    '문',
    '자정이 한참 지난 시각, 느린 노크 세 번.',
    ['아다', '목소리'],
    '복도',
    '지붕에 빗소리. 불은 꺼져 있다.\n아다: 누구세요?\n목소리: 돌아오라고 한 건 당신이잖아요.',
    '아무도 부른 적이 없다.',
    '문을 연다',
    '가만히 있는다',
    '젖은 발자국',
    '문이 물을 먹어 무겁다.\n아무도 없다. 발자국은 들어오기만 하고 나가지 않는다.',
    '어둠 속에서',
    '내년에도',
    '등불',
  ],
  es: [
    'La puerta',
    'Tres golpes lentos, mucho después de medianoche.',
    ['ADA', 'VOZ'],
    'El pasillo',
    'Lluvia en el tejado. La lámpara está apagada.\nADA: ¿Quién es?\nVOZ: Tú me pediste que volviera.',
    'Nunca se lo pediste a nadie.',
    'Abrir la puerta',
    'Quedarse en silencio',
    'Huellas mojadas',
    'La puerta cede, pesada de agua.\nNadie. Las huellas entran, pero no salen.',
    'A oscuras',
    'El año que viene',
    'La lámpara',
  ],
  en: [
    'The door',
    'Three slow knocks, long after midnight.',
    ['ADA', 'VOICE'],
    'The hall',
    'Rain on the roof. The lamp is out.\nADA: Who is there?\nVOICE: You asked me to come back.',
    'You never asked anybody.',
    'Open the door',
    'Stay quiet',
    'Wet footprints',
    'The door gives way, heavy with water.\nNobody. Wet footprints, coming in, not going out.',
    'In the dark',
    'Next year',
    'The lamp',
  ],
  zh: [
    '门',
    '半夜过后，慢慢的三下敲门声。',
    ['阿达', '声音'],
    '走廊',
    '雨打在屋顶上。灯灭了。\n阿达：谁在外面？\n声音：是你叫我回来的。',
    '你没有叫过任何人。',
    '开门',
    '不出声',
    '湿脚印',
    '门吸饱了水，很沉。\n没有人。湿脚印只进来，没有出去。',
    '黑暗里',
    '明年再来',
    '灯',
  ],
};
/** A scene, a choice that remembers something, one more scene, an ending and a dead end. */
export function storyIn(tongue) {
  const [title, synopsis, people, hall, text, prompt, open, wait, step, seen, dark, alone, lamp] = STORIES[tongue];
  return {
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title, synopsis, aspect: '9:16' },
    languages: { default: tongue === 'zh' ? 'zh-CN' : tongue },
    people: people.map((name) => ({ name })),
    variables: { lamp: { type: 'bool', initial: false, x: { name: lamp } } },
    start: 's1',
    nodes: {
      s1: { kind: 'scene', title: hall, text, next: 'c1' },
      c1: {
        kind: 'choice',
        prompt,
        timer: 30,
        default: 'b',
        options: [
          { id: 'a', label: open, to: 's2', do: [{ set: 'lamp', to: true }] },
          { id: 'b', label: wait, to: 'e2' },
        ],
      },
      s2: { kind: 'scene', title: step, text: seen, next: 'e1' },
      e1: { kind: 'ending', title: dark, summary: synopsis },
      e2: { kind: 'ending', title: alone, setback: true },
    },
  };
}
/** Signs that are cut off or stand over the edge of their button, and sentences in another language, in what is seen just now. */
export const readsIn = (page, tongue, known) =>
  page.evaluate(
    ([now, theirs]) => {
      const inSight = (box) =>
        box.width > 3 && box.height > 3 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
      const there = (one) =>
        one.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && inSight(one.getBoundingClientRect());
      const boxOf = (text) => {
        const range = document.createRange();
        range.selectNodeContents(text);
        return range.getBoundingClientRect();
      };
      const texts = (of) => {
        const walk = document.createTreeWalker(of, NodeFilter.SHOW_TEXT);
        const all = [];
        for (let one = walk.nextNode(); one; one = walk.nextNode())
          if (one.data.trim() && !one.parentElement.closest('style,script,svg,pre,code,kbd')) all.push(one);
        return all;
      };
      const plain = (text) => text.replace(/\s+/g, ' ').trim();
      const own = (text) => theirs.includes(plain(text).replace(/…$/, '').slice(0, 60));
      const cut = new Set();
      for (const button of document.querySelectorAll(
        'button,[role=button],[role=tab],[role=menuitem],[role=option],[role=radio],label,summary',
      )) {
        if (!there(button) || button.closest('.group\\/reply,[data-message]')) continue; // in the chat a row of steps is one line, whatever its length
        const edge = button.getBoundingClientRect();
        for (const text of texts(button)) {
          const box = boxOf(text);
          if (!inSight(box) || !there(text.parentElement) || own(text.data)) continue;
          let how = box.right > edge.right + 1.5 || box.left < edge.left - 1.5 || box.bottom > edge.bottom + 3 ? 'over the edge' : '';
          for (let up = text.parentElement; up; up = up.parentElement) {
            const style = getComputedStyle(up);
            const clips = style.display !== 'inline' && style.overflowX !== 'visible';
            if (
              clips &&
              (up.scrollWidth > up.clientWidth + 1 || (style.webkitLineClamp !== 'none' && up.scrollHeight > up.clientHeight + 2))
            )
              how = 'cut off';
            if (up === button) break;
          }
          if (how) cut.add(`${plain(text.data).slice(0, 60)} (${how})`);
        }
      }
      const other = { en: /\b(?:the|and|your|with|this|not|what|from|are|is|to)\b/i, zh: /[这们说过还选场对时间没给为]/ };
      const strange = new Set();
      if (now === 'ja' || now === 'ko' || now === 'es')
        for (const text of texts(document.body)) {
          const said = plain(text.data);
          if (
            !there(text.parentElement) ||
            own(said) ||
            text.parentElement.closest('[data-prompt-editor],.group\\/reply,[data-message],[lang]:not(html)')
          )
            continue;
          if (other.en.test(said) || other.zh.test(said)) strange.add(said.slice(0, 90));
        }
      return { cut: [...cut], strange: [...strange] };
    },
    [tongue, known],
  );

export function tongueDetours({ page, id, words, say, shot, pause, until, get, tab, settle, tongue, origin, make }) {
  const shut = async () => {
    await page.keyboard.press('Escape');
    await pause(500);
  };
  return {
    async tongue() {
      const told = storyIn(tongue);
      const text = JSON.stringify(told);
      await settle('steps');
      await shot('first');
      // every page of the settings
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('openfilm:open-settings', { detail: 'general' })));
      const places = page
        .locator('[role=dialog]')
        .first()
        .locator('nav button, aside button')
        .filter({ has: page.locator('svg') });
      await places.first().waitFor();
      for (let n = 0; n < (await places.count()); n += 1) {
        if (!(await places.nth(n).innerText()).trim()) continue;
        await places.nth(n).click();
        await pause(700);
        await shot(`set-${n + 1}`);
      }
      await places.first().click();
      await pause(400);
      await id('licences-open').scrollIntoViewIfNeeded();
      await shot('about');
      await id('licences-open').click();
      await pause(900);
      await shot('licences');
      await shut();
      await shut();
      // a story in that language
      const mine = await make(told.episode.title, text);
      await page.goto(`${origin}/projects/${mine}?view=story`);
      await page.locator('.react-flow__node').first().waitFor();
      await pause(1800);
      await shot('board');
      say(
        ((await get(`/api/plugins/story/projects/${mine}/story`)).story?.languages.default ?? '').slice(0, 2) === tongue,
        'tongue: a story in that language opens',
      );
      for (const [card, name] of [
        ['s1', 'scene'],
        ['c1', 'choice'],
        ['e2', 'ending'],
      ]) {
        await page.locator(`.react-flow__node[data-id=${card}]`).click({ position: { x: 20, y: 8 } });
        await pause(800);
        await shot(name);
        const more = page.locator('.pb-float.is-bare button').last();
        if (await more.count()) {
          await more.click();
          await pause(700);
          await shot(`${name}-more`);
          await shut();
        }
        await page.locator('.react-flow__pane').click({ position: { x: 8, y: 8 } });
        await pause(300);
      }
      await page.locator('[data-plugin-settings=story]').click();
      await pause(900);
      await shot('story-settings');
      if (await id('settings-memory').count()) {
        await id('settings-memory').click();
        await pause(700);
        await shot('memory');
        await shut();
      } else await shut();
      await shut();
      await page.keyboard.press('Meta+k');
      await pause(900);
      await shot('search');
      await shut();
      await id('models').click();
      await pause(900);
      await shot('models');
      await shut();
      await page.locator('[data-plugin-tool$=":share"]').first().click();
      await id('share').waitFor();
      await pause(900);
      await shot('share');
      if (await id('share-to-film').count()) {
        await id('share-to-film').click();
        await pause(900);
        await shot('share-film');
        await shut();
      }
      await shut();
      await tab('cut');
      await pause(2500);
      await shot('cut');
      await tab('story');
      await tab('play');
      await shot('play');
      await id('play-start').click();
      await pause(1500);
      const option = page.locator('.psp-option');
      await until(async () => {
        if (await option.count()) return true;
        await page.keyboard.press('ArrowRight');
        await pause(500);
        return null;
      }, 30000);
      await pause(600);
      await shot('play-choice');
      await option.first().click();
      const end = page.locator('.psp-end, .psp-ending, [data-testid=playtest-restart]');
      say(
        await until(async () => {
          if (await end.count()) return true;
          await page.keyboard.press('ArrowRight');
          await pause(500);
          return null;
        }, 30000),
        'tongue: it plays to an ending in the words of that language',
        await words(page.locator('.psp-stage')),
      );
      await pause(900);
      await shot('play-end');
    },
  };
}
