---
name: code-to-video
description: |
  代码逐帧渲染动效短片的入口：显式调用 mg-styles-15 MCP，按需取影视知识、预览镜头、检查画面与成片。
  本 skill 自身不含风格内容——18 种风格分层取用，导演摄影、3D 与声音参考用 get_reference 按需取，
  这样多个风格不会同时挤进上下文、互相串味。
  Use it for code-rendered motion-design films, writing or adapting a style prompt, and jury review.
  Trigger phrases: "用代码做一条 10 秒动效短片", "做一个 MG 短片", "代码渲染视频", "逐帧渲染 ffmpeg 合成",
  "renderAt(t)", "写一份风格提示词", "按这个风格再出一条", "评审这条动效片", "复刻这种动效风格", "做一条动漫 OP",
  "带硬切和镜头运动的短片".
  适用于用代码制作和审看动效短片。剪辑现有素材、调用视频生成模型和真人实拍请使用相应工作流。
---

# code-to-video

先根据用户的主题、受众、情绪、已有素材和交付要求构思。先想观众要看见或感受到什么，再决定需要哪些知识。只要提示词或评审时，交付到用户要求的那一步。

第一次使用服务时调 `env_check`，确认 `mg-styles-15` 可用，核对版本、工具、包根和依赖。缺 Python 配乐库时可用现有授权音轨或 FFmpeg 合成，页面渲染与音频测量仍可用。

## 按问题取知识

- 可以跳过全部现成风格，或在同一作品中组合多种风格与技术。用户点名时用 `list_styles` 查 slug，构思时显式调用 `get_style({slug, section:"principles"})`。制作遇到具体问题换成 `techniques`。只有主动需要完整创意案例时才取 `examples`。省略 section 或传 `full` 会返回旧版全文，含具体剧本。
- 用 `get_reference({name})` 取当前问题相关的一份，省略 name 可列清单。无须依次读完。参考中的参数先在本片试用，保留符合题材的做法。镜头数、节奏、色板、剧情、时长与技术路线由本片决定。

| 需要解决的问题 | 可选参考名 |
|---|---|
| 叙事、构图、运镜、光线、美术、剪辑 | `storytelling`、`cinematography`、`camera-motion`、`lighting`、`art-direction`、`editing-rhythm` |
| 建模、材质、纹理、影棚、物理、渲染路线 | `3d-modeling`、`3d-materials`、`3d-surface-detail`、`3d-studio-lighting`、`3d-physics`、`3d-rendering` |
| 音乐、拟音、空间、混音 | `music-composition`、`foley-design`、`spatial-audio`、`mixing`。随包配乐看 `sound`，代码合成看 `music-sfx` |
| 制作与交付 | `production-standard`、`prompt-template`、`cue-sheet`、`layering`、`palette`、`render-pipeline`、`three-js-3d`、`licensing`、`verification`、`jury` |

## 重要镜头怎样审

制作或评审时，先列出用户点名的区间和决定观众理解的镜头。逐镜写下全片帧区间 `[fromFrame,toFrame)`、观众应看见的变化 `intent` 和可核对的取景或动作目标。开始做这些镜头前取 `get_reference({name:"director-review"})`，按其中的例子让页面从实际绘制状态提供主体和动作。只写提示词时，把目标写进分镜即可。

1. 正式渲染前，每个重要区间用 `director_review({demoDir,fromFrame,toFrame,intent,outDir})` 生成原速连续预览，带上本镜的 `subject`、`events` 和已确定的目标。每次用新目录。已有成片改传 `file`。先修 `revise`，对 `insufficient` 补证或注明缺口，`needs_review` 表示还要看画面。
2. 打开原尺寸关键图和局部看**造型、构图**。原速看完整 `clip.mp4`，复核**运动、摄影**。按实际可用的盲看反馈核**叙事**。逐项写明帧号、所见和未确认项。生成文件、抽帧、连播、试听和盲看分开记录。返工后同一范围复看。
3. 页面提供观测时，从第 0 帧正式渲染，给 `render_range` 新的 `out` 和 `traceFile` 路径。交付前用同一组目标调用 `director_review`，传成片 `file` 和本次 `traceFile`。没有轨迹就注明缺测。把原分镜列出的区间逐一放入 `verify_film` 的 `directorShots`，每项传 `fromFrame`、`toFrame` 和本版 `reportFile`，缺报告也保留区间。分别读技术 `ok` 和 `director.shots`，逐镜披露缺口。投影入画仍要核实像素和遮挡。

## 制作和检查

