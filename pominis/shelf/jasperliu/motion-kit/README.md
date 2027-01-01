# MotionKit v2 · 300 个零件 + 20 个场景

一个技能装齐：字效 50 / 版面卡 50 / 图表 50 / 表格 50 / 转场 50 / 质感 50，外加 20 个 5 秒场景配方（章节→图表、KPI 三连、折线故事、榜单表、片尾行动…）与音乐卡点：156 首实测曲库（BPM/落点）+ 215 条音效索引。

## 装

    openfilm skill add <这个文件夹>

## 用

    cp -R lib <项目>/
    mk.use('layout.chapter.left', '#card', {n:'01', title:'注意力去了哪'}, {at:.1});
    mk.scene('scene.chart.line', '#stage', {title:'增长不是线性的', series:[…], takeaway:'拐点在 9 月。'}, {at:0});

全部 id 在 presets/catalog.json 与 presets/index.md；浏览器打开 gallery.html，六个零件页 + 一个场景页，都能实时预览。

## 重建数据

    node scripts/build.mjs          # 320 条数据 → lib/presets.data.js + presets/*.json + presets/index.md

## 目录

- lib/ 引擎与预设运行时（6 个文件 + presets.data.js）
- presets/ 数据（catalog.json 全量，按类分文件，music.json 曲库）
- gallery.html 预设浏览器
