/** `import`: a maker's table and clips become a story, and what is wrong is said in the maker's words. The second half needs ffmpeg, and is left out where there is none. */
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { barred, gainOf, linesOfCaptions, shapeOf, stageOf } from '../src/film.mjs';
import { SAYS, listed } from '../src/import-words.mjs';
import { cellsOf, factsOf, readTable, scenesOf, tongueOf, wordsOf } from '../src/table.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'import-'));
after(() => rmSync(work, { recursive: true, force: true }));
const run = async (...words) => {
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [join(kit, 'kit.mjs'), ...words], { cwd: work });
    return { code: 0, said: stdout };
  } catch (error) {
    return { code: error.code, said: error.stdout + error.stderr };
  }
};

// ---------------------------------------------------------------- the table

const HEAD = '片段,问什么,选项 1,去哪 1,选项 2,去哪 2,限时,不选的话,结局';
const scenes = (text, there = () => undefined) => scenesOf(readTable(text), there);
const found = (name) => (/^[\w ]+\.mp4$/.test(name) ? `/f/${name}` : undefined);

test('cells: quotes, a comma and a new line inside them, empty rows that count, every way a line ends', () => {
  assert.deepEqual(cellsOf('a,"b, ""c""\r\nd",\r\n\r\ne\rf', ','), [['a', 'b, "c"\nd', ''], [''], ['e'], ['f']]);
});
test('the same table as Excel, Numbers and a Chinese Windows save it: comma, semicolon or tab, with a mark or without, in UTF-8 or GBK', () => {
  const rows = `${HEAD}\n01.mp4,接吗？,接,02.mp4,不接,03.mp4,8,03.mp4,`;
  const plain = scenes(rows);
  assert.deepEqual(
    plain.scenes[0].options.map(({ label }) => label),
    ['接', '不接'],
  );
  for (const sign of [';', '\t']) assert.deepEqual(scenes(rows.replaceAll(',', sign)), plain, JSON.stringify(sign));
  assert.deepEqual(scenes(wordsOf(Buffer.from(`\ufeff${rows}`))), plain);
  const gbk = Buffer.from([0xc6, 0xac, 0xb6, 0xce, 0x2c, 0xbd, 0xe1, 0xbe, 0xd6, 0x0a, 0x61, 0x2c, 0xbd, 0xe1, 0xbe, 0xd6]);
  assert.equal(wordsOf(gbk), '片段,结局\na,结局');
});
test('the head may stand anywhere and in either language, its columns in any order, and wide or narrow signs are the same', () => {
  const zh = readTable('表 1\n\n结局，备注,片段\n'.replace('，', ',') + '天亮,x,a.mp4');
  assert.deepEqual([zh.language, zh.rows.map(({ row }) => row), zh.strange], ['zh', [4], []]);
  assert.equal(readTable('CLIP;Option１;Goes to 1;Ending\na.mp4;;;The end').language, 'en');
  assert.equal(readTable('name,what\na,b'), null);
});
test('what stands above the table: title, author, language, and whose music it is, one row for each', () => {
  const { facts, wrong } = factsOf(
    readTable(`片名,花\n作者,小满\n语言,粤语\n素材来源,配乐,Bo,https://example.org/a,CC BY 4.0\n来源,画面\n导演,某人\n${HEAD}`),
  );
  assert.deepEqual(facts, {
    title: '花',
    author: '小满',
    language: 'yue',
    sources: [{ name: '配乐', by: 'Bo', license: 'CC BY 4.0', url: 'https://example.org/a' }, { name: '画面' }],
  });
  assert.deepEqual(listed(wrong, 'zh'), ['建议检查：', '  第 6 行：无法识别“导演”，已忽略。']);
});
test('a language by its name or its code, and none where there is none', () => {
  assert.deepEqual(['中文', 'EN', 'zh_Hant', '繁体', 'pt-BR', 'final', 'v2', 'xq'].map(tongueOf), [
    'zh',
    'en',
    'zh-Hant',
    'zh-Hant',
    'pt-BR',
    undefined,
    undefined,
    undefined,
  ]);
});
test('one clip at two places by a mark behind its name; without a pick by file or by the words of an option, or somewhere else', () => {
  const { scenes: list, wrong } = scenes(
    `${HEAD}\n1.mp4,A,"是\n的",2.mp4 #a,否,2.mp4 ＃b,5,否,\n2.mp4 #A,,,3.mp4,,,,,\n2.mp4 #b,B,x,3.mp4,y,1.mp4,9,4.mp4,\n3.mp4,,,,,,,,终\n4.mp4,,,,,,,,终`,
    found,
  );
  assert.deepEqual(wrong, []);
  assert.equal(list[0].options[0].label, '是 的');
  assert.deepEqual(
    list.map(({ id }) => id),
    ['/f/1.mp4#', '/f/2.mp4#a', '/f/2.mp4#b', '/f/3.mp4#', '/f/4.mp4#'],
  );
  assert.deepEqual([list[0].other, list[1].next, list[2].other], [{ option: 1 }, '/f/3.mp4#', { to: '/f/4.mp4#' }]);
});