- 页面提供 `window.DEMO`、`window.renderAt(t)` 和 `window.__ready`。相同时间应可重复渲染。固定随机种子，物理可预计算，避免真实时钟或触发式过渡。可选 SVG、Canvas、WebGL、Three.js 及其扩展、Blender 离线序列或混合路线。硬切或对拍时，画面和声音共用一份按整数帧编号的 cue 表。记录所用素材的许可与来源。
- 工具使用绝对路径，页面传 `demoDir`；`root` 省略时默认 `demoDir`，资源在别处时传覆盖所有资源的最小 `root`。用 `render_stills({demoDir,root,times})` 检查原尺寸关键帧。需要看运动时，用 `render_preview({demoDir,root,from,to,width,fps,out})` 生成独立预览。给整片音轨 `audio` 或传 `noaudio:true`，输出用未占用的 MP4 路径。预览保留页面原时间和构图，低帧率可能漏掉快动作。
- 先确定需要判断什么，再按需选择下表的证据。**打开生成的图片看内容**，记录问题所在的时间和区域。遇到具体问题再查知识，保留改前版本，以同一时刻对照决定是否接受修改。没有明确问题就无需凑修改次数。

| 观察目标 | 调用方式 |
|---|---|
| 全片构图与节奏 | `review_frames` 用 `mode:"contact_sheet"`，传 `out` PNG 和 `file`、`demoDir` 或 `images` 之一。成片和页面可选 `times`、`cueFile` 或均匀抽样 |
| 动作衔接 | `review_frames` 用 `mode:"motion_strip"`，传 `file` 或 `demoDir`、中心帧 `frame` 和 `count` |
| 两版同刻对照 | `review_frames` 用 `mode:"compare_versions"`，另传 `compareFile`、`compareDemoDir` 或 `compareImages`，显式选相同的时间点 |
| 找出值得复看的片段 | `shot_analysis({file})` 可传 `cueFile`、`cuts` 帧号或 `ranges` 秒区间，另传 `compareFile` 定位局部差异。按亮度、颜色、活动区域、静止与跳变回看，结合创作意图判断 |

正式页面成片用 `render_range`，按需设置 `mb`、`shutter`、`supersample`、`bitDepth`、`coop` 等。`measure_audio({path,detailed:true})` 在基本响度、真峰、LRA、音画起始差之外，提供声道、单声道相消、静音、频段、频谱重心和突发峰值。

有 cue 表时用 `cue_validate({cueFile,fps,frames,videoFile,audioFile})`，成片用 `verify_film({file,expect,cueFile,demoDir,root})`，按实际资料省略可选项。传入用户声明的规格，无声片显式写 `audio:false`。提供页面时默认复测首尾和代表时刻，逐字节检查传 `determinismMaxDiff:0`。分别报告通过、失败、证据不足和未执行项，读 `unchecked` 和 `needsHuman`。静止、黑场与切点离拍不自动扣分。未连续播放和试听时，不声称确认了运动观感、声音听感或光敏舒适度。

## 配乐怎么走

工具包是 mgaudio，在 `<packageRoot>/skills/code-to-video/scripts/audio`；**采样不在包里**（文件名含 #，进不了合规包）。
片子的 `audio.py` 开头这样写：

```python
import sys
sys.path.insert(0, '<packageRoot>/tools')      # mg_samples.py 在这里
import mg_samples
mg_samples.use()                               # 把采样指向数据目录，并让 mgaudio 可 import
import mgaudio as mg
```

数据目录里没有采样时 mgaudio 回退纯合成。`ensure_samples` 列出缺什么；`fetch=true` 才下载（完整选集约 175 MB，本次升级未重新下载）。下载前必须先告诉用户要下载约 175 MB 到数据目录（`~/.cache/mg-styles-15`，Windows 为 `%LOCALAPPDATA%\mg-styles-15`），征得用户同意后再运行 `ensure_samples({fetch:true})` 或 `tools/mg_samples.py fetch`。

## MCP 没连上时

从插件根目录读取 `skills/<slug>/principles.md`、`techniques.md` 或 `examples.md`，全文在 `full.md`，共享参考在 `shared/<name>.md`。有本地执行权限时，可用 Node 直接调用 `lib/cdp-render.js` 的 `renderStills`、`renderPreview` 和 `renderRange`，用 `lib/director-review.js` 的 `directorReview` 审片，用 `lib/verify-film.js` 的 `verifyFilm` 验收成片。参数与对应 MCP 工具相同。说明实际执行的步骤和未完成项。

## 许可与出处

- 方法、15 份提示词、渲染器与配乐工具包取自 mg-styles-15（MIT，Copyright (c) 2026 Vincentwei1021）；许可全文在 `skills/code-to-video/LICENSE-mg-styles-15`。
- 2026-12 新增的方法与判据来自用户本人的制作实战，不含第三方素材。
- 上游许可与历史记录见 `get_reference('production-standard')` 末节。
