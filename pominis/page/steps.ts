/**
 * What the assistant does with a story, in the chat's rows of steps: said in words instead of a command or a file's name. A step is an
 * act of their chat with a name of ours, `story.<what>` or `story.<what>:<scene>`; `stepWords` says it when their table is asked for it.
 * No React and no page of its own (rules.mjs puts the calls into their files while the page is built).
 */
import { by as pick, tongueOf } from '../../plugins/story/speak.mjs';
import { by, MORE } from './tongue.ts';
export type Step = { act: string };
const OPEN = /〔([a-z][a-z0-9_]*)〕/;

/** The scene of the story somebody's words stand in: the story page beside the chat knows it (plugins/story/src/bench.tsx). */
const sceneOf = (text: unknown): string | null =>
  typeof text === 'string' && text
    ? (globalThis as { pominisSceneOf?: (text: string) => string | null }).pominisSceneOf?.(text) ?? null
    : null;
const named = (what: string, scene?: string | null): Step => ({ act: `story.${what}${scene ? `:${scene.toLowerCase()}` : ''}` });

/** Our step for a tool call, null for one that is not worth a row, undefined for one that has nothing to do with a story. */
export function storyStep(
  kind: string | undefined,
  files: readonly string[],
  command: string | undefined,
  input: Record<string, unknown>,
): Step | null | undefined {
  const step = stepOf(kind, files, command, input);
  const [, what, scene] = /^story\.([a-z]+)(?::([a-z0-9_]+))?$/.exec(step?.act ?? '') ?? [];
  // the board shows where it works (plugins/story), before the change is there
  if (what && typeof window !== 'undefined')
    window.dispatchEvent(
      new CustomEvent('pominis:assistant', {
        detail: { what, scene: scene ?? null, old: typeof input.old_string === 'string' ? input.old_string : null },
      }),
    );
  return step;
}
function stepOf(
  kind: string | undefined,
  files: readonly string[],
  command: string | undefined,
  input: Record<string, unknown>,
): Step | null | undefined {
  const typed = typeof input.command === 'string' ? input.command : command ?? '';
  const ran =
    /(?:pominis|openfilm)["']?\s+story\s+(show|check|agree|redraw|film|still|draw|look|voice|models|faces|unlike|sheet|mode|script|meet|before|next|sounds|write|whatif|language)\b(?:\s+([a-z][a-z0-9_]*)\b)?/i.exec(
      typed,
    );
  if (ran)
    return named(
      {
        show: 'look',
        check: 'check',
        agree: 'begin',
        redraw: 'redraw',
        film: 'film',
        still: 'still',
        draw: 'draw',
        look: 'face',
        voice: 'voice',
        models: 'models',
        faces: 'faces',
        unlike: 'faces',
        sheet: 'sheet',
        mode: 'mode',
        script: 'script',
        meet: 'meet',
        before: 'before',
        next: 'next',
        sounds: 'sound',
        write: 'write',
        whatif: 'write',
        language: 'change',
      }[ran[1].toLowerCase()]!,
      /^(check|agree|look|voice|models|faces|unlike|mode|script|meet|before|next|sounds|write|whatif|language)$/i.test(ran[1])
        ? null
        : ran[2],
    );
  if (/(?:pominis|openfilm)["']?\s+skill\s/i.test(typed)) return named('learn');
  if (/(?:pominis|openfilm)["']?\s+story(?:\s|$)/i.test(typed)) return named('look'); // without a word we know it tells of the story
  if (files.length !== 1) return undefined;
  const file = files[0]!.split('\\').join('/');
  if (/\/skills\/story\//.test(file)) return named('learn');
  if (/(?:^|\/)\.openfilm\/faces\//.test(file)) return named('faces');
  if (/(?:^|\/)story\/script\.txt$/.test(file)) return named('script');
  if (/(?:^|\/)story\/looks\.json$/.test(file)) return named(kind === 'edit' ? 'looks' : 'look');
  if (/(?:^|\/)story\/sound\.json$/.test(file)) return named(kind === 'edit' ? 'sound' : 'look');
  const planned = /(?:^|\/)story\/pictures\/([a-z][a-z0-9_]*)\.json$/.exec(file)?.[1];
  if (planned) return named(kind === 'edit' ? 'plan' : 'look', planned);
  const outline = /(?:^|\/)story\/outline\.json$/.test(file);
  if (!outline && !/(?:^|\/)story\/story\.json$/.test(file)) return undefined;
  if (kind === 'read' || kind === 'search') return named('look');
  if (kind !== 'edit') return undefined;
  if (outline) return named(typeof input.content === 'string' ? 'outline' : 'reoutline');
  const old = typeof input.old_string === 'string' ? input.old_string : '';
  const first = OPEN.exec(old)?.[1];
  return first ? named('write', first) : old ? named('change', sceneOf(old) ?? sceneOf(input.new_string)) : named('write');
}
/** The command of a call with all its words, for `storyStep`: Codex sends them one by one, others put them into the call's name. What a person is shown of a command is OpenFilm's to say. */
export const typedIn = (name: string, input: Record<string, unknown>) =>
  Array.isArray(input.command) ? input.command.map(String).join(' ') : name;
/** A command of this program as somebody reads it: by its name here, without the folder it lies in. */
export const asTyped = (command: string) =>
  command.replace(/(?:'[^'\n]*\/|"[^"\n]*\/|(?<![\w./-])\/[^\s'"]*\/)?(?<![\w.-])(?:openfilm|pominis)['"]?(?= [a-z-])/g, 'pominis');
export const isStoryStep = (act: string | undefined) => Boolean(act?.startsWith('story.'));
type Row = { kind: string; label?: string; outcome?: string };
/** A step with a story that did not succeed and was done again right after: the words that did not fit are found, the outline changed. What went wrong on the way is no news. */
export const doneAgain = (row: Row, rows: readonly Row[]) => {
  const what = row.outcome === 'failed' ? /^act\.story\.[a-z]+/.exec(row.label ?? '')?.[0] : undefined;
  return (
    Boolean(what) &&
    rows
      .slice(rows.indexOf(row) + 1)
      .some((one) => one.outcome === 'completed' && /^act\.story\.[a-z]+/.exec(one.label ?? '')?.[0] === what)
  );
};
/** It only looks something up: that it is not there is an answer, and nothing has failed. */
export const onlyLooks = (act: string | undefined) =>
  /^story\.(?:look|learn|script|models|faces|sheet|before|meet)(?![a-z])/.test(act ?? '');

const SAID: Record<string, [zh: string, done: string, en: string, enDone: string]> = {
  look: ['正在查看故事', '已查看故事', 'Looking at the story', 'Looked at the story'],
  'look:': ['正在查看{s}', '已查看{s}', 'Looking at {s}', 'Looked at {s}'],
  script: ['正在读取剧本', '已读取剧本', 'Reading your script', 'Read your script'],
  learn: ['正在构思写法', '已确定写法', 'Reading the writing guide', 'Read the writing guide'],
  outline: ['正在编写大纲', '已编写大纲', 'Writing the outline', 'Wrote the outline'],
  reoutline: ['正在修改大纲', '已修改大纲', 'Changing the outline', 'Changed the outline'],
  begin: ['正在按大纲开始', '已按大纲开始', 'Starting from the outline', 'Started from the outline'],
  write: ['正在编写故事', '已编写故事', 'Writing the story', 'Wrote the story'],
  'write:': ['正在编写{s}', '已编写{s}', 'Writing {s}', 'Wrote {s}'],
  change: ['正在修改故事', '已修改故事', 'Changing the story', 'Changed the story'],
  'change:': ['正在修改{s}', '已修改{s}', 'Changing {s}', 'Changed {s}'],
  check: ['正在检查所有路线', '已检查所有路线', 'Checking every path', 'Checked every path'],
  before: ['正在读取上一集', '已读取上一集', 'Reading the episode before', 'Read the episode before'],
  next: ['正在准备下一集', '已准备下一集', 'Preparing the next episode', 'Prepared the next episode'],
  meet: ['正在检查路线汇合处', '已检查路线汇合处', 'Checking where paths meet', 'Checked where paths meet'],
  looks: ['正在设计人物形象', '已设计人物形象', 'Designing the characters', 'Designed the characters'],
  plan: ['正在规划画面', '已规划画面', 'Planning the pictures', 'Planned the pictures'],
  'plan:': ['正在规划{s}的画面', '已规划{s}的画面', 'Planning the pictures for {s}', 'Planned the pictures for {s}'],
  sound: ['正在规划音乐和音效', '已规划音乐和音效', 'Planning music and sounds', 'Planned music and sounds'],
  voice: ['正在选择声音', '已选择声音', 'Choosing a voice', 'Chose a voice'],
  /* it may have found that a yes is missing first, or nothing to do: what came of it stands in its answer */ draw: [
    '正在生成图片和配音',
    '已处理图片和配音',
    'Making pictures and voices',
    'Worked on pictures and voices',
  ],
  'draw:': [
    '正在生成{s}的图片和配音',
    '已处理{s}的图片和配音',
    'Making pictures and voices for {s}',
    'Worked on pictures and voices for {s}',
  ],
  sheet: ['正在查看图片', '已查看图片', 'Looking at the pictures', 'Looked at the pictures'],
  'sheet:': ['正在查看{s}的图片', '已查看{s}的图片', 'Looking at the pictures of {s}', 'Looked at the pictures of {s}'],
  mode: ['正在记录创作方式', '已记录创作方式', 'Noting who decides', 'Noted who decides'],
  face: ['正在更换形象', '已更换形象', 'Changing the look', 'Changed the look'],
  models: ['正在查看模型', '已查看模型', 'Looking at the models', 'Looked at the models'],
  faces: ['正在检查人物形象', '已检查人物形象', 'Looking at the faces', 'Looked at the faces'],
  redraw: ['正在重新生成', '已重新生成', 'Redrawing', 'Redrawn'],
  film: ['正在编排镜头', '已编排镜头', 'Laying out the shots', 'Laid out the shots'],
  'film:': ['正在编排{s}的镜头', '已编排{s}的镜头', 'Laying out the shots of {s}', 'Laid out the shots of {s}'],
  still: ['正在移除图片动态', '已移除图片动态', 'Removing motion from a picture', 'Removed motion from a picture'],
  'still:': [
    '正在移除{s}的图片动态',
    '已移除{s}的图片动态',
    'Removing motion from a picture of {s}',
    'Removed motion from a picture of {s}',
  ],
};
/** The words for one of our steps (`act.story.write:s3`, `actDone.story.write:s3`); null: it is not ours. */
export function stepWords(path: string, locale: string): string | null {
  const found = /^act(Done)?\.story\.([a-z]+)(?::([a-z0-9_]+))?$/.exec(path);
  if (!found) return null;
  const [, done, what, scene] = found;
  const row = (scene && SAID[`${what}:`]) || SAID[what!];
  if (!row) return null;
  const tag = tongueOf(locale);
  const number = /^s(\d+)$/.exec(scene ?? '')?.[1];
  const where = number
    ? pick(locale, {
        zh: `第 ${number} 场`,
        en: `scene ${number}`,
        ja: `シーン ${number}`,
        ko: `장면 ${number}`,
        es: `la escena ${number}`,
      })
    : pick(locale, {
        zh: '一处选择或结局',
        en: 'a choice or an ending',
        ja: '選択かエンディング',
        ko: '선택이나 엔딩',
        es: 'una decisión o un final',
      });
  const theirs = tag === 'zh' || tag === 'en' ? undefined : MORE[tag]?.steps[scene && SAID[`${what}:`] ? `${what}:` : what!];
  return (theirs?.[done ? 1 : 0] ?? row[(tag === 'zh' ? 0 : 2) + (done ? 1 : 0)]!).replace('{s}', where);
}

/** A reference as it stands in a message: `[1: S2 · picture 4](story/story.json#picture=s2.4)`. */
const REFERENCE = String.raw`\[(?:\d+: )?([^\]]*)\](?:\((?:[^()]|\([^()]*\))*\))?`;
/** The same where a person's own words stand beside it: only what has a number before its name, which nobody writes by hand. */
const POINTED = String.raw`\[\d+: ([^\]]*)\](?:\((?:[^()]|\([^()]*\))*\))?`;
const inWords = (text: string, tag: string) =>
  text
    .replace(new RegExp(REFERENCE, 'g'), '$1')
    .replace(
      /(?:[\w./-]*\/)?story\/story\.json(?:#(scene|line|picture)=([a-z][a-z0-9_]*)(?:\.(\d+))?)?/g,
      (_all, kind?: string, scene?: string, n?: string) =>
        !scene
          ? ''
          : `${scene.toUpperCase()}${
              n
                ? pick(tag, {
                    zh: ` 第 ${n} ${kind === 'line' ? '句' : '张图'}`,
                    en: ` ${kind} ${n}`,
                    ja: ` ${kind === 'line' ? `${n} 行目` : `画像 ${n}`}`,
                    ko: ` ${kind === 'line' ? `${n}번째 줄` : `그림 ${n}`}`,
                    es: ` ${kind === 'line' ? 'línea' : 'imagen'} ${n}`,
                  })
                : ''
            }`,
    )
    .replace(/\s+/g, ' ')
    .trim();
/** A message as it was written, with what it points at called by its name; `parts`: the names and what stands between them. */
export const parts = (text: string): { text: string; name: boolean }[] => {
  const all: { text: string; name: boolean }[] = [];
  let at = 0;
  for (const found of text.matchAll(new RegExp(POINTED, 'g'))) {
    if (found.index > at) all.push({ text: text.slice(at, found.index), name: false });
    all.push({ text: found[1] ?? '', name: true });
    at = found.index + found[0].length;
  }
  return at < text.length ? [...all, { text: text.slice(at), name: false }] : all;
};
export const plainly = (text: string) =>
  parts(text)
    .map((one) => one.text)
    .join('');
const writtenIn = (text: string) =>
  /[\u3040-\u30ff]/.test(text) ? 'ja' : /[\uac00-\ud7af]/.test(text) ? 'ko' : /[\u4e00-\u9fff]/.test(text) ? 'zh' : 'en';
/** A conversation is named by the person's words; what they pointed at before or after them is left out, and inside a sentence it is a place as they see it, never a file. Nothing but a place: that is its name. */
export const titled = (text: string, tag = writtenIn(text)) =>
  inWords(text.trim().replace(new RegExp(`^(?:${REFERENCE}\\s*)+|(?:\\s*${REFERENCE})+$`, 'g'), ''), tag) || inWords(text, tag);
/** The same for a name that was given before there was this rule, "S3 · picture 3(story/stor…", as the lists of conversations show it. */
export const renamed = (name: string) => {
  if (!/\(s(?:tory[^)]*)?(?:\)|…|$)/.test(name)) return name;
  const bare = name
    .replace(/S\d+(?: · (?:第 \d+ [张图句]+|picture \d+|line \d+)| [^()]{1,40}?)?\((?:story[^)]*|s)(?:\)|…|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return bare || name.replace(/\((?:story[^)]*|s)(?:\)|…|$)/g, '').trim();
};

export type Changes = readonly { path: string; change?: string; hunks?: { lines: string[] }[] }[];
/** The cards of the story a turn has written on, by the words it has put there; [] when they do not say it, null when it has touched none. */
export function changedCards(all: Changes): string[] | null {
  const planned = all.flatMap((one) => /^story\/pictures\/([a-z][a-z0-9_]*)\.json$/.exec(one.path)?.[1] ?? []);
  const story = all.find((one) => one.path === 'story/story.json');
  if (!story) return planned.length ? planned : null;
  const put = (story.hunks ?? []).flatMap((one) => one.lines.filter((line) => line[0] === '+'));
  return [...new Set([...put.flatMap((line) => sceneOf(/: "(.*)",?$/.exec(line)?.[1]) ?? []), ...planned])];
}

/** What a turn changed, under its answer: our two files in words, null when anything else was changed too (then their list of files stands). */
export function changedWords(all: Changes, tag?: string): string | null {
  const say = (words: Parameters<typeof by<string>>[0]) => by(words, tag);
  const changes = all.filter((one) => !/^assets\/(image|audio|video|story)\//.test(one.path)); // pictures and sounds the Studio has made meanwhile stand on the board
  const outline = changes.find((one) => one.path === 'story/outline.json');
  const story = changes.find((one) => one.path === 'story/story.json');
  const looks = changes.filter((one) => /^story\/(looks\.json|cast\.json|sound\.json|pictures\/[a-z][a-z0-9_]*\.json)$/.test(one.path));
  if (!changes.length || changes.length !== Number(Boolean(outline)) + Number(Boolean(story)) + looks.length) return null;
  const written = new Set(
    (story?.hunks ?? []).flatMap((one) => one.lines.filter((line) => line[0] === '-').flatMap((line) => OPEN.exec(line)?.[1] ?? [])),
  ).size;
  if (story)
    /* how many is not known here: the Studio's writer writes beside the assistant, and "Wrote 3 scenes" stood there when it was ten */
    return written === 1
      ? say({
          zh: '已编写一场',
          en: 'Wrote a scene',
          ja: '1 シーンを書きました',
          ko: '장면 하나를 썼습니다',
          es: 'Una escena escrita',
        })
      : written || story.change === 'added'
      ? say({
          zh: '已编写故事',
          en: 'Wrote the story',
          ja: 'ストーリーを書きました',
          ko: '스토리를 썼습니다',
          es: 'Historia escrita',
        })
      : say({
          zh: '已修改故事',
          en: 'Changed the story',
          ja: 'ストーリーを直しました',
          ko: '스토리를 고쳤습니다',
          es: 'Historia cambiada',
        });
  if (!outline) {
    const scenes = looks.filter((one) => one.path.startsWith('story/pictures/')).length;
    return scenes
      ? say({
          zh: `已规划 ${scenes} 场的画面`,
          en: `Planned the pictures for ${scenes} ${scenes === 1 ? 'scene' : 'scenes'}`,
          ja: `${scenes} シーンの撮り方を決めました`,
          ko: `장면 ${scenes}개의 그림을 구상했습니다`,
          es: `Imágenes planeadas para ${scenes} ${scenes === 1 ? 'escena' : 'escenas'}`,
        })
      : say({
          zh: '已设计人物形象',
          en: 'Designed the characters',
          ja: '人物の見た目を決めました',
          ko: '인물의 모습을 정했습니다',
          es: 'Personajes diseñados',
        });
  }
  return outline!.change === 'added'
    ? say({ zh: '已编写大纲', en: 'Wrote the outline', ja: '構成を書きました', ko: '개요를 썼습니다', es: 'Esquema escrito' })
    : say({ zh: '已修改大纲', en: 'Changed the outline', ja: '構成を直しました', ko: '개요를 고쳤습니다', es: 'Esquema cambiado' });
}
