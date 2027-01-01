# MotionKit 配方与参数

配套 SKILL.md：那里是规则，这里是照抄就能用的参数。

## 1. 三套风格（改这几个变量就换片）

    /* 暗色编辑片（默认，适合数据、复盘、品牌分析） */
    mk.theme({ bg:'#0B0C0F', panel:'#14161B', fg:'#F4F3EF', muted:'#8B909A',
               line:'#262A31', accent:'#E8563A' });

    /* 奶油生活片（适合 vlog、好物、日常） */
    mk.theme({ bg:'#F3EDE3', panel:'#E7DECD', fg:'#1F1B16', muted:'#7A6E5F',
               line:'#D6C9B4', accent:'#C4572F' });

    /* 科技产品片（适合发布、SaaS、硬件） */
    mk.theme({ bg:'#06080D', panel:'#0D121B', fg:'#EAF2FF', muted:'#7C8CA6',
               line:'#1B2432', accent:'#3D7BFF' });

浅色主题里把 mk.grain({opacity:.03}) 当纸纹用；深色里 .04–.06 即可。

## 2. 页面骨架

### 标题卡（16:9）

    <div class="mk-pad">
      <div class="mk-kicker" style="position:absolute;left:0;top:200px"><i></i>2026 · 年度复盘</div>
      <h1 id="t" class="mk-h1" style="position:absolute;left:-6px;top:250px;font-size:152px">把它算清楚<br>再谈直觉</h1>
      <div class="rule" style="position:absolute;left:0;top:760px;width:520px;height:1px;background:var(--line);transform-origin:left"></div>
      <p id="s" class="mk-lead" style="position:absolute;left:2px;top:800px;width:820px">副标题最多两行，30px，行高 1.55。</p>
    </div>

    mk.type('#t', {at:.25, kind:'maskUp', split:'chars', stagger:.035, dur:.85});
    mk.reveal('.rule', {at:1.2, dur:.9, kind:'drawX', ease:'inOutExpo'});
    mk.reveal('#s', {at:1.4, dur:.7, kind:'up', dist:24});

### 数据页（左数据右环形）

    <div id="kpi" style="position:absolute;left:0;top:300px;width:1080px"></div>
    <div id="bars" style="position:absolute;left:0;top:540px;width:980px;height:330px"></div>
    <div id="donut" style="position:absolute;right:0;top:330px;width:440px;height:440px"></div>

    mk.kpis('#kpi', {at:.42, cols:3, items:[
      {value:68.4, suffix:'%', decimals:1, label:'集中度', hot:true},
      {value:3.2, suffix:'×', decimals:1, label:'增速'},
      {value:11, suffix:'s', label:'决策时长'}]});
    mk.bars('#bars', {at:.86, max:90, data:[{label:'A',value:78,hot:true},{label:'B',value:54}]});
    mk.donut('#donut', {at:1.05, value:68, max:100, suffix:'%', label:'集中度'});

### 榜单页（横向条形最好读，容器 1100x520）

    mk.bars('#rank', {horizontal:true, at:.3, max:100, labelWidth:260, data:[
      {label:'第一名', value:92, hot:true},
      {label:'第二名', value:71},
      {label:'第三名', value:48}]});

### 对比 / 证据页（表格，行 ≤5）

    mk.table('#tb', {at:.4, cellBar:2, hot:1,
      head:['对象','占比','产出','转化'],
      rows:[['A','38%','420 条','2.1%'],['B','31%','180 场','3.4%']]});

### 结尾卡

    <p class="mk-quote" style="position:absolute;left:-4px;top:220px;width:1500px;font-size:86px">视频不是素材的集合，<br>是时间的一串决定。</p>
    mk.type('.mk-quote', {at:.35, kind:'maskUp', split:'lines', stagger:.14, dur:.85});

## 3. 参数全表

**mk.type(sel, o)**

| 参数 | 默认 | 说明 |
|---|---|---|
| at / dur | 0 / .55 | 起点、单元素时长 |
| kind | rise | slam / maskUp / rise / typewriter / tracking / wipe / maskBlock / blur / flip / cascade / wave / fade |
| split | auto | chars / words / lines；auto：有中文按字、纯英文按词 |
| stagger | .042 | 相邻元素间隔；中文 .03–.05，英文词 .04–.07 |
| ease | outExpo | outQuint / outBack / spring / inOutCubic |
| cps | 16 | 仅 typewriter：每秒字数 |
| from / to | .34 / -.03 | 仅 tracking：起止字距（em） |

**mk.reveal(sel, o)**：kind（up/down/left/right/pop/zoom/slam/blur/mask/wipe/iris/drawX/none）、dist（位移像素）、each（多元素错开）、outAt/outDur（同时离场）。

**mk.bars**：data[{label,value,hot}]、max（默认最大值×1.12）、suffix/decimals/sep、gap、stagger、horizontal、labelWidth/valueWidth、axis:false 去掉基线。

**mk.line**：data[{label,value}]、max/min、areaOpacity（0 关掉面积）、padTop/padBottom、suffix。点 ≤8 个；标签自动首尾贴边。

**mk.donut**：value/max、label、thickness（26–34）、suffix。容器给正方形。

**mk.kpis**：items[{value,suffix,label,decimals,hot}]、cols、gap。3–4 个最稳。

**mk.table**：head[]、rows[][]、hot:行号|[行号]、cellBar:列号。行 ≤5，列 ≤4。

**mk.list**：items[{title,body}]；**mk.timeline**：items[{year,title}]（3–5 个）。

**mk.transition**：kind: wipe|iris|blinds|flash、at/inDur/hold/outDur、dir: right|left|up|down、color。用于页面内换段，不要每页都配。

**mk.camera**：from/to，1→1.03 足够；横屏 ≤1.05，竖屏 ≤1.07。

**mk.lottie(sel, src, {at, dur, loop})**：src 是相对页面的 json 路径；dur 与动画自身时长不同就会变速。

## 4. 节奏表（30s 一支）

| 时间 | 内容 | 动效 |
|---|---|---|
| 0–1.2 | 标题 | 字距收紧 → 遮罩上推 |
| 1.2–4 | 一句判断 | 逐行 maskUp，其余静止 |
| 4–9 | 数据页 | KPI 数字滚动 → 柱状错开生长 |
| 9–14 | 证据 | 表格逐行 + hot 行强调 |
| 14–20 | 机制 | 折线描画 + 注释点 |
| 20–25 | 反面案例 | 硬切，同版式换色（accent 变灰） |
| 25–30 | 带走判断 | 引言卡 + 署名 |

60s：每段 ×2，中间加章节卡（mk.chapter），仍然只有 6–7 个事件点。

## 5. 竖屏（1080×1920）

- --pad:96px，内容区 300–1620；主体靠左，不做居中堆叠。
- 标题 96–112px 两到三行，行高 1.02；副文 28px、行高 1.6。
- 图表宽度 ≤880；KPI 竖排（cols:1）比横排清楚。
- 每屏只放一个视觉重物：要么图表，要么标题，不要并排。

## 6. 与 OpenFilm 的接缝

- 一个镜头一个页面；切在 film.html 里做，页面内不要自己换场超过一次。
- 声音不进页面：音乐、音效都是 film.html 里的 <audio> 片段；页面的 at 决定它对到哪一拍。
- 字幕用 WebVTT（声音旁的 .vtt），页面只做标题与花字。
- 页面 duration 必须和 film.html 里 #t=0,len 的 len 一致，否则裁切。
