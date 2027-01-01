/** What a check found, for people, in English or Chinese: one line each, with the line of the file. */
import { findingText, isNewer, pickText } from '../../plugins/story/core.mjs';

/** What only the kit says: of the text of a file and of the files beside it, and round what a check found. */
const KIT = {
  en: {
    newer: 'This story is written in version {version} of the format; this kit reads version 1. A newer kit reads it.',
    shape_name_twice:
      '“{name}” stands here twice, first on line {first}. A program that reads the file sees only one of the two: give one another name, or take it out.',
    near: ' Did you mean “{near}”?',
    missing: '{path} is not there',
    kind: '{path} is not {what}',
    late: '{path} has its index at the end, so it starts late on the web. ffmpeg can move it: ffmpeg -i yours -c copy -movflags +faststart new.mp4',
    changed: '{path} has changed since `files` was written: take `files` out, or pack the story again',
    jpg: 'a JPEG picture',
    png: 'a PNG picture',
    webp: 'a WebP picture',
    mp4: 'an MP4 video; ffmpeg makes one: ffmpeg -i yours -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4',
    m4a: 'an M4A sound; ffmpeg makes one: ffmpeg -i yours -c:a aac new.m4a',
    vtt: 'WebVTT captions',
    error: 'error  ',
    warning: 'warning',
    line: 'line {n}  ',
    guessed: 'Who speaks, judging by the form of the names (`people` would settle it): {names}',
    paste: 'Who speaks, for you to paste into the story; leave out anyone who is not a person:',
    good: 'Every path through it reaches an ending',
    partly: 'So far as it was looked at, every path reaches an ending. It is too large for all of it',
  },
  zh: {
    newer: '此故事使用格式的第 {version} 版，本工具只能读取第 1 版。请使用更新的版本。',
    shape_name_twice: '“{name}” 在此出现两次，第一次在第 {first} 行。程序读取时只会看到其中一个：请将其中一个改名或删除。',
    near: '是否应为 “{near}”？',
    missing: '找不到 {path}',
    kind: '{path} 不是{what}',
    late: '{path} 的索引位于文件末尾，在网上播放时开始较慢。可用 ffmpeg 移动：ffmpeg -i 原文件 -c copy -movflags +faststart new.mp4',
    changed: '{path} 在写入 `files` 之后有改动：请删除 `files`，或重新打包',
    jpg: ' JPEG 图片',
    png: ' PNG 图片',
    webp: ' WebP 图片',
    mp4: ' MP4 视频，可用 ffmpeg 转换：ffmpeg -i 原文件 -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4',
    m4a: ' M4A 声音，可用 ffmpeg 转换：ffmpeg -i 原文件 -c:a aac new.m4a',
    vtt: ' WebVTT 字幕',
    error: '错误',
    warning: '提醒',
    line: '第 {n} 行  ',
    guessed: '根据写法判断的说话者（可用 `people` 写明）：{names}',
    paste: '以下为说话者，可直接粘贴到故事中；请去掉不是人物的条目：',
    good: '每条路线都能到达结局',
    partly: '已检查的部分中，每条路线都能到达结局。故事过大，未能全部检查',
  },
};
export const tongue = (language) => (/^zh(?![a-z])/i.test(language ?? '') ? 'zh' : 'en');
const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (whole, name) => String(values[name] ?? whole));

/** A finding (`code`, `params`) as a sentence. `language`: "zh…" is Chinese, everything else English. `story`: only needed to recognize a newer one.
 * @returns {string} */
export function sentence(
  /** @type {{ code: string, params?: Record<string, unknown> }} */ { code, params = {} },
  /** @type {string} */ language = 'en',
  /** @type {unknown} */ story = null,
) {
  const kit = KIT[tongue(language)];
  if (code === 'shape_format' && isNewer(story)) return fill(kit.newer, { version: story.formatVersion });
  if (code === 'file') return fill(kit[params.wrong], { ...params, what: kit[params.what] });
  return (
    (kit[code] ? fill(kit[code], params) : findingText({ code, params }, tongue(language))) + (params.near ? fill(kit.near, params) : '')
  );
}

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "28 to 30 seconds", "70 seconds to 2 minutes" */
export const span = (least, most, language = 'en') => {
  const zh = language === 'zh';
  const [seconds_, minutes] = zh ? ['秒', '分钟'] : ['seconds', 'minutes'];
  const [a, b] = [least, most].map((seconds) => (seconds < 90 ? [Math.round(seconds), seconds_] : [Math.round(seconds / 60), minutes]));
  return a.join() === b.join() ? b.join(' ') : `${a[1] === b[1] ? a[0] : a.join(' ')} ${zh ? '到' : 'to'} ${b.join(' ')}`;
};
/** How large it is, in a line. */
export const size = (title, stats, language) => {
  const { scenes, choices, endings, routes: paths, routesCapped: more, minSeconds, maxSeconds } = stats;
  return language === 'zh'
    ? `《${title}》：${scenes} 场，${choices} 个选择，${endings} 个结局，${more ? '超过 ' : ''}${paths} 条路线${
        minSeconds ? `，时长 ${span(minSeconds, maxSeconds, 'zh')}` : ''
      }`
    : `${title}: ${count(scenes, 'scene')}, ${count(choices, 'choice')}, ${count(endings, 'ending')}, ${more ? 'more than ' : ''}${count(
        paths,
        'path',
      )}${minSeconds ? `, ${span(minSeconds, maxSeconds)}` : ''}`;
};

export function report({ story, path }, { findings, stats, speaks }, language = 'en') {
  const zh = tongue(language) === 'zh';
  const kit = KIT[tongue(language)];
  const title = pickText(story?.episode?.title, story?.languages?.default ?? 'en', zh ? 'zh-Hans' : 'en') || path;
  const [wrong, doubtful] = ['error', 'warning'].map((level) => findings.filter((one) => one.level === level));
  const rows = [...wrong, ...doubtful].map(
    (one) =>
      `${kit[one.level]}  ${one.line ? fill(kit.line, { n: one.line }) : ''}${one.text}${
        one.code === 'file' ? '' : `  [${[one.code, one.place].filter(Boolean).join(' ')}]`
      }`,
  );
  const unknown = findings.find((one) => one.code === 'speaker_unknown');
  const whole = !findings.some((one) => one.code === 'not_fully_checked');
  const rest = doubtful.length && (zh ? `${doubtful.length} 个提醒` : count(doubtful.length, 'warning'));
  return [
    stats ? size(title, stats, tongue(language)) : title,
    ...(speaks.length && !story.people ? [fill(kit.guessed, { names: speaks.join(zh ? '、' : ', ') })] : []),
    ...rows,
    ...(unknown ? [`${kit.paste}\n  "people": ${JSON.stringify(unknown.fix[0].value)}`] : []),
    wrong.length
      ? `${zh ? `${wrong.length} 个错误` : count(wrong.length, 'error')}${rest ? (zh ? '，' : ', ') + rest : ''}`
      : `${whole ? kit.good : kit.partly}${rest ? (zh ? '；' : '; ') + rest : ''}${zh ? '。' : '.'}`,
  ].join('\n');
}
