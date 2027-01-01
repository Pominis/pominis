/* MotionKit · 20 个场景配方（scripts/build.mjs 读它生成 presets/scene.json 与 presets.data.js）
   每条 = 2–3 个 beat 的时间线；数据用 $field 引用 sample/调用方传入的字段。
   只改这里，不要手改生成物。 */

const SERIES = [
  { label: '1月', value: 120 }, { label: '3月', value: 190 }, { label: '5月', value: 260 },
  { label: '7月', value: 310 }, { label: '9月', value: 520 }, { label: '11月', value: 760 }
];
const BARS = [
  { label: '短视频', value: 78, hot: true }, { label: '直播', value: 54 },
  { label: '搜索', value: 41 }, { label: '私域', value: 23 }
];
const TABLE = {
  head: ['对象', '占比', '产出', '转化'],
  rows: [['短视频', '38%', '420 条', '2.1%'], ['直播', '31%', '180 场', '3.4%'], ['搜索', '18%', '60 篇', '1.2%'], ['私域', '13%', '—', '5.6%']]
};
const HEAT = { rows: ['周一', '周二', '周三'], cols: ['早', '中', '晚'], data: [[2, 6, 9], [3, 4, 7], [1, 8, 5]] };

export const SCENES = [
  {
    id: 'scene.open.chapterChart', cat: 'scene',
    name: '章节→柱状·快', zh: '章节转图表', tags: ['场景', '开场', '章节', '图表'],
    fields: ['n', 'title', 'sub', 'series', 'caption'], dur: 6.6,
    sample: { n: '01', title: '注意力去了哪', sub: '一年里真正被看见的，只有三件事。', series: BARS, caption: '数据来源：平台公开榜单，2026 年 11 月。' },
    beats: [
      { type: 'card', kind: 'chapter', at: 0, dur: 2.2, box: 'full', data: { n: '$n', title: '$title', sub: '$sub' } },
      { type: 'chart', kind: 'barsV', at: 2.0, dur: 3.3, box: 'chart', data: '$series' },
      { type: 'note', at: 5.1, dur: 1.5, text: '$caption' }
    ]
  },
  {
    id: 'scene.open.titleLead', cat: 'scene',
    name: '大标题·开场', zh: '标题开场', tags: ['场景', '开场', '标题'],
    fields: ['kicker', 'title', 'lead'], dur: 4.2,
    sample: { kicker: '2026 · 年度复盘', title: '先把账算清楚', lead: '不是总结做过什么，而是判断哪些事值得继续做。' },
    beats: [
      { type: 'head', at: 0, dur: 4.0, box: 'head', data: { kicker: '$kicker', title: '$title', lead: '$lead' } }
    ]
  },
  {
    id: 'scene.open.question', cat: 'scene',
    name: '提问→回答', zh: '提问开场', tags: ['场景', '开场', '提问'],
    fields: ['question', 'answer', 'by'], dur: 4.9,
    sample: { question: '为什么越努力，越看不清重点？', answer: '因为你在用产量，掩盖判断的缺失。', by: 'MOTION KIT' },
    beats: [
      { type: 'card', kind: 'quote', at: 0, dur: 2.7, box: 'full', data: { text: '$question', by: '$by' } },
      { type: 'note', at: 2.4, dur: 2.3, text: '$answer' }
    ]
  },
  {
    id: 'scene.stats.kpiTrio', cat: 'scene',
    name: 'KPI 三连·开篇', zh: 'KPI 三连', tags: ['场景', '数据', 'KPI'],
    fields: ['kicker', 'title', 'items', 'cap'], dur: 6.1,
    sample: { kicker: '2026 · 结构', title: '三个数字，说明一切', items: [{ value: '68.4%', label: 'Top 10 拿走的声量' }, { value: '3.2×', label: '产出增速' }, { value: '11s', label: '平均决策时长' }], cap: '数据来源：平台公开榜单。' },
    beats: [
      { type: 'head', at: 0, dur: 1.9, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'card', kind: 'kpiWall', at: 1.6, dur: 4.1, box: 'full', data: { items: '$items', cap: '$cap' } }
    ]
  },
  {
    id: 'scene.stats.bigNumber', cat: 'scene',
    name: '大数字·砸落', zh: '大数字', tags: ['场景', '数据', '数字'],
    fields: ['value', 'label', 'note'], dur: 4.6,
    sample: { value: '68.4%', label: 'Top 10 拿走的声量', note: '集中度比去年又高了 6 个百分点。' },
    beats: [
      { type: 'card', kind: 'bigNumber', at: 0, dur: 3.3, box: 'full', data: { value: '$value', label: '$label' } },
      { type: 'note', at: 3.0, dur: 1.5, text: '$note' }
    ]
  },
  {
    id: 'scene.stats.gauge', cat: 'scene',
    name: '表盘·完成度', zh: '表盘', tags: ['场景', '数据', '表盘'],
    fields: ['kicker', 'title', 'value', 'label', 'note'], dur: 5.9,
    sample: { kicker: '2026 · 目标', title: '完成度 68%', value: 68, label: '年度目标完成度', note: '剩下的 32%，要在 Q4 补上。' },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'gauge', at: 1.4, dur: 3.3, box: 'chart', data: '$value', opts: { max: 100, suffix: '%', label: '$label' } },
      { type: 'note', at: 4.4, dur: 1.5, text: '$note' }
    ]
  },
  {
    id: 'scene.chart.line', cat: 'scene',
    name: '折线故事·稳', zh: '折线故事', tags: ['场景', '图表', '折线'],
    fields: ['kicker', 'title', 'series', 'takeaway'], dur: 6.2,
    sample: { kicker: '2026 · 增长复盘', title: '增长不是线性的', series: SERIES, takeaway: '真正的拐点发生在 9 月。' },
    beats: [
      { type: 'head', at: 0, dur: 1.8, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'line', at: 1.4, dur: 3.5, box: 'chart', data: '$series' },
      { type: 'note', at: 4.7, dur: 1.5, text: '$takeaway' }
    ]
  },
  {
    id: 'scene.chart.bars', cat: 'scene',
    name: '横条·排名', zh: '横条排名', tags: ['场景', '图表', '排名'],
    fields: ['kicker', 'title', 'series', 'takeaway'], dur: 6.2,
    sample: { kicker: '2026 · 渠道', title: '谁在贡献声量', series: BARS, takeaway: '第一名的声量，是后三名之和。' },
    beats: [
      { type: 'head', at: 0, dur: 1.8, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'barsH', at: 1.4, dur: 3.5, box: 'chart', data: '$series' },
      { type: 'note', at: 4.7, dur: 1.5, text: '$takeaway' }
    ]
  },
  {
    id: 'scene.chart.area', cat: 'scene',
    name: '面积·累积', zh: '面积累积', tags: ['场景', '图表', '面积'],
    fields: ['kicker', 'title', 'series', 'takeaway'], dur: 6.2,
    sample: { kicker: '2026 · 累积', title: '一年的量，集中在两个月', series: SERIES, takeaway: '最后两个月贡献了全年 41%。' },
    beats: [
      { type: 'head', at: 0, dur: 1.8, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'area', at: 1.4, dur: 3.5, box: 'chart', data: '$series' },
      { type: 'note', at: 4.7, dur: 1.5, text: '$takeaway' }
    ]
  },
  {
    id: 'scene.chart.donut', cat: 'scene',
    name: '环形·占比', zh: '环形占比', tags: ['场景', '图表', '环形'],
    fields: ['kicker', 'title', 'value', 'label', 'note'], dur: 5.9,
    sample: { kicker: '2026 · 集中度', title: '近七成声量来自头部', value: 68, label: 'Top 10 占比', note: '剩下 90% 的账号，分不到三分之一。' },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'donut', at: 1.4, dur: 3.3, box: 'chart', data: '$value', opts: { max: 100, suffix: '%', label: '$label' } },
      { type: 'note', at: 4.4, dur: 1.5, text: '$note' }
    ]
  },
  {
    id: 'scene.chart.funnel', cat: 'scene',
    name: '漏斗·转化', zh: '漏斗转化', tags: ['场景', '图表', '漏斗'],
    fields: ['kicker', 'title', 'funnel', 'takeaway'], dur: 6.2,
    sample: { kicker: '2026 · 转化', title: '每一层都在漏', funnel: [{ label: '曝光', value: 1000 }, { label: '点击', value: 420 }, { label: '留资', value: 130 }, { label: '成交', value: 38 }], takeaway: '从曝光到成交，只剩 3.8%。' },
    beats: [
      { type: 'head', at: 0, dur: 1.8, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'funnel', at: 1.4, dur: 3.5, box: 'chart', data: '$funnel' },
      { type: 'note', at: 4.7, dur: 1.5, text: '$takeaway' }
    ]
  },
  {
    id: 'scene.chart.heat', cat: 'scene',
    name: '热力·时段', zh: '热力时段', tags: ['场景', '图表', '热力'],
    fields: ['kicker', 'title', 'heat', 'takeaway'], dur: 6.2,
    sample: { kicker: '2026 · 时段', title: '晚上九点才是高峰', heat: HEAT, takeaway: '把发布挪到晚八点，播放量涨了 22%。' },
    beats: [
      { type: 'head', at: 0, dur: 1.8, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'chart', kind: 'heat', at: 1.4, dur: 3.5, box: 'chart', data: '$heat' },
      { type: 'note', at: 4.7, dur: 1.5, text: '$takeaway' }
    ]
  },
  {
    id: 'scene.table.rank', cat: 'scene',
    name: '榜单表·排名', zh: '榜单表', tags: ['场景', '表格', '排名'],
    fields: ['kicker', 'title', 'table', 'note'], dur: 6.1,
    sample: { kicker: '2026 · 榜单', title: '渠道产出排序', table: TABLE, note: '短视频仍是唯一正增长的渠道。' },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'table', style: 'rank', at: 1.4, dur: 3.4, box: 'chart', data: '$table' },
      { type: 'note', at: 4.6, dur: 1.4, text: '$note' }
    ]
  },
  {
    id: 'scene.table.matrix', cat: 'scene',
    name: '矩阵表·对照', zh: '矩阵表', tags: ['场景', '表格', '矩阵'],
    fields: ['kicker', 'title', 'table', 'note'], dur: 6.1,
    sample: { kicker: '2026 · 对照', title: '四个渠道的底牌', table: TABLE, note: '转化高的，产出都不高。' },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'table', style: 'matrix', at: 1.4, dur: 3.4, box: 'chart', data: '$table' },
      { type: 'note', at: 4.6, dur: 1.4, text: '$note' }
    ]
  },
  {
    id: 'scene.compare.two', cat: 'scene',
    name: '前后对比·双栏', zh: '前后对比', tags: ['场景', '对比', '版面'],
    fields: ['kicker', 'title', 'left', 'right', 'note'], dur: 6.1,
    sample: { kicker: '2026 · 转向', title: '同一件事，两种做法', left: { label: '过去', text: '追热点，拼产量' }, right: { label: '现在', text: '压数量，攒判断' }, note: '产量减半，完播率翻倍。' },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'card', kind: 'compare', at: 1.4, dur: 3.4, box: 'full', data: { left: '$left', right: '$right' } },
      { type: 'note', at: 4.6, dur: 1.4, text: '$note' }
    ]
  },
  {
    id: 'scene.list.takeaways', cat: 'scene',
    name: '三件事·清单', zh: '三件事', tags: ['场景', '清单', '收束'],
    fields: ['kicker', 'title', 'items'], dur: 5.9,
    sample: { kicker: '2026 · 收束', title: '三件值得继续做的事', items: [{ title: '把判断写下来', body: '每周一次，不超过三百字。' }, { title: '只做能被复用的内容', body: '一次生产，三次分发。' }, { title: '给每支片子留一个钩子', body: '前三秒不解释，只发问。' }] },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'card', kind: 'list', at: 1.4, dur: 4.2, box: 'full', data: { items: '$items' } }
    ]
  },
  {
    id: 'scene.quote.full', cat: 'scene',
    name: '引言·整屏', zh: '整屏引言', tags: ['场景', '引言', '金句'],
    fields: ['text', 'by', 'source'], dur: 5.2,
    sample: { text: '视频不是素材的集合，是时间的一串决定。', by: 'MOTION KIT', source: '2026 年剪辑笔记' },
    beats: [
      { type: 'card', kind: 'quote', at: 0, dur: 4.0, box: 'full', data: { text: '$text', by: '$by' } },
      { type: 'note', at: 3.7, dur: 1.4, text: '$source' }
    ]
  },
  {
    id: 'scene.timeline.story', cat: 'scene',
    name: '年份轴·三节点', zh: '年份轴', tags: ['场景', '时间轴', '沿革'],
    fields: ['kicker', 'title', 'items'], dur: 6.0,
    sample: { kicker: '2023 → 2026', title: '三次转向', items: [{ year: '2023', title: '起步', body: '先有量' }, { year: '2025', title: '转向', body: '开始减量' }, { year: '2026', title: '定形', body: '只做判断' }] },
    beats: [
      { type: 'head', at: 0, dur: 1.7, box: 'head', data: { kicker: '$kicker', title: '$title' } },
      { type: 'card', kind: 'timeline', at: 1.4, dur: 4.2, box: 'full', data: { items: '$items' } }
    ]
  },
  {
    id: 'scene.lowerThird', cat: 'scene',
    name: '下三分之一·人物', zh: '下三分之一', tags: ['场景', '字幕条', '人物'],
    fields: ['name', 'role', 'note'], dur: 4.4,
    sample: { name: '羽灵同学', role: '剪辑 / 动效', note: '出镜：2026 年度复盘' },
    beats: [
      { type: 'card', kind: 'lowerThird', at: 0, dur: 3.4, box: 'lower', data: { name: '$name', role: '$role' } },
      { type: 'note', at: 3.0, dur: 1.2, text: '$note' }
    ]
  },
  {
    id: 'scene.endcard.cta', cat: 'scene',
    name: '片尾·行动', zh: '片尾行动', tags: ['场景', '片尾', '收束'],
    fields: ['mark', 'meta', 'line'], dur: 5.0,
    sample: { mark: 'OPENFILM', meta: 'MADE WITH MOTIONKIT', line: '下一支片子，从一句判断开始。' },
    beats: [
      { type: 'card', kind: 'endcard', at: 0, dur: 3.8, box: 'full', data: { mark: '$mark', meta: '$meta' } },
      { type: 'note', at: 3.5, dur: 1.4, text: '$line' }
    ]
  }
];