// ---------------------------------------------------------------- the messages

const WRONG = {
  zh: [
    `${HEAD},选项 7,去哪 7,导演`,
    '01.mp4,要不要接电话？,接,04a.mp4,不接,02.mp4,1.5,02.mp4,',
    '02.mp4,,,,,,,,',
    '02.mp4,,,,,,,,天亮',
    ',,,03.mp4,,,,,',
    '03.mp4,走吗？,,05.mp4,走,,,,',
    '05.mp4,问,,,,,,,',
    '06.mp4,,去,07.mp4,,,8,,夜里',
    '07.mp4,,a,06.mp4,,,,06.mp4,,b,06.mp4',
    '没有.mp4,,,,,,,,完',
  ],
};
const CLIPS = ['01.mp4', '02.mp4', '03.mp4', '05.mp4', '06.mp4', '07.mp4', '08.mp4'];
test('everything that is wrong with a table is said at once, by its rows, in Chinese and in English', () => {
  const there = (name) => CLIPS.find((one) => one === name);
  const { wrong } = scenes(WRONG.zh.join('\n'), there);
  assert.deepEqual(listed(wrong, 'zh'), [
    '有 12 处需要修改。保存表格后重新运行：',
    '  第 2 行：选项「接」指向的片段 04a.mp4 不在文件夹中。',
    '  第 2 行：限时为「1.5」，应为 2 至 60 之间的整数，单位为秒。',
    '  第 3、4 行：片段 02.mp4 重复。每个片段只占一行；如需在两处使用，请在文件名后添加标记：02.mp4 #1 和 02.mp4 #2。',
    '  第 3 行：02.mp4 之后没有片段，也没有结局。',
    '  第 5 行：缺少片段的文件名。',
    '  第 6 行：“去向 1”为 05.mp4，但选项 1 没有文字。',
    '  第 6 行：选项「走」未填写去向。',
    '  第 7 行：问题「问」没有选项。',
    '  第 8 行：同时填写了结局「夜里」和后续片段。片段播放结束后只能进入结局或下一个片段。',
    '  第 8 行：设置了限时，但未填写超时去向。',
    '  第 9 行：最多支持 6 个选项。',
    '  第 10 行：文件夹中没有片段 没有.mp4。',
    '建议检查：',
    '  无法识别“导演”列，已忽略。',
    '  第 9 行：填写了“超时去向”，但没有限时：影片将等待观众选择。',
  ]);
  const en = listed(wrong, 'en');
  assert.equal(en[1], '  Row 2: the option “接” leads to 04a.mp4, which is not in the folder.');
  assert.equal(
    en[3],
    '  Rows 3, 4: both are 02.mp4. A clip has one row. To use it at two places of the story, put a mark behind its name: 02.mp4 #1 and 02.mp4 #2.',
  );
});
test('every sentence is there in both languages, with the same things put in; none speaks of what a program is made of', () => {
  const holes = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
  for (const [key, [level, zh, en]] of Object.entries(SAYS)) {
    assert.match(level, /^(error|note|)$/, key);
    assert.deepEqual(holes(zh), holes(en), key);
    for (const text of [zh, en]) assert.doesNotMatch(text, /node\b|JSON|codec|manifest|null|undefined|schema|ffprobe|节点|字段/i, key);
  }
});

