/**
 * What `import` says to a maker, in Chinese and in English: for somebody who edits films, never for a programmer. `error`: nothing is made until it is right;
 * `note`: it is made, and this is worth a look.
 */
export const SAYS = {
  no_folder: ['error', '未找到文件夹 {path}。', 'There is no folder {path}.'],
  no_table: [
    'error',
    '文件夹 {path} 中没有表格。请放入一张 CSV 格式的表格，每个片段占一行，表头为：片段、问题、选项 1、去向 1 …… 结局。示例见工具包中的 template/故事表.csv。',
    'There is no table in the folder {path}. It needs one, saved as CSV, with a row for each clip and the head: Clip, Question, Option 1, Goes to 1 … Ending. One with an example lies in the kit: template/story-table.csv.',
  ],
  not_csv: [
    'error',
    '请先将《{file}》保存为 CSV。Excel：文件 → 另存为 → CSV UTF-8；Numbers：文件 → 导出为 → CSV。保存到同一文件夹后重新运行。',
    '“{file}” has to be saved as CSV first. Excel: File → Save As → CSV UTF-8. Numbers: File → Export To → CSV. Save it in the same folder and run this again.',
  ],
  no_head: [
    'error',
    '《{file}》中没有表头。请添加一行：片段、问题、选项 1、去向 1 …… 结局，格式参考 template/故事表.csv。',
    '“{file}” has no head row. One row has to say: Clip, Question, Option 1, Goes to 1 … Ending. Take it from template/story-table.csv.',
  ],
  tables_many: [
    'error',
    '文件夹中有多张表格：{files}。请只保留一张。',
    'There is more than one table in the folder: {files}. Leave only one.',
  ],
  no_rows: ['error', '表格中没有片段。', 'The table has no clips yet.'],
  out_taken: [
    'error',
    '输出文件夹 {path} 中已有其他文件，未作更改。请用 --out 指定新的文件夹。',
    'The folder for the story, {path}, holds something else already, and was left alone. Name a new one with --out.',
  ],

  no_clip: ['error', '缺少片段的文件名。', 'The name of the clip is missing.'],
  clip_missing: ['error', '文件夹中没有片段 {clip}。', 'the clip {clip} is not in the folder.'],
  twice: [
    'error',
    '片段 {clip} 重复。每个片段只占一行；如需在两处使用，请在文件名后添加标记：{clip} #1 和 {clip} #2。',
    'both are {clip}. A clip has one row. To use it at two places of the story, put a mark behind its name: {clip} #1 and {clip} #2.',
  ],
  to_missing: ['error', '{what} {clip} 不在文件夹中。', '{what} {clip}, which is not in the folder.'],
  to_no_row: [
    'error',
    '{what} {clip} 在文件夹中，但表格中没有对应的行。',
    '{what} {clip}, which is in the folder but has no row in the table.',
  ],
  which: [
    'error',
    '{what} {clip} 在表格中有多行：{same}。请注明具体是哪一行。',
    '{what} {clip}, which has several rows: {same}. Say which one.',
  ],
  by_option: ['', '选项「{label}」指向的片段', 'the option “{label}” leads to'],
  by_itself: ['', '后续片段', 'the film goes on with'],
  by_nobody: ['', '超时后的片段', 'without a pick it goes on with'],
  no_target: ['error', '选项「{label}」未填写去向。', 'the option “{label}” does not say which clip it leads to.'],
  no_label: ['error', '“去向 {n}”为 {clip}，但选项 {n} 没有文字。', '“Goes to {n}” says {clip}, but option {n} has no words.'],
  no_options: ['error', '问题「{ask}」没有选项。', 'it asks “{ask}”, but there are no options.'],
  options_many: ['error', '最多支持 {most} 个选项。', 'there can be up to {most} options.'],
  label_long: ['error', '选项「{label}」过长，最多 {most} 个字。', 'the option “{label}” is too long: up to {most} characters.'],
  ask_long: ['error', '问题过长，最多 {most} 个字。', 'the question is too long: up to {most} characters.'],
  both: [
    'error',
    '同时填写了结局「{title}」和后续片段。片段播放结束后只能进入结局或下一个片段。',
    'it has the ending “{title}” and also leads on. After a clip comes either an ending or another clip.',
  ],
  no_end: ['error', '{clip} 之后没有片段，也没有结局。', 'after {clip} nothing follows, and no ending is written either.'],
  timer_wrong: [
    'error',
    '限时为「{value}」，应为 {least} 至 {most} 之间的整数，单位为秒。',
    'the time limit says “{value}”; it has to be a whole number of seconds from {least} to {most}.',
  ],
  no_other: ['error', '设置了限时，但未填写超时去向。', 'there is a time limit, but not which clip comes if nobody picks.'],
  dead_end: [
    'error',
    '从此处开始，任何选择都无法到达结局。请为其中一个片段添加结局，或添加通向结局的选项。',
    'from here on no ending can be reached, whatever one picks: it goes round and round. Give one of these clips an ending, or an option that leads out.',
  ],
  dead_option: [
    'error',
    '选择「{label}」后无法到达结局。请为后续片段添加结局，或添加通向结局的选项。',
    'after “{label}” no ending can be reached, whatever one picks: it goes round and round. Give one of the clips behind it an ending, or an option that leads out.',
  ],
  never_ends: [
    'error',
    '观众不作选择时，影片会从此处开始循环，无法到达结局。请修改“超时去向”。',
    'a viewer who presses nothing goes round from here for ever and never reaches an ending. Change what comes if nobody picks.',
  ],
  unreadable: [
    'error',
    '无法打开 {clip}：文件可能不完整，或不是视频。',
    '{clip} cannot be opened: perhaps it was not exported to its end, or it is not a video.',
  ],
  no_picture: ['error', '{clip} 只有声音，没有画面。', '{clip} has only sound and no picture.'],
  language_wrong: [
    'error',
    '无法识别语言「{value}」。请填写语言名称（中文、English、日本語）或代码（zh、en、ja）。',
    'the language “{value}” is not known. Please write a name such as English or 中文, or a code such as en or zh.',
  ],
  address_wrong: [
    'error',
    '网址 {value} 无效：须以 https:// 开头，且不含空格和汉字。建议从浏览器地址栏复制。',
    'the address {value} has to begin with https:// and have no spaces in it. It is safest to copy it from the browser.',
  ],

  unreached: [
    'note',
    '没有片段通向 {clip}，故事中不包含该片段。',
    'nothing leads to {clip}, so no viewer would see it. It is left out of the story.',
  ],
  not_in_table: [
    'note',
    '表格中没有 {files}，故事中不包含这些文件。',
    'The folder also has {files}, not named in the table. They are left out of the story.',
  ],
  column_unknown: ['note', '无法识别“{name}”列，已忽略。', 'The column “{name}” is not known and was not used.'],
  fact_unknown: ['note', '无法识别“{name}”，已忽略。', '“{name}” is not known and was not used.'],
  timer_unused: [
    'note',
    '该片段没有选项，限时和“超时去向”已忽略。',
    'there are no options here, so the time limit and what comes without a pick were not used.',
  ],
  other_unused: [
    'note',
    '填写了“超时去向”，但没有限时：影片将等待观众选择。',
    'it says what comes if nobody picks, but has no time limit: it waits until the viewer picks.',
  ],
  only_one: [
    'note',
    '只有一个选项，且超时后进入同一片段：不显示问题，直接播放下一个片段。',
    'there is one option, a time limit, and the same clip without a pick: the viewer will not see the question, the film simply goes on.',
  ],
  wide: [
    'note',
    '画面为 {size}，宽于 {stage}：播放时左右各裁去 {share}%。',
    'the picture is {size}, wider than {stage}: {share}% are cut off on the left and on the right when it plays.',
  ],
  tall: [
    'note',
    '画面为 {size}，高于 {stage}：播放时上下各裁去 {share}%。',
    'the picture is {size}, taller than {stage}: {share}% are cut off at the top and at the bottom when it plays.',
  ],
  other_way: [
    'note',
    '画面为 {size}，与其他片段（{stage}）的方向不同：播放时将缩小显示，两侧为黑色。',
    'the picture is {size}, not upright or not wide as the others ({stage}): it plays smaller, with black beside it.',
  ],
  bars_top: [
    'note',
    '画面上下带有黑边，各占 {share}%，未裁剪。',
    'black bars are burnt into the picture, {share}% each at the top and at the bottom. They were not cut.',
  ],
  bars_side: [
    'note',
    '画面左右带有黑边，各占 {share}%，未裁剪。',
    'black bars are burnt into the picture, {share}% each on the left and on the right. They were not cut.',
  ],
  no_sound: ['note', '{clip} 没有声音。如非有意，请重新导出。', '{clip} has no sound. If that is not meant, export it again.'],
  heavy: [
    'note',
    '{clip} 码率过高（{rate} Mbps），移动网络下可能卡顿。建议以 8 至 12 Mbps 导出。',
    '{clip} is heavy, {rate} Mbit a second, and will stall on a phone. 8 to 12 Mbit a second is enough when you export it.',
  ],
  sound_up: [
    'note',
    '全片音量提高 {gain} dB（原平均响度 {was} LUFS，网络常用 −14）。各片段调整幅度相同，相对音量不变。',
    'The sound of the whole film was raised by {gain} dB (it was {was} LUFS on average; on the web −14 is usual). Every clip by the same, so they are as loud beside each other as you made them.',
  ],
  sound_down: [
    'note',
    '全片音量降低 {gain} dB（原平均响度 {was} LUFS，网络常用 −14）。各片段调整幅度相同，相对音量不变。',
    'The sound of the whole film was lowered by {gain} dB (it was {was} LUFS on average; on the web −14 is usual). Every clip by the same, so they are as loud beside each other as you made them.',
  ],
  sound_held: [
    'note',
    '提高音量后，超出上限的峰值已压低（最多 {held} dB）。',
    'After that the loudest moments would have been above the limit; they were held down a little ({held} dB at most).',
  ],
  caption_alone: [
    'note',
    '未使用字幕 {files}：文件名须与片段一致，可附加语言代码，例如 01.srt、01.en.srt。',
    'The captions {files} were not used: they need the name of their clip, and may have a language behind it, such as 01.srt or 01.en.srt.',
  ],
  caption_kind: ['note', '未使用字幕 {files}：仅支持 .srt 和 .vtt。', 'The captions {files} were not used: they have to be .srt or .vtt.'],
  caption_empty: ['note', '字幕 {file} 中没有内容，未使用。', 'No line could be read in the captions {file}. They were not used.'],
  caption_late: [
    'note',
    '字幕 {file} 的第一句在 {at} 秒，而片段时长为 {seconds} 秒。每个片段的字幕须从 0 开始计时。未使用。',
    'The first line of the captions {file} comes at {at} s, but the clip lasts {seconds} s. The time of each clip’s captions begins at 0. They were not used.',
  ],
  cover_none: [
    'note',
    '未提供封面，已使用第一个片段中的一帧。如需更换，请在文件夹中放入 封面.jpg。',
    'There is no cover, so a picture of the first clip is taken. For your own, put a cover.jpg into the folder.',
  ],
  cover_many: ['note', '有多张封面，已使用 {file}。', 'There are several covers; {file} was taken.'],
  cover_unreadable: ['error', '无法打开封面 {file}。', 'The cover {file} cannot be opened.'],
  no_title: ['note', '未填写片名，已使用文件夹名称「{name}」。', 'No title is written, so it has the name of the folder, “{name}”.'],
  no_author: [
    'note',
    '未填写作者。片尾将显示作者姓名，建议补充。',
    'It does not say who made it. The player names the maker at the end: please add it.',
  ],
};

