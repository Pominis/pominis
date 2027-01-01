---
name: motion-kit
description: OpenFilm 页面的动效与排版零件库，一个技能装齐 300 个零件 + 20 个场景配方——字效 50（砸落/遮罩上推/打字机/字距收紧…）、版面卡 50（标题/章节/引言/大数字/KPI 墙/清单/年份轴/对比/片尾/下三分之一）、图表 50（柱状/横条/折线/面积/环形/表盘/堆叠/漏斗/热力/迷你走势）、表格 50（基础/斑马/网格线/卡片/胶囊高亮/热力/格内条/排名/涨跌/矩阵）、转场 50（擦除/光圈/百叶/闪白/上推/缩放/上下合/网格/像素块/溶解）、质感 50（噪点/暗角/网格/点阵/扫描线/斜向光/纸纹/光晕/色散/上下压暗），另加 20 个 5 秒场景配方（章节→图表、KPI 三连、折线故事、榜单表、片尾行动…），外加音乐卡点（BPM/拍点/小节/落点）与音效索引。所有动画都是 t 的纯函数，预览、抽帧、导出逐帧一致。Use for 动效, 字效, 花字, 标题卡, 数据可视化, 图表动画, 表格, 转场, 质感, 卡点, 音乐卡点, motion graphics, kinetic typography, 把片子做得更高级.
---

# MotionKit · 一个技能，300 个零件 + 20 个场景

OpenFilm 的每个页面都是 t 的函数：给定秒数，画出那一刻。动效一律走本库，**不要用 CSS animation 做主体动效**。

## 三条铁律

1. 动画是 t 的纯函数：mk.tick(t) 驱动，同一 t 两次渲染结果一样。
2. 先设计「停」再设计「动」：静止或极慢运动占一半以上，同一秒只让一个东西动。
3. 质感只叠一层：噪点 / 暗角 / 网格 / 扫描线，选一种。

## 目录

    lib/motion-kit.js         引擎：type / reveal / counter / camera / transition / grain / wave / lottie
    lib/motion-data.js        基础图表：bars / line / donut / kpis / table / list / timeline
    lib/motion-charts.js      扩展图表：gauge / stacked / funnel / heat / spark + 10 种表格样式
    lib/motion-presets.js     版面卡 10 种、转场 10 种、质感 10 种、场景配方 20 个、mk.use(id) 总入口
    lib/presets.data.js       320 条数据：300 个零件 + 20 个场景（由 scripts/build.mjs 生成）
    presets/catalog.json      同一份数据，给智能体检索用；presets/<类>.json 按类分文件
    presets/scene.json        20 个场景配方（beats 时间线、字段、示例数据）
    gallery.html              浏览器里一屏 12 个看全部零件与场景（点缩略图重播）
    scripts/beats.mjs         音乐测量（也给卡点用）
    scripts/build.mjs         重建预设数据与 presets/index.md（版本读 openfilm.json）

## 用法一：按 id 用预设

    cp -R <本技能>/lib <项目>/
    <link rel="stylesheet" href="lib/motion-kit.css">
    <script src="lib/motion-kit.js"></script>
    <script src="lib/motion-data.js"></script>
    <script src="lib/motion-charts.js"></script>
    <script src="lib/presets.data.js"></script>
    <script src="lib/motion-presets.js"></script>
    <script>
    const mk = new MotionKit(document.body);
    mk.use('layout.title.left', '#card', { kicker:'2026', title:'先把账算清楚', lead:'…' }, { at:.2 });
    mk.use('chart.barsV.accent', '#chart', [{label:'A',value:78,hot:true},{label:'B',value:54}], { at:.8 });
    mk.use('type.slam.quick', '#big', null, { at:1.2 });
    mk.use('texture.grain.normal', null, null, {});
    window.film = { duration: 5, frame(t){ mk.tick(t); }, ready: mk.ready() };
    </script>

id 规则：类.型号.变体

| 类 | 型号（10 个） | 变体（5 个） |
|---|---|---|
| type | slam maskUp rise typewriter tracking wipe blur flip cascade wave fade maskBlock | quick steady cinema gentle（另有两个特例 type.hero / type.heroLines） |
| layout | title chapter quote bigNumber kpiWall list timeline compare endcard lowerThird | left center right big small |
| chart | barsV barsH line area donut gauge stacked funnel heat spark | accent mono outline dual bold |
| table | plain zebra ruled card pill heat barcell rank delta matrix | compact normal airy hot head |
| transition | wipe iris blinds flash push zoom curtain grid pixel dissolve | dark up accent white panel |
| texture | grain vignette grid dots scanlines gradient paper halation chromatic wash | subtle normal strong dense wide |

不确定 id：先看 presets/index.md（320 行，一页看完），或 grep 它；catalog.json（75KB）与 music.json（76KB）是给程序读的，不要整份读进上下文。页面里也能 mk.find('遮罩')。

## 用法三：整段场景

一个场景 = 2–3 个 beat 拼成的 5 秒镜头，数据换掉就能用：

    mk.scene('scene.chart.line', '#stage', {
      kicker: '2026 · 增长复盘',
      title: '增长不是线性的',
      series: [{label:'1月',value:120}, {label:'5月',value:260}, {label:'9月',value:520}],
      takeaway: '真正的拐点发生在 9 月。'
    }, { at: 0 });