// ---------------------------------------------------------------- the clips

test('a picture that does not fit is told, not cut: too wide, too tall, upright among wide ones, bars burnt in', () => {
  const clip = (width, height, bars = { top: 0, side: 0 }) => ({ width, height, bars, seconds: 10 });
  assert.equal(stageOf([clip(1920, 1080), clip(1920, 804), { ...clip(1080, 1920), seconds: 15 }]), '16:9');
  assert.deepEqual(shapeOf(clip(1920, 1080), '16:9'), []);
  assert.deepEqual(shapeOf(clip(1920, 804), '16:9'), [{ key: 'wide', size: '1920×804', stage: '16:9', share: 13 }]);
  assert.deepEqual(shapeOf(clip(1440, 1080), '16:9'), [{ key: 'tall', size: '1440×1080', stage: '16:9', share: 13 }]);
  assert.deepEqual(shapeOf(clip(1080, 1920), '16:9'), [{ key: 'other_way', size: '1080×1920', stage: '16:9' }]);
  assert.deepEqual(shapeOf(clip(1920, 1080, { top: 12, side: 0 }), '16:9'), [{ key: 'bars_top', share: 12 }]);
});
test('bars are black to a straight edge at both ends; a scene that only grows dark towards its edges has none', () => {
  const rows = (edge, next) => Array.from({ length: 180 }, (_, n) => (Math.min(n, 179 - n) < edge ? 3 : next(Math.min(n, 179 - n) - edge)));
  assert.equal(barred(rows(22, () => 120)), 12);
  assert.equal(barred(rows(22, (n) => 25 + n)), 0);
  assert.equal(barred(rows(0, () => 120)), 0);
  assert.equal(barred(new Array(180).fill(2)), 0);
});
test('one gain for the whole film, and none where it is loud enough', () => {
  const clip = (seconds, lufs, peak) => ({ seconds, sound: { lufs, peak } });
  assert.deepEqual(gainOf([clip(60, -14.6, -1), clip(10, -20, -9), { seconds: 5, sound: null }]), { gain: 0 });
  assert.deepEqual(gainOf([clip(60, -20, -9), clip(60, -20, -12)]), { gain: 6, was: -20, held: 0 });
  assert.deepEqual(gainOf([clip(60, -20, -2)]), { gain: 3.5, was: -20, held: 3 });
  assert.deepEqual(gainOf([clip(60, -9, 0)]), { gain: -5, was: -9, held: 0 });
});
test('captions of either kind become plain words in their time', () => {
  const srt =
    '1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>你好</i>\r\n{\\an8}再见\r\n\r\n2\r\n00:00:00,2 --> 00:00:01,0\r\nA &amp; B\r\n\r\n3\r\n00:00:05,000 --> 00:00:06,000\r\n\r\n';
  assert.deepEqual(linesOfCaptions(srt), [
    { start: 0.2, end: 1, text: 'A & B' },
    { start: 1.5, end: 3, text: '你好\n再见' },
  ]);
  assert.deepEqual(linesOfCaptions('WEBVTT\n\nNOTE x\n\n00:01.000 --> 00:02.000 align:start\nHi'), [{ start: 1, end: 2, text: 'Hi' }]);
});

// ---------------------------------------------------------------- the whole of it

const skip = Boolean(spawnSync('ffmpeg', ['-version']).error) && 'needs ffmpeg';
const make = (to, { size = '320x180', seconds = 3, sound = true, more = [] } = {}) => {
  const tone = `sine=frequency=300:sample_rate=48000:duration=${seconds}`;
  const from = [
    '-f',
    'lavfi',
    '-i',
    `testsrc2=size=${size}:rate=24:duration=${seconds}`,
    ...(sound ? ['-f', 'lavfi', '-i', tone, '-af', 'volume=8dB'] : []),
  ];
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    ...from,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    ...more,
    to,
  ]);
};
const story = (folder) => JSON.parse(readFileSync(join(work, folder, 'manifest.json'), 'utf8'));
const bytes = (folder) =>
  readdirSync(join(work, folder)).map((name) => [
    name,
    statSync(join(work, folder, name)).mtimeMs,
    readFileSync(join(work, folder, name)).toString('base64').slice(-40),
  ]);

