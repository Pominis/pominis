#!/usr/bin/env node
/* 生成 presets 数据：lib/presets.data.js + presets/*.json
   node scripts/build.mjs                                                */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES } from './scenes.data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
/* 版本只有一个来源：openfilm.json；生成物里不再写时间戳，构建可复现 */
const version = JSON.parse(readFileSync(resolve(root, 'openfilm.json'), 'utf8')).version;

const TYPE_KINDS = {
  slam: '砸落', maskUp: '遮罩上推', rise: '上浮', typewriter: '打字机', tracking: '字距收紧',
  wipe: '整块擦入', blur: '模糊聚焦', flip: '3D 翻起', cascade: '层次涌入', wave: '波浪',
  fade: '淡入', maskBlock: '遮罩块'
};
const PROFILES = [
  ['quick', '快', { dur: .45, stagger: .028 }],
  ['steady', '稳', { dur: .62, stagger: .045 }],
  ['cinema', '电影', { dur: .9, stagger: .07, ease: 'outQuint' }],
  ['gentle', '轻', { dur: .72, stagger: .05, ease: 'outCubic' }]
];

const LAYOUTS = {
  title: '标题卡', chapter: '章节卡', quote: '引言卡', bigNumber: '大数字', kpiWall: 'KPI 墙',
  list: '清单', timeline: '年份轴', compare: '对比', endcard: '片尾卡', lowerThird: '下三分之一'
};
const LAYOUT_STYLES = [
  ['left', '左对齐', {}],
  ['center', '居中', {}],
  ['right', '右对齐', {}],
  ['big', '大字', {}],
  ['small', '小字', {}]
];

const CHARTS = {
  barsV: '柱状', barsH: '横条', line: '折线', area: '面积', donut: '环形',
  gauge: '表盘', stacked: '堆叠', funnel: '漏斗', heat: '热力', spark: '迷你走势'
};
const CHART_STYLES = [['accent', '强调'], ['mono', '单色'], ['outline', '描边'], ['dual', '双色'], ['bold', '粗重']];

const TABLES = {
  plain: '基础', zebra: '斑马', ruled: '网格线', card: '卡片', pill: '胶囊高亮',
  heat: '热力底色', barcell: '格内条', rank: '排名', delta: '涨跌', matrix: '矩阵'
};
const TABLE_VARIANTS = [
  ['compact', '紧凑', { density: 'compact' }],
  ['normal', '常规', { density: 'normal' }],
  ['airy', '疏朗', { density: 'airy' }],
  ['hot', '高亮行', { density: 'compact', hot: 1 }],
  ['head', '无表头', { density: 'normal', noHead: true }]
];

const TRANS = {
  wipe: '擦除', iris: '光圈', blinds: '百叶', flash: '闪白', push: '上推',
  zoom: '缩放', curtain: '上下合', grid: '网格', pixel: '像素块', dissolve: '溶解'
};
const TRANS_VARIANTS = [
  ['dark', '暗场', { color: '#08090C', dir: 'right' }],
  ['up', '上行', { color: '#08090C', dir: 'up' }],
  ['accent', '强调色', { color: '#E8563A', dir: 'right' }],
  ['white', '白场', { color: '#F4F3EF', dir: 'right' }],
  ['panel', '深灰', { color: '#14161B', dir: 'left' }]
];

const TEX = {
  grain: '噪点', vignette: '暗角', grid: '网格', dots: '点阵', scanlines: '扫描线',
  gradient: '斜向光', paper: '纸纹', halation: '光晕', chromatic: '色散', wash: '上下压暗'
};
const TEX_LEVELS = [
  ['subtle', '轻', { opacity: .04, size: 72 }],
  ['normal', '中', { opacity: .07, size: 56 }],
  ['strong', '重', { opacity: .12, size: 44 }],
  ['dense', '密', { opacity: .08, size: 28 }],
  ['wide', '疏', { opacity: .06, size: 96 }]
];

const out = { type: [], layout: [], chart: [], table: [], transition: [], texture: [], scene: SCENES.slice() };
const push = (cat, id, name, zh, params, tags) => out[cat].push({ id, cat, name, zh, params, tags });