export const isError = ({ key }) => SAYS[key][0] === 'error';
/** One of them as a sentence, with the row or rows it is about. */
export function said({ key, row, ...params }, language) {
  const zh = language === 'zh';
  const text = SAYS[key][zh ? 1 : 2].replace(/\{(\w+)\}/g, (_, name) => {
    const value = params[name];
    return value?.key ? said(value, language) : Array.isArray(value) ? value.join(zh ? '、' : ', ') : String(value);
  });
  if (row === undefined) return text;
  const rows = [row].flat();
  return zh ? `第 ${rows.join('、')} 行：${text}` : `Row${rows.length > 1 ? 's' : ''} ${rows.join(', ')}: ${text}`;
}

/** All of it at once: what has to be changed, then what is worth a look, by the rows; the same thing in several rows is said once. */
export function listed(all, language) {
  const met = new Map();
  for (const { row, ...one } of all) {
    const name = JSON.stringify(one);
    if (met.has(name) && row !== undefined) met.get(name).row = [...new Set([met.get(name).row, row].flat())];
    else if (!met.has(name)) met.set(name, row === undefined ? one : { ...one, row });
  }
  const first = ({ row }) => (row === undefined ? 0 : [row].flat()[0]);
  const sorted = [...met.values()].sort((a, b) => first(a) - first(b));
  const [errors, notes] = [sorted.filter(isError), sorted.filter((one) => !isError(one))];
  const list = (some) => some.map((one) => `  ${said(one, language)}`);
  const zh = language === 'zh';
  return [
    ...(errors.length
      ? [
          zh ? `有 ${errors.length} 处需要修改。保存表格后重新运行：` : `${errors.length} to change. Save the table and run this again:`,
          ...list(errors),
        ]
      : []),
    ...(notes.length ? [zh ? '建议检查：' : 'Worth a look:', ...list(notes)] : []),
  ];
}