- 20 个 id 见 presets/index.md 的「场景配方」一节；每个的字段、示例数据、beats 都在 presets/scene.json（fields / sample）。
- 只传部分字段时，其余字段用配方自带的 sample；场景时长在 beats 里，mk.lastScene.duration 可查。
- mk.use('scene.…') 与 mk.scene(…) 等价；gallery.html 第七页可逐个预览。

## 两条硬规则（比什么都重要）

**1. 字幕不进页面。** 字幕一律走 OpenFilm 的字幕轨：音频旁边的同名 .vtt（每句一条 cue，词级时间戳写在句内），Studio 会自动把它加成字幕轨。页面里画字幕 = 几十个 iframe，预览必卡、导出必慢，改一个字要重画一页。

**2. 一个项目里的页面要克数。** 每个页面都是一个独立文档，Studio 预览要把它们全部加载起来：**页面总数控制在 15 个以内**，静态卡（章节卡、封面、字幕卡、纯色板）预渲染成透明 PNG，用 <img src="x.png#t=0,len"> 摆在 film.html 里，并在 inline style 写死 left/top/width/height。超过 30 个页面，预览和 look 都会慢到不可用（我实测过一个 62 页面的片子，一次 look 要 8 秒，一次全片检查要几分钟）。

## 用法二：直接调底层组件

- 字：mk.type('#t', {at, kind, split:'chars'|'words'|'lines', stagger, dur, ease})；mk.reveal、mk.counter、mk.chapter
- 图：mk.chart('barsV', '#c', data, {at, style:'accent'})；mk.bars / line / donut / kpis / table / list / timeline / wave / spark
- 卡：mk.card('chapter', '#c', {n:'01', title:'注意力去了哪', sub:'…'}, {style:'left', at:.1})
- 场：mk.transition2('wipe', {at, dir:'right', color:'#08090C'})、mk.camera({from:1,to:1.03})、mk.shake、mk.punch
- 质：mk.texture('grain', {opacity:.05})
- 动图：mk.lottie('#box', 'assets/x.json', {at, dur, loop:false})——播放器由页面自己预载（<script src="lottie.min.js"></script>，技能不分发），motion-kit 不再动态加载；动画 json 与它引用的图片/音频都按播放器规则（e 为真用 p，否则 u+p，以页面地址为基准）算出最终地址，再解析校验是否仍在同一个项目目录内（预览下多个项目同源，只比域名不够）；越界、外部地址、../ 与跳转都会在发出请求前被拒。

数据格式：

- 柱状 / 横条 / 折线 / 漏斗 / 迷你走势：[{label, value, hot?}]
- 环形 / 表盘：value（数字）+ max
- 堆叠：[{label, parts:[{value}]}]
- 热力：{rows:[], cols:[], data:[[…]]}
- 表格：{head:[], rows:[[…]], hot:行号, cellBar:列号}
- 版面卡按型号给字段：title{kicker,title,lead}、chapter{n,title,sub}、quote{text,by}、bigNumber{value,label}、kpiWall{items,cap}、list{title,items}、timeline{items}、compare{left,right}、endcard{mark,meta}、lowerThird{name,role}

## 音乐卡点

    node <本技能>/scripts/beats.mjs assets/music.mp3 --out beats/music.json
    node <本技能>/scripts/beats.mjs snap beats/music.json 5.4 10.9 --to bar

音乐都在客户端素材库里（本机缓存），Studio 的素材面板也能直接搜到。

## 看全部预设

浏览器打开 gallery.html：六个零件标签各 50 个，第七个「场景」标签 20 个配方；缩略图实时播放，点一下重播，每张下面写着 id，直接抄进 mk.use 或 mk.scene。

## 颜色

颜色参数只接受合法的 CSS 颜色（含 var(--accent) 这类变量）；写到 SVG 的 fill/stroke 用 setAttribute、写到元素用 style.backgroundColor，不拼进任何 HTML 字符串。带引号、尖括号、分号等非法值会回退组件默认色，不会多出节点或属性。

## 数据与文本

所有组件只把数据当纯文本：标题、标签、表头、单元格都用 textContent 写进 DOM，尖括号、引号、& 会按原样显示，不会变节点，也不会执行。要给某段文本上色，用预设或 CSS 变量，不要传 HTML。

## 排版基线

- 1920×1080 四周 112px（.mk-pad）；1080×1920 竖屏 96px、主体靠左。
- 三级字号 152 / 96 / 46；中文标题 600–700 字重、字距 -0.03em、行高 0.98–1.06。
- 一屏一个强调色（--accent，默认 #E8563A），其余交给留白。
- 入场 0.45–0.7s，出场 0.25–0.35s，事件间隔 ≥0.6s。

## 交付前 10 项

- [ ] 页面里没有 CSS transition/animation 做主体动效
- [ ] openfilm look 两次抽帧一致（纯函数）
- [ ] 静止 ≥50%，同一秒只有一个东西在动
- [ ] 图表画的是真实数据；环形/柱高与数值一致
- [ ] 标题与数值没有压字、没出画
- [ ] 质感只有一层
- [ ] 切点在小节线上，落点有自己的视觉事件
- [ ] 字号 ≤3 级
- [ ] openfilm look 无 text cut off、无黑帧
- [ ] 竖屏项目重新排过版，不是把横屏缩进去