// 字效 12 × 4 + 2
for (const [kind, zh] of Object.entries(TYPE_KINDS)) {
  for (const [pk, pz, p] of PROFILES) {
    push('type', 'type.' + kind + '.' + pk, zh + '·' + pz, zh, Object.assign({ kind }, p), [kind, '字效', pz]);
  }
}
push('type', 'type.hero', '大标题·逐字', '大标题', { kind: 'maskUp', split: 'chars', stagger: .025, dur: 1 }, ['hero', '标题']);
push('type', 'type.heroLines', '大标题·逐行', '大标题', { kind: 'maskUp', split: 'lines', stagger: .12, dur: .8 }, ['hero', '标题']);

// 版面 10 × 5
for (const [kind, zh] of Object.entries(LAYOUTS)) {
  for (const [sk, sz] of LAYOUT_STYLES) {
    push('layout', 'layout.' + kind + '.' + sk, zh + '·' + sz, zh, { kind, style: sk }, [kind, '版面']);
  }
}

// 图表 10 × 5
for (const [kind, zh] of Object.entries(CHARTS)) {
  for (const [sk, sz] of CHART_STYLES) {
    push('chart', 'chart.' + kind + '.' + sk, zh + '·' + sz, zh, { kind, style: sk }, [kind, '图表']);
  }
}

// 表格 10 × 5
for (const [kind, zh] of Object.entries(TABLES)) {
  for (const [vk, vz, vp] of TABLE_VARIANTS) {
    push('table', 'table.' + kind + '.' + vk, zh + '·' + vz, zh, Object.assign({ kind }, vp), [kind, '表格']);
  }
}

// 转场 10 × 5
for (const [kind, zh] of Object.entries(TRANS)) {
  for (const [vk, vz, vp] of TRANS_VARIANTS) {
    push('transition', 'transition.' + kind + '.' + vk, zh + '·' + vz, zh, Object.assign({ kind }, vp), [kind, '转场']);
  }
}

// 质感 10 × 5
for (const [kind, zh] of Object.entries(TEX)) {
  for (const [lk, lz, lp] of TEX_LEVELS) {
    push('texture', 'texture.' + kind + '.' + lk, zh + '·' + lz, zh, Object.assign({ kind }, lp), [kind, '质感']);
  }
}

const counts = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]));
const catalog = { version, counts, presets: out };

mkdirSync(resolve(root, 'presets'), { recursive: true });
writeFileSync(resolve(root, 'presets/catalog.json'), JSON.stringify(catalog, null, 1));
for (const [k, v] of Object.entries(out)) writeFileSync(resolve(root, 'presets/' + k + '.json'), JSON.stringify(v, null, 1));
// 一行一条：既能 diff，也不会被社区扫描判成「超长单行 = 混淆」
const rows = [];
const cats = Object.entries(out);
cats.forEach(([cat, list], ci) => {
  rows.push('  ' + JSON.stringify(cat) + ': [');
  list.forEach((p, i) => rows.push('    ' + JSON.stringify(p) + (i < list.length - 1 ? ',' : '')));
  rows.push('  ]' + (ci < cats.length - 1 ? ',' : ''));
});
writeFileSync(resolve(root, 'lib/presets.data.js'),
  '/* MotionKit presets · generated by scripts/build.mjs, do not edit */\nwindow.MK_PRESETS = {\n' + rows.join('\n') + '\n};\n');

/* 索引也从同一份数据生成，避免 index.md 与预设脱节 */
const CAT_ZH = { type: '字效', layout: '版面', chart: '图表', table: '表格', transition: '转场', texture: '质感', scene: '场景配方' };
const total = Object.values(counts).reduce((a, b) => a + b, 0);
const md = ['# 预设索引（' + total + ' 个，按类分节）', '', '> 由 scripts/build.mjs 生成，勿手改；改 scripts/scenes.data.mjs 或本文件的组合表后重跑。', ''];
for (const [cat, list] of Object.entries(out)) {
  md.push('## ' + (CAT_ZH[cat] || cat) + '（' + list.length + '）', '');
  list.forEach(p => md.push('- `' + p.id + '` — ' + p.name));
  md.push('');
}
writeFileSync(resolve(root, 'presets/index.md'), md.join('\n'));
console.log(JSON.stringify(counts), 'total', total, 'version', version);