test(
  'a folder of clips and a table is a story the checker passes; what fits stays byte for byte, the rest is converted, and the folder is only read',
  { skip },
  async () => {
    const film = join(work, '夜班');
    mkdirSync(film);
    make(join(film, '01 走廊.mp4'));
    make(join(film, '02 接.mov'), { size: '432x180', more: ['-c:v', 'mpeg4', '-ar', '44100'] });
    make(join(film, '03（不接）.mp4'), {
      sound: false,
      more: ['-vf', 'drawbox=h=22:t=fill:color=black,drawbox=y=ih-22:h=22:t=fill:color=black'],
    });
    copyFileSync(join(film, '01 走廊.mp4'), join(film, '没用上.mp4'));
    writeFileSync(join(film, '01 走廊.srt'), '1\n00:00:00,500 --> 00:00:01,000\n喂？\n');
    writeFileSync(join(film, '01 走廊.en.srt'), '1\n00:00:00,500 --> 00:00:01,000\nHello?\n');
    writeFileSync(join(film, '02 接.srt'), '1\n00:01:00,500 --> 00:01:02,000\n晚了\n');
    const rows = [
      '片名,夜班\n作者,小满\n',
      HEAD,
      '01走廊,接吗？,接,02 接.mov,不接,03(不接).mp4,2,03（不接）.mp4,',
      '02 接.mov,,,03（不接）.mp4 #2,,,,,',
      '03（不接）.mp4,,,,,,,,"没有人知道\n电话一直响到天亮。"',
      '03（不接）.mp4 #2,,,,,,,,没有人知道',
    ];
    writeFileSync(join(film, '表.csv'), `\ufeff${rows.join('\n')}`);
    const before = bytes('夜班');
    const { code, said } = await run('import', '夜班');
    assert.equal(code, 0, said);
    assert.deepEqual(bytes('夜班'), before);
    assert.match(said, /^《夜班》已生成：4 个片段，1 处选择，1 个结局/);
    for (const line of [
      /第 6 行：画面为 432×180，宽于 16:9：播放时左右各裁去 13%。/,
      /第 7、8 行：画面上下带有黑边，各占 12%，未裁剪。/,
      /第 7、8 行：03（不接）\.mp4 没有声音。/,
      /表格中没有 没用上\.mp4，/,
      /字幕 02 接\.srt 的第一句在 61 秒，而片段时长为 3 秒。/,
      /未提供封面，已使用第一个片段中的一帧。/,
    ])
      assert.match(said, line);
    const checked = JSON.parse((await run('check', '夜班-story', '--json')).said);
    assert.deepEqual(
      checked.findings.filter(({ level }) => level === 'error'),
      [],
    );
    const made = story('夜班-story');
    assert.equal(made.files.filter(({ path }) => path.startsWith('clips/')).length, 3, 'one clip at two places is one file');
    assert.ok(readFileSync(join(work, '夜班-story', made.clips.s01.file)).equals(readFileSync(join(film, '01 走廊.mp4'))));
    assert.deepEqual(Object.keys(made.clips.s01.captions), ['en', 'zh']);
    assert.deepEqual(
      [made.nodes.s01.title, made.nodes.s01_q.default, made.nodes.s03_end],
      ['走廊', 'b', { kind: 'ending', title: '没有人知道', summary: '电话一直响到天亮。' }],
    );
    const streams = (file) =>
      execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate', '-of', 'csv=p=0', join(work, '夜班-story', file)],
        { encoding: 'utf8' },
      ).trim();
    for (const id of ['s02', 's03']) assert.equal(streams(made.clips[id].file), 'h264\naac,48000', id);

    writeFileSync(join(film, '表.csv'), rows.join('\n').replace('接吗？', '要不要接？').replace('接,02 接.mov', '接,99.mp4'));
    const wrong = await run('import', '夜班');
    assert.equal(wrong.code, 1);
    assert.match(wrong.said, /^有 1 处需要修改。[^]*第 5 行：选项「接」指向的片段 99\.mp4 不在文件夹中。/);
    assert.deepEqual(story('夜班-story'), made, 'and the story from before stays');
    writeFileSync(join(film, '表.csv'), rows.join('\n').replace('接吗？', '要不要接？'));
    assert.equal((await run('import', '夜班')).code, 0);
    assert.deepEqual(
      [story('夜班-story').storyId, story('夜班-story').nodes.s01_q.prompt],
      [made.storyId, '要不要接？'],
      'a table that was changed is the same story',
    );
  },
);
test('going round for ever, a clip nobody comes to, one that is no video: said of the row', { skip }, async () => {
  mkdirSync(join(work, 'round'));
  for (const name of ['a', 'b', 'c', 'd']) make(join(work, 'round', `${name}.mp4`), { seconds: 1 });
  writeFileSync(join(work, 'round/e.mp4'), 'not a video');
  writeFileSync(
    join(work, 'round/table.csv'),
    'Clip;Question;Option 1;Goes to 1;Option 2;Goes to 2;Seconds;If nobody picks;Ending\na;Where to?;Round;b;Out;c;;;\nb;;;b;;;;;\nc;;;;;;;;Out\nd;;;;;;;;Never seen\ne;;;;;;;;No',
  );
  const { code, said } = await run('import', 'round');
  assert.equal(code, 1);
  assert.match(said, /Row 2: after “Round” no ending can be reached/);
  assert.match(said, /Row 5: nothing leads to d, so no viewer would see it/);
  assert.match(said, /Row 6: e\.mp4 cannot be opened/);
  assert.ok(!readdirSync(work).includes('round-story'), 'and nothing is written');
});
test('no folder, no table, a table that is not saved as CSV yet, a folder that holds something else', { skip }, async () => {
  const empty = join(work, 'empty');
  assert.match((await run('import', 'nowhere')).said, /未找到文件夹 nowhere。\nThere is no folder nowhere\./);
  mkdirSync(empty);
  assert.match((await run('import', 'empty')).said, /没有表格[^]*There is no table/);
  writeFileSync(join(empty, '故事.xlsx'), 'x');
  assert.match((await run('import', 'empty')).said, /请先将《故事\.xlsx》保存为 CSV/);
  writeFileSync(join(empty, 'x.csv'), 'a,b\n1,2');
  assert.match((await run('import', 'empty')).said, /没有表头/);
  make(join(empty, 'a.mp4'), { seconds: 1 });
  writeFileSync(join(empty, 'x.csv'), 'Clip,Ending\na.mp4,The end');
  for (const out of ['empty', 'other']) {
    mkdirSync(join(work, 'other'), { recursive: true });
    writeFileSync(join(work, 'other/manifest.json'), '{}');
    writeFileSync(join(work, 'other/notes.txt'), 'mine');
    const { code, said } = await run('import', 'empty', '--out', out);
    assert.equal(code, 1);
    assert.match(said, /holds something else already, and was left alone/);
  }
  assert.deepEqual(readdirSync(join(work, 'other')), ['manifest.json', 'notes.txt']);
  writeFileSync(join(empty, 'cover.jpg'), 'no picture');
  assert.match((await run('import', 'empty')).said, /The cover cover\.jpg cannot be opened/);
});
for (const [name, language] of [
  ['故事表.csv', 'zh'],
  ['story-table.csv', 'en'],
])
  test(`the template ${name} is right as it stands`, () => {
    const table = readTable(wordsOf(readFileSync(join(kit, 'template', name))));
    assert.equal(table.language, language);
    const { scenes: list, wrong } = scenesOf(table, (file) => file);
    assert.deepEqual([...wrong, ...factsOf(table).wrong], []);
    assert.deepEqual(
      list.map(({ options, ending }) => [options.length, Boolean(ending)]),
      [
        [2, false],
        [0, true],
        [0, true],
      ],
    );
  });
