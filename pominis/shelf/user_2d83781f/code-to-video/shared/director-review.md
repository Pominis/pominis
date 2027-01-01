# 重要镜头的导演审片

先写一句观众应能复述的变化，再决定用什么画面证明。把用户点名的完整区间放进清单，长镜头里的关键动作可另开短窗口。先定目标，改片后仍用同一目标。刻意出画、对称或留白按分镜判断，没有全片通用的审美分数。

## 先做最难的一镜

`director_review` 每次检查一个 `[fromFrame,toFrame)`，全片首帧为 0。`outDir` 必须是新目录。页面用 `demoDir`，可带 `root`、`page`、`query`、`coop`、整片 `audio` 或 `noaudio:true`。成片改用 `file`。先看 `clip.mp4`，再回看以全片帧号命名的 PNG。`detail.png` 优先截取完整入画且投影框面积最大的帧，保留原像素。只能截到局部时，`detail.fullyInFrame` 为 `false`。测尺度的最宽帧仍单独保留。`review.json` 保存该次测量。用新输出目录重新取证，保留旧版对照。

```js
// 这一镜要求方块经过竖线时仍在画面中。此处的帧号与目标只适用于这个演示。
const shot = {
  fromFrame: 5, toFrame: 10, intent: '方块往右越过竖线，仍能看清整个方块',
  subject: 'box', minInFrame: 1, maxGapFrames: 0, peakWidth: [0.24, 0.26],
  events: [{ name: 'cross', frame: 8, inFrame: true }]
}
```

传 `director_review({...shot,demoDir,outDir})`。只想检查现有视频也可以先传 `{file,fromFrame,toFrame,intent,outDir}`。没有轨迹时仍能取片、看图。保留已知目标，未核到的动作按缺证据报告。

## 让工具读到实际发生的事

页面在 `renderAt` 最后写入 `window.directorFrame`。以下最小例子可放进空 HTML 的 script 内，主体位置和观测数据来自同一次计算。跳帧取样时，上一帧用时间函数求得。

```js
const c = document.body.appendChild(document.createElement('canvas'))
document.body.style.margin = '0'
c.width = 160
c.height = 90
const ctx = c.getContext('2d')
window.DEMO = {width:160,height:90,duration:2,fps:10}
const xAt = f => f * 10
window.renderAt = t => {
  const frame = Math.round(t * DEMO.fps), x = xAt(frame), line = c.width / 2
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,c.width,c.height)
  ctx.fillStyle = 'black'
  ctx.fillRect(line,0,1,c.height)
  ctx.fillStyle = 'red'
  ctx.fillRect(x,10,40,20)
  window.directorFrame = {
    frame,
    subjects: {box:[x/c.width,10/c.height,(x+40)/c.width,30/c.height]},
    events: xAt(frame-1)<line && x>=line ? ['cross'] : []
  }
}
window.__ready = true
```

- `subjects` 用目标名索引，坐标是画面左上角为原点、向右向下递增的 `[左,上,右,下]`，分别除以画宽、画高。保留超出 0–1 的部分。镜后明确无投影用 `null`，没有测量就省略这个键。3D 从变形后的几何、实际相机和近裁剪面求屏幕框。细节需要单独的框，不能拿整个身体代替尾尖。
- `events` 每帧写当帧刚发生的动作名，空数组表示观察过但没触发。未观测则省略。过水按上一帧与当前帧相对当地水面的有符号距离变号判断。触发后让飞沫、波纹和声音使用同一事件时刻。计划表只提供预期，不能拿它填实测值。重复动作分别命名。
- 正式渲染用 `render_range({demoDir,root,out,traceFile})`，从第 0 帧起，给出未占用的 MP4 和 JSON 路径。插件从渲染页面收集状态，多重曝光取中心时刻，按全片帧号排序，再核对实际编码时间和帧数。`observedFrames` 只统计页面有上报的帧，具体主体与动作还要逐项核查。用 `director_review({...shot,file:out,traceFile,outDir})` 复核，换新的审片目录。
- 已有成片也可提供自己的 `traceFile`，内容为 `{sha256,fps,frames}`。`frames` 是上面那种逐帧对象的数组，帧号保持全片编号。用制作该成片的同版状态导出，`sha256` 是该视频文件的 64 位小写十六进制摘要。核对摘要只防止错用版本，不能证明模型上报的位置正确。独立复算须注明来源。缺轨迹时不要凭颜色、全屏帧差或音效反推动作已发生。

## 怎么读结果

- `tracking` 给出框相交帧数 `inFrame`、完整入画帧数 `fullyInFrame`、缺测帧数 `missingFrames`、最长连续出画区间 `longestGap`、最大画内宽度比例 `peakWidth` 及其帧号。`minInFrame` 是相交帧占比下限，`maxGapFrames` 是允许连续出画的帧数，`peakWidth` 输入是允许的峰值区间。只传分镜需要的目标。若要求某个时刻的精确宽度，另查该帧 `[f,f+1)`。
- 每个要求的 `events` 项须在区间内出现一次。可加 `frame` 和 `toleranceFrames`（默认 0），或 `inFrame` 要求事发时主体在画内或画外。有对应拟音的定位依据才填 `soundTime`（全片秒），注明来自音轨测量还是编排时间。`lagMs` 为声音减画面，正数表示声音晚。指定 `maxLagMs` 才核绝对偏差。无音轨不确认同步，近邻起音不证明声源身份。
- `revise` 有明确失误，先修再重测。`insufficient` 缺数据，补测或记录缺口。`needs_review` 仍需看画面。`checks` 每条只回答对应目标，缺测读 `unchecked`。最终 `verify_film({file,expect,directorShots:[{fromFrame,toFrame,reportFile}]})` 按原分镜列全各段，使用成片模式返回的 `reportFile`。页面预演不能替代最终版本。没生成报告的区间只填起止帧。检查 `director.shots`，它只能核对你列出的区间。

## 五项都要留下具体观察

| 维度 | 先看什么 | 有问题时先动哪里 |
|---|---|---|
| 造型 | 原尺寸和局部看剪影、关节、材质边缘，识别特征是否经得起近看 | 先修轮廓和结构，再补材质。细节被遮挡时，固定相机和随机种子，关掉目标做同帧差分 |
| 构图 | 缩图看视线第一落点，回到原图核尺度、负空间、主体和参照物 | 改距离、视角、明暗关系或前景遮挡，重看最差时刻和揭示帧 |
| 运动 | 从蓄力看到结果，检查根部到末端传导、停顿、回弹和远近层相对位移 | 固定相机看主体自身动作，分开修相机运动和物体运动，再看两者合成 |
| 摄影 | 看运镜前后新增的信息，跟拍转折有无失跟，固定参照物能否显示转向 | 先确定观众要看哪里，再调跟随滞后、前瞻、滚转与视野角。需要时取 `camera-motion` |
| 叙事 | 先只给未看分镜的观众看无标注片段，听其复述动作和因果，再对分镜。听声音是否抢先揭底 | 分清没看见、没认出、没理解。分别改取景、造型或因果顺序。盲看后才给独立评审看 brief |

每镜记下全片帧号、实际看到的现象、五项结论及仍需确认的内容。只能看静帧时直说。区分已生成、已看图、已连播、已试听、已盲看。没有独立观众反馈时，把作者自己的解读标明为自评。返工后从原区间复查，并用 `review_frames` 的 `compare_versions` 对齐前后版本。
